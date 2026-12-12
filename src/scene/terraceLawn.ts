import type { GeoFeature } from './boroughGeometry.ts'

// Illustrative lawn behind a short wall, with a metre of paving at the house.
// The offline clearance check and the renderer must use the same rectangle.
export function terraceLawn(f:GeoFeature,edge:number,depth:number){
 const p=f.points,a=p[edge-1],b=p[edge]
 if(!a||!b)return
 const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz)
 if(length<.43||length>.92)return
 const side=Math.sign(p.slice(1).reduce((sum,q,i)=>sum+p[i][0]*q[1]-q[0]*p[i][1],0))
 if(!side)return
 const nx=side*dz/length,nz=-side*dx/length,offset=.10+depth/2
 const x=(a[0]+b[0])/2+nx*offset,z=(a[1]+b[1])/2+nz*offset
 // Shorten the far end within the checked plot, keeping the house end fixed.
 const inset=(Number(f.id)%7)*.026
 return {x:x-nx*inset/2,z:z-nz*inset/2,nx,nz,width:length-.036,depth:depth-inset,angle:Math.atan2(nx,nz)}
}

export type Lawn=NonNullable<ReturnType<typeof terraceLawn>>

// Check the trunk centres from all cells before baking a hedge.
export function hedgeBlocked({x,z,nx,nz,width,depth}:Lawn,trees:number[][]){
 return trees.some(([px,pz])=>{
  if(Math.abs(px-x)>1.1||Math.abs(pz-z)>1.1)return false
  const u=(px-x)*nz-(pz-z)*nx,v=(px-x)*nx+(pz-z)*nz
  return (Math.abs(u-width/2+.025)<.07&&Math.abs(v)<depth/2)||
   (Math.abs(v-depth/2+.03)<.07&&Math.abs(u)<width/2+.04)
 })
}
