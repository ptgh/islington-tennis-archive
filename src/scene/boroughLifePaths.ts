import { boroughBounds, boroughCourts, boroughGeography, containsPoint, roofBounds, westernLimit, type BoroughCell, type GeoFeature } from './boroughGeometry.ts'
import { boroughAmenities } from '../data/boroughAmenities.ts'
import { projectPoint } from './courtGeometry.ts'
import {connectRoadRun,sampleRoadRun} from './connectedRoadRuns.ts'
import { boroughRoadProfile } from './boroughStreetEdges.ts'

export type LifeRoute = { a: number[]; b: number[]; length: number; width: number; seed: number; sourceId?:string; points?:number[][]; distances?:number[] }
const hash=(id:string|number)=>{let h=2166136261;for(const c of String(id))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0}
export const inPolygon=(x:number,z:number,f:GeoFeature)=>containsPoint(x,z,f.points)&&!(f.holes??[]).some(h=>containsPoint(x,z,h))
const route=(a:number[],b:number[],width:number,seed:number):LifeRoute=>({a,b,width,seed,length:Math.hypot(b[0]-a[0],b[1]-a[1])})

/** Clip a source edge against the whole oriented boat hull (including margin). */
function hullCutsEdge(x:number,z:number,dx:number,dz:number,a:number[],b:number[],padding=0){
 const u=(p:number[])=>-(p[0]-x)*dz+(p[1]-z)*dx,v=(p:number[])=>(p[0]-x)*dx+(p[1]-z)*dz
 let lo=0,hi=1
 for(const [start,end,limit] of [[u(a),u(b),.12+padding],[v(a),v(b),.95+padding]]){
  const step=end-start
  if(Math.abs(step)<1e-10){if(Math.abs(start)>limit)return false;continue}
  const first=(-limit-start)/step,last=(limit-start)/step
  lo=Math.max(lo,Math.min(first,last));hi=Math.min(hi,Math.max(first,last));if(lo>hi)return false
 }
 return true
}

const RUN_CLEARANCE=.6
const runSamples=(run:LifeRoute)=>Array.from({length:Math.ceil(run.length/.25)+1},(_,i)=>sampleRoadRun(run,i*.25))
function runsConflict(a:LifeRoute,b:LifeRoute){const others=runSamples(b);return runSamples(a).some(p=>others.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<RUN_CLEARANCE))}

/** Include rounded street ends as well as the carriageway. A zero-length
 * edge is a point obstacle such as a mapped tree trunk. */
function nearEdge(x:number,z:number,{a,b,width}:{a:number[];b:number[];width:number},margin:number){
 const dx=b[0]-a[0],dz=b[1]-a[1],px=x-a[0],pz=z-a[1]
 const t=Math.max(0,Math.min(1,(px*dx+pz*dz)/(dx*dx+dz*dz||1)))
 return (px-dx*t)**2+(pz-dz*t)**2<(width/2+margin)**2
}

