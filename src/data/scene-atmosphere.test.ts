import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { createTownLife } from '../scene/createTownLife.ts'
import { createSpectatorKit } from '../scene/mapFurniture.ts'
import { mappedCourtPosition } from '../scene/mappedVenue.ts'
import { curvedRow, straightRow } from '../scene/standRows.ts'
import { createStandSpectators, spectatorRow } from '../scene/standSpectators.ts'
import { lightCycle, skyPosition, updateSceneLight } from '../scene/sceneAtmosphere.ts'

test('venue-only life animates players and balls, pauses, and never projects transport', () => {
  const world = createTownLife([{ center: new THREE.Vector3(10, 0, 20), rotation: 0, scale: 1.25, halfLength: 9.5 }], [], () => { throw new Error('Venue scenes must not construct Islington transport') }, [], false)
  const meshes: THREE.InstancedMesh[] = []
  world.root.traverse(node => { if (node instanceof THREE.InstancedMesh) meshes.push(node) })
  assert.ok(!meshes.some(mesh => mesh.geometry.name === 'Ball crew heads'))
  const snapshot = () => meshes.map(mesh => Array.from(mesh.instanceMatrix.array))
  const before = snapshot()
  world.animate(.8, true, false)
  assert.notDeepEqual(snapshot(), before)
  const moving = snapshot()
  world.animate(20, false, false)
  assert.deepEqual(snapshot(), moving)
  // Groundstrokes can travel past the painted baseline before the return.
  const balls = meshes.find(mesh => mesh.count === 1)!
  const matrix = new THREE.Matrix4(), position = new THREE.Vector3()
  for (let i = 0; i < 200; i++) {
    world.animate(.08, true, false)
    balls.getMatrixAt(0, matrix); position.setFromMatrixPosition(matrix)
    assert.ok(Math.abs(position.z - 20) <= (9.5 + 1) * 1.25)
  }
})

test('town and Atlas players land level and alternate support feet between split steps', () => {
  for (const scale of [.1, 1.25]) {
    const groundY = .016
    const life = createTownLife([{center:new THREE.Vector3(), rotation:.72, scale, groundY}], [], () => new THREE.Vector3(), [], false)
    let shoes!: THREE.InstancedMesh
    life.root.traverse(node => {
      if (node instanceof THREE.InstancedMesh && node.geometry.name === 'Court shoe') shoes = node
    })
    shoes.geometry.computeBoundingBox()
    const sole = shoes.geometry.boundingBox!.min.y
    const lifted = new Set<number>(), matrix = new THREE.Matrix4()
    for (let frame = 0; frame < 384; frame++) {
      for (let player = 0; player < 2; player++) {
        const fromSplit = Math.abs((frame+96*player)%192-96)
        let support = Infinity
        for (let foot = 2*player; foot < 2*player+2; foot++) {
          shoes.getMatrixAt(foot, matrix)
          assert.ok(Math.abs(matrix.elements[5]/scale-1)<1e-5, 'soles stay level as the legs open')
          const gap = (matrix.elements[13]-groundY)/scale + sole
          if (fromSplit >= 8 && gap > .032) lifted.add(foot)
          support = Math.min(support, gap)
        }
        if (fromSplit === 0) assert.ok(support > .035)
        if (fromSplit >= 8) assert.ok(Math.abs(support)<.0001, 'one shoe supports the player')
      }
      life.animate(1/60, true, false)
    }
    assert.equal(lifted.size, 4)
  }
})

