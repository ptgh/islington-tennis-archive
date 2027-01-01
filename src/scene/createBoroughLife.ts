import {createStreetlightSpill} from './streetLighting.ts'
import {createMapStreetlight,createMapTrain,createNarrowboat} from './mapFurniture.ts'
import {responderKind,type ResponderKind} from './boroughResponders.ts'
import * as THREE from 'three'
import {sampleRoadRun} from './connectedRoadRuns.ts'
import {picnicSites} from './parkPicnics.ts'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { lifePaths, lifePose, roadFootprint, roadLifePose, inPolygon, type LifeRoute } from './boroughLifePaths.ts'
import type { BoroughCell } from './boroughGeometry.ts'
import { createTrafficSpace,type TrafficSpace } from './trafficSpace.ts'

export type LifeTarget={point:THREE.Vector3;batch:string;index:number}
export type MovingLife='cycle'|'courier'|'fox'|'emergency'|'jogger'|'boat'|'dog'|'scooter'|'pram'
type Model = ResponderKind|'car'|'axle'|'cycle'|'motorbike'|'streetlight'|'streetBulb'|'person'|'leg'|'arm'|'dog'|'paw'|'fox'|'bird'|'wing'|'boat'|'train'|'signal'|'lamp'|'roadmark'|'cycleleg'|'spoke'|'taxi'|'officer'
const coats=['#ea8964','#85a5cb','#c79cbb','#efbf63','#91bcb1','#e3dfcf','#bb6556','#728ca0']
const dogCoats=['#ffffff','#dbad87','#9c887d']
const carPaint=['#e8e6da','#8aabca','#c96555','#72998a','#e4b360','#6c86a0','#c2c7c6','#93bbc1','#ac5753','#7e9a9d']
const tyreRadius=.0375
const crankAngle=(wheelAngle:number,seed:number)=>wheelAngle*.65+seed%6
// A road crossing and two close tree trunks on the mapped park walks.
// Leave these stretches to their original single walkers.
const soloWalks=new Set([2322876359,1747407448,2507463697])
// These park footways have room for a 1.7 m turn, including neighbouring
// cells' path furniture, trees and other walkers. At most one per cell.
const pramWalks=new Set([
 56584746,1638845643,1205290432,4042685225,4159253948,4101191395,
 2593457752,2699188448,1843044057,1655719388,3463546462,2751897749,
 782882185,3750482759,51493410,2035093816,755799290,1292983248,
 3048464192,3418552393,234054133,952767684,694293746,1648555044,
 702486514,2087673950,
])
function walkParts(seed:number,kind:'pram'|'scooter'|'tote'){
 const fabric=['#bf5b46','#448982','#cf9041','#6685b3'][(kind==='pram'?seed:seed>>>4)%4],trim='#fae3ba',frame='#434e51'
 const parts:{tint:string;matrix:THREE.Matrix4}[]=[]
 function box(tint:string,x:number,y:number,z:number,w:number,h:number,d:number,pitch=0){
  const matrix=new THREE.Matrix4().makeRotationX(pitch).scale(new THREE.Vector3(w,h,d)).setPosition(x,y,z)
  parts.push({tint,matrix})
 }
 if(kind==='tote'){
  // The two handles meet at the hand. A loaf and greens peek over the rim.
  for(const side of [-1,1])box(trim,0,-.008,side*.005,.004,.021,.003,-side*.56)
  box(fabric,0,-.032,0,.017,.035,.031)
  box(trim,0,-.041,0,.0175,.005,.0315)
  box('#e29f4a',0,-.012,.012,.009,.032,.009,.25)
  box('#72a64e',0,-.009,-.012,.012,.019,.01,-.31)
  return parts
 }
 if(kind==='scooter'){
  // Offset the deck under the left shoe, leaving room to kick on the right.
  box(fabric,-.011,.0115,.004,.02,.005,.069)
  box(frame,-.011,.047,.037,.005,.075,.005)
  box(trim,0,.084,.039,.058,.006,.006)
  box(fabric,0,.139,-.002,.035,.015,.033)
  box(trim,0,.135,.016,.034,.004,.008)
  return parts
 }
 // Handle, crossing struts, carrycot and a folding bonnet.
 box(frame,0,.109,.054,.081,.008,.008)
 for(const x of [-.026,.026]){
  box(frame,x,.063,.097,.006,.127,.006,-.74)
  box(frame,x,.042,.105,.006,.076,.006,.84)
 }
 box(fabric,0,.066,.11,.062,.032,.08)
 box(trim,0,.083,.11,.064,.005,.082)
 box(fabric,0,.099,.144,.064,.032,.012,-.28)
 box(fabric,0,.115,.126,.065,.009,.035,.12)
 box(trim,0,.117,.109,.066,.01,.005)
 return parts
}
// The seed identifies an individual source path segment, even when one
// way crosses cells. Only these walks have a checked turning circle for two.
const dogWalks=new Set([
 1552472338,901346530,1122200289, // Wray Crescent and Crouch Hill
 3354887073,1619703991,2847695284, // Caledonian, Bingfield and Whittington
 3692043603,911123104,3918471801, // Girdlestone and Dartmouth
 2909563064,3754003677,2790245413, // Paradise, Arundel and Barnsbury
 67017303,3670283220, // Thornhill Square and Barnard Park
 2068852895,489675815,4055628336,176068109, // Finsbury Park
 1676369248,1470065625, // Highbury Fields
 3821848587,2079733092, // Graham Street and King Square
 1566735307,2616864177,1797834321, // Clissold Park
 1760423598,3696365928, // Rosemary and Joe White Gardens
])
/** Small, shared coloured meshes: cells own only instance buffers, not finishes. */
export function createBoroughLifeAssets(stationGlass?:THREE.MeshStandardMaterial) {
 const geometry={} as Record<Model,THREE.BufferGeometry>
 function model(name:Model,build:(part:(color:string,x:number,y:number,z:number,w:number,h:number,d:number,shape?:boolean|'wheel'|'decal',angle?:number)=>void)=>void){
  const pieces:THREE.BufferGeometry[]=[]
  build((color,x,y,z,w,h,d,shape=false,angle=0)=>{
   // Flat trim needs only its outward face. Keep wheel rims cylindrical
   // and reserve the finer round geometry for the much larger fox.
   let g:THREE.BufferGeometry
   if(shape==='decal'){
    g=d===0?new THREE.PlaneGeometry(w,h).rotateY(z<0?Math.PI:0)
     :new THREE.PlaneGeometry(d,h).rotateY(Math.sign(x)*Math.PI/2)
   }else{
    if(shape==='wheel')g=name==='cycle'?new THREE.TorusGeometry(.875,.125,3,8).rotateY(Math.PI/2):new THREE.CylinderGeometry(1,1,2,8).rotateZ(Math.PI/2)
    else g=shape?new THREE.IcosahedronGeometry(1,name==='fox'?1:0):new THREE.BoxGeometry(1,1,1)
    g.scale(w,h,d)
   }
   g.rotateX(angle);g.translate(x,y,z)
   const flat=g.index?g.toNonIndexed():g;if(flat!==g)g.dispose()
   const c=new THREE.Color(color),colors=new Float32Array(flat.getAttribute('position').count*3)
   for(let i=0;i<colors.length;i+=3){colors[i]=c.r;colors[i+1]=c.g;colors[i+2]=c.b}
   flat.setAttribute('color',new THREE.BufferAttribute(colors,3));pieces.push(flat)
  })
  geometry[name]=mergeGeometries(pieces)!;pieces.forEach(g=>g.dispose())
 }
 model('car',p=>{
  // Raked windscreens, a centre pillar and a short roof above the side glass.
  p('#ffffff',0,.083,0,.17,.09,.39)
  p('#435a61',0,.15,-.019,.146,.054,.14)
  for(const side of [-1,1])p('#668790',0,.15,-.019+side*.104,.145,.013,.086,false,side*.76)
  p('#ffffff',0,.18,-.019,.153,.014,.152)
  p('#ffffff',0,.15,-.022,.15,.052,.009)
  for(const x of [-.055,.055]){p('#fff7e1',x,.09,.20,.04,.022,0,'decal');p('#c4372d',x,.09,-.20,.035,.022,0,'decal')}
  p('#edc974',0,.079,-.20,.055,.016,0,'decal')
  for(const z of [-.194,.194])p('#434c4a',0,.05,z,.168,.016,.011)
 })
 // One rigid pair per axle keeps tyres and bright hub spokes together.
 model('axle',p=>{
  for(const side of [-1,1]){
   p('#293534',side*.087,0,0,.012,tyreRadius,tyreRadius,'wheel')
   p('#b8bdb5',side*.1,0,0,.005,.044,.009)
   p('#cbd1c7',side*.1,0,0,.005,.009,.044)
  }
 })
 model('taxi',p=>{
  // A black cab stays within the existing car's checked .206 x .40 envelope.
  p('#253632',0,.087,0,.178,.10,.392);p('#273c38',0,.153,-.02,.148,.115,.23)
  p('#758e8b',0,.17,.098,.124,.059,.012);p('#263a36',0,.216,-.02,.153,.02,.23)
  p('#ddbe72',0,.243,-.005,.075,.031,.034)
  p('#758e8b',0,.17,-.137,.12,.055,.008)
  p('#253632',0,.17,.105,.008,.059,.008)
  // Separate door panes, chrome trim and a compact grille distinguish a cab
  // at street zoom while the existing car still owns its wheels and lamps.
  for(const x of [-.077,.077]){
   for(const z of [-.068,.021])p('#5f7875',x,.17,z,0,.06,.067,'decal')
   for(const z of [-.072,.018])p('#b9c0b3',x,.13,z,0,.008,.025,'decal')
  }
  for(const z of [-.196,.196])p('#b9c0b3',0,.065,z,.16,.014,.006)
  p('#172b29',0,.104,.197,.069,.049,0,'decal')
  for(const x of [-.026,-.013,0,.013,.026])p('#aeb7aa',x,.104,.1985,.004,.039,0,'decal')
  p('#d5b55c',0,.09,-.199,.06,.02,0,'decal')
 })
 model('officer',p=>{
  p('#2b4145',0,.106,0,.057,.074,.038);p('#cfdb7c',0,.117,.023,.053,.05,.008)
  p('#2c4246',0,.184,0,.033,.014,.033);p('#334b4b',0,.177,.014,.037,.007,.023)
  p('#e0e4cf',0,.12,.029,.014,.012,.005)
 })
 // Compact illustrative UK response vehicles share the car's safe envelope.
 model('responseFire',p=>{
  p('#bf4c38',0,.16,-.055,.182,.16,.26)
  for(const x of [-.092,.092]){p('#a7afa7',x,.145,-.065,.006,.095,.17);p('#edd790',x,.105,-.05,.008,.018,.24)}
  for(const x of [-.058,.058])p('#c4c9b9',x,.253,-.035,.012,.014,.27)
  for(let z=-.15;z<.10;z+=.045)p('#c4c9b9',0,.253,z,.116,.012,.012)
  for(const x of [-.055,.055])p('#568caf',x,.242,.11,.033,.025,.035)
 })
 model('responsePolice',p=>{
  p('#e9ebe0',0,.199,-.025,.154,.025,.224)
  for(const x of [-.091,.091])for(let i=0;i<6;i++)p(i%2?'#d8d65c':'#527eaa',x,.112,-.14+i*.052,.012,.042,.049)
  p('#4d88b0',0,.226,-.015,.105,.026,.043)
 })
 model('responseAmbulance',p=>{
  p('#ecebdc',0,.19,-.052,.184,.22,.282)
  for(const x of [-.095,.095]){
   for(let i=0;i<5;i++)p(i%2?'#dfdc6b':'#5d8860',x,.12,-.16+i*.052,.006,.041,.05)
   p('#54825f',x,.215,-.04,.006,.065,.016);p('#54825f',x,.215,-.04,.006,.016,.065)
  }
  p('#538db1',0,.315,.05,.12,.025,.034)
 })
 model('person',p=>{
  p('#ffffff',0,.105,0,.055,.07,.036);p('#df995f',0,.16,.002,.023,.024,.023,true)
  p('#493834',0,.176,-.003,.04,.017,.038)
  p('#5b6363',0,.111,-.022,.037,.049,.016)
 })
 // Limb geometry starts at its joint, so a stride never detaches from the body.
 model('leg',p=>{
  p('#384b4a',0,-.035,0,.019,.07,.023)
  p('#efe1c8',0,-.074,.006,.022,.012,.036)
 })
 model('arm',p=>{
  p('#ffffff',0,-.015,0,.018,.04,.022)
  p('#df995f',0,-.048,.007,.014,.032,.016,false,-.4)
 })
 model('dog',p=>{
  p('#edb76e',0,.037,0,.033,.03,.062)
  p('#ffe5bf',0,.05,.023,.031,.033,.023,false,.29)
  p('#e04939',0,.055,.023,.037,.009,.029)
  p('#f4c07b',0,.069,.029,.036,.031,.036)
  for(const x of [-.018,.018])p('#71432f',x,.067,.021,.009,.03,.02,false,.22)
  p('#fff0d4',0,.064,.048,.024,.015,.019)
  p('#2f3633',0,.068,.058,.014,.011,.008)
  p('#bd783a',0,.054,-.036,.011,.013,.039,false,.94)
  p('#fff0d4',0,.071,-.048,.012,.014,.012,false,.94)
  // Short lead from the near side of the collar to the walker's hand.
  p('#b54532',-.018,.065,-.021,.005,.005,.083,false,.15)
 })
 model('paw',p=>{
  p('#995931',0,-.014,0,.011,.029,.012)
  p('#fae1b9',0,-.029,.002,.012,.01,.016)
 })
 for(const kind of ['cycle','motorbike'] as const)model(kind,p=>{
  const motor=kind==='motorbike'
  for(const z of [-.075,.075]){
   p('#303d39',0,.037,z,motor?.029:.037,.037,.037,'wheel')
   if(motor)p('#a8b0a5',0,.037,z,.03,.027,.027,'wheel')
  }
  if(motor){
   p('#59776b',0,.065,0,.025,.025,.11)
   for(const z of [-.045,.045])p('#a9ae9f',0,.065,z,.012,.07,.012,false,z<0?-.65:.65)
   // A rear rack and reflective top case sit inside the wheelbase outline.
   // Keep them on the bike mesh so they turn with the rider.
   p('#38433f',0,.097,-.067,.041,.008,.075)
   p('#374651',0,.119,-.085,.061,.037,.046)
   p('#cc613e',0,.14,-.085,.064,.009,.05)
   p('#ffe6ad',0,.124,-.1085,.051,.008,0,'decal')
   p('#304651',0,.205,.012,.038,.013,.014)
   for(const x of [-.027,.027])p('#353a38',x,.06,.012,.02,.014,.034)
  }else{
   // Join the wheel hubs to the saddle, crank and handlebars.
   const tube=(ay:number,az:number,by:number,bz:number)=>p('#c19354',0,(ay+by)/2,(az+bz)/2,.008,Math.hypot(by-ay,bz-az),.008,false,Math.atan2(bz-az,by-ay))
   tube(.037,-.075,.108,-.025);tube(.037,-.075,.056,-.005)
   tube(.108,-.025,.056,-.005);tube(.108,-.025,.108,.05)
   tube(.056,-.005,.108,.05);tube(.108,.05,.037,.075)
  }
  p('#3a4740',0,motor?.10:.108,-.025,.05,.012,.045);p(motor?'#536b70':'#c9d967',0,motor?.15:.145,-.025,.048,.06,.035,false,.35)
  p('#d5ab85',0,.198,-.005,.022,.024,.024,true);p(motor?'#dad8c4':'#d9de73',0,.214,-.005,.028,.017,.027,true)
  // Tuck the bar ends inside the reserved width even at full lean.
  p('#3c4a47',0,motor?.085:.108,motor?.07:.05,motor?.08:.076,.008,.012)
  for(const x of [-.027,.027]){
   if(motor){p('#3d514d',x,.091,-.005,.018,.065,.022,false,-.4);p('#d5ab85',x,.14,.035,.014,.07,.014,false,.8)}
   else p('#d5ab85',x,.136,.019,.014,.084,.014,false,-.84)
  }
  if(motor){p('#547361',0,.09,.035,.058,.045,.065,true);p('#eee5b6',0,.105,.095,.025,.025,.01)}
 })
 model('cycleleg',p=>p('#ffffff',0,0,0,1,1,1))
 model('spoke',p=>{p('#bbc3b3',0,0,0,.009,.062,.005);p('#bbc3b3',0,0,0,.009,.005,.062)})
 const streetlight=createMapStreetlight()
 geometry.streetlight=streetlight.post
 geometry.streetBulb=streetlight.bulb
 model('roadmark',p=>{p('#eee9d4',0,.001,0,.23,.002,.035);p('#eee9d4',0,.001,-.32,.018,.002,.16);p('#eee9d4',-.025,.001,-.25,.07,.002,.025)})
 model('fox',p=>{
  p('#b76b36',0,.053,0,.043,.045,.10,true);p('#c47c43',0,.084,.054,.035,.033,.04,true)
  p('#e2c6a4',0,.071,.08,.021,.018,.035);p('#302e29',0,.075,.099,.012,.01,.008)
  for(const x of [-.013,.013]){p('#a15b32',x,.109,.05,.013,.028,.013);p('#352f29',x,.122,.05,.007,.007,.007)}
  for(const x of [-.018,.018])for(const z of [-.03,.03])p('#40382e',x,.023,z,.012,.045,.014)
  p('#b76b36',0,.055,-.085,.027,.027,.09,true,-.25);p('#e0c8a8',0,.043,-.13,.023,.023,.035,true)
 })
 model('bird',p=>{
  p('#91a3ac',0,0,0,.019,.016,.032,true)
  p('#426965',0,.016,.02,.014,.015,.014,true)
  p('#e6b469',0,.014,.035,.008,.008,.014)
  p('#454e5a',0,.002,-.035,.025,.007,.025)
  for(const side of [-1,1])p('#be795d',side*.006,-.018,0,.004,.012,.006)
 })
 model('wing',p=>p('#596661',.025,0,0,.055,.005,.027))
 // Blender metres to borough units. Keep the existing swept hull and motion.
 geometry.boat=createNarrowboat('Borough narrowboat','#43706b','#e3d5b2','#ad5139').scale(.1,.1,.1)
 geometry.train=createMapTrain()
 model('signal',p=>{p('#52635b',0,.20,0,.025,.4,.025);p('#303f36',0,.40,0,.075,.18,.055)})
 model('lamp',p=>p('#ffffff',0,0,0,.045,.045,.018,true))
 const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8})
 const lamps=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false})
 const {poolGeometry,poolMaterial}=createStreetlightSpill()
 return {geometry,material,trainMaterial:stationGlass??material,lamps,poolGeometry,poolMaterial,dispose(){Object.values(geometry).forEach(g=>g.dispose());material.dispose();lamps.dispose();poolGeometry.dispose();poolMaterial.dispose()}}
}
export type BoroughLifeAssets=ReturnType<typeof createBoroughLifeAssets>

