import * as THREE from 'three'
import {destinationGeometry,destinationOutline,raisedLandmarks} from './destinationHighlight.ts'
import { boroughBounds, boroughGeography, courtsNearVenue, detailCellLimit, detailCellsInView, overviewBounds, yorkBridgeEdge, type BoroughCell } from './boroughGeometry.ts'
import { createBoroughBoundary } from './createBoroughBoundary.ts'
import { BOROUGH_SILL_THICKNESS, buildBoroughTile, createBoroughMaterials, createBoroughTile } from './createBoroughTile.ts'
import { createBoroughCourts } from './createBoroughCourts.ts'
import { mapStations } from '../data/transit.ts'
import { createGear } from './createGear.ts'
import { createTownLife } from './createTownLife.ts'
import type { TownWorld, MapVenue } from './types.ts'
import { projectPoint } from './courtGeometry.ts'
import roadRoutes from '../data/borough-transport.json' with {type:'json'}
import type { LifeTarget, MovingLife } from './createBoroughLife.ts'
import { picnicSites } from './parkPicnics.ts'
import { createTrafficSpace } from './trafficSpace.ts'

const project=(lat:number,lng:number)=>{const [x,z]=projectPoint(lng,lat);return new THREE.Vector3(x,0,z)}
const sourceUrl=(path:string)=>`${import.meta.env?.BASE_URL??'/'}${path}`
type Tile=ReturnType<typeof createBoroughTile>
type Cell=typeof boroughGeography.cells[number]
const OVERVIEW_EDGE_FADE=16
/** Decoded, the full overview is about 90 MB of GPU memory: too much to spend on a phone. */
const overviewPath=typeof window!=='undefined'&&window.matchMedia?.('(max-width:760px)').matches?'map/islington-overview-phone.webp':'map/islington-overview.webp'
const buildingsRise=typeof window!=='undefined'&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
const RISE_SECONDS=.45,SINK_SECONDS=.3,RISE_FROM=.02,FLIGHT_CELLS=10
/** A flat map is cheap to draw, so more of the frame can go on building what comes next. */
const BUILD_MS_WITH_3D=6,BUILD_MS_FLAT=14,BUILD_MS_NO_FRAMES=60
/** Browsers build cells across frames; tests and tools have no frames to wait for. */
const buildInSlices=typeof window!=='undefined'
export type BusRideStatus={id:string;progress:number;destinationId:string;walkMetres:number}
export type StreetLife=MovingLife|'picnic'|'reader'
// At overview zoom no actors are drawn. Frame a checked starting point on
// an existing route, or use its current pose if the cell was retained.
export const streetLifeStarts:Record<MovingLife,{cell:string;x:number;z:number}>={
 dog:{cell:'-3_-4',x:-99.81912,z:-142.52393},
 jogger:{cell:'2_-1',x:93.01,z:-24.79},
 pram:{cell:'1_-3',x:58.401,z:-115.608},
 scooter:{cell:'1_0',x:44.002,z:10.460},
 cycle:{cell:'1_-1',x:43.23,z:-2.78},
 courier:{cell:'1_-1',x:70.577,z:-13.155},
 emergency:{cell:'4_4',x:161.81,z:164.73},
 fox:{cell:'-2_0',x:-58.31,z:23.08},
 boat:{cell:'3_4',x:116.25,z:183.96},
}
export type IslingtonWorld=TownWorld & { ready:Promise<void>; updateView:(camera:THREE.OrthographicCamera,zoom:number,target:THREE.Vector3,cssWidth?:number,playingId?:number)=>void; setTrains:(value:boolean)=>void; setDestination:(point:THREE.Vector3|null,park?:boolean)=>void; prepareFlight:(camera:THREE.OrthographicCamera,target:THREE.Vector3,cssWidth:number,hold:boolean)=>void; endFlight:()=>void; lifeLocation:(kind:StreetLife,near:THREE.Vector3)=>THREE.Vector3|null; lifeMarker:()=>THREE.Vector3|null; busPosition:(id:string,target:THREE.Vector3)=>boolean; startBusRide:(id:string)=>boolean; busRideStatus:()=>BusRideStatus|null; retry:()=>void; status:{loading:number;failed:number;loaded:number} }

/** One continuous source map. Stream/cull local detail in shared world coordinates;
 * the borough-wide overview remains present during loading and across cell seams. */