test('wide map returns keep the support shoe steady and the ankles apart during recovery', () => {
  for (const scale of [.1, 1.25]) {
    const life = createTownLife([{center:new THREE.Vector3(), rotation:.72, scale, groundY:0, singles:4.1}], [], () => new THREE.Vector3(), [], false)
    let shoes!: THREE.InstancedMesh
    life.root.traverse(node => {
      if (node instanceof THREE.InstancedMesh && node.geometry.name === 'Court shoe') shoes = node
    })
    const matrix = new THREE.Matrix4()
    const previous = Array.from({length:4}, () => new THREE.Vector3())
    let slide = 0, planted = 0
    for (let frame = 0; frame < 8*96; frame++) {
      for (let index = 0; index < 4; index++) {
        shoes.getMatrixAt(index, matrix)
        const sole = new THREE.Vector3(0,-.04,0).applyMatrix4(matrix).divideScalar(scale)
        const last = previous[index]
        if (frame && sole.y < .0002 && last.y < .0002) {
          slide += sole.distanceTo(last)
          planted++
        }
        if (index % 2) {
          const other = previous[index-1]
          assert.ok(Math.hypot(sole.x-other.x,sole.z-other.z) > .19, 'keep separate shoe tracks')
        }
        last.copy(sole)
      }
      life.animate(1/60, true, false)
    }
    assert.ok(slide/planted < .006, 'limit average sole travel during ground contact at 60 fps')
  }
})

test('map players keep both shoes planted as the shoulders turn through contact', () => {
  for (const scale of [.1, 1.25]) {
    const life = createTownLife([{center:new THREE.Vector3(), rotation:.72, scale}], [], () => new THREE.Vector3(), [], false)
    const meshes: THREE.InstancedMesh[] = []
    life.root.traverse(node => { if (node instanceof THREE.InstancedMesh) meshes.push(node) })
    const shoes = meshes.find(m => m.geometry.name === 'Court shoe')!
    const bodies = meshes.find(m => m.geometry.name === 'Rally whites')!
    const matrix = new THREE.Matrix4()
    let time = 0
    for (const shot of [1, 2, 4, 5]) {
      const player = shot % 2
      const pose = (phase: number) => {
        const next = (shot + phase) * 1.6
        life.animate(next - time, true, false)
        time = next
        bodies.getMatrixAt(player, matrix)
        const facing = new THREE.Vector3().setFromMatrixColumn(matrix, 2).normalize()
        const feet = [0,1].map(leg => {
          shoes.getMatrixAt(2*player+leg, matrix)
          return new THREE.Vector3(0,-.04,.1).applyMatrix4(matrix)
        })
        return { facing, feet }
      }
      const before = pose(-.18), hit = pose(0), after = pose(.18)
      assert.ok(before.facing.angleTo(after.facing) > .9)
      for (const side of [0,1]) for (const frame of [before,after])
        assert.ok(frame.feet[side].distanceTo(hit.feet[side]) < .002*scale, 'steady toes through the swing')
    }
  }
})

test('both map players support the throat at the split, then release for each stroke', () => {
  for (const scale of [.1, 1.25]) {
    const rotation = -.73, center = new THREE.Vector3(15, 0, -27)
    const life = createTownLife([{center, rotation, scale}], [], () => new THREE.Vector3(), [], false)
    const meshes: THREE.InstancedMesh[] = []
    life.root.traverse(node => { if (node instanceof THREE.InstancedMesh) meshes.push(node) })
    const joints = meshes.find(m => m.geometry.type === 'SphereGeometry')!
    const bodies = meshes.find(m => m.geometry.name === 'Rally whites')!
    const rackets = meshes.find(m => m.geometry.name === 'Rally racquet')!
    const matrix = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0)
    // The wrists share the joint batch. Each pair is ordered from -X to +X.
    const wrists: number[] = []
    for (let i = 0; i < joints.count; i++) {
      joints.getMatrixAt(i, matrix)
      const size = new THREE.Vector3().setFromMatrixScale(matrix).divideScalar(scale)
      if (size.distanceTo(new THREE.Vector3(.05, .055, .055)) < .0001) wrists.push(i)
    }
    assert.equal(wrists.length, 4)
    let time = 0
    for (const shot of [1, 2, 4, 5]) {
      const player = shot % 2
      const wrist = (phase: number) => {
        const next = (shot + phase) * 1.6
        life.animate(next - time, true, false)
        time = next
        joints.getMatrixAt(player ? wrists[3] : wrists[0], matrix)
        return new THREE.Vector3().setFromMatrixPosition(matrix)
      }
      const hand = (phase: number) => {
        const point = wrist(phase)
        bodies.getMatrixAt(player, matrix)
        const origin = new THREE.Vector3().setFromMatrixPosition(matrix)
        return point.sub(origin).divideScalar(scale).applyAxisAngle(up, -rotation - player*Math.PI)
      }
      if (shot === 1 || shot === 4) {
        const split = wrist(-1)
        rackets.getMatrixAt(player, matrix)
        assert.ok(split.distanceTo(new THREE.Vector3(.139,0,0).applyMatrix4(matrix)) < .003*scale,
          'guide hand rests on the finishing tape while waiting for the next ball')
      }
      const ready = hand(-.2), hit = hand(0), finish = hand(.2)
      if (shot <= 2) {
        assert.ok(ready.y > .7 && ready.z > .3, 'reach towards the incoming ball at chest height')
        assert.ok(ready.z > hit.z && hit.z > finish.z, 'draw the free hand in through contact')
      } else {
        assert.ok(hit.z < -.25 && finish.z < -.2, 'extend behind the player on the backhand')
        assert.ok(finish.y > hit.y && hit.y > ready.y, 'open the arm as the racquet comes forward')
      }
    }
  }
})

