import * as THREE from 'three'
import {buildingHeight,roofBounds,type GeoFeature} from './boroughGeometry.ts'
import {createFootprintRoof,createFootprintGables} from './footprintRoof.ts'
import {ridgeStackSites} from './boroughRoofDetails.ts'
import {cloneWorldArchitecturalFinish} from './miniatureMaterials.ts'
import pilot from './highbury-pilot.json' with {type:'json'}

// Checked simple OSM footprints on Highbury Terrace, nos. 4–16. Architectural character:
// historicengland.org.uk/listing/the-list/list-entry/1195633 and /1279725.
// Recesses, sash proportions and roof furniture are illustrative, not a survey.
export const HIGHBURY_TERRACE_IDS=new Set(pilot.buildingIds)
export const isHighburyTerrace=(f:GeoFeature)=>HIGHBURY_TERRACE_IDS.has(Number(f.id))&&f.points.length===5&&!f.holes?.length

export function createHighburyFinishes(brick:THREE.MeshStandardMaterial,stucco:THREE.MeshStandardMaterial){
 const walls=[cloneWorldArchitecturalFinish(brick,pilot.brick,false,.1)]
 walls[0].vertexColors=true
 const render=cloneWorldArchitecturalFinish(stucco,'#d8d2c2',false,.1)
 render.bumpScale=.0018
 const recess=new THREE.MeshStandardMaterial({color:'#55564b',roughness:.97})
 return {walls,render,recess,dispose(){[...walls,render,recess].forEach(m=>m.dispose())}}
}

type Parts={finishes:ReturnType<typeof createHighburyFinishes>;glass:THREE.Material;trim:THREE.Material;dark:THREE.Material;metal:THREE.Material;roof:THREE.Material;
 part:(m:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number,angle?:number,fine?:boolean)=>void;
 collect:(m:THREE.Material,g:THREE.BufferGeometry)=>void}
const rectangle=(left:number,bottom:number,width:number,height:number)=>new THREE.Path().moveTo(left,bottom).lineTo(left,bottom+height).lineTo(left+width,bottom+height).lineTo(left+width,bottom).closePath()
function arch(left:number,bottom:number,width:number,height:number){
 const r=width/2,p=new THREE.Path()
 p.moveTo(left,bottom).lineTo(left,bottom+height-r).absarc(left+r,bottom+height-r,r,Math.PI,0,true).lineTo(left+width,bottom).closePath()
 return p
}

/** Real openings, inward reveals and a recessed pane, rather than glass pasted
 * over a solid wall. All four outer wall lines keep their source coordinates. */
