import { attachMapOrbitGesture, clubCourtEye, clubOverviewEye, orbitMapCamera, zoomClubOverview } from '../scene/mapNavigation';
import type { ViewSettings } from '../data/viewQuality'
import {
  createBalconyBracket, createChangeoverShade, createClubSash, createClubTrunk, createCourtPad,
  createCourtClockCase, createRoofLantern,
  createDormer, createFlowerBorder, createGardenTable, createLandmarkClock, createMapBench, createMapCourtKit,
  createMapDoorcase, createMapNetPost, createRoofExtractor, createSpectatorKit, createStandAisle, createStandSeat,
  createQueensGallery, createUmpireChair, createWallIvy, createWimbledonRoof, SASH_GLASS_DEPTH,
} from '../scene/mapFurniture'
import { curvedRow, ovalStands, parkedRoofs, queensEnd, queensGalleryBays, straightRow } from '../scene/standRows'
import { createStandSpectators, spectatorRow } from '../scene/standSpectators'
import { createClubPennants } from '../scene/clubPennants'
import { createClubRallyBoards } from '../scene/clubRallyBoards'
import { MapViewControl } from './MapViewControl'
import { MiniTennis } from './MiniTennis'
import { createPortal } from 'react-dom'
import { startWithMapDetails } from './useVisibleViewport'
import { QualityControl } from './QualityControl'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js'
import { iconicClubs, tournamentDates, type IconicClubId, type Tournament } from '../data/tennisAtlas'
import { AtlasMiniature } from './AtlasMiniature'
import { MapCredit } from './MapCredit'
import { Icon } from './Icon'
import { LightingControl } from './LightingControl'
import { cloneArchitecturalFinish, createMiniatureMaterials, SHADOW_PROXY_LAYER } from '../scene/miniatureMaterials'
import { createTownLife, type RallyCourt } from '../scene/createTownLife'
import { createVenueLighting } from '../scene/createVenueLighting'
import { updateSceneLight, weatherWind } from '../scene/sceneAtmosphere'
import { createClubStreetlights, CLUB_UNITS_PER_MAP_UNIT } from '../scene/streetLighting'
import { createWeather, weatherZoom, type WeatherSceneKind } from '../scene/createWeather'
import { adjacentCourtStop, createMappedVenue, mappedCourtPosition, TERRACE_SHADE } from '../scene/mappedVenue'
import { addSkyEnvironment, scenePixelRatio, createAdaptiveResolution, createLensFinish, resizeLensFinish, applyViewFocus, applySceneGrade, fitBoroughHaze, SCENE_TONE_MAPPING, collectOcclusionExclusions } from '../scene/renderQuality'
import { courtFenceGeometry, createClubSurfaces, type ClubCourtSurface } from '../scene/clubSurfaces'
import { createAntialiasedBeauty } from '../scene/antialiasedBeauty'
import { createCourtNetGeometries } from '../scene/courtNet'
import { createViewShadowFitter } from '../scene/viewShadows'
import './IconicCourtView.css'

type CourtStop = { id: string; name: string; note: string; x: number; z: number }

const COURTS: Record<IconicClubId, CourtStop[]> = {
  wimbledon: [
    { id: 'centre', name: 'Centre Court', note: 'The principal show court sits south of No. 1 Court, with the Tea Lawn on its Church Road side.', x: 0, z: 34 },
    { id: 'number-one', name: 'No. 1 Court', note: 'The rounder northern show court sits beside The Hill and the Aorangi entrance.', x: 0, z: -73 },
    { id: 'number-two', name: 'No. 2 Court', note: 'A smaller show court anchors the south-east corner of the main grounds.', x: 76, z: 117 },
    { id: 'number-three', name: 'No. 3 Court', note: 'No. 3 Court sits to the west of the southern outer-court rows.', x: -76, z: 113 },
    { id: 'outer', name: 'Outer courts', note: 'Courts 14–17 sit between the two great show courts; Courts 4–11 make two rows to the south.', x: 30, z: -11 },
  ],
  queens: [
    { id: 'arena', name: 'Andy Murray Arena', note: 'The former Centre Court is framed by the South, East and North stands beside the clubhouse.', x: -60, z: 0 },
    { id: 'court-one', name: 'Court 1', note: 'Court 1 sits closest to the arena in the middle bank of numbered grass courts.', x: 13, z: 0 },
    { id: 'outer', name: 'Courts 2–10', note: 'The numbered courts form three compact rows: 5–6 to the north, 1–4 centrally, and 7–10 to the south.', x: 64, z: 1 },
    { id: 'practice', name: 'Practice viewing', note: 'The tournament plan marks practice-court viewing along the eastern side of the numbered courts.', x: 102, z: -8 },
  ],
}

const GROUNDS_MAPS: Record<IconicClubId, string> = {
  wimbledon: 'https://www.wimbledon.com/en_GB/maps',
  queens: 'https://www.lta.org.uk/49afa0/siteassets/events/hsbc/map/hsbc-championships-site-map-2025.pdf',
}

type SceneHandle = { orbit: (yaw:number|'north', pitch:number)=>void; focus: (courtId: string) => void; zoom: (factor: number) => void; reset: () => void; activate: (id: IconicClubId) => void; frame: () => void }

