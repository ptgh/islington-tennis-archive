import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { pedestrianPaths } from './pedestrianPaths.ts'
import { busRoutes } from '../data/busRoutes.ts'
import roadRoutes from '../data/borough-transport.json' with {type:'json'}
import { moveRoadTraffic,type TrafficSpace } from './trafficSpace.ts'
import { inCourtArea, busRouteLine, type CourtArea } from './courtGeometry.ts'
import { createMiniatureCyclist } from './miniatureCyclist.ts'
import { createBallCrewKit, createBusBody, createCourtsideKit, createRallyKit } from './mapFurniture.ts'
import { ballRunner, showCourtPoint } from './ballRun.ts'

type Project = (lat: number, lng: number) => THREE.Vector3
type Part = { node: THREE.Object3D; color: string }
type Figure = {
  root: THREE.Group
  arms: THREE.Group[]
  legs: THREE.Group[]
  elbows: THREE.Group[]
  knees: THREE.Group[]
  phase: number
}
type Player = Figure & { head: THREE.Group; grip: THREE.Object3D; feet: THREE.Object3D[]; hittingArm: number }
type Courtside = { seat: THREE.Matrix4; role: 'park' | 'wimbledon' | 'queens' }
type BallCrew = { club: 'wimbledon' | 'queens'; frame: THREE.Matrix4; doubles: number; fenceZ: number; showRally?: (shots:number)=>void }
export type RallyCourt = {
  center: THREE.Vector3; rotation: number; scale: number; groundY?: number
  // Net centre to painted baseline and singles sideline, in player-local units.
  halfLength?: number; singles?: number
  nightPlayable?: boolean; courtside?: Courtside; crew?: BallCrew
  spectators?: {root: THREE.Group; follow: (ball: THREE.Vector3,time:number,dead?:number) => void}
}
// Still deliberately oversized so a return reads at neighbourhood zoom.
const ballRadius = .11
// Hip to ankle in the neutral stance. Both legs use the same bend at
// contact so the measured string position stays fixed on every court.
const legLength = .18 + .176
const stanceHeight = legLength * Math.cos(.12) * Math.cos(.19)
const direction = (shot: number) => Math.sin(shot * .93)
const baseline = (shot: number) => shot % 2 === 0 ? -1 : 1
const strokeSide = (shot: number) => direction(shot) < -.2 ? -1 : 1

// A soft patch directly below each sole and ball makes the bounce readable
// even without directional shadows. Share one texture-free batch per view.
function rallyShadows(count: number) {
  const disc = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI/2)
  const colours = new THREE.BufferAttribute(new Float32Array(disc.getAttribute('position').count*4), 4)
  for (let i=0; i<colours.count; i++) colours.setXYZW(i,1,1,1,i===0 ? 1 : 0)
  disc.setAttribute('color',colours)
  const shade = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({
    vertexColors:true, transparent:true, color:'#0a231e', opacity:.46, depthWrite:false,
  }), count*5)
  shade.name = 'Rally contact shadows'
  shade.frustumCulled = false
  shade.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  return shade
}

// The left-hander faces local +Z. Mirror the joints for the right-hander,
// keeping positive scales on the instanced meshes.
function swing(player: Player, side: number, t: number) {
  const hit = player.hittingArm, mirror = hit ? 1 : -1
  const stroke = THREE.MathUtils.smoothstep(t, -.22, -.10) - THREE.MathUtils.smoothstep(t, .10, .25)
  const sweep = stroke * (2 * THREE.MathUtils.smoothstep(t, -.10, .10) - 1)
  const turn = (side > 0 ? .22 : -.83) * stroke - side * .53 * sweep
  player.root.rotation.y = mirror * turn
  const arm = player.arms[hit], elbow = player.elbows[hit]
  // At rest, centre the grip and set the other wrist on the finishing
  // tape, .139 along the shaft. Blend out into the existing hitting pose.
  const lerp = THREE.MathUtils.lerp
  arm.rotation.set(-.78 - .62 * stroke - .45 * sweep, mirror * lerp(-.7, side > 0 ? .04 : -.35, stroke), 0, 'YXZ')
  elbow.rotation.x = -.98 + .64 * stroke
  // Reach forward during the forehand coil, then fold the free arm in.
  // On a one-handed backhand it opens behind the body for balance.
  const free = player.arms[1-hit], balance = player.elbows[1-hit]
  if (side > 0) {
    free.rotation.set(lerp(-1.23, -1.06, stroke) + .27 * sweep, mirror * (lerp(.75, 0, stroke) - .10 * sweep), 0, 'YXZ')
    balance.rotation.x = lerp(-.994, -.82, stroke) - .24 * sweep
  } else {
    free.rotation.set(lerp(-1.23, -1.14, stroke) - .42 * sweep, mirror * (lerp(.75, -1.28, stroke) - .48 * sweep), 0, 'YXZ')
    balance.rotation.x = lerp(-.994, -.39, stroke) + .15 * sweep
  }
  // Compensate for the forearm and shoulder turn. At impact the strings
  // face the net, then the frame sweeps forwards and up over the shoulder.
  const roll = Math.PI / 2 + .12 * (1 - stroke) - side * (1.42 * stroke - 1.1 * Math.max(0, sweep))
  player.grip.rotation.set(-arm.rotation.x - elbow.rotation.x, -arm.rotation.y - mirror * (turn + side * 1.25 * sweep), hit ? roll : Math.PI - roll)
  // The feet turn into position during preparation. Only the upper
  // body follows the racquet across the ball.
  return mirror * side * .53 * sweep
}

