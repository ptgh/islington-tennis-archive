import type { GeoFeature } from './boroughGeometry.ts'

// Share the outward frame between the offline clearance check and the renderer.
function wallFrame(f:GeoFeature,edge:number,min=.43,max=.92){
 const p=f.points,a=p[edge-1],b=p[edge]
 if(!a||!b)return
 const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz)
 if(length<min||length>max)return
 const side=Math.sign(p.slice(1).reduce((sum,q,i)=>sum+p[i][0]*q[1]-q[0]*p[i][1],0))
 if(!side)return
 return {cx:(a[0]+b[0])/2,cz:(a[1]+b[1])/2,nx:side*dz/length,nz:-side*dx/length,length,side}
}

// Place a bounded courtyard parallel to a longer facade. Keep the first
// half metre free of the building's plinth, even on a reversed footprint.
export function courtyard(f:GeoFeature,edge:number,depth:number,maxWidth=2.8){
 const frame=wallFrame(f,edge,.86,8)
 if(!frame)return
 const {cx,cz,nx,nz,length}=frame,offset=.055+depth/2
 return {x:cx+nx*offset,z:cz+nz*offset,nx,nz,width:Math.min(maxWidth,length-.08),depth,angle:Math.atan2(nx,nz)}
}

// Illustrative lawn behind a short wall, with a metre of paving at the house.
export function terraceLawn(f:GeoFeature,edge:number,depth:number){
 const frame=wallFrame(f,edge)
 if(!frame)return
 const {cx,cz,nx,nz,length}=frame,offset=.10+depth/2
 const x=cx+nx*offset,z=cz+nz*offset
 // Shorten the far end within the checked plot, keeping the house end fixed.
 const inset=(Number(f.id)%7)*.026
 return {x:x-nx*inset/2,z:z-nz*inset/2,nx,nz,width:length-.036,depth:depth-inset,angle:Math.atan2(nx,nz)}
}

// The first bay of a traditional facade contains the door. Local X runs
// opposite the wall direction on positive-winding footprints.
export function frontGarden(f:GeoFeature,edge:number,depth:number){
 const frame=wallFrame(f,edge)
 if(!frame)return
 const {cx,cz,nx,nz,length,side}=frame,offset=.05+depth/2
 const columns=Math.max(1,Math.floor(length/.32))
 const entry=side*length*(.5-.5/columns)
 const path=length>=.70&&depth>=.48&&Number(f.id)%3===0?.26:.12
 return {x:cx+nx*offset,z:cz+nz*offset,nx,nz,width:length-.036,depth,angle:Math.atan2(nx,nz),entry,path}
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
