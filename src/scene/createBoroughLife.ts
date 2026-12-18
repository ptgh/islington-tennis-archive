import {createMapStreetlight} from './mapFurniture.ts'
import {responderKind,type ResponderKind} from './boroughResponders.ts'
import * as THREE from 'three'
import {sampleRoadRun} from './connectedRoadRuns.ts'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { lifePaths, lifePose, roadLifePose, inPolygon, type LifeRoute } from './boroughLifePaths.ts'
import type { BoroughCell } from './boroughGeometry.ts'
import { createTrafficSpace,type TrafficSpace } from './trafficSpace.ts'

type Model = ResponderKind|'car'|'cycle'|'motorbike'|'streetlight'|'streetBulb'|'person'|'leg'|'arm'|'fox'|'bird'|'wing'|'boat'|'train'|'signal'|'lamp'|'roadmark'|'cycleleg'|'spoke'|'taxi'|'officer'
/** Small, shared coloured meshes: cells own only instance buffers, not finishes. */
export function createBoroughLifeAssets() {
 const geometry={} as Record<Model,THREE.BufferGeometry>
 function model(name:Model,build:(part:(color:string,x:number,y:number,z:number,w:number,h:number,d:number,round?:boolean,angle?:number)=>void)=>void){
  const pieces:THREE.BufferGeometry[]=[]
  build((color,x,y,z,w,h,d,round=false,angle=0)=>{
   const g:THREE.BufferGeometry=round?new THREE.IcosahedronGeometry(1,1):new THREE.BoxGeometry(1,1,1)
   g.scale(w,h,d);g.rotateX(angle);g.translate(x,y,z)
   const flat=g.index?g.toNonIndexed():g;if(flat!==g)g.dispose()
   const c=new THREE.Color(color),colors=new Float32Array(flat.getAttribute('position').count*3)
   for(let i=0;i<colors.length;i+=3){colors[i]=c.r;colors[i+1]=c.g;colors[i+2]=c.b}
   flat.setAttribute('color',new THREE.BufferAttribute(colors,3));pieces.push(flat)
  })
  geometry[name]=mergeGeometries(pieces)!;pieces.forEach(g=>g.dispose())
 }
 model('car',p=>{
  p('#e1b76f',0,.085,0,.17,.09,.39);p('#46656a',0,.15,-.025,.14,.07,.22)
  p('#e1b76f',0,.19,-.025,.15,.025,.22)
  for(const x of [-.085,.085])for(const z of [-.12,.12])p('#303d39',x,.045,z,.035,.07,.07,true)
  for(const x of [-.055,.055]){p('#fff0c5',x,.09,.199,.04,.022,.008);p('#a44332',x,.09,-.199,.035,.022,.008)}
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
   for(const z of [-.068,.021])p('#5f7875',x,.17,z,.008,.06,.067)
   for(const z of [-.072,.018])p('#b9c0b3',x,.13,z,.009,.008,.025)
  }
  for(const z of [-.196,.196])p('#b9c0b3',0,.065,z,.16,.014,.006)
  p('#172b29',0,.104,.197,.069,.049,.002)
  for(const x of [-.026,-.013,0,.013,.026])p('#aeb7aa',x,.104,.1985,.004,.039,.001)
  p('#d5b55c',0,.09,-.197,.06,.02,.004)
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
  p('#57788b',0,.105,0,.055,.07,.036);p('#d6ad82',0,.166,0,.023,.026,.024,true)
 })
 // Limb geometry starts at its joint, so a stride never detaches from the body.
 model('leg',p=>p('#384b4a',0,-.035,0,.019,.07,.023))
 model('arm',p=>p('#d6ad82',0,-.0325,0,.014,.065,.017))
 for(const kind of ['cycle','motorbike'] as const)model(kind,p=>{
  const motor=kind==='motorbike'
  for(const z of [-.075,.075]){p('#303d39',0,.037,z,motor?.03:.014,.037,.037,true);p('#b9b8a7',0,.037,z,.009,.027,.027,true)}
  p(motor?'#59776b':'#b79156',0,.065,0,.025,.025,.11)
  for(const z of [-.045,.045])p('#a9ae9f',0,.065,z,.012,.07,.012,false,z<0?-.65:.65)
  p('#3a4740',0,.10,-.025,.05,.012,.045);p(motor?'#536b70':'#c9d967',0,.15,-.025,.048,.06,.035,false,.35)
  p('#d5ab85',0,.198,-.005,.022,.024,.024,true);p(motor?'#dad8c4':'#d9de73',0,.214,-.005,.028,.017,.027,true)
  p('#3c4a47',0,.085,.07,.08,.008,.012)
  for(const x of [-.027,.027]){if(motor)p('#3d514d',x,.091,-.005,.018,.065,.022,false,-.4);p('#d5ab85',x,.14,.035,.014,.07,.014,false,.8)}
  if(motor){p('#547361',0,.09,.035,.065,.045,.065,true);p('#eee5b6',0,.105,.095,.025,.025,.01)}
 })
 model('cycleleg',p=>{p('#3d514d',0,-.02,.012,.016,.04,.02);p('#3d514d',0,-.055,0,.015,.04,.018);p('#d8d7bd',0,-.077,.012,.018,.012,.03)})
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
 model('bird',p=>{p('#5c6563',0,0,0,.018,.014,.05,true);p('#e3ded0',0,.01,.018,.014,.012,.017,true)})
 model('wing',p=>p('#596661',.025,0,0,.055,.005,.027))
 model('boat',p=>{
  p('#3b514e',0,.025,0,.20,.07,1.8);p('#a7533f',0,.06,0,.195,.025,1.76)
  p('#e4d8b8',0,.13,-.03,.177,.13,1.4);p('#456a69',0,.205,-.03,.19,.025,1.45)
  for(const side of [-1,1]){
   for(const z of [-.5,-.22,.06,.34]){p('#c5c9b4',side*.09,.14,z,.008,.064,.135);p('#3d5556',side*.095,.14,z,.004,.052,.117)}
   p('#b8beb0',side*.078,.13,-.845,.008,.12,.008)
   p('#b8beb0',side*.078,.19,-.81,.008,.008,.08)
  }
  // Roof furniture and stern rails remain inside the checked 2 m x 18 m hull.
  for(const z of [-.08,.38]){p('#c8c8ac',0,.224,z,.072,.012,.12);p('#4c6663',0,.233,z,.054,.006,.098)}
  p('#b8beb0',0,.19,-.85,.16,.008,.008)
  p('#547365',0,.13,-.79,.012,.11,.012);p('#b8beb0',.025,.187,-.79,.062,.009,.012)
  p('#6c6d5c',0,.25,-.32,.035,.08,.035);p('#345851',0,.08,.8,.15,.025,.16)
  p('#4c5c51',0,.292,-.32,.05,.009,.05)
 })
 model('train',p=>{
  p('#e7ded0',0,.19,0,.25,.27,1.15);p('#ce6d37',0,.08,0,.26,.075,1.18)
  p('#72827d',0,.335,0,.27,.035,1.18)
  for(const side of [-1,1])for(const z of [-.38,-.13,.13,.38])p('#405e64',side*.128,.23,z,.006,.10,.18)
  for(const x of [-.095,.095])for(const z of [-.4,.4])p('#34403b',x,.04,z,.045,.07,.08,true)
  for(const z of [-.58,.58]){p('#405e64',0,.23,z,.20,.10,.009);p('#e3b56a',0,.12,z,.13,.025,.012)}
 })
 model('signal',p=>{p('#52635b',0,.20,0,.025,.4,.025);p('#303f36',0,.40,0,.075,.18,.055)})
 model('lamp',p=>p('#ffffff',0,0,0,.045,.045,.018,true))
 const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8})
 const lamps=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false})
 // An oval along the kerb and a small halo at the swan neck share one draw.
 // The local Z axis points into the street. Both pieces remain depth tested.
 const pool=new THREE.CircleGeometry(1,16).rotateX(-Math.PI/2).scale(.70,1,.46)
 const halo=new THREE.PlaneGeometry(.39,.39).translate(0,.479,0)
 const poolGeometry=mergeGeometries([pool,halo])!
 pool.dispose();halo.dispose()
 const poolMaterial=new THREE.MeshBasicMaterial({transparent:true,blending:THREE.AdditiveBlending,depthWrite:false})
 poolMaterial.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 lampPool;\n'+shader.vertexShader.replace('#include <project_vertex>',`
   #include <project_vertex>
   lampPool=vec3(uv*2.-1.,step(.2,position.y));
   if(lampPool.z>.5){
    vec4 head=modelViewMatrix*instanceMatrix*vec4(0.,.479,0.,1.);
    // Keep the small glow visible between street and neighbourhood zooms.
    // Cap its radius so it never becomes a map marker in the distance.
    float spread=clamp(.074/projectionMatrix[1][1],1.,2.35);
    head.xy+=vec2(position.x,position.y-.479)*spread;
    head.z+=.034;
    gl_Position=projectionMatrix*head;
   }`)
  shader.fragmentShader='varying vec3 lampPool;\n'+shader.fragmentShader.replace('#include <alphamap_fragment>',`
   #include <alphamap_fragment>
   float r2=dot(lampPool.xy,lampPool.xy);
   float halo=.13*exp(-4.7*r2)+.75*exp(-42.*r2);
   float spill=.165*exp(-4.1*r2)+.086*exp(-14.*r2);
   diffuseColor.a*=mix(spill,halo,lampPool.z)*max(0.,1.-r2);`)
 }
 poolMaterial.customProgramCacheKey=()=> 'borough-lantern-spill-v3'
 return {geometry,material,lamps,poolGeometry,poolMaterial,dispose(){Object.values(geometry).forEach(g=>g.dispose());material.dispose();lamps.dispose();poolGeometry.dispose();poolMaterial.dispose()}}
}
export type BoroughLifeAssets=ReturnType<typeof createBoroughLifeAssets>

/** Deterministic, bounded life on source roads, paths, water and surface rail.
 * Illustrative activity, never a live animal, vessel or vehicle feed. */
export function createBoroughLife(data:BoroughCell,assets:BoroughLifeAssets,traffic:TrafficSpace=createTrafficSpace()) {
 const root=new THREE.Group();root.name='Borough local life'
 const routes=lifePaths(data),transform=new THREE.Object3D(),color=new THREE.Color()
 const scope=traffic.scope(),clocks=new Map<string,number>(),wheelDistance=new Map<string,number>(),lastRoadPosition=new Map<string,{x:number;z:number}>()
 const meshes:THREE.InstancedMesh[]=[]
 function batch(name:Model,count:number){
  if(!count)return null
  const luminous=name==='lamp'||name==='streetBulb'
  const mesh=new THREE.InstancedMesh(assets.geometry[name],luminous?assets.lamps:assets.material,count)
  mesh.name=`Borough ${name}`;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.instanceMatrix.array.fill(0)
  mesh.castShadow=['car','boat','train'].includes(name);mesh.receiveShadow=!luminous
  // Cells already perform view culling; moving instances must not retain their
  // initial tiny bounding sphere and disappear partway through their journey.
  mesh.frustumCulled=false;root.add(mesh);meshes.push(mesh);return mesh
 }
 const cars=batch('car',routes.cars.length),people=batch('person',routes.walkers.length),foxes=batch('fox',routes.foxes.length),birds=batch('bird',routes.birds.length),wings=batch('wing',routes.birds.length*2),boats=batch('boat',routes.boats.length),trains=batch('train',routes.train?3:0)
 const responseKinds=routes.cars.map((r,i)=>responderKind(r.seed,i)),responseMeshes=new Map<ResponderKind,THREE.InstancedMesh>(),responsePose=new THREE.Matrix4()
 for(const kind of new Set(responseKinds))if(kind){const mesh=batch(kind,routes.cars.length);if(mesh)responseMeshes.set(kind,mesh)}
 const taxiKinds=routes.cars.map((r,i)=>!responseKinds[i]&&r.seed%4===0),taxis=batch('taxi',taxiKinds.some(Boolean)?routes.cars.length:0)
 const officerKinds=routes.walkers.map(r=>r.seed%13===0),officers=batch('officer',officerKinds.some(Boolean)?routes.walkers.length:0)
 const carLamps=batch('lamp',routes.cars.length*4)
 if(carLamps)carLamps.name='Borough vehicle lights'
 const legs=batch('leg',routes.walkers.length*2),arms=batch('arm',routes.walkers.length*2)
 const cycleRoutes=routes.cycles,motorRoutes=routes.motors
 const cycleLegs=batch('cycleleg',cycleRoutes.length*2),spokes=batch('spoke',cycleRoutes.length*2)
 const cycles=batch('cycle',cycleRoutes.length),motors=batch('motorbike',motorRoutes.length)
 // Keep posts on the pavement and turn the arm and pool back over the road.
 const lampSites=routes.cars.flatMap(r=>[.25,.75].map((t,i)=>{const {x,z,dx,dz}=sampleRoadRun(r,r.length*t),side=i?1:-1,offset=r.width/2+.08;return {x:x-dz*offset*side,z:z+dx*offset*side,heading:Math.atan2(dz*side,-dx*side)}})).filter(p=>![...data.buildings,...data.water].some(f=>inPolygon(p.x,p.z,f)))
 const streetlights=batch('streetlight',lampSites.length),bulbs=batch('streetBulb',lampSites.length)
 if(bulbs)bulbs.name='Borough streetlight bulbs'
 const pools=lampSites.length?new THREE.InstancedMesh(assets.poolGeometry,assets.poolMaterial,lampSites.length):null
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
   if(traffic.move(scope+key,{x:p.x,z:p.z,heading:p.heading,halfWidth,halfLength})){clocks.set(key,clock);const previous=lastRoadPosition.get(key);if(previous)wheelDistance.set(key,(wheelDistance.get(key)??0)+Math.hypot(p.x-previous.x,p.z-previous.z));lastRoadPosition.set(key,p);put(mesh,i,p.x,.015,p.z,p.heading)}
  }
  routes.cars.forEach((r,i)=>{
   const key='car'+i,before=wheelDistance.get(key)??0
   vehicle(cars,r,i,key,.50,.103,.20)
   // Read the accepted body transform: a blocked car's lights must not travel
   // ahead along its planned route, and released cells must leave no ghosts.
   cars?.getMatrixAt(i,transform.matrix)
   if(carLamps&&transform.matrix.elements[15]===1){
    const body=transform.matrix.elements,x=body[12],y=body[13],z=body[14],dx=body[8],dz=body[10]
    if(roadDelta>0)braking.set(key,(wheelDistance.get(key)??0)===before)
    const stopped=braking.get(key)??false
    for(const end of [-1,1])for(const side of [-1,1]){const index=i*4+(end===1?2:0)+(side===1?1:0);put(carLamps,index,x+dz*side*.055+dx*end*.204,y+.09,z-dx*side*.055+dz*end*.204,Math.atan2(dx,dz)+(end<0?Math.PI:0),end<0?.65:.7);carLamps.setColorAt(index,color.set(end>0?'#fff0c5':stopped?'#ed543c':'#8e3026'))}
   }
   if(taxiKinds[i]){cars?.getMatrixAt(i,responsePose);taxis?.setMatrixAt(i,responsePose)}
   const response=responseKinds[i];if(response){cars?.getMatrixAt(i,responsePose);responseMeshes.get(response)?.setMatrixAt(i,responsePose)}
   cars?.setColorAt(i,color.set(response==='responseFire'?'#ef8b74':response?'#edf1eb':['#e3b872','#c7d0bf','#9fb8ba'][r.seed%3]))
  })
  cycleRoutes.forEach((r,i)=>{
   const key='cycle'+i;vehicle(cycles,r,i,key,.24,.045,.12);if(!clocks.has(key))return;cycles?.getMatrixAt(i,transform.matrix);if(transform.matrix.elements[15]!==1)return
   const p=roadLifePose(r,clocks.get(key)!, .24,2),phase=(wheelDistance.get(key)??0)/.037,dx=Math.sin(p.heading),dz=Math.cos(p.heading)
   for(const side of [-1,1]){const index=i*2+(side===1?1:0);put(cycleLegs,index,p.x+dz*side*.025-dx*.025,.137,p.z-dx*side*.025-dz*.025,p.heading,1,0,.15+Math.sin(phase*.65+(side<0?Math.PI:0))*.5);put(spokes,index,p.x+dx*side*.075,.052,p.z+dz*side*.075,p.heading,1,0,phase)}
  })
  motorRoutes.forEach((r,i)=>vehicle(motors,r,i,'motor'+i,.40,.05,.12))
  routes.walkers.forEach((r,i)=>{
   const pause=2+i%3,pose=lifePose(r,time,.13,pause),y=.015+(pose.stopped?0:Math.abs(Math.sin(time*7+i))*.004),p=run(people,r,i,.13,y,'person',roadDelta,pause),yaw=headings.get('person'+i)??p.heading
   if(officerKinds[i]){people?.getMatrixAt(i,responsePose);officers?.setMatrixAt(i,responsePose)}
   const stride=p.stopped?0:Math.sin(time*7+i)*.42
   for(const side of [-1,1]){
    const index=i*2+(side===1?1:0),dx=Math.cos(yaw)*side,dz=-Math.sin(yaw)*side
    put(legs,index,p.x+dx*.017,y+.08,p.z+dz*.017,yaw,1,0,stride*side)
    put(arms,index,p.x+dx*.037,y+.1325,p.z+dz*.037,yaw,1,0,-stride*side*.7)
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
   const angle=time*.24+i*2+b.seed%20,x=b.x+Math.cos(angle)*b.radius,z=b.z+Math.sin(angle)*b.radius,y=1.8+Math.sin(time*.7+i)*.12,yaw=-angle
   put(birds,i,x,y,z,yaw)
   for(const side of [-1,1])put(wings,i*2+(side===1?1:0),x,y,z,yaw+(side<0?Math.PI:0),1,Math.sin(time*8+i)*.65)
  })
  if(routes.train){
   const r=routes.train,trim=2.05,dx=(r.b[0]-r.a[0])/r.length,dz=(r.b[1]-r.a[1])/r.length
   const safe={...r,a:[r.a[0]+dx*trim,r.a[1]+dz*trim],b:[r.b[0]-dx*trim,r.b[1]-dz*trim],length:r.length-trim*2}
   const p=lifePose(safe,railTime,.9,4),angle=Math.atan2(dx,dz)
   for(let i=0;i<3;i++){const offset=(i-1)*1.28;put(trains,i,p.x+dx*offset,.02,p.z+dz*offset,angle)}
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
  for(const mesh of movingMeshes){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true}
 }
 draw(1)
 root.userData.counts={blackCabs:taxiKinds.filter(Boolean).length,walkingOfficers:officerKinds.filter(Boolean).length,cars:routes.cars.length,cycles:cycleRoutes.length,motorbikes:motorRoutes.length,streetlights:lampSites.length,people:routes.walkers.length,foxes:routes.foxes.length,birds:routes.birds.length,narrowboats:routes.boats.length,trains:routes.train?1:0,signals:signalRoutes.length*2,responseMiniatures:responseKinds.filter(Boolean).length}
 return {root,routes,lifeLocation(kind:'cycle'|'fox'|'emergency'){if(kind==='emergency'){for(const mesh of responseMeshes.values())for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,responsePose);if(responsePose.elements[15]===1)return new THREE.Vector3().setFromMatrixPosition(responsePose)}return null}const mesh=kind==='cycle'?cycles:foxes;if(!mesh)return null;for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,transform.matrix);if(transform.matrix.elements[15]===1)return new THREE.Vector3().setFromMatrixPosition(transform.matrix)}return null},clearTraffic(){traffic.release(scope);for(const mesh of [cars,taxis,carLamps,...responseMeshes.values(),cycles,motors,cycleLegs,spokes])if(mesh){mesh.instanceMatrix.array.fill(0);mesh.instanceMatrix.needsUpdate=true}},setTrains(value:boolean){if(trains)trains.visible=value},setNight(value:boolean){night=value;if(carLamps)carLamps.visible=night;foxes&&(foxes.visible=night);birds&&(birds.visible=!night);wings&&(wings.visible=!night);bulbs&&(bulbs.visible=night);pools&&(pools.visible=night)},animate(delta:number,activity:boolean,runTrain:boolean){if(activity)time+=delta;if(runTrain)railTime+=delta;if(activity||runTrain)draw(delta,activity)},dispose(){traffic.release(scope);meshes.forEach(m=>m.dispose());root.clear()}}
}