function buildScene(id: IconicClubId, invalidate: () => void) {
  const scene = new THREE.Scene()
  const haze = new THREE.Fog('#bacdd2')
  scene.fog = haze
  scene.background = new THREE.Color(id === 'wimbledon' ? '#dce7d5' : '#e4e8d7')
  const unitBox = new THREE.BoxGeometry(1, 1, 1)
  // One bevel segment is sufficient for these instanced roadside miniatures.
  const carShell = new RoundedBoxGeometry(1, 1, 1, 1, .08)
  const carCabin = new THREE.BoxGeometry(1, 1, 1)
  const cabinVertices = carCabin.getAttribute('position')
  for (let i = 0; i < cabinVertices.count; i++) if (cabinVertices.getY(i) > 0) {
    cabinVertices.setX(i, cabinVertices.getX(i) * .76)
    cabinVertices.setZ(i, cabinVertices.getZ(i) * .82)
  }
  carCabin.computeVertexNormals()
  const carWheel = new THREE.CylinderGeometry(1, 1, 1, 10)
  carWheel.rotateX(Math.PI / 2)
  const finishes = createMiniatureMaterials()
  const surfaces = createClubSurfaces(finishes.parkGrass, invalidate)
  // Keep the scanned finishes distinct under cloud and in roof shade. The
  // club across the lake includes clay alongside the grass illustrations.
  surfaces.grass.color.set('#c1ebaa')
  surfaces.clay.color.set('#f2a37a')
  const unitPlane = new THREE.PlaneGeometry(1, 1)
  const fencePlane = courtFenceGeometry(1, 1)
  const pathJoinGeometry=new THREE.CircleGeometry(.5,16);pathJoinGeometry.rotateX(-Math.PI/2)
  const courtNets = createCourtNetGeometries(.65,.045)
  const materials = new Map<string, THREE.MeshStandardMaterial>()
  const batches = new Map<string, { material: THREE.Material; geometry: THREE.BufferGeometry; castShadow: boolean; matrices: THREE.Matrix4[] }>()
  const transform = new THREE.Object3D()
  let placement = new THREE.Matrix4()
  const place = (x: number, z: number, angle: number, scale: number, draw: () => void) => {
    const previous = placement
    placement = previous.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle), new THREE.Vector3(scale, scale, scale)))
    try { draw() } finally { placement = previous }
  }
  const matches: RallyCourt[] = []
  const boardFrames: {placement:THREE.Matrix4;centre:number}[] = []
  const grassColours = new Set(['#a4bd8b', '#a9bd90', '#8eac70', '#95b579', '#668e4d', '#6d9653', '#739b57', '#2f6948', '#3b6e4b'])
  const pavingColours = new Set(['#d6d5bf', '#dcdac4', '#d8d4be', '#ddd7c4', '#ded9c6'])
  const material = (colour: string) => {
    let value = materials.get(colour)
    if (!value) {
      const asphalt = colour === '#85897e' || colour === '#a4a598'
      const base = grassColours.has(colour) ? finishes.parkGrass : colour === '#c9c2ad' ? finishes.parkPath : colour === '#ccc5b0' ? finishes.paving : [...pavingColours, '#ded6c4', '#c2baa6', '#d8ddd7', '#e4e5d4'].includes(colour) ? surfaces.concrete : ['#a9775a', '#986b55', '#ad866b', '#aa7c60', '#ad7759', '#b39a79'].includes(colour) ? finishes.brick : ['#3d5143', '#4d5e56', '#66736c', '#52625c', '#727d73', '#5c6964'].includes(colour) ? finishes.slate : asphalt ? finishes.asphalt : colour === '#a4a191' ? finishes.ballast : colour === '#746b51' ? finishes.timber : colour === '#3f5b49' ? surfaces.steel : null
      // Project courses in metres even on the long walls and curved stadium drum.
      const projected = base === finishes.brick || base === finishes.paving || base === finishes.asphalt || base === finishes.parkPath
      value = colour === '#456b63' ? cloneArchitecturalFinish(finishes.glazing, colour) : base ? (projected ? cloneArchitecturalFinish(base, colour) : base.clone()) : new THREE.MeshStandardMaterial({ roughness: .9 })
      value.color.set(colour)
      if (colour === '#50686a') { value.roughness = .3; value.metalness = .08; value.envMapIntensity = .8 }
      if (colour === '#f5f2df') { value.emissive.set('#f5f2df'); value.emissiveIntensity = .12 }
      materials.set(colour, value)
    }
    return value
  }
  const instance = (mat: THREE.Material, castShadow = true, geometry: THREE.BufferGeometry = unitBox) => {
    transform.updateMatrix()
    const key = `${geometry.uuid}-${mat.uuid}-${castShadow}`
    if (!batches.has(key)) batches.set(key, { material: mat, geometry, castShadow, matrices: [] })
    const matrix=placement.clone().multiply(transform.matrix)
    batches.get(key)?.matrices.push(matrix)
    return matrix
  }
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, colour: string, shadow = true) => {
    transform.position.set(x, y, z)
    transform.rotation.set(0, 0, 0)
    transform.scale.set(w, h, d)
    instance(material(colour), shadow)
  }
  const pathJoin=(x:number,z:number,width:number,colour='#c9c2ad')=>{
    transform.position.set(x,.039,z);transform.rotation.set(0,0,0);transform.scale.set(width,1,width)
    instance(material(colour),false,pathJoinGeometry)
  }
  const beam = (a: THREE.Vector3, b: THREE.Vector3, thickness: number, colour: string) => {
    transform.position.copy(a).add(b).multiplyScalar(.5)
    transform.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
    transform.scale.set(thickness, a.distanceTo(b), thickness)
    instance(material(colour))
  }
  const ring = (x: number, y: number, z: number, innerX: number, innerZ: number, outerX: number, outerZ: number, colour: string, sides: number, depth = .15) => {
    const shape = new THREE.Shape()
    const hole = new THREE.Path()
    const trace = (path: THREE.Path, rx: number, rz: number, reverse: boolean) => {
      for (let i = 0; i <= sides; i++) {
        const angle = i * Math.PI * 2 / sides * (reverse ? -1 : 1)
        const px = Math.cos(angle) * rx, py = Math.sin(angle) * rz
        if (i === 0) path.moveTo(px, py)
        else path.lineTo(px, py)
      }
    }
    trace(shape, outerX, outerZ, false)
    if (innerX > 0 && innerZ > 0) {
      trace(hole, innerX, innerZ, true)
      shape.holes.push(hole)
    }
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1 }), material(colour))
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(x, y, z)
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.applyMatrix4(placement)
    scene.add(mesh)
  }
  const canopy = finishes.foliageGeometry
  const trunk = createClubTrunk()
  const crowns:THREE.Matrix4[]=[], tints:THREE.Color[]=[]
  const newGrowth=new THREE.Color('#b3be6a')
  const tree = (x: number, z: number, size: number, shade: string) => {
    // Three silhouettes (round, columnar, spreading) so no two neighbours repeat.
    const kind = Math.floor(Math.abs(Math.sin(x * 12.9 + z * 78.2)) * 3)
    const spread = kind === 1 ? .30 : kind === 2 ? .62 : .48, lift = kind === 1 ? 1.26 : 1
    // The Blender forks point at the original three side lobes. Rotate the
    // entire trunk with them and keep each root anchored in the ground.
    transform.position.set(x,-.24,z)
    transform.rotation.set(0,-x,0)
    transform.scale.set(size*spread/.48,size*lift,size*spread/.48)
    instance(paintKit,true,trunk)
    for (let lobe = 0; lobe < 4; lobe++) {
      const leader=lobe===0, angle = lobe * 2.399 + x, radius = leader ? 0 : size * spread
      const lean=Math.sin(angle*1.4+z)
      const height=leader?1.69:1.27+lobe*.06+lean*.105
      transform.position.set(x + Math.cos(angle) * radius, size*height*lift, z + Math.sin(angle) * radius)
      transform.rotation.set(0, angle, lean*.22)
      const width=size*(leader?.65:.52)*(kind===1?.82:1)
      transform.scale.set(width*(1+lean*.13),size*(leader?.69:.55)*lift,width*(1-lean*.11))
      transform.updateMatrix()
      crowns.push(placement.clone().multiply(transform.matrix))
      const tint=new THREE.Color(shade).multiplyScalar(leader?1.11:.87+.12*lean)
      tints.push(leader?tint.lerp(newGrowth,.13):tint)
    }
  }
  // Parked vehicles share geometry and instanced parts, like the façades.
  // Their original length/width and roadside positions stay unchanged.
  const parkedCar = (colour: string, variation: number) => {
    const part = (geometry: THREE.BufferGeometry, x: number, y: number, z: number, w: number, h: number, d: number, tone: string, shadow = false) => {
      transform.position.set(x, y, z); transform.rotation.set(0, 0, 0); transform.scale.set(w, h, d)
      instance(material(tone), shadow, geometry)
    }
    const tall = variation % 3 === 0, cabinHeight = tall ? .66 : .53
    part(carShell, 0, .65, 0, 3.8, .74, 1.55, colour, true)
    part(carCabin, -.15, 1.02 + cabinHeight / 2, 0, tall ? 2.3 : 2.05, cabinHeight, 1.33, '#50686a')
    part(carShell, -.15, 1.04 + cabinHeight, 0, tall ? 1.78 : 1.58, .075, 1.12, colour)
    for (const side of [-1, 1]) {
      box(-.15, 1.02 + cabinHeight / 2, side * .67, .075, cabinHeight, .04, colour, false)
      for (const axle of [-1.15, 1.15]) {
        part(carWheel, axle, .35, side * .70, .31, .31, .15, '#39433c')
        part(carWheel, axle, .35, side * .778, .16, .16, .025, '#b5ad96')
      }
      for (const end of [-1, 1]) box(end * 1.88, .77, side * .51, .04, .16, .31, end > 0 ? '#ded8c3' : '#92614f', false)
      box(side * 1.86, .48, 0, .08, .13, 1.27, '#39433c', false)
    }
  }
  // Keep the club coordinate system in metres. The existing instance batches
  // own all used geometry and materials and release them with the club.
  const bench = createMapBench(finishes.timber, surfaces.steel)
  const kit = createMapCourtKit(id), chair = createUmpireChair(id), post = createMapNetPost()
  const shade = createChangeoverShade(id)
  const pads = createCourtPad(id), planters = createFlowerBorder(id), flowers = createFlowerBorder()
  const gable = createDormer(), distantGable = createDormer(false)
  const paintKit = new THREE.MeshStandardMaterial({ vertexColors:true, roughness:.72 })
  const prop = (geometry:THREE.BufferGeometry, x:number, y:number, z:number, angle=0, finish=paintKit, height=1) => {
    transform.position.set(x,y,z)
    transform.rotation.set(0,angle,0)
    transform.scale.set(1,height,1)
    instance(finish,true,geometry)
  }
  const windowBox = (sill:number) => {
    transform.position.set(0,sill,.405)
    transform.rotation.set(0,0,0)
    transform.scale.set(.30,.37,.22)
    instance(paintKit,false,planters)
  }
  const parkBenchPair = (x:number,z:number,angle:number) => place(x,z,angle,1,()=>{
    for(const d of [-3,3]){
      box(0,-.12,d,1.05,.26,2.2,'#ddd7c4',false)
      prop(bench.geometry,0,.01,d,0,bench.material)
    }
    transform.position.set(0,.08,0)
    transform.rotation.set(0,Math.PI/2,0)
    transform.scale.set(.60,.75,.82)
    instance(paintKit,false,planters)
  })
  let fan: ReturnType<typeof createRoofExtractor> | undefined
  const extractor = (x:number,y:number,z:number) => {
    fan ??= createRoofExtractor()
    prop(fan.geometry,x,y,z,0,fan.material)
  }
  const dormer = (x:number,y:number,z:number,angle:number,detailed:boolean) => prop(detailed?gable:distantGable,x,y,z,angle)
  const border = (x:number,z:number,angle:number) => prop(flowers,x,-.12,z,angle)
  let bistro: ReturnType<typeof createGardenTable> | undefined
  const terraceTable = (x:number,y:number,z:number,angle:number) => {
    bistro ??= createGardenTable()
    transform.position.set(x,y,z)
    transform.rotation.set(0,angle,0)
    // Share the show-court batch, leaving room for both chairs between the pots.
    transform.scale.set(TERRACE_SHADE.width,1,TERRACE_SHADE.depth)
    instance(paintKit,true,shade)
    transform.scale.set(1,1,1)
    instance(bistro.material,true,bistro.geometry)
  }
  const plainSash=createClubSash(false), hoodedSash=createClubSash(true), entrance=createMapDoorcase()
  const ivy=id==='wimbledon'?createWallIvy():null
  const bracket=id==='queens'?createBalconyBracket():null
  const clockFace=createLandmarkClock()
  const clockCase=createCourtClockCase(id), lantern=createRoofLantern()
  const rooflight=(x:number,y:number,z:number,scale:number)=>{
    transform.position.set(x,y,z)
    transform.rotation.set(0,0,0)
    transform.scale.setScalar(scale)
    instance(paintKit,false,lantern)
  }
  // Facade helpers work in the local outward-facing frame of each wall.
  const sash=(y:number,w:number,h:number,hood=false)=>{
    transform.position.set(0,y,0)
    transform.rotation.set(0,0,0)
    transform.scale.set(w,h,1)
    instance(paintKit,false,hood?hoodedSash:plainSash)
    transform.position.z=SASH_GLASS_DEPTH
    instance(material('#456b63'),false,unitPlane)
  }
  const doorway=(colour:string)=>{
    box(0,1.05,.24,.85,2.1,.21,colour,false)
    prop(entrance.geometry,0,0,0,0,entrance.material)
  }
  const dial=(y:number,r:number)=>{
    transform.position.set(0,y,0);transform.rotation.set(0,0,0);transform.scale.setScalar(r)
    instance(paintKit,true,clockFace)
  }
  const balcony=(x:number,side:number)=>{
    if(!bracket)return
    prop(bracket,x,2.65,0)
    transform.position.set(x,2.79+.43*.5,side*.58)
    transform.rotation.set(0,0,0)
    transform.scale.set(.45,.50,.32)
    instance(paintKit,false,planters)
  }
  // Fit whole two-metre sections to each run without clipping the corner caps.
  const padRun = (x:number,z:number,angle:number,length:number) => {
    const count=Math.ceil(length/2),span=length/count
    for(let i=0;i<count;i++){
      const d=span*(i+.5)-length/2
      transform.position.set(x+Math.sin(angle)*d,.18,z+Math.cos(angle)*d)
      transform.rotation.set(0,angle,0)
      transform.scale.set(1,1,span/2)
      instance(paintKit,true,pads)
    }
  }
  const court = (cx: number, cz: number, width = 12, depth = 23, apron = 3, surface: ClubCourtSurface = 'grass') => {
    box(cx, .08, cz, width + apron * 2, .12, depth + apron * 2, '#2f6948', false)
    const floor = (x: number, z: number, w: number, d: number, mat: THREE.Material, y = .18) => {
      transform.position.set(x, y, z); transform.rotation.set(-Math.PI / 2, 0, 0); transform.scale.set(w, d, 1)
      instance(mat, false, unitPlane)
    }
    floor(cx, cz, width + apron * 2, depth + apron * 2, surfaces[surface])
    // A narrow maintenance path keeps grass runoffs intact; larger walkways
    // remain in their original mapped positions.
    for (const side of [-1, 1]) {
      floor(cx + side * (width / 2 + apron - .45), cz, .7, depth + apron * 2, surfaces.concrete, .185)
      floor(cx, cz + side * (depth / 2 + apron - .45), width + apron * 2, .7, surfaces.concrete, .185)
    }
    // Slightly exaggerated paint remains legible at miniature overview scale.
    const line = (x: number, z: number, w: number, d: number) => box(cx + x, .25, cz + z, w, .025, d, '#f5f2df', false)
    const doubles = width * .44, singles = doubles * .75, baseline = depth * .44, service = baseline * .54
    for (const side of [-1, 1]) {
      line(side * doubles, 0, .18, baseline * 2)
      line(side * singles, 0, .16, baseline * 2)
      line(0, side * baseline, doubles * 2, .2)
      line(0, side * service, singles * 2, .18)
      line(0, side * (baseline - .10), .15, .20)
    }
    line(0, 0, .16, service * 2)
    transform.position.set(cx,.61,cz);transform.rotation.set(0,0,0);transform.scale.set(doubles*2+.5,.65,.015)
    instance(finishes.net,false,courtNets.net)
    transform.position.set(cx,.96,cz);transform.scale.set(doubles*2+.5,.045,.07)
    instance(material('#fcf8e9'),false,courtNets.tape)
    const strapTop=.96-courtNets.sag
    box(cx,(.24+strapTop)/2,cz,.045,strapTop-.24,.065,'#f5f2df',false)
    for (const side of [-1, 1]) prop(post,cx + side * (doubles + .25),.18,cz,0,paintKit,.78)
    // Court-side furniture and fine perimeter fencing use the main map's miniature scale.
    const fenceX = width / 2 + apron - .2, fenceZ = depth / 2 + apron - .2
    // Leave an entrance on either side of the net on the five-metre show aprons.
    const featured=apron===5
    if (featured) {
      for (const side of [-1, 1]) {
        padRun(cx,cz+side*fenceZ,Math.PI/2,2*fenceX-.162)
        // A clock in each opposite corner sits on the end maintenance strip.
        // Reuse the facade dial, pitched to match the Blender cabinet.
        place(cx-side*(fenceX-2.35),cz+side*(fenceZ-.1),side>0?Math.PI:0,1,()=>{
          prop(clockCase,0,.185,0)
          transform.position.set(0,.185+.765,.405)
          transform.rotation.set(-Math.atan(.4),0,0)
          transform.scale.setScalar(.605)
          instance(paintKit,true,clockFace)
        })
        // A matching cabinet opposite each clock counts the illustrated rally.
        place(cx+side*(fenceX-2.35),cz+side*(fenceZ-.1),side>0?Math.PI:0,1,()=>{
          prop(clockCase,0,.185,0)
          boardFrames.push({placement:placement.clone(),centre:fenceX-2.35})
        })
        for(const half of [-1,1]){
          padRun(cx+side*fenceX,cz+half*(fenceZ+1.1)/2,0,fenceZ-1.1)
          // The plinth sits on the grass outside the boards, clear of both entrances.
          for(const d of [5.3,9.45])prop(planters,cx+side*(fenceX+1.24),.105+.43,cz+half*d,half*Math.PI/2)
        }
      }
    } else if (width < 15) {
      for (const side of [-1, 1]) {
        transform.position.set(cx + side * fenceX, 1.4, cz); transform.rotation.set(0, Math.PI / 2, 0); transform.scale.set(fenceZ * 2, 2.4, 1)
        instance(surfaces.fence, false, fencePlane)
        transform.position.set(cx, 1.4, cz + side * fenceZ); transform.rotation.set(0, 0, 0); transform.scale.set(fenceX * 2, 2.4, 1)
        instance(surfaces.fence, false, fencePlane)
        for (let i = 0; i <= 6; i++) box(cx + side * fenceX, 1.35, cz - fenceZ + i * fenceZ / 3, .07, 2.5, .07, '#3f5b49')
        for (let i = 0; i <= 4; i++) box(cx - fenceX + i * fenceX / 2, 1.35, cz + side * fenceZ, .07, 2.5, .07, '#3f5b49')
        for (const y of [.4, 1.4, 2.6]) {
          box(cx + side * fenceX, y, cz, .025, .025, fenceZ * 2, '#3f5b49')
          box(cx, y, cz + side * fenceZ, fenceX * 2, .025, .025, '#3f5b49')
        }
      }
    }
    const benchX=cx-fenceX+(featured?1.58:.92)
    for(const z of featured?[cz-3.45,cz+3.45]:[cz-3]){
      prop(bench.geometry,benchX,.19,z,Math.PI,bench.material)
      prop(kit,benchX,.19,z,Math.PI)
      if(featured)prop(shade,benchX,.19,z,Math.PI)
    }
    const chairX = cx+fenceX-1.14
    prop(chair,chairX,.18,cz)
    const courtside = featured ? {role:id, seat:new THREE.Matrix4().makeTranslation(chairX,.18,cz).premultiply(placement)} : undefined
    const crew = featured ? { club:id, frame:new THREE.Matrix4().makeTranslation(cx,.18,cz).premultiply(placement), doubles, fenceZ } : undefined
    const scale = new THREE.Vector3().setFromMatrixScale(placement).x
    const rotation = Math.atan2(placement.elements[8], placement.elements[10])
    matches.push({ center: new THREE.Vector3(cx, 0, cz).applyMatrix4(placement), rotation, scale: 1.25 * scale, halfLength: baseline / 1.25, singles: singles / 1.25, groundY: .23, courtside, crew })
  }
  const roofFabric = '#dce1d9'
  // Decorative pennants on the fixed roofs and rear gallery. Match mast
  // heights in world metres, keeping them clear of the retractable packs.
  const hoists: THREE.Vector3[] = []
  const mast = (x:number, y:number, z:number) => {
    const m = 1 / new THREE.Vector3().setFromMatrixScale(placement).x
    box(x,y+.14*m,z,.6*m,.28*m,.6*m,'#52665b')
    box(x,y+2.7*m,z,.14*m,5.4*m,.14*m,'#b8c5bd')
    box(x,y+5.4*m,z,.24*m,.2*m,.24*m,'#ded6c4',false)
    hoists.push(new THREE.Vector3(x,y+5.18*m,z).applyMatrix4(placement))
  }
  const roof=id==='wimbledon'?createWimbledonRoof():null
  const roofPack=(cx:number,cz:number,side:number,kind:keyof typeof parkedRoofs)=>{
    if(!roof)return
    const {halfSpan,opening,pitch,ribs}=parkedRoofs[kind]
    const scale=halfSpan/parkedRoofs.centre.halfSpan
    // The feet rest on the running rails. Only the fabric stretches to
    // bridge the wider spacing on No. 1 Court.
    transform.rotation.set(0,0,0)
    for(let i=0;i<ribs;i++){
      const at=opening+i*pitch
      transform.position.set(cx,14.32,cz+side*(at+pitch/2))
      transform.scale.set(scale,1,1)
      instance(paintKit,true,roof.truss)
      if(i===0)continue
      transform.position.z=cz+side*at
      transform.scale.z=pitch/parkedRoofs.centre.pitch
      instance(paintKit,true,roof.fold)
    }
  }
  const seat=createStandSeat(id), stairs=createStandAisle(id)
  const occupied=new Map<RallyCourt,THREE.Matrix4[]>()
  const rowAt=(cx:number,y:number,cz:number,run:number,rise:number,last:boolean)=>{
    // Each stand and its rally share the same mapped centre. Fill the lower
    // tiers only, leaving the high rows under the Wimbledon roofs empty.
    const centre=new THREE.Vector3(cx,0,cz).applyMatrix4(placement)
    const match=y<=5.5 && matches.find(m=>m.courtside && m.center.distanceTo(centre)<.01)
    const take=spectatorRow(Math.round(centre.x*7919+centre.z*1741+y*104729))
    return (x:number,z:number,angle:number,aisle:boolean)=>{
      const seated=take(aisle)
      // The final landing has no uphill neighbour.
      if(aisle&&last)return
      transform.position.set(cx+x,y,cz+z)
      transform.rotation.set(0,angle,0)
      if(aisle)transform.scale.set(1.14,rise,run)
      else transform.scale.set(1,1,1)
      const matrix=instance(paintKit,true,aisle?stairs:seat)
      if(match && seated){
        if(!occupied.has(match))occupied.set(match,[])
        occupied.get(match)!.push(matrix)
      }
    }
  }
  const ovalRows = (cx:number,cz:number,rows:number,kind:keyof typeof ovalStands) => {
    const {x,z,run,rise,first,sides}=ovalStands[kind]
    const colours=kind==='numberOne'?['#315b4c','#416e59']:['#385d4d','#52705a']
    // The planted apron meets the stands, including at the narrow ends of
    // the ellipse. Its top stays level with the bases of the flower boxes.
    const scale=new THREE.Vector3().setFromMatrixScale(placement).x
    ring(cx,0,cz,0,0,x+.1,z+.1,'#3b6e4b',sides,.105/scale)
    for (let row=0;row<rows;row++) {
      const innerX=x+row*run,innerZ=z+row*run,y=first+row*rise
      const depth=row===0?y+.25:rise+.02
      ring(cx,y-depth,cz,innerX,innerZ,innerX+run+.1,innerZ+run+.1,colours[row%2],sides,depth)
      curvedRow(innerX+run/2,innerZ+run/2,rowAt(cx,y,cz,run,rise,row===rows-1))
    }
  }
  const bowl = (cx: number, cz: number, tiers: number) => {
    ovalRows(cx,cz,tiers*3,'numberOne')
    const edgeX = 21 + tiers * 2.65, edgeZ = 27 + tiers * 2.8
    ring(cx, .55 + tiers * .62, cz, edgeX - .25, edgeZ - .25, edgeX + 1.65, edgeZ + 1.65, '#e4e5d4', 48)
    ring(cx, -.25, cz, edgeX + .3, edgeZ + .3, edgeX + 1.5, edgeZ + 1.5, '#aa7c60', 64, 10.85)
    // Recess the upper gallery behind the parapet and carry it to the roof.
    ring(cx,10.6,cz,edgeX+.3,edgeZ+.3,edgeX+1,edgeZ+1,'#344c44',64,2.4)
    ring(cx,10.48,cz,edgeX+1,edgeZ+1,edgeX+1.65,edgeZ+1.65,'#c4b9a1',64,.19)
    ring(cx, 13, cz, 23, 30, edgeX + 3, edgeZ + 3, roofFabric, 64, .6)
    ring(cx, 13.6, cz, 23, 30, 23.5, 30.5, '#52665b', 64, .22)
    for (const y of [2.8, 7.4]) ring(cx,y,cz,edgeX+.25,edgeZ+.25,edgeX+1.65,edgeZ+1.65,'#c4b9a1',64,.14)
    for (let bay=0;bay<48;bay++) {
      const angle=bay*Math.PI/24
      const normal=Math.atan2((edgeZ+1.5)*Math.sin(angle),(edgeX+1.5)*Math.cos(angle))
      place(cx+Math.sin(angle)*(edgeX+1.51),cz+Math.cos(angle)*(edgeZ+1.51),normal,1,()=>{
        sash(5,1.5,2.8)
        box(1.5,5.15,0,.22,10.7,.32,'#ba997c')
        box(1.5,11.8,-.43,.16,2.4,.28,'#52665b')
      })
    }
    // Open roof aperture: radial ribs and folded northern/southern roof packs.
    for (let s = 0; s < 32; s++) {
      const a = s * Math.PI / 16, sx = Math.sin(a), sz = Math.cos(a)
      if (s % 8 === 4) mast(cx + sx * edgeX, 13.6, cz + sz * edgeZ)
      beam(new THREE.Vector3(cx + sx * 23.5, 13.7, cz + sz * 30.5), new THREE.Vector3(cx + sx * (edgeX + 3), 13.7, cz + sz * (edgeZ + 3)), .22, '#faf9ef')
      if (s % 2 === 0) beam(new THREE.Vector3(cx + sx * edgeX, 4, cz + sz * edgeZ), new THREE.Vector3(cx + sx * edgeX, 13, cz + sz * edgeZ), .28, '#52665b')
    }
    const {halfSpan,opening,ribs,pitch}=parkedRoofs.numberOne
    for (const side of [-1, 1]) {
      for(const x of [-halfSpan,halfSpan]){
        const z=cz+side*(opening+ribs*pitch/2)
        box(cx+x,13.93,z,.55,.66,ribs*pitch,'#52665b')
        box(cx+x,14.29,z,.34,.06,ribs*pitch,'#b8c5bd')
      }
      roofPack(cx,cz,side,'numberOne')
    }
  }
  const centreStand = (cx: number, cz: number, tiers: number) => {
    // Continuous raked seating brings the spectators down to the playing apron.
    const rows = tiers * 4
    for (let row = 0; row < rows; row++) {
      const spread = row * 1.08, y = .65 + row * .52
      const rx = 12 + spread, rz = 20 + spread
      const shade = row % 2 ? '#426a55' : '#315b4b'
      const at=rowAt(cx,y+.275,cz,1.08,.52,row===rows-1)
      for (const side of [-1, 1]) {
        box(cx + side * rx, y, cz, 1.18, .55, rz * 2+1.18, shade)
        box(cx, y, cz + side * rz, rx * 2-1.18, .55, 1.18, shade)
        straightRow(rx,rz,side*Math.PI/2,10,at)
        straightRow(rz,rx,side>0?0:Math.PI,10,at)
      }
    }
    for (const side of [-1, 1]) {
      box(cx + side * 34.5, 5.375, cz, 1.4, 11.25, 85, '#aa7c60')
      box(cx, 5.375, cz + side * 42, 70, 11.25, 1.4, '#aa7c60')
      box(cx+side*34.3,11.94,cz,.46,1.9,83.5,'#344c44')
      box(cx,11.94,cz+side*41.6,68.2,1.9,.46,'#344c44')
      for (const y of [1,5.5,10.8]) {
        box(cx, y, cz+side*42.8,70,.22,.32,'#c4b9a1')
        box(cx+side*35.3,y,cz,.32,.22,85,'#c4b9a1')
      }
      for(let x=-32;x<=32;x+=4) {
        box(cx+x,5.3,cz+side*42.8,.28,10.5,.32,'#ba997c')
        box(cx+x,11.94,cz+side*41.86,.18,1.9,.18,'#52665b')
        // Centre Court's ivy-covered frontage, documented by Merton's archive.
        // Broken edges leave the glazing and stone bands readable in miniature.
        if(side===1&&ivy)for(let leaf=0;leaf<7+Math.round(Math.sin(x));leaf++) {
          const phase=x+leaf*2.1
          transform.position.set(cx+x+.10*Math.sin(phase),.08+leaf*1.29,cz+42.96)
          transform.rotation.set(0,0,.09*Math.cos(phase))
          transform.scale.set(1.07+.19*Math.sin(phase),.96+.08*Math.sin(x),1)
          instance(paintKit,false,ivy)
          // Turn occasional shoots along the string course, clear of the glass.
          if(leaf===4&&Math.abs(x)<32){
            transform.rotation.z=Math.sin(x)>0?1.44:-1.49
            transform.scale.set(.68,1+.32*Math.cos(x),1)
            instance(paintKit,false,ivy)
          }
        }
        place(cx+x+1.8,cz+side*42.73,side>0?0:Math.PI,1,()=>{
          sash(3.3,1.76,2.28)
          if(x===0&&side===-1)dial(8,1.32)
          else sash(8,1.76,2.28,true)
        })
      }
      box(cx + side * 29.5, 13.2, cz, 15, .65, 86, roofFabric)
      for (const z of [-30,-10,10,30]) mast(cx + side * 34.5, 13.525, cz + z)
      box(cx, 13.2, cz + side * 35.5, 44, .65, 13, roofFabric)
      // Guide rails flank the opening and meet the folded roof at both ends.
      const track=cx+side*parkedRoofs.centre.halfSpan
      box(track, 13.85, cz, .62, .76, 85, '#52665b')
      box(track, 14.26, cz, .24, .12, 85, '#b8c5bd')
      for (let x = -20; x <= 20; x += 4) box(cx+x, 13.635, cz+side*38.4, .18, .22, 7.2, '#faf9ef')
      for (let z = -40; z <= 40; z += 4) {
        if(roof)prop(roof.rib,track+side*.31,13.525,cz+z,side>0?0:Math.PI)
        beam(new THREE.Vector3(cx + side * 22, 13.6, cz + z), new THREE.Vector3(cx + side * 34.5, 11, cz + z), .12, '#b8c5bd')
        box(cx + side * 34.5, 11.9, cz + z, .22, 2.7, .22, '#52665b')
        place(cx+side*35.22,cz+z,side*Math.PI/2,1,()=>sash(3.52,1.78,2.28))
      }
      roofPack(cx,cz,side,'centre')
      // Dark scoreboards and the court-level perimeter screen define the playing enclosure.
      box(cx + side * 11.4, .76, cz, .3, 1.36, 39, '#244b3d')
      box(cx, .76, cz + side * 19.4, 22.8, 1.36, .3, '#244b3d')
      // Hang the boards from the roof edge, clear of all rows.
      box(cx + side * 16, 11.68, cz + side * 29, 5, 2.5, .3, '#273e34')
    }
  }
  const smallerStand = (cx: number, cz: number, tiers: number) => {
    ovalRows(cx,cz,tiers,'smaller')
    const {x,z,run,rise,first,sides}=ovalStands.smaller
    const rim=tiers*run,top=first+(tiers-1)*rise
    ring(cx,-.25,cz,x+rim,z+rim,x+rim+.32,z+rim+.32,'#244b3d',sides,top+.98)
    ring(cx,top+.73,cz,x+rim-.04,z+rim-.04,x+rim+.36,z+rim+.36,'#52665b',sides,.09)
  }
  const queensStand = () => {
    for (let row = 0; row < 7; row++) {
      const spread = row * 1.7, y = .65 + row * .65
      const top=y+.3,depth=row===0?top+.32:.67
      const at=rowAt(0,top,0,1.7,.65,row===6)
      const {left,right}=queensEnd(row)
      for (const side of [-1, 1]) {
        box((left+right)/2,top-depth/2,side*(25+spread),right-left,depth,1.9,'#975952')
        straightRow(25+spread,19+spread,side>0?0:Math.PI,9,(x,z,a,aisle)=>{
          if(x>=left+.4)at(x,z,a,aisle)
        })
      }
      box(19+spread,top-depth/2,0,1.9,depth,51.9+spread*2,'#975952')
      straightRow(19+spread,25+spread,Math.PI/2,9,at)
    }
    // Land both decks on the last riser, behind the seat backs.
    for(const z of [-37,37])box(2.825,5.025,z,54.65,.35,2.4,'#e5dcc7')
    for(const z of [-37.48,37.48])for(const x of [-15,2.8,20.6])mast(x,5.2,z)
    const {frame,guard}=createQueensGallery()
    queensGalleryBays((x,z,angle,width,deck,under)=>{
      transform.rotation.set(0,angle,0)
      transform.position.set(x,deck,z)
      transform.scale.set(width/4,1,1)
      instance(paintKit,true,guard)
      if(!under)return
      transform.position.y=0
      transform.scale.y=under/4.18
      instance(paintKit,true,frame)
    })
  }
  const mapped = createMappedVenue(id, { scene, finishes, box, pathJoin, place, tree, parkedCar, parkBenchPair, windowBox, extractor, rooflight, dormer, border, terraceTable, sash, doorway, balcony, clock:dial, court, bowl, centreStand, smallerStand, queensStand })
  const pennants = createClubPennants(id, hoists)
  scene.add(pennants.mesh)
  const boards = createClubRallyBoards(id, boardFrames)
  if (boards) {
    scene.add(boards.mesh)
    let court = 0
    for (const {crew} of matches) if (crew) crew.showRally = boards.counters[court++]
  }
  const spectatorKit=createSpectatorKit()
  const stands=Array.from(occupied,([match,seats])=>{
    const crowd=createStandSpectators(seats,spectatorKit,paintKit)
    match.spectators=crowd
    return crowd
  })
  const lamps = createClubStreetlights(mapped.lampSites)
  scene.add(lamps.posts, lamps.bulbs, lamps.pools)

  for (const { material: mat, geometry, castShadow, matrices } of batches.values()) {
    const mesh = new THREE.InstancedMesh(geometry, mat, matrices.length)
    if (geometry.name) mesh.name = geometry.name
    if (geometry === carShell) mesh.name = 'Parked car shells'
    if (geometry === carCabin) mesh.name = 'Parked car glazing'
    if (geometry === carWheel) mesh.name = 'Parked car wheels'
    if (geometry === pathJoinGeometry) mesh.name = 'Club path joins'
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix))
    mesh.castShadow = castShadow; mesh.receiveShadow = true; mesh.computeBoundingSphere(); scene.add(mesh)
  }
  if (crowns.length) {
    const mesh = new THREE.InstancedMesh(canopy, cloneArchitecturalFinish(finishes.foliage, '#ffffff'), crowns.length)
    mesh.name = 'Layered club tree crowns'
    crowns.forEach((matrix, i) => {mesh.setMatrixAt(i, matrix);mesh.setColorAt(i,tints[i])})
    mesh.castShadow = false; mesh.receiveShadow = true; mesh.computeBoundingSphere(); scene.add(mesh)
    // Keep every visible leaf, but use the town's low-poly crowns for shadows.
    const proxy = new THREE.InstancedMesh(finishes.foliageShadowGeometry, finishes.foliageShadowProxy, crowns.length)
    proxy.name = 'Club tree shadow proxies'
    proxy.instanceMatrix = mesh.instanceMatrix
    proxy.castShadow = true
    proxy.customDepthMaterial = finishes.foliageShadowDepth
    proxy.layers.set(SHADOW_PROXY_LAYER)
    proxy.computeBoundingSphere(); scene.add(proxy)
  }
  const courtLighting = createVenueLighting()
  const litCourts = id === 'wimbledon' ? ['centre', 'number-one'].map(stop => {
    const p = mappedCourtPosition(id, stop)
    if ('angle' in p) courtLighting.add(id, stop, p.x, p.z, p.angle)
    return p
  }) : []
  scene.add(courtLighting.root)
  const life = createTownLife(matches.map(match => ({ ...match, nightPlayable: litCourts.some(p => Math.hypot(p.x-match.center.x,p.z-match.center.z)<1) })), mapped.paths, () => new THREE.Vector3(), [], false)
  life.root.name = 'Court players and visitors'
  scene.add(life.root)
  const ambient = new THREE.HemisphereLight('#f7f2e9', '#59634f', .88)
  const sun = new THREE.DirectionalLight('#fff0dc', 2.8)
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  sun.shadow.camera.left = -430; sun.shadow.camera.right = 430
  sun.shadow.camera.top = 480; sun.shadow.camera.bottom = -480
  sun.shadow.camera.far = 1600
  sun.shadow.normalBias = .08
  sun.shadow.bias = -.00006
  scene.add(sun, sun.target, ambient)
  let windTime = 0, clock = new Date(), lastNight: boolean | undefined
  const lightTarget = new THREE.Vector3(0, 0, id === 'wimbledon' ? 15 : 0)
  const fitShadows = createViewShadowFitter()
  return { scene, haze, occlusionExclusions: collectOcclusionExclusions(scene), weatherClearance: matches.map(match => match.center),
    showCourts: matches.filter(match => match.crew).map(match => match.center),
    setStandDetail(pixelsPerMetre:number) { for(const stand of stands)stand.setDetail(pixelsPerMetre) },
    fitShadows(camera: THREE.OrthographicCamera) { fitShadows(sun, camera) },
    animate(delta: number, running: boolean, night: boolean, weather: WeatherSceneKind, lightingTime: number | null, windMph?:number, naturalTime=false) {
      life.setNight(night)
      life.animate(delta, running, false)
      if (running) { windTime += delta; clock = new Date() }
      const wind = weatherWind(weather,windMph)
      finishes.setWind(windTime, wind)
      pennants.animate(windTime, wind)
      mapped.animateWater?.(windTime, wind)
      finishes.setRain(weather==='rain')
      updateSceneLight(sun, ambient, lightTarget, 850, lightingTime === null ? clock : new Date(lightingTime), night, weather, naturalTime || lightingTime !== null)
      sun.shadow.radius = Math.min(2.25, sun.shadow.radius)
      if (night !== lastNight) {
        lamps.bulbs.visible = lamps.pools.visible = night
        haze.color.set(night ? '#324e60' : '#bacdd2')
        courtLighting.setNight(night)
        scene.background = new THREE.Color(night ? '#253940' : id === 'wimbledon' ? '#dce7d5' : '#e4e8d7')
        const glass = materials.get('#456b63')
        if (glass) { glass.emissive.set('#e0bd7d'); glass.emissiveIntensity = night ? .65 : 0 }
        entrance.material.emissiveIntensity = night ? .95 : 0
        const paint = materials.get('#f5f2df')
        if (paint) paint.emissiveIntensity = night ? .17 : .12
        lastNight = night
      }
    },
    dispose() {
      const geometries = new Set<THREE.BufferGeometry>([courtNets.net,courtNets.tape,pads,planters,flowers,gable,distantGable]), usedMaterials = new Set<THREE.Material>()
      scene.traverse(object => {
        if (object instanceof THREE.Mesh) {
          if (object instanceof THREE.InstancedMesh) object.dispose()
          geometries.add(object.geometry)
          const mats = Array.isArray(object.material) ? object.material : [object.material]
          mats.forEach(mat => usedMaterials.add(mat))
        }
      })
      geometries.forEach(geometry => geometry.dispose())
      usedMaterials.forEach(mat => mat.dispose())
      boards?.dispose(); courtLighting.dispose(); surfaces.dispose(); finishes.dispose(); sun.shadow.map?.dispose()
    },
  }
}