test('rotated town and club rallies meet the strings, clear the net and bounce on the surface', () => {
  for (const court of [
    { scale: .1, groundY: .016, halfLength: 11.8, singles: 4.1, rotation: -.77 },
    { scale: 1.25, groundY: .23, halfLength: 9.5, singles: 3.3, rotation: 2.1 },
  ]) {
    const center = new THREE.Vector3(12, 0, -7)
    const life = createTownLife([{ ...court, center }], [], () => new THREE.Vector3(), [], false)
    const meshes: THREE.InstancedMesh[] = []
    life.root.traverse(node => { if (node instanceof THREE.InstancedMesh) meshes.push(node) })
    const rackets = meshes.find(mesh => mesh.geometry.name === 'Rally racquet')!
    const uniforms = meshes.find(mesh => mesh.geometry.name === 'Rally whites')!
    const ball = meshes.find(mesh => mesh.count === 1)!
    assert.equal(rackets.count, 2)
    const matrix = new THREE.Matrix4()
    const position = () => {
      ball.getMatrixAt(0, matrix)
      return new THREE.Vector3().setFromMatrixPosition(matrix)
    }
    ball.getMatrixAt(0, matrix)
    const radius = new THREE.Vector3().setFromMatrixScale(matrix).x
    const flight = 1.6
    const toCourt = new THREE.Matrix4().makeRotationY(court.rotation).setPosition(center).scale(new THREE.Vector3().setScalar(court.scale)).invert()
    let widest = 0
    for (let shot = 0; shot < 8; shot++) {
      // The Blender frame points along local X with the strings facing +Z.
      const centre = position()
      const end = shot % 2 ? 1 : -1
      const hit = centre.clone().applyMatrix4(toCourt)
      assert.ok(end * hit.z > court.halfLength, 'contact behind the baseline')
      widest = Math.max(widest, Math.abs(hit.x))
      uniforms.getMatrixAt(shot % 2, matrix)
      const body = new THREE.Vector3().setFromMatrixPosition(matrix).applyMatrix4(toCourt)
      const toBody = matrix.clone().invert()
      // The first two shots are forehands at opposite ends. A lefty
      // facing a righty reaches towards the same sideline on each.
      if (shot < 2) assert.ok(hit.x > body.x + .4)
      rackets.getMatrixAt(shot % 2, matrix)
      const fist = new THREE.Vector3().setFromMatrixPosition(matrix).applyMatrix4(toBody)
      assert.ok(-end * fist.x > .05, 'hold the frame in opposite hands throughout both strokes')
      assert.ok(matrix.determinant() > 0, 'keep outward winding on instanced racquets')
      const local = centre.applyMatrix4(matrix.invert())
      assert.ok(local.distanceTo(new THREE.Vector3(.43, 0, radius / court.scale)) < .0001)
      const net = .76 * .5 / .82
      life.animate(flight * net, true, false)
      assert.ok(Math.abs(position().applyMatrix4(toCourt).z) < .01)
      assert.ok(position().y - radius > court.groundY + 1.07 * court.scale)
      life.animate(flight * (.76 - net), true, false)
      assert.ok(Math.abs(position().y - radius - court.groundY) < .00001)
      const bounce = -end * position().applyMatrix4(toCourt).z
      assert.ok(bounce > court.halfLength * .54 && bounce < court.halfLength, 'bounce between service line and baseline')
      life.animate(flight * .24, true, false)
    }
    assert.ok(widest > court.singles / 2 && widest < court.singles)
  }
})

