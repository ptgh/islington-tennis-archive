import {avenueTreeSites,benchSites,busStopSites} from './boroughFurniture.ts'
import {addBenchReader,addParkPicnics} from './parkPicnics.ts'
import {bayCornersFit,createDormer,createFlowerBorder,createGardenIron,createGardenTable,createGardenWall,createMapBay,createMapBench,createMapBusStop,createMapDoorcase,createMapKerb,createMapPot,createMapStem,createMapSurround,createMapWindow,createRoofExtractor,createRooflight,createLandmarkDetails,createCanalDetails,createParkDetails,createRailwayDetails,createStationFront} from './mapFurniture.ts'
import {canalSites} from './canalDetails.ts'
import parkSites from './borough-park-details.json' with {type:'json'}
import gardenSites from './borough-gardens.json' with {type:'json'}
import streetTreeSites from './borough-street-trees.json' with {type:'json'}
import parkingSites from './borough-parking.json' with {type:'json'}
import borderSites from './borough-borders.json' with {type:'json'}
import lawnSites from './borough-lawns.json' with {type:'json'}
import frontageSites from './borough-frontages.json' with {type:'json'}
import courtyardSites from './borough-courtyards.json' with {type:'json'}
import treeOverlaps from './borough-tree-overlaps.json' with {type:'json'}
import {courtyard,frontGarden,terraceLawn} from './terraceLawn.ts'
import {addHighburyTerrace,createHighburyFinishes,inHighburyPlanting} from './highburyTerrace.ts'
import * as THREE from 'three'
import {destinationFeature} from './destinationHighlight.ts'
import { createBoroughLife, createBoroughLifeAssets } from './createBoroughLife.ts'
import type { TrafficSpace } from './trafficSpace.ts'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { boroughSlate, createMiniatureMaterials, cloneArchitecturalFinish, cloneWorldArchitecturalFinish, SHADOW_PROXY_LAYER } from './miniatureMaterials.ts'
import { createFootprintGables, createFootprintRoof, setFlatRoofUVs } from './footprintRoof.ts'
import { addCanonburyVerge, addRailDeck, addRailwayGantries, canonburyRail } from './stationRail.ts'
import { addLondonArchitecture } from './londonArchitecture.ts'
import { addLondonStreetDetails, createStreetSignMaterials } from './londonStreetDetails.ts'
import {addStationEntrance,addStationCanopy,createStationSignMaterials} from './stationEntrances.ts'
import {addHighburyCounters,addTennisCentre} from './tennisBuildings.ts'
import {dormerSites,pitchedSolarSite,ridgeStackSites,roofDetailSites,rooflightSite} from './boroughRoofDetails.ts'
import {shopWallSelector} from './boroughShopfront.ts'
import { addBarbicanArchitecture } from './barbicanArchitecture.ts'
import { addArtsLandmark } from './artsLandmarks.ts'
import { addCaledonianClockTower } from './caledonianClockTower.ts'
import { boroughRoadProfile, boroughStreetDecorations } from './boroughStreetEdges.ts'
import { createWaterFinish } from './waterFinish.ts'
import { createBoroughRailFinish } from './boroughRailFinish.ts'
import { buildingHeight, containsPoint, roofBounds, boroughCourts, boroughCourtDimensions, boroughGeography, type BoroughCell, type GeoFeature } from './boroughGeometry.ts'

export const BOROUGH_SILL_THICKNESS=.012
const treesInsideBuildings=new Set(treeOverlaps)
const treeColours=['#628461','#8fa360','#567c5e','#879853','#729562','#658440']
// Base size and variation for planted trees and the existing northern walk.
const parkSizes={plane:[1.27,.32],wood:[1.04,.34],fruit:[.46,.14],walk:[1.19,.32]} as const
const orchardColours=['#afbd7b','#9cac65','#c7bd9b','#89a369','#d7aea0']
const terraceColours=['#789263','#819b65','#688655','#90a574']
const tableTints=['#f1ebd7','#94b6a6','#abc2ce','#d9a68b'].map(c=>new THREE.Color(c))
// Clipped evergreens, looser sage and gold foliage, occasional copper leaves.
// Each habit stays within the bed radius, including the wider low plants.
const shrubHabits=([
 ['#436349',.76,1.45],['#718442',.9,1.12],['#507763',.72,1.58],
 ['#9fb392',1,.71],['#b6bb64',.96,.9],['#7c985e',1,.75],
 ['#607c46',.92,1.23],['#985d52',.87,1.02],
] as const).map(([colour,width,height])=>({tint:new THREE.Color(colour),width,height}))
const newGrowth=new THREE.Color('#bdc580')
const carPaint=['#d4d3c8','#5d7d92','#a44236','#f3eee2','#33484e','#52716d','#b8bdbb','#d6a453','#435876','#6c3636']
// Consecutive source IDs are common along a street. Mix them once so the
// paint, roof and wall don't all repeat on the same six-house cycle.
function houseSeed(id:number){
 const n=Math.imul(id^(id>>>16),0x45d9f3b)
 return (n^(n>>>16))>>>0
}
const slateTones=['#74838f','#879496','#667987','#929997','#787f84','#8c817b','#64727d','#817f7e'].map(hex=>new THREE.Color(hex))
const flatRoofTones=['#c7c9bd','#cecdc1','#a4aca7','#b8b5ac'].map(hex=>new THREE.Color(hex))
// Tint only painted doors. Other uses of this shared dark finish (stations,
// railings and landmarks) retain the neutral instance multiplier.
const doorBase=new THREE.Color('#355449')
const doorColours=['#30564e','#364b5b','#784238','#264134','#42424c','#526d70'].map(hex=>{
 const c=new THREE.Color(hex)
 return new THREE.Color(c.r/doorBase.r,c.g/doorBase.g,c.b/doorBase.b)
})