export function IconicCourtView({ viewSettings, onViewSettings, active = true, clubId, event, diaryAction, onEvent, onIndoor, onSwitch, night, motionRunning, weather, windMph, naturalTime = false, onNight, onMotion, lightingTime, onLightingTime }: { viewSettings: ViewSettings; onViewSettings: (settings: ViewSettings) => void; active?: boolean; naturalTime?:boolean; clubId: IconicClubId; event?: Tournament; diaryAction?: ReactNode; onIndoor: () => void; onEvent: (id:string) => void; onSwitch: (id: IconicClubId) => void; night: boolean; lightingTime: number | null; onLightingTime: (time: number | null) => void; motionRunning: boolean; weather: WeatherSceneKind; windMph?: number; onNight: () => void; onMotion: () => void }) {
  const [preview,setPreview]=useState<WeatherSceneKind|''>('')
  const [matchCourt,setMatchCourt]=useState<string>()
  const runtime = useRef({ viewSettings, active, night, motionRunning, weather, windMph, naturalTime, lightingTime })
  // Dev builds only: window.__townOverride pins weather/time for render comparisons.
  runtime.current = { viewSettings, active:active && !matchCourt, night, motionRunning, weather, windMph, naturalTime, lightingTime,
    ...(import.meta.env.DEV ? (window as { __townOverride?: object }).__townOverride : undefined),
    ...(preview ? {weather:preview,windMph:undefined} : {}) }
  // Keep one stop per club for this Atlas visit. An unset stop is the grounds overview.
  const [clubStops, setClubStops] = useState<Partial<Record<IconicClubId, string>>>({})
  const courtLabel=useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const engine = useRef<SceneHandle | null>(null)
  const [failed, setFailed] = useState(false)
  const [panelOpen, setPanelOpen] = useState(startWithMapDetails)
  const panel = useRef<HTMLDivElement>(null)
  const detailsButton = useRef<HTMLButtonElement>(null)
  const [card, setCard] = useState<'time' | 'quality' | 'angle' | null>(null)
  const [preparing, setPreparing] = useState(true)
  const selectedId = clubStops[clubId]
  const selectedCourt=useRef(selectedId);selectedCourt.current=selectedId
  const club = iconicClubs.find(item => item.id === clubId) ?? iconicClubs[0]
  const courts = COURTS[clubId]
  const selected = courts.find(item => item.id === selectedId) ?? courts[0]
  const playable = (clubId==='wimbledon' ? selected.id!=='outer' : selected.id==='arena') ? selected : courts[0]
  const playButton = <button className="atlas-match" aria-haspopup="dialog" disabled={preparing || failed}
    onClick={event=>{event.currentTarget.focus({preventScroll:true});setCard(null);setMatchCourt(playable.id)}}>
    <Icon name="ball" size={21}/><strong>Play Mini tennis<span>{playable.name}</span></strong><Icon name="play" size={17}/>
  </button>

  useEffect(() => {
    const element = host.current
    if (!element) return
    const initialize = () => {
    let renderer: THREE.WebGLRenderer
    try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }) }
    catch { setFailed(true); setPanelOpen(true); return }
    let textureDirty = false
    let activeId = clubId
    let world = buildScene(activeId, () => { textureDirty = true })
    // One weather system follows the shared renderer between cached club worlds.
    const weatherWorld = createWeather(CLUB_UNITS_PER_MAP_UNIT)
    world.scene.add(weatherWorld.root)
    const worlds = new Map<IconicClubId, ReturnType<typeof buildScene>>([[activeId, world]])
    const disposeEnvironment = addSkyEnvironment(renderer, world.scene)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = SCENE_TONE_MAPPING
    renderer.shadowMap.enabled = true
    // The beauty and AO passes share one shadow map per frame.
    renderer.shadowMap.autoUpdate = false
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    const renderShadows = renderer.shadowMap.render.bind(renderer.shadowMap)
    renderer.shadowMap.render = (lights, scene, camera) => {
      const mask = camera.layers.mask
      camera.layers.enable(SHADOW_PROXY_LAYER)
      try { renderShadows(lights, scene, camera) } finally { camera.layers.mask = mask }
    }
    renderer.domElement.className = 'atlas-court-canvas'
    renderer.domElement.setAttribute('role', 'img')
    renderer.domElement.setAttribute('aria-label', `Illustrated interactive courts at ${club.name}. Drag to pan, scroll to zoom, right-drag to rotate.`)
    element.appendChild(renderer.domElement)
    const camera = new THREE.OrthographicCamera(-140, 140, 135, -135, .5, 2400)
    // Match the main map's contact shading, with a capped AO buffer so the
    // animated scene remains practical on smaller displays.
    const composer = new EffectComposer(renderer)
    const beauty = createAntialiasedBeauty(renderer, world.scene, camera)
    const occlusion = new GTAOPass(world.scene, camera, 1, 1)
    const drawOcclusion = occlusion.render.bind(occlusion)
    occlusion.render = (renderer, writeBuffer, readBuffer) => {
      const visible = weatherWorld.root.visible
      const surfaces = world.occlusionExclusions.filter(object => object.visible)
      weatherWorld.root.visible = false
      surfaces.forEach(object => { object.visible = false })
      try { drawOcclusion(renderer, writeBuffer, readBuffer, 0, false) }
      finally { weatherWorld.root.visible = visible; surfaces.forEach(object => { object.visible = true }) }
    }
    occlusion.updateGtaoMaterial({ radius: 1.6 * CLUB_UNITS_PER_MAP_UNIT, distanceExponent: 1.5, thickness: 1.2 * CLUB_UNITS_PER_MAP_UNIT, distanceFallOff: 1, scale: 1, samples: element.clientWidth > 760 ? 16 : 8, screenSpaceRadius: false })
    occlusion.updatePdMaterial({ lumaPhi: 5, depthPhi: 1, normalPhi: 3, radius: 4, samples: 8 })
    const sizeOcclusion = occlusion.setSize.bind(occlusion)
    occlusion.setSize = (w: number, h: number) => {
      // Cached club worlds retain this pass across viewport and orientation changes.
      occlusion.updateGtaoMaterial({ samples: element.clientWidth > 760 ? 16 : 8 })
      const ratio = Math.min(element.clientWidth > 760 ? .75 : .5, Math.sqrt(1600000 / (w * h)))
      sizeOcclusion(Math.max(1, Math.ceil(w * ratio)), Math.max(1, Math.ceil(h * ratio)))
    }
    const output = new OutputPass(), antialias = new ShaderPass(FXAAShader)
    const lens = new ShaderPass(createLensFinish())
    composer.addPass(beauty); composer.addPass(occlusion); composer.addPass(output); composer.addPass(antialias); composer.addPass(lens)
    let viewSpan = 270
    let mainCourt = mappedCourtPosition(activeId, COURTS[activeId][0].id)
    // Shift the projection, never the orbit pivot. The selected court stays
    // in the clear space when the sheet closes or the camera turns north.
    let sideInset = 0, bottomInset = 0, projectedZoom = 0
    let lastInert: boolean | undefined
    const measurePanel = () => {
      lastInert = panel.current?.inert
      const details = panel.current
      const visible = details && !details.inert
      const bottom = visible && window.matchMedia('(max-width:760px)').matches
      sideInset = visible && !bottom ? details.offsetWidth + details.offsetLeft : 0
      // Allow room above the sheet for the venue and time controls.
      bottomInset = bottom ? Math.max(0, element.clientHeight - details.offsetTop - 48) : 0
    }
    const updateProjection = () => {
      if (projectedZoom && projectedZoom !== camera.zoom && !journey && !courtLabel.current) {
        zoomClubOverview(camera, controls.target, projectedZoom, mainCourt)
      }
      projectedZoom = camera.zoom
      const units = viewSpan / Math.max(1,element.clientHeight)
      world.setStandDetail(camera.zoom/units)
      const shift = sideInset * units / (2 * camera.zoom)
      const lift = bottomInset * units / (2 * camera.zoom)
      camera.left = -units * element.clientWidth / 2 - shift
      camera.right = units * element.clientWidth / 2 - shift
      camera.top = viewSpan / 2 - lift
      camera.bottom = -viewSpan / 2 - lift
      camera.updateProjectionMatrix()
    }
    const overview = new THREE.Vector3(0,0,0)
    const offset = clubOverviewEye
    camera.position.copy(offset).add(overview)
    camera.lookAt(overview)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.target.copy(overview)
    controls.update()
    controls.enableDamping = false
    controls.minZoom = .7
    controls.maxZoom = 18
    controls.maxPolarAngle = Math.PI * .44
    controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }
    controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }
    const quality = createAdaptiveResolution(1000 / 30, runtime.current.viewSettings.preset)
    let resolutionDirty = false
    let animation = 0, previous = 0, rendered = 0, onScreen = true, atmosphere = ''
    let journey: { start: number; position: THREE.Vector3; target: THREE.Vector3; zoom: number; destination: THREE.Vector3; eye: THREE.Vector3; destinationZoom: number } | null = null
    const cancelJourney = () => { journey = null }
    const frame = () => {
      const state = runtime.current
      if (!state.active || !element.clientHeight) return
      if (lastInert !== panel.current?.inert) {
        measurePanel()
        updateProjection()
      } else if (projectedZoom !== camera.zoom) updateProjection()
      if (quality.setPreset(state.viewSettings.preset)) applyResolution()
      applyViewFocus(lens.uniforms, state.viewSettings.sharp)
      world.animate(0, false, state.night, state.weather, state.lightingTime, state.windMph, state.naturalTime)
      world.fitShadows(camera)
      weatherWorld.setKind(state.weather)
      weatherWorld.setView(camera, weatherZoom(camera, element.clientWidth, CLUB_UNITS_PER_MAP_UNIT), world.weatherClearance,controls.target)
      fitBoroughHaze(world.haze, camera, controls.target, CLUB_UNITS_PER_MAP_UNIT)
      applySceneGrade(renderer, lens.uniforms, state.night)
      occlusion.blendIntensity = state.night ? .16 : .44
      renderer.shadowMap.needsUpdate = true
      composer.render(); textureDirty = false
      const label = courtLabel.current
      if (label && selectedCourt.current) {
        const point = mappedCourtPosition(activeId,selectedCourt.current)
        const projected = new THREE.Vector3(point.x,0,point.z).project(camera)
        const x = (projected.x + 1) * element.clientWidth / 2
        // The fixed-size pin needs more clearance over the end panels at phone scale.
        const narrow = element.clientWidth <= 520
        const clearance = world.showCourts.some(p => Math.hypot(p.x-point.x,p.z-point.z) < 1) ? (narrow ? 19 : 17.5) : 14
        const y = (1 - projected.y) * element.clientHeight / 2 - clearance * camera.zoom * element.clientHeight / viewSpan - 10
        // On phones the two control groups share the top row. Let the
        // label disappear before the text slides underneath them at zoom.
        const minLabelY = narrow ? 92 : 38
        label.style.display = Math.abs(projected.z)<1 && x>35 && x<element.clientWidth-35 && y>minLabelY && y<element.clientHeight-45 ? '' : 'none'
        label.style.transform = `translate3d(${x}px,${y}px,0)`
        label.style.setProperty('--label-x',`${x}px`)
        label.style.setProperty('--label-width',`${element.clientWidth}px`)
      }
    }
    if (import.meta.env.DEV) Object.assign(window, { __club: { camera, controls, frame, renderer, runtime, composer, quality } })
    const applyResolution = () => {
      const width = Math.max(1, element.clientWidth), height = Math.max(1, element.clientHeight)
      const ratio = scenePixelRatio(width, height, window.devicePixelRatio || 1, quality.scale)
      renderer.setPixelRatio(ratio)
      renderer.setSize(width, height)
      composer.setPixelRatio(ratio); composer.setSize(width, height)
      const multisampled = beauty.resize(width * ratio, height * ratio, quality.stats.preset !== 'battery')
      antialias.enabled = !multisampled && ratio < 1.75
      antialias.uniforms.resolution.value.set(1 / (width * ratio), 1 / (height * ratio))
      resizeLensFinish(lens.uniforms, width, height, ratio)
      resolutionDirty = false
      quality.pause()
    }
    const resize = (restoreCourt?: string) => {
      const width = Math.max(1, element.clientWidth), height = Math.max(1, element.clientHeight)
      if (!element.clientWidth || !element.clientHeight) return
      const compact = window.matchMedia('(max-width:760px)').matches
      measurePanel()
      const full = activeId === 'wimbledon'
      viewSpan = Math.max(full ? 342 : 215, (compact ? (full ? 390 : 290) : full ? 550 : 380) * height / width)
      updateProjection()
      applyResolution()
      // Reframe for the current viewport after a switch, including rotations
      // at the other club. Skip the intermediate overview frame.
      if (restoreCourt) focus(restoreCourt, true)
      else frame()
    }
    const reset = () => {
      const id = activeId
      setClubStops(stops => ({ ...stops, [id]: undefined }))
      cancelJourney()
      camera.position.copy(offset).add(overview); controls.target.copy(overview); camera.zoom = 1
      updateProjection(); controls.update(); frame()
    }
    const focus = (courtId: string, immediate = false) => {
      const stop = COURTS[activeId].find(item => item.id === courtId)
      if (!stop) return
      const position = mappedCourtPosition(activeId, courtId)
      const target = new THREE.Vector3(position.x, 0, position.z)
      const width = Math.max(1,element.clientWidth - sideInset)
      const group = stop.id === 'outer' || stop.id === 'practice'
      // For a single pitch look over the roof edge, keeping the full baseline in view.
      const eye = (group ? offset : clubCourtEye).clone().add(target)
      const span = group ? 158 : 48
      const destinationZoom = THREE.MathUtils.clamp(viewSpan / span * Math.min(1,width/element.clientHeight), 1.35, controls.maxZoom)
      if (immediate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        cancelJourney(); camera.position.copy(eye); controls.target.copy(target); camera.zoom = destinationZoom
        updateProjection(); controls.update(); frame()
      } else journey = { start: performance.now(), position: camera.position.clone(), target: controls.target.clone(), zoom: camera.zoom, destination: target, eye, destinationZoom }
    }
    const zoom = (factor: number) => { cancelJourney(); camera.zoom = THREE.MathUtils.clamp(camera.zoom * factor, controls.minZoom, controls.maxZoom); updateProjection(); frame() }
    const activate = (id: IconicClubId) => {
      if (id !== activeId) {
        cancelJourney()
        let next = worlds.get(id)
        if (!next) {
          next = buildScene(id, () => { textureDirty = true })
          next.scene.environment = world.scene.environment
          next.scene.environmentIntensity = world.scene.environmentIntensity
          worlds.set(id, next)
        }
        quality.pause()
        activeId = id; world = next
        mainCourt = mappedCourtPosition(activeId, COURTS[activeId][0].id)
        world.scene.add(weatherWorld.root)
        beauty.scene = world.scene; occlusion.scene = world.scene
        renderer.domElement.setAttribute('aria-label', `Illustrated interactive courts at ${iconicClubs.find(item => item.id === id)?.name}.`)
        camera.position.copy(offset).add(overview); controls.target.copy(overview); camera.zoom = 1
        controls.update()
        resize(selectedCourt.current)
      }
      textureDirty = true
      setPreparing(false)
    }
    const orbit = (yaw:number|'north',pitch:number) => {
      cancelJourney()
      orbitMapCamera(camera,controls.target,controls.minPolarAngle,controls.maxPolarAngle,yaw,pitch)
      controls.update()
      frame()
    }
    engine.current = { focus, zoom, reset, activate, frame, orbit }
    // Camera updates request one frame instead of rendering twice per journey step.
    const controlChange = () => { textureDirty = true }
    controls.addEventListener('change', controlChange)
    controls.addEventListener('start', cancelJourney)
    const detachOrbitGesture=attachMapOrbitGesture(renderer.domElement, orbit)
    renderer.domElement.addEventListener('dblclick', reset)
    const observer = new ResizeObserver(() => resize())
    observer.observe(element)
    const visibility = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting })
    visibility.observe(element)
    const tick = (time: number) => {
      animation = requestAnimationFrame(tick)
      if (document.hidden || !onScreen || !runtime.current.active) { previous = time; quality.pause(); return }
      const state = runtime.current
      // Update activity only when drawing it; camera gestures remain immediate.
      const stateKey = `${state.night}-${state.weather}-${state.windMph}-${state.motionRunning}-${state.lightingTime}-${state.naturalTime}`
      // RAF timestamps may round two 60 Hz refreshes to 33.3 ms. Accept that
      // boundary instead of waiting a third refresh and falsely detecting load.
      if ((textureDirty || journey || state.motionRunning || stateKey !== atmosphere) && time - rendered >= 1000 / 30 - .5) {
        if (journey) {
          const progress = Math.min(1, (time - journey.start) / 850), ease = progress * progress * (3 - 2 * progress)
          controls.target.lerpVectors(journey.target, journey.destination, ease)
          camera.position.lerpVectors(journey.position, journey.eye, ease)
          camera.zoom = THREE.MathUtils.lerp(journey.zoom, journey.destinationZoom, ease)
          updateProjection(); controls.update()
          if (progress === 1) cancelJourney()
        }
        const delta = previous ? Math.min(.08, (time - previous) / 1000) : 0
        previous = time
        world.animate(delta, state.motionRunning, state.night, state.weather, state.lightingTime, state.windMph, state.naturalTime)
        weatherWorld.setKind(state.weather)
        weatherWorld.animate(time / 1000, state.motionRunning, weatherWind(state.weather, state.windMph))
        // Keep the previous image until the new buffers can be drawn immediately.
        if (resolutionDirty) applyResolution()
        const started = performance.now()
        frame(); rendered = time; atmosphere = stateKey
        if (quality.sample(time, performance.now() - started)) { resolutionDirty = true; textureDirty = true }
      } else if (!textureDirty && !journey && !state.motionRunning) { previous = time; quality.pause() }
    }
    animation = requestAnimationFrame(tick)
    resize()
    setPreparing(false)
    return () => {
      engine.current = null
      observer.disconnect()
      visibility.disconnect()
      cancelAnimationFrame(animation)
      renderer.domElement.removeEventListener('dblclick', reset)
      controls.removeEventListener('change', controlChange)
      controls.removeEventListener('start', cancelJourney)
      detachOrbitGesture()
      controls.dispose()
      beauty.dispose(); occlusion.dispose(); output.dispose(); antialias.dispose(); lens.dispose(); composer.dispose(); disposeEnvironment()
      occlusion.gtaoMaterial.dispose(); occlusion.blendMaterial.dispose()
      weatherWorld.root.removeFromParent()
      weatherWorld.dispose()
      worlds.forEach(cached => cached.dispose())
      renderer.dispose()
      renderer.domElement.remove()
    }
    }
    let dispose: (() => void) | undefined
    // Paint the sheet and tabs before the first synchronous geometry build.
    const timer = window.setTimeout(() => { dispose = initialize() }, 60)
    return () => { window.clearTimeout(timer); dispose?.() }
  }, [])

  // WebKit can leave focus outside a clicked tool. Dismiss only the open
  // tool before Escape reaches the native dialog, even after a pointer edit.
  useEffect(() => {
    if (!active || !card) return
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      event.stopPropagation()
      const trigger = host.current?.parentElement?.querySelector<HTMLButtonElement>(
        ':is(.atlas-court-tools,.atlas-court-world) button[aria-expanded=true]'
      )
      setCard(null)
      trigger?.focus({preventScroll:true})
    }
    document.addEventListener('keydown', dismiss, true)
    return () => document.removeEventListener('keydown', dismiss, true)
  }, [active, card])

  useEffect(() => {
    setCard(null)
    if (!active) return
    panel.current?.scrollTo({top:0})
    setPreparing(true)
    const timer = window.setTimeout(() => engine.current?.activate(clubId), 80)
    return () => window.clearTimeout(timer)
  }, [clubId, active])

  useEffect(() => { if (!preparing) engine.current?.frame() }, [viewSettings, active, selectedId, panelOpen, preparing])

  function chooseCourt(id: string) {
    setClubStops(stops => ({ ...stops, [clubId]: id }))
    engine.current?.focus(id)
    if (!panelOpen) {
      // Keep keyboard focus on the arrow for repeated steps. The next
      // opening should show the new court, even after reading the links.
      panel.current?.scrollTo({top:0})
    } else if(window.matchMedia('(max-width:760px), (max-height:560px)').matches){
      setPanelOpen(false)
      detailsButton.current?.focus({preventScroll:true})
    }
  }

  function stepButton(direction:-1|1) {
    if(panelOpen || failed)return null
    const stop=adjacentCourtStop(courts,selectedId,direction)
    const label=`${direction===1?'Next':'Previous'} court, ${stop.name}`
    return <button className="atlas-court-step" aria-label={label} title={label} disabled={preparing} onClick={()=>{setCard(null);chooseCourt(stop.id)}}>
      <Icon name={direction===1?'arrow':'back'} size={18}/>
    </button>
  }

  return <section className={`atlas-court-view${night ? ' atlas-court-view--night' : ''}${panelOpen ? '' : ' atlas-court-view--panel-closed'}`} aria-label={`${club.name} illustrated court view`}>
    <div ref={host} className="atlas-court-stage">
      {failed && <div className="atlas-court-fallback"><AtlasMiniature place={clubId}/><p>The court miniature is unavailable on this device. The venue details are still here.</p></div>}
    </div>
    {preparing && !failed && <p className="atlas-court-preparing" role="status">Opening {club.name}…</p>}
    <div ref={panel} id="atlas-club-details" className="atlas-court-panel" inert={!panelOpen} aria-hidden={!panelOpen}>
      <span className="atlas-eyebrow">{club.area.toUpperCase()}</span>
      <h3>{club.name}</h3>
      <div className="atlas-court-choices" role="group" aria-label="Explore courts">{courts.map(court => <button key={court.id} disabled={preparing || failed} aria-pressed={selectedId===court.id} onClick={() => chooseCourt(court.id)}>{court.name}</button>)}</div>
      {panelOpen&&playButton}
      <article className="atlas-court-selected" aria-live="polite">
        {selectedId ? <><h4>{selected.name}</h4><p>{selected.note}</p></> : <p>{club.description}</p>}
      </article>
      {!failed&&<label className="club-weather">
        <span><Icon name="cloud" size={16}/> Weather preview</span>
        <select className="tennis-choice" value={preview} onChange={e=>setPreview(e.target.value as WeatherSceneKind|'')}>
          <option value="">Same as map</option>
          <option value="clear">Clear</option>
          <option value="cloud">Cloudy</option>
          <option value="rain">Rain</option>
          <option value="snow">Snow</option>
        </select>
      </label>}
      {!failed&&(preview==='rain'||preview==='snow')&&<div className="club-weather-actions">
        {!motionRunning&&<button className="text-button" onClick={onMotion}><Icon name="play" size={14}/> Run world</button>}
        <button className="text-button" onClick={onIndoor}>Play indoors in Islington <Icon name="arrow" size={15}/></button>
      </div>}
      {event && <button className="atlas-court-event" onClick={() => onEvent(event.id)}><span>ON TOUR</span><strong>{event.name}</strong><small>{tournamentDates(event)}{event.status === 'provisional' ? ' · provisional' : ''}</small><Icon name="arrow" size={17}/></button>}
      {diaryAction}
      <a className="atlas-court-station" href={club.station.source} target="_blank" rel="noreferrer"><Icon name="train" size={19}/><span><strong>{club.station.name}</strong><small>{club.station.lines} · {club.station.walk}</small><small>{club.station.note}</small></span><Icon name="external" size={13}/></a>
      <p className="atlas-court-access">{club.access}</p>
      <a className="atlas-court-visit" href={club.url} target="_blank" rel="noreferrer">{club.linkLabel}<Icon name="external" size={15}/></a>
      <a className="atlas-court-source" href={club.source} target="_blank" rel="noreferrer">Visitor & location information <Icon name="external" size={13}/></a>
      <a className="atlas-court-source" href={GROUNDS_MAPS[clubId]} target="_blank" rel="noreferrer">Official grounds map <Icon name="external" size={13}/></a>
      <p className="atlas-court-disclaimer">Heights, façades and planting are illustrated. Check access with the club.</p>
      {night && <p className="atlas-court-disclaimer">{clubId === 'wimbledon' ? 'Sports lighting is shown on Centre Court and No. 1 Court. Other courts rest after dark.' : 'The grass courts rest after dark; no tournament floodlighting is shown.'} An evening illustration, not live court use.</p>}
    </div>
    <div className="atlas-court-browse" role="group" aria-label="Browse courts">
      {stepButton(-1)}
      <button ref={detailsButton} className="pill atlas-court-panel-toggle" aria-controls="atlas-club-details" aria-expanded={panelOpen} onClick={() => setPanelOpen(open => !open)}>
        <Icon name={panelOpen ? 'layers' : 'court'} size={16}/>
        {!panelOpen && selectedId && <strong>{selected.name}</strong>}
        {panelOpen ? 'Explore map' : 'Club details'}
      </button>
      {stepButton(1)}
    </div>
    {!panelOpen&&playButton}
    {matchCourt&&createPortal(<MiniTennis clubCourt={matchCourt} weather={preview||weather} windMph={preview?undefined:windMph} onClose={()=>setMatchCourt(undefined)}/>,document.body)}
    <div className="atlas-court-switch" aria-label="Switch London venue"><button aria-pressed={clubId === 'wimbledon'} onClick={() => onSwitch('wimbledon')}>Wimbledon</button><button aria-pressed={clubId === 'queens'} onClick={() => onSwitch('queens')}>Queen’s</button></div>
    <div className="atlas-court-world" aria-label="Miniature atmosphere">
      <LightingControl night={night} time={lightingTime} onTime={onLightingTime} onNight={onNight} open={card === 'time'} onOpenChange={open => setCard(open ? 'time' : null)}/>
      <button onClick={onMotion} aria-label={motionRunning ? 'Pause world' : 'Run world'}><Icon name={motionRunning ? 'pause' : 'play'} size={14}/>{motionRunning ? 'Pause' : 'Run'}</button>
    </div>
    <div className="atlas-court-tools">
    <div className="atlas-quality-control"><QualityControl settings={viewSettings} onChange={onViewSettings} open={card === 'quality'} onOpenChange={open => setCard(open ? 'quality' : null)}/></div>
    <div className="atlas-court-controls" aria-label="Court view controls"><button onClick={() => engine.current?.zoom(1.25)} aria-label="Zoom in"><Icon name="plus" size={18}/></button><button onClick={() => engine.current?.zoom(.8)} aria-label="Zoom out"><Icon name="minus" size={18}/></button></div>
    <MapViewControl open={card==='angle'} onOpenChange={open=>setCard(open?'angle':null)} onOrbit={(yaw,pitch)=>engine.current?.orbit(yaw,pitch)} onReset={()=>engine.current?.reset()}/>
    <button className="icon-button" onClick={() => engine.current?.reset()} aria-label="Reset court view"><Icon name="reset" size={18}/></button></div>
    {!preparing && <MapCredit key={clubId} className="atlas-court-attribution"/>}
    {!preparing && selectedId &&
      <div ref={courtLabel} className="map-destination atlas-court-destination" style={{display:'none'}} role="status"><span><Icon name="court" size={13}/>{selected.name}</span></div>}
  </section>
}
