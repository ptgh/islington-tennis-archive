import * as THREE from 'three'
import type {GeoFeature} from './boroughGeometry.ts'
import {pancrasAngle,stationPoint} from './stationRoofs.ts'
import type {LandmarkParts} from './londonArchitecture.ts'

// Centre of the straight surface run east of Canonbury. The camera can fly
// here even when the cell has not streamed in yet.
export const canonburyRail = {cell:'4_0',line:'188485678:1:0',x:168.3117,z:1.09615}

/** Illustrative planting and masonry between the northern rail and the
 * backs of the terraces. Offsets in metres, measured from the source line. */
export function addCanonburyVerge(rails:GeoFeature[],api:LandmarkParts){
  const line=rails.find(r=>r.id===canonburyRail.line)
  if(!line||line.points.length!==2)return []
  const [a,b]=line.points,angle=-Math.atan2(b[1]-a[1],b[0]-a[0])
  const dx=Math.cos(angle)*.1,dz=-Math.sin(angle)*.1
  const at=(u:number,v:number)=>[canonburyRail.x+u*dx+v*dz,canonburyRail.z+u*dz-v*dx]
  const {polygon,part,insert,brick,concrete,metal,planting}=api
  // Stop the wall short of the end garden. The turf narrows around its corner.
  const edge=[[-47,6],[-46,4.5],[-43,3.7],[-27,3.6],[-9,4.3],[15,3.5],[39,3.7],[67,3.1],
    [82,3.4],[87,6],[89,10],[85,14],[-20,14],[-28,12.5],[-34,9],[-42,8.6],[-46,7.5],[-47,6]]
  polygon({id:line.id,points:edge.map(([u,v])=>at(u,v))},planting,-.004)
  const [x,z]=at(28,12)
  part(brick,x,.069,z,10.8,.14,.045,angle)
  part(concrete,x,.143,z,10.8,.014,.056,angle)
  for(const height of [.196,.235])part(metal,x,height,z,10.8,.009,.009,angle)
  for(let i=0;i<=27;i++){
    const [px,pz]=at(i*4-26,12)
    part(metal,px,.19,pz,.012,.10,.012,angle)
    if(i%2===0||i===27){
      part(brick,px,.08,pz,.076,.164,.072,angle)
      part(concrete,px,.166,pz,.087,.015,.083,angle)
    }
  }
  // Breaks in the scrub reveal the brickwork and the relay cabinets.
  const scrub:number[][]=[]
  for(const [start,count] of [[-27,5],[-12,9],[12,4],[24,8],[47,3],[58,10]]){
    for(let i=0;i<count;i++){
      const u=start+i*2.05
      scrub.push([...at(u,8.7+1.2*Math.sin(u*1.7)),u*.74])
    }
  }
  for(const u of [-42,-36,-22,-17,-8,1,5,19,26,36,41,56,67,72,79]){
    const [fx,fz]=at(u,5.9+.54*Math.cos(u))
    insert('verge',fx,-.004,fz,angle+.35*Math.sin(u),1.1,1.2+.4*Math.cos(u*2),1)
  }
  for(const [u,scale] of [[-40,1],[-38.3,.74],[14,1],[51,.83]]){
    const [cx,cz]=at(u,3.8)
    insert('relay',cx,0,cz,angle,scale)
  }
  return scrub
}

// Illustrative cross sections. Footings are in the clear gaps between the
// source tracks, including the turnouts. Use one owning cell per span.
const spans=[
 {z:158.4,posts:[-58.54,-54.72]},
 {z:162.3,posts:[-58.965,-54.27]},
 {z:166.3,posts:[-59.84,-57.55,-53.42]},
 {z:170.5,posts:[-60.76,-57.62,-52.65]},
 {z:174,posts:[-61.65,-57.76,-52.10]},
].map(({z,posts})=>posts.map(x=>new THREE.Vector2(x,z))).concat([
 {d:53.46,posts:[-1.95,3.21,7.97]},
 {d:56.7,posts:[-1.677,4.55,7.93]},
 {d:60.2,posts:[-1.52,2.5,7.75]},
].map(({d,posts})=>posts.map(u=>stationPoint(false,u,d))))