test('courtside characters stay seated and follow the ball on rotated courts, including after a pause', () => {
  for (const role of ['park','wimbledon','queens'] as const) {
    const park = role === 'park', scale = park ? .1 : 1, rotation = .78
    const center = new THREE.Vector3(17, 0, -6)
    const seat = new THREE.Matrix4().makeRotationY(rotation).scale(new THREE.Vector3().setScalar(scale)).setPosition(center)
      .multiply(new THREE.Matrix4().makeTranslation(park ? -9 : 9, park ? .076 : .18, 0))
    if (park) seat.multiply(new THREE.Matrix4().makeRotationY(Math.PI))
    const life = createTownLife([{ center, rotation, scale, halfLength: 10, nightPlayable: false, courtside: { role, seat } }],
      [], () => new THREE.Vector3(), [], false)
    const meshes: THREE.InstancedMesh[] = []
    life.root.traverse(node => { if (node instanceof THREE.InstancedMesh) meshes.push(node) })
    const body = meshes.find(m => m.geometry.name === 'Courtside figure')!
    const head = meshes.find(m => m.geometry.name === 'Courtside headwear')!
    const matrix = new THREE.Matrix4()
    const local = (mesh: THREE.InstancedMesh) => {
      mesh.getMatrixAt(0, matrix)
      return seat.clone().invert().multiply(matrix)
    }
    assert.ok(body && head)
    const forward = () => new THREE.Vector3(-1, 0, 0).transformDirection(local(head))
    const start = forward()
    assert.ok(start.x < -.5 && (park ? start.z > .25 : start.z < -.25))
    life.animate(1.6, true, false)
    const end = local(head)
    assert.ok(forward().x < -.5 && start.z * forward().z < 0)
    const identity = new THREE.Matrix4()
    assert.ok(local(body).elements.every((v,i) => Math.abs(v-identity.elements[i]) < .0001))
    life.animate(2, false, false)
    assert.deepEqual(local(head), end)
    life.setNight(true)
    assert.equal(local(head).determinant(), 0)
    assert.equal(local(body).determinant(), 0)
    life.setNight(false)
    assert.deepEqual(local(head), end)
  }
})

