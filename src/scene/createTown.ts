import * as THREE from 'three'
import { pedestrianPaths, roundedWalkPath, courtWalkApproaches } from './pedestrianPaths'
import { routeStreetAroundCourts, routeStreetAroundParks, streetEndConnections, streetBendTriangles, streetCornerFillets, streetCornerBorder, streetCornerEdgeClipper, streetPavementWidth, streetDashPieces, streetEdgePieces, parkAvenuePaths, type StreetSegment, type StreetCorner } from './streetNetwork'
import { createHighbury } from './createHighbury'
import { createCourtLighting } from './createCourtLighting'
import { createMiniatureMaterials, cloneArchitecturalFinish, cloneWorldArchitecturalFinish, SHADOW_PROXY_LAYER } from './miniatureMaterials'
import { courtAreas, inCourtArea, renderedHighburyCourts, busRouteLine, HIGHBURY_PARK } from './courtGeometry'
import { createGear } from './createGear'
import { mappedServices } from '../data/hub'
import { createLandmarks } from './createLandmarks'
import { places } from '../data/places'
import { mapStations } from '../data/transit'
import type { MapVenue, Station, TownWorld } from './types'
import { createTownLife } from './createTownLife'
import { createStreetLamps } from './createStreetLamps'
import { createMiniatureTrain } from './miniatureTrain'
import { createCourtNetGeometries } from './courtNet'
import { busRoutes } from '../data/busRoutes'
import { gableRoofGeometry } from './gableRoof'
import { townRoofGeometry, archedOpeningGeometry } from './townArchitecture'
import { createClubSurfaces, townCourtSurface, cloneCourtFinish, courtFenceGeometry } from './clubSurfaces'

export const geoPosition = (lat: number, lng: number) =>
  new THREE.Vector3((lng + 0.115) * 6900, 0, -(lat - 51.549) * 11100)

type Point = [number, number]
type Road = { points: Point[]; width: number; avenue?: boolean; bus?: boolean; surveyed?: boolean; path?: boolean }
type Patch = { x: number; z: number; rx: number; rz: number }
type Instance = { x: number; y: number; z: number; sx: number; sy: number; sz: number; ry?: number; rz?:number; color?: string }

function random(seed: number) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

function distanceToSegment(x: number, z: number, a: Point, b: Point) {
  const dx = b[0] - a[0]
  const dz = b[1] - a[1]
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)))
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz)
}