/** Decorative, deterministic miniatures. These never represent live court use or vehicles. */
export function createTownLife(courts: RallyCourt[], walks: THREE.Vector3[][], project: Project, exclusions:CourtArea[], transport = true, geographic = false, trafficSpace?:TrafficSpace) {
  const trafficScope=trafficSpace?.scope()??''
  const routeLine = geographic ? (points:[number,number][])=>points : (points:[number,number][])=>busRouteLine(points,exclusions)
  const root = new THREE.Group()
  const activity = new THREE.Group()
  const buses = new THREE.Group()
  root.add(activity, buses)
  const blockParts: Part[] = []
  const roundParts: Part[] = []
  const shirtParts: Part[] = []
  const whitesParts: Part[] = []
  const shoeParts: Part[] = []
  const racketParts: Part[] = []
  const ballParts: Part[] = []
  const figures: Figure[] = []
  const box = new THREE.BoxGeometry(1, 1, 1)
  const sphere = new THREE.IcosahedronGeometry(1, 1)
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .95 })

  function part(parent: THREE.Object3D, collection: Part[], color: string, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) {
    const node = new THREE.Object3D()
    node.position.set(x, y, z)
    node.scale.set(sx, sy, sz)
    parent.add(node)
    collection.push({ node, color })
    return node
  }

  function figure(shirt: string, phase: number, head?: THREE.Group): Figure {
    const body = new THREE.Group()
    activity.add(body)
    const racket = !!head
    if (head) {
      head.position.y = 1.035
      body.add(head)
    }
    const face = head ?? body, y = head ? 0 : 1.035
    const skin = ['#a66f4c', '#dbaf84', '#815b43', '#c58e68'][figures.length % 4]
    const hair = ['#493e34', '#75634b', '#c2ae85', '#393d37', '#b1ada1'][figures.length % 5]
    part(body, roundParts, skin, 0, .935, 0, .052, .045, .052)
    part(face, roundParts, skin, 0, y, 0, .105, .105, .105)
    // Opaque hair masses share the existing batch; no face textures or extra
    // draw calls. Different cuts break up the repeated bare-head silhouette.
    const cap = racket && figures.length % 2 === 0
    part(face, roundParts, cap ? '#f6efd9' : hair, -.006, y+.07, -.010, .106, .055, .103)
    if (cap) part(face, roundParts, '#f6efd9', 0, y+.049, .086, .092, .011, .067)
    if(figures.length%3!==1)part(face, roundParts, hair, 0, y+.005, -.075, .090, .080, .040)
    if(figures.length%3===2)part(face, roundParts, hair, 0, y-.02, -.125, .045, .065, .050)
    const legColour = racket ? skin : ['#536154','#455c69','#736653'][figures.length%3]
    if (racket) {
      part(body, shirtParts, shirt, 0, 0, 0)
      part(body, whitesParts, '#ffffff', 0, 0, 0)
      part(body, blockParts, '#f6efd9', 0, .824, .136, .022, .075, .013).rotation.x = -.53
    } else {
      part(body, roundParts, shirt, 0, .67, 0, .20, .245, .13)
      part(body, blockParts, legColour, 0, .42, 0, .31, .17, .22)
    }
    const arms: THREE.Group[] = [], legs: THREE.Group[] = [], elbows: THREE.Group[] = [], knees: THREE.Group[] = []
    for (const side of [-1, 1]) {
      const arm = new THREE.Group()
      arm.position.set(side * (racket ? .205 : .23), .78, 0)
      body.add(arm)
      part(arm, roundParts, shirt, 0, -.065, 0, .075, .085, .075)
      part(arm, roundParts, skin, 0, -.14, 0, .058, racket ? .087 : .065, .062)
      const elbow=new THREE.Group();elbow.position.y=-.19;arm.add(elbow)
      part(elbow, roundParts, skin, 0, -.07, 0, .055, racket ? .11 : .09, .06)
      part(elbow, roundParts, skin, 0, -.16, .005, .050, .055, .055)
      if (racket) part(elbow, roundParts, '#f6efd9', 0, -.118, 0, .06, .033, .065)
      const leg = new THREE.Group()
      leg.position.set(side * .095, racket ? stanceHeight + .04 : .4, 0)
      body.add(leg)
      part(leg, roundParts, legColour, 0, -.09, 0, .065, racket ? .128 : .10, .07)
      const knee=new THREE.Group();knee.position.y=-.18;leg.add(knee)
      part(knee, roundParts, legColour, 0, -.065, 0, .06, racket ? .106 : .085, .065)
      if (!racket) part(knee, blockParts, '#efecd9', 0, -.15, .045, .135, .09, .23)
      arms.push(arm); legs.push(leg);elbows.push(elbow);knees.push(knee)
    }
    const result = { root: body, arms, legs, elbows, knees, phase }
    figures.push(result)
    return result
  }

  function player(shirt: string, phase: number, hittingArm: number): Player {
    const head = new THREE.Group()
    const person = figure(shirt, phase, head)
    const grip = part(person.elbows[hittingArm], racketParts, '#ffffff', 0, -.16, .005)
    const feet = person.knees.map(knee => part(knee, shoeParts, '#ffffff', 0, -.176, 0))
    return { ...person, head, grip, feet, hittingArm }
  }

  // The furniture is in metres even where rally players are enlarged. Use
  // its exact transform, including the half turn on a left-hand bench.
  const seated = new Map<Courtside['role'], { body: Part[]; jacket: Part[]; hat: Part[] }>()
  function observer({seat, role}: Courtside) {
    const pieces = seated.get(role) ?? { body: [], jacket: [], hat: [] }
    seated.set(role, pieces)
    const index = pieces.body.length, park = role === 'park'
    const base = new THREE.Group()
    seat.decompose(base.position, base.quaternion, base.scale)
    activity.add(base)
    const h = park ? .483 : 1.967, z = park ? -.32 : 0
    const skin = ['#a66f4c', '#dbaf84', '#815b43', '#c58e68'][index % 4]
    const hair = ['#493e34', '#75634b', '#393d37', '#b1ada1'][index % 4]
    const jacket = park ? ['#638e82', '#c96e52', '#497389', '#d6b165'][index % 4]
      : role === 'wimbledon' ? '#24395b' : '#29465e'
    part(base, pieces.body, '#ffffff', 0, 0, 0)
    part(base, pieces.jacket, jacket, 0, 0, 0)
    for (const side of [-1, 1]) {
      part(base, roundParts, skin, -.268, h + (park ? .221 : .303), z + side * (park ? .065 : .128), .051, .047, .051)
    }
    part(base, roundParts, skin, -.065, h+.519, z, .054, .06, .054)
    const head = part(base, pieces.hat, '#ffffff', -.065, h+.513, z)
    part(head, roundParts, skin, 0, .105, 0, .106, .108, .104)
    part(head, roundParts, hair, .073, .118, 0, .045, .081, .094)
    if (park) {
      part(head, roundParts, hair, .012, .179, 0, .104, .062, .103)
      if (index % 2 === 0) part(head, roundParts, hair, .134, .123, 0, .059, .07, .06)
    }
    return { base, scale: base.scale.x, head, toSeat: seat.clone().invert() }
  }

  // Share one set of instances across the club's show courts. Keep crew
  // positions in the metre frame of the posts and pads, like the chair.
  type CrewPart = keyof ReturnType<typeof createBallCrewKit>
  const crews = new Map<BallCrew['club'], Record<CrewPart, Part[]>>()
  function ballCrew({club,frame,doubles,fenceZ,showRally}: BallCrew, index: number) {
    const pieces = crews.get(club) ?? {
      back: [], backSkin: [], arms: [], spare: [], net: [], netSkin: [], face: [], cap: [], hair: [], tail: [],
      shirt: [], shorts: [], sleeve: [], shoes: [],
    }
    crews.set(club, pieces)
    const base = new THREE.Group()
    frame.decompose(base.position, base.quaternion, base.scale)
    activity.add(base)
    const heads: { head: THREE.Object3D; toBody: THREE.Matrix4; run?: ReturnType<typeof ballRunner>; side: number }[] = []
    function member(x: number, z: number, kneel: boolean, ponytail: boolean, behind = false) {
      const n = index + heads.length
      const skin = ['#a66f4c','#dbaf84','#815b43','#c58e68'][n%4]
      const hair = ['#493e34','#735041','#393638','#ac8153','#49342d'][n%5]
      const body = new THREE.Group()
      base.add(body)
      body.position.set(x,0,z)
      body.rotation.y = Math.atan2(-x, -z)
      body.scale.setScalar(1.04 + .035*(n%3))
      const uniform = part(body, kneel ? pieces.net : pieces.back, '#ffffff', 0, 0, 0)
      part(uniform, kneel ? pieces.netSkin : pieces.backSkin, skin, 0, 0, 0)
      if (!kneel) {
        const arms = part(body, pieces.arms, skin, 0, 0, 0)
        if (behind) arms.rotation.y = Math.PI
        part(arms, pieces.spare, '#ffffff', 0, 0, 0)
      }
      const head = part(body, pieces.face, skin, 0, kneel ? .617 : .891, kneel ? .222 : 0)
      part(head, pieces.cap, '#ffffff', 0, 0, 0)
      part(head, pieces.hair, hair, 0, 0, 0)
      if (ponytail) part(head, pieces.tail, hair, 0, 0, 0)
      body.updateMatrix()
      const run = kneel ? ballRunner(body,uniform,head,frame,(parent,key,...args) =>
        key === 'skin' ? part(parent,roundParts,skin,...args) : part(parent,pieces[key],'#ffffff',...args)) : undefined
      heads.push({ head, toBody: frame.clone().multiply(body.matrix).invert(), run, side: Math.sign(x) })
    }
    for (const side of [-1,1]) {
      // Offset the kneeling pair on opposite sides of the tape. The four
      // at the back stay in front of the pads and inside the corner clocks.
      member(side*(doubles+1.22), side*.59, true, side > 0)
      for (const end of [-1,1]) member(side*(doubles-.38), end*(fenceZ-1.55), false, side === end, side > 0)
    }
    return { base, scale: base.scale.x, heads, showRally }
  }

  const forehand = new THREE.Vector3(), backhand = new THREE.Vector3()
  const contact = (shot: number) => strokeSide(shot) > 0 ? forehand : backhand
  const matches = courts.map(({center,rotation,scale,halfLength = 5.4,singles = 2,groundY = .39,nightPlayable = true,courtside,spectators,crew}, index) => {
    const players = [player(index % 2 ? '#cf7458' : '#638e82', index, 1), player('#eee2ad', index + 1, 0)]
    // Measure both contacts once on the unscaled skeleton. The Blender
    // string bed is 430 mm from the fist, and the ball touches its front.
    if (index === 0) for (const offset of [forehand, backhand]) {
      swing(players[0], offset === forehand ? 1 : -1, 0)
      players[0].grip.localToWorld(offset.set(.43, 0, ballRadius))
    }
    const ball = part(activity, ballParts, '#e3ed78', center.x, 1.7, center.z, ballRadius, ballRadius, ballRadius)
    players.forEach(p=>p.root.scale.setScalar(scale));ball.scale.multiplyScalar(scale);
    if (spectators) activity.add(spectators.root)
    // Set up behind the line, leaving room for the forward reach of the strings.
    const stanceZ = halfLength + Math.min(.8, halfLength * .085)
    const hitX = (shot: number) => direction(shot) * singles * .68
    // Facing the other end cancels the change of hand along the baseline.
    const stanceX = (shot: number) => hitX(shot) - contact(shot).x
    return { center, rotation, scale, stanceZ, hitX, stanceX, groundY, nightPlayable, players, ball, spectators, watcher: courtside && observer(courtside),
      crew: crew && ballCrew(crew,index),
      phase: index * .83, flight: 1.6 + index % 4 * .12 }
  })

  // People follow visible park paths, not arbitrary lines through buildings or courts.
  const walkers = walks.flatMap(points=>pedestrianPaths(points,exclusions)).flatMap(({points,closed}, index) => {
    const curve = new THREE.CurvePath<THREE.Vector3>()
    for(let i=1;i<points.length;i++)curve.add(new THREE.LineCurve3(points[i-1],points[i]))
    const length=curve.getLength(),count=Math.min(index===0?5:2,Math.max(1,Math.floor(length/18)))
    return Array.from({length:count},(_,i)=>{
      const person=figure(['#c88261','#ede5c9','#4c747b','#85975e'][i%4],i*1.9)
      person.root.name='Miniature pedestrian'
      person.root.scale.setScalar(.94+(index+i)%4*.045)
      if((index+i)%3===0){
        part(person.root,roundParts,'#786e55',0,.65,-.15,.13,.16,.075)
        for(const side of [-1,1])part(person.root,blockParts,'#4b5448',side*.105,.70,.125,.025,.25,.025)
      }
      return {figure:person,curve,length,closed,offset:i/count+index*.23,speed:.8+(i%3)*.16,heading:null as number|null}
    })
  })
  let previousActivityTime=0

  // In the dedicated court batch only floodlit matches remain visible at
  // night. Tint the fill by each instance's existing shirt, skin or racket.
  const courtOnly = !transport && !walkers.length && matches.length > 0
  if (courtOnly) {
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance *= diffuseColor.rgb;')
    }
    material.customProgramCacheKey = () => 'mapped-rally-light-v1'
  }
  const ballMaterial = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .8, emissive: '#b2b842', emissiveIntensity: .15 })
  const kit = matches.length ? createRallyKit() : null
  const batches = [
    { parts: blockParts, geometry: box, material },
    // Spend fewer triangles on individual joints to pay for the fitted kit.
    { parts: roundParts, geometry: courtOnly ? new THREE.SphereGeometry(1, 8, 4) : sphere, material },
    { parts: ballParts, geometry: sphere, material: ballMaterial },
    ...kit ? [
      { parts: shirtParts, geometry: kit.shirt, material },
      { parts: whitesParts, geometry: kit.whites, material },
      { parts: shoeParts, geometry: kit.shoe, material },
      { parts: racketParts, geometry: kit.racket, material },
    ] : [],
    ...[...seated].flatMap(([role, parts]) => {
      const outfit = createCourtsideKit(role)
      return [
        { parts: parts.body, geometry: outfit.body, material },
        { parts: parts.jacket, geometry: outfit.jacket, material },
        { parts: parts.hat, geometry: outfit.hat, material },
      ]
    }),
    ...[...crews].flatMap(([club, pieces]) => {
      const kit = createBallCrewKit(club)
      return (Object.keys(kit) as CrewPart[]).map(key => ({ parts:pieces[key], geometry:kit[key], material }))
    }),
  ].map((batch) => {
    // Combine per-instance colours with the painted kit in one shared
    // day/night material. Unpainted parts use the instance colour alone.
    if (kit && batch.material === material) {
      material.vertexColors = true
      if (!batch.geometry.hasAttribute('color')) {
        const size = batch.geometry.getAttribute('position').count * 3
        batch.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(size).fill(1), 3))
      }
    }
    const mesh = new THREE.InstancedMesh(batch.geometry, batch.material, batch.parts.length)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.castShadow = true
    mesh.receiveShadow = true
    const color = new THREE.Color()
    batch.parts.forEach((item, i) => mesh.setColorAt(i, color.set(item.color)))
    activity.add(mesh)
    return { mesh, parts: batch.parts }
  })

  const shadows = courtOnly ? rallyShadows(matches.length) : null
  if (shadows) activity.add(shadows)
  const stamp = new THREE.Matrix4(), sole = new THREE.Vector3()
  let activityTime = 0
  const sight = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  function updateActivity(time: number) {
    for (const match of matches) {
      const { flight, stanceZ, hitX, stanceX } = match
      const local = time + match.phase
      const point = match.crew && showCourtPoint(local,flight)
      if (match.crew && point) match.crew.showRally?.(match.crew.base.scale.x ? point.rally : 0)
      const strokes = point?.strokes ?? local / flight
      const shot = Math.floor(strokes)
      const u = strokes - shot
      const fromSide = baseline(shot)
      const c = Math.cos(match.rotation) * match.scale, s = Math.sin(match.rotation) * match.scale
      const at = (p: THREE.Vector3, x: number, height: number, z: number) =>
        p.set(match.center.x + x*c + z*s, match.groundY + height*match.scale, match.center.z + z*c - x*s)
      match.players.forEach((player, i) => {
        const side = baseline(i)
        const lastHit = Math.floor((shot - i) / 2) * 2 + i
        const progress = (strokes - lastHit) / 2
        // Recover towards the centre, split-step, then set up for the next ball.
        const recovery = THREE.MathUtils.smoothstep(progress, .10, .42)
        const approach = THREE.MathUtils.smoothstep(progress, .52, .90)
        const start = stanceX(lastHit), end = stanceX(lastHit + 2)
        const x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(start, 0, recovery), end, approach)
        const timing = Math.abs(progress - .5)
        const split = 1 - THREE.MathUtils.smoothstep(timing, 0, .036)
        const nextHit = progress < .5 ? lastHit : lastHit + 2
        const counter = swing(player, strokeSide(nextHit), (strokes - nextHit) / 2)
        player.root.rotation.y += match.rotation + i * Math.PI
        // Open the leading leg towards the ball and bring the other
        // foot in behind it. Short adjustments need a narrower shuffle.
        const distance = progress < .5 ? -start : end
        const step = progress < .5 ? recovery : approach
        const width = Math.abs(distance)
        const cycles = width > 1.29 ? 3 : 2
        const phase = step*cycles*2*Math.PI
        // The planted ankle travels back under the hip as the body moves.
        // Round the changeover between feet and shorten the first and last steps.
        const moving = THREE.MathUtils.smoothstep(Math.min(step, 1-step)*cycles, 0, .36)
        const shift = moving*Math.asin(.94*Math.sin(phase))/(2*Math.PI*cycles)
        const lead = -side*Math.sign(distance)
        const stride = .46*lead*moving*Math.min(1, .4 + width)*Math.cos(phase)
        // Load both knees before the hop and cushion the landing. Lower
        // the hips by the bend of the planted leg so its sole stays down.
        const flex = .12 + .25*(1 - THREE.MathUtils.smoothstep(Math.abs(timing-.044), 0, .033))
        // Keep each ankle on its mark while the hip above it rotates.
        // Solve the new leg direction from the hip to the planted ankle.
        const reach = legLength*Math.cos(flex)
        let spread = .19 + .18*split
        let swivel = 0
        if (counter || shift) {
          // Keep the trailing shoe on its own side even on a full-width run.
          const radius = .095 + reach*Math.sin(spread) + .038*moving + shift*Math.min(width, .5*cycles)
          const back = (progress < .5 ? .35 : -.35)*lead*shift
          const x = radius*Math.cos(counter) - back*Math.sin(counter) - .095
          const z = radius*Math.sin(counter) + back*Math.cos(counter)
          swivel = Math.atan2(z, x)
          spread = Math.asin(Math.hypot(x, z)/reach)
        }
        const height = reach*Math.cos(spread) - stanceHeight + .048*split
        at(player.root.position, x, height, side*(stanceZ + .35*(recovery - approach)))
        for (let leg = 0; leg < 2; leg++) {
          const sign = leg ? 1 : -1
          const bend = flex + Math.max(0, sign*stride)
          player.legs[leg].rotation.set(-bend, swivel, sign*spread, 'YZX')
          player.knees[leg].rotation.x = 2 * bend
          player.feet[leg].rotation.set(-bend, counter-swivel, -sign*spread, 'XZY')
        }
      })
      // Two parabolic arcs share a single bounce, one ball radius off the court.
      const from = contact(shot), to = contact(shot + 1)
      const bounce = .76
      const t = u < bounce ? u / bounce : (u - bounce) / (1 - bounce)
      const height = u < bounce
        ? (from.y - ballRadius) * (1 - t) + 5.8 * t * (1 - t)
        : (to.y - ballRadius) * t * (2 - t)
      // Bounce beyond the service line, losing horizontal speed on the way up.
      const travel = u < bounce ? .82 * t : .82 + .18 * t
      at(match.ball.position, THREE.MathUtils.lerp(hitX(shot), hitX(shot + 1), travel), height + ballRadius,
        fromSide * THREE.MathUtils.lerp(stanceZ - from.z, to.z - stanceZ, travel))
      if (match.crew?.base.scale.x && point) {
        const radius = ballRadius * match.scale
        match.ball.scale.setScalar(radius)
        if (point.dead >= -flight*.5 && point.dead < 0) {
          const f = 2*u
          at(match.ball.position, THREE.MathUtils.lerp(hitX(shot),point.side*.92/1.25,f),
            THREE.MathUtils.lerp(from.y,.65,f)+.95*f*(1-f), fromSide*THREE.MathUtils.lerp(stanceZ-from.z,.128,f))
        } else if (point.dead >= 4.1) {
          at(match.ball.position,hitX(shot+1),to.y,-fromSide*(stanceZ-to.z))
          match.ball.scale.setScalar(radius*THREE.MathUtils.smoothstep(point.dead,4.1,4.44))
        }
        for (const {run,side} of match.crew.heads) run?.(side === point.side ? point.dead : -1,match.ball,radius)
        for (const {head,toBody,run,side} of match.crew.heads) {
          if (run && side === point.side && point.dead > .28 && point.dead < 4.02) continue
          sight.copy(match.ball.position).applyMatrix4(toBody).sub(head.position)
          head.rotation.set(-.58*Math.atan2(sight.y,Math.hypot(sight.x,sight.z)),
            .74*Math.atan2(sight.x,sight.z),0,'YXZ')
        }
      }
      // Track the bounce in each player's turning frame. Let the shoulders
      // turn past the ball without twisting the neck on the follow-through.
      for (let i = 0; i < match.players.length; i++) {
        const {root, head} = match.players[i]
        if (!root.scale.x) continue
        const forward = match.rotation + i * Math.PI
        sight.subVectors(match.ball.position, root.position).applyAxisAngle(up, -forward)
          .divideScalar(match.scale).sub(head.position)
        const yaw = Math.atan2(sight.x, Math.hypot(.85, sight.z)) - (root.rotation.y - forward)
        const tilt = Math.atan2(sight.y, Math.hypot(sight.x, sight.z))
        head.rotation.set(-.58*tilt, THREE.MathUtils.clamp(.8*yaw, -1, 1), 0, 'YXZ')
      }
      if (match.spectators?.root.visible) match.spectators.follow(match.ball.position,time,point?.dead)
      if (match.watcher) {
        const { head, toSeat } = match.watcher
        sight.copy(match.ball.position).applyMatrix4(toSeat).sub(head.position)
        // Facing -X, follow some of the arc with the head and leave the
        // rest to the eyes. Derive it from the ball so pause holds the pose.
        head.rotation.set(0, .72 * Math.atan2(sight.z, -sight.x),
          -.55 * Math.atan2(sight.y, Math.hypot(sight.x, sight.z)), 'YXZ')
      }
    }
    const walkingDelta=Math.min(.08,Math.max(0,time-previousActivityTime))
    previousActivityTime=time
    for (const walker of walkers) {
      const sections=walker.closed?4:2,distance=walker.length/(walker.closed?4:1)
      const ramp=.45,duration=distance/walker.speed+ramp,section=duration+1.1
      const elapsed=time+walker.offset*section*sections,leg=Math.floor(elapsed/section),local=elapsed%section
      const clock=Math.min(local,duration)
      // Integrate a short acceleration/deceleration ramp. The top speed stays
      // unchanged and both distance and stride remain continuous through pauses.
      const travelled=walker.speed*(clock<ramp?clock*clock/(2*ramp):clock>duration-ramp?duration-ramp-(duration-clock)**2/(2*ramp):clock-ramp/2)
      const pace=Math.max(0,Math.min(1,clock/ramp,(duration-clock)/ramp))
      const progress=Math.min(1,travelled/distance),direction=walker.closed||leg%2===0?1:-1
      const t=walker.closed?((leg%4)+progress)/4:direction===1?progress:1-progress
      const position=walker.curve.getPoint(t)
      const tangent=walker.curve.getPoint(Math.max(0,Math.min(1,t+direction*.25/walker.length))).sub(position)
      if(tangent.lengthSq()<1e-8)tangent.copy(walker.curve.getTangent(Math.min(.9999,Math.max(.0001,t)))).multiplyScalar(direction)
      const phase=(leg*distance+travelled)*Math.PI*2/.95+walker.figure.phase
      walker.figure.root.position.copy(position).setY((transport?.24:.035)+Math.abs(Math.sin(phase))*.025*pace)
      const heading=Math.atan2(tangent.x,tangent.z)
      if(walker.heading===null)walker.heading=heading
      else walker.heading+=Math.atan2(Math.sin(heading-walker.heading),Math.cos(heading-walker.heading))*Math.min(1,walkingDelta*8)
      walker.figure.root.rotation.y=walker.heading
      const stride=Math.sin(phase)*.43*pace
      walker.figure.legs[0].rotation.x=stride;walker.figure.legs[1].rotation.x=-stride
      walker.figure.arms[0].rotation.x=-stride*.7;walker.figure.arms[1].rotation.x=stride*.7
      walker.figure.knees[0].rotation.x=Math.max(0,-Math.sin(phase))*.55*pace
      walker.figure.knees[1].rotation.x=Math.max(0,Math.sin(phase))*.55*pace
      for(const elbow of walker.figure.elbows)elbow.rotation.x=-.12-.12*pace
    }
    activity.updateMatrixWorld(true)
    if (shadows) {
      let index = 0
      for (const {players,ball,groundY,scale} of matches) {
        if (!players[0].root.scale.x) continue
        const floor = groundY + .005*scale
        if (ball.scale.x) {
          const height = Math.max(0, (ball.position.y-groundY)/scale-ballRadius)
          const radius = 1.65*ball.scale.x/(1+.58*height)
          stamp.makeScale(radius,1,radius).setPosition(ball.position.x,floor,ball.position.z)
          shadows.setMatrixAt(index++,stamp)
        }
        for (const player of players) for (const shoe of player.feet) {
          sole.set(0,-.04,.034).applyMatrix4(shoe.matrixWorld)
          const weight = 1-THREE.MathUtils.smoothstep((sole.y-groundY)/scale,0,.12)
          stamp.copy(shoe.matrixWorld).scale(sight.set(.105*weight,1,.17*weight))
          shadows.setMatrixAt(index++,stamp.setPosition(sole.x,floor,sole.z))
        }
      }
      shadows.count = index
      shadows.instanceMatrix.needsUpdate = true
    }
    for (const { mesh, parts } of batches) {
      parts.forEach(({ node }, index) => mesh.setMatrixAt(index, node.matrixWorld))
      mesh.instanceMatrix.needsUpdate = true
    }
  }

  updateActivity(0)
  let venueNight = false
  let playing: number | undefined
  function refreshRallies() {
    matches.forEach((match, index) => {
      const scale = venueNight && !match.nightPlayable ? 0 : match.scale
      // Mini tennis replaces the players and ball, but keeps the spectators.
      const rallyScale = index === playing ? 0 : scale
      match.players.forEach(player => player.root.scale.setScalar(rallyScale))
      match.ball.scale.setScalar(ballRadius * rallyScale)
      if (match.watcher) match.watcher.base.scale.setScalar(scale ? match.watcher.scale : 0)
      if (match.crew) match.crew.base.scale.setScalar(scale ? match.crew.scale : 0)
      if (match.spectators) match.spectators.root.visible = scale > 0
    })
    updateActivity(activityTime)
  }
  if (!transport) return {
    root,
    setActivity(visible: boolean) { activity.visible = visible },
    startBusRide(_id: string, _near: THREE.Vector3) { return false },
    busPosition(_id: string, _target: THREE.Vector3) { return false },
    rideProgress():{id:string;progress:number;walkMetres:number}|null {return null},
    setBuses(visible: boolean) { buses.visible = visible;if(!visible)trafficSpace?.release(trafficScope) },
    setBusRoute(_id: string | null) {},
    setPlaying(index?: number) {
      if (index === playing) return
      playing = index
      refreshRallies()
    },
    setNight(night: boolean) {
      if (night === venueNight) return
      venueNight = night
      if (courtOnly) {
        material.emissive.setScalar(night ? .40 : 0)
        ballMaterial.emissiveIntensity = night ? .58 : .15
      }
      refreshRallies()
    },
    animate(delta: number, runActivity: boolean, _runBuses: boolean) {
      if (runActivity && activity.visible) { activityTime += delta; updateActivity(activityTime) }
    },
  }

  const coach = createBusBody()
  const busPaint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .84 })
  const busGlass = new THREE.MeshStandardMaterial({ color: '#40616a', roughness: .6, emissive: '#d0b57c', emissiveIntensity: .08 })
  const busCream = new THREE.MeshStandardMaterial({ color: '#eee7ce', roughness: .8 })
  const busRubber = new THREE.MeshStandardMaterial({ color: '#36423f', roughness: 1 })
  const busHeadlamp=new THREE.MeshStandardMaterial({color:'#fff0c7',roughness:.3,emissive:'#ffe3a1',emissiveIntensity:.03})
  const busTailLamp=new THREE.MeshStandardMaterial({color:'#b94732',roughness:.35,emissive:'#fb522e',emissiveIntensity:.02})
  const wheelGeometry = new THREE.CylinderGeometry(.28, .28, .15, 12)
  const busHubGeometry=new THREE.CylinderGeometry(.12,.12,.165,8)
  // Flat seven-segment numerals on the two blinds. Both buses on a
  // route share one set of strokes, with the rear read from behind.
  const stroke=new THREE.PlaneGeometry()
  const lettering=new THREE.MeshBasicMaterial({color:'#fff0c7'})
  function routeNumbers(id:string){
    const digits=['012345','12','01643','01236','5612','05623','056432','012','0123456','056123']
    const segments=[[0,1],[1,.5],[1,-.5],[0,-1],[-1,-.5],[-1,.5],[0,0]]
    const glyphs=Array.from(id,d=>digits[Number(d)]??'')
    const sign=new THREE.InstancedMesh(stroke,lettering,glyphs.join('').length*2)
    sign.name='Bus route '+id
    const matrix=new THREE.Matrix4()
    let index=0
    for(const end of [1,-1])glyphs.forEach((glyph,i)=>{
      const centre=(i-(glyphs.length-1)/2)*.181
      for(const segment of glyph){
        const [x,y]=segments[Number(segment)]
        matrix.makeScale(end*(x ? .027 : .132),x ? .086 : .026,end)
        matrix.setPosition(end*(centre+x*.055),1.439+y*.09,end*2.446)
        sign.setMatrixAt(index++,matrix)
      }
    })
    return sign
  }
  const routes = busRoutes.map((route, index) => {
    const group = new THREE.Group()
    buses.add(group)
    // Same bent line as the drawn road, so buses never cross (or vanish at) a court.
    const source=geographic?(roadRoutes as Record<string,number[][]>)[route.id]:undefined
    group.visible=!geographic||!!source?.length
    const points = (source?.length?source.map(([x,z]):[number,number]=>[x*10,z*10]):routeLine(route.points.map(([lng, lat]): [number, number] => { const p = project(lat, lng); return [p.x, p.z] }))).map(([x, z]) => new THREE.Vector3(x, .16, z))
    const curve = new THREE.CurvePath<THREE.Vector3>()
    for (let i = 1; i < points.length; i++) curve.add(new THREE.LineCurve3(points[i - 1], points[i]))
    const length = curve.getLength()
    const routeMaterial = new THREE.MeshBasicMaterial({ color: route.color, transparent: true, opacity: .95, depthWrite: false })
    const ribbon = new THREE.InstancedMesh(box, routeMaterial, points.length - 1)
    ribbon.name = 'Bus route line'
    ribbon.userData.routeId = route.id
    ribbon.visible = false
    const transform = new THREE.Object3D()
    points.slice(1).forEach((point, i) => {
      const a = points[i]
      transform.position.copy(a).add(point).multiplyScalar(.5).setY(.19)
      const blocked=Array.from({length:Math.ceil(a.distanceTo(point))+1},(_,j)=>a.clone().lerp(point,j/Math.max(1,Math.ceil(a.distanceTo(point))))).some(p=>inCourtArea(p.x,p.z,exclusions,.15));
      transform.scale.set(blocked?0:a.distanceTo(point) + .15, .045, geographic?1.2:.12)
      transform.rotation.y = -Math.atan2(point.z - a.z, point.x - a.x)
      transform.updateMatrix(); ribbon.setMatrixAt(i, transform.matrix)
    })
    ribbon.computeBoundingSphere()
    group.add(ribbon)
    const bus = new THREE.Group()
    bus.name = 'Miniature bus'
    group.add(bus)
    const body=new THREE.Mesh(coach.body,busPaint),windows=new THREE.Mesh(coach.glass,busGlass)
    body.castShadow=true;body.receiveShadow=true;windows.receiveShadow=true
    bus.add(body,windows,routeNumbers(route.id))
    for(const end of [-1,1]){
      const lamps=new THREE.InstancedMesh(box,end===1?busHeadlamp:busTailLamp,2)
      lamps.name=end===1?'Bus headlamps':'Bus tail lamps'
      const matrix=new THREE.Matrix4().makeScale(.2,.13,.035)
      lamps.setMatrixAt(0,matrix.setPosition(-.5,.59,end*2.435))
      lamps.setMatrixAt(1,matrix.setPosition(.5,.59,end*2.435))
      lamps.castShadow=true;lamps.receiveShadow=true;bus.add(lamps)
    }
    for (const side of [-1, 1]) {
      for (const z of [-1.48, 1.46]) {
        const wheel = new THREE.Mesh(wheelGeometry, busRubber)
        wheel.rotation.z = Math.PI / 2
        wheel.position.set(side * .76, .3, z)
        wheel.add(new THREE.Mesh(busHubGeometry,busCream))
        bus.add(wheel)
      }
    }
    bus.scale.setScalar(0)
    const otherBus = bus.clone(true)
    group.add(otherBus)
    return { id: route.id, group, vehicles: [bus, otherBus], clocks:[0,0], curve, length, ribbon, supported:!geographic||!!source?.length, offset: .25 + index * .18 }
  })

  // Keep small road users on road stretches away from the collection van's route.
  const vanPoints=routeLine(busRoutes.find(route=>route.id==='19')!.points.map(([lng,lat]):[number,number]=>{const p=project(lat,lng);return [p.x,p.z]})).map(([x,z])=>new THREE.Vector3(x,0,z))
  const vanRoad=vanPoints.slice(1).map((point,i)=>new THREE.Line3(vanPoints[i],point))
  const closest=new THREE.Vector3()
  // `lane` is the offset to the left of travel: positive keeps to the left, as in the UK.
  function roadPoint(curve:THREE.CurvePath<THREE.Vector3>,length:number,distance:number,cycling:boolean,direction=1,lane=1){
    const t=distance/length,p=curve.getPointAt(t),tangent=curve.getTangentAt(Math.min(.99999,Math.max(.00001,t)))
    const offset=(cycling?1.35:2.1)*lane*direction
    p.x+=tangent.z*offset;p.z-=tangent.x*offset
    return {p,tangent}
  }
  function safeStretches(curve:THREE.CurvePath<THREE.Vector3>,length:number,cycling:boolean){
    const spans:{start:number;end:number}[]=[]
    let start:number|null=null
    for(let distance=0;distance<=length;distance+=2){
      const {p}=roadPoint(curve,length,Math.min(distance,length),cycling)
      const back=roadPoint(curve,length,Math.min(distance,length),cycling,-1).p
      // Stretches avoid the van's route and, in both lanes, the court enclosures.
      const clear=vanRoad.every(segment=>segment.closestPointToPoint(p,true,closest).distanceTo(p)>10)&&!inCourtArea(p.x,p.z,exclusions,2.6)&&!inCourtArea(back.x,back.z,exclusions,2.6)
      if(clear&&start===null)start=distance
      if((!clear||distance>=length)&&start!==null){const end=Math.min(distance,length);if(end-start>65)spans.push({start:start+3,end:end-3});start=null}
    }
    if(start!==null&&length-start>65)spans.push({start:start+3,end:length-3})
    return spans
  }
  const traffic: {model:THREE.Group;curve:THREE.CurvePath<THREE.Vector3>;length:number;speed:number;distance:number;start:number;end:number;wheels:THREE.Object3D[];pedal?: (distance:number)=>void;cycling:boolean;direction:number;turn:number;heading:number|null}[]=[]
  const carPaint=['#b86753','#e3d9bd','#506c70']
  const carShell=new RoundedBoxGeometry(1,1,1,2,.09)
  const carCabin=box.clone(),cabinPositions=carCabin.getAttribute('position')
  for(let v=0;v<cabinPositions.count;v++)if(cabinPositions.getY(v)>0){
    cabinPositions.setX(v,cabinPositions.getX(v)*.80);cabinPositions.setZ(v,cabinPositions.getZ(v)*.76)
  }
  carCabin.computeVertexNormals()
  const carTrimMaterial=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.65,metalness:.1})
  const carWheelGeometry=new THREE.CylinderGeometry(.27,.27,.13,12)
  const carHubGeometry=new THREE.CylinderGeometry(.135,.135,.145,8)
  for(let i=0;i<5;i++){
    const cycling=i>=3, route=routes.find(r=>r.id===(i===0?'30':i===1?'43':i===2?'393':i===3?'43':'393'))??routes[0]
    const model=new THREE.Group();model.name=cycling?'Miniature cyclist':'Miniature car';activity.add(model)
    const wheels:THREE.Object3D[]=[]
    let pedal:((distance:number)=>void)|undefined
    if(cycling){
      const cyclist=createMiniatureCyclist(i===3?'#547d77':'#d9b767',i)
      // The outer group retains the route's heading and exact safe position.
      cyclist.root.name='Bicycle and rider';model.add(cyclist.root)
      wheels.push(...cyclist.wheels);pedal=cyclist.advance
    }else{
      const paint=new THREE.MeshStandardMaterial({color:carPaint[i],roughness:.48,metalness:.1,envMapIntensity:.8})
      const glass=new THREE.MeshStandardMaterial({color:'#44616a',roughness:.22,metalness:.1,envMapIntensity:1.1})
      const carBody=new THREE.Mesh(carShell,paint);carBody.position.y=.72;carBody.scale.set(1.42,.67,2.8);carBody.castShadow=true;model.add(carBody)
      const cabin=new THREE.Mesh(carCabin,glass);cabin.position.set(0,1.22,-.18);cabin.scale.set(1.2,.53,1.44);cabin.castShadow=true;model.add(cabin)
      const roof=new THREE.Mesh(carShell,paint);roof.position.set(0,1.51,-.18);roof.scale.set(.99,.075,1.12);model.add(roof)
      const details:{x:number;y:number;z:number;sx:number;sy:number;sz:number;color:string;rx?:number;rz?:number}[]=[]
      for(const end of [-1,1]){
        details.push({x:0,y:.54,z:end*1.405,sx:1.25,sy:.105,sz:.07,color:'#36423f'})
        details.push({x:0,y:.72,z:end*1.421,sx:.34,sy:.1,sz:.015,color:end===1?'#eee7ce':'#d8ba65'})
        // Small opaque lamps reuse the existing shared day/night materials.
        // Each pair is one batch; no new lights, textures or animation work.
        const lamps=new THREE.InstancedMesh(box,end===1?busHeadlamp:busTailLamp,2),lampTransform=new THREE.Object3D()
        lamps.name=end===1?'Car headlamps':'Car tail lamps'
        for(const side of [-1,1]){
          lampTransform.position.set(side*.48,.75,end*1.408);lampTransform.scale.set(.27,.15,.035);lampTransform.updateMatrix()
          lamps.setMatrixAt(side===-1?0:1,lampTransform.matrix)
          // The painted pillars follow the existing tapered cabin corners.
          details.push({x:side*.54,y:1.22,z:-.18+end*.6336,sx:.045,sy:.57,sz:.045,rx:-end*.315,rz:side*.223,color:carPaint[i]})
        }
        lamps.computeBoundingSphere();model.add(lamps)
      }
      for(const side of [-1,1]){
        details.push({x:side*.54,y:1.22,z:-.18,sx:.055,sy:.545,sz:.075,rz:side*.223,color:carPaint[i]})
        for(const z of [-.52,.38])details.push({x:side*.71,y:.95,z,sx:.025,sy:.035,sz:.18,color:'#d2d1c4'})
        details.push({x:side*.64,y:1.08,z:.30,sx:.15,sy:.035,sz:.045,color:'#36423f'})
        details.push({x:side*.72,y:1.10,z:.30,sx:.11,sy:.09,sz:.17,color:carPaint[i]})
        details.push({x:side*.778,y:1.10,z:.30,sx:.008,sy:.06,sz:.12,color:'#738b8d'})
        details.push({x:side*.18,y:1.13,z:.493,sx:.018,sy:.22,sz:.014,rx:-.3,rz:side*.5,color:'#36423f'})
        details.push({x:side*.713,y:.75,z:-.18,sx:.012,sy:.35,sz:.012,color:'#46514b'})
      }
      const trim=new THREE.InstancedMesh(box,carTrimMaterial,details.length),matrix=new THREE.Object3D(),tone=new THREE.Color()
      trim.name='Moving car trim'
      details.forEach((d,index)=>{
        matrix.position.set(d.x,d.y,d.z);matrix.rotation.set(d.rx||0,0,d.rz||0);matrix.scale.set(d.sx,d.sy,d.sz);matrix.updateMatrix()
        trim.setMatrixAt(index,matrix.matrix);trim.setColorAt(index,tone.set(d.color))
      })
      trim.computeBoundingSphere();model.add(trim)
      for(const x of [-.69,.69])for(const z of [-.84,.88]){
        const wheel=new THREE.Mesh(carWheelGeometry,busRubber)
        wheel.rotation.z=Math.PI/2;wheel.position.set(x,.36,z);model.add(wheel);wheels.push(wheel)
        wheel.add(new THREE.Mesh(carHubGeometry,busCream))
      }
    }
    const spans=safeStretches(route.curve,route.length,cycling)
    const span=spans[i>=3?spans.length-1:0]
    if(!span){model.visible=false;continue}
    traffic.push({model,curve:route.curve,length:route.length,speed:cycling?3.5+i*.1:7.8+i*.55,distance:span.start+(span.end-span.start)*((.12+i*.21)%1),start:span.start,end:span.end,wheels,pedal,cycling,direction:i%2?-1:1,turn:1,heading:null})
  }

  // Riders shuttle along their stretch. At each end they turn round, swinging across
  // into the opposite lane over a few metres, instead of shrinking away and respawning.
  function updateTraffic(delta:number){
    for(const rider of traffic){
      const remaining=rider.direction>0?rider.end-rider.distance:rider.distance-rider.start
      const braking=.38+.62*THREE.MathUtils.smoothstep(remaining,0,9)
      const step=delta*rider.speed*braking
      let next=rider.distance+step*rider.direction
      if(next>rider.end){next=rider.end-(next-rider.end);rider.direction=-1;rider.turn=0}
      else if(next<rider.start){next=rider.start+(rider.start-next);rider.direction=1;rider.turn=0}
      rider.turn=Math.min(1,rider.turn+step/7)
      const swing=rider.turn*rider.turn*(3-2*rider.turn)
      const {p,tangent}=roadPoint(rider.curve,rider.length,next,rider.cycling,rider.direction,swing*2-1)
      const dx=p.x-rider.model.position.x,dz=p.z-rider.model.position.z
      rider.distance=next
      if(rider.heading===null)rider.heading=Math.atan2(tangent.x*rider.direction,tangent.z*rider.direction)
      else if(dx*dx+dz*dz>1e-6){
        const target=Math.atan2(dx,dz)
        const turnBy=Math.atan2(Math.sin(target-rider.heading),Math.cos(target-rider.heading))
        rider.heading+=turnBy*Math.min(1,delta*6)
      }
      // Tyre bottoms meet the .11-high carriageway instead of hovering over it.
      rider.model.position.copy(p).setY(rider.cycling?.085:.02)
      rider.model.rotation.y=rider.heading
      for(const wheel of rider.wheels)wheel.rotation.x+=step/.28
      rider.pedal?.(step)
    }
  }

  let previousBusTime=0
  let ride:{id:string;start:number;end:number;elapsed:number;duration:number;walkMetres:number}|null=null
  function updateBuses(time: number) {
    const delta=Math.min(.1,Math.max(0,time-previousBusTime));previousBusTime=time
    for (const route of routes) {
      if(!route.group.visible)continue
      route.vehicles.forEach((bus, index) => {
        const clock=route.clocks[index]+delta,phase=((route.offset*2+index+clock*7.2/route.length)%2+2)%2
        let direction=phase<1?1:-1,t=phase<1?phase:2-phase
        const riding=index===0&&ride?.id===route.id
        if(riding&&ride){t=THREE.MathUtils.lerp(ride.start,ride.end,Math.min(1,(ride.elapsed+delta)/ride.duration));direction=Math.sign(ride.end-ride.start)||1}
        const p=route.curve.getPoint(t),tangent=route.curve.getTangentAt(Math.min(.99999,Math.max(.00001,t)))
        // A continuous lane swing at either end replaces the old shrink/respawn.
        const lane=geographic?direction*1.25:.72*Math.tanh(Math.sin(phase*Math.PI)*30)
        p.x+=tangent.z*lane;p.z-=tangent.x*lane
        const heading=Math.atan2(tangent.x*direction,tangent.z*direction)
        const angle=bus.rotation.y+Math.atan2(Math.sin(heading-bus.rotation.y),Math.cos(heading-bus.rotation.y))*(delta>0?Math.min(1,delta*7):1)
        let advanced=true,rotation=angle
        if(trafficSpace){
          const tour=riding&&!!ride&&ride.elapsed<ride.duration
          const next={x:p.x*.1,z:p.z*.1,heading:angle,halfWidth:.112,halfLength:.37,tour},current={...next,x:bus.position.x*.1,z:bus.position.z*.1,heading:bus.rotation.y}
          const move=bus.scale.x===0?(trafficSpace.move(trafficScope+route.id+':'+index,next)?{pose:next,offset:0,advanced:true}:null):moveRoadTraffic(trafficSpace,trafficScope+route.id+':'+index,current,next,bus.userData.passingOffset??0,delta)
          if(!move)return
          bus.userData.passingOffset=move.offset;advanced=move.advanced;rotation=move.pose.heading;p.x=move.pose.x*10;p.z=move.pose.z*10
        }
        if(advanced){route.clocks[index]=clock;if(riding&&ride)ride.elapsed+=delta}
        const scale=geographic?1.5:.3,distance=advanced&&bus.scale.x!==0?bus.position.distanceTo(p):0
        for(const child of bus.children)if(child instanceof THREE.Mesh&&child.geometry===wheelGeometry)child.rotation.x+=distance/(scale*.28)
        bus.rotation.y=rotation
        bus.position.copy(p);bus.scale.setScalar(scale)
      })
    }
  }

  let busTime = 0
  updateBuses(0)
  updateTraffic(0)
  return {
    root,
    setActivity(visible: boolean) { activity.visible = visible },
    startBusRide(id: string, near: THREE.Vector3) {
      const route=routes.find(route=>route.id===id)
      if(!route?.supported)return false
      const local=root.worldToLocal(near.clone())
      let nearest=0,distance=Infinity
      for(let i=0;i<=400;i++){
        const t=i/400,d=route.curve.getPoint(t).distanceToSquared(local)
        if(d<distance){nearest=t;distance=d}
      }
      // Begin a short ride before the closest approach to the court, on the
      // existing route. The tour clock stops the bus at that road-side approach.
      const span=Math.min(220/route.length,.25),start=nearest>=span?nearest-span:nearest+span
      trafficSpace?.release(trafficScope+id+':0');route.vehicles[0].userData.passingOffset=0
      let clearStart=start
      if(trafficSpace){
        let placed=false
        for(let step=0;step<30;step++){
          const t=THREE.MathUtils.clamp(start+(start<nearest?-1:1)*step*4/route.length,0,1),p=route.curve.getPoint(t),d=route.curve.getTangentAt(t),direction=Math.sign(nearest-t)||1,heading=Math.atan2(d.x*direction,d.z*direction)
          p.x+=d.z*direction*1.25;p.z-=d.x*direction*1.25
          if(trafficSpace.move(trafficScope+id+':0',{x:p.x*.1,z:p.z*.1,heading,halfWidth:.112,halfLength:.37})){clearStart=t;route.vehicles[0].position.copy(p);route.vehicles[0].rotation.y=heading;placed=true;break}
        }
        if(!placed)return false
      }
      ride={id,start:clearStart,end:nearest,elapsed:0,duration:45,walkMetres:Math.round(Math.sqrt(distance)/10)*10}
      updateBuses(busTime)
      return true
    },
    rideProgress(){return ride?{id:ride.id,progress:Math.min(1,ride.elapsed/ride.duration),walkMetres:ride.walkMetres}:null},
    busPosition(id: string, target: THREE.Vector3) {
      const bus = routes.find(route => route.id === id)?.vehicles[0]
      if (!bus) return false
      root.updateMatrixWorld(true)
      bus.getWorldPosition(target)
      return true
    },
    setBuses(visible: boolean) { buses.visible = visible;if(!visible)trafficSpace?.release(trafficScope) },
    setBusRoute(id: string | null) {
      for (const route of routes) {
        route.group.visible = route.supported&&(id === null || route.id === id)
        if(!route.group.visible)trafficSpace?.release(trafficScope+route.id+':')
        route.ribbon.visible = id === route.id
      }
    },
    setNight(night: boolean) { busGlass.emissiveIntensity = night ? .55 : .08;busHeadlamp.emissiveIntensity=night?1:.03;busTailLamp.emissiveIntensity=night?.65:.02 },
    animate(delta: number, runActivity: boolean, runBuses: boolean) {
      if (runActivity && activity.visible) { activityTime += delta; updateActivity(activityTime);updateTraffic(delta) }
      if (runBuses && buses.visible) { busTime += delta;updateBuses(busTime) }
    },
  }
}