test('ball crews clear the nets and backboards and follow their rally on each show court', () => {
  for (const [club, stop] of [
    ['wimbledon','centre'], ['wimbledon','number-one'], ['wimbledon','number-two'],
    ['wimbledon','number-three'], ['queens','arena'],
  ] as const) {
    const court = mappedCourtPosition(club,stop)
    assert.ok('angle' in court)
    const center = new THREE.Vector3(court.x,0,court.z)
    const frame = new THREE.Matrix4().makeRotationY(court.angle).setPosition(court.x,.18,court.z)
    const doubles = court.width/2, fenceZ = court.depth/.88/2 + 4.8
    const nightPlayable = stop === 'centre' || stop === 'number-one'
    let rally=0
    const life = createTownLife([{
      center, rotation:court.angle, scale:1.25, groundY:.23, halfLength:court.depth/2/1.25, singles:doubles*.75/1.25,
      nightPlayable, crew:{club,frame,doubles,fenceZ,showRally:shots=>{rally=shots}},
    }], [], () => new THREE.Vector3(), [], false)
    assert.equal(rally,1)
    const meshes = new Map<string,THREE.InstancedMesh>()
    life.root.traverse(n => { if (n instanceof THREE.InstancedMesh) meshes.set(n.geometry.name,n) })
    const local = (name:string, i:number) => {
      const matrix = new THREE.Matrix4()
      meshes.get(name)!.getMatrixAt(i,matrix)
      return frame.clone().invert().multiply(matrix)
    }
    assert.equal(meshes.get('Ball crew heads')?.count,6)
    assert.equal(meshes.get('Spare tennis balls')?.count,4)
    for (const [name,count] of [['Kneeling net crew',2],['Baseline crew',4]] as const) {
      const mesh = meshes.get(name)!
      assert.equal(mesh.count,count)
      mesh.geometry.computeBoundingBox()
      for (let i=0;i<count;i++) {
        const {min,max} = mesh.geometry.boundingBox!.clone().applyMatrix4(local(name,i))
        assert.ok(Math.abs(min.y) < .0001)
        if (name === 'Kneeling net crew') {
          assert.ok(min.x > doubles+.4 || max.x < -doubles-.4)
          assert.ok(Math.max(Math.abs(min.x),Math.abs(max.x)) < doubles+2.6)
          assert.ok(min.z > -1.2 && max.z < 1.2)
        } else {
          assert.ok(min.z > court.depth/2 || max.z < -court.depth/2)
          assert.ok(Math.max(Math.abs(min.z),Math.abs(max.z)) < fenceZ-.8)
          // The clock cases extend 3.9 m in from the side boards.
          assert.ok(Math.max(Math.abs(min.x),Math.abs(max.x)) < court.width/.88/2 + 4.8 - 3.9)
        }
      }
    }
    const gaze = () => new THREE.Vector3(0,0,1).transformDirection(local('Ball crew heads',0))
    const start = gaze(), stance = local('Kneeling net crew',0)
    life.animate(1.6,true,false)
    assert.ok(start.x > 0 && gaze().x > 0 && start.z*gaze().z < 0)
    assert.deepEqual(local('Kneeling net crew',0),stance)
    const held = local('Ball crew heads',0)
    assert.equal(rally,2)
    life.animate(2,false,false)
    assert.deepEqual(local('Ball crew heads',0),held)
    assert.equal(rally,2)
    life.setNight(true)
    assert.equal(rally,nightPlayable?2:0)
    for (let i=0;i<6;i++) assert.equal(local('Ball crew heads',i).determinant() > 0,nightPlayable)
    life.setNight(false)
    assert.equal(rally,2)
    assert.deepEqual(local('Ball crew heads',0),held)
    let ball:THREE.InstancedMesh
    life.root.traverse(n=>{if(n instanceof THREE.InstancedMesh && n.count===1 && n.geometry.type==='IcosahedronGeometry')ball=n})
    const position = (m: THREE.Matrix4) => new THREE.Vector3().setFromMatrixPosition(m)
    function currentBall() {
      const m=new THREE.Matrix4()
      ball.getMatrixAt(0,m)
      return position(frame.clone().invert().multiply(m))
    }
    let time=1.6
    const go=(next:number)=>{life.animate(next-time,true,false);time=next}
    // A long step into the second point must not leave a second runner.
    for(const i of [0,1]){
      const net=7.2+i*11.9
      go(net+1.2)
      assert.equal(rally,5)
      assert.ok(local('Runner polo',i).determinant()>0)
      assert.equal(local('Runner polo',1-i).determinant(),0)
      assert.equal(local('Kneeling net crew',i).determinant(),0)
      assert.ok(local('Kneeling net crew',1-i).determinant()>0)
      const moving=position(local('Runner polo',i))
      assert.ok(Math.abs(moving.x)>2 && Math.abs(moving.x)<doubles+1.22)
      assert.ok(moving.z*currentBall().z>0)
      go(net+2.159)
      const resting=currentBall()
      go(net+2.161)
      assert.ok(currentBall().distanceTo(resting)<.05)
      go(net+3.2)
      const collected=currentBall()
      assert.ok(collected.y>.4 && Math.abs(collected.x)>Math.abs(resting.x)+1)
      assert.ok(collected.distanceTo(position(local('Runner polo',i)))<.72)
      life.animate(5,false,false)
      assert.deepEqual(currentBall(),collected)
      life.setNight(true)
      assert.equal(local('Runner polo',i).determinant()>0,nightPlayable)
      life.setNight(false)
      assert.deepEqual(currentBall(),collected)
      go(net+4.72)
      assert.equal(rally,1)
      assert.equal(local('Runner polo',i).determinant(),0)
      assert.deepEqual(local('Kneeling net crew',0),stance)
      assert.ok(Math.abs(currentBall().z)>court.depth/2)
    }
  }
})

