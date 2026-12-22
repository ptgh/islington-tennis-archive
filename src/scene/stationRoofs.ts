import * as THREE from 'three'
import {containsPoint,type GeoFeature} from './boroughGeometry.ts'
import type {LandmarkParts} from './londonArchitecture.ts'

/** Origin at the south end. Local depth increases north along the platforms.
 * The two terminus axes follow the stored south elevations, in borough units. */
export const pancrasAngle=Math.atan2(3.3522,7.4755)
export const kingsAngle=-Math.atan2(.2952,6.7006)
export function stationPoint(kings:boolean,x:number,depth:number){
 const angle=kings?kingsAngle:pancrasAngle,c=Math.cos(angle),s=Math.sin(angle)
 return new THREE.Vector2((kings?-57.43:-73.781)+x*c-depth*s,(kings?200.71:211.1409)-x*s-depth*c)
}

/** Roof panels, end screens and framing use the existing cell batches. Ribs
 * share vertices with the cladding profile so the eaves meet on both sides. */
export function addStationRoofs(feature:GeoFeature,kings:boolean,eaves:number,height:number,api:LandmarkParts){
 const {roof,glass,trim,metal,collect,part}=api
 const inside=({x,z}:THREE.Vector3)=>containsPoint(x,z,feature.points)&&!feature.holes?.some(h=>containsPoint(x,z,h))
 const surfaces=new Map<THREE.Material,{position:number[];uv:number[]}>()
 function face(m:THREE.Material,a:THREE.Vector3,b:THREE.Vector3,c:THREE.Vector3){
  const sheet=surfaces.get(m)??{position:[],uv:[]}
  for(const p of [a,b,c]){
   sheet.position.push(p.x,p.y,p.z)
   sheet.uv.push(p.x,p.z)
  }
  surfaces.set(m,sheet)
 }
 function beam(a:THREE.Vector3,b:THREE.Vector3,width:number,m=trim){
  const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z
  part(m,(a.x+b.x)/2,(a.y+b.y)/2+width*.43,(a.z+b.z)/2,Math.hypot(dx,dy,dz)+width*.3,width,width,
   -Math.atan2(dz,dx),Math.atan2(dy,Math.hypot(dx,dz)))
 }
 function fascia(a:THREE.Vector3,b:THREE.Vector3){
  const footA=a.clone().setY(eaves+.015),footB=b.clone().setY(eaves+.015)
  face(glass,a,footA,b);face(glass,b,footA,footB)
 }
 // Small roof lanterns break up the flat side wings. Keep all four
 // corners inside the source wall, away from the main barrel vault.
 function lantern(u:number,d:number){
  const p=stationPoint(kings,u,d),angle=kings?kingsAngle:pancrasAngle
  for(const du of [-.28,.28])for(const dd of [-.73,.73]){
   const c=stationPoint(kings,u+du,d+dd)
   if(!inside(new THREE.Vector3(c.x,0,c.y)))return
  }
  part(metal,p.x,eaves+.067,p.y,.56,.098,1.46,angle)
  part(glass,p.x,eaves+.126,p.y,.47,.025,1.36,angle)
  for(const offset of [-.46,0,.46]){
   const bar=stationPoint(kings,u,d+offset)
   part(trim,bar.x,eaves+.15,bar.y,.544,.022,.026,angle)
  }
 }
 function barrel(centre:number,width:number,front:number,length:number,rise:number,rows:number){
  const steps=24,base=eaves+.048
  const profile=(col:number,row:number)=>{
   const angle=Math.PI*col/steps
   const p=stationPoint(kings,centre-Math.cos(angle)*width/2,front+length*row/rows)
   return new THREE.Vector3(p.x,base+Math.sin(angle)*rise,p.y)
  }
  const grid=Array.from({length:rows+1},(_,row)=>Array.from({length:steps+1},(_,col)=>profile(col,row)))
  // No projecting corners or overhangs above a cut-out in a mapped wall.
  if(!grid.every(row=>row.every(inside)))return
  for(let col=0;col<steps;col++){
   const light=kings?col>=9&&col<15:col>=7&&col<17
   const finish=light?glass:roof
   for(let row=0;row<rows;row++){
    const a=grid[row][col],b=grid[row][col+1],c=grid[row+1][col+1],d=grid[row+1][col]
    face(finish,a,b,c);face(finish,a,c,d)
   }
   for(let row=0;row<=rows;row++){
    if(light||row%2===0)beam(grid[row][col],grid[row][col+1],row%2===0?.034:.018)
   }
   if(col%3===0||(!kings&&(col===7||col===17))){
    beam(grid[0][col],grid[rows][col],col===12?.048:.026,light?trim:metal)
   }
   for(const row of [0,rows]){
    const foot=grid[row][12].clone().setY(base)
    const a=grid[row][col],b=grid[row][col+1]
    if(row===0)face(kings?api.stationBrick:glass,foot,b,a)
    else face(glass,foot,a,b)
    if(col>0&&col%2===0&&(!kings||row>0))beam(a,a.clone().setY(base),.022,metal)
   }
  }
  beam(grid[0][steps],grid[rows][steps],.034,metal)
 }
 if(kings){
  for(const side of [-1,1])barrel(side*1.71,3.16,.07,24.62,height*.255,24)
  for(let i=0;i<4;i++)lantern(-4.2,15.45+i*2.2)
  // The western concourse fans out from a low funnel. Alternate half-bays
  // to make a continuous triangular steel lattice above the curved frontage.
  const rings=7,bays=22
  const centre=new THREE.Vector3(-61.96,eaves+.075,193.2)
  let previous=[centre]
  for(let row=1;row<=rings;row++){
   const t=row/rings
   const ring=Array.from({length:bays+1},(_,j)=>{
    const angle=Math.PI*((j+(j>0&&j<bays&&row%2?.5:0))/bays-.5)
    // The hotel cuts into the south-west rim. Shorten only those spokes
    // instead of cutting entire triangular panels out of the fan.
    const at=(r:number)=>new THREE.Vector3(centre.x-r*Math.cos(angle),centre.y+.70*Math.sqrt(t)-.53*t*t,centre.z+r*Math.sin(angle))
    let radius=t*6.76
    while(radius>0&&!inside(at(radius)))radius-=.035
    return at(radius)
   })
   for(let j=0;j<bays;j++){
    const a=previous[j]??centre,b=ring[j],c=ring[j+1],d=previous[j+1]??centre
    if(![a,b,c,d].every(inside))continue
    const finish=row<=2||row===6?glass:roof
    if(row===1||row%2===0){
     face(finish,a,b,c)
     if(row>1){face(finish,a,c,d);beam(a,c,.021)}
    }else{
     face(finish,a,b,d);face(finish,d,b,c);beam(b,d,.021)
    }
    beam(a,b,.025);beam(b,c,row===rings?.046:.019)
    if(!j)fascia(a,b)
    if(j===bays-1){beam(d,c,.025);fascia(c,d)}
    if(row===rings){
     fascia(b,c)
     beam(b,b.clone().setY(eaves),.039,metal)
    }
   }
   previous=ring
  }
 }else{
  // The Barlow span and lower northern extension have different envelopes.
  barrel(3.84,7.34,.37,20.94,height*.425,28)
  for(let i=0;i<6;i++)lantern(-.89,7.96+i*2.23)
  const point=(x:number,d:number,y:number)=>{
   const p=stationPoint(false,x,d)
   return new THREE.Vector3(p.x,eaves+y,p.y)
  }
  for(let bay=0;bay<6;bay++){
   const x=-1.24+bay*1.68
   const strip=[point(x,21.71,.074),point(x+.56,21.71,.212),point(x+.96,21.71,.212),point(x+1.56,21.71,.074)]
   const end=strip.map((p,i)=>point(x+[0,.56,.96,1.56][i],44.1,p.y-eaves))
   if(![...strip,...end].every(inside))continue
   for(let i=0;i<3;i++){
    const m=i===1?glass:roof
    face(m,strip[i],strip[i+1],end[i+1]);face(m,strip[i],end[i+1],end[i])
    beam(strip[i],end[i],.03)
    for(let row=0;row<=12;row++){
     beam(strip[i].clone().lerp(end[i],row/12),strip[i+1].clone().lerp(end[i+1],row/12),.027,row%3?metal:trim)
    }
   }
   beam(strip[3],end[3],.03)
   for(let i=0;i<3;i++){fascia(strip[i],strip[i+1]);fascia(end[i+1],end[i])}
   fascia(strip[3],end[3]);fascia(end[0],strip[0])
  }
 }
 for(const [m,{position,uv}] of surfaces){
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(position,3))
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  g.computeVertexNormals();collect(m,g)
 }
}