export function addRailwayGantries(cellId:string|undefined,rails:GeoFeature[],api:LandmarkParts){
 if(!cellId||!['-2_3','-2_4','-3_3','-3_4'].includes(cellId))return
 const {part,insert,metal,trim,concrete}=api
 for(const posts of spans){
  const a=posts[0],b=posts[posts.length-1],mid=a.clone().lerp(b,.5)
  const length=a.distanceTo(b),angle=-Math.atan2(b.y-a.y,b.x-a.x)
  // Rails either side of a cell seam can belong to different cells.
  // Attach each hanger to its track, but build the span just once.
  const dx=(b.x-a.x)/length,dz=(b.y-a.y)/length
  for(const f of rails)for(let i=1;i<f.points.length;i++){
   const p=f.points[i-1],q=f.points[i]
   const u=dx*(p[1]-a.y)-dz*(p[0]-a.x),v=dx*(q[1]-a.y)-dz*(q[0]-a.x)
   if((u>=0)===(v>=0))continue
   const t=u/(u-v),x=p[0]+t*(q[0]-p[0]),z=p[1]+t*(q[1]-p[1])
   const along=(x-a.x)*dx+(z-a.y)*dz
   if(along<=0||along>=length)continue
   part(metal,x,.684,z,.021,.166,.021,angle)
   part(trim,x,.694,z,.043,.06,.042,angle)
   part(metal,x,.605,z,.131,.016,.023,angle)
  }

  if(cellId!==Math.floor(mid.x/40)+'_'+Math.floor(mid.y/40))continue
  const sections=Math.round(length/.4)
  for(const p of posts){
   part(concrete,p.x,.065,p.y,.123,.13,.145,angle)
   part(metal,p.x,.463,p.y,.051,.736,.063,angle)
   part(trim,p.x,.157,p.y,.064,.059,.074,angle)
  }
  for(let i=0;i<sections;i++){
   const p=a.clone().lerp(b,(i+.5)/sections)
   insert('truss',p.x,.763,p.y,angle,length/sections/.4,1,1)
  }
 }
}

/** North of the St Pancras shed the recorded roofs straddle multiple lines.
 * Preserve each ring but keep the running space open beneath the deck. */
export function addRailDeck(f:GeoFeature,api:LandmarkParts){
 const id=Number(f.id)
 if(id<1423007800||id>1423007806||!Number.isInteger(id))return false
 const {part,polygon,metal,glass,roof,concrete}=api
 const wide=id===1423007806
 polygon(f,concrete,.783,.124);polygon(f,roof,.913)
 if(!wide&&id!==1423007800)return true
 const pier=(x:number,d:number)=>{
  const p=stationPoint(false,x,d)
  part(concrete,p.x,.368,p.y,.106,.736,.135,pancrasAngle)
  part(metal,p.x,.727,p.y,.218,.065,.145,pancrasAngle)
 }
 if(wide){
  for(const d of [48.5,51.5]){
   for(const x of [-.85,.5,1.95,3.45,4.95,6.7,7.95])pier(x,d)
   const p=stationPoint(false,3.29,d)
   part(metal,p.x,.765,p.y,9.53,.058,.108,pancrasAngle)
  }
  for(let i=0;i<7;i++){
   const x=-.96+1.38*i,p=stationPoint(false,x,50.23)
   part(metal,p.x,.948,p.y,.83,.062,3.32,pancrasAngle)
   part(glass,p.x,.983,p.y,.73,.019,3.19,pancrasAngle)
   for(let j=-3;j<=3;j++){
    const bar=stationPoint(false,x,50.23+j*.428)
    part(metal,bar.x,1,bar.y,.82,.022,.026,pancrasAngle)
   }
  }
 }else{
  for(const x of [-1.49,.48,1.98,3.51,5.105,6.70,8.1])pier(x,45.574+.019*x)
  const p=stationPoint(false,3.305,45.637)
  part(metal,p.x,.763,p.y,9.73,.069,.245,pancrasAngle+.019)
 }
 return true
}