/** Local collision buckets keep construction bounded even in dense source cells. */
export function lifePaths(data:BoroughCell) {
 const grid=new Map<string,GeoFeature[]>(),size=2
 const obstacles=[...data.buildings,...data.water,...boroughCourts.map(c=>({id:c.id,points:c.points}))]
 for(const f of obstacles){
  const xs=f.points.map(p=>p[0]),zs=f.points.map(p=>p[1])
  for(let x=Math.floor(Math.min(...xs)/size);x<=Math.floor(Math.max(...xs)/size);x++)for(let z=Math.floor(Math.min(...zs)/size);z<=Math.floor(Math.max(...zs)/size);z++){
   const key=`${x},${z}`,list=grid.get(key)??[];list.push(f);grid.set(key,list)
  }
 }
 const waterFeatures=new Set(data.water)
 const clear=(x:number,z:number,r=.1)=>{
  for(const [dx,dz] of [[0,0],[-r,-r],[r,-r],[-r,r],[r,r]])for(const f of grid.get(`${Math.floor((x+dx)/size)},${Math.floor((z+dz)/size)}`)??[])if(inPolygon(x+dx,z+dz,f))return false
  return true
 }
 function safeRun(candidate:LifeRoute,radius:number,offset=0,inside?:(x:number,z:number)=>boolean):LifeRoute|null {
  const {a,b,length}=candidate;if(length<radius*4+.5)return null
  const dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length,step=.15,n=Math.ceil(length/step)
  let start=-1,bestStart=0,bestEnd=0
  for(let i=0;i<=n;i++){
   const t=i/n,x=a[0]+dx*length*t-dz*offset,z=a[1]+dz*length*t+dx*offset
   const good=clear(x,z,radius)&&(!inside||inside(x,z))
   if(good&&start<0)start=i
   if((!good||i===n)&&start>=0){const end=good?i:i-1;if(end-start>bestEnd-bestStart){bestStart=start;bestEnd=end}start=-1}
  }
  const trim=radius+.08,from=bestStart/n*length+trim,to=bestEnd/n*length-trim
  if(to-from<.6)return null
  return {...route([a[0]+dx*from-dz*offset,a[1]+dz*from+dx*offset],[a[0]+dx*to-dz*offset,a[1]+dz*to+dx*offset],candidate.width,candidate.seed),sourceId:candidate.sourceId}
 }
 const roadSegments=data.roads.flatMap(f=>f.points.slice(1).map((b,i)=>({...route(f.points[i],b,boroughRoadProfile(f.kind).width,hash(f.id)),kind:f.kind??'',id:String(f.id).split(':')[0],sourceId:String(f.id).split(':')[0]}))).filter(r=>r.length>1)
 const select=(walking:boolean,limit:number)=>{
  const out:LifeRoute[]=[],seen=new Set<string>()
  const candidates=roadSegments.filter(r=>walking||(!boroughRoadProfile(r.kind).walking&&!['construction','proposed','motorway','motorway_link'].includes(r.kind))).sort((a,b)=>{
   const priority=(r:typeof a)=>walking?(boroughRoadProfile(r.kind).walking?100:0):(r.width>=.75?100:0)
   return priority(b)-priority(a)||b.length-a.length||a.seed-b.seed
  }).slice(0,100)
  for(const r of candidates){
   if(out.length===limit)break
   if(seen.has(r.id))continue
   const footway=boroughRoadProfile(r.kind).walking
   const safe=safeRun(r,walking?.055:.25,walking&&!footway?r.width/2+.07:0)
   if(!safe||safe.length<(walking?1:2.5))continue
   if(out.some(p=>Math.hypot((p.a[0]+p.b[0]-safe.a[0]-safe.b[0])/2,(p.a[1]+p.b[1]-safe.a[1]-safe.b[1])/2)<2))continue
   const run=walking?safe:connectRoadRun(safe,data.roads,clear)
   // Road users shuttle on fixed runs and wait for clear space. Two runs that cross
   // or share a junction can therefore hold each other up for good, so keep them apart.
   if(!walking&&out.some(other=>runsConflict(run,other)))continue
   out.push(run);seen.add(r.id)
  }
  return out
 }
 const roadUsers=select(false,10),cars=roadUsers.slice(0,6),cycles=roadUsers.slice(6,9),motors=roadUsers.slice(9,10),walkers=select(true,12)
 // Long park paths often take every walking slot. Keep those runs and use
 // a few separate pavements, away from junctions and roads with lamp posts.
 function pavementWalks(){
  const pavements:LifeRoute[]=[],occupied=new Set([...cars,...walkers].map(r=>r.sourceId))
  const candidates=roadSegments.filter(r=>r.length>2&&!occupied.has(r.id)&&['residential','unclassified','living_street','tertiary','secondary','primary'].includes(r.kind))
   .sort((a,b)=>b.length-a.length).slice(0,48)
  if(!candidates.length)return pavements
  // Imported street and rail segments belong to their midpoint cell and
  // can reach a quarter of a cell either side, plus the carriageway width.
  const span=boroughGeography.cellSize,reach=span/4-.5,{a,b}=candidates[0]
  const ix=Math.floor((a[0]+b[0])/(2*span)),iz=Math.floor((a[1]+b[1])/(2*span))
  const cx=(ix+.5)*span,cz=(iz+.5)*span,cell=ix+'_'+iz
  const edges=[...data.roads,...data.railways].filter(f=>!boroughRoadProfile(f.kind).walking).flatMap(f=>
   f.points.slice(1).map((b,i)=>({a:f.points[i],b,width:f.kind==='rail'?.3:boroughRoadProfile(f.kind).width})))
  for(const stop of boroughAmenities.busStops)if(stop.cell===cell){
   const p=projectPoint(stop.lng,stop.lat);edges.push({a:p,b:p,width:.14})
  }
  for(const t of data.trees)edges.push({a:t.points[0],b:t.points[0],width:.14})
  for(const {a,b} of walkers)edges.push({a,b,width:.14})
  for(const r of candidates){
   if(pavements.length===4)break
   if(occupied.has(r.id))continue
   const offset=(r.width/2+.07)*(r.seed%2?1:-1)
   const left=Math.min(r.a[0],r.b[0])-1,right=Math.max(r.a[0],r.b[0])+1
   const top=Math.min(r.a[1],r.b[1])-1,bottom=Math.max(r.a[1],r.b[1])+1
   if(left>cx+reach||right<cx-reach||top>cz+reach||bottom<cz-reach)continue
   const nearby=edges.filter(({a,b})=>Math.max(a[0],b[0])>=left&&Math.min(a[0],b[0])<=right&&Math.max(a[1],b[1])>=top&&Math.min(a[1],b[1])<=bottom)
   const safe=safeRun(r,.055,offset,(x,z)=>Math.abs(x-cx)<reach&&Math.abs(z-cz)<reach&&
    z>boroughBounds.minZ+.1&&z<boroughBounds.maxZ-.1&&x>westernLimit(z)+.1&&x<boroughBounds.maxX-.1&&
    !nearby.some(edge=>nearEdge(x,z,edge,.06)))
   if(!safe||safe.length<1.6)continue
   pavements.push(safe);occupied.add(r.id)
   edges.push({a:safe.a,b:safe.b,width:.14})
  }
  return pavements
 }
 const train=data.railways.flatMap(f=>f.points.slice(1).map((b,i)=>route(f.points[i],b,.3,hash(f.id)))).sort((a,b)=>b.length-a.length).slice(0,20).map(r=>safeRun(r,.22)).find((r):r is LifeRoute=>!!r&&r.length>6)??null
 const transportGrid=new Map<string,{a:number[];b:number[];width:number;length:number}[]>()
 for(const f of data.water.length?[...data.roads,...data.railways]:[])for(let i=1;i<f.points.length;i++){
  const a=f.points[i-1],b=f.points[i],width=f.kind==='rail'?.3:boroughRoadProfile(f.kind).width,length=Math.hypot(b[0]-a[0],b[1]-a[1]);if(length<.001)continue
  for(let x=Math.floor((Math.min(a[0],b[0])-width)/size);x<=Math.floor((Math.max(a[0],b[0])+width)/size);x++)for(let z=Math.floor((Math.min(a[1],b[1])-width)/size);z<=Math.floor((Math.max(a[1],b[1])+width)/size);z++){
   const key=`${x},${z}`,list=transportGrid.get(key)??[];list.push({a,b,width,length});transportGrid.set(key,list)
  }
 }
 function hullIsClear(x:number,z:number,dx:number,dz:number,water:GeoFeature){
  const corners=[-1,1].flatMap(end=>[-1,1].map(side=>[x+dx*end*.95-dz*side*.12,z+dz*end*.95+dx*side*.12]))
  if(!corners.every(([px,pz])=>inPolygon(px,pz,water)))return false
  // A concave bank or an island can cut between corners; test every ring edge.
  for(const ring of [water.points,...water.holes??[]])for(let i=1;i<ring.length;i++)if(hullCutsEdge(x,z,dx,dz,ring[i-1],ring[i]))return false
  const rx=Math.abs(dx)*.95+Math.abs(dz)*.12,rz=Math.abs(dz)*.95+Math.abs(dx)*.12
  const seen=new Set<GeoFeature>(),crossings=new Set<{a:number[];b:number[];width:number;length:number}>()
  for(let bx=Math.floor((x-rx)/size);bx<=Math.floor((x+rx)/size);bx++)for(let bz=Math.floor((z-rz)/size);bz<=Math.floor((z+rz)/size);bz++){
   const key=`${bx},${bz}`
   for(const f of grid.get(key)??[])if(!waterFeatures.has(f))seen.add(f)
   for(const edge of transportGrid.get(key)??[])crossings.add(edge)
  }
  for(const f of seen){
   if(inPolygon(x,z,f))return false
   for(const ring of [f.points,...f.holes??[]])for(let i=1;i<ring.length;i++)if(hullCutsEdge(x,z,dx,dz,ring[i-1],ring[i]))return false
  }
  for(const edge of crossings)if(hullCutsEdge(x,z,dx,dz,edge.a,edge.b,edge.width/2+.045))return false
  return true
 }
 const waterRuns:LifeRoute[]=[]
 for(const f of data.water){
  const bounds=roofBounds(f.points),dx=Math.sin(bounds.angle),dz=Math.cos(bounds.angle),span=Math.hypot(bounds.depth,bounds.width)
  let best:LifeRoute|null=null
  // Search parallel interior chords, checking the full narrowboat footprint.
  for(const offset of [-.25,0,.25]){
   const x=bounds.x+Math.cos(bounds.angle)*bounds.width*offset,z=bounds.z-Math.sin(bounds.angle)*bounds.width*offset
   const sample=route([x-dx*span/2,z-dz*span/2],[x+dx*span/2,z+dz*span/2],.22,hash(f.id))
   const n=Math.ceil(span/.12);let start=-1
   for(let i=0;i<=n;i++){
    const t=i/n,px=sample.a[0]+dx*span*t,pz=sample.a[1]+dz*span*t
    const inside=hullIsClear(px,pz,dx,dz,f)
    if(inside&&start<0)start=i
    if((!inside||i===n)&&start>=0){const end=inside?i:i-1,a=[sample.a[0]+dx*span*start/n,sample.a[1]+dz*span*start/n],b=[sample.a[0]+dx*span*end/n,sample.a[1]+dz*span*end/n],found=route(a,b,.22,sample.seed);if(found.length>1&&(!best||found.length>best.length))best=found;start=-1}
   }
  }
  if(best)waterRuns.push(best)
 }
 const foxes:LifeRoute[]=[],birds:{x:number;z:number;radius:number;seed:number}[]=[]
 const besideRoad=(x:number,z:number)=>roadSegments.some(r=>nearEdge(x,z,r,.13))
 for(const park of data.parks.slice(0,60)){
  if(foxes.length&&birds.length>=2)break
  const bounds=roofBounds(park.points),seed=hash(park.id)
  for(let i=0;i<20;i++){
   const angle=(seed%628)/100+i*2.399,x=bounds.x+Math.cos(angle)*bounds.width*.24,z=bounds.z+Math.sin(angle)*bounds.depth*.24
   if(!inPolygon(x,z,park)||!clear(x,z,.2))continue
   if(!foxes.length&&!besideRoad(x,z)){
    const candidate=route([x-.8,z],[x+.8,z],.1,seed),safe=safeRun(candidate,.09,0,(px,pz)=>inPolygon(px,pz,park)&&!besideRoad(px,pz))
    if(safe)foxes.push(safe)
   }
   if(birds.length<2){
    const radius=Math.min(1.5,bounds.width*.2,bounds.depth*.2)
    if(radius>.3&&Array.from({length:16},(_,j)=>j*Math.PI/8).every(a=>inPolygon(x+Math.cos(a)*radius,z+Math.sin(a)*radius,park)&&clear(x+Math.cos(a)*radius,z+Math.sin(a)*radius,.1)))birds.push({x,z,radius,seed:seed+i})
   }
   if(foxes.length&&birds.length>=2)break
  }
 }
 return {cars,cycles,motors,walkers,pavements:pavementWalks(),train,boats:waterRuns.slice(0,1),foxes,birds}
}

