import {containsPoint,type BoroughCell,type GeoFeature} from './boroughGeometry.ts'
import {boroughRoadProfile} from './boroughStreetEdges.ts'

function shopStreets(roads:GeoFeature[]){
 const streets:{p:number[];q:number[];r:number;front:boolean}[]=[]
 for(const road of roads){
  const {walking,width}=boroughRoadProfile(road.kind)
  if(walking&&road.kind!=='pedestrian')continue
  const front=road.kind!=='service'&&road.kind!=='track'&&road.kind!=='no'
  for(let j=1;j<road.points.length;j++)streets.push({p:road.points[j-1],q:road.points[j],r:walking?0:width/2,front})
 }
 return streets
}

/** Choose one outward wall facing a mapped street for a shop or window
 * box. Skip service yards, shared walls and narrow returns. */
export function shopWallSelector(data:BoroughCell){
 let streets:ReturnType<typeof shopStreets>|undefined
 return (f:GeoFeature,sign:number,feature:'shop'|'planter'='shop')=>{
  const use=f.tags?.building
  if(feature==='shop'){
   if(use!=='retail'&&use!=='pub')return 0
  }else if(use!=='house'&&use!=='residential'&&use!=='apartments'&&use!=='terrace')return 0
  streets??=shopStreets(data.roads)
  let edge=0,best=1.35
  walls:for(let i=1;i<f.points.length;i++){
   const a=f.points[i-1],b=f.points[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)
   if(len<(feature==='shop' ? .48 : .37)||len>2.4)continue
   const nx=sign*dz/len,nz=-sign*dx/len,x=(a[0]+b[0])/2,z=(a[1]+b[1])/2
   // Cast from the wall midpoint to the centreline. A street running
   // towards the gable is not evidence that this is the shopfront.
   let distance=best
   for(const {p,q,r,front} of streets){
    if(x+2<Math.min(p[0],q[0])||x-2>Math.max(p[0],q[0])||z+2<Math.min(p[1],q[1])||z-2>Math.max(p[1],q[1]))continue
    const left=(p[0]-x)*nz-(p[1]-z)*nx,right=(q[0]-x)*nz-(q[1]-z)*nx
    const start=(p[0]-x)*nx+(p[1]-z)*nz,end=(q[0]-x)*nx+(q[1]-z)*nz
    // Clear the full width of the blind, including around corners and service roads.
    if(r&&Math.max(left,right)>-len/2-r&&Math.min(left,right)<len/2+r&&
     Math.max(start,end)>-r&&Math.min(start,end)<.14+r)continue walls
    if(!front||left*right>0||left===right||Math.abs(right-left)<1.7*Math.abs(end-start))continue
    const gap=start+(end-start)*left/(left-right)
    if(gap>=r+.15)distance=Math.min(distance,gap)
   }
   if(distance>=best)continue
   const blocked=(along:number,out:number)=>data.buildings.some(other=>
    containsPoint(x+nx*out+nz*along,z+nz*out-nx*along,other.points))
   if(blocked(0,distance*.5)||[-1,0,1].some(side=>blocked(side*(len*.5-.035),.02)||blocked(side*(len*.5-.035),.14)))continue
   edge=i;best=distance
  }
  return edge
 }
}