export function createTown(venues: MapVenue[], invalidate: () => void = () => {}): TownWorld {
  const root = new THREE.Group()
  const rnd = random(1978)
  const anchors = new Map<string, THREE.Vector3>()
  const courtFocusAnchors = new Map<string, THREE.Vector3>()
  const animatedCourts: {center:THREE.Vector3;rotation:number;scale:number}[] = []
  const courtNets = createCourtNetGeometries(.8,.08)
  const exclusions=courtAreas(venues)
  const standard = (color: string, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: 1, ...extra })
  const finishes = createMiniatureMaterials()
  const courtSurfaces = createClubSurfaces(finishes.hardCourt, invalidate)
  const grass = finishes.grass
  const parkGrass = finishes.parkGrass
  const verge = finishes.paving
  const tarmac = finishes.asphalt
  // Road paint follows the same aggregate, repairs and rain response as its
  // carriageway, rather than reading as a perfectly smooth raised white bar.
  const lane = cloneArchitecturalFinish(finishes.asphalt, '#e8e3d7')
  const pathMaterial = finishes.paving
  const brickPalette = ['#b9997f', '#d1bda4', '#ad816a', '#c6ae91', '#ded2b9', '#b7a68c', '#a77a62', '#d7c9ad']
  // Slate hues rather than near-white instance tints on the shared slate finish.
  const roofPalette = ['#d8d9d5', '#c7cecc', '#e3e0d5', '#cbd1cf', '#d5d2c8']
  const glassPalette = ['#ecf1e8', '#d5e5e3', '#bfd2d0', '#dae2d8']
  const bodyMaterial = finishes.brick
  const roofMaterial = finishes.slate
  const trimMaterial = standard('#e6ded0')
  const windowMaterial = cloneArchitecturalFinish(finishes.glazing, '#465e65')
  const doorMaterial = standard('#394e44')
  const trunkMaterial = standard('#6c6950')
  const leafMaterial = finishes.foliage
   const courtOuter = cloneCourtFinish(courtSurfaces.synthetic);courtOuter.color.set('#42787a')
  const courtLine = standard('#f2efdc')
   const netMaterial = finishes.net
  const metalMaterial = standard('#5a695a')
  const stoneMaterial = standard('#c5bda2')
  // Retain the hall's warm render, with fine panel joints and runoff below the
  // existing sills/eaves. Filtered world-space detail stays still while panning.
  const hallRender=cloneArchitecturalFinish(finishes.stucco,'#d4cebc')
  const prepareHall=hallRender.onBeforeCompile,hallKey=hallRender.customProgramCacheKey()
  hallRender.onBeforeCompile=(shader,renderer)=>{
    prepareHall.call(hallRender,shader,renderer)
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float hallCourse=abs(fract(finishWorld.y/1.6+.5)-.5)*1.6;
      float hallFilter=max(fwidth(finishWorld.y),.001);
      float hallJoint=1.0-smoothstep(.008,.008+hallFilter,hallCourse);
      hallJoint*=1.0-smoothstep(.04,.18,hallFilter);
      float hallAlong=finishWorld.x+finishWorld.z;
      float hallStreak=pow(finishNoise(vec2(hallAlong*2.4,finishWorld.y*.07)),3.0);
      float hallSill=step(finishWorld.y,4.02)*exp(-max(0.0,4.02-finishWorld.y)*1.5);
      float hallEaves=smoothstep(7.5,9.6,finishWorld.y);
      diffuseColor.rgb*=1.0-hallJoint*.10-hallStreak*(hallSill*.18+hallEaves*.12);
    `)
  }
  hallRender.customProgramCacheKey=()=>hallKey+'-hall-render-v1'
  const box = new THREE.BoxGeometry(1, 1, 1)
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 7)
  const branchGeometry = new THREE.CylinderGeometry(.65, 1, 1, 6)
  branchGeometry.rotateZ(-Math.PI / 2)
  const roof = gableRoofGeometry()
  const hipRoof=townRoofGeometry('hipped'),mansardRoof=townRoofGeometry('mansard')
  const sphere = finishes.foliageGeometry

  function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0, parent: THREE.Group = root) {
    const object = new THREE.Mesh(geometry, material)
    object.position.set(x, y, z)
    object.scale.set(sx, sy, sz)
    object.rotation.y = ry
    object.castShadow = y > .3
    object.receiveShadow = true
    parent.add(object)
    return object
  }

  function instances(geometry: THREE.BufferGeometry, material: THREE.Material, data: Instance[], shadows = true, parent: THREE.Group = root) {
    if (!data.length) return
    // Local batches let the camera and shadow frustums discard off-screen
    // neighbourhoods without submitting the entire town's detailed geometry.
    const cells = new Map<string, Instance[]>()
    for (const item of data) {
      const key = data.length > 200 ? `${Math.floor(item.x / 80)},${Math.floor(item.z / 80)}` : 'all'
      if (!cells.has(key)) cells.set(key, [])
      cells.get(key)!.push(item)
    }
    const transform = new THREE.Object3D()
    const color = new THREE.Color()
    const hasColors = data.some(item => item.color)
    for (const cell of cells.values()) {
      const group = new THREE.InstancedMesh(geometry, material, cell.length)
      if(geometry===hipRoof)group.name='Town hipped roofs'
      if(geometry===mansardRoof)group.name='Town mansard roofs'
      cell.forEach((item, i) => {
        transform.position.set(item.x, item.y, item.z)
        transform.scale.set(item.sx, item.sy, item.sz)
        transform.rotation.set(0, item.ry || 0, item.rz || 0)
        transform.updateMatrix()
        group.setMatrixAt(i, transform.matrix)
        if (hasColors) group.setColorAt(i, color.set(item.color || '#ffffff'))
      })
      group.castShadow = shadows && material !== leafMaterial
      group.receiveShadow = true
      group.computeBoundingSphere()
      parent.add(group)
      if (material === leafMaterial && shadows) {
        const proxy = new THREE.InstancedMesh(finishes.foliageShadowGeometry, finishes.foliageShadowProxy, cell.length)
        proxy.instanceMatrix = group.instanceMatrix
        proxy.castShadow = true
        proxy.receiveShadow = false
        proxy.customDepthMaterial = finishes.foliageShadowDepth
        proxy.layers.set(SHADOW_PROXY_LAYER)
        proxy.computeBoundingSphere()
        parent.add(proxy)
      }
    }
  }

  mesh(box, grass, 0, -1.4, 0, 2000, 2.5, 2000)

  // Geography supplies the locations; the miniature town around them is illustrative.
  const highbury = HIGHBURY_PARK
  const courtNeighbourhoods = venues.map(venue => geoPosition(venue.lat, venue.lng))
  const detailedNeighbourhood = (x: number, z: number, highburyRadius: number) =>
    Math.hypot(x - highbury.x, z - highbury.z) < highburyRadius ||
    courtNeighbourhoods.some(p => Math.hypot(x - p.x, z - p.z) < highburyRadius)
  const parks: Patch[] = [
    { ...HIGHBURY_PARK },
    { x: -32, z: -365, rx: 130, rz: 91 },
    { x: -205, z: -125, rx: 38, rz: 45 },
    { x: 222, z: -183, rx: 62, rz: 90 },
    { x: -6, z: 74, rx: 31, rz: 44 },
    { x: -188, z: 202, rx: 35, rz: 40 },
  ]
  venues.forEach((venue) => {
    const p = geoPosition(venue.lat, venue.lng)
    const count = Math.max(1, Math.min(venue.courts || 2, 12))
    const rx = count > 8 ? 25 : count > 3 ? 20 : 13
    if (!parks.some((park) => Math.hypot(p.x - park.x, p.z - park.z) < 24)) parks.push({ x: p.x, z: p.z, rx, rz: count > 6 ? 27 : 20 })
    anchors.set(venue.id, p.clone().setY(.4))
  })

  const patchGeometry = new THREE.CircleGeometry(1, 32)
  for (const park of parks) {
    const patch = mesh(patchGeometry, parkGrass, park.x, .015, park.z, park.rx, park.rz, 1)
    patch.rotation.x = -Math.PI / 2
  }

  const primaryRoads: Road[] = [
    { points: [[-296, 360], [-155, 270], [-30, 165], [51, 68], [71, -13], [69, -92], [46, -163], [3, -247], [-24, -325], [-60, -425]], width: 10, avenue: true },
    { points: [[-338, 213], [-225, 120], [-182, 13], [-151, -100], [-117, -223], [-113, -340], [-133, -443]], width: 9, avenue: true },
    { points: [[-260, -216], [-172, -191], [-77, -169], [46, -163], [176, -166], [270, -245], [370, -262]], width: 8, avenue: true },
    { points: [[-349, 40], [-257, 61], [-171, 88], [-74, 100], [45, 93], [127, 137], [228, 180], [350, 182]], width: 8, avenue: true },
    { points: [[71, -13], [138, 45], [191, 92], [245, 118], [348, 101]], width: 7, avenue: true },
    { points: [[-30, 165], [78, 199], [189, 263], [284, 335], [340, 413]], width: 8, avenue: true },
    { points: [[160, -112], [180, -34], [181, 42], [191, 92], [191, 174], [189, 263]], width: 7, avenue: true },
    { points: [[-338, -315], [-240, -303], [-113, -340], [-24, -325], [103, -290], [195, -331], [342, -342]], width: 8, avenue: true },
  ]
  const roads: Road[] = [...primaryRoads, ...busRoutes.map(route=>({
    points:busRouteLine(route.points.map(([lng,lat]):Point=>{const p=geoPosition(lat,lng);return [p.x,p.z]}),exclusions),
    width:5.8,avenue:true,bus:true,
  }))]
  // Neighbourhood streets are deliberately irregular and finer than the main roads.
  for (let row = 0; row < 19; row++) {
    const z = -421 + row * 47
    const points: Point[] = []
    for (let col = 0; col < 7; col++) points.push([-405 + col * 135, z + Math.sin(col * .91 + row * .48) * 15])
    roads.push({ points, width: 4.8 })
  }
  for (let col = 0; col < 16; col++) {
    const x = -387 + col * 52
    const points: Point[] = []
    for (let row = 0; row < 6; row++) points.push([x + Math.sin(row * .9 + col * .72) * 14, -475 + row * 190])
    roads.push({ points, width: 4.6 })
  }

  for (const road of roads) if (!road.bus && !road.surveyed) {
    road.points = routeStreetAroundCourts(road.points, exclusions, road.width)
  }
  // Preserve the original neighbourhood placement and random stream. Only the
  // drawn carriageways bend around parks; their former crossings remain paths.
  const renderedRoads=roads.map(road=>({...road,points:road.bus?[...road.points]:routeStreetAroundParks(road.points,parks,exclusions,road.width)}))
  for(const road of renderedRoads.filter(road=>road.bus||road.avenue)){
    const others=renderedRoads.filter(other=>other!==road).flatMap(other=>other.points.slice(1).map((b,i)=>({a:other.points[i],b,width:other.width})))
    const start=road.points[0]
    for(const points of streetEndConnections(road.points,others,exclusions,road.width,100,road.bus?undefined:parks)){
      if(Math.hypot(points[0][0]-start[0],points[0][1]-start[1])<.01)road.points=[...points.slice(1).reverse(),...road.points]
      else road.points.push(...points.slice(1))
    }
  }

  const nearPark = (x: number, z: number, margin = 0) => parks.some((p) => Math.pow((x - p.x) / (p.rx + margin), 2) + Math.pow((z - p.z) / (p.rz + margin), 2) < 1)
  const roadSegments: { a: Point; b: Point; width: number; avenue: boolean }[] = []
  const roadBodies: Instance[] = []
  const surveyedPaths: Instance[] = []
  const roadEdges: Instance[] = []
  const straightPavements: Instance[] = []
  const laneMarks: Instance[] = []
  const kerbs: Instance[] = []
  const gutters: Instance[] = []
  const parkPaths: Instance[] = []
  for(const road of roads)for(let i=1;i<road.points.length;i++){
    const a=road.points[i-1],b=road.points[i]
    if(!road.surveyed)roadSegments.push({a,b,width:road.width,avenue:!!road.avenue})
  }
  for(const road of roads.filter(r=>r.avenue&&!r.bus&&!r.surveyed))for(const park of parks){
    if(park===parks[0])continue // Highbury's authored court-side walk already serves this edge.
    for(const crossing of parkAvenuePaths(road.points,{...park,rx:park.rx+1.2,rz:park.rz+1.2},exclusions)){
      const points=roundedWalkPath(crossing.map(([x,z])=>new THREE.Vector3(x,0,z)),exclusions,false,1.7)
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i]
        parkPaths.push({x:(a.x+b.x)/2,y:.045,z:(a.z+b.z)/2,sx:a.distanceTo(b),sy:1,sz:1.7,ry:-Math.atan2(b.z-a.z,b.x-a.x)})
      }
    }
  }
  const kerbMaterial = standard('#cfc8b8', { roughness: .92 })
  // Metre-scale joints align across the clipped strips on each straight road.
  // Shade the mortar rather than cutting geometry or adding another draw call.
  kerbMaterial.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec2 kerbSurface;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      mat4 kerbModel=modelMatrix;
      #ifdef USE_INSTANCING
        kerbModel*=instanceMatrix;
      #endif
      vec3 kerbWorld=(kerbModel*vec4(transformed,1.0)).xyz;
      vec2 kerbDirection=normalize(kerbModel[0].xz);
      kerbSurface=vec2(dot(kerbWorld.xz,kerbDirection),position.y+.5);
    `)
    shader.fragmentShader='varying vec2 kerbSurface;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float kerbJointDistance=abs(fract(kerbSurface.x/.9+.5)-.5)*.9;
      float kerbFilter=max(fwidth(kerbSurface.x),.001);
      float kerbJoint=1.0-smoothstep(.009,.009+kerbFilter,kerbJointDistance);
      kerbJoint=mix(kerbJoint,.02,smoothstep(.06,.3,kerbFilter));
      float kerbStone=fract(sin(floor(kerbSurface.x/.9+.5)*127.1)*43758.5453);
      float kerbDirt=1.0-smoothstep(.05,.65,kerbSurface.y);
      diffuseColor.rgb*=mix(.94,1.025,kerbStone)*(1.0-kerbJoint*.25)*(1.0-kerbDirt*.12);
    `)
  }
  kerbMaterial.customProgramCacheKey=()=> 'town-jointed-kerb-v1'
  const gutterMaterial = standard('#3f4442', { roughness: .7, transparent: true, opacity: .22 })
  const carriageways=renderedRoads.filter(road=>!road.path).flatMap(road=>road.points.slice(1).map((b,index)=>({a:road.points[index],b,width:road.width,road,index:index+1})))
  const asphaltBends:number[]=[],pavementBends:number[]=[],cornerCuts=new Map<typeof carriageways[number],StreetSegment[]>()
  const junctionCorners:{fillet:StreetCorner;first:typeof carriageways[number];second:typeof carriageways[number]}[]=[]
  const addCorner=(positions:number[],fillet:Pick<StreetCorner,'corner'|'arc'>,y:number)=>{
    if([fillet.corner,...fillet.arc].some(([x,z])=>nearPark(x,z)||inCourtArea(x,z,exclusions,1)))return false
    for(let i=1;i<fillet.arc.length;i++){
      const p=fillet.corner,a=fillet.arc[i-1],b=fillet.arc[i]
      const triangle=(a[0]-p[0])*(b[1]-p[1])-(a[1]-p[1])*(b[0]-p[0])>0?[p,b,a]:[p,a,b]
      for(const [x,z] of triangle)positions.push(x,y,z)
    }
    return true
  }
  for(let i=0;i<carriageways.length;i++)for(let j=i+1;j<carriageways.length;j++){
    const first=carriageways[i],second=carriageways[j]
    const overlap=(first.width+second.width)/2
    if(first.road===second.road||Math.max(first.a[0],first.b[0])+overlap<Math.min(second.a[0],second.b[0])||Math.min(first.a[0],first.b[0])-overlap>Math.max(second.a[0],second.b[0])||Math.max(first.a[1],first.b[1])+overlap<Math.min(second.a[1],second.b[1])||Math.min(first.a[1],first.b[1])-overlap>Math.max(second.a[1],second.b[1]))continue
    const pavementWidth=(segment:typeof first,p:Point)=>streetPavementWidth(p[0],p[1],segment.road)
    for(const fillet of streetCornerFillets(first,second))if(addCorner(asphaltBends,fillet,.11)){
      addCorner(pavementBends,streetCornerBorder(fillet,pavementWidth(first,fillet.arc[0]),pavementWidth(second,fillet.arc.at(-1)!)),.07)
      junctionCorners.push({fillet,first,second})
      for(const [segment,end] of [[first,fillet.arc[0]],[second,fillet.arc.at(-1)!]] as const){
        if(!cornerCuts.has(segment))cornerCuts.set(segment,[])
        cornerCuts.get(segment)!.push({a:fillet.corner,b:end,width:.5})
      }
    }
  }
  const clearCorners=streetCornerEdgeClipper(junctionCorners.map(c=>c.fillet))
  const streetDetail=(items:Instance[],x:number,z:number,length:number,width:number,y:number,height:number,ux:number,uz:number,others:typeof carriageways,cuts:StreetSegment[]=[],minimum=.6,except?:StreetCorner)=>{
    const pieces=streetEdgePieces([x-ux*length/2,z-uz*length/2],[x+ux*length/2,z+uz*length/2],others,width/2+.12)
    const straight=pieces.flatMap(([a,b])=>cuts.length?streetEdgePieces(a,b,cuts,0):[[a,b]] as [Point,Point][])
    for(const [a,b] of straight.flatMap(([a,b])=>items===laneMarks?[[a,b]]:clearCorners(a,b,except))){
      if(items!==laneMarks&&Math.hypot(b[0]-a[0],b[1]-a[1])<minimum)continue
      items.push({x:(a[0]+b[0])/2,y,z:(a[1]+b[1])/2,sx:Math.hypot(b[0]-a[0],b[1]-a[1]),sy:height,sz:width,ry:-Math.atan2(uz,ux)})
    }
  }
  for (const road of renderedRoads) {
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1]
      const b = road.points[i]
      const length = Math.hypot(b[0] - a[0], b[1] - a[1])
      const subdivisions = Math.ceil(length / (road.surveyed||road.bus?1:6))
      const angle = -Math.atan2(b[1] - a[1], b[0] - a[0])
      const others=carriageways.filter(segment=>segment.road!==road||segment.index!==i)
      const cuts=cornerCuts.get(carriageways.find(segment=>segment.road===road&&segment.index===i)!)||[]
      const ux=(b[0]-a[0])/length,uz=(b[1]-a[1])/length
      const middleLocal=!road.bus&&Math.abs((a[0]+b[0])/2-109)<50&&Math.abs((a[1]+b[1])/2+32)<82
      if(!road.path&&!middleLocal)for(const side of [-1,1])streetDetail(gutters,(a[0]+b[0])/2-uz*(road.width/2-.15)*side,(a[1]+b[1])/2+ux*(road.width/2-.15)*side,length,.18,.113,.01,ux,uz,others,cuts)
      for (let j = 0; j < subdivisions; j++) {
        const t = (j + .5) / subdivisions
        const x = a[0] + (b[0] - a[0]) * t
        const z = a[1] + (b[1] - a[1]) * t
        const local=!road.bus&&Math.abs(x-109)<50&&Math.abs(z+32)<82;
        const width=road.width;
        if(inCourtArea(x,z,exclusions,width/2+(local?.2:1)))continue;
        const sx = length / subdivisions + (road.surveyed?.025:.4)
        const edge={ x, y: .035, z, sx, sy: .07, sz: width + streetPavementWidth(x,z,road)*2, ry: angle }
        roadEdges.push(edge)
        const start:Point=[a[0]+(b[0]-a[0])*j/subdivisions,a[1]+(b[1]-a[1])*j/subdivisions]
        const end:Point=[a[0]+(b[0]-a[0])*(j+1)/subdivisions,a[1]+(b[1]-a[1])*(j+1)/subdivisions]
        const firstWidth=streetPavementWidth(start[0],start[1],road),lastWidth=streetPavementWidth(end[0],end[1],road)
        if(Math.abs(firstWidth-lastWidth)>.001||Math.abs(firstWidth-streetPavementWidth(x,z,road))>.001){
          // Taper only the transition pieces; constant-width pavements keep
          // their existing instancing and the shared world-space stone finish.
          const leftA:Point=[start[0]-uz*(width/2+firstWidth),start[1]+ux*(width/2+firstWidth)],rightA:Point=[start[0]+uz*(width/2+firstWidth),start[1]-ux*(width/2+firstWidth)]
          const leftB:Point=[end[0]-uz*(width/2+lastWidth),end[1]+ux*(width/2+lastWidth)],rightB:Point=[end[0]+uz*(width/2+lastWidth),end[1]-ux*(width/2+lastWidth)]
          for(const p of [leftA,leftB,rightB,leftA,rightB,rightA])pavementBends.push(p[0],.07,p[1])
        }else straightPavements.push(edge)
        ;(road.path?surveyedPaths:roadBodies).push({ x, y: .08, z, sx, sy: .06, sz: width, ry: angle })
        if (!road.path) {
          // Raised stone kerbs either side catch the light and give carriageways a real edge.
          for (const side of [-1, 1]) {
            const off = width / 2 + .09
            streetDetail(kerbs,x-uz*off*side,z+ux*off*side,sx,.18,.13,.12,ux,uz,others,cuts)
          }
        }
      }
    }
  }
  for(const {fillet,first,second} of junctionCorners){
    const others=carriageways.filter(segment=>segment!==first&&segment!==second)
    for(let i=1;i<fillet.arc.length;i++){
      const offset=(p:Point,r:number):Point=>[fillet.center[0]+(p[0]-fillet.center[0])*r/fillet.radius,fillet.center[1]+(p[1]-fillet.center[1])*r/fillet.radius]
      const a=offset(fillet.arc[i-1],fillet.radius-.09),b=offset(fillet.arc[i],fillet.radius-.09),length=Math.hypot(b[0]-a[0],b[1]-a[1])
      streetDetail(kerbs,(a[0]+b[0])/2,(a[1]+b[1])/2,length+.015,.18,.13,.12,(b[0]-a[0])/length,(b[1]-a[1])/length,others,[],.08,fillet)
    }
  }
  // A single distance-based cadence survives dense bus samples and bends.
  // Cross streets interrupt it; earlier avenues own paint on shared roadbeds.
  const paintedRoads:typeof carriageways=[]
  for(const road of renderedRoads.filter(road=>road.avenue&&!road.path)){
    for(const [a,b] of streetDashPieces(road.points)){
      const length=Math.hypot(b[0]-a[0],b[1]-a[1]),ux=(b[0]-a[0])/length,uz=(b[1]-a[1])/length
      const crossings=carriageways.filter(segment=>{
        const dx=segment.b[0]-segment.a[0],dz=segment.b[1]-segment.a[1],span=Math.hypot(dx,dz)
        return segment.road!==road&&span>.01&&Math.abs((ux*dx+uz*dz)/span)<.97
      })
      streetDetail(laneMarks,(a[0]+b[0])/2,(a[1]+b[1])/2,length,.12,.116,.008,ux,uz,[...crossings,...paintedRoads])
    }
    paintedRoads.push(...carriageways.filter(segment=>segment.road===road))
  }
  instances(box, verge, straightPavements, false)
  instances(box, tarmac, roadBodies, false)
  instances(box, pathMaterial, surveyedPaths, false)
  // Join the existing strips at their bends, including the old transport-road
  // endpoints. Two pooled meshes avoid square-ended notches at each junction.
  for(const road of renderedRoads)for(let i=1;i<road.points.length-1;i++){
    const a=road.points[i-1],b=road.points[i],c=road.points[i+1]
    for(const [positions,width,y] of [[asphaltBends,road.width,.11],[pavementBends,road.width+streetPavementWidth(b[0],b[1],road)*2,.07]] as const){
      for(const triangle of streetBendTriangles(a,b,c,width))for(const [x,z] of triangle)positions.push(x,y,z)
    }
  }
  for(const [positions,material,name] of [[asphaltBends,tarmac,'Carriageway bend joins'],[pavementBends,verge,'Pavement bend joins']] as const){
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
    geometry.setAttribute('uv',new THREE.Float32BufferAttribute(positions.flatMap((_,i)=>i%3===0?[positions[i]/24,positions[i+2]/24]:[]),2));geometry.computeVertexNormals();geometry.computeBoundingSphere()
    const joins=new THREE.Mesh(geometry,material);joins.name=name;joins.receiveShadow=true;root.add(joins)
  }
  // A perimeter walk just outside each park edge, where side streets meet it.
  for (const park of parks) {
    if(park===parks[0]||park===parks[1]||park===parks[2])continue // The walking loops below draw these perimeters once.
    const steps = Math.ceil((park.rx + park.rz) * Math.PI / 3)
    for (let i = 0; i < steps; i++) {
      const a0 = i / steps * Math.PI * 2, a1 = (i + 1) / steps * Math.PI * 2
      const x0 = park.x + Math.cos(a0) * (park.rx + 1.2), z0 = park.z + Math.sin(a0) * (park.rz + 1.2)
      const x1 = park.x + Math.cos(a1) * (park.rx + 1.2), z1 = park.z + Math.sin(a1) * (park.rz + 1.2)
      const x = (x0 + x1) / 2, z = (z0 + z1) / 2
      if (inCourtArea(x, z, exclusions, 1)) continue
      parkPaths.push({ x, y: .07, z, sx: Math.hypot(x1 - x0, z1 - z0) + .25, sy: .05, sz: 1.3, ry: -Math.atan2(z1 - z0, x1 - x0) })
    }
  }
  // Paths meet the outside of the pavement instead of leaving their square
  // sample ends painted across it, especially beside rerouted park roads.
  const pavementStrips=roadEdges.map(edge=>{
    const dx=Math.cos(edge.ry||0)*edge.sx/2,dz=-Math.sin(edge.ry||0)*edge.sx/2
    return {a:[edge.x-dx,edge.z-dz],b:[edge.x+dx,edge.z+dz],width:edge.sz}
  })
  const clearPathPavements=(paths:Instance[])=>paths.flatMap(path=>{
    const ux=Math.cos(path.ry||0),uz=-Math.sin(path.ry||0)
    const a:Point=[path.x-ux*path.sx/2,path.z-uz*path.sx/2],b:Point=[path.x+ux*path.sx/2,path.z+uz*path.sx/2]
    return streetEdgePieces(a,b,pavementStrips,.03).flatMap(([a,b])=>{
      const length=Math.hypot(b[0]-a[0],b[1]-a[1])
      return length<.35?[]:[{...path,x:(a[0]+b[0])/2,z:(a[1]+b[1])/2,sx:length}]
    })
  })
  const parkWalkMaterial=cloneArchitecturalFinish(finishes.parkPath,'#b7b49e')
  const walkPlane=new THREE.PlaneGeometry(1,1);walkPlane.rotateX(-Math.PI/2);walkPlane.name='Park path strips'
  const walkCap=new THREE.CircleGeometry(.5,12);walkCap.rotateX(-Math.PI/2);walkCap.name='Park path joins'
  const drawParkPaths=(paths:Instance[])=>{
    const clear=clearPathPavements(paths),caps=new Map<string,Instance>()
    for(const path of clear)for(const sign of [-1,1]){
      const x=path.x+Math.cos(path.ry||0)*path.sx/2*sign,z=path.z-Math.sin(path.ry||0)*path.sx/2*sign
      const key=`${Math.round(x*20)},${Math.round(z*20)},${path.sz}`
      caps.set(key,{x,y:.045,z,sx:path.sz,sy:1,sz:path.sz})
    }
    instances(walkPlane,parkWalkMaterial,clear.map(p=>({...p,y:.045,sy:1})),false)
    instances(walkCap,parkWalkMaterial,[...caps.values()],false)
  }
  drawParkPaths(parkPaths)
  instances(box, kerbMaterial, kerbs)
  instances(box, gutterMaterial, gutters, false)
  instances(box, lane, laneMarks, false)
  const streetLamps=createStreetLamps(renderedRoads.filter(road=>road.avenue&&!road.bus),exclusions);root.add(streetLamps.root)

  // The Regent's Canal provides a quiet blue ribbon through the southern quarter.
  const canalCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-430, .03, 282), new THREE.Vector3(-250, .03, 252),
    new THREE.Vector3(-94, .03, 231), new THREE.Vector3(56, .03, 230),
    new THREE.Vector3(194, .03, 202), new THREE.Vector3(405, .03, 185),
  ])
  const canalBanks: Instance[] = []
  const waterPieces: Instance[] = []
  const canalPoints = canalCurve.getPoints(160)
  for (let i = 1; i < canalPoints.length; i++) {
    const a = canalPoints[i - 1], b = canalPoints[i]
    const midpoint = a.clone().add(b).multiplyScalar(.5)
    const ry = -Math.atan2(b.z - a.z, b.x - a.x)
    // Keep water and towpaths below the existing street grade: those same
    // road strips form the crossing decks instead of being painted over.
    const item = { x: midpoint.x, y: -.10, z: midpoint.z, sx: a.distanceTo(b) + .3, sy: .06, sz: 8, ry }
    for(const side of [-1,1])canalBanks.push({ ...item,
      x:item.x+Math.sin(ry)*4.75*side,z:item.z+Math.cos(ry)*4.75*side,
      sz:1.5,y:-.04,sy:.12,
    })
    waterPieces.push(item)
  }
  instances(box, pathMaterial, canalBanks, false)
  instances(box, standard('#749a98', { roughness: .55 }), waterPieces, false)

  const bodies: Instance[] = []
  const roofs: Instance[] = []
  const hippedRoofs:Instance[]=[],mansardRoofs:Instance[]=[]
  const trims: Instance[] = []
  const windows: Instance[] = []
  const doors: Instance[] = []
  const chimneys: Instance[] = []
  const pots: Instance[] = []
  const roofDetails: Instance[] = []
  const gardenWalls: Instance[] = []
  const gardenPaving: Instance[] = []
  const gardenBeds:Instance[]=[],gardenPlanting:Instance[]=[]
  const landmarkPoints=places.filter(p=>p.kind==='landmark').map(p=>({...p,point:geoPosition(p.lat,p.lng)}));
  const nearLandmark=(x:number,z:number)=>mappedServices.some(s=>{const p=geoPosition(s.lat,s.lng);return Math.abs(p.x-x)<12&&Math.abs(p.z-z)<12})||landmarkPoints.some(p=>{const dx=Math.abs(p.point.x-x),dz=z-p.point.z;return p.id==='barbican-centre'?dx<20&&dz<3&&dz> -32:dx<12&&Math.abs(dz)<15;});
  const occupied = new Set<string>()
  function occupiedNear(x: number, z: number) {
    const keyx = Math.round(x / 3.7), keyz = Math.round(z / 3.7)
    const key = `${keyx},${keyz}`
    if (occupied.has(key)) return true
    occupied.add(key)
    return false
  }
  function house(x: number, z: number, angle: number, width: number, depth: number, height: number, color: string) {
    const detailedLocal = detailedNeighbourhood(x, z, 115)
    const coord = (localx: number, localz: number) => ({
      x: x + localx * Math.cos(angle) + localz * Math.sin(angle),
      z: z - localx * Math.sin(angle) + localz * Math.cos(angle),
    })
    bodies.push({ x, y: height / 2, z, sx: width, sy: height, sz: depth, ry: angle, color })
    const variation = Math.floor(Math.abs(Math.sin(x * 12.9898 + z * 78.233)) * 10000)
    const roofStyle=detailedLocal?variation%8:0
    const mansard=roofStyle===2||roofStyle===3,hipped=roofStyle===1||roofStyle===4
    const rise=mansard?1.8:1.35+(variation%7)*.07
    const roofTone = roofPalette[variation % roofPalette.length]
    const glassTone = glassPalette[Math.floor(variation / 7) % glassPalette.length]
    const floors=height>=7.15?4:3
    ;(mansard?mansardRoofs:hipped?hippedRoofs:roofs).push({ x, y: height, z, sx: width + .18, sy: rise, sz: depth + .25, ry: angle, color: roofTone })
    trims.push({ x, y: height - .12, z, sx: width + .18, sy: .25, sz: depth + .2, ry: angle })
    trims.push({ x, y: .18, z, sx: width + .12, sy: .36, sz: depth + .12, ry: angle })
    if(!mansard)roofDetails.push({x,y:height+rise+.02,z,sx:hipped?width*.64:width+.22,sy:.12,sz:.17,ry:angle})
    for (const side of [-1, 1]) {
      const garden=coord(0,side*(depth/2+.8));
      gardenPaving.push({...garden,y:.06,sx:width-.1,sy:.08,sz:1.5,ry:angle});
      const wall=coord(-width*.42,side*(depth/2+.8));
      gardenWalls.push({...wall,y:.42,sx:.13,sy:.65,sz:1.5,ry:angle,color});
      if(detailedLocal&&variation%3!==0){
        const bed=coord(-width*.24,side*(depth/2+1.06))
        gardenBeds.push({...bed,y:.18,sx:width*.48,sy:.12,sz:.5,ry:angle})
        for(const along of [-.34,-.14]){
          const p=coord(width*along,side*(depth/2+1.06))
          gardenPlanting.push({...p,y:.43,sx:width*.14,sy:.33,sz:.32,ry:angle,color:['#6d844e','#7d9359','#526e49'][variation%3]})
        }
      }
      for (let floor = 0; floor < floors; floor++) {
        for (const col of [-1, 1]) {
          const p = coord(col * width * .24, side * (depth / 2 + .045))
          if (floor === 0 && col === 1) {
            if(detailedLocal){
              for(const dx of [-.43,.43]){const jamb=coord(col*width*.24+dx,side*(depth/2+.23));trims.push({...jamb,y:.98,sx:.12,sy:2.02,sz:.34,ry:angle})}
              const lintel=coord(col*width*.24,side*(depth/2+.23));trims.push({...lintel,y:1.95,sx:.98,sy:.16,sz:.36,ry:angle})
            }else trims.push({ ...p,y: .98,sx: .96,sy: 2.02,sz: .23,ry:angle })
            const doorway=coord(col*width*.24,side*(depth/2+(detailedLocal?.10:.19)));
            doors.push({ ...doorway, y: .81, sx: .67, sy: 1.6, sz: .08, ry: angle })
            windows.push({...doorway,y:1.75,sx:.67,sy:.25,sz:.085,ry:angle})
            const step=coord(col*width*.24,side*(depth/2+.45));
            trims.push({...step,y:.09,sx:1.1,sy:.18,sz:.75,ry:angle})
          } else {
            if(detailedLocal){
              for(const dx of [-.37,.37]){const jamb=coord(col*width*.24+dx,side*(depth/2+.19));trims.push({...jamb,y:1.2+floor*1.7,sx:.11,sy:1.18,sz:.25,ry:angle})}
              const lintel=coord(col*width*.24,side*(depth/2+.19));trims.push({...lintel,y:1.76+floor*1.7,sx:.85,sy:.12,sz:.27,ry:angle})
            }else trims.push({ ...p, y: 1.2 + floor * 1.7, sx: .85, sy: 1.18, sz: .12, ry: angle })
            const front = coord(col * width * .24, side * (depth / 2 + .13))
            windows.push({ ...front, y: 1.23 + floor * 1.7, sx: .60, sy: .91, sz: .055, ry: angle, color: glassTone })
            const sash=coord(col*width*.24,side*(depth/2+.175));
            trims.push({...sash,y:1.23+floor*1.7,sx:.035,sy:.94,sz:.04,ry:angle})
            trims.push({...sash,y:1.23+floor*1.7,sx:.64,sy:.045,sz:.04,ry:angle})
            trims.push({...sash,y:.7+floor*1.7,sx:.96,sy:.10,sz:.31,ry:angle})
          }
        }
      }
    }
    for(const side of [-1,1]){
      const dormerZ=depth*(mansard?.43:.26),dormerY=height+rise*.57
      const dormer=coord(-width*.2,side*dormerZ),face=coord(-width*.2,side*(dormerZ+.47));
      trims.push({...dormer,y:dormerY,sx:.95,sy:1.05,sz:1.0,ry:angle})
      windows.push({...face,y:dormerY-.02,sx:.61,sy:.73,sz:.07,ry:angle})
      roofs.push({...dormer,y:dormerY+.52,sx:1.16,sy:.42,sz:1.18,ry:angle+Math.PI/2,color:roofTone})
      const gutter=coord(0,side*(depth/2+.16));
      roofDetails.push({...gutter,y:height-.05,sx:width+.18,sy:.10,sz:.15,ry:angle})
    }
    const p = coord(width * .28, depth * .19)
    const chimneyY=height+rise*.8
    chimneys.push({ ...p, y: chimneyY, sx: .64, sy: 1.45, sz: .67, ry: angle, color })
    trims.push({...p,y:chimneyY+.73,sx:.78,sy:.14,sz:.81,ry:angle});
    for(const dx of [-.17,.17]){const pot=coord(width*.28+dx,depth*.19);pots.push({...pot,y:chimneyY+1.01,sx:.13,sy:.49,sz:.13});}
    if (detailedLocal) {
      // Georgian facade relief is batched with existing town geometry.
      for (const side of [-1, 1]) {
        for (const y of Array.from({length:floors-1},(_,i)=>2.1+i*1.7)) {
          const band = coord(0, side * (depth / 2 + .17))
          trims.push({ ...band, y, sx: width + .08, sy: .12, sz: .22, ry: angle })
        }
        const pipe = coord(width * .46, side * (depth / 2 + .22))
        roofDetails.push({ ...pipe, y: height / 2, sx: .08, sy: height, sz: .08, ry: angle })
        if(variation%3===0){
          const levels=variation%2===0?2:1
          const bay = coord(-width * .24, side * (depth / 2 + .32))
          trims.push({ ...bay, y: 1.1+(levels-1)*.85, sx: 1.13, sy: 1.8+(levels-1)*1.7, sz: .63, ry: angle })
          const pane = coord(-width * .24, side * (depth / 2 + .66))
          for(let level=0;level<levels;level++){
            windows.push({ ...pane, y: 1.23+level*1.7, sx: .77, sy: 1.15, sz: .06, ry: angle, color: glassTone })
            trims.push({ ...pane, y: 1.23+level*1.7, sx: .04, sy: 1.17, sz: .08, ry: angle })
          }
          trims.push({...bay,y:2.04+(levels-1)*1.7,sx:1.26,sy:.12,sz:.79,ry:angle})
        }else if(variation%3===1){
          const hood=coord(width*.24,side*(depth/2+.34))
          trims.push({...hood,y:2.13,sx:1.26,sy:.14,sz:.66,ry:angle})
          for(const dx of [-.48,.48]){const bracket=coord(width*.24+dx,side*(depth/2+.24));trims.push({...bracket,y:1.98,sx:.10,sy:.26,sz:.30,ry:angle})}
        }else{
          const balcony=coord(-width*.24,side*(depth/2+.43)),rail=coord(-width*.24,side*(depth/2+.78))
          trims.push({...balcony,y:2.37,sx:1.36,sy:.12,sz:.85,ry:angle})
          doors.push({...rail,y:2.9,sx:1.36,sy:.05,sz:.05,ry:angle})
          for(let i=0;i<5;i++){const post=coord(-width*.24+(i-2)*.30,side*(depth/2+.78));doors.push({...post,y:2.66,sx:.035,sy:.50,sz:.035,ry:angle})}
        }
        const rail = coord(0, side * (depth / 2 + 1.5))
        doors.push({ ...rail, y: .85, sx: width, sy: .055, sz: .055, ry: angle })
        for (let post = 0; post < 9; post++) {
          const p = coord((post / 8 - .5) * width, side * (depth / 2 + 1.5))
          doors.push({ ...p, y: .5, sx: .035, sy: .85, sz: .035, ry: angle })
        }
      }
    }
  }

  const gardenRnd = random(2718)
  const highburyLoop: Point[] = [[68,-90],[92,-106],[130,-91],[150,-61],[152,-21],[130,20],[108,25],[72,27],[64,3],[64,-38]]
  const parkWalkLoops: Point[][] = parks.slice(0,3).map((park,index) =>
    Array.from({length:64},(_,i): Point => {
      const angle=i/64*Math.PI*2
      const margin=index===0?-3:1.2
      return [park.x+Math.cos(angle)*(park.rx+margin),park.z+Math.sin(angle)*(park.rz+margin)]
    }))
  const walkPaths=parkWalkLoops.map(loop=>roundedWalkPath(loop.map(([x,z])=>new THREE.Vector3(x,.2,z)),exclusions))
  const courtApproaches=[[-Infinity,-45],[-45,-20],[-20,0],[0,Infinity]].flatMap(([low,high])=>{
    const targets=renderedHighburyCourts.filter(c=>c.z>=low&&c.z<high).flatMap(c=>[
      ...[-1,1].map(side=>new THREE.Vector3(c.x+side*(c.width*.75+1.5)*Math.cos(c.rotation),.2,c.z-side*(c.width*.75+1.5)*Math.sin(c.rotation))),
      ...[-1,1].map(side=>new THREE.Vector3(c.x+side*(c.depth*.68+1.5)*Math.sin(c.rotation),.2,c.z+side*(c.depth*.68+1.5)*Math.cos(c.rotation))),
    ])
    const closest=courtWalkApproaches(walkPaths[0],targets,exclusions).sort(([a,b],[c,d])=>a.distanceToSquared(b)-c.distanceToSquared(d))[0]
    return closest?[closest]:[]
  })
  const highburyWalkSegments=[...walkPaths[0].map((a,i)=>[a,walkPaths[0][(i+1)%walkPaths[0].length]]),...courtApproaches].map(([a,b])=>({a:[a.x,a.z] as Point,b:[b.x,b.z] as Point}))
  const gardenTrees: { x: number; z: number }[] = []
  for (const segment of roadSegments) {
    const dx = segment.b[0] - segment.a[0], dz = segment.b[1] - segment.a[1]
    const length = Math.hypot(dx, dz)
    const ux = dx / length, uz = dz / length
    const angle = -Math.atan2(dz, dx)
    const width = 3.8 + rnd() * .55
    const toneIndex = Math.floor(rnd() * brickPalette.length)
    const depth = 5.2 + rnd() * 1.4
    const height = 5.4 + rnd() * 2.4
    for (const side of [-1, 1]) {
      const offset = segment.width / 2 + depth / 2 + 2.6
      for (let d = 7; d < length - 6; d += width + .24) {
        if (rnd() < .09) continue
        const x = segment.a[0] + d * ux - uz * offset * side
        const z = segment.a[1] + d * uz + ux * offset * side
        if (inCourtArea(x,z,exclusions,8)||nearPark(x, z, 7)||nearLandmark(x,z)) continue
        if (canalPoints.some((p) => Math.hypot(p.x - x, p.z - z) < 9)) continue
        if (roadSegments.some((other) => other !== segment && distanceToSegment(x, z, other.a, other.b) < other.width / 2 + 4.2)) continue
        if(carriageways.some(other=>distanceToSegment(x,z,other.a,other.b)<other.width/2+depth/2+2.0))continue
        if (occupiedNear(x, z)) continue
        const variation = Math.abs(Math.sin(x * 8.17 + z * 14.83) * 43758.5453) % 1
        const tone = brickPalette[(toneIndex + (variation < .18 ? 1 : variation > .85 ? brickPalette.length - 1 : 0)) % brickPalette.length]
        house(x, z, angle, width, depth + (variation - .5) * .6, height + (variation - .5) * 1.15, tone)
        // Back gardens: the side facing away from this road. Planted later from
        // their own random stream so existing park trees keep their positions.
        if (gardenRnd() < .5) {
          const along = (gardenRnd() - .5) * width * .7, back = side * (depth / 2 + 3.2 + gardenRnd() * 2.6)
          gardenTrees.push({ x: x + along * Math.cos(angle) + back * Math.sin(angle), z: z - along * Math.sin(angle) + back * Math.cos(angle) })
        }
      }
    }
  }
  instances(box, bodyMaterial, bodies)
  instances(roof, roofMaterial, roofs)
  instances(hipRoof,roofMaterial,hippedRoofs)
  instances(mansardRoof,roofMaterial,mansardRoofs)
  instances(box, trimMaterial, trims)
  instances(box, windowMaterial, windows, false)
  instances(box, doorMaterial, doors, false)
  instances(box, bodyMaterial, chimneys)
  instances(cylinder, standard('#a5755b'), pots)
  instances(box, roofMaterial, roofDetails)
  instances(box, pathMaterial, gardenPaving, false)
  instances(box, bodyMaterial, gardenWalls)
  instances(box,standard('#756b51'),gardenBeds,false)

  const treeTrunks: Instance[] = []
  const treeCrowns: Instance[] = []
  const treeBranches: Instance[] = []
  const shrubs: Instance[] = []
  const foliageColors = ['#64814a', '#769354', '#8da260', '#a0ad6e', '#6d8b4d', '#a8b676']
  // Compact trees (gardens, avenues) use four lobes and skip the outer clusters,
  // keeping crown instances near the original budget while doubling coverage.
  function tree(x: number, z: number, size = 1, compact = false) {
    const startTrunks=treeTrunks.length,startCrowns=treeCrowns.length,startBranches=treeBranches.length
    const species = Math.floor(rnd() * foliageColors.length)
    const color = foliageColors[species]
    const height = (3.8 + rnd() * 2.2) * size
    const detailedLocal = detailedNeighbourhood(x, z, 95)
    // Mixed species everywhere: round limes, columnar poplars, wide spreading planes.
    const silhouette = species % 3
    treeTrunks.push({ x, y: height * .4, z, sx: .19 * size, sy: height * .8, sz: .19 * size })
    // Gaps between lobes let sunlight through, so crowns cast broken, dappled shade.
    // Irregular clusters give mature trees layered crowns and soft, broken silhouettes.
    for (let lobe=0;lobe<(compact?4:7);lobe++) {
      const angle=lobe*2.399+height, ring=lobe===0?0:height*(compact?.15:silhouette===1?.19:silhouette===2?.31:.25);
      const radius=height*(lobe===0?.37:(compact?.28:.24)+rnd()*.07);
      treeCrowns.push({x:x+Math.cos(angle)*ring,y:height*(lobe===0?.84:.63+rnd()*.16),z:z+Math.sin(angle)*ring,
        sx:radius,sy:radius*(silhouette===1?1.4:silhouette===2?.65:.85+rnd()*.3),sz:radius,ry:rnd()*6,
        color: lobe > 0 && (lobe + species) % 5 === 0 ? foliageColors[(species + 1) % foliageColors.length] : color});
    }
    if (detailedLocal && !compact) {
      const limb=(a:THREE.Vector3,b:THREE.Vector3,thickness:number)=>{
        const d=b.clone().sub(a),mid=a.clone().add(b).multiplyScalar(.5)
        treeBranches.push({x:mid.x,y:mid.y,z:mid.z,sx:d.length(),sy:thickness,sz:thickness,ry:-Math.atan2(d.z,d.x),rz:Math.atan2(d.y,Math.hypot(d.x,d.z))})
      }
      for (let branch = 0; branch < 4; branch++) {
        const angle = branch * Math.PI / 2 + height
        const fork=new THREE.Vector3(x+Math.cos(angle)*height*.25,height*.62,z+Math.sin(angle)*height*.25)
        limb(new THREE.Vector3(x,height*.34,z),fork,.085*size)
        limb(fork,new THREE.Vector3(x+Math.cos(angle+.35)*height*.39,height*.76,z+Math.sin(angle+.35)*height*.39),.045*size)
      }
      // Small outer clusters break up the crown rather than increasing every tree's cost.
      for (let tip = 0; tip < 5; tip++) {
        const angle = tip * 2.399 + height, radius = height * .14
        treeCrowns.push({ x: x + Math.cos(angle) * height * .38, y: height * (.68 + tip * .025),
          z: z + Math.sin(angle) * height * .38, sx: radius, sy: radius * .8,
          sz: radius, color: foliageColors[(species + tip) % foliageColors.length] })
      }
    }
    // Consume the same random values, then omit only trees blocking a newly
    // connected carriageway. Other park trees retain their original positions.
    const onParkWalk=Math.abs(x-HIGHBURY_PARK.x)<HIGHBURY_PARK.rx&&Math.abs(z-HIGHBURY_PARK.z)<HIGHBURY_PARK.rz&&highburyWalkSegments.some(path=>distanceToSegment(x,z,path.a,path.b)<.9)
    if(onParkWalk||carriageways.some(road=>distanceToSegment(x,z,road.a,road.b)<road.width/2+.4)){
      treeTrunks.length=startTrunks;treeCrowns.length=startCrowns;treeBranches.length=startBranches
    }
  }
  for (let i = 0; i < 5800; i++) {
    const x = rnd() * 1050 - 525, z = rnd() * 1110 - 555
    if(inCourtArea(x,z,exclusions,5)||nearLandmark(x,z))continue
    const inPark = nearPark(x, z, -5)
    if (!inPark && rnd() > .62) continue
    if (venues.some((venue) => { const p = geoPosition(venue.lat, venue.lng); return venue.id!=='highbury-fields' && Math.abs(p.x - x) < 27 && Math.abs(p.z - z) < 29 })) continue
    if (canalPoints.some((p) => Math.hypot(p.x - x, p.z - z) < 7)) continue
    if (roadSegments.some((road) => distanceToSegment(x, z, road.a, road.b) < road.width / 2 + (inPark ? .5 : 7))) continue
    tree(x, z, inPark ? .9 + rnd() * .45 : .8 + rnd() * .35)
  }
  for (const p of parks) {
    for (let i = 0; i < 48; i++) {
      const angle = i / 48 * Math.PI * 2
      const x = p.x + Math.cos(angle) * (p.rx - 1.5)
      const z = p.z + Math.sin(angle) * (p.rz - 1.5)
      if (!inCourtArea(x,z,exclusions,5)&&!nearLandmark(x,z)&&!roadSegments.some((road) => distanceToSegment(x, z, road.a, road.b) < road.width / 2 + 2)) tree(x, z, .9 + rnd() * .25)
    }
  }
  for(let i=0;i<260;i++){
    const x=70+rnd()*76,z=-105+rnd()*140;
    if(!nearPark(x,z,-5)||inCourtArea(x,z,exclusions,5)||nearLandmark(x,z))continue;
    if(roadSegments.some(road=>distanceToSegment(x,z,road.a,road.b)<road.width/2+3))continue;
    tree(x,z,.85+rnd()*.4);
  }
  // Street planes on avenues and trees behind terraces: the concept's leafy
  // density. Clearances keep trunks off carriageways, buildings and venues.
  const houseCells = new Map<string, Instance[]>()
  for (const body of bodies) {
    const key = `${Math.floor(body.x / 8)},${Math.floor(body.z / 8)}`
    if (!houseCells.has(key)) houseCells.set(key, [])
    houseCells.get(key)!.push(body)
  }
  const nearHouse = (x: number, z: number, clearance: number) => {
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      for (const body of houseCells.get(`${Math.floor(x / 8) + ox},${Math.floor(z / 8) + oz}`) ?? []) {
        if (Math.hypot(body.x - x, body.z - z) < clearance) return true
      }
    }
    return false
  }
  const planted = new Set<string>()
  const plantable = (x: number, z: number, roadClearance: number, houseClearance: number) => {
    const key = `${Math.round(x / 3.5)},${Math.round(z / 3.5)}`
    if (planted.has(key) || inCourtArea(x, z, exclusions, 5) || nearLandmark(x, z) || nearHouse(x, z, houseClearance)) return false
    if (canalPoints.some(p => Math.hypot(p.x - x, p.z - z) < 7)) return false
    if (roadSegments.some(road => distanceToSegment(x, z, road.a, road.b) < road.width / 2 + roadClearance)) return false
    planted.add(key)
    return true
  }
  for (const segment of roadSegments) {
    if (!segment.avenue) continue
    const dx = segment.b[0] - segment.a[0], dz = segment.b[1] - segment.a[1], length = Math.hypot(dx, dz)
    for (let d = 5.5; d < length - 3; d += 11) {
      for (const side of [-1, 1]) {
        const offset = segment.width / 2 + 1.35
        const x = segment.a[0] + dx / length * d - dz / length * offset * side
        const z = segment.a[1] + dz / length * d + dx / length * offset * side
        if (plantable(x, z, 1.1, 3.4)) tree(x, z, .62 + rnd() * .12, true)
      }
    }
  }
  // Plane trees line Highbury Fields' loop path, as they line the real park's walks.
  for (let i = 0; i < highburyLoop.length; i++) {
    const [ax, az] = highburyLoop[i], [bx, bz] = highburyLoop[(i + 1) % highburyLoop.length]
    const length = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / length, nz = (bx - ax) / length
    for (let d = 3; d < length - 2; d += 7) for (const side of [-1, 1]) {
      const x = ax + (bx - ax) * d / length + nx * 2.6 * side, z = az + (bz - az) * d / length + nz * 2.6 * side
      if (plantable(x, z, .5, 4)) tree(x, z, .8 + rnd() * .2)
    }
  }
  for (const p of gardenTrees) {
    if (!nearPark(p.x, p.z, 2) && plantable(p.x, p.z, 2.5, 4.4)) tree(p.x, p.z, .7 + rnd() * .3, true)
  }
  // A low understory at selected park trees makes the planting read in layers.
  // Reuse existing trunk locations; no random-stream changes or new paths.
  for(let i=0;i<treeTrunks.length;i+=7){
    const trunk=treeTrunks[i]
    if(!nearPark(trunk.x,trunk.z,-4)||!detailedNeighbourhood(trunk.x,trunk.z,115))continue
    for(const side of [-1,1]){
      const x=trunk.x+side*.7,z=trunk.z+.45
      if(!plantable(x,z,1.2,3)||parkWalkLoops.some(loop=>loop.some((a,j)=>distanceToSegment(x,z,a,loop[(j+1)%loop.length])<1.3)))continue
      gardenPlanting.push({x,y:.42,z,sx:.68,sy:.42,sz:.52,ry:i*.7,color:foliageColors[i%foliageColors.length]})
    }
  }
  // Garden shrubs were queued before the park planting was known.
  instances(finishes.shrubGeometry,leafMaterial,gardenPlanting,false)
  instances(cylinder, trunkMaterial, treeTrunks)
  instances(branchGeometry, trunkMaterial, treeBranches)
  instances(sphere, leafMaterial, treeCrowns)

  // A low, open mesh fence and individually marked courts make every venue tangible.
  const courtMarkings: Instance[] = []
  function addLine(a: THREE.Vector3, b: THREE.Vector3) {
    courtMarkings.push({x:(a.x+b.x)/2,y:a.y,z:(a.z+b.z)/2,sx:a.distanceTo(b),sy:.016,sz:.08,ry:-Math.atan2(b.z-a.z,b.x-a.x)})
  }
  const courtFencePosts: Instance[] = []
  const courtFenceRails: Instance[] = []
   const benchWood = finishes.timber
  const benches: Instance[] = []
  const benchLegs: Instance[] = []
  const hallRoofFrames:Instance[]=[],hallRoofGlass:Instance[]=[],hallRoofBars:Instance[]=[]
  const hallWallTrim:Instance[]=[],hallWallMetal:Instance[]=[],hallBase:Instance[]=[],hallVents:Instance[]=[]
  const lighting=createCourtLighting();root.add(lighting.root);
   const highburyModel=createHighbury(lighting,finishes,courtSurfaces);root.add(highburyModel.root);
  const litCourtMaterials = new Map<string, THREE.MeshStandardMaterial>()
  const highburyFocus=new THREE.Vector3(99,0,-30);
  courtFocusAnchors.set('highbury-fields',highburyFocus);anchors.set('highbury-fields',highburyFocus.clone().setY(.4));
  for(const c of renderedHighburyCourts.filter(c=>c.x>100).slice(0,4))animatedCourts.push({center:new THREE.Vector3(c.x,0,c.z),rotation:c.rotation,scale:c.depth/10.8});
  for (const venue of venues) {
    if(venue.id==='highbury-fields')continue;
    const hasFloodlights=/flood/i.test(venue.lighting);
    const surface = townCourtSurface(venue.surface)
    let courtPlaying = courtSurfaces[surface]
    if (hasFloodlights) {
      let lit = litCourtMaterials.get(surface)
      if (!lit) {
        lit = cloneCourtFinish(courtPlaying);lit.emissive.set('#a4c9b2');lit.emissiveIntensity=0
        litCourtMaterials.set(surface,lit)
      }
      courtPlaying = lit
    }
    const venueCenter = geoPosition(venue.lat, venue.lng)
    const isHighbury = /highbury fields/i.test(venue.name)
    const isTennisCentre = /islington tennis centre/i.test(venue.name)
    const groups = isHighbury
      ? [{ count: 8, columns: 2, x: 6, z: 7 }, { count: 3, columns: 1, x: -14, z: -13 }]
      : isTennisCentre ? [{ count: 2, columns: 1, x: 7, z: 0 }]
      : [{ count: Math.max(1, Math.min(venue.courts || 1, 14)), columns: (venue.courts || 1) > 5 ? 3 : (venue.courts || 1) > 1 ? 2 : 1, x: 0, z: 0 }]
    for (const layout of groups) {
    const center = venueCenter.clone().add(new THREE.Vector3(layout.x, 0, layout.z))
    const { count, columns } = layout
    const rows = Math.ceil(count / columns)
    const cw = 7.2, ch = 13.2
    const w = columns * cw + 2.8, h = rows * ch + 2.8
    mesh(box, courtSurfaces.concrete, center.x, .15, center.z, w + 4, .15, h + 4)
    mesh(box, courtOuter, center.x, .25, center.z, w, .14, h)
    if(hasFloodlights)lighting.add(center.x,center.z,w,h);
    for (let i = 0; i < count; i++) {
      const x = center.x + (i % columns - (columns - 1) / 2) * cw
      const z = center.z + (Math.floor(i / columns) - (rows - 1) / 2) * ch
      if (!courtFocusAnchors.has(venue.id)) {
        const focus=new THREE.Vector3(x,0,z)
        courtFocusAnchors.set(venue.id,focus)
        // Every venue gets a rally; the visit bar labels it a miniature animation, not live use.
        animatedCourts.push({center:focus.clone(),rotation:0,scale:1})
      } else if(isHighbury && layout===groups[0] && i===1) animatedCourts.push({center:new THREE.Vector3(x,0,z),rotation:0,scale:1})
      mesh(box, courtPlaying, x, .345, z, 5.3, .025, 10.8)
      const line = (x1: number, z1: number, x2: number, z2: number) => addLine(new THREE.Vector3(x + x1, .38, z + z1), new THREE.Vector3(x + x2, .38, z + z2))
      line(-2.65, -5.4, 2.65, -5.4); line(-2.65, 5.4, 2.65, 5.4)
      line(-2.65, -5.4, -2.65, 5.4); line(2.65, -5.4, 2.65, 5.4)
      line(-2, -5.4, -2, 5.4); line(2, -5.4, 2, 5.4)
      line(-2, -2.9, 2, -2.9); line(-2, 2.9, 2, 2.9)
      line(0, -2.9, 0, 2.9)
      line(0, -5.4, 0, -5.3); line(0, 5.4, 0, 5.3)
      mesh(courtNets.net, netMaterial, x, .73, z, 6, .8, 1).castShadow=false
      mesh(courtNets.tape, courtLine, x, 1.14, z, 6.05, .08, .065)
      const strapTop=1.14-courtNets.sag
      courtMarkings.push({x,y:(.36+strapTop)/2,z,sx:.045,sy:strapTop-.36,sz:.065})
      for (const sign of [-1, 1]) courtFencePosts.push({ x: x + sign * 3.05, y: .79, z, sx: .095, sy: 1.12, sz: .095 })
    }
    for (const sign of [-1, 1]) {
      const endFence = mesh(courtFenceGeometry(w, 2.6), courtSurfaces.fence, center.x, 1.55, center.z + sign * h / 2)
      const sideFence = mesh(courtFenceGeometry(h, 2.6), courtSurfaces.fence, center.x + sign * w / 2, 1.55, center.z, 1, 1, 1, Math.PI / 2)
      endFence.castShadow = sideFence.castShadow = false
      for (let x = -w / 2; x <= w / 2 + .1; x += w / Math.ceil(w / 3.8)) courtFencePosts.push({ x: center.x + x, y: 1.55, z: center.z + sign * h / 2, sx: .095, sy: 2.6, sz: .095 })
      for (let z = -h / 2; z <= h / 2 + .1; z += h / Math.ceil(h / 3.8)) courtFencePosts.push({ x: center.x + sign * w / 2, y: 1.55, z: center.z + z, sx: .095, sy: 2.6, sz: .095 })
      for (const y of [.75, 1.4, 2.05, 2.85]) {
        courtFenceRails.push({ x: center.x, y, z: center.z + sign * h / 2, sx: w, sy: .045, sz: .045 })
        courtFenceRails.push({ x: center.x + sign * w / 2, y, z: center.z, sx: .045, sy: .045, sz: h })
      }
      for(let slat=0;slat<4;slat++)benches.push({ x: center.x + sign * (w / 2 + 1.4) + (slat-1.5)*.175, y: .7, z: center.z, sx: .15, sy: .15, sz: 2.6 })
      for(let slat=0;slat<3;slat++)benches.push({ x: center.x + sign * (w / 2 + 1.65), y: 1.12+(slat-1)*.25, z: center.z, sx: .13, sy: .21, sz: 2.6 })
      benchLegs.push({ x: center.x + sign * (w / 2 + 1.4), y: .35, z: center.z - .95, sx: .5, sy: .7, sz: .18 })
      benchLegs.push({ x: center.x + sign * (w / 2 + 1.4), y: .35, z: center.z + .95, sx: .5, sy: .7, sz: .18 })
      for(const end of [-1,1]){
        const z=center.z+end*.95
        benchLegs.push({x:center.x+sign*(w/2+1.65),y:.94,z,sx:.09,sy:1.1,sz:.09})
        benchLegs.push({x:center.x+sign*(w/2+1.4),y:1.03,z,sx:.6,sy:.06,sz:.09})
        benchLegs.push({x:center.x+sign*(w/2+1.15),y:.84,z,sx:.09,sy:.4,sz:.09})
      }
    }
    if (/centre/i.test(venue.name)) {
      const shedx = center.x - w / 2 - 12
      const hall = mesh(box, hallRender, shedx, 4.8, center.z, 17, 9.6, h)
      hall.name = 'Tennis centre hall'
      // Long-axis ridge, with the same footprint as the original hall.
      mesh(roof, finishes.seamRoof, shedx, 9.6, center.z, h + 1.2, 3.2, 18.5, Math.PI / 2)
      // Thin ridge and sloping barge caps finish the original roof envelope.
      hallWallMetal.push({x:shedx,y:12.83,z:center.z,sx:.24,sy:.10,sz:h+1.2})
      for(const end of [-1,1])for(const side of [-1,1])hallWallMetal.push({
        x:shedx+side*4.625,y:11.2,z:center.z+end*(h/2+.6),
        sx:Math.hypot(9.25,3.2),sy:.12,sz:.16,rz:-side*Math.atan(3.2/9.25),
      })
      // Rooflights follow the existing roof pitch, leaving the ridge and eaves clear.
      for(const side of [-1,1])for(let z=-h/2+5;z<h/2-4;z+=9){
        const x=shedx+side*4.6,y=9.6+3.2*(1-4.6/9.25),rz=-side*Math.atan(3.2/9.25)
        hallRoofFrames.push({x,y:y+.06,z:center.z+z,sx:2.3,sy:.10,sz:4.7,rz})
        hallRoofGlass.push({x,y:y+.13,z:center.z+z,sx:2.05,sy:.035,sz:4.45,rz})
        hallRoofBars.push({x,y:y+.17,z:center.z+z,sx:2.05,sy:.045,sz:.065,rz})
      }
      mesh(box, stoneMaterial, shedx, .32, center.z, 17.3, .64, h + .25)
      for (const side of [-1, 1]) {
        const wallX=shedx+side*8.58
        hallBase.push({x:wallX,y:.85,z:center.z,sx:.16,sy:1.05,sz:h-.3})
        // Sill, projecting lintel and structural bays break up the broad wall;
        // glazing and door openings retain their existing positions.
        for(const y of [4.02,6.8])hallWallTrim.push({x:wallX,y,z:center.z,sx:.36,sy:y>6?.18:.14,sz:h*.82+.4})
        hallWallMetal.push({x:wallX+side*.04,y:5.72,z:center.z,sx:.16,sy:.065,sz:h*.82})
        const bays=Math.ceil(h/6)
        for(let bay=1;bay<bays;bay++){
          const z=center.z-h/2+bay*h/bays
          for(const [y,height] of [[2.6,2.7],[8.15,2.5]])hallWallTrim.push({x:wallX,y,z,sx:.30,sy:height,sz:.24})
        }
        mesh(box, metalMaterial, shedx + side * 8.7, 9.5, center.z, .18, .22, h + 1)
        for(const end of [-1,1]){
          const z=center.z+end*(h/2-.55),x=wallX+side*.18
          hallWallMetal.push({x,y:4.95,z,sx:.11,sy:8.9,sz:.11})
          for(const y of [1.0,4.8,8.8])hallWallMetal.push({x:x-side*.04,y,z,sx:.20,sy:.09,sz:.22})
        }
        mesh(box, windowMaterial, shedx + side * 8.53, 5.4, center.z, .08, 2.65, h * .82)
        for (let z = -h*.41; z <= h*.41; z += 2.4) {
          mesh(box, trimMaterial, shedx + side * 8.6, 5.4, center.z + z, .16, 2.85, .11)
        }
        for (const end of [-1, 1]) {
          mesh(box, trimMaterial, shedx + side * 8.35, 4.8, center.z + end * (h / 2 + .05), .25, 9.5, .18)
          mesh(box, metalMaterial, shedx + side * 8.7, 4.65, center.z + end * (h / 2 - .4), .15, 9.3, .15)
        }
      }
      for (const end of [-1, 1]) {
        const face = center.z + end * (h / 2 + .1)
        for(const side of [-1,1])hallBase.push({x:shedx+side*5.3,y:.85,z:face,sx:6.4,sy:1.05,sz:.16})
        // A recessed gable vent with slim louvres adds scale above the entrance.
        hallVents.push({x:shedx,y:10.5,z:face+end*.015,sx:2.6,sy:.9,sz:.08})
        for(const y of [10.12,10.31,10.50,10.69,10.88])hallWallMetal.push({x:shedx,y,z:face+end*.08,sx:2.65,sy:.075,sz:.19})
        for(const side of [-1,1])hallWallMetal.push({x:shedx+side*1.35,y:10.5,z:face+end*.08,sx:.09,sy:1.0,sz:.19})
        for(const side of [-1,1]){
          hallWallTrim.push({x:shedx+side*7.7,y:5.5,z:face,sx:.22,sy:7.8,sz:.24})
          hallWallTrim.push({x:shedx+side*4.5,y:6.1,z:face+end*.02,sx:3.5,sy:1.75,sz:.18})
          hallRoofGlass.push({x:shedx+side*4.5,y:6.1,z:face+end*.15,sx:3.2,sy:1.45,sz:.08})
          hallWallMetal.push({x:shedx+side*4.5,y:6.1,z:face+end*.21,sx:.075,sy:1.45,sz:.05})
          hallWallTrim.push({x:shedx+side*4.5,y:5.23,z:face+end*.15,sx:3.6,sy:.13,sz:.4})
        }
        mesh(box, metalMaterial, shedx, 1.5, face, 3.8, 3, .2)
        for (const side of [-1, 1]) {
          mesh(box, windowMaterial, shedx + side * .87, 1.5, face + end * .12, 1.56, 2.65, .08)
          mesh(box, trimMaterial, shedx + side * .13, 1.35, face + end * .21, .045, .55, .06)
        }
        mesh(box, metalMaterial, shedx, 1.5, face + end * .19, .07, 2.8, .08)
        mesh(box, stoneMaterial, shedx, .12, face + end * .34, 4.2, .24, .8)
        mesh(box, trimMaterial, shedx, 3.1, face + end * .3, 4.6, .16, .9)
        // Wall-mounted canopy brackets tuck below the existing entrance hood.
        for(const side of [-1,1]){
          hallWallMetal.push({x:shedx+side*1.8,y:2.88,z:face+end*.12,sx:.075,sy:.35,sz:.09})
          hallWallMetal.push({x:shedx+side*1.8,y:3.0,z:face+end*.30,sx:.075,sy:.08,sz:.42})
        }
      }
    }
    if (/highbury fields/i.test(venue.name)) {
      for (let i = 0; i < 25; i++) {
        const a = i / 25 * Math.PI * 2
        shrubs.push({ x: center.x + Math.cos(a) * (w / 2 + 4), y: .7, z: center.z + Math.sin(a) * (h / 2 + 4), sx: 1, sy: .6, sz: 1.3, color: '#708950' })
      }
    }
    }
  }
  instances(box, courtSurfaces.steel, courtFencePosts)
  instances(box, courtSurfaces.steel, courtFenceRails, false)
  instances(box, benchWood, benches)
  instances(box, metalMaterial, benchLegs)
  instances(box,metalMaterial,hallRoofFrames,false)
  instances(box,windowMaterial,hallRoofGlass,false)
  instances(box,trimMaterial,hallRoofBars,false)
  instances(box,trimMaterial,hallWallTrim,false)
  instances(box,metalMaterial,hallWallMetal,false)
  instances(box,doorMaterial,hallVents,false)
  if(hallBase.length)instances(box,cloneWorldArchitecturalFinish(finishes.brick,'#a5967e'),hallBase,false)
  instances(sphere, leafMaterial, shrubs)
  instances(box, courtLine, courtMarkings, false)

  // A few Islington silhouettes: church spires, a civic clock, and a small football ground.
  function church(x: number, z: number, scale = 1) {
    const g = new THREE.Group(); g.position.set(x, 0, z); g.scale.setScalar(scale); root.add(g)
    mesh(box, stoneMaterial, 0, 5, 0, 8, 10, 17, 0, g)
    mesh(roof, roofMaterial, 0, 10, 0, 17.7, 4, 8.7, Math.PI / 2, g)
    mesh(box, stoneMaterial, 0, 8.8, 10, 5.6, 17.6, 5.6, 0, g)
    mesh(new THREE.ConeGeometry(4.1, 13, 4), roofMaterial, 0, 23.5, 10, 1, 1, 1, Math.PI / 4, g)
    mesh(box, windowMaterial, 0, 13, 12.85, 1.6, 3.2, .15, 0, g)
    for (let i = -1; i <= 1; i++) for (const side of [-1, 1]) mesh(box, windowMaterial, side * 4.04, 6.3, i * 4.8, .1, 4, 1.5, 0, g)
  }
  // Highbury buildings now come from mapped footprints, including the church.
  church(38, 134, .75)
  church(-227, -32, .72)

  const landmarks=createLandmarks(geoPosition,finishes);root.add(landmarks)
  const gear=createGear(geoPosition,exclusions);root.add(gear.root)

  const stations: Station[] = mapStations.map(s=>({name:s.name,position:geoPosition(s.lat,s.lng).setY(6),lines:s.lines}))
  // Station markers provide orientation; schematic Tube connections belong in
  // Places, rather than looking like unexplained tracks across the lawns.
  const transit = new THREE.Group();transit.name='Stations';root.add(transit)
  const stationBrick = cloneWorldArchitecturalFinish(finishes.brick,'#b27e5d')
  const stationArch=archedOpeningGeometry(),stationFrames:Instance[]=[],stationGlass:Instance[]=[],stationTrim:Instance[]=[],stationDoors:Instance[]=[],stationRoof:Instance[]=[]
  for (const station of stations) {
    const p = station.position
    mesh(box, stationBrick, p.x, 2.5, p.z, 7, 5, 5, 0, transit)
    stationTrim.push({x:p.x,y:.15,z:p.z,sx:7.3,sy:.3,sz:5.3})
    stationTrim.push({x:p.x,y:5.05,z:p.z,sx:7.8,sy:.25,sz:5.8})
    stationRoof.push({x:p.x,y:5.22,z:p.z,sx:7.1,sy:.08,sz:5.1})
    for(const side of [-1,1]){
      stationTrim.push({x:p.x+side*3.65,y:5.42,z:p.z,sx:.22,sy:.5,sz:5.5})
      stationTrim.push({x:p.x,y:5.42,z:p.z+side*2.65,sx:7.5,sy:.5,sz:.22})
      stationTrim.push({x:p.x+side*3.1,y:2.5,z:p.z+2.6,sx:.25,sy:4.7,sz:.3})
    }
    stationFrames.push({x:p.x,y:.10,z:p.z+2.58,sx:3.9,sy:4.0,sz:1})
    stationGlass.push({x:p.x,y:.26,z:p.z+2.62,sx:3.42,sy:3.54,sz:1})
    stationDoors.push({x:p.x,y:1.1,z:p.z+2.66,sx:3.24,sy:2,sz:.08})
    stationTrim.push({x:p.x,y:1.1,z:p.z+2.72,sx:.065,sy:2.05,sz:.065})
    stationTrim.push({x:p.x,y:2.13,z:p.z+2.72,sx:3.4,sy:.075,sz:.065})
    for(const x of [-2.4,0,2.4]){
      stationTrim.push({x:p.x+x,y:4.48,z:p.z+2.56,sx:1.15,sy:.64,sz:.15})
      stationGlass.push({x:p.x+x,y:4.23,z:p.z+2.65,sx:.9,sy:.50,sz:1})
    }
  }
  instances(stationArch,trimMaterial,stationFrames,false,transit)
  instances(stationArch,windowMaterial,stationGlass,false,transit)
  instances(box,trimMaterial,stationTrim,true,transit)
  instances(box,doorMaterial,stationDoors,false,transit)
  instances(box,finishes.membrane,stationRoof,false,transit)

  // An intentionally playful model railway, not a representation of live railway routes.
  const railway = new THREE.Group(); root.add(railway)
  const track = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-304, 8, 265), new THREE.Vector3(-338, 8, -54),
    new THREE.Vector3(-246, 8, -295), new THREE.Vector3(-8, 8, -297),
    new THREE.Vector3(174, 8, -210), new THREE.Vector3(302, 8, 5),
    new THREE.Vector3(251, 8, 256), new THREE.Vector3(-11, 8, 335),
  ], true, 'catmullrom', .42)
  const archProfile=new THREE.Shape();
  archProfile.moveTo(-6,0);archProfile.lineTo(-6,7.4);archProfile.lineTo(6,7.4);archProfile.lineTo(6,0);
  archProfile.lineTo(4.85,0);archProfile.lineTo(4.85,2.0);archProfile.absarc(0,2.0,4.85,0,Math.PI,false);archProfile.lineTo(-4.85,0);archProfile.closePath();
  const archGeometry=new THREE.ExtrudeGeometry(archProfile,{depth:3.6,bevelEnabled:false,curveSegments:12});archGeometry.translate(0,0,-1.8);
  const archRing=new THREE.RingGeometry(4.84,5.15,28,1,0,Math.PI);archRing.translate(0,2,0);
  const arches:Instance[]=[],archFaces:Instance[]=[];
  const parapets: Instance[] = [], copings: Instance[] = [], piers: Instance[] = []
  const tracksideShrubs: Instance[] = [], ballastStones: Instance[] = []
  const archCount=Math.ceil(track.getLength()/12);
  for(let i=0;i<archCount;i++){
    const t=(i+.5)/archCount,p=track.getPointAt(t),tangent=track.getTangentAt(t),ry=-Math.atan2(tangent.z,tangent.x);
    if(inCourtArea(p.x,p.z,exclusions,5))continue;
    arches.push({x:p.x,y:0,z:p.z,sx:track.getLength()/archCount/12+.015,sy:1,sz:1,ry});
    for(const side of [-1,1])archFaces.push({x:p.x-tangent.z*side*1.82,y:0,z:p.z+tangent.x*side*1.82,sx:1,sy:1,sz:1,ry:ry+(side===-1?Math.PI:0)});
    for (const side of [-1, 1]) {
      const x = p.x - tangent.z * side * 2.1, z = p.z + tangent.x * side * 2.1
      parapets.push({ x, y: 8.35, z, sx: track.getLength() / archCount + .12, sy: 1.05, sz: .32, ry })
      copings.push({ x, y: 8.91, z, sx: track.getLength() / archCount + .16, sy: .16, sz: .46, ry })
      piers.push({ x, y: 4, z, sx: .5, sy: 8, sz: .5, ry })
      // Trackside growth belongs to the illustrative railway, not a new surveyed route.
      const bx = p.x - tangent.z * side * 4.4, bz = p.z + tangent.x * side * 4.4
      if (detailedNeighbourhood(bx, bz, 250) &&
          !inCourtArea(bx, bz, exclusions, 4) && !nearLandmark(bx, bz) &&
          !roadSegments.some(road => distanceToSegment(bx, bz, road.a, road.b) < road.width / 2 + 2)) {
        tracksideShrubs.push({ x: bx, y: .65, z: bz, sx: 1.8, sy: .75, sz: 1.3, ry,
          color: foliageColors[i % foliageColors.length] })
      }
    }
  }
  const railwayBrick=cloneWorldArchitecturalFinish(finishes.brick,'#b27e5d')
  const archStone=cloneArchitecturalFinish(finishes.stucco,'#d6c9af')
  const prepareArchStone=archStone.onBeforeCompile,archStoneKey=archStone.customProgramCacheKey()
  // Radial mortar divides the existing half-ring into voussoirs. It shades the
  // stone rather than cutting gaps or adding more arch/shadow geometry.
  archStone.onBeforeCompile=(shader,renderer)=>{
    prepareArchStone.call(archStone,shader,renderer)
    shader.vertexShader='varying float archCourse;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      archCourse=atan(position.y-2.0,position.x)*28.0/3.14159265359;
    `)
    shader.fragmentShader='varying float archCourse;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float archPixel=max(fwidth(archCourse),.001);
      float archJointDistance=abs(fract(archCourse+.5)-.5);
      float archJoint=1.0-smoothstep(.022,.022+archPixel*.5,archJointDistance);
      archJoint=mix(archJoint,.044,smoothstep(.15,.6,archPixel));
      diffuseColor.rgb*=1.0-archJoint*.3;
    `)
  }
  archStone.customProgramCacheKey=()=>`${archStoneKey}-viaduct-joints-v1`
   instances(archGeometry,railwayBrick,arches,true,railway);
  instances(archRing,archStone,archFaces,false,railway);
  instances(box,railwayBrick,parapets,true,railway)
  instances(box,trimMaterial,copings,true,railway)
  instances(box,railwayBrick,piers,true,railway)
  instances(sphere,leafMaterial,tracksideShrubs,true,railway)
  const sleepers: Instance[] = []
  const ballast: Instance[] = []
  const railPositions: number[] = []
  const railsMat = new THREE.LineBasicMaterial({ color: '#626b62' })
  const samples = 900
  for (let i = 0; i < samples; i++) {
    const t = i / samples, next = (i + 1) / samples
    const p = track.getPointAt(t), q = track.getPointAt(next)
    const tangent = track.getTangentAt(t)
    const ry = -Math.atan2(tangent.z, tangent.x)
    ballast.push({ x: p.x, y: p.y - .38, z: p.z, sx: p.distanceTo(q) + .1, sy: .65, sz: 3.7, ry })
    if (i % 3 === 0) sleepers.push({ x: p.x, y: p.y + .02, z: p.z, sx: .26, sy: .15, sz: 2.9, ry })
    if (i % 2 === 0 && detailedNeighbourhood(p.x, p.z, 250)) {
      for (const side of [-1, 1]) {
        ballastStones.push({ x: p.x - tangent.z * side * 1.48, y: p.y + .03,
          z: p.z + tangent.x * side * 1.48, sx: .28, sy: .1, sz: .2, ry: i * .71,
          color: i % 4 === 0 ? '#b4b1a5' : '#8a8c83' })
      }
    }
    for (const side of [-1, 1]) {
      const normal = new THREE.Vector3(-tangent.z, 0, tangent.x).multiplyScalar(side * .87)
      const qt = track.getTangentAt(next)
      const qnormal = new THREE.Vector3(-qt.z, 0, qt.x).multiplyScalar(side * .87)
      railPositions.push(p.x + normal.x, p.y + .18, p.z + normal.z, q.x + qnormal.x, q.y + .18, q.z + qnormal.z)
    }
  }
   instances(box, finishes.ballast, ballast, true, railway)
   instances(box, finishes.timber, sleepers, false, railway)
  instances(box,stoneMaterial,ballastStones,false,railway)
  const railsGeo = new THREE.BufferGeometry(); railsGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPositions, 3))
  railway.add(new THREE.LineSegments(railsGeo, railsMat))
  const train=createMiniatureTrain();railway.add(train.root)
  const carriages=train.carriages
  const trackLength = track.getLength()
  const walkPieces:Instance[]=[]
  for(const source of walkPaths)for(const {points} of pedestrianPaths(source,exclusions))for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    walkPieces.push({x:(a.x+b.x)/2,y:.07,z:(a.z+b.z)/2,sx:a.distanceTo(b)+.2,sy:.06,sz:1.4,ry:-Math.atan2(b.z-a.z,b.x-a.x)})
  }
  for(const [a,b] of courtApproaches)walkPieces.push({x:(a.x+b.x)/2,y:.045,z:(a.z+b.z)/2,sx:a.distanceTo(b),sy:1,sz:1.4,ry:-Math.atan2(b.z-a.z,b.x-a.x)})
  drawParkPaths(walkPieces)
  const life=createTownLife(animatedCourts,walkPaths,geoPosition,exclusions)
  root.add(life.root)
  let trainDistance = .4
  let windTime=0
  let windStrength = .045
  let previous = 0
  let trainPositioned = false
  function animate(seconds: number, runTrain: boolean, runActivity: boolean, runBuses: boolean) {
    const delta = Math.min(.08, Math.max(0, seconds - previous)); previous = seconds
    gear.animate(delta,runActivity)
    life.animate(delta,runActivity,runBuses)
    if(runActivity) windTime += delta
    finishes.setWind(windTime, windStrength)
    if (!runTrain && trainPositioned) return
    if (runTrain) trainDistance = (trainDistance + delta * 12 / trackLength) % 1
    carriages.forEach((carriage, index) => {
      const t = (trainDistance - index * 8.9 / trackLength + 1) % 1
      const p = track.getPointAt(t), tangent = track.getTangentAt(t)
      carriage.position.copy(p).setY(p.y + .25)
      carriage.rotation.y = Math.atan2(tangent.x, tangent.z)
    })
    trainPositioned = true
  }
  animate(0, false, false, false)

  return {
    root, stations, anchors, courtFocusAnchors,
    vanPosition:gear.van.position,
    setActivity:life.setActivity,
    setWind(strength: number) { windStrength = strength },
    setRain:finishes.setRain,
    setBuses:life.setBuses,
    setBusRoute:life.setBusRoute,
    setNight(night) {
      lighting.setNight(night);highburyModel.setNight(night);litCourtMaterials.forEach(material => { material.emissiveIntensity=night?.22:0 });
      streetLamps.setNight(night);landmarks.setNight(night)
      windowMaterial.emissiveIntensity = night ? .75 : 0
      windowMaterial.color.set(night ? '#e0bd7d' : '#465e65')
      train.setNight(night)
      life.setNight(night)
      gear.setNight(night)
    },
    setTransit(visible) { transit.visible = visible },
    animate,
    dispose() {
      lighting.dispose();streetLamps.dispose();finishes.dispose();courtSurfaces.dispose();
      const geometries = new Set<THREE.BufferGeometry>([courtNets.net,courtNets.tape])
      const materials = new Set<THREE.Material>()
      root.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Sprite) {
          geometries.add(object.geometry)
          const mats = Array.isArray(object.material) ? object.material : [object.material]
          mats.forEach((material) => materials.add(material))
        }
      })
      geometries.forEach((geometry) => geometry.dispose())
      materials.forEach((material) => material.dispose())
    },
  }
}