export function createIslington(venues:MapVenue[],invalidate:()=>void=()=>{}):IslingtonWorld {
 const root=new THREE.Group();root.name='Continuous Islington'
 const highlightMaterial=new THREE.MeshBasicMaterial({color:'#d8bf79',transparent:true,opacity:.10,depthWrite:false,depthTest:false,side:THREE.DoubleSide})
 const highlight=new THREE.Mesh(new THREE.BufferGeometry(),highlightMaterial);highlight.name='Selected source footprint';highlight.visible=false;highlight.renderOrder=5;root.add(highlight)
 const outlineMaterial=new THREE.LineBasicMaterial({color:'#ffe1a1',transparent:true,opacity:.94,depthWrite:false,depthTest:false}),outline=new THREE.LineSegments(new THREE.BufferGeometry(),outlineMaterial);outline.name='Selected footprint perimeter';outline.visible=false;outline.renderOrder=6;root.add(outline)
 let destination:THREE.Vector3|null=null,destinationPark=false,highlightId='',highlightTimer:ReturnType<typeof setTimeout>|undefined
 const refreshHighlight=()=>{
  if(!destination){highlight.visible=false;outline.visible=false;highlightId='';return}
  for(const item of loaded.values()){
   const feature=item.tile.destinationAt(destination.x,destination.z,destinationPark)
   if(!feature)continue
   const key=String(feature.id)
   if(key!==highlightId){
    const raised=!destinationPark&&raisedLandmarks.has(Number(feature.id))
    highlightMaterial.depthTest=raised
    outlineMaterial.depthTest=raised
    highlight.geometry.dispose();highlight.geometry=destinationGeometry(feature,destinationPark)
    outline.geometry.dispose();outline.geometry=destinationOutline(feature,destinationPark)
    highlightId=key
   }
   highlight.visible=true;outline.visible=true;return
  }
  highlight.visible=false;outline.visible=false
 }
 const materials=createBoroughMaterials(),anchors=new Map<string,THREE.Vector3>(),courtFocusAnchors=new Map<string,THREE.Vector3>()
 for(const venue of venues){const courts=courtsNearVenue(venue.lat,venue.lng),point=courts.length?new THREE.Vector3(courts.reduce((s,c)=>s+c.x,0)/courts.length,.15,courts.reduce((s,c)=>s+c.z,0)/courts.length):project(venue.lat,venue.lng);anchors.set(venue.id,point);courtFocusAnchors.set(venue.id,point.clone())}
 const bounds=overviewBounds,w=bounds.maxX-bounds.minX,h=bounds.maxZ-bounds.minZ
 let overviewFailed=false
 function showOverview(){
  if(disposed)return
  base.visible=true;overviewFailed=false;notify()
 }
 const texture=typeof document==='undefined'?null:new THREE.TextureLoader().load(sourceUrl(overviewPath),showOverview,undefined,()=>{if(!disposed){overviewFailed=true;notify()}})
 if(texture){texture.colorSpace=THREE.SRGBColorSpace;texture.anisotropy=8}
 const baseMaterial=new THREE.MeshStandardMaterial({color:texture?'#ffffff':'#a9b69b',map:texture,roughness:1})
 // Match westernLimit at York Bridge. The rest of the survey still fades
 // at the old edge, without a seam through the Regent's Park courts.
 const surroundColor=new THREE.Color('#a9b69b')
 baseMaterial.onBeforeCompile=shader=>{
  shader.uniforms.overviewSurround={value:surroundColor}
  shader.fragmentShader='uniform vec3 overviewSurround;\n'+shader.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   #ifdef USE_MAP
   vec2 span=vec2(${w.toFixed(4)},${h.toFixed(4)});
   vec2 local=vec2(vMapUv.x,1.0-vMapUv.y)*span;
   float reach=min(local.y-${(yorkBridgeEdge.top-bounds.minZ).toFixed(4)},${(yorkBridgeEdge.bottom-bounds.minZ).toFixed(4)}-local.y);
   float west=${(boroughBounds.minX-bounds.minX).toFixed(4)}*(1.0-smoothstep(0.0,${yorkBridgeEdge.taper.toFixed(1)},reach));
   vec2 overviewEdge=min(local-vec2(west,0.0),span-local);
   diffuseColor.rgb=mix(overviewSurround,diffuseColor.rgb,smoothstep(0.0,${OVERVIEW_EDGE_FADE.toFixed(1)},min(overviewEdge.x,overviewEdge.y)));
   #endif
  `)
 }
 baseMaterial.customProgramCacheKey=()=>'islington-overview-edge-v2'
 materials.finishes.applyGroundGrain(baseMaterial)
 const baseGeometry=new THREE.PlaneGeometry(w,h);baseGeometry.rotateX(-Math.PI/2)
 const base=new THREE.Mesh(baseGeometry,baseMaterial);base.name='Whole Islington continuous base';base.position.set((bounds.minX+bounds.maxX)/2,-.02,(bounds.minZ+bounds.maxZ)/2);base.receiveShadow=true;root.add(base)
 // An uninitialised image samples black. Let the shaded surround show through
 // until the image arrives, including during a failed download and retry.
 base.visible=!texture
 // A quiet ground surround keeps the source map seated in a landscape at overview
 // scale without inventing streets beyond the surveyed coverage.
 const surroundGeometry=new THREE.PlaneGeometry(w*12,h*12);surroundGeometry.rotateX(-Math.PI/2)
 const surroundMaterial=new THREE.MeshStandardMaterial({color:'#a9b69b',roughness:1})
 materials.finishes.applyGroundGrain(surroundMaterial)
 const surround=new THREE.Mesh(surroundGeometry,surroundMaterial);surround.position.copy(base.position).setY(-.04);surround.receiveShadow=true;root.add(surround)
 const courts=createBoroughCourts(materials,invalidate,venues);root.add(courts.root)
 const boundary=createBoroughBoundary();root.add(boundary.root)
 const stations=mapStations.map(s=>({name:s.name,position:project(s.lat,s.lng).setY(.12),lines:s.lines}))
 const traffic=createTrafficSpace()
 const transport=createTownLife([],[],(lat,lng)=>project(lat,lng).multiplyScalar(10),[],true,true,traffic)
 transport.root.scale.setScalar(.1);root.add(transport.root)
 const gear=createGear((lat,lng)=>project(lat,lng).multiplyScalar(10),[],true,traffic);gear.root.scale.setScalar(.1);gear.van.scale.setScalar(.7);root.add(gear.root)
 const vanPosition=new THREE.Vector3();gear.root.updateMatrixWorld(true);gear.van.getWorldPosition(vanPosition)
 const loaded=new Map<string,{tile:Tile;used:number;rise:number;target:number}>(),building=new Map<string,{cell:Cell;steps:ReturnType<typeof buildBoroughTile>}>(),loading=new Map<string,AbortController>(),failed=new Set<string>(),queue:Cell[]=[]
 let tracking:{cell:string;kind:MovingLife;origin:THREE.Vector3;actor:LifeTarget|null}|null=null
 const status={loading:0,failed:0,loaded:0};root.userData.streaming=status;root.userData.source={checked:boroughGeography.checked,counts:boroughGeography.counts,cells:boroughGeography.cells.length}
 let retainedCells=20,shownCells=new Set<string>(),fineDetail=false,lastBuildStep=0,buildWatch:ReturnType<typeof setTimeout>|undefined,flight:{cells:Cell[];hold:boolean}|null=null,disposed=false,revision=0,lastKey='',desired=new Set<string>(),night=false,detailLife=true,trainsVisible=true
 let readyResolve:()=>void=()=>{};const ready=new Promise<void>(resolve=>{readyResolve=resolve})
 const sourceCells=boroughGeography.cells.map(cell=>({cell,box:new THREE.Box3(new THREE.Vector3(cell.bounds[0],-.1,cell.bounds[1]),new THREE.Vector3(cell.bounds[2],9,cell.bounds[3]))}))
 function notify(){status.loading=loading.size+queue.length+building.size;status.failed=failed.size+(overviewFailed?1:0);status.loaded=loaded.size;
  // Wide views may cancel the primed cells and use only the overview at startup.
  if(!desired.size&&(base.visible||overviewFailed))readyResolve()
  invalidate()
 }
 function evict(){while(loaded.size>retainedCells){const oldest=[...loaded.entries()].filter(([id])=>!desired.has(id)).sort((a,b)=>a[1].used-b[1].used)[0];if(!oldest)break;root.remove(oldest[1].tile.root);oldest[1].tile.dispose();loaded.delete(oldest[0])}}
 function adopt(cell:Cell,tile:Tile){
  const shown=shownCells.has(cell.id)
  tile.setNight(night);tile.life.setTrains(trainsVisible);tile.life.root.visible=detailLife;tile.root.userData.cellId=cell.id;tile.root.visible=shown;tile.root.scale.y=buildingsRise?RISE_FROM:1;tile.setFineDetail(fineDetail);root.add(tile.root)
  loaded.set(cell.id,{tile,used:++revision,rise:buildingsRise?0:1,target:shown?1:0});failed.delete(cell.id);readyResolve();evict();refreshHighlight()
 }
 function stepBuilds(budget=shownCells.size?BUILD_MS_WITH_3D:BUILD_MS_FLAT){
  lastBuildStep=performance.now()
  const deadline=lastBuildStep+budget
  for(const [id,job] of building){
   if(!desired.has(id)){building.delete(id);notify();continue}
   for(;;){
    const step=job.steps.next()
    if(step.done){building.delete(id);adopt(job.cell,step.value);notify();return}
    if(performance.now()>=deadline)return
   }
  }
 }
 // Frames stop in a background tab; the map must still finish loading behind the scenes.
 function watchBuilds(){
  if(buildWatch||disposed||!building.size)return
  buildWatch=setTimeout(()=>{buildWatch=undefined;if(disposed)return;if(performance.now()-lastBuildStep>200)stepBuilds(BUILD_MS_NO_FRAMES);watchBuilds()},250)
 }
 function pump(){
  if(disposed)return
  while(loading.size<2&&queue.length){
   const cell=queue.shift()!;if(loaded.has(cell.id)||loading.has(cell.id)||building.has(cell.id)||!desired.has(cell.id))continue
   const controller=new AbortController();let timedOut=false;const timeout=setTimeout(()=>{timedOut=true;controller.abort()},15000);loading.set(cell.id,controller);notify()
   fetch(sourceUrl(cell.url),{signal:controller.signal}).then(r=>{if(!r.ok)throw Error('Map cell unavailable');return r.json()}).then((data:BoroughCell)=>{
    if(disposed||!desired.has(cell.id))return
    if(buildInSlices){building.set(cell.id,{cell,steps:buildBoroughTile(data,materials,traffic,cell.id)});watchBuilds()}
    else adopt(cell,createBoroughTile(data,materials,traffic,cell.id))
   }).catch(error=>{if(!disposed&&(error.name!=='AbortError'||timedOut))failed.add(cell.id)}).finally(()=>{clearTimeout(timeout);loading.delete(cell.id);if(!disposed&&desired.has(cell.id)&&!loaded.has(cell.id)&&!building.has(cell.id)&&!failed.has(cell.id)&&!queue.some(c=>c.id===cell.id))queue.push(cell);notify();if(!disposed){if(!buildInSlices||failed.size)readyResolve();pump()}})
  }
  notify()
 }
 function request(cells:Cell[],ahead:Cell[]=[]){
  shownCells=new Set(cells.map(c=>c.id));desired=new Set([...shownCells,...ahead.map(c=>c.id)])
  for(const [id,item] of loaded){
   if(desired.has(id))item.used=++revision
   const show=shownCells.has(id)
   if(!buildingsRise){item.tile.root.visible=show;continue}
   item.target=show?1:0
   if(show&&!item.tile.root.visible){item.rise=0;item.tile.root.scale.y=RISE_FROM;item.tile.root.visible=true}
  }
  const wanted=[...new Set([...ahead,...cells])]
  queue.splice(0,queue.length,...wanted.filter(c=>!loaded.has(c.id)&&!loading.has(c.id)&&!building.has(c.id)&&!failed.has(c.id)));for(const [id,c] of loading)if(!desired.has(id))c.abort();pump();evict()
 }
 const frustum=new THREE.Frustum(),matrix=new THREE.Matrix4()
 function updateView(camera:THREE.OrthographicCamera,zoom:number,target:THREE.Vector3,cssWidth=1440,playingId?:number){
  if(disposed)return
  boundary.setView(camera,zoom,cssWidth);courts.setView(camera,zoom,cssWidth,playingId)
  // Sills are 12 cm in the model. Fade them and the glazing bars in as they
  // approach a CSS pixel, independent of viewport size and render resolution.
  const sillPixels=BOROUGH_SILL_THICKNESS*zoom*cssWidth/(camera.right-camera.left)
  const coverage=THREE.MathUtils.smoothstep(sillPixels,.26,.58)
  materials.fineTrim.opacity=coverage
  const fine=coverage>0
  if(fine!==fineDetail){fineDetail=fine;for(const item of loaded.values())item.tile.setFineDetail(fine)}
  detailLife=zoom>=3.5
  for(const item of loaded.values()){item.tile.life.root.visible=detailLife;if(!detailLife||!item.tile.root.visible)item.tile.life.clearTraffic()}
  // At overview scale the complete source-derived map replaces subpixel facade
  // detail. Footprint geometry overlays that same map once it can fill the view.
  matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(matrix)
  const limit=detailCellLimit(cssWidth);retainedCells=limit+4
  const inView=detailCellsInView(sourceCells.filter(({box})=>frustum.intersectsBox(box)).map(({cell})=>cell),target,limit)
  // In flight, fetch only where the camera is going: cells it merely passes over would
  // be cancelled before they arrived. On a long trip 3D waits until it can fill the view.
  const cells=!flight?inView:flight.hold?(inView.length&&inView.every(c=>loaded.has(c.id))?inView:[]):inView.filter(c=>loaded.has(c.id)||flight!.cells.includes(c))
  const ahead=flight?.cells??[]
  const key=cells.map(c=>c.id).sort().join(',')+'|'+ahead.map(c=>c.id).join(',');if(key!==lastKey){lastKey=key;request(cells,ahead)}
 }
 // Prime source detail at the first court before releasing the startup artwork.
 const first=anchors.get('highbury-fields')??project(51.5515,-.0988)
 request([...boroughGeography.cells].sort((a,b)=>Math.hypot(a.x-first.x,a.z-first.z)-Math.hypot(b.x-first.x,b.z-first.z)).slice(0,4))
 let previous=0,windTime=0,windStrength=0,destinationId='highbury-fields'
 return {root,anchors,courtFocusAnchors,stations,vanPosition,ready,status,updateView,busPosition:transport.busPosition,startBusRide(id){
   root.updateMatrixWorld(true)
   const points=(roadRoutes as Record<string,number[][]>)[id]
   if(!points?.length)return false
   let distance=Infinity
   for(const [venueId,anchor] of anchors){if(venues.find(v=>v.id===venueId)?.access!=='public')continue;for(const [x,z] of points){const d=Math.hypot(x-anchor.x,z-anchor.z);if(d<distance){distance=d;destinationId=venueId}}}
   return transport.startBusRide(id,anchors.get(destinationId)??first)
 },busRideStatus(){const ride=transport.rideProgress();return ride?{...ride,destinationId}:null},retry(){failed.clear();if(overviewFailed&&texture){new THREE.TextureLoader().load(sourceUrl(overviewPath),loaded=>{if(disposed){loaded.dispose();return}texture.image=loaded.image;texture.needsUpdate=true;loaded.dispose();showOverview()},undefined,()=>notify())}lastKey='';notify()},
 prepareFlight(camera,target,cssWidth,hold){camera.updateMatrixWorld();matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);frustum.setFromProjectionMatrix(matrix);flight={cells:detailCellsInView(sourceCells.filter(({box})=>frustum.intersectsBox(box)).map(({cell})=>cell),target,detailCellLimit(cssWidth)).slice(0,FLIGHT_CELLS),hold};lastKey='';invalidate()},endFlight(){if(!flight)return;flight=null;lastKey='';invalidate()},
 setDestination(point,park=false){if(highlightTimer)clearTimeout(highlightTimer);destination=point;destinationPark=park;highlightId='';highlightMaterial.opacity=.10;refreshHighlight();invalidate();if(point)highlightTimer=setTimeout(()=>{highlightMaterial.opacity=0;invalidate()},2500)},
 lifeLocation(kind,near){
  tracking=null
  if(kind==='picnic'){
   const groups=Object.values(picnicSites).flat().map(([x,z])=>new THREE.Vector3(x,0,z))
   return groups.sort((a,b)=>a.distanceToSquared(near)-b.distanceToSquared(near))[0]??null
  }
  if(kind==='reader'){
   // From the overview, start on a checked Highbury bench.
   const seats=Array.from(loaded.values()).flatMap(({tile})=>tile.root.visible?tile.readerSeats:[])
   const distance=({x,z}:typeof seats[number])=>(x-near.x)**2+(z-near.z)**2
   const seat=seats.sort((a,b)=>distance(a)-distance(b))[0]
   return seat?new THREE.Vector3(seat.x,0,seat.z):new THREE.Vector3(102.6435,0,-24.65436)
  }
  let best=Infinity
  for(const [cell,{tile}] of loaded){
   if(!tile.root.visible||!tile.life.root.visible)continue
   const actor=tile.life.lifeTarget(kind,near)
   if(!actor)continue
   const distance=actor.point.distanceToSquared(near)
   if(distance<best){
    tracking={cell,kind,origin:actor.point.clone(),actor}
    best=distance
   }
  }
  if(tracking)return tracking.origin
  const {cell,x,z}=streetLifeStarts[kind]
  if(failed.has(cell))return null
  const actor=loaded.get(cell)?.tile.life.lifeTarget(kind,near)??null
  tracking={cell,kind,origin:actor?.point.clone()??new THREE.Vector3(x,0,z),actor}
  return tracking.origin
 },
 lifeMarker(){
  if(!tracking)return null
  const tile=loaded.get(tracking.cell)?.tile
  if(!tile?.root.visible||!tile.life.root.visible)return null
  // Overview arrivals bind once the destination cell has streamed in.
  tracking.actor??=tile.life.lifeTarget(tracking.kind,tracking.origin)
  return tracking.actor?tile.life.readTarget(tracking.actor):null
 },
 setWind(strength){windStrength=strength},setRain:materials.finishes.setRain,setTransit(){},setActivity(value){courts.setActivity(value);transport.setActivity(value)},setBuses:transport.setBuses,setTrains(value){trainsVisible=value;loaded.forEach(item=>item.tile.life.setTrains(value));invalidate()},setBusRoute:transport.setBusRoute,
 setNight(value){if(value===night)return;night=value;boundary.setNight(value);materials.setNight(value);courts.setNight(value);transport.setNight(value);gear.setNight(value);loaded.forEach(item=>item.tile.setNight(value))},
 animate(seconds,runTrain,activity,buses){const delta=Math.min(.08,Math.max(0,seconds-previous));previous=seconds;if(building.size){stepBuilds();invalidate()}if(buildingsRise)for(const item of loaded.values())if(item.tile.root.visible&&item.rise!==item.target){item.rise=item.target>item.rise?Math.min(1,item.rise+delta/RISE_SECONDS):Math.max(0,item.rise-delta/SINK_SECONDS);item.tile.root.scale.y=Math.max(RISE_FROM,item.rise*item.rise*(3-2*item.rise));if(!item.rise&&!item.target)item.tile.root.visible=false;invalidate()}if(activity&&buildingsRise)boundary.animate(delta);if(activity)windTime+=delta;materials.finishes.setWind(windTime,windStrength*.1);materials.animateSurfaces(windTime,windStrength);for(const item of loaded.values())if(item.tile.root.visible&&item.tile.life.root.visible)item.tile.life.animate(delta,activity,runTrain);gear.animate(delta,activity);gear.root.updateMatrixWorld(true);gear.van.getWorldPosition(vanPosition);courts.animate(delta,activity,false);transport.animate(delta,activity,buses)},
 dispose(){disposed=true;if(buildWatch)clearTimeout(buildWatch);if(highlightTimer)clearTimeout(highlightTimer);highlight.geometry.dispose();highlightMaterial.dispose();outline.geometry.dispose();outlineMaterial.dispose();loading.forEach(c=>c.abort());queue.length=0;building.clear();loaded.forEach(v=>v.tile.dispose());loaded.clear();courts.dispose();boundary.dispose();materials.dispose();baseGeometry.dispose();baseMaterial.dispose();surroundGeometry.dispose();surroundMaterial.dispose();texture?.dispose();const geometries=new Set<THREE.BufferGeometry>(),mats=new Set<THREE.Material>();for(const group of [transport.root,gear.root])group.traverse(o=>{if(o instanceof THREE.Mesh){geometries.add(o.geometry);(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>mats.add(m));if(o instanceof THREE.InstancedMesh)o.dispose()}});geometries.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());readyResolve()}}
}