test('spectator groups leave seats open and never occupy stairs on straight or oval tiers', () => {
  const layout = (oval: boolean) => {
    const seated: number[] = []
    let seats = 0
    for (let row = 0; row < 7; row++) {
      const take = spectatorRow(9917 * (row + 1))
      const place = (_x:number, _z:number, _angle:number, aisle:boolean) => {
        if (take(aisle)) {
          assert.equal(aisle, false)
          seated.push(seats)
        }
        if (!aisle) seats++
      }
      if (oval) curvedRow(13 + row, 21 + row, place)
      else straightRow(19 + row, 25 + row, Math.PI / 2, 9, place)
    }
    assert.ok(seated.length > seats * .08 && seated.length < seats * .3)
    assert.ok(seated.some((seat, i) => seat === seated[i - 1] + 1))
    return seated
  }
  for (const oval of [false,true]) assert.deepEqual(layout(oval), layout(oval))
})

test('spectators track their own rally through pause, changes in detail and night lighting', () => {
  const kit = createSpectatorKit(), paint = new THREE.MeshStandardMaterial({vertexColors:true})
  for (const [scale,lit] of [[.78,false],[1.45,true]] as const) {
    const center = new THREE.Vector3(-32, 0, 8), rotation = .76
    const stand = new THREE.Matrix4().makeRotationY(rotation).setPosition(center).scale(new THREE.Vector3().setScalar(scale))
    const seat = stand.clone().multiply(new THREE.Matrix4().makeRotationY(Math.PI/2).setPosition(19,1,0))
    const crowd = createStandSpectators([seat],kit,paint)
    const life = createTownLife([{ center, rotation, scale:1.25, halfLength:8, nightPlayable:lit, spectators:crowd }],
      [], () => new THREE.Vector3(), [], false)
    const head = crowd.root.getObjectByName(kit.head.name) as THREE.InstancedMesh
    const lap = crowd.root.getObjectByName(kit.lap.name) as THREE.InstancedMesh
    const local = (mesh:THREE.InstancedMesh) => {
      const matrix = new THREE.Matrix4()
      mesh.getMatrixAt(0,matrix)
      return seat.clone().invert().multiply(matrix)
    }
    const facing = () => new THREE.Vector3(0,0,-1).transformDirection(local(head))
    const start = facing()
    crowd.setDetail(2)
    const visible: THREE.InstancedMesh[] = []
    crowd.root.traverseVisible(n => { if (n instanceof THREE.InstancedMesh) visible.push(n) })
    assert.equal(visible.length,2)
    assert.ok(visible.reduce((n,m) => n+m.geometry.getAttribute('position').count/3,0) <= 64)
    life.animate(1.6,true,false)
    assert.deepEqual(facing(),start)
    crowd.setDetail(20)
    assert.ok(facing().x * start.x < 0 && facing().z < -.7)
    const held = local(head)
    life.animate(1,false,false)
    assert.deepEqual(local(head),held)
    life.setNight(true)
    assert.equal(crowd.root.visible,lit)
    life.setNight(false)
    assert.equal(crowd.root.visible,true)
    assert.deepEqual(local(head),held)
    const identity = new THREE.Matrix4()
    assert.ok(local(lap).elements.every((v,i) => Math.abs(v-identity.elements[i])<.0001))
    life.root.traverse(n => { if (n instanceof THREE.InstancedMesh) n.dispose() })
  }
  Object.values(kit).forEach(g => g.dispose())
  paint.dispose()
})