/** Smooth endpoint turns with a short stop; no shrinking, hiding or teleporting. */
export function lifePose(path:LifeRoute,time:number,speed:number,stop=0) {
 const travel=path.length/speed,half=travel+stop,cycle=((time+path.seed%100/20)%(half*2)+half*2)%(half*2)
 const forward=cycle<half,leg=cycle%half,t=Math.min(1,leg/travel),ease=t*t*(3-2*t),u=forward?ease:1-ease
 return {x:path.a[0]+(path.b[0]-path.a[0])*u,z:path.a[1]+(path.b[1]-path.a[1])*u,heading:Math.atan2(path.b[0]-path.a[0],path.b[1]-path.a[1])+(forward?0:Math.PI),stopped:t===1,amber:t>.88&&t<1,forward,
  stopProgress:stop&&leg>travel?(leg-travel)/stop:0}
}

/** Left-hand lanes join through bounded endpoint arcs. Heading follows the arc
 * tangent, so a vehicle cannot slide sideways then spin in the carriageway.
 * The clipped source run reserves .33 units at each end for the whole body. */
export function roadLifePose(path:LifeRoute,time:number,speed:number,stop=5){
 const travel=path.length/speed,turn=2,half=travel+stop+turn;
 const clock=((time+path.seed%100/20)%(half*2)+half*2)%(half*2),forward=clock<half,leg=clock%half;
 const lane=Math.min(.125,path.width*.25);
 const t=Math.min(1,leg/travel),ease=t*t*(3-2*t),u=forward?ease:1-ease;
 const sample=sampleRoadRun(path,path.length*u);let {dx,dz}=sample;
 let x=sample.x+dz*lane*(forward?1:-1),z=sample.z-dx*lane*(forward?1:-1);
 let heading=Math.atan2(dx,dz)+(forward?0:Math.PI);
 const turning=leg>=travel+stop,stopped=leg>=travel&&!turning,amber=leg>=travel+stop-.8&&!turning;
 if(turning){const a=(leg-travel-stop)/turn*Math.PI,c=Math.cos(a),s=Math.sin(a),sign=forward?1:-1,point=forward?path.b:path.a;
  x=point[0]+sign*lane*(dz*c+dx*s);z=point[1]+sign*lane*(-dx*c+dz*s);
  heading=Math.atan2(sign*(dx*c-dz*s),sign*(dz*c+dx*s));
 }
 return {x,z,heading,stopped,amber,forward,turning};
}

export function roadFootprint(path:LifeRoute,p:ReturnType<typeof roadLifePose>,halfWidth:number,halfLength:number){
 const pose={x:p.x,z:p.z,heading:p.heading,halfWidth,halfLength}
 if(!p.turning)return pose
 // Bound the lane swing plus the body's reach at any angle through the turn.
 const [x,z]=p.forward?path.b:path.a
 const radius=Math.hypot(p.x-x,p.z-z)+Math.hypot(halfWidth,halfLength)
 return {...pose,turn:{x,z,heading:0,halfWidth:radius,halfLength:radius}}
}