/** Deterministic, bounded life on source roads, paths, water and surface rail.
 * Illustrative activity, never a live animal, vessel or vehicle feed. */
export function createBoroughLife(data:BoroughCell,assets:BoroughLifeAssets,traffic:TrafficSpace=createTrafficSpace(),parkLamps:number[][]=[]) {
 const root=new THREE.Group();root.name='Borough local life'
 const routes=lifePaths(data),transform=new THREE.Object3D(),color=new THREE.Color()
 const scope=traffic.scope(),clocks=new Map<string,number>(),wheelDistance=new Map<string,number>(),lastRoadPosition=new Map<string,{x:number;z:number;heading:number}>()
 const meshes:THREE.InstancedMesh[]=[]
 function batch(name:Model,count:number){
  if(!count)return null
  const luminous=name==='lamp'||name==='streetBulb'
  const mesh=new THREE.InstancedMesh(assets.geometry[name],luminous?assets.lamps:name==='train'?assets.trainMaterial:assets.material,count)
  mesh.name=`Borough ${name}`;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.instanceMatrix.array.fill(0)
  mesh.castShadow=['car','boat','train'].includes(name);mesh.receiveShadow=!luminous
  // Cells already perform view culling; moving instances must not retain their
  // initial tiny bounding sphere and disappear partway through their journey.
  mesh.frustumCulled=false;root.add(mesh);meshes.push(mesh);return mesh
 }
 let dogCount=0
 const pedestrians=[...routes.walkers,...routes.pavements].map((path,i)=>{
  const officer=i<routes.walkers.length&&path.seed%13===0
  const jog=!officer&&path.width===.18&&path.length>=2&&(path.seed>>>5)%3===0
  const speed=jog?.235:.115+(path.seed%4)*.01,pause=jog?1:2+i%3
  // Distribute the starting poses over the whole out-and-back journey.
  const start=((path.seed>>>8)%1024)/1024*2*(path.length/speed+pause)
  const dog=!officer&&!jog&&path.width===.18&&dogWalks.has(path.seed)?dogCount++:-1
  return {path,jog,speed,pause,start,officer,dog,pair:0}
 })
 // One pair per park-path and pavement batch at most. Keep the original
 // indices for the officer overlays and for following joggers and dogs.
 const routeCount=pedestrians.length
 const parkWalk=pedestrians.find(({path,officer,jog,dog})=>!officer&&!jog&&dog<0&&path.width===.18&&path.length>=2&&!soloWalks.has(path.seed)&&
  data.parks.some(f=>inPolygon(path.a[0],path.a[1],f)&&inPolygon(path.b[0],path.b[1],f)))
 const streetWalk=pedestrians[routes.walkers.length]
 for(const walker of [parkWalk,streetWalk])if(walker){
  walker.pair=-1
  pedestrians.push({...walker,pair:1})
 }
 const dogs=batch('dog',dogCount),paws=batch('paw',dogCount*4)
 // Let just one blanket per green attract a pair. They share the existing
 // daylight flock's batches and disappear with the picnic at dusk.
 const lawns=data.parks.flatMap(park=>picnicSites[park.id]?.slice(0,1)??[])
 // Only the first flight over each park cell gains company. Leave
 // small circles to a single bird and keep the picnic group separate.
 const radius=routes.birds[0]?.radius??0
 const followers=radius>=1.1?2:radius>=.6?1:0
 const flying=routes.birds.length+followers,birdCount=flying+lawns.length*2
 const birds=batch('bird',birdCount),wings=batch('wing',birdCount*2)
 const cars=batch('car',routes.cars.length),people=batch('person',pedestrians.length),foxes=batch('fox',routes.foxes.length),boats=batch('boat',routes.boats.length),trains=batch('train',routes.train?1:0)
 const responseKinds=routes.cars.map((r,i)=>responderKind(r.seed,i)),responseMeshes=new Map<ResponderKind,THREE.InstancedMesh>(),responsePose=new THREE.Matrix4()
 for(const kind of new Set(responseKinds))if(kind){const mesh=batch(kind,routes.cars.length);if(mesh)responseMeshes.set(kind,mesh)}
 const taxiKinds=routes.cars.map((r,i)=>!responseKinds[i]&&r.seed%4===0),taxis=batch('taxi',taxiKinds.lastIndexOf(true)+1)
 const pusher=routes.cycles.length?pedestrians.findIndex(({path,jog,dog,pair,officer})=>
  !jog&&dog<0&&!pair&&!officer&&pramWalks.has(path.seed)):-1
 // Occasionally let a child ride a scooter with an adult. Keep to the same
 // paired footways and pavements, sharing the pram's single equipment slot.
 const rider=pusher<0&&routes.cycles.length?pedestrians.findIndex(({path,pair})=>{
  if(pair!==1)return false
  if(path.width!==.18)return path.seed%4===0
  return path.seed%2===1&&data.roads.some(f=>String(f.id).split(':')[0]===path.sourceId&&
   ['path','footway','pedestrian'].includes(f.kind??''))
 }):-1
 const owner=Math.max(pusher,rider)
 const walkKit=owner<0?[]:walkParts(pedestrians[owner].path.seed,rider>=0?'scooter':'pram')
 // Only the adult at the start of a pavement pair. The other hand is
 // free for their conversation, even if the companion rides a scooter.
 const shopper=routes.cycles.length&&streetWalk&&streetWalk.path.seed%5<2?routes.walkers.length:-1
 const tote=shopper<0?[]:walkParts(pedestrians[shopper].path.seed,'tote')
 const carAxles=routes.cars.length*2
 const axles=batch('axle',carAxles+(walkKit.length?2:0))
 let lastAlong=0,wheelAngle=0
 routes.cars.forEach((r,i)=>{
  const response=responseKinds[i]
  const paint=response==='responseFire'?'#c54f3f':response?'#edf1eb':taxiKinds[i]?'#344340':carPaint[(r.seed>>>8)%carPaint.length]
  cars?.setColorAt(i,color.set(paint))
 })
 const officerCount=pedestrians.filter(p=>p.officer).length,officers=batch('officer',officerCount?routes.walkers.length:0)
 const carLamps=batch('lamp',routes.cars.length*4)
 if(carLamps)carLamps.name='Borough vehicle lights'
 const legs=batch('leg',pedestrians.length*2),arms=batch('arm',pedestrians.length*2)
 pedestrians.forEach(({path,officer,dog,pair},i)=>{
  if(dog>=0)dogs?.setColorAt(dog,color.set(dogCoats[path.seed%dogCoats.length]))
  color.set(officer?'#54707c':coats[(path.seed+(pair===1?3:0))%coats.length])
  people?.setColorAt(i,color);arms?.setColorAt(i*2,color);arms?.setColorAt(i*2+1,color)
 })
 const cycleRoutes=routes.cycles,motorRoutes=routes.motors
 // Four pieces per leg (thigh, shin, shoe, crank) and at most one
 // courier's insulated bag in the same draw, all on checked cycle runs.
 const courier=cycleRoutes.findIndex(r=>r.seed%3===1),pack=cycleRoutes.length*8
 const bikeParts=pack+(courier<0?0:3)
 const walkingParts=[...tote,...walkKit]
 const cycleLegs=batch('cycleleg',bikeParts+walkingParts.length),spokes=batch('spoke',cycleRoutes.length*2)
 walkingParts.forEach(({tint},i)=>cycleLegs?.setColorAt(bikeParts+i,color.set(tint)))
 for(let i=0;i<pack;i++)cycleLegs?.setColorAt(i,color.set(['#344859','#506378','#f6e5cd','#bcc4ba'][i%4]))
 if(courier>=0){
  const tint=['#2eb5a1','#ec7140','#ce5161'][(cycleRoutes[courier].seed>>>8)%3]
  cycleLegs?.setColorAt(pack,color.set(tint))
  cycleLegs?.setColorAt(pack+1,color.set('#303e47'))
  cycleLegs?.setColorAt(pack+2,color.set('#f5e6af'))
 }
 const cycles=batch('cycle',cycleRoutes.length),motors=batch('motorbike',motorRoutes.length)
 const cycleLean=cycleRoutes.map(()=>0)
 // Keep posts on the pavement and turn the arm and pool back over the road.
 const lampSites=routes.cars.flatMap(r=>[.25,.75].map((t,i)=>{const {x,z,dx,dz}=sampleRoadRun(r,r.length*t),side=i?1:-1,offset=r.width/2+.08;return {x:x-dz*offset*side,z:z+dx*offset*side,heading:Math.atan2(dz*side,-dx*side)}})).filter(p=>![...data.buildings,...data.water].some(f=>inPolygon(p.x,p.z,f)))
 const streetlights=batch('streetlight',lampSites.length),bulbs=batch('streetBulb',lampSites.length)
 if(bulbs)bulbs.name='Borough streetlight bulbs'
 const poolCount=lampSites.length+parkLamps.length
 const pools=poolCount?new THREE.InstancedMesh(assets.poolGeometry,assets.poolMaterial,poolCount):null
 if(pools){pools.name='Borough streetlight pools';pools.frustumCulled=false;root.add(pools);meshes.push(pools)}
 const signalRoutes=routes.cars.filter(r=>r.width>=.75).slice(0,1),signals=batch('signal',signalRoutes.length*2),roadmarks=batch('roadmark',signalRoutes.length*2),lamps=batch('lamp',signalRoutes.length*6)
 const headings=new Map<string,number>(),braking=new Map<string,boolean>()
 let time=0,railTime=0,night=false
 function put(mesh:THREE.InstancedMesh|null,index:number,x:number,y:number,z:number,heading=0,scale=1,roll=0,pitch=0){
  if(!mesh)return
  transform.position.set(x,y,z);transform.rotation.set(pitch,heading,roll,'YXZ');transform.scale.setScalar(scale);transform.updateMatrix();mesh.setMatrixAt(index,transform.matrix)
 }
 // These fittings never move. Upload their transforms once when the cell loads.
 const movingMeshes=meshes.filter(mesh=>mesh!==streetlights&&mesh!==bulbs&&mesh!==pools)
 const softWhite=new THREE.Color('#fff0c8')
 lampSites.forEach((p,i)=>{
  const x=p.x+Math.sin(p.heading)*.1,z=p.z+Math.cos(p.heading)*.1
  put(streetlights,i,p.x,.015,p.z,p.heading)
  put(bulbs,i,x,.495,z,p.heading)
  // Slightly different lamp temperatures without any flicker at rest.
  const warmth=Math.abs(Math.sin(p.x*3.1+p.z*1.8))
  color.set('#ffda98').lerp(softWhite,warmth)
  bulbs?.setColorAt(i,color)
  pools?.setColorAt(i,color)
  put(pools,i,x,.016,z,p.heading)
 })
 // The park lantern sits directly over its post. Scale the shared spill
 // so its halo meets the lower opal glass at four metres.
 parkLamps.forEach(([x,z,angle],i)=>{
  pools?.setColorAt(lampSites.length+i,color.set('#ffdda4'))
  put(pools,lampSites.length+i,x,.012,z,angle,.80)
 })
 function heading(key:string,wanted:number,delta:number){const old=headings.get(key)??wanted,next=old+Math.atan2(Math.sin(wanted-old),Math.cos(wanted-old))*Math.min(1,delta*6);headings.set(key,next);return next}
 function run(mesh:THREE.InstancedMesh|null,path:LifeRoute,index:number,speed:number,y:number,key:string,delta:number,stop=0){
  const pose=lifePose(path,time,speed,stop),angle=heading(key+index,pose.heading,delta)
  put(mesh,index,pose.x,y,pose.z,angle);return pose
 }
 function draw(delta:number,activity=true){
  const roadDelta=activity?delta:0
  function vehicle(mesh:THREE.InstancedMesh|null,r:LifeRoute,i:number,key:string,speed:number,halfWidth:number,halfLength:number){
   if(!traffic.claim('road-'+(r.sourceId??r.seed),scope+key))return
   const clock=(clocks.get(key)??0)+roadDelta,p=roadLifePose(r,clock,speed,key.startsWith('car')?5:2)
   // Position and heading advance atomically; blocked traffic keeps its last
   // complete pose, rather than winding up a separate steering interpolation.
   if(!traffic.move(scope+key,roadFootprint(r,p,halfWidth,halfLength)))return
   clocks.set(key,clock)
   const previous=lastRoadPosition.get(key)
   if(previous){
    const step=Math.hypot(p.x-previous.x,p.z-previous.z),distance=(wheelDistance.get(key)??0)+step
    wheelDistance.set(key,distance)
    if(mesh===cycles&&roadDelta>0){
     // Counterbalance each downstroke, then bank into the bend instead.
     // Use accepted movement so a blocked rider holds the complete pose.
     const turn=p.heading-previous.heading
     const bend=THREE.MathUtils.clamp(Math.atan2(Math.sin(turn),Math.cos(turn))/(roadDelta*1.5),-1,1)
     const pedal=.035*Math.sin(crankAngle(distance/.037,r.seed))
     const lean=Math.min(1,step/(roadDelta*.16))*(pedal*(1-Math.abs(bend))-.056*bend)
     cycleLean[i]=p.stopped?0:THREE.MathUtils.lerp(cycleLean[i],lean,1-Math.exp(-10*roadDelta))
    }
   }
   lastRoadPosition.set(key,p)
   put(mesh,i,p.x,.015,p.z,p.heading,1,mesh===cycles?cycleLean[i]:0)
  }
  routes.cars.forEach((r,i)=>{
   const key='car'+i,before=wheelDistance.get(key)??0
   vehicle(cars,r,i,key,.50,.103,.20)
   // A blocked car keeps its last accepted position and wheel travel.
   cars?.getMatrixAt(i,transform.matrix)
   if(carLamps&&transform.matrix.elements[15]===1){
    const body=transform.matrix.elements,x=body[12],y=body[13],z=body[14],dx=body[8],dz=body[10]
    const distance=wheelDistance.get(key)??0,yaw=Math.atan2(dx,dz)
    for(let axle=0;axle<2;axle++){
     const offset=axle===0?-.12:.12
     put(axles,i*2+axle,x+dx*offset,y+tyreRadius,z+dz*offset,yaw,1,0,distance/tyreRadius)
    }
    if(roadDelta>0)braking.set(key,distance===before)
    const stopped=braking.get(key)??false
    for(const end of [-1,1])for(const side of [-1,1]){const index=i*4+(end===1?2:0)+(side===1?1:0);put(carLamps,index,x+dz*side*.055+dx*end*.204,y+.09,z-dx*side*.055+dz*end*.204,yaw+(end<0?Math.PI:0),end<0?.65:.7);carLamps.setColorAt(index,color.set(end>0?'#fff0c5':stopped?'#ed543c':'#8e3026'))}
   }
   if(taxiKinds[i]){cars?.getMatrixAt(i,responsePose);taxis?.setMatrixAt(i,responsePose)}
   const response=responseKinds[i];if(response){cars?.getMatrixAt(i,responsePose);responseMeshes.get(response)?.setMatrixAt(i,responsePose)}
  })
  cycleRoutes.forEach((r,i)=>{
   const key='cycle'+i
   vehicle(cycles,r,i,key,.24,.045,.12)
   cycles?.getMatrixAt(i,responsePose)
   if(responsePose.elements[15]!==1)return
   const phase=(wheelDistance.get(key)??0)/.037,angle=crankAngle(phase,r.seed)
   // Pivot the entire assembly at the tyre contact line, including the
   // courier's pack. Local joints and wheel hubs stay fixed to the frame.
   function piece(index:number,u:number,h:number,v:number,w:number,height:number,d:number,pitch=0,batch=cycleLegs){
    transform.position.set(u,h,v)
    transform.rotation.set(pitch,0,0)
    transform.scale.set(w,height,d);transform.updateMatrix()
    batch?.setMatrixAt(index,transform.matrix.premultiply(responsePose))
   }
   for(const side of [-1,1]){
    const index=i*2+(side===1?1:0)
    piece(index,0,.037,side*.075,1,1,1,phase,spokes)
    // Opposing pedals trace a circle. Solve the forward knee between the
    // seated hip and each pedal with two equal, fixed-length leg segments.
    const py=.017*Math.cos(angle)*side,pz=.017*Math.sin(angle)*side
    const fy=.056+py,fz=-.005+pz,vy=fy-.115,vz=fz+.025
    const bend=Math.sqrt(.042**2/(vy*vy+vz*vz)-.25)
    const ky=.115+vy/2+vz*bend,kz=-.025+vz/2-vy*bend
    piece(index*4,side*.021,(.115+ky)/2,(-.025+kz)/2,.016,.042,.017,Math.atan2(kz+.025,ky-.115))
    piece(index*4+1,side*.021,(fy+ky)/2,(fz+kz)/2,.014,.042,.014,Math.atan2(fz-kz,fy-ky))
    piece(index*4+2,side*.021,fy,fz+.006,.017,.01,.028)
    piece(index*4+3,side*.014,.056+py/2,-.005+pz/2,.006,.017,.006,Math.atan2(pz,py))
   }
   if(i===courier){
    piece(pack,0,.151,-.061,.055,.061,.043,.22)
    piece(pack+1,0,.182,-.054,.058,.008,.046,.22)
    piece(pack+2,0,.143,-.063,.056,.007,.044,.22)
   }
  })
  motorRoutes.forEach((r,i)=>vehicle(motors,r,i,'motor'+i,.40,.05,.12))
  pedestrians.forEach(({path,jog,start,speed,pause,officer,dog,pair},i)=>{
   const p=lifePose(path,time+start,speed,pause)
   let along=Math.hypot(p.x-path.a[0],p.z-path.a[1])
   const moving=p.stopped?0:Math.min(1,along/.12,(path.length-along)/.12)
   if(pair){
    // Both stay on the checked centreline. A 1.2–1.6 metre gap breathes
    // with distance. At each stop they turn towards each other, then
    // swap the lead without walking through each other.
    const gap=.14+.02*Math.sin(along*4)
    along+=gap*((pair===1?1:0)-along/path.length)
    const dx=path.b[0]-path.a[0],dz=path.b[1]-path.a[1]
    p.x=path.a[0]+dx*along/path.length
    p.z=path.a[1]+dz*along/path.length
    if(p.stopped)p.heading=Math.atan2(dx,dz)+(pair===1?Math.PI:0)
   }
   // Turn the pram while stationary, before the return walk.
   const pushing=i===pusher,riding=i===rider,size=riding?.7:1
   const yaw=heading('person'+i,p.heading+(pushing&&p.stopped?Math.PI:0),roadDelta)
   // Distance drives the gait, so feet slow down with the body at turns.
   const gait=along*Math.PI/(jog?.096:.064)+i,step=Math.sin(gait)*moving
   const stride=step*(jog?.65:.42),y=riding?.014:.006+Math.abs(step)*(jog?.006:.003)
   const lean=jog?.105*moving:0,sin=Math.sin(yaw),cos=Math.cos(yaw)
   const rise=Math.cos(lean),hip=.08*Math.sin(lean),shoulder=.1325*Math.sin(lean)
   // Companions take turns gesturing after they face each other.
   // Keep the first and last tenth of the stop clear for turning.
   let gesture=0
   if(pair&&p.stopped&&i!==owner){
    const first=(pair===1)===p.forward
    const t=(p.stopProgress-(first?.1:.5))/.4
    if(t>0&&t<1)gesture=Math.sin(t*Math.PI)**2
   }
   put(people,i,p.x,y,p.z,yaw,size,0,lean)
   if(officer)officers?.setMatrixAt(i,transform.matrix)
   for(const side of [-1,1]){
    const index=i*2+(side===1?1:0),dx=cos*side,dz=-sin*side
    let pitch=riding?0:stride*side,reach=size
    if(riding&&side===1){
     // A short push then a longer glide. Extend to the paving only on
     // the backward stroke and plant the free foot at each stop.
     const phase=((p.forward?along:path.length-along)*4)%1
     const push=Math.min(1,phase/.48),contact=1-moving+moving*Math.sin(push*Math.PI)**2
     pitch=moving*(.28-.44*Math.sin(push*Math.PI*2))
     const sole=.08*Math.cos(pitch)+(pitch>0?.024:-.012)*Math.sin(pitch)
     reach+=(.065/sole-size)*contact
    }
    put(legs,index,p.x+dx*.017*size+sin*hip,y+.08*rise*size,p.z+dz*.017*size+cos*hip,yaw,reach,0,pitch)
    const carrying=i===shopper&&side===1
    const swing=carrying?.20-stride*.19:
     i===owner?-.84:dog>=0&&side===1?0:-stride*side*.8-(jog?.3*moving:0)
    const lift=side===pair?gesture:0
    put(arms,index,p.x+dx*.037*size+sin*shoulder,y+.1325*rise*size,p.z+dz*.037*size+cos*shoulder,yaw,size,side*.25*lift,swing-1.04*lift)
    if(carrying){
     // Pivot about the hand, trailing the shorter arm swing in either
     // direction. The bag settles vertically before the walker turns.
     transform.position.set(0,-.0627,.0132).applyMatrix4(transform.matrix)
     transform.rotation.set(-.105*Math.sin(gait+(p.forward?-.75:.75))*moving,yaw,0,'YXZ')
     transform.updateMatrix()
     tote.forEach(({matrix},j)=>cycleLegs?.setMatrixAt(bikeParts+j,responsePose.multiplyMatrices(transform.matrix,matrix)))
    }
   }
   if(i===owner){
    // The walker bobs slightly. Keep the wheels level on the paving.
    transform.matrix.makeRotationY(yaw).setPosition(p.x,0,p.z)
    walkKit.forEach(({matrix},j)=>cycleLegs?.setMatrixAt(bikeParts+tote.length+j,responsePose.multiplyMatrices(transform.matrix,matrix)))
    const scale=riding?.14:.3,radius=tyreRadius*scale,side=riding?-.011:0
    wheelAngle+=Math.abs(along-lastAlong)/radius
    lastAlong=along
    for(let j=0;j<2;j++){
     const offset=riding?(j?.036:-.028):(j?.139:.077)
     put(axles,carAxles+j,p.x+sin*offset+cos*side,.005+radius,p.z+cos*offset-sin*side,yaw,scale,0,wheelAngle)
    }
   }
   if(dog>=0){
    // Keep the collar and lead in the owner's frame through both turns.
    const x=p.x+cos*.055+sin*.074,z=p.z-sin*.055+cos*.074
    put(dogs,dog,x,y,z,yaw)
    const trot=Math.sin(along*Math.PI/.037+i)*moving*.48
    for(let j=0;j<4;j++){
     const side=j%2?1:-1,end=j<2?1:-1
     put(paws,dog*4+j,x+cos*side*.011+sin*end*.021,y+.034,z-sin*side*.011+cos*end*.021,yaw,1,0,trot*side*end)
    }
   }
  })
  routes.foxes.forEach((r,i)=>{const p=run(foxes,r,i,.11,.018,'fox',roadDelta,4);put(foxes,i,p.x,.018+(p.stopped?0:Math.abs(Math.sin(time*9))*.002),p.z,headings.get('fox'+i)??p.heading,1,0,p.stopped?.05+Math.sin(time*2.6)*.05:0)})
  routes.boats.forEach((r,i)=>{
   const p=lifePose(r,time,.035,8)
   // Narrowboats can reverse on narrow canals; never rotate their full length
   // across a towpath or teleport at the end of a short source-water chord.
   put(boats,i,p.x,.006+Math.sin(time*.8)*.003,p.z,Math.atan2(r.b[0]-r.a[0],r.b[1]-r.a[1]),1,Math.sin(time*.55)*.008)
  })
  routes.birds.forEach((b,i)=>{
   // Stagger the flight along the same checked circle. Use a higher
   // flight for the second circle, and for the one first circle in
   // 1_-3 that crosses another cell's flight (1_-4).
   const height=i||b.seed===74681994?2.08:1.8
   const phase=b.seed%20+i*2,orbit=time*Math.min(.75,.45/b.radius)+phase
   for(let j=0;j<=(i===0?followers:0);j++){
    const index=i===0?j:i+followers,beat=time*1.35+phase-j*.74
    const angle=orbit-j*(.24+.028*Math.sin(beat*.5))/b.radius
    const x=b.x+Math.cos(angle)*b.radius,z=b.z+Math.sin(angle)*b.radius
    const y=height+.085*Math.sin(beat*.5),size=j?.9:1
    // The inside wing dips into the turn. Flapping eases into a glide
    // in succession, with each bird catching the next upstroke in turn.
    const bank=.24+.12*Math.cos(beat)
    const effort=THREE.MathUtils.smoothstep(Math.cos(beat),-.6,.2)
    const flap=.08+.71*effort*Math.sin(time*16+phase-j*2)
    put(birds,index,x,y,z,-angle,size,bank)
    for(const side of [-1,1])put(wings,2*index+(side===1?1:0),x,y,z,
     -angle+(side<0?Math.PI:0),size,flap+side*bank)
   }
  })
  lawns.forEach(([cx,cz],i)=>{
   for(let j=0;j<2;j++){
    // Two pecks, then a short hop. Stagger the steps and keep both birds
    // on the grass beyond the rug, inside the checked path clearance.
    const index=flying+i*2+j,seed=Math.abs(cx+cz*2)
    const clock=time*.8+seed+j*.42,step=Math.floor(clock),t=clock-step
    const hop=Math.max(0,(t-.8)*5),lift=4*hop*(1-hop)
    const angle=seed+j*.8+(step+hop)*.24
    const peck=Math.sin(Math.PI*Math.min(2,t*3))**4
    const x=cx+Math.cos(angle)*.245,z=cz+Math.sin(angle)*.245,y=.013+.017*lift+.002*peck
    const yaw=-angle-.48*peck,pitch=.91*peck
    put(birds,index,x,y,z,yaw,.7,0,pitch)
    // Fold the wings down the back, spreading them briefly for balance.
    for(const side of [-1,1])put(wings,index*2+(side===1?1:0),
     x+Math.cos(yaw)*side*.009,y+.004,z-Math.sin(yaw)*side*.009,
     yaw+Math.PI/2-side*lift*.82,.7,pitch+lift*.52)
   }
  })
  if(routes.train){
   const r=routes.train,trim=2.05,dx=(r.b[0]-r.a[0])/r.length,dz=(r.b[1]-r.a[1])/r.length
   const safe={...r,a:[r.a[0]+dx*trim,r.a[1]+dz*trim],b:[r.b[0]-dx*trim,r.b[1]-dz*trim],length:r.length-trim*2}
   const p=lifePose(safe,railTime,.9,4)
   // The ends are identical except for the head and tail lamps. Switch
   // the leading pair after the dwell without swinging across the track.
   put(trains,0,p.x,.02,p.z,p.heading)
  }
  signalRoutes.forEach((r,i)=>{
   const carIndex=routes.cars.indexOf(r),p=roadLifePose(r,clocks.get('car'+carIndex)??0,.5,5)
   for(const end of [0,1]){
    const {dx,dz}=sampleRoadRun(r,end?r.length:0),point=end?r.b:r.a,side=end?1:-1,x=point[0]+dz*(r.width/2+.1)*side,z=point[1]-dx*(r.width/2+.1)*side
    const direction=end?1:-1,lane=Math.min(.125,r.width*.25),facing=Math.atan2(dx*direction,dz*direction)+Math.PI
    put(signals,i*2+end,x,.015,z,facing)
    put(roadmarks,i*2+end,point[0]+dz*lane*direction-dx*.22*direction,.013,point[1]-dx*lane*direction-dz*.22*direction,Math.atan2(dx*direction,dz*direction))
    for(let lamp=0;lamp<3;lamp++){
     const index=i*6+end*3+lamp,on=p.amber?lamp===0||lamp===1:p.stopped?lamp===0:lamp===2
     put(lamps,index,x+Math.sin(facing)*.033,.47-lamp*.055,z+Math.cos(facing)*.033)
     lamps?.setColorAt(index,color.set(on?['#f25b3e','#efbd51','#81cc88'][lamp]:'#354039'))
    }
   }
  })
  if(carLamps)carLamps.visible=night
  if(bulbs)bulbs.visible=night;if(pools)pools.visible=night
  foxes&&(foxes.visible=night)
  birds&&(birds.visible=!night);wings&&(wings.visible=!night)
  for(const mesh of movingMeshes){
   mesh.instanceMatrix.needsUpdate=true
   if(mesh.instanceColor&&(mesh===carLamps||mesh===lamps))mesh.instanceColor.needsUpdate=true
  }
 }
 draw(1)
 root.userData.counts={blackCabs:taxiKinds.filter(Boolean).length,walkingOfficers:officerCount,cars:routes.cars.length,cycles:cycleRoutes.length,couriers:courier<0?0:1,motorbikes:motorRoutes.length,streetlights:lampSites.length,people:pedestrians.length,walkingPairs:pedestrians.length-routeCount,shoppers:shopper>=0?1:0,prams:pusher>=0?1:0,scooters:rider>=0?1:0,joggers:pedestrians.filter(p=>p.jog).length,dogs:dogCount,foxes:routes.foxes.length,birds:birdCount,flyingBirds:flying,narrowboats:routes.boats.length,trains:routes.train?1:0,signals:signalRoutes.length*2,responseMiniatures:responseKinds.filter(Boolean).length}
 // Only called on demand by Places. A zero matrix belongs to a hidden
 // or unclaimed road user, so never treat it as a stop at the map origin.
 function lifeTarget(kind:MovingLife,near?:THREE.Vector3){
  // Follow the person, whose index is stable even when road traffic is cleared.
  const walker=kind==='pram'?pusher:kind==='scooter'?rider:undefined
  if(walker===-1)return null
  const mesh=kind==='cycle'||kind==='courier'?cycles:kind==='jogger'||walker!==undefined?people:kind==='boat'?boats:kind==='dog'?dogs:foxes
  const targets=kind==='emergency'?responseMeshes.values():[mesh]
  let closest:LifeTarget|null=null
  const point=new THREE.Vector3()
  for(const target of targets){
   if(!target)continue
   for(let i=0;i<target.count;i++){
    if(walker!==undefined&&i!==walker)continue
    if(kind==='jogger'&&!pedestrians[i].jog)continue
    if(kind==='courier'&&i!==courier)continue
    target.getMatrixAt(i,responsePose)
    if(responsePose.elements[15]!==1)continue
    point.setFromMatrixPosition(responsePose)
    if(!near||!closest||point.distanceToSquared(near)<closest.point.distanceToSquared(near)){
     closest={point:point.clone(),batch:target.name,index:i}
     if(!near)break
    }
   }
  }
  return closest
 }
 // Store only the instance address outside the cell so eviction can release its meshes.
 function readTarget(target:LifeTarget){
  const mesh=root.getObjectByName(target.batch) as THREE.InstancedMesh|undefined
  if(!mesh||target.index>=mesh.count)return null
  mesh.getMatrixAt(target.index,responsePose)
  return responsePose.elements[15]===1?target.point.setFromMatrixPosition(responsePose):null
 }
 return {root,routes,lifeTarget,readTarget,clearTraffic(){
  traffic.release(scope)
  for(const mesh of [cars,taxis,axles,carLamps,...responseMeshes.values(),cycles,motors,cycleLegs,spokes])if(mesh){
   // The walking equipment shares both batches but belongs to pedestrians.
   const count=mesh===axles?carAxles:mesh===cycleLegs?bikeParts:mesh.count
   mesh.instanceMatrix.array.fill(0,0,count*16)
   mesh.instanceMatrix.needsUpdate=true
  }
 },setTrains(value:boolean){if(trains)trains.visible=value},setNight(value:boolean){night=value;if(carLamps)carLamps.visible=night;foxes&&(foxes.visible=night);birds&&(birds.visible=!night);wings&&(wings.visible=!night);bulbs&&(bulbs.visible=night);pools&&(pools.visible=night)},animate(delta:number,activity:boolean,runTrain:boolean){if(activity)time+=delta;if(runTrain)railTime+=delta;if(activity||runTrain)draw(delta,activity)},dispose(){traffic.release(scope);meshes.forEach(m=>m.dispose());root.clear()}}
}
