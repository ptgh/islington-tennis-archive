import { MathUtils, Object3D, Vector3, type Matrix4 } from 'three'

const { smoothstep, lerp } = MathUtils
const turnaround = 4.7

// Four complete flights, then a ball in the net. Advance the stroke clock
// only as the next server sets up. An odd number swaps ends every point.
export function showCourtPoint(time: number, flight: number) {
  const duration = 4.5 * flight + turnaround
  const point = Math.floor(time / duration)
  const elapsed = time - duration * point
  const dead = elapsed - 4.5 * flight
  const strokes = 5 * point + Math.min(elapsed / flight, 4.5) + .5 * smoothstep(dead, 4, turnaround)
  return { strokes, dead, side: point % 2 ? 1 : -1, rally: Math.min(5, 1 + Math.floor(elapsed / flight)) }
}

type Piece = 'shirt' | 'sleeve' | 'shorts' | 'shoes' | 'skin'
type MakePart = (parent: Object3D, piece: Piece, x: number, y: number, z: number, sx?: number, sy?: number, sz?: number) => Object3D

/** Coordinates relative to the club's net, in metres. The runner carries the
 * actual rally ball. Both the ball and the arm use the same hand pivot. */
export function ballRunner(body: Object3D, kneeling: Object3D, head: Object3D, frame: Matrix4, make: MakePart, standing=false) {
  const home = body.position.clone(), yaw = body.rotation.y, side = Math.sign(home.x)
  const rig = new Object3D()
  body.add(rig)
  rig.visible = false
  rig.scale.setScalar(0)
  const shirt = make(rig, 'shirt', 0, 0, 0)
  make(shirt, 'skin', 0, .422, 0, .052,.06,.052)
  const limbs = [-1,1].map(s => {
    const arm = make(shirt, 'sleeve', s*.174,.332,0)
    make(arm, 'skin', 0,-.165,0, .058,.083,.058)
    const elbow = new Object3D()
    elbow.position.y = -.227
    arm.add(elbow)
    make(elbow, 'skin', 0,-.098,0, .051,.137,.053)
    const hand = make(elbow, 'skin', 0,-.226,0, .052,.055,.058)
    const thigh = make(rig, 'shorts', s*.096,0,0)
    make(thigh, 'skin', 0,-.173,0, .069,.087,.067)
    const knee = new Object3D()
    knee.position.y = -.21
    thigh.add(knee)
    make(knee, 'skin', 0,-.081,0, .057,.122,.062)
    const shoe = make(knee, 'shoes', 0,-.21,0)
    return {s,arm,elbow,hand,thigh,knee,shoe}
  })
  const down = new Vector3(.174,.097,.324)
  const stop = new Vector3(side*1.88,0,side*.9)
  const target = down.clone().multiplyScalar(body.scale.x).applyAxisAngle(new Vector3(0,1,0),-side*Math.PI/2).add(stop)
  let running = false
  return (t: number, ball: Object3D, radius: number, pickup?:{from:Vector3; to:Vector3; receiver?:Vector3}) => {
    let heading = -side*Math.PI/2
    if (pickup) {
      // Live match balls can finish anywhere along the baseline or net.
      // Aim the shoulder towards the ball and stop one arm's reach short.
      const {to} = pickup
      const angle = Math.atan2(to.x-home.x,to.z-home.z)
      heading = yaw + Math.atan2(Math.sin(angle-yaw),Math.cos(angle-yaw))
      stop.copy(to).sub(target.copy(down).multiplyScalar(body.scale.x).applyAxisAngle(new Vector3(0,1,0),angle))
      stop.y = 0
    }
    const active = t > .28 && t < 4.02
    if (active !== running) {
      running = active
      rig.visible = active
      kneeling.visible = !active
      rig.scale.setScalar(active ? 1 : 0)
      kneeling.scale.setScalar(active ? 0 : 1)
      if (!active) {
        body.position.copy(home)
        body.rotation.y = yaw
        head.position.set(0,standing ? .891 : .617,standing ? 0 : .222)
        head.rotation.x = 0
      }
    }
    if (active) {
      const outward = smoothstep(t,.48,1.94), inward = smoothstep(t,pickup?.receiver?2.69:2.4,3.82)
      const stance = standing ? 1 : smoothstep(t,.28,.66) - smoothstep(t,3.63,4.02)
      const up = stance - smoothstep(t,1.7,2.09) + smoothstep(t,2.22,2.63)
      const turn = smoothstep(t,2.23,2.81) - smoothstep(t,3.54,4)
      const distance = home.distanceTo(stop)
      const stride = Math.sin((outward + inward)*distance*5.2)
      const speed = Math.sin(Math.PI*(outward-inward)) * up
      body.position.lerpVectors(home,stop,outward-inward)
      body.rotation.y = lerp(yaw,heading,outward-inward) + side*Math.PI*turn
      const pitch = pickup?.receiver ? smoothstep(t,2.29,2.66)-smoothstep(t,2.69,2.99) : 0
      if (pickup?.receiver) {
        const aim = Math.atan2(pickup.receiver.x-stop.x,pickup.receiver.z-stop.z)
        const diff = aim-body.rotation.y
        body.rotation.y += Math.atan2(Math.sin(diff),Math.cos(diff))*pitch
      }
      const lean = lerp(.56,.21,up)
      const hip = lerp(.248,.455,up) + .031*speed*stride*stride
      shirt.position.y = hip
      shirt.rotation.x = lean
      head.position.set(0,hip+.435*Math.cos(lean),.435*Math.sin(lean))
      for (const {s,arm,elbow,thigh,knee,shoe} of limbs) {
        const swing = stride*s*speed
        const fold = s === 1 ? 2.09 : 1.82
        thigh.position.y = hip
        thigh.rotation.x = lerp(s === 1 ? -.36 : -1.79, -.48 - .7*swing, up)
        knee.rotation.x = lerp(fold, .96 + .65*Math.max(0,-swing), up)
        // Keep a planted foot above the grass through the dip and push-off.
        const ankle = hip - .21*(Math.cos(thigh.rotation.x)+Math.cos(thigh.rotation.x+knee.rotation.x))
        const tilt = .68*Math.max(0,-swing)
        if (ankle < .084 + tilt*.14) {
          const reach = (hip-.084-tilt*.14)/.21 - Math.cos(thigh.rotation.x)
          knee.rotation.x = Math.acos(MathUtils.clamp(reach,-1,1)) - thigh.rotation.x
        }
        shoe.rotation.x = -thigh.rotation.x - knee.rotation.x + tilt
        // Extend the right arm to the turf, then cradle the ball on return.
        const holding = s === 1 && t > 2.16
        arm.rotation.x = lerp(s === 1 ? -.61 : .08, holding ? -.55-1.24*pitch : .16 + .78*swing, up)
        elbow.rotation.x = lerp(s === 1 ? -.38 : -1.85, holding ? -1.14+.94*pitch : -1.28, up)
      }
      head.rotation.set(.17+.32*(1-up),0,0)
    }
    if (t < 0 || t >= 4.1) return
    if (t < 2.16) {
      // Lose energy at the net, bounce twice and roll to a stop.
      const roll = 1 - Math.max(0,1-t/1.26)**2
      const bounce = t < .36 ? .78*(1-(t/.36)**2)
        : t < .76 ? .22*(1-((t-.56)/.2)**2) : t < 1 ? .067*(1-((t-.88)/.12)**2) : 0
      if (pickup) {
        const drop = Math.min(1,t/.46)
        ball.position.lerpVectors(pickup.from,pickup.to,roll)
        ball.position.y = lerp(pickup.from.y,pickup.to.y,drop*drop)
          + (t>.46 && t<.92 ? .16*(1-((t-.69)/.23)**2) : 0)
      } else ball.position.set(lerp(side*.92,target.x,roll),target.y+bounce,lerp(side*.16,target.z,roll))
    } else if (active) {
      // Transform up to, but not through, the club placement.
      ball.position.set(0,-.015,.04)
      for (let part: Object3D = limbs[1].hand; part !== body.parent; part = part.parent!) {
        part.updateMatrix()
        ball.position.applyMatrix4(part.matrix)
      }
    } else ball.position.copy(home)
    ball.position.applyMatrix4(frame)
    ball.scale.setScalar(radius * (1-.42*smoothstep(t,0,.38)) * (1-smoothstep(t,3.6,3.98)))
  }
}