test('clock-led lighting changes direction across a London day and softens in rain', () => {
  const morning = lightCycle(new Date('2026-10-05T07:00:00Z'), false, 'clear')
  const evening = lightCycle(new Date('2026-10-05T16:00:00Z'), false, 'clear')
  // Light comes from the east in the morning, west in the evening.
  assert.ok(morning.direction.x > 0 && evening.direction.x < 0)
  const noon = lightCycle(new Date('2026-10-05T12:00:00Z'), false, 'clear')
  assert.ok(evening.warmth > noon.warmth && morning.warmth > noon.warmth)
  const wet = lightCycle(new Date('2026-10-05T16:00:00Z'), false, 'rain')
  assert.ok(wet.direct < evening.direct && wet.ambient > evening.ambient)
  for (const night of [false, true]) for (let hour = 0; hour < 24; hour++) {
    const cycle = lightCycle(new Date(Date.UTC(2026, 9, 5, hour)), night, 'cloud')
    assert.ok(cycle.direction.y > 0 && Number.isFinite(cycle.direct))
  }
})

test('seasonal sun elevation shortens summer shadows and stays continuous across DST', () => {
  const summer = skyPosition(new Date('2026-06-21T12:00:00Z')).sun
  const winter = skyPosition(new Date('2026-12-21T12:00:00Z')).sun
  assert.ok(summer.y > .85 && winter.y < .3 && winter.y > .2)
  assert.ok(summer.z > 0 && winter.z > 0, 'noon sun is south of London')
  const before = skyPosition(new Date('2026-10-25T00:59:59Z')).sun
  const after = skyPosition(new Date('2026-10-25T01:00:01Z')).sun
  assert.ok(before.distanceTo(after) < .001, 'civil clock change must not jump the sun')
})

test('full moon is brighter than new moon; cloud and the horizon attenuate moonlight', () => {
  // Reference lunation: new 6 Jan 2000, full 21 Jan 2000.
  const fullDate = new Date('2000-01-21T00:00:00Z')
  const newDate = new Date('2000-01-06T00:00:00Z')
  const full = lightCycle(fullDate, true, 'clear')
  const dark = lightCycle(newDate, true, 'clear')
  const cloud = lightCycle(fullDate, true, 'cloud')
  assert.ok(full.illumination > .99 && dark.illumination < .02)
  assert.ok(full.moonAboveHorizon && full.direct > .6)
  assert.ok(full.direct > dark.direct && full.ambient > dark.ambient)
  assert.ok(cloud.direct < full.direct && cloud.ambient < full.ambient)
  assert.equal(dark.direct, 0, 'a moon below the horizon casts no moonlight')
})

test('manual day/night remain usable without pretending the override is live time', () => {
  assert.equal(lightCycle(new Date('2026-06-21T00:00:00Z'), false, 'clear').preview, true)
  assert.equal(lightCycle(new Date('2026-06-21T12:00:00Z'), true, 'clear').preview, true)
  assert.equal(lightCycle(new Date('2026-06-21T12:00:00Z'), false, 'clear').preview, false)
})

test('moving the camera target preserves lighting direction and night lighting stays cool', () => {
  const sun = new THREE.DirectionalLight(), ambient = new THREE.HemisphereLight()
  const date = new Date('2026-10-05T21:00:00Z'), a = new THREE.Vector3(), b = new THREE.Vector3(100, 0, -80)
  updateSceneLight(sun, ambient, a, 300, date, true, 'clear')
  const direction = sun.position.clone().sub(sun.target.position)
  updateSceneLight(sun, ambient, b, 300, date, true, 'clear')
  assert.ok(direction.distanceTo(sun.position.clone().sub(sun.target.position)) < 1e-8)
  assert.ok(sun.color.b > sun.color.r)
  assert.deepEqual(sun.target.position.toArray(), b.toArray())
})