function paintedDoor(){
 const door=new THREE.MeshStandardMaterial({color:doorBase,roughness:.94})
 door.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 doorFace;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   doorFace=vec3(position.xy,0.);
   #ifdef USE_INSTANCING_COLOR
    // Only door leaves have a paint tint. Landmarks and rails share this batch.
    doorFace.z=step(.99,normal.z)*step(.01,length(instanceColor-vec3(1.)));
   #endif`)
  shader.fragmentShader='varying vec3 doorFace;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   // Two short panels below the letterplate and two taller ones above.
   vec2 face=doorFace.xy;
   float inset=min(.16-abs(abs(face.x)-.215),min(abs(face.y+.09)-.065,.415-abs(face.y)));
   float pixel=max(.001,fwidth(inset));
   float panel=smoothstep(-pixel*.45,pixel*.45,inset);
   float bevel=1.-smoothstep(.0,.04+pixel*.5,abs(inset));
   float detail=doorFace.z*(1.-smoothstep(.12,.32,pixel));
   diffuseColor.rgb*=1.+detail*(.39*bevel-.34*panel-.32*smoothstep(.30,.5,face.y));`)
 }
 door.customProgramCacheKey=()=>'borough-panelled-door-v1'
 return door
}

/** Keep aggregate and rain continuous in world space. Wear follows the
 * carriageway and tapers away where the rounded junction pieces overlap. */
function boroughAsphalt(base:THREE.MeshStandardMaterial){
 const road=cloneArchitecturalFinish(base,'#78807e'),prepare=road.onBeforeCompile,key=road.customProgramCacheKey()
 road.onBeforeCompile=(shader,renderer)=>{
  prepare.call(road,shader,renderer)
  shader.vertexShader='varying vec4 carriageway;\n'+shader.vertexShader.replace('#include <project_vertex>',`
   float run=length(architectureModel[0].xz)*10.;
   float width=length(architectureModel[2].xz)*10.;
   // Caps have local Y=0, so they carry no wheel tracks or gutter rings.
   carriageway=vec4(position.x*run,position.z*width,run*abs(position.y),width*.5);
   #include <project_vertex>`)
  shader.fragmentShader='varying vec4 carriageway;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   float across=abs(carriageway.y),halfWidth=carriageway.w;
   float toEnd=carriageway.z-abs(carriageway.x);
   float strip=smoothstep(.55*halfWidth,halfWidth+1.1,toEnd);
   float detail=1.-smoothstep(.20,.82,length(fwidth(wetGroundWorld)));
   float aggregate=groundWetNoise(wetGroundWorld*2.3)-.5;
   float gutter=1.-smoothstep(.06,.53,halfWidth-across+.16*aggregate);
   float lane=halfWidth>2.?halfWidth*.5:0.;
   float tyre=abs(abs(across-lane)-.73+.1*aggregate);
   float polish=1.-smoothstep(.075,.43,tyre);
   float wear=strip*detail;
   diffuseColor.rgb*=1.+detail*.20*aggregate-wear*(.11*polish+(.22+.16*groundVariation)*gutter);
   // Recessed ironwork on the carriageway, away from the centre dashes.
   // Stagger the gullies on opposite kerbs. Fade slots before they alias.
   float pixel=max(.001,length(fwidth(carriageway.xy))*.5);
   float drainX=mod(carriageway.x+sign(carriageway.y)*4.25+8.5,17.)-8.5;
   float drainEdge=max(abs(drainX)-.34,abs(halfWidth-across-.32)-.19);
   float gully=1.-smoothstep(-pixel,pixel,drainEdge);
   float slots=(.5+.5*cos(drainX*62.83))*(1.-smoothstep(.025,.105,pixel));
   float cover=length(vec2(mod(carriageway.x+13.,29.)-14.5,carriageway.y+.84));
   float lid=1.-smoothstep(.34-pixel,.34+pixel,cover);
   float rim=1.-smoothstep(.02,.055+pixel,abs(cover-.275));
   float iron=wear*(1.-smoothstep(.14,.36,pixel));
   diffuseColor.rgb*=1.-iron*(gully*(.49+.29*slots)+lid*(.31+.36*rim));
   roughnessFactor=max(.28,roughnessFactor-wear*(.14*polish+.09*gutter*groundWetAmount)-iron*.23*(gully+lid));`)
 }
 road.customProgramCacheKey=()=>key+'-street-wear-v2'
 return road
}

/** Lay the same bevelled slabs along each street. The original weather shader
 * still samples world space, independent of the direction the slabs run. */
function boroughPaving(base:THREE.MeshStandardMaterial){
 const paving=cloneArchitecturalFinish(base,'#c5bfae'),prepare=paving.onBeforeCompile,key=paving.customProgramCacheKey()
 paving.onBeforeCompile=(shader,renderer)=>{
  prepare.call(paving,shader,renderer)
  shader.vertexShader='varying vec3 pavingStrip;\n'+shader.vertexShader.replace('#include <project_vertex>',`
   pavingStrip=vec3(0.,0.,1.);
   #ifdef USE_INSTANCING
    // Eight staggered slabs per tile. Fit full rows across the strip and
    // keep a 90 cm pitch along it, including across collinear segments.
    vec2 along=normalize(architectureModel[0].xz);
    float width=length(architectureModel[2].xz);
    float rows=max(1.0,floor(width/.065+.5));
    // Circular caps lie at local Y=0, box vertices at +/-0.5. Interpolate
    // signed offsets, then measure distance to the edge in the fragment.
    float cap=1.-step(.25,abs(position.y));
    pavingStrip=vec3(position.x*cap,position.z,.5)*width*10.;
    // Reversing the source way must not flip the bond at a join.
    float direction=sign(abs(along.x)>=abs(along.y)?along.x:along.y);
    vec2 slabUv=vec2(dot(architectureWorld.xz,along)*direction/.72,(position.z*direction+.5)*rows*.125);
    vMapUv=slabUv;
    vBumpMapUv=slabUv;
   #endif
   #include <project_vertex>`)
  shader.fragmentShader='varying vec3 pavingStrip;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   // Darker margins and a smoother walking line. The underlying strip also
   // runs beneath the carriageway, leaving 1.4 metres on each side.
   float margin=pavingStrip.z-length(pavingStrip.xy);
   // Narrow paths have a single walking line, even on the rounded end.
   float walkWidth=pavingStrip.z<2.9?pavingStrip.z*2.:1.4;
   float traffic=1.-smoothstep(.10,.50,abs(margin/walkWidth-.5));
   float deposit=1.-smoothstep(.0,.38,margin);
   float mottling=groundWetNoise(wetGroundWorld*1.3);
   float strength=1.-smoothstep(.24,.95,length(fwidth(wetGroundWorld)));
   diffuseColor.rgb*=1.+strength*(.14*(mottling-.5)+.085*traffic-(.18+.23*groundVariation)*deposit);
   roughnessFactor-=.15*traffic*strength;`)
 }
 paving.customProgramCacheKey=()=>key+'-worn-slabs-v2'
 return paving
}

/** A row of weathered brick edging follows each gravel walk. Fade the
 * joints at distance and soften the ends where the round path caps meet. */
function boroughParkPath(base:THREE.MeshStandardMaterial){
 const path=cloneArchitecturalFinish(base,'#c6bfab'),prepare=path.onBeforeCompile,key=path.customProgramCacheKey()
 path.onBeforeCompile=(shader,renderer)=>{
  prepare.call(path,shader,renderer)
  shader.vertexShader='varying vec2 walkRun;\n'+shader.vertexShader.replace('#include <project_vertex>',`
   float run=length(architectureModel[0].xz)*10.;
   walkRun=vec2(position.x*run,abs(position.y)*run);
   #include <project_vertex>`)
  shader.fragmentShader='varying vec2 walkRun;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
   #include <roughnessmap_fragment>
   float bank=pathMargin.y-abs(pathMargin.x);
   float pixel=max(.002,fwidth(pathMargin.x));
   float runPixel=max(pixel,fwidth(walkRun.x));
   float joint=abs(fract(walkRun.x/.32)-.5)*.32;
   float mortar=(1.-smoothstep(.006,.016+runPixel,joint))*(1.-smoothstep(.04,.18,runPixel));
   float brick=1.-smoothstep(.068,.075+pixel*.6,abs(bank-.125));
   float ends=smoothstep(.06,.52,walkRun.y-abs(walkRun.x));
   float strength=ends*(1.-smoothstep(.12,.48,pixel));
   vec3 clay=diffuseColor.rgb*vec3(.77,.64,.58)*(1.+mortar*.61);
   diffuseColor.rgb=mix(diffuseColor.rgb,clay,strength*brick);
   diffuseColor.rgb*=1.+strength*.09*smoothstep(.22,.67,bank);`)
 }
 path.customProgramCacheKey=()=>key+'-park-edging-v1'
 return path
}

/** Shared, owned finishes keep streamed cells consistent with the established miniature. */
export function createBoroughMaterials() {
 const finishes=createMiniatureMaterials(.1)
 const highbury=createHighburyFinishes(finishes.brick,finishes.stucco)
 // Paired stock, red and buff brick tones let adjacent bays age differently.
 const brick=['#ba8c60','#d5b078','#a95d49','#c8845e','#d4c4a5','#a8947d'].map(c=>cloneWorldArchitecturalFinish(finishes.brick,c,false,.1))
 const roofs=[cloneWorldArchitecturalFinish(finishes.slate,'#788691',true,.1),boroughSlate(finishes.slate)]
 const iron=createGardenIron(),rooflight=createRooflight(),extractor=createRoofExtractor()
 const dormer=createDormer(),flowers=createFlowerBorder(),detailPaint=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.84})
 const bay=createMapBay(),plane=new THREE.PlaneGeometry(),gardenTable=createGardenTable(),gardenWall=createGardenWall()
 const masonry=cloneWorldArchitecturalFinish(finishes.brick,'#ffffff',false,.1)
 masonry.vertexColors=true
 const pots=createMapPot(masonry)
 plane.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(plane.getAttribute('position').count*3).fill(1),3))
 // Keep the lighter roof palette, with seams and weathering scaled to the borough.
 // Landmarks use the original plain finish. Ordinary flat roofs share the
 // textured material and carry their four individual tones on the vertices.
 const flatRoofs=['#c7c9bd','#ffffff'].map(c=>cloneArchitecturalFinish(finishes.mappedMembrane,c))
 flatRoofs[1].vertexColors=true
 const plain=(color:string|THREE.Color)=>new THREE.MeshStandardMaterial({color,roughness:.94})
 // Preserve the metre-calibrated pane/curtain shader on the shared glass.
 const glass=cloneArchitecturalFinish(finishes.glazing,'#46665e')
 // Ground finishes already use horizontal UVs at borough scale; retain their
 // shared wetness uniform and path margins instead of replacing the shader.
 const paving=boroughPaving(finishes.paving)
 const parkPath=boroughParkPath(finishes.parkPath)
 const road=boroughAsphalt(finishes.asphalt)
 const roadDay=road.color.clone(),pathDay=parkPath.color.clone()
 const railBallast=createBoroughRailFinish(finishes.ballast)
 const paint=plain('#ffffff'),trim=plain('#e4d9c3'),stone=plain('#ada792'),door=paintedDoor(),trunk=plain('#75634e'),metal=plain('#52665b'),white=plain('#eee9d4'),stopRed=plain('#ba4d40')
 const concrete=cloneWorldArchitecturalFinish(finishes.stucco,'#b6b3a3',false,.1)
 const stationBrick=cloneWorldArchitecturalFinish(finishes.brick,'#bfa981',false,.1)
 const londonBrick=cloneWorldArchitecturalFinish(finishes.brick,'#aa6750',false,.1),londonRoof=cloneWorldArchitecturalFinish(finishes.slate,'#a2aaa2',true,.1),liftRed=plain('#be3f32')
 const bronze=new THREE.MeshStandardMaterial({color:'#81775b',metalness:.48,roughness:.68})
 const weatheringSteel=new THREE.MeshStandardMaterial({color:'#a16a48',metalness:.22,roughness:.9,vertexColors:true})
 const streetSigns=createStreetSignMaterials()
 const terracotta=cloneWorldArchitecturalFinish(finishes.slate,'#ac5f45',true,.1)
 const parkDetails=createParkDetails(),railwayDetails=createRailwayDetails(),canalDetails=createCanalDetails()
 const landmarkDetails={...railwayDetails,...createLandmarkDetails()}
 const stationFront=createStationFront(),stationSigns=createStationSignMaterials(),overgroundOrange=plain('#dc853e')
 const fineTrim=trim.clone()
 // Coverage fades at subpixel sizes while the instance batches keep depth writes.
 fineTrim.alphaHash=true
 const {material:water,animate:animateSurfaces}=createWaterFinish('#608d85',.1)
 const lifeAssets=createBoroughLifeAssets(stationFront.material)
 const bench=createMapBench(finishes.timber,metal),windowFrame=createMapWindow(),surround=createMapSurround()
 const busStop=createMapBusStop(),stem=createMapStem(),kerb=createMapKerb(),doorcase=createMapDoorcase()
 // Keep small gaps between leaf sprays without pinholes in the sunlit faces.
 finishes.foliage.alphaTest=.14
 // Ambient shade stays at the trunk when the directional shadow stretches
 // away at low sun. Reuse the cell's circle batch and fade before its edge.
 const treeShade=new THREE.MeshBasicMaterial({color:'#182317',transparent:true,opacity:.31,depthWrite:false})
 treeShade.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec2 canopyUv;\n'+shader.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\ncanopyUv = uv * 2.0 - 1.0;')
  shader.fragmentShader='varying vec2 canopyUv;\n'+shader.fragmentShader.replace('#include <alphamap_fragment>',`#include <alphamap_fragment>
   float radius2 = dot(canopyUv, canopyUv);
   float shade = max(0.0, 1.0 - radius2);
   // Worn earth and soft, uneven root shadows beneath the crown.
   float root=radius2*(1.+.17*sin(canopyUv.x*25.)*cos(canopyUv.y*29.));
   float base=1.-smoothstep(.007,.036,root);
   diffuseColor.rgb*=mix(vec3(1.),vec3(6.,2.,1.5),base);
   diffuseColor.a *= .54 * shade * shade + .60 * exp(-18.0 * root) + base*.73;`)
 }
 treeShade.customProgramCacheKey=()=>'borough-tree-shade-v3'
 const box=new THREE.BoxGeometry(1,1,1),circle=new THREE.CircleGeometry(.5,12)
 // Junctions and tree shadows are flat. Fan from the rim to keep all twelve
 // edges and the same UVs with two fewer triangles on every disc.
 circle.setIndex(Array.from({length:10},(_,i)=>[1,i+2,i+3]).flat())
 circle.rotateX(-Math.PI/2)
 // Road and paving undersides are buried. Keep all four exposed edges.
 const slab=box.clone()
 slab.clearGroups()
 slab.setIndex(Array.from(box.index!.array).filter(i=>box.getAttribute('normal').getY(i)>=0))
 // The pilot's shared wall material uses vertex tinting. Neutral box colours
 // keep its instanced parapets/chimneys consistent with the merged facades.
 box.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(box.getAttribute('position').count*3).fill(1),3))
 return {railwayDetails,landmarkDetails,parkDetails,canalDetails,busStop,bench,windowFrame,highbury,stationFront,stationSigns,overgroundOrange,stationBrick,londonBrick,londonRoof,terracotta,liftRed,bronze,weatheringSteel,streetSigns,finishes,brick,roofs,flatRoofs,concrete,glass,paving,parkPath,road,railBallast,trim,fineTrim,stone,door,trunk,metal,white,stopRed,water,box,circle,lifeAssets,
 animateSurfaces,treeShade,bay,plane,slab,masonry,pots,gardenTable,gardenWall,stem,kerb,doorcase,paint,iron,rooflight,extractor,surround,dormer,flowers,detailPaint,
 setNight(night:boolean){
  // Keep the routes through dark parks legible without lighting the turf.
  treeShade.color.set(night?'#040804':'#182317')
  road.color.copy(roadDay).multiplyScalar(night?1.28:1)
  parkPath.color.copy(pathDay).multiplyScalar(night?1.48:1)
  busStop.material.emissiveIntensity=night?.19:0
  glass.emissiveIntensity=night?.65:0
  doorcase.material.emissiveIntensity=night?.76:0
  stationFront.material.emissiveIntensity=night?.82:0
  for(const sign of stationSigns.values())sign.emissiveIntensity=night?.62:0
  for(const mark of [stopRed,overgroundOrange])mark.emissive.copy(mark.color).multiplyScalar(night?.65:0)
 },
 dispose(){
  pots.dispose();plane.dispose();bay.geometry.dispose();masonry.dispose();gardenTable.dispose();gardenWall.dispose()
  stationFront.dispose();busStop.dispose();stem.dispose();kerb.dispose();doorcase.dispose();paint.dispose()
  iron.dispose();rooflight.dispose();extractor.dispose();surround.dispose()
  dormer.dispose();flowers.dispose();detailPaint.dispose()
  for(const g of Object.values(parkDetails))g.dispose()
  for(const g of Object.values(canalDetails))g.dispose()
  for(const g of Object.values(landmarkDetails))g.dispose()
  for(const m of [treeShade,...stationSigns.values(),overgroundOrange,stationBrick,londonBrick,londonRoof,terracotta,liftRed,bronze,weatheringSteel,...streetSigns.values(),...brick,...roofs,...flatRoofs,concrete,glass,paving,parkPath,road,railBallast,trim,fineTrim,stone,door,trunk,metal,white,stopRed,water])m.dispose()
  for(const material of [...streetSigns.values(),...stationSigns.values()])material.map?.dispose()
  box.dispose();slab.dispose();circle.dispose();bench.dispose();windowFrame.dispose();highbury.dispose();finishes.dispose();lifeAssets.dispose()
 }}
}
export type BoroughMaterials=ReturnType<typeof createBoroughMaterials>
/** Every wall/roof follows the source ring; facade/roof furniture is decorative. */
export function createBoroughTile(data:BoroughCell,materials:BoroughMaterials,traffic?:TrafficSpace,cellId?:string) {
 const steps=buildBoroughTile(data,materials,traffic,cellId)
 let step=steps.next()
 while(!step.done)step=steps.next()
 return step.value
}
/** Yields between pieces of work, so a cell can be built across several frames. */
export function* buildBoroughTile(data:BoroughCell,materials:BoroughMaterials,traffic?:TrafficSpace,cellId?:string) {
 const root=new THREE.Group();root.name='Islington geographic cell'
 const {stationBrick,londonBrick,londonRoof,terracotta,liftRed,bronze,weatheringSteel,streetSigns,finishes,brick,roofs,flatRoofs,concrete,glass,paving,parkPath,road,trim,fineTrim,stone,door,trunk,metal,white,stopRed,water,box,circle}=materials
 const batches=new Map<THREE.Material,THREE.BufferGeometry[]>(),instances=new Map<THREE.Material,THREE.Matrix4[]>(),caps=new Map<THREE.Material,THREE.Matrix4[]>(),fine=new Map<THREE.Material,THREE.Matrix4[]>()
 const {bay,plane,masonry,stem,kerb,doorcase,surround}=materials
 const bays=new Map<THREE.Material,THREE.Matrix4[]>(),solid=new Map<THREE.Material,THREE.Matrix4[]>(),stacksByTint=new Map<THREE.Material,THREE.Matrix4[]>(),panes=new Map<THREE.Material,THREE.Matrix4[]>()
 const transform=new THREE.Object3D()
 function part(m:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number,angle=0,target=instances,pitch=0){transform.position.set(x,y,z);transform.scale.set(w,h,d);transform.rotation.set(0,angle,pitch);transform.updateMatrix();const list=target.get(m)??[];list.push(transform.matrix.clone());target.set(m,list)}
 // Small streetscape details share the existing painted furniture draw.
 const paintTints:THREE.Color[]=[]
 function paintBox(colour:string,x:number,y:number,z:number,w:number,h:number,d:number,angle=0,pitch=0){
  part(materials.paint,x,y,z,w,h,d,angle,instances,pitch)
  paintTints.push(new THREE.Color(colour))
 }
 function collect(m:THREE.Material,g:THREE.BufferGeometry){const plain=g.index?g.toNonIndexed():g;if(plain!==g)g.dispose();const list=batches.get(m)??[];list.push(plain);batches.set(m,list)}
 function polygon(f:GeoFeature,m:THREE.Material,y:number,height=0,roof?:ReturnType<typeof roofBounds>,tone?:THREE.Color){
  if(f.points.length<4)return
  const shape=new THREE.Shape(f.points.slice(0,-1).map(([x,z])=>new THREE.Vector2(x,-z)))
  for(const hole of f.holes??[])if(containsPoint(hole[0][0],hole[0][1],f.points))shape.holes.push(new THREE.Path(hole.slice(0,-1).map(([x,z])=>new THREE.Vector2(x,-z))))
  const g=height?new THREE.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false,steps:1}):new THREE.ShapeGeometry(shape)
  g.rotateX(-Math.PI/2);g.translate(0,y,0)
  if(roof)setFlatRoofUVs(g,roof,.1)
  if(tone){
   const colors=new Float32Array(g.getAttribute('position').count*3)
   for(let i=0;i<colors.length;i+=3)tone.toArray(colors,i)
   g.setAttribute('color',new THREE.BufferAttribute(colors,3))
  }
  collect(m,g)
 }
 for(const f of data.parks)polygon(f,finishes.parkGrass,-.004)
 for(const f of data.water)polygon(f,water,0)
 yield
 const junctions=new Set<string>()
 let done=0
 for(const f of data.roads){
  if(++done%40===0)yield
  const {walking,width}=boroughRoadProfile(f.kind)
  for(let i=1;i<f.points.length;i++){
   const a=f.points[i-1],b=f.points[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<.001)continue
   const angle=-Math.atan2(dz,dx),x=(a[0]+b[0])/2,z=(a[1]+b[1])/2
   const ground=walking&&data.parks.some(park=>containsPoint(x,z,park.points)&&!park.holes?.some(hole=>containsPoint(x,z,hole)))?parkPath:paving
   part(ground,x,.003,z,len,.004,width+(walking?.03:.28),angle)
   if(!walking)part(road,x,.007,z,len,.004,width,angle)
   for(const p of [a,b]){const key=`${p[0]},${p[1]},${width}`;if(!junctions.has(key)){junctions.add(key);part(ground,p[0],.006,p[1],width+(walking?.03:.28),1,width+(walking?.03:.28),ground===paving?angle:0,caps);if(!walking)part(road,p[0],.01,p[1],width,1,width,0,caps)}}
  }
 }
 const {edges,markings}=boroughStreetDecorations(data.roads)
 // The Blender section is 18 cm wide. Seat its foot on the paving.
 for(const {a,b,width} of edges){
  const dx=b[0]-a[0],dz=b[1]-a[1]
  part(kerb.material,(a[0]+b[0])/2,.005,(a[1]+b[1])/2,Math.hypot(dx,dz),.1,width/.18,-Math.atan2(dz,dx))
 }
 for(const {a,b,width} of markings){
  const dx=b[0]-a[0],dz=b[1]-a[1]
  part(white,(a[0]+b[0])/2,.011,(a[1]+b[1])/2,Math.hypot(dx,dz),.001,width,-Math.atan2(dz,dx))
 }
 // The bake clears the whole car against adjacent cells and moving routes.
 // Local +X points down the street. Trades vans use the estate's footprint.
 const parked=cellId?(parkingSites as Record<string,number[][]>)[cellId]??[]:[]
 let workVans=0,parklets=0,convertibles=0
 for(const [x,z,angle] of parked){
  const c=Math.cos(angle),s=Math.sin(angle),seed=houseSeed(Math.round(x*1000)^Math.round(z*1000))
  const van=workVans<3&&(seed>>>12)%6===0
  const colour=van?['#e7e1d6','#98b7bc','#e3ba69'][seed%3]:carPaint[seed%carPaint.length],estate=van||(seed>>>8)%3===0
  const length=estate?.42:.37,roof=estate?.19:.134
  const car=(tint:string,u:number,y:number,v:number,w:number,h:number,d:number,pitch=0)=>
   paintBox(tint,x+c*u+s*v,y,z-s*u+c*v,w,h,d,angle,pitch)
  // Occasionally give a residential bay over to a little planted seat.
  // The parking bake puts the kerb at local -Z. Leave that side open.
  if(!van&&!parklets&&(seed>>>18)%7===0){
   const frame=seed&1?'#336157':'#485a79'
   car('#ad8059',0,.021,0,.42,.023,.18)
   car(frame,0,.065,.076,.415,.083,.024)
   car('#ddbc84',0,.108,.076,.42,.009,.026)
   for(const side of [-1,1]){
    car(frame,side*.165,.066,0,.088,.076,.174)
    car('#4d753c',side*.165,.116,0,.082,.038,.169)
    for(const row of [-1,0,1])
     car(row===0?'#8ca550':seed&2?'#e9a049':'#bc88b8',side*.165,.14+.012*row,row*.052,.05,.038,.041)
    car(frame,side*.087,.053,.035,.018,.044,.054)
    car('#daa46b',0,.078,.034+side*.015,.233,.009,.026)
   }
   parklets++
   continue
  }
  for(const side of [-1,1]){
   car('#28302e',side*length*.32,.042,0,.065,.061,.18)
   car('#f5e7bf',length/2,.082,side*.055,.009,.023,.041)
   car('#b33128',-length/2,.082,side*.055,.009,.029,.038)
  }
  car('#313b3d',0,.042,0,length-.045,.024,.15)
  car(colour,0,.077,0,length,.072,.174)
  car('#d5ad5d',-length/2,.066,0,.01,.016,.052)
  if(van){
   workVans++
   car(colour,-.08,.157,0,.258,.096,.174)
   car('#30565e',-.08,.135,0,.252,.018,.176)
   car('#40565b',-.21,.157,0,.005,.093,.004)
   car('#324e58',.094,.145,0,.091,.066,.163)
   car('#57727a',.156,.145,0,.079,.009,.161,-1.06)
   car(colour,.097,.181,0,.103,.012,.168)
   // Twin roof bars, then an aluminium ladder strapped over the load bay.
   for(const side of [-1,1]){
    car('#354345',-.08+side*.089,.21,0,.017,.011,.158)
    car('#b0babc',-.041,.223,side*.032,.312,.015,.008)
   }
   for(let rung=-3;rung<=3;rung++)car('#f5ecd4',-.041+rung*.045,.224,0,.009,.009,.058)
   continue
  }
  if(!estate&&convertibles<2&&(seed>>>22)%6===4){
   // A folded hood, two leather seats and a raked screen. Retain the
   // compact car's chassis, wheelbase and full parking clearance.
   const leather=seed&1?'#bd7544':'#d8ba8e'
   car('#2d3439',-.02,.115,0,.18,.008,.149)
   car('#393c42',-.117,.124,0,.044,.021,.155)
   car('#526f78',.066,.138,0,.069,.009,.15,-.98)
   car('#cfcfc2',.047,.167,0,.008,.007,.154)
   for(const side of [-1,1]){
    car(colour,-.022,.121,side*.079,.16,.016,.012)
    car(leather,-.025,.122,side*.036,.072,.011,.051)
    car(leather,-.057,.137,side*.036,.015,.043,.052,.16)
    car(leather,-.06,.16,side*.036,.015,.015,.026)
   }
   convertibles++
   continue
  }
  car('#395057',-.019,.135,0,roof,.049,.151)
  for(const side of [-1,1])car('#506b73',-.019+side*(roof/2+.017),.134,0,.063,.011,.149,-side*.78)
  car(colour,-.019,.164,0,roof+.012,.012,.154)
  car(colour,-.012,.134,0,.011,.048,.154)
 }
 const benches=benchSites(data),stops=busStopSites(data,cellId)
 const readerSeats=benches.filter(({park,x,z})=>park||houseSeed(Math.round(x*1000)^Math.round(z*1000))%5===0)
  .sort((a,b)=>Number(b.park)-Number(a.park)).slice(0,3)
 // The Blender seat faces local -X. Align it to the original +Z path normal.
 const benchMatrices=benches.map(site=>new THREE.Matrix4().makeRotationY(site.heading+Math.PI/2)
  .scale(new THREE.Vector3(.1,.1,.1)).setPosition(site.x,0,site.z))
 const landmarkInserts=new Map<THREE.BufferGeometry,THREE.Matrix4[]>()
 const architecture={
  doorcase:doorcase.material,surround:surround.material,
  stationBrick,brick:londonBrick,concrete,glass,roof:londonRoof,terracotta,slate:roofs[0],trim,metal,dark:door,red:liftRed,
  detailPaint:materials.detailPaint,planting:finishes.parkGrass,polygon,collect,
  part:(m:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number,angle=0,pitch=0)=>
   part(m,x,y,z,w,h,d,angle,instances,pitch),
  insert:(name:keyof typeof materials.landmarkDetails,x:number,y:number,z:number,angle:number,sx=1,sy=sx,sz=sx)=>{
   const g=materials.landmarkDetails[name],rows=landmarkInserts.get(g)??[]
   rows.push(new THREE.Matrix4().makeRotationY(angle).scale(new THREE.Vector3(sx*.1,sy*.1,sz*.1)).setPosition(x,y,z))
   landmarkInserts.set(g,rows)
  },
 }
 const station={
  ...architecture,roof:flatRoofs[0],front:materials.stationFront.material,red:stopRed,
  orange:materials.overgroundOrange,signs:materials.stationSigns,
  polygon:(f:GeoFeature,m:THREE.Material,y:number,h=0)=>polygon(f,m,y,h,h?undefined:roofBounds(f.points)),
 }
 addRailwayGantries(cellId,data.railways,architecture)
 for(const f of data.railways)for(let i=1;i<f.points.length;i++){
  const a=f.points[i-1],b=f.points[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),angle=-Math.atan2(dz,dx)
  if(len<.001)continue
  part(materials.railBallast,(a[0]+b[0])/2,.005,(a[1]+b[1])/2,len,.005,.3,angle)
  for(const side of [-1,1])part(metal,(a[0]+b[0])/2-dz/len*side*.07,.015,(a[1]+b[1])/2+dx/len*side*.07,len,.01,.014,angle)
 }
 yield
 const doorTints=new Map<number,THREE.Color>()
 const dormerLimit=24,courtDormers:THREE.Matrix4[]=[],otherDormers:THREE.Matrix4[]=[],metre=new THREE.Vector3(.1,.1,.1)
 // Include neighbouring cells in the 50 m courtside detail radius.
 const cellBounds=boroughGeography.cells.find(cell=>cell.id===cellId)?.bounds
 const nearbyCourts=cellBounds?boroughCourts.filter(c=>c.x>cellBounds[0]-5&&c.z>cellBounds[1]-5&&c.x<cellBounds[2]+5&&c.z<cellBounds[3]+5):boroughCourts
 const nearCourt=(x:number,z:number)=>nearbyCourts.some(c=>(x-c.x)**2+(z-c.z)**2<25)
 const shopWall=shopWallSelector(data)
 let aerials=0,pubSigns=0,marketStalls=0,flowerStands=0
 let windowBoxes=0,frontsChecked=0,roofGardens=0,roofPergolas=0,plantedDoors=0,pitchedArrays=0
 const roofShrubs:{x:number;y:number;z:number;angle:number;seed:number}[]=[]
 let detailedBuildings=0,recessedBuildings=0,entrances=0,roofDetails=0,nests=0,extraStacks=64,rooflights=0,guards=0,shops=0
 for(const f of data.buildings){
  if(++done%14===0)yield
  const id=Number(f.id),height=buildingHeight(f.tags,f.points),bounds=roofBounds(f.points),modern=bounds.width>2.2||['industrial','warehouse','commercial'].includes(f.tags?.building??'')
  if(addStationCanopy(f,{roof:flatRoofs[0],metal,polygon,part})){detailedBuildings++;continue}
  if(addStationEntrance(f,height,station)){entrances++;detailedBuildings++;continue}
  if(addTennisCentre(f,height,architecture)){detailedBuildings++;continue}
  if(addCaledonianClockTower(f,height,architecture)){detailedBuildings++;continue}
  if(addRailDeck(f,architecture)||addLondonArchitecture(f,height,architecture)||addArtsLandmark(f,height,architecture)){detailedBuildings++;continue}
  if(addBarbicanArchitecture(f,height,{concrete,glass,roof:flatRoofs[0],dark:door,polygon,part})){detailedBuildings++;continue}
  if(addHighburyTerrace(f,{finishes:materials.highbury,glass,trim,dark:door,metal,roof:roofs[0],collect,
   part:(m,x,y,z,w,h,d,angle=0,detail=false)=>part(m,x,y,z,w,h,d,angle,detail?fine:instances)})){detailedBuildings++;yield;continue}
  const seed=houseSeed(id),palette=seed%brick.length,wall=brick[palette]
  const floors=Math.max(1,Math.min(7,Math.round(height/.30))),storey=height/floors
  // A single entrance and shaded windows on the small buildings in tennis
  // parks. Leave sheds, utility structures and open shelters alone.
  const pavilion=height>=.28&&height<.45&&bounds.width>=.3&&bounds.depth<=1.5&&!f.holes?.length
   &&['yes','retail','kiosk'].includes(f.tags?.building??'')&&nearCourt(bounds.x,bounds.z)
   &&data.parks.some(p=>containsPoint(bounds.x,bounds.z,p.points)&&!p.holes?.some(h=>containsPoint(bounds.x,bounds.z,h)))
  let entranceEdge=0,longest=0
  if(pavilion)for(let i=1;i<f.points.length;i++){
   const [x,z]=f.points[i],a=f.points[i-1],length=Math.hypot(x-a[0],z-a[1])
   if(length>longest){longest=length;entranceEdge=i}
  }
  // On regular low-rise walls the bays replace the extrusion sides. Keep the
  // original shell around courtyards, narrow sheds and oversized storeys.
  const recessed=!modern&&!f.holes?.length&&bounds.width>=.3&&bounds.depth<=12
   &&floors>=2&&storey>=.25&&storey<=.39&&bayCornersFit(f.points)
  if(recessed){polygon(f,wall,height+.012);recessedBuildings++}
  else polygon(f,wall,.012,height)
  const pitched=!modern&&!f.holes?.length&&f.tags?.['roof:shape']!=='flat'&&bounds.width>.3
  if(pitched){
   const eaves=height+.012,rise=Math.min(.3,bounds.width*.30)
   // One roof draw for all ordinary houses. Let the slate darken slightly
   // towards the eaves, even on the two sides of an irregular footprint.
   const roof=createFootprintRoof(f.points,bounds,eaves,rise),p=roof.getAttribute('position')
   const tone=slateTones[(seed>>>8)%slateTones.length],colors=new Float32Array(p.count*3)
   for(let i=0;i<p.count;i++){
    const shade=.81+.26*(p.getY(i)-eaves)/rise
    colors[i*3]=tone.r*shade;colors[i*3+1]=tone.g*shade;colors[i*3+2]=tone.b*shade
   }
   roof.setAttribute('color',new THREE.BufferAttribute(colors,3))
   collect(roofs[1],roof)
   collect(brick[palette],createFootprintGables(f.points,bounds,eaves,rise))
   // The Blender stack includes its cap and both pots, aligned to the ridge.
   const stacks=ridgeStackSites(f,bounds,extraStacks)
   extraStacks-=Math.max(0,stacks.length-1)
   const ridge=eaves+rise
   if(rooflights<48&&floors>=2&&(seed>>>13)%3===0){
    const site=rooflightSite(f,bounds,rise,stacks,seed>>>19)
    if(site){
     part(materials.rooflight.material,site.x,eaves+site.lift+.001,site.z,.1,.1,.1,bounds.angle,instances,site.tilt)
     rooflights++
    }
   }else if(floors>=2&&floors<=4&&(seed>>>13)%3===1){
    // In dense cells the first 24 sites can all be several streets from the court.
    // Prioritise close roofs without reordering the mapped buildings or other details.
    const candidates=nearCourt(bounds.x,bounds.z)?courtDormers:otherDormers
    if(candidates.length<dormerLimit)for(const site of dormerSites(f,bounds,rise,stacks,seed>>>19)){
     candidates.push(new THREE.Matrix4().makeRotationY(site.angle).scale(metre).setPosition(site.x,eaves+site.lift,site.z))
     if(candidates.length===dormerLimit)break
    }
   }
   // Reserve the remaining roof group for occasional residential arrays.
   // Project panel centres along the slope so the whole frame sits flush.
   if(pitchedArrays<5&&floors>=2&&(seed>>>13)%3===2&&(seed>>>20)%4===0&&
      ['house','terrace','residential','apartments'].includes(f.tags?.building??'')){
    const site=pitchedSolarSite(f,bounds,rise,stacks)
    if(site){
     const {x,z,tilt}=site,y=eaves+site.lift,a=bounds.angle,c=Math.cos(a),s=Math.sin(a)
     paintBox('#92a0a1',x,y+.007,z,.22,.012,.35,a,tilt)
     for(const u of [-.054,.054])for(const v of [-.086,.086]){
      const dx=u*Math.cos(tilt)
      paintBox('#304963',x+c*dx+s*v,y+.016+u*Math.sin(tilt),z-s*dx+c*v,.103,.006,.167,a,tilt)
     }
     pitchedArrays++
    }
   }
   for(const {x,z} of stacks)part(wall,x,ridge-.045,z,.1,.1,.1,bounds.angle,stacksByTint)
   // Fit a TV aerial between the pots of an existing stack. The tapered
   // crossbars follow the pitch direction, with the boom along the ridge.
   if(stacks.length&&floors>=2&&aerials<12&&(seed>>>17)%10===0){
    const {x,z}=stacks[0],a=bounds.angle,h=.17+.025*((seed>>>21)%4),top=ridge+.11+h
    paintBox('#485359',x,top-h/2,z,.008,h,.008,a)
    paintBox('#aebabb',x,top,z,.19,.007,.007,a)
    for(let j=0;j<5;j++){
     const u=(j-2)*.044
     paintBox('#c5ceca',x+Math.cos(a)*u,top+.006,z-Math.sin(a)*u,.006,.005,.125-j*.014,a)
    }
    aerials++
   }
  }else polygon(f,flatRoofs[1],height+.015,0,bounds,flatRoofTones[(seed>>>8)%flatRoofTones.length])
  if(pavilion&&addHighburyCounters(f,height,architecture)){detailedBuildings++;continue}
  const parapet=!pitched&&modern
  const cornice=parapet||(!modern&&(seed>>>11)%3===0)?stone:trim
  const signed=f.points.slice(1).reduce((sum,b,i)=>sum+f.points[i][0]*b[1]-b[0]*f.points[i][1],0),sign=signed>0?1:-1
  const frontage=shops<16&&!pavilion&&storey>=.275?shopWall(f,sign):0
  // Reuse the shopfront clearance check on a sample of residential walls.
  // Bound the street searches separately from the number of successful sites.
  const hasGuards=floors>=3&&(seed>>>9)%7===0
  let planters=0
  if(recessed&&!hasGuards&&windowBoxes<30&&frontsChecked<56&&(seed>>>16)%3===0&&f.tags?.building!=='yes'){
   frontsChecked++
   planters=shopWall(f,sign,'planter')
  }
  for(let i=1;i<f.points.length;i++){
   const a=f.points[i-1],b=f.points[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(!len)continue
   const nx=dz/len*sign,nz=-dx/len*sign,angle=-Math.atan2(dz,dx)
   const outward=angle+(sign>0?Math.PI:0)
   if(recessed&&len<.3)part(wall,(a[0]+b[0])/2,.012+height/2,(a[1]+b[1])/2,len,height,1,outward,solid)
   if(len<.22)continue
   part(cornice,(a[0]+b[0])/2+nx*.012,height+(parapet?.035:0),(a[1]+b[1])/2+nz*.012,len,parapet?.060:.035,.045,angle)
   part(stone,(a[0]+b[0])/2,.04,(a[1]+b[1])/2,len,.065,.025,angle)
   // These two source walls face Wigmore Street and the York Bridge courts.
   // Fit the shop into the last two bays on the street, or between the
   // veranda sections on the single-storey pavilion.
   const wigmore=id===-22326400&&len>4.5&&nz<-.9
   if(wigmore)architecture.insert('wigmore',a[0]+dx*.875,.012,a[1]+dz*.875,outward,len*.295,.94,1)
   if(id===26841454&&len>3.6&&nx>.9){
    const bays=[[0,.184,'veranda'],[.184,.416,'yorkShop'],[.416,.61,'veranda'],[.61,.804,'veranda'],[.804,1,'veranda']] as const
    for(const [from,to,model] of bays){
     const t=(from+to)/2
     architecture.insert(model,a[0]+dx*t,.012,a[1]+dz*t,outward,len*(to-from)/(model==='yorkShop' ? .82 : .6),.95,1)
    }
    continue
   }
   const shop=i===frontage
   if(shop){
    // Replace only this floor. Recessed masonry has no extrusion behind it.
    const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2,width=len-.07
    if(recessed)part(wall,x,.012+storey/2,z,len,storey,1,outward,solid)
    const pub=f.tags?.building==='pub',side=seed&1?1:-1
    const [finish,canvas]=pub?['#22473f','#d4b068']:[
     ['#34584c','#567d69'],['#733e38','#be5644'],['#374e60','#496a86'],['#765134','#d69744']
    ][(seed>>>8)%4]
    const paint=(colour:string,u:number,y:number,v:number,w:number,h:number,d:number)=>
     paintBox(colour,x+nz*u+nx*v,y,z-nx*u+nz*v,w,h,d,outward)
    const pane=(u:number,y:number,w:number,h:number)=>
     part(glass,x+nz*u+nx*.026,y,z-nx*u+nz*.026,w,h,1,outward,panes)
    paint(finish,0,.142,.013,width,.26,.024)
    const entry=side*(width/2-.079),display=width-.164
    pane(entry,.14,.088,.144)
    pane(-side*.06,.14,display,.144)
    paint('#d3b371',entry-side*.048,.12,.032,.006,.039,.01)
    paint(finish,0,.181,.031,width,.008,.01)
    const lights=Math.ceil(display/.18)
    for(let j=1;j<lights;j++)paint(finish,-side*.06+(j/lights-.5)*display,.14,.031,.008,.15,.01)
    paint(pub?canvas:'#efe5cf',0,.268,.027,width+.018,.01,.04)
    if(pub){
     paint(canvas,0,.223,.027,width,.006,.018)
     paint(finish,-side*.06,.069,.031,display+.02,.009,.022)
     // Double-sided gilt sign hanging above the pavement, opposite the door.
     if(pubSigns<4&&height>=.32){
      const u=-side*(width/2-.055)
      paint('#303b39',u,.308,.068,.009,.009,.136)
      for(const v of [.064,.114])paint('#303b39',u,.294,v,.005,.021,.005)
      paint('#c99d50',u,.253,.089,.014,.068,.086)
      paint(finish,u,.253,.089,.016,.056,.074)
      for(let j=-1;j<=1;j++)paint(canvas,u,.252,.089+.014*j,.018,j?.019:.031,.009)
      pubSigns++
     }
    }else{
     // A shallow striped blind falls away towards the pavement, clear of heads.
     const bands=2*Math.min(9,Math.ceil(width/.2))+1
     for(let j=0;j<bands;j++){
      const u=((j+.5)/bands-.5)*width
      paintBox(j%2?'#f1e6d0':canvas,x+nz*u+nx*.079,.244,z-nx*u+nz*.079,.112,.007,width/bands,outward-Math.PI/2,-.28)
     }
     paint(canvas,0,.218,.132,width,.024,.007)
     // Occasional produce displays under the blind. Keep the full door
     // approach free and stay inside the checked projection of the awning.
     if(marketStalls<6&&(seed>>>12)%3===0){
      const u=-side*.08,w=Math.min(.38,width-.196)
      paint('#815637',u,.047,.068,w,.077,.076)
      paint('#ce9962',u,.075,.108,w,.017,.008)
      const produce=['#ba4932','#e6ab41','#799c49']
      for(let j=0;j<3;j++){
       const centre=u+(j-1)*w/3
       paint('#bb8755',centre,.084,.068,w/3-.003,.018,.074)
       paint(produce[((seed>>>19)+j)%3],centre,.098,.068,w/3-.013,.018,.063)
      }
      marketStalls++
     }else if(flowerStands<2&&(seed>>>12)%3===1){
      // Painted crates and three bunches, inside the same clear frontage.
      const u=-side*.08,w=Math.min(.34,width-.196)
      paint('#315551',u,.037,.071,w,.054,.071)
      paint('#be995b',u,.058,.108,w,.008,.006)
      for(let j=-1;j<=1;j++){
       const centre=u+j*w/3,h=j===0?.044:.027
       paint('#8b9a98',centre,.083,.071,.053,.038,.05)
       paint('#537442',centre,.1+h/2,.071,.062,h,.058)
       paint(['#f2be51','#f1dfbc','#d76579'][1+side*j],centre,.103+h,.071,.065,.022,.059)
      }
      flowerStands++
     }
    }
    shops++
   }
   if(len<.3||(height<.45&&!pavilion))continue
   const columns=Math.max(1,Math.min(24,Math.floor(len/(modern?.55:.32)))),span=len/columns
   const w=pavilion?.143:recessed?span*bay.width:modern?Math.min(.32,span*.7):.102
   const h=pavilion?.109:recessed?storey*bay.height:modern?.17:.145
   // A shallow string course above the ground floor, clear of the door hood.
   if(!modern&&floors>=2&&storey>=.26&&columns>=2&&(seed>>>5)%4!==0)
    part(stone,(a[0]+b[0])/2+nx*.008,storey+.012,(a[1]+b[1])/2+nz*.008,len,.014,.023,angle)
   for(let col=0;col<columns;col++){
    const t=(col+.5)/columns,x=a[0]+dx*t,z=a[1]+dz*t
    const entrance=!shop&&(pavilion?i===entranceEdge&&col===0:!modern&&col%3===0)
    const group=Math.floor(col/3)
    const bayWall=group>0&&columns>=6&&((seed>>>(group+16))&1)?brick[palette^1]:wall
    for(let floor=shop?1:0;floor<floors;floor++){
     if(wigmore&&floor===0&&col>=columns-2)continue
     // An entrance replaces the ground-floor window, including its sill and bars.
     if(entrance&&floor===0){
      if(recessed)part(bayWall,x,.012+storey/2,z,span,storey,1,outward,solid)
      continue
     }
     if(recessed){
      const centre=.012+(floor+.5)*storey,y=centre+bay.offset*storey
      part(bayWall,x,centre,z,span,storey,1,outward,bays)
      // Slight overlap behind the returns prevents hairline gaps on tilted walls.
      part(glass,x-nx*bay.depth,y,z-nz*bay.depth,w+.001,h+.001,1,outward,panes)
      part(fineTrim,x-nx*(bay.depth-.001),y,z-nz*(bay.depth-.001),w,h,.1,outward,fine)
      // A projecting keystone in the centre of the splayed stone head.
      if(floor===0&&((seed>>>12)+group)%3===0)
       part(cornice,x+nx*.008,y+h*.553,z+nz*.008,.021,.024,.015,angle)
      // Short cast-iron window guards on selected first-floor sills. Use
      // the existing close-up metalwork batch, including the two returns.
      if(floor===1&&hasGuards&&columns>=2&&guards<48){
       const base=y-h*.51,reach=.014
       for(const side of [-1,1]){
        part(metal,x+nx*reach,base+.028+side*.022,z+nz*reach,w,.005,.005,angle,fine)
        part(metal,x+nx*reach/2+side*nz*w*.48,base+.05,z+nz*reach/2-side*nx*w*.48,.005,.005,reach,angle,fine)
       }
       for(const offset of [-.48,-.16,.16,.48])
        part(metal,x+nx*reach+offset*nz*w,base+.027,z+nz*reach-offset*nx*w,.004,.058,.004,angle,fine)
       guards++
      }
      // First-floor geraniums. The trough sits outside the stone sill, so
      // both the leaves and flower heads read from above the street.
      if(floor===1&&i===planters&&(columns===1||col%3===1)&&windowBoxes<30){
       const sill=y-h*.5,flower=['#e25440','#f1ab9b','#fff1cb','#a38acb'][(seed>>>6)%4]
       const boxPart=(tint:string,u:number,lift:number,v:number,width:number,tall:number,depth:number)=>
        paintBox(tint,x+nz*u+nx*v,sill+lift,z-nx*u+nz*v,width,tall,depth,outward)
       boxPart(seed&1?'#a25b41':'#365549',0,-.009,.020,w+.006,.023,.031)
       boxPart(seed&1?'#ce8559':'#537664',0,.002,.020,w+.011,.006,.035)
       for(const side of [-1,0,1]){
        const u=side*w*.34,lift=side===0?.019:.013
        boxPart(side===0?'#65803d':'#426237',u,lift,.025,w*.38,.023,.034)
        boxPart(flower,u+side*.004,lift+.013,.024+side*.006,.022,.016,.019)
       }
       windowBoxes++
      }
      continue
     }
     // On uncut shells, set the glass inside a projecting stone reveal.
     // Keep the surround and pane visible even when sash bars are culled.
     const y=(floor+.58)*height/floors,d=surround.depth
     part(surround.material,x,y,z,w,h,1,outward)
     part(glass,x+nx*d,y,z+nz*d,w+.001,h+.001,1,outward,panes)
     part(fineTrim,x+nx*(d+.001),y,z+nz*(d+.001),w,h,.1,outward,fine)
     if(pavilion){
      part(door,x+nx*.032,y+.076,z+nz*.032,w+.049,.012,.068,angle)
      part(trim,x+nx*.062,y+.064,z+nz*.062,w+.049,.013,.008,angle)
     }
    }
    if(entrance){
     doorTints.set(instances.get(door)?.length??0,doorColours[((seed>>>21)+group)%doorColours.length])
     part(door,x+nx*.025,.105,z+nz*.025,.085,.21,.021,outward)
     part(doorcase.material,x,0,z,.1,.1,.1,outward)
     // Paired clipped bays in terracotta. Reuse the cleared residential
     // frontage above, leaving the stone step and both jambs clear.
     if(i===planters&&plantedDoors<8){
      for(const side of [-1,1]){
       const px=x+nz*side*.106+nx*.067,pz=z-nx*side*.106+nz*.067
       paintBox('#a8593e',px,.036,pz,.043,.047,.043,outward)
       paintBox('#d28a63',px,.056,pz,.051,.012,.051,outward)
       paintBox('#584530',px,.076,pz,.009,.036,.009,outward)
       paintBox('#396438',px,.109,pz,.054,.048,.054,outward)
       paintBox('#799647',px,.139,pz,.04,.017,.04,outward)
      }
      plantedDoors++
     }
     // Rainwater pipes fall between neighbouring groups of three bays.
     if(col>0&&floors>=2)part(metal,a[0]+dx*col/columns+nx*.017,height/2,a[1]+dz*col/columns+nz*.017,.009,height-.03,.009,angle,fine)
    }
   }
  }
  if(!pitched&&roofDetails<24&&f.tags?.building!=='roof'&&f.tags?.building!=='train_station')for(const site of roofDetailSites(f)){
   if(roofDetails>=24)break
   // Do not put equipment on the lower roof of an overlapping mapped building.
   if(data.buildings.some(other=>other!==f&&buildingHeight(other.tags,other.points)>height+.05&&containsPoint(site.x,site.z,other.points)&&!other.holes?.some(h=>containsPoint(site.x,site.z,h))))continue
   const c=Math.cos(site.angle),s=Math.sin(site.angle),y=height+.02
   const onRoof=(colour:string,x:number,h:number,z:number,w:number,tall:number,d:number,tilt=0)=>
    paintBox(colour,site.x+c*x+s*z,y+h,site.z-s*x+c*z,w,tall,d,site.angle,tilt)
   // A pair of planted timber beds either side of a narrow gravel walk.
   // Stay within the equipment clearance disc and leave nests and solar arrays intact.
   if(modern&&height>=.5&&!site.nest&&(seed&3)===1&&['apartments','residential','office','commercial','yes'].includes(f.tags?.building??'')){
    onRoof('#c5b99c',0,.004,0,.58,.018,.57)
    const mix=houseSeed(id+Math.round(site.x*100))
    for(const side of [-1,1]){
     const x=side*.18
     onRoof('#976549',x,.034,0,.21,.044,.55)
     onRoof('#587248',x,.06,0,.187,.025,.525)
     for(const z of [-.17,.17])roofShrubs.push({x:site.x+c*x+s*z,y:y+.07,z:site.z-s*x+c*z,angle:site.angle,seed:houseSeed(mix+side*(z<0?1:2))})
     for(const offset of [-1,0,1])onRoof(offset===0?'#ffe4ad':mix&8?'#da795e':'#c29ac9',x+offset*.052,.087,offset===0?.035:-.03,.039,.036,.054)
    }
    // An open timber pergola straddles the middle of the path, with
    // posts inside the beds and clear of the shrubs at either end.
    if(roofPergolas<2&&(mix&1)){
     for(const side of [-1,1]){
      for(const end of [-1,1])onRoof('#805b41',side*.095,.15,end*.094,.014,.21,.014)
      onRoof('#ae7d54',side*.095,.255,0,.02,.02,.264)
     }
     for(let j=-2;j<=2;j++)onRoof('#dbb782',0,.271,j*.055,.266,.017,.016)
     onRoof('#557c42',-.098,.283,-.047,.068,.03,.166)
     onRoof('#81a151',-.06,.288,-.087,.088,.025,.073)
     roofPergolas++
    }
    roofDetails++;roofGardens++
    continue
   }
   // Some broad estate roofs carry illustrative solar panels in place of
   // another extractor pair. The whole array fits the same 4.3 m clear disc.
   if(modern&&height>=.5&&!site.nest&&!(seed&1)&&['apartments','residential','office','warehouse','industrial','yes'].includes(f.tags?.building??'')){
    for(const x of [-.18,0,.18]){
     onRoof('#5e6766',x,.011,0,.085,.032,.505)
     onRoof('#b2bcb5',x,.032,0,.16,.012,.56,-.17)
     for(const z of [-.207,-.069,.069,.207])
      onRoof('#37566b',x+.002,.042,z,.149,.007,.13,-.17)
    }
    roofDetails++
    continue
   }
   const piece=(m:THREE.Material,x:number,h:number,z:number,w:number,d:number,tall:number,pitch=0)=>part(m,site.x+c*x+s*z,y+h,site.z-s*x+c*z,w,tall,d,site.angle,instances,pitch)
   // Pair the extractor with a louvred housing, alternating ends by building.
   // Both use the original centres and clearance disc.
   for(const z of [-.14,.14]){
    if(Math.abs(id)%3===0){
     // Fold the tapered skirt into the cap's trim batch. The dark plinth
     // and the inset vent under the cap share the painted box instances.
     piece(metal,-.10,.008,z,.18,.18,.026)
     piece(metal,-.10,.102,z,.126,.126,.035)
     const skirt=new THREE.CylinderGeometry(.070,.082,.070,10,1,true),cap=new THREE.ConeGeometry(.115,.045,10)
     skirt.translate(-.10,.052,z);cap.translate(-.10,.14,z)
     for(const g of [skirt,cap]){g.rotateY(site.angle);g.translate(site.x,y,site.z);collect(trim,g)}
    }else if((z>0)===Boolean(seed&1)){
     piece(materials.extractor.material,-.10,-.005,z,.1,.1,.1)
    }else{piece(stone,-.10,.055,z,.19,.19,.10);piece(metal,-.10,.112,z,.21,.21,.015);for(const x of [-.155,-.10,-.045])piece(trim,x,.122,z,.012,.17,.006)}
   }
   // Raised rooflights reuse the box instances and keep the same roof clearance.
   piece(trim,.18,.025,0,.25,.40,.04)
   const pitch=Math.atan2(.04,.105),paneWidth=Math.hypot(.105,.04)
   for(const side of [-1,1]){
    const x=.18+side*.0525
    piece(glass,x,.07,0,paneWidth,.35,.012,-side*pitch)
    for(const z of [-.0875,.0875])piece(metal,x,.079,z,paneWidth,.012,.01,-side*pitch)
   }
   piece(trim,.18,.096,0,.014,.35,.012)
   if(site.nest&&nests<2){
    const x=site.x-c*.24-s*.23,z=site.z+s*.24-c*.23,g=new THREE.TorusGeometry(.052,.009,4,10);g.rotateX(Math.PI/2);g.translate(x,y+.016,z);collect(trunk,g)
    part(metal,x,y+.043,z,.045,.026,.067,site.angle);part(stone,x+s*.025,y+.064,z+c*.025,.026,.025,.025,site.angle);nests++
   }
   roofDetails++
  }
  detailedBuildings++
 }
 yield
 const londonDetails=addLondonStreetDetails(data,cellId,{bronze,stone,metal,trim,weatheringSteel,signs:streetSigns,part,collect})
 const crowns:THREE.Matrix4[]=[],crownTints:THREE.Color[]=[]
 let pilotTrees=0,courtsideTrees=0
 const parkTrunks:THREE.Matrix4[]=[]
 const fences=nearbyCourts.map(c=>({
  x:c.x,z:c.z,cos:Math.cos(c.rotation),sin:Math.sin(c.rotation),...boroughCourtDimensions(c),
 }))
 function tree(x:number,z:number,index:number,source=false,habit?:keyof typeof parkSizes){
  // Stable source IDs vary illustrative mature canopies without moving mapped
  // trunks or consuming the decorative planting stream. Keep three lobes.
  const seed=Math.abs(Math.sin(index*12.9898)*43758.5453)%1
  const pilot=source&&inHighburyPlanting(x,z)&&pilotTrees++<24
  const courtside=courtsideTrees<32&&nearCourt(x,z)
  if(courtside)courtsideTrees++
  let size=habit?parkSizes[habit][0]+seed*parkSizes[habit][1]:source?.78+seed*.38:.56+(index%7)*.045
  // Prune the illustrative trees beside the fence so a crown doesn't
  // hide the baseline in the oblique view. Keep each surveyed trunk.
  for(const f of fences){
   const dx=x-f.x,dz=z-f.z
   if(dx*dx+dz*dz>25)continue
   const across=Math.abs(dx*f.cos-dz*f.sin)-f.ow/20
   const along=Math.abs(dx*f.sin+dz*f.cos)-f.od/20
   const gap=Math.hypot(Math.max(0,across),Math.max(0,along))
   size=Math.min(size,.51+gap*.55)
  }
  // One hue per tree, so a canopy reads as a single plant. Vary the
  // silhouette independently from its colour without moving the trunk.
  const greens=habit==='fruit'?orchardColours:pilot?terraceColours:treeColours
  const colour=greens[Math.abs(index)%greens.length]
  const shape=Math.abs(Math.sin(index*8.73+7)*135.19)%1
  // Upright, rounded and spreading crowns along the avenues. The lower
  // lobes follow the limbs and the leader leans into the remaining space.
  const broadCrown=habit==='plane'||habit==='fruit'||habit==='walk'
  const upright=!broadCrown&&shape<.22,spreading=broadCrown||shape>.69
  const breadth=(source?.88+seed*.22:1)*(upright?.84:spreading?1.14:1.04)
  const forked=habit&&habit!=='walk'
  if(forked){
   parkTrunks.push(new THREE.Matrix4().makeRotationY(2.399-index)
    .scale(new THREE.Vector3(.47*size,.52*size,.47*size)).setPosition(x,0,z))
  }else{
   const diameter=habit==='walk'?.053:.039
   part(trunk,x,size*.38,z,diameter,size*.76,diameter,index*2.399)
  }
  // Above grass and the overview, below paths, water and playing surfaces.
  const spread=size*breadth*(courtside?1.75:source?1.36:1.18)
  part(materials.treeShade,x,-.002,z,spread,1,spread,0,caps)
  // Layered, offset lobes retain the softer established tree silhouette.
  for(let lobe=0;lobe<3;lobe++){
   const angle=lobe*2.399+index,leader=lobe===2
   const spread=(courtside?.24+seed*.07:source?.20+seed*.08:.15)*(leader?.46:1)*(upright?.68:spreading?1.13:1)
   // Keep the three permanent courtside forks. Elsewhere two lighter limbs
   // follow the lower lobes only when street-scale detail is visible.
   if(!forked&&(courtside||lobe<2)){
    const fork=size*(.25+shape*.06+lobe*.04),run=size*spread,rise=size*(.67+lobe*.09)-fork
    part(trunk,x+Math.cos(angle)*run/2,fork+rise/2,z+Math.sin(angle)*run/2,.022,Math.hypot(run,rise),.022,-angle,courtside?instances:fine,-Math.atan2(run,rise))
   }
   // Lower limbs spread, with a narrower leader above them. Break the
   // repeated round silhouette without adding more lobes or shadow proxies.
   const lean=Math.sin(angle*1.53+shape*7)
   const broad=(source?.92+seed*.32:1)*(.84+shape*.16)*(leader?.78+.18*shape:1)
   const tall=(source?1.15-seed*.29:1)*(1-shape*.19)*(leader?1.08:.88+.11*lean)*(upright?1.14:1)
   const lift=.78+lobe*(source?.085:.11)+(leader?(upright?.135:spreading?-.068:.024):.078*lean)
   transform.position.set(x+Math.cos(angle)*size*spread,size*lift,z+Math.sin(angle)*size*spread)
   transform.scale.set(size*.38*breadth*broad,size*.46*tall,size*.38*breadth*(source?1.12-seed*.18:1))
   transform.rotation.set(.12*lean,index*2.399+lobe*1.79,.18*Math.sin(angle));transform.updateMatrix();crowns.push(transform.matrix.clone())
   const tint=new THREE.Color(colour).multiplyScalar(.74+lobe*.20+seed*.10)
   if(lobe===2)tint.lerp(newGrowth,courtside?.16:.125)
   crownTints.push(tint)
  }
 }
 // The source may put a trunk under a roof in this cell or the next.
 const trees=data.trees.filter(f=>!treesInsideBuildings.has(Number(f.id)))
 trees.forEach(f=>tree(f.points[0][0],f.points[0][1],Number(f.id),true))
 // Additional planting is decorative and stays within the mapped park perimeter,
 // outside footprints/courts/paths; no invented streets or park shapes.
 let planted=0
 for(const park of data.parks)for(let i=1;i<park.points.length&&planted<180;i++){
  const a=park.points[i-1],b=park.points[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len>100)continue
  for(let d=.7;d<len;d+=1.25){const x=a[0]+(b[0]-a[0])*d/len,z=a[1]+(b[1]-a[1])*d/len
   if(boroughCourts.some(c=>Math.hypot(c.x-x,c.z-z)<Math.max(c.width,c.depth))||data.trees.some(f=>Math.hypot(f.points[0][0]-x,f.points[0][1]-z)<.7)||data.buildings.some(f=>containsPoint(x,z,f.points)))continue
   tree(x,z,planted++);
  }
 }
 // OSM records only some of the mature trees along park walks. Own index range,
 // so the established perimeter planting above keeps its positions and look.
 const avenue=avenueTreeSites(data)
 // Keep the northern courts at their existing draw and triangle counts.
 // These walk sites already clear the mapped tennis enclosures.
 const northFields=data.parks.find(p=>p.id===-187941210)
 avenue.forEach(({x,z},i)=>tree(x,z,200000+i,true,northFields&&containsPoint(x,z,northFields.points)?'walk':undefined))
 // These sites were checked against the full map at bake time. Reuse the
 // three moving crown lobes, ground shade and shadow proxies of mapped trees.
 const gardensByCell:Record<string,Record<string,number[][]>>=parkSites
 const park=cellId?gardensByCell[cellId]??{}:{}
 let parkTrees=0
 for(const habit of ['plane','wood','fruit'] as const){
  for(const [x,z,angle] of park[habit]??[]){
   tree(x,z,300000+Math.round(angle*10000),true,habit)
   parkTrees++
  }
 }
 // The verges have less space than park walks. One compact crown per
 // street tree uses the same wind, trunk, shade and shadow-proxy batches.
 const streetTrees=cellId?(streetTreeSites as Record<string,number[][]>)[cellId]??[]:[]
 for(const [x,z] of streetTrees){
  const seed=houseSeed(Math.round(x*100)*65536+Math.round(z*100))
  const radius=.26+(seed%5)*.01,height=.55+((seed>>>8)%8)*.02,angle=(seed%360)*Math.PI/180
  part(trunk,x,height/2,z,.024,height,.024,angle)
  part(materials.treeShade,x,-.002,z,radius*4,1,radius*4,0,caps)
  crowns.push(new THREE.Matrix4().makeRotationY(angle).scale(new THREE.Vector3(radius,height*.64,radius)).setPosition(x,height,z))
  crownTints.push(new THREE.Color(treeColours[(seed>>>16)%treeColours.length]).lerp(newGrowth,.1))
 }
 yield
 const borders=cellId?(borderSites as Record<string,number[][]>)[cellId]??[]:[]
 // Vary neighbouring lawns and clipped hedges in one grass batch.
 const plots=cellId?(lawnSites as Record<string,number[][]>)[cellId]??[]:[]
 const fronts=cellId?(frontageSites as Record<string,number[][]>)[cellId]??[]:[]
 const yards=cellId?(courtyardSites as Record<string,number[][]>)[cellId]??[]:[]
 const walls=new Map<THREE.Material,THREE.Matrix4[]>()
 const wallTints:THREE.Color[]=[]
 const tables:THREE.Matrix4[]=[],tableColours:THREE.Color[]=[]
 const gardenLeaves:THREE.Matrix4[]=[],gardenShadows:THREE.Matrix4[]=[],shrubTints:THREE.Color[]=[]
 let frontPlanting=0,courtyardPlanting=0,borderPlanting=0
 function plantShrub(x:number,base:number,z:number,r:number,angle:number,seed:number){
  const habit=shrubHabits[seed%shrubHabits.length],height=r*habit.height
  transform.position.set(x,base+.68*height,z)
  transform.scale.set(r*habit.width,height,r*habit.width*(.76+.22*((seed>>>8)%7)/6))
  transform.rotation.set(0,angle+seed%11,0);transform.updateMatrix()
  gardenLeaves.push(transform.matrix.clone())
  shrubTints.push(habit.tint)
 }
 const lawnTints:THREE.Color[]=[]
 const gardens=cellId?(gardenSites as Record<string,number[][]>)[cellId]??[]:[]
 let dryingLines=0,greenhouses=0
 if(plots.length||fronts.length||yards.length){
  const houses=new Map(data.buildings.map(f=>[f.id,f]))
  const greens=['#f0ede2','#e6ece1','#fbf4e6','#eeeffd'].map(hex=>new THREE.Color(hex).multiplyScalar(1.19))
  const hedges=['#91a58c','#b1b792','#91afb1','#aeb692'].map(hex=>new THREE.Color(hex))
  const wallTones=['#ffffff','#dfdbd4','#fcf0e8','#edeffc'].map(hex=>new THREE.Color(hex))
  for(const [id,edge,depth,omitHedges] of plots){
   const house=houses.get(id),lawn=house&&terraceLawn(house,edge,depth)
   if(!house||!lawn)continue
   const {x:cx,z:cz,width,nx,nz,angle,depth:run}=lawn
   part(finishes.grass,cx,-.011,cz,width,.01,run,angle)
   // Some source footprints have negative IDs. Keep the signed lookup above.
   lawnTints.push(greens[Math.abs(id)%greens.length])
   if(id%3!==0){
    const patio=.16+(id%5)*.025
    part(paving,cx-nx*(run-patio)/2,-.006,cz-nz*(run-patio)/2,width-.14,.004,patio,angle)
    // A 0.8 x 1.8 m table set fits on the paving opposite the door.
    // Keep a 1.4 m exit lane and leave small or planted patios empty.
    if(tables.length<10&&patio>=.18&&run>patio+.08){
     const entry=frontGarden(house,edge,depth)!.entry
     const u=(entry>0?-1:1)*(width/2-.123),v=(patio-run)/2
     const x=cx+nz*u+nx*v,z=cz-nx*u+nz*v
     if(Math.abs(u-entry)>=.11&&!gardens.some(([gx,gz])=>Math.hypot(x-gx,z-gz)<.46)
        &&!trees.some(t=>Math.hypot(x-t.points[0][0],z-t.points[0][1])<.17)){
      tables.push(new THREE.Matrix4().makeRotationY(angle).scale(new THREE.Vector3(.1,.1,.1)).setPosition(x,-.004,z))
      tableColours.push(tableTints[(houseSeed(id)>>>12)%tableTints.length])
     }
    }
   }
   if(omitHedges)continue
   const side=width/2-.025,seed=houseSeed(id),hedge=hedges[(seed>>>8)%hedges.length]
   // Plant short borders beside some rear boundaries. Keep the house end
   // free for the patio and leave the rear return unobstructed.
   if(run>.94&&(seed>>>15)%5<2){
    const start=.22+(run-.87)*((seed>>>5)%11)/10
    for(let i=0;i<2;i++){
     const r=i===0?.105:.083,u=width/2-.065-r
     const v=run/2-start-i*.146,x=cx+nx*v+nz*u,z=cz+nz*v-nx*u
     if(gardens.some(([gx,gz])=>Math.hypot(x-gx,z-gz)<.46)||
        trees.some(t=>Math.hypot(x-t.points[0][0],z-t.points[0][1])<.19))continue
     plantShrub(x,-.006,z,r,angle,houseSeed(seed+i))
     part(materials.treeShade,x,-.002,z,r*2.6,1,r*2.6,0,caps)
     borderPlanting++
    }
   }else if(dryingLines<3&&run>.84&&width>.46&&(seed>>>7)%3===0){
    // Peg a few shirts and towels across open rear gardens, beyond the patio.
    const x=cx+nx*.06,z=cz+nz*.06
    if(!gardens.some(([gx,gz])=>Math.hypot(x-gx,z-gz)<.56)&&
       !trees.some(t=>Math.hypot(x-t.points[0][0],z-t.points[0][1])<.36)){
     const peg=(colour:string,u:number,y:number,w:number,h:number,d:number,tilt=0)=>
      paintBox(colour,x+nz*u,y,z-nx*u,w,h,d,angle,tilt)
     for(const side of [-1,1]){
      peg('#886c48',side*.14,.087,.009,.184,.009)
      peg('#514737',side*.07,.162,.142,.003,.003,side*.09)
     }
     peg('#faf2df',-.089,.126,.068,.081,.006,-.09)
     const cotton=['#e68d74','#78b5c3','#edbc66'][(seed>>>11)%3]
     peg(cotton,0,.129,.05,.058,.008)
     peg(cotton,0,.148,.079,.018,.009)
     peg('#92aecb',.086,.117,.058,.098,.006,.09)
     peg('#f9f3dd',.089,.081,.058,.009,.007,.09)
     dryingLines++
    }
   }else if(greenhouses<2&&run>.9&&width>.48&&(seed>>>16)%3===1){
    // Small glazed houses at the far end of open lawns. Leave the patio,
    // hedge and existing trees clear, using the shared furniture batch.
    const x=cx+nx*(run/2-.24),z=cz+nz*(run/2-.24)
    if(!gardens.some(([gx,gz])=>Math.hypot(x-gx,z-gz)<.56)&&
       !trees.some(t=>Math.hypot(x-t.points[0][0],z-t.points[0][1])<.36)){
     const frame=(colour:string,u:number,y:number,v:number,w:number,h:number,d:number,tilt=0)=>
      paintBox(colour,x+nz*u+nx*v,y,z-nx*u+nz*v,w,h,d,angle,tilt)
     const trim='#e0ddbd'
     frame('#568580',0,.068,0,.18,.14,.245)
     frame('#97624d',0,.009,0,.188,.03,.252)
     for(const side of [-1,1]){
      frame('#99babc',side*.048,.164,0,.109,.009,.266,-side*.47)
      for(const v of [-.048,.048])frame(trim,side*.091,.079,v,.007,.12,.008)
      frame(trim,side*.04,.071,-.124,.007,.136,.007)
     }
     frame(trim,0,.19,0,.012,.013,.27)
     frame(trim,0,.138,-.124,.087,.008,.007)
     greenhouses++
    }
   }
   if(id%4===0){
    part(masonry,cx+nz*side,-.006,cz-nx*side,.1,.115,run-.12,angle,walls)
    wallTints.push(wallTones[seed%wallTones.length])
   }else{
    const height=.065+(seed%5)*.011
    part(finishes.grass,cx+nz*side,height/2-.006,cz-nx*side,.05,height,run-.12,angle)
    lawnTints.push(hedge)
   }
   if(id%3===0){
    part(finishes.grass,cx+nx*(run/2-.03),.034,cz+nz*(run/2-.03),width,.08,.06,angle)
    lawnTints.push(hedge)
   }else if((seed>>>6)%2===0){
    // A short return across the rear, leaving a metre-wide path on one side.
    const v=run/2-.03
    part(masonry,cx+nx*v+nz*.05,-.006,cz+nz*v-nx*.05,.1,.11,width-.10,angle+Math.PI/2,walls)
    wallTints.push(wallTones[seed%wallTones.length])
   }
  }
  yield
  // Each front path lines up with the first door and passes through a gap
  // in the boundary wall. Keep every instance within the checked plot.
  for(const [id,edge,depth] of fronts){
   const house=houses.get(id),plot=house&&frontGarden(house,edge,depth)
   if(!plot)continue
   const {x,z,width,nx,nz,angle,entry,path}=plot
   const seed=houseSeed(id),tone=wallTones[seed%wallTones.length]
   part(finishes.grass,x,-.011,z,width,.01,depth,angle)
   lawnTints.push(greens[Math.abs(id)%greens.length])
   part(paving,x+nz*entry,-.006,z-nx*entry,path,.004,depth,angle)
   if(path>.2){
    // Pale stone edging along the wider paved drives.
    for(const side of [-1,1]){
     const u=entry+side*(path/2-.009)
     part(stone,x+nz*u,-.003,z-nx*u,.018,.004,depth,angle)
    }
   }
   for(const side of [-1,1]){
    const gap=entry+side*path/2,span=width/2-side*gap
    if(span<.065)continue
    const u=gap+side*span/2,v=depth/2-.022
    const pier=gap+side*.02
    // Keep a full pier at the gate. Fit whole iron panels between its
    // outside face and the plot edge, seated just inside the coping.
    const length=span-.04,railed=length>=.10&&(seed>>>4)%3!==0
    const scale=railed?.055:.1
    part(masonry,x+nz*u+nx*v,-.006,z-nx*u+nz*v,.1,scale,span,angle+Math.PI/2,walls)
    part(masonry,x+nz*pier+nx*v,-.006,z-nx*pier+nz*v,.14,.13,.04,angle+Math.PI/2,walls)
    wallTints.push(tone,tone)
    if(railed){
     const panels=Math.round(length/.11),pitch=length/panels
     for(let i=0;i<panels;i++){
      const centre=gap+side*(.04+(i+.5)*pitch)
      part(materials.iron.material,x+nz*centre+nx*v,-.006+.78*scale,z-nx*centre+nz*v,.1,.1,pitch,angle+Math.PI/2,fine)
     }
    }
    if(span<.14)continue
    // Vary the two beds independently while leaving the entrance clear.
    const growth=Math.abs(Math.sin(id*1.71+side*2.7))
    const radius=Math.min(span*.42,(depth-.05)*.44,.1)*(.7+growth*.3)
    const along=u+side*(span*.42-radius),back=v-.024-radius
    plantShrub(x+nz*along+nx*back,-.006,z-nx*along+nz*back,radius,angle,houseSeed(seed+side))
    frontPlanting++
   }
  }
  yield
  // The checked rectangle includes both beds, the seat and an uninterrupted
  // paved walk along the facade. Reuse the street and garden instance batches.
  for(const [id,edge,depth,limit] of yards){
   const house=houses.get(id),plot=house&&courtyard(house,edge,depth,limit)
   if(!plot)continue
   const {x,z,nx,nz,width,angle}=plot
   const bed=(width-.32)*.5,run=depth-.24,treeSide=id%2?1:-1
   part(paving,x,-.006,z,width,.01,depth,angle)
   for(const side of [-1,1]){
    const u=side*(width/2-bed/2-.025),v=.08
    const cx=x+nz*u+nx*v,cz=z-nx*u+nz*v
    part(stone,cx,.012,cz,bed,.032,run,angle)
    part(finishes.grass,cx,.028,cz,bed-.035,.008,run-.035,angle)
    lawnTints.push(greens[Math.abs(id+side)%greens.length])
    if(side===treeSide){
     const r=Math.min(.18,bed*.35,run*.35)
     part(trunk,cx,.16,cz,.022,.28,.022)
     transform.position.set(cx,.30,cz)
     transform.scale.set(r,.205,r)
     transform.rotation.set(0,angle+id%7,0);transform.updateMatrix()
     crowns.push(transform.matrix.clone())
     crownTints.push(new THREE.Color(treeColours[Math.abs(id)%treeColours.length]))
    }else{
     // Sit alongside the bed facing into the open central path.
     const seat=side*.084
     benchMatrices.push(new THREE.Matrix4().makeRotationY(angle+(side<0?Math.PI:0))
      .scale(new THREE.Vector3(.1,.1,.1)).setPosition(x+nz*seat+nx*v,0,z-nx*seat+nz*v))
    }
    // A low group of shrubs at the outer edge of the bed leaves the trunk clear.
    const count=Math.min(5,Math.max(1,Math.floor(bed/.18)))
    for(let i=0;i<count;i++){
     const offset=bed*((i+.5)/count-.5)
     const radius=Math.min(.089,bed/count*.41)*(.84+.16*Math.sin(id+i))
     plantShrub(cx+nz*offset+nx*(run/2-.105),.032,cz-nx*offset+nz*(run/2-.105),radius,angle,houseSeed(id+side*(i+1)))
     courtyardPlanting++
    }
   }
  }
 }
 // Low, uneven thickets use the leafy crown mesh and its proxy. Keep the
 // colours close within each bank, with less height towards the edges.
 const scrub=cellId===canonburyRail.cell?[...park.scrub??[],...addCanonburyVerge(data.railways,architecture)]:park.scrub??[]
 for(const [x,z,angle] of scrub){
  const seed=houseSeed(Math.round(angle*10000))
  const r=(park.wood?.274:.20)*(.71+(seed%30)*.01)
  const height=r*(.43+.33*Math.sin(3*angle)**2)
  transform.position.set(x,height*.47,z)
  transform.scale.set(r,height,r*.78)
  transform.rotation.set(.12,angle,.11)
  transform.updateMatrix()
  crowns.push(transform.matrix.clone())
  crownTints.push(new THREE.Color(treeColours[seed%treeColours.length]).multiplyScalar(.82+.27*Math.cos(angle*7)))
  part(materials.treeShade,x,-.002,z,r*4.5,1,r*3.7,angle,caps)
 }
 // Keep garden planting lower than mature park trees. Three simple leaf
 // masses per cluster share the wind material and a single instanced draw.
 for(const [x,z] of gardens){
  const seed=Math.abs(Math.sin(x*12.9898+z*78.233)*43758.5453)%1
  const tall=seed>.32,angle=seed*37,dx=.17*Math.cos(angle),dz=.17*Math.sin(angle)
  const height=tall?.29+seed*.20:.10+seed*.15
  if(tall)part(trunk,x,height*.5,z,.023,height,.023)
  part(materials.treeShade,x,-.002,z,.84,1,.84,0,caps)
  for(const side of [0,-1,1]){
   const r=side===0?.21+seed*.045:.14+seed*.035
   transform.position.set(x+side*dx,side===-1?.09:side===1?height*.81:height,z+side*dz)
   // Keep upper lobes of the same tree in one colour family.
   const mix=houseSeed(Math.floor(seed*1e6)+(tall&&side===1?0:side)),habit=shrubHabits[mix%shrubHabits.length]
   transform.scale.set(r*habit.width,r*(tall&&side!==-1?1.18:.86)*(.68+.32*habit.height),r*.92)
   transform.rotation.set(0,angle+side,0);transform.updateMatrix()
   const leaf=transform.matrix.clone()
   gardenLeaves.push(leaf)
   shrubTints.push(habit.tint)
   if(tall&&side===0)gardenShadows.push(leaf)
  }
 }
 yield
 const owned:THREE.BufferGeometry[]=[]
 for(const [material,parts] of batches){const g=mergeGeometries(parts);parts.forEach(p=>p.dispose());if(g){const mesh=new THREE.Mesh(g,material);mesh.name=material===materials.detailPaint?'London landmark clocks':material===stopRed?'London station roundels':material===bronze?'London bronze sculpture':material===weatheringSteel?'London weathering steel sculpture':(material===londonBrick||material===stationBrick)?'London landmark masonry':(material===londonRoof||material===terracotta)?'London landmark roofs':material===liftRed?'Standard red lift':material===concrete?'Barbican concrete':material===trim?'Caledonian Tower stonework':(brick.includes(material as THREE.MeshStandardMaterial)||materials.highbury.walls.includes(material as THREE.MeshStandardMaterial))?'Borough mapped walls':[...roofs,...flatRoofs].includes(material as THREE.MeshStandardMaterial)?'Borough footprint roofs':'Borough mapped ground';mesh.castShadow=material===bronze||material===weatheringSteel||material===stationBrick||material===londonBrick||material===londonRoof||material===terracotta||material===liftRed||material===concrete||material===trim||brick.includes(material as THREE.MeshStandardMaterial)||materials.highbury.walls.includes(material as THREE.MeshStandardMaterial)||[...roofs,...flatRoofs].includes(material as THREE.MeshStandardMaterial);mesh.receiveShadow=true;root.add(mesh);owned.push(g)}}
 function batch(geometry:THREE.BufferGeometry,material:THREE.Material,matrices:THREE.Matrix4[],shadows=false){if(!matrices.length)return;const mesh=new THREE.InstancedMesh(geometry,material,matrices.length);matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.castShadow=shadows;mesh.receiveShadow=true;mesh.computeBoundingSphere();root.add(mesh);return mesh}
 yield
 batch(materials.bench.geometry,materials.bench.material,benchMatrices)
 for(const [name,matrices] of canalSites(data.water)){
  const geometry=materials.canalDetails[name]
  const paint=geometry.hasAttribute('stationLight')?materials.stationFront.material:materials.detailPaint
  const mesh=batch(geometry,paint,matrices,true)
  if(mesh)mesh.name=geometry.name
 }
 for(const name of ['trunk','lamp','rail','meadow','flowers','bed','pergola'] as const){
  const geometry=materials.parkDetails[name]
  const matrices=name==='trunk'?parkTrunks:(park[name]??[]).map(([x,z,angle])=>{
   const scale=name==='meadow'?new THREE.Vector3(.08+.02*Math.sin(x),.10+.04*Math.cos(z),.085+.015*Math.sin(angle)):metre
   return new THREE.Matrix4().makeRotationY(angle).scale(scale).setPosition(x,-.004,z)
  })
  // The narrow green around Maria Fidelis has no room for the perimeter
  // trees. Low illustrative borders leave the central bench and corners open.
  const schoolGreen=name==='flowers'&&data.parks.find(p=>p.id===1022714331)
  if(schoolGreen){
   const court=nearbyCourts.find(c=>c.id===1423690318)
   if(court){
    // A shallow stone edge defines the surveyed lawn against the soft
    // overview texture beneath it. Use the existing kerb batch.
    for(let i=1;i<schoolGreen.points.length;i++){
     const [x,z]=schoolGreen.points[i-1],[u,v]=schoolGreen.points[i]
     part(kerb.material,(x+u)/2,-.004,(z+v)/2,Math.hypot(u-x,v-z),.055,.1,-Math.atan2(v-z,u-x))
    }
    const local=new THREE.Matrix4().makeRotationY(court.rotation).setPosition(court.x,-.004,court.z)
    for(const side of [-1,1])for(const end of [-1,1])for(const z of [.67,1.21]){
     matrices.push(new THREE.Matrix4().makeRotationY(side*end*Math.PI/2)
      .scale(new THREE.Vector3(.09,z<1?.069:.058,.058)).setPosition(side*.95,0,end*z).premultiply(local))
    }
   }
  }
  const mesh=batch(geometry,name==='lamp'?materials.stationFront.material:materials.detailPaint,matrices,name!=='meadow')
  if(mesh)mesh.name=geometry.name
 }
 const beds=borders.map(([x,z,angle])=>new THREE.Matrix4().makeRotationY(angle).scale(metre).setPosition(x,-.004,z))
 const dormers=courtDormers.concat(otherDormers.slice(0,dormerLimit-courtDormers.length))
 for(const [geometry,matrices] of [[materials.dormer,dormers],[materials.flowers,beds]] as const){
  const mesh=batch(geometry,materials.detailPaint,matrices)
  if(mesh)mesh.name=geometry.name
 }
 for(const [g,matrices] of landmarkInserts){
  let lit:THREE.Matrix4[]=[],unlit=matrices
  const {portal,marketClock,chapelPorch,rose,loadingDoor,fanlight,theatreDoors,projection,
   bookingHall,hallRoof,lanternRoof,signCase,tennisRoof,gymBay,tennisSign,hutWindow,wigmore,yorkShop,veranda}=materials.landmarkDetails
  // The roof lights share a single hall. Treating each section as a separate
  // room produces stripes across the glass at night.
  if([portal,marketClock,chapelPorch,rose,loadingDoor,fanlight,theatreDoors,projection,
   bookingHall,hallRoof,lanternRoof,signCase,tennisRoof,gymBay,tennisSign,hutWindow,wigmore,yorkShop,veranda].includes(g)){
   lit=matrices;unlit=[]
  }else if(g.hasAttribute('stationLight')){
   // Stable room occupancy through camera moves, pause and cell reloads.
   unlit=[]
   for(const matrix of matrices){
    const e=matrix.elements
    const occupied=Math.sin(e[12]*41+e[13]*17+e[14]*79)>.3
    if(occupied)lit.push(matrix)
    else unlit.push(matrix)
   }
  }
  const lights=batch(g,materials.stationFront.material,lit,true)
  if(lights)lights.name=unlit.length?g.name+' · lit':g.name
  const mesh=batch(g,materials.detailPaint,unlit,true)
  if(mesh)mesh.name=g.name
 }
 const flags=batch(materials.busStop.geometry,materials.busStop.material,stops.map(stop=>
  new THREE.Matrix4().makeRotationY(stop.heading).setPosition(stop.x,0,stop.z)))
 if(flags)flags.name='London bus stop flags'
 const patioSets=batch(materials.gardenTable.geometry,materials.gardenTable.material,tables,true)
 tableColours.forEach((tint,i)=>patioSets?.setColorAt(i,tint))
 // Share one draw per shape across finishes that differ only by colour.
 function tintedBatch(geometry:THREE.BufferGeometry,parts:typeof instances,cast:boolean,finish=masonry){
  const mesh=batch(geometry,finish,Array.from(parts.values()).flat(),cast)
  if(!mesh)return
  let i=0
  for(const [material,matrices] of parts)for(let j=0;j<matrices.length;j++){
   mesh.setColorAt(i++,material===materials.paint?paintTints[j]:(material as THREE.MeshStandardMaterial).color)
  }
  return mesh
 }
 tintedBatch(bay.geometry,bays,true)
 tintedBatch(plane,solid,true)
 tintedBatch(materials.pots.geometry,stacksByTint,false,materials.pots.material)
 const gardenWalls=batch(materials.gardenWall,masonry,walls.get(masonry)??[],true)
 wallTints.forEach((tint,i)=>gardenWalls?.setColorAt(i,tint))
 batch(plane,glass,panes.get(glass)??[])
 yield
 // Keep separate visibility for fine metalwork and trim, but batch their
 // plain boxes together just as we do for permanent street furniture.
 function paintedBoxes(source:typeof instances){
  const painted=new Map<THREE.Material,THREE.Matrix4[]>()
  // Fine railings use the plain door base colour. Only full-size door
  // leaves have individual tints and the panel shader.
  const colours=[trim,stone,metal,white,stopRed,source===fine?door:materials.paint]
  for(const material of colours){
   const parts=source.get(material)
   if(parts){painted.set(material,parts);source.delete(material)}
  }
  // Fine rails and pipes stay upright and cast no shadows. Their
  // undersides face away from the overhead orthographic camera.
  return tintedBatch(source===fine?materials.slab:box,painted,false,materials.paint)
 }
 // Put the daylight visitors last so dusk only shortens the existing draw.
 const permanent=paintTints.length
 for(const green of data.parks)addParkPicnics(green.id,paintBox)
 for(const seat of readerSeats)addBenchReader(seat,paintBox)
 const painted=paintedBoxes(instances),dayCount=painted?.count??0
 const daylightParts=paintTints.length-permanent
 yield
 const shapes=new Map<THREE.Material,THREE.BufferGeometry>([
  [road,materials.slab],[parkPath,materials.slab],[paving,materials.slab],
  [finishes.grass,materials.slab],[materials.railBallast,materials.slab],
  [materials.extractor.material,materials.extractor.geometry],
  [materials.rooflight.material,materials.rooflight.geometry],[materials.iron.material,materials.iron.geometry],
  [kerb.material,kerb.geometry],[materials.stationFront.material,materials.stationFront.geometry],
  [doorcase.material,doorcase.geometry],[trunk,stem],[fineTrim,materials.windowFrame],[surround.material,surround.geometry],
 ])
 for(const [material,matrices] of instances){
  const mesh=batch(shapes.get(material)??box,material,matrices,material===trunk)
  if(material===door)doorTints.forEach((tint,i)=>mesh?.setColorAt(i,tint))
  if(material===finishes.grass)lawnTints.forEach((tint,i)=>mesh?.setColorAt(i,tint))
  yield
 }
 // Sills and glazing bars are thinner than a pixel until you are close; drawing them
 // at map scale is most of the scene's triangles for nothing you can see.
 const fineMeshes:THREE.InstancedMesh[]=[]
 const finePaint=paintedBoxes(fine)
 if(finePaint)fineMeshes.push(finePaint)
 for(const [material,matrices] of fine){const mesh=batch(shapes.get(material)??box,material,matrices);if(mesh)fineMeshes.push(mesh);yield}
 for(const [material,matrices] of caps)batch(circle,material,matrices)
 const leaves=batch(finishes.foliageGeometry,finishes.foliage,crowns)
 crownTints.forEach((tint,i)=>leaves?.setColorAt(i,tint))
 if(leaves?.boundingSphere)leaves.boundingSphere.radius+=.05
 for(const p of roofShrubs)plantShrub(p.x,p.y,p.z,.082,p.angle,p.seed)
 const shrubs=batch(finishes.shrubGeometry,finishes.foliage,gardenLeaves)
 if(shrubs){
  shrubTints.forEach((tint,i)=>shrubs.setColorAt(i,tint))
  if(shrubs.boundingSphere)shrubs.boundingSphere.radius+=.07
 }
 const proxies=batch(finishes.foliageShadowGeometry,finishes.foliageShadowProxy,crowns.concat(gardenShadows),true);if(proxies){if(proxies.boundingSphere)proxies.boundingSphere.radius+=.05;proxies.layers.set(SHADOW_PROXY_LAYER);proxies.customDepthMaterial=finishes.foliageShadowDepth}
 yield
 const life=createBoroughLife(data,materials.lifeAssets,traffic,park.lamp);root.add(life.root)
 const decorativePlanting=planted+parkTrees+scrub.length+streetTrees.length
 root.userData.coverage={londonDetails,buildings:detailedBuildings,recessedBuildings,stationEntrances:entrances,illustrativeRoofDetails:roofDetails,illustrativeNests:nests,aerials,pubSigns,marketStalls,flowerStands,trees:trees.length,decorativePlanting,parkTrees,avenuePlanting:avenue.length,gardenPlanting:gardens.length,frontPlanting,borderPlanting,
  courtyards:yards.length,courtyardPlanting,windowBoxes,plantedDoors,roofGardens,roofPergolas,pitchedArrays,workVans,parklets,convertibles,dryingLines,greenhouses,readers:readerSeats.length,illustrativeBenches:benchMatrices.length,illustrativeParkedCars:parked.length-parklets,gardenTables:tables.length,recordedBusStops:stops.length}
 function setNight(value:boolean){
  life.setNight(value)
  if(painted)painted.count=value?dayCount-daylightParts:dayCount
 }
 return {root,life,readerSeats,setNight,setFineDetail(show:boolean){for(const mesh of fineMeshes)mesh.visible=show},destinationAt:(x:number,z:number,park:boolean)=>destinationFeature(data,x,z,park),dispose(){life.dispose();owned.forEach(g=>g.dispose());root.traverse(o=>{if(o instanceof THREE.InstancedMesh)o.dispose()})}}
}