export function addHighburyTerrace(f:GeoFeature,api:Parts){
 if(!isHighburyTerrace(f))return false
 const {finishes,glass,trim,dark,metal,roof,part}=api
 const height=buildingHeight(f.tags,f.points),base=.012,top=height+base,id=Math.abs(Number(f.id)),wall=finishes.walls[id%finishes.walls.length]
 // Subtle house-to-house variation shares one merged wall material.
 const collect=(m:THREE.Material,g:THREE.BufferGeometry)=>{
  if(m===wall)g.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count*3).fill([.96,1,1.035][id%3]),3))
  api.collect(m,g)
 }
 const ring=f.points,signed=ring.slice(1).reduce((sum,b,i)=>sum+ring[i][0]*b[1]-b[0]*ring[i][1],0),sign=Math.sign(signed)
 const floors=Math.max(2,Math.min(5,Math.round(height/.3)))
 for(let edge=1;edge<ring.length;edge++){
  const a=ring[edge-1],b=ring[edge],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz)
  const tx=dx/length,tz=dz/length,nx=tz*sign,nz=-tx*sign,angle=-Math.atan2(dz,dx),front=nx>.8,back=nx<-.8
  const transform=(g:THREE.BufferGeometry,depth=0)=>{
   const p=g.getAttribute('position')
   for(let i=0;i<p.count;i++){const u=p.getX(i),y=p.getY(i),v=p.getZ(i)+depth;p.setXYZ(i,a[0]+u*tx+v*nx,y,a[1]+u*tz+v*nz)}
   // XY maps to tangent/up, so winding follows the outward normal on either ring.
   if(sign>0){
    const index=g.index
    if(index)for(let i=0;i<index.count;i+=3){const v=index.getX(i);index.setX(i,index.getX(i+2));index.setX(i+2,v)}
    else for(const attribute of Object.values(g.attributes))for(let i=0;i<attribute.count;i+=3)for(let k=0;k<attribute.itemSize;k++){
     const v=attribute.getComponent(i,k);attribute.setComponent(i,k,attribute.getComponent(i+2,k));attribute.setComponent(i+2,k,v)
    }
   }
   g.computeVertexNormals();return g
  }
  const piece=(m:THREE.Material,u:number,y:number,offset:number,w:number,h:number,d:number,fine=false)=>part(m,a[0]+tx*u+nx*offset,y,a[1]+tz*u+nz*offset,w,h,d,angle,fine)
  const shape=new THREE.Shape().moveTo(0,base).lineTo(length,base).lineTo(length,top).lineTo(0,top).closePath()
  const openings:{u:number;bottom:number;width:number;height:number;door:boolean}[]=[]
  // Party walls remain solid. The park-facing elevation gets three sash bays;
  // the back retains a quieter two-bay treatment.
  if(front||back){
   const columns=front?Math.max(3,Math.min(6,Math.round(length/.23))):Math.max(2,Math.min(5,Math.round(length/.32)))
   const width=Math.min(.132,length/columns*.56)
   for(let floor=0;floor<floors;floor++)for(let col=0;col<columns;col++){
    const u=(col+.5)*length/columns,door=floor===0&&col===(front?0:columns-1),storey=height/floors
    const h=door?Math.min(.265,storey*.91):storey*(floor===1?.66:.52)
    const bottom=door?base:base+storey*(floor+.52)-h/2
    const w=door?Math.min(.123,width):width
    const path=door?arch(u-w/2,bottom,w,h):rectangle(u-w/2,bottom,w,h)
    shape.holes.push(path);openings.push({u,bottom,width:w,height:h,door})
   }
  }
  collect(wall,transform(new THREE.ShapeGeometry(shape,12)))
  for(const opening of openings){
   const {u,bottom,width:w,height:h,door}=opening,depth=.026
   // Only the reveal quads: no temporary solid extrusion or duplicate faces.
   const outline=door?arch(u-w/2,bottom,w,h):rectangle(u-w/2,bottom,w,h)
   const points=outline.getPoints(12),vertices:number[]=[],uv:number[]=[]
   for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    for(const [x,y,z] of [[a.x,a.y,0],[b.x,b.y,-depth],[b.x,b.y,0],[a.x,a.y,0],[a.x,a.y,-depth],[b.x,b.y,-depth]]){vertices.push(x,y,z);uv.push(x,y)}
   }
   const sides=new THREE.BufferGeometry();sides.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));sides.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
   collect(finishes.recess,transform(sides))
   if(door){
    const panelHeight=h-w/2
    piece(dark,u,bottom+panelHeight/2,-depth+.004,w,panelHeight,.008)
    const fan=new THREE.ShapeGeometry(new THREE.Shape(arch(u-w/2,bottom,w,h).getPoints(12)),12)
    collect(glass,transform(fan,-depth))
    // Arched cream doorcase and a small transom sit on the original wall plane.
    const surround=new THREE.Shape(arch(u-w/2-.013,bottom,w+.026,h+.013).getPoints(12))
    surround.holes.push(arch(u-w/2,bottom,w,h));collect(trim,transform(new THREE.ShapeGeometry(surround,12),.008))
    piece(trim,u,bottom+panelHeight,.009,w,.009,.012,true)
    // Dark raised panels belong to the door leaf, rather than pale blocks
    // that read as boarded-up glazing. Keep small joinery in the close-view batch.
    for(const [y,ph] of [[.17,.18],[.48,.30],[.80,.24]])for(const side of [-1,1]){
     piece(dark,u+side*w*.23,bottom+panelHeight*y,-depth+.012,w*.34,panelHeight*ph,.008,true)
    }
    piece(metal,u+w*.34,bottom+panelHeight*.49,-depth+.019,.006,.018,.008,true)
    piece(trim,u,base+.003,.018,w+.028,.006,.050,true)
    // Slender fanlight bars stop at the arch, leaving the glass recessed.
    for(const side of [-1,0,1]){
     const x=side*w*.25,r=w/2,rise=Math.sqrt(r*r-x*x)
     piece(trim,u+x,bottom+panelHeight+rise/2,-depth+.008,.0035,rise,.010,true)
    }
   }else{
    piece(glass,u,bottom+h/2,-depth+.004,w,h,.008)
    // Four narrow frame strips leave the centre open and visibly recessed.
    for(const side of [-1,1])piece(trim,u+side*(w/2-.005),bottom+h/2,-.010,.010,h,.018)
    for(const y of [bottom+.005,bottom+h-.005])piece(trim,u,y,-.010,w,.010,.018)
    piece(trim,u,bottom+h*.49,-.007,w,.008,.014,true)
    for(const side of [-1,1])piece(trim,u+side*w/6,bottom+h/2,-.007,.0035,h,.012,true)
    piece(trim,u,bottom-.009,.011,w+.025,.014,.045,true)
    if(front&&Math.abs(bottom-(base+height/floors*1.52-h/2))<.001){
     // The tall first-floor windows sit in a shallow arched brick recess.
     const hood=new THREE.Shape(arch(u-w/2-.014,bottom,w+.028,h+w*.40).getPoints(12))
     hood.holes.push(arch(u-w/2-.004,bottom,w+.008,h+w*.30))
     collect(finishes.recess,transform(new THREE.ShapeGeometry(hood,12),.002))
     piece(metal,u,bottom+.051,.030,w+.023,.006,.035,true)
     for(let bar=0;bar<5;bar++)piece(metal,u+(bar-2)*w/5,bottom+.023,.044,.0035,.055,.004,true)
    }
   }
  }
  const middle=length/2
  piece(finishes.render,middle,.038,0,length,.052,.030)
  if(front||back){
   // Three shallow courses give the cornice a stepped light/shade profile.
   piece(finishes.render,middle,top-.034,.006,length,.018,.032)
   piece(trim,middle,top-.018,.014,length,.014,.050)
   piece(trim,middle,top-.004,.022,length,.012,.066)
   piece(wall,middle,top+.037,0,length,.070,.036)
   piece(trim,middle,top+.076,.004,length,.012,.050)
   if(front)piece(trim,middle,base+height/floors-.016,.009,length,.014,.029)
  }
 }
 // Slate stays on the mapped footprint, seated behind the street parapet.
 const bounds=roofBounds(ring)
 collect(roof,createFootprintRoof(ring,bounds,top,.10))
 collect(wall,createFootprintGables(ring,bounds,top,.10))
 for(const {x,z} of ridgeStackSites(f,bounds,0)){
  part(wall,x,top+.15,z,.13,.15,.075,bounds.angle)
  part(trim,x,top+.233,z,.155,.018,.095,bounds.angle)
  for(const side of [-1,1]){
   const px=x+Math.cos(bounds.angle)*side*.038,pz=z-Math.sin(bounds.angle)*side*.038
   part(wall,px,top+.268,pz,.03,.052,.03,bounds.angle)
   part(metal,px,top+.295,pz,.021,.002,.021,bounds.angle,true)
  }
 }
 return true
}

/** Bounded illustrative canopy variation beside the pilot row; no species claim. */
export const inHighburyPlanting=(x:number,z:number)=>x>91&&x<111&&z> -35&&z< -8