test('both map players follow the flight and dip their heads for the bounce at either court scale', () => {
  for (const scale of [.1, 1.25]) {
    const court = { center:new THREE.Vector3(12,0,-4), scale, rotation:-.67, halfLength:11.8, singles:4.1 }
    const life = createTownLife([court], [], () => new THREE.Vector3(), [], false)
    const meshes: THREE.InstancedMesh[] = []
    life.root.traverse(node => { if (node instanceof THREE.InstancedMesh) meshes.push(node) })
    const joints = meshes.find(m => m.geometry.type === 'SphereGeometry')!
    const matrix = new THREE.Matrix4(), heads: number[] = []
    for (let i = 0; i < joints.count; i++) {
      joints.getMatrixAt(i, matrix)
      const size = new THREE.Vector3().setFromMatrixScale(matrix).divideScalar(scale)
      if (size.distanceTo(new THREE.Vector3(.105,.105,.105)) < .0001) heads.push(i)
    }
    assert.equal(heads.length, 2)
    const gaze = (index:number) => {
      joints.getMatrixAt(index, matrix)
      return new THREE.Vector3(0,0,1).transformDirection(matrix)
    }
    const previous = heads.map(gaze)
    for (let frame = 1; frame <= 8*96; frame++) {
      life.animate(1/60, true, false)
      for (const [i, head] of heads.entries()) {
        const looking = gaze(head)
        assert.ok(looking.angleTo(previous[i]) < .12, 'keep the gaze steady through the shoulder turn')
        if (frame%96 === 42) assert.ok(looking.y > 0, 'look up over the net')
        if (frame%96 === 73 && Math.floor(frame/96)%2 !== i) assert.ok(looking.y < -.06, 'watch the bounce')
        previous[i] = looking
      }
    }
    life.animate(1, false, false)
    assert.deepEqual(heads.map(gaze), previous)
  }
})

test('map and club contact shadows stay on the court and disappear with the rally', () => {
  for (const scale of [.1, 1.25]) {
    const groundY = scale === .1 ? .016 : .23
    const court = { center:new THREE.Vector3(12,0,-4), scale, groundY, rotation:-.67, nightPlayable:false }
    const life = createTownLife([court], [], () => new THREE.Vector3(), [], false)
    const objects: THREE.InstancedMesh[] = []
    life.root.traverse(node => { if (node instanceof THREE.InstancedMesh) objects.push(node) })
    const shade = objects.find(m => m.name === 'Rally contact shadows')!
    const ball = objects.find(m => m.geometry.type === 'IcosahedronGeometry')!
    const shoes = objects.find(m => m.geometry.name === 'Court shoe')!
    assert.equal(shade?.count, 5)
    assert.equal(shade.castShadow, false)
    const matrix = new THREE.Matrix4(), source = new THREE.Matrix4()
    const widths = []
    for (const delta of [.8,.416]) {
      life.animate(delta,true,false)
      for (let i=0;i<5;i++){
        shade.getMatrixAt(i,matrix)
        if(i)shoes.getMatrixAt(i-1,source)
        else ball.getMatrixAt(0,source)
        const point = new THREE.Vector3(0,0,i?.034:0).applyMatrix4(source)
        assert.ok(Math.hypot(matrix.elements[12]-point.x,matrix.elements[14]-point.z)<1e-5)
        assert.ok(Math.abs(matrix.elements[13]-groundY)<.02*scale)
        if(!i)widths.push(matrix.elements[0])
      }
    }
    assert.ok(widths[1]>widths[0],'more contact shade at the bounce')
    life.setPlaying?.(0)
    assert.equal(shade.count,0)
    life.setPlaying?.()
    assert.equal(shade.count,5)
    life.setNight?.(true)
    assert.equal(shade.count,0)
  }
})
