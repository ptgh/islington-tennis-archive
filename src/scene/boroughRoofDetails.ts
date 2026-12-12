import {containsPoint,roofBounds,type GeoFeature} from './boroughGeometry.ts';

function roofClearance(f:GeoFeature,x:number,z:number,radius:number){
 if(!containsPoint(x,z,f.points)||f.holes?.some(h=>containsPoint(x,z,h)))return false
 function clear(ring:number[][]){
  for(let i=1;i<ring.length;i++){
   const a=ring[i-1],b=ring[i],dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz
   const t=l2?Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/l2)):0
   if(Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)<radius)return false
  }
  return true
 }
 return clear(f.points)&&(!f.holes||f.holes.every(clear))
}

/** Illustrative shared stacks along a residential ridge. Leave a margin around
 * the full cap, including where a notch in the original wall cuts the ridge. */
export function ridgeStackSites(f:GeoFeature,bounds:ReturnType<typeof roofBounds>,extraBudget:number){
 const sites:{x:number;z:number}[]=[]
 if(bounds.depth<=.7)return sites
 const row=['terrace','residential','house'].includes(f.tags?.building??'')
 const count=row?Math.min(10,1+extraBudget,Math.max(1,Math.round(bounds.depth/1.35))):1
 const c=Math.cos(bounds.angle),s=Math.sin(bounds.angle)
 for(let i=0;i<count;i++){
  const along=count===1?Math.min(.27,bounds.depth/2-.12):bounds.depth*((i+.5)/count-.5)
  const x=bounds.x+along*s,z=bounds.z+along*c
  if(roofClearance(f,x,z,.10))sites.push({x,z})
 }
 return sites
}

/** Sparse illustrative roof furniture. A full clearance disc excludes concave
 * edges and courtyard holes, rather than trusting just a bounding-box centre. */
export function roofDetailSites(f:GeoFeature){
 const bounds=roofBounds(f.points),c=Math.cos(bounds.angle),s=Math.sin(bounds.angle),sites:{x:number;z:number;angle:number;nest:boolean}[]=[],radius=.43;
 const seed=Math.abs(Number(f.id));
 for(const [u,v] of [[0,0],[-.23,-.23],[.23,.23],[-.23,.23],[.23,-.23]]){
  const x=bounds.x+c*u*bounds.width+s*v*bounds.depth,z=bounds.z-s*u*bounds.width+c*v*bounds.depth;
  if(!roofClearance(f,x,z,radius)||sites.some(p=>Math.hypot(p.x-x,p.z-z)<1.2))continue;
  sites.push({x,z,angle:bounds.angle,nest:seed%11===0&&sites.length===0});if(sites.length===2)break;
 }
 return sites;
}
