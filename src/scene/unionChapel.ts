import * as THREE from 'three'
import type { LandmarkParts } from './londonArchitecture.ts'
import { createFootprintGables, createFootprintRoof } from './footprintRoof.ts'
import { createLandmarkClock } from './mapFurniture.ts'

// OSM 27815160. Illustrative cross-in-square plan and 170 ft west tower.
// https://historicengland.org.uk/listing/the-list/list-entry/1208365
export function addUnionChapel(api:LandmarkParts,eaves:number){
 const {part,insert,collect,brick,trim,slate,terracotta,metal}=api
 const z=47.09,tx=84.98,west=-Math.PI/2
 function octagon(x:number,cz:number,y:number,top:number,r:number,rt:number,m:THREE.Material){
  const geometry=new THREE.CylinderGeometry(rt,r,top-y,8,1,false,Math.PI/8).toNonIndexed()
  geometry.computeVertexNormals()
  collect(m,geometry.translate(x,(top+y)/2,cz))
 }
 function gable(x:number,cz:number,width:number,depth:number,angle:number,y:number,rise:number,ends:number[]){
  const c=Math.cos(angle),s=Math.sin(angle)
  const ring=[[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([u,v])=>
   [x+(c*u*width+s*v*depth)/2,cz+(c*v*depth-s*u*width)/2])
  const bounds={x,z:cz,width,angle}
  collect(brick,createFootprintGables(ring,bounds,y,rise))
  collect(terracotta,createFootprintRoof(ring,bounds,y,rise))
  // Coping follows the rake of each exposed gable, including the arcades.
  for(const end of ends)for(const side of [-1,1]){
   const u=side*width/4,v=end*(depth/2+.006)
   part(trim,x+c*u+s*v,y+rise/2+.009,cz+c*v-s*u,
    Math.hypot(width/2,rise)+.023,.036,.051,angle,-side*Math.atan2(rise,width/2))
  }
 }
 // The octagon sits within the nave. Lower roofs abut the neighbouring terrace.
 part(slate,86.66,eaves+.022,z,4.43,.032,2.84)
 for(const side of [-1,1]){
  const end=z+side*1.99
  gable(88.16,end-side*.39,1.46,1.08,0,eaves+.014,.36,[side])
  gable(85.16,z+side*.97,.88,1.42,west,eaves+.015,.36,[1])
  for(let i=-1;i<=1;i++){
   insert('window',84.415,.24,z+side*.976+i*.246,west,.9,i?1.36:1.69,.91)
   const south=side>0
   insert('window',88.16+i*.39,.27,south?49.074:44.939,south?0:Math.PI,1,1.56,1)
   insert('window',88.914,.23,end-side*(.255+i*.29),Math.PI/2,1,i?1.29:1.63,1)
  }
  const cross=z+side*1.01
  part(brick,86.68,1.12,cross,1.57,.68,.88)
  gable(86.68,cross,1.63,.94,0,1.46,.58,[side])
  part(trim,86.68,.57,z+side*1.464,1.526,.036,.075)
  for(let i=-2;i<=2;i++)
   insert('window',86.68+i*.278,.57,z+side*1.456,side<0?Math.PI:0,1,2.58-.33*Math.abs(i),1)
 }
 octagon(86.66,z,.87,1.61,1.41,1.41,brick)
 octagon(86.66,z,1.59,1.66,1.46,1.46,trim)
 octagon(86.66,z,1.66,1.76,1.50,1.28,terracotta)
 octagon(86.66,z,1.76,2.37,1.28,.217,terracotta)
 for(let i=0;i<8;i++){
  const seam=i*Math.PI/4+Math.PI/8
  part(metal,86.66+.75*Math.sin(seam),2.07,z+.75*Math.cos(seam),
   1.234,.017,.019,seam-Math.PI/2,-.521)
  const a=i*Math.PI/4,x=86.66+1.305*Math.sin(a),cz=z+1.305*Math.cos(a)
  for(const side of [-1,1])
   insert('window',x+side*.21*Math.cos(a),1.105,cz-side*.21*Math.sin(a),a,1.12,1.23,1)
 }
 insert('lantern',86.66,2.365,z,Math.PI/8)

 // Eastern organ chamber and traceried wheel, opposite the entrance.
 part(brick,88.385,1.25,z,1.05,.844,1.72)
 gable(88.38,z,1.78,1.113,Math.PI/2,1.672,.68,[1])
 insert('rose',88.92,1.416,z,Math.PI/2,1.23)
 for(const side of [-1,1]){
  part(brick,88.925,.84,z+side*.766,.15,1.63,.138)
  part(trim,88.925,1.66,z+side*.766,.18,.064,.17)
  for(let i=0;i<3;i++)
   insert('window',88.927,.156,z+side*(.12+i*.22),Math.PI/2,.78,1.26,.7)
 }

 // Projecting entrance, stepped lancets, clock bracket and twin belfry openings.
 part(brick,85.67,1.14,z,.69,.60,1.40)
 gable(85.70,z,1.51,.85,west,1.44,.59,[])
 part(brick,tx,1.647,z,1.10,3.27,1.10)
 insert('chapelPorch',tx-.56,.015,z,west,1.15)
 for(const u of [-1,0,1]){
  insert('window',tx-.56,1.105,z+u*.249,west,.94,u?1.35:1.78,1)
  part(trim,tx-.625,1.83,z+u*.076,.15,.16,.045)
 }
 part(trim,tx-.659,1.922,z,.24,.058,.46)
 collect(api.detailPaint,createLandmarkClock().scale(.213,.213,.213).rotateY(west).translate(tx-.73,2.11,z))
 for(const y of [1.047,1.837,2.37,3.182,3.277])part(trim,tx,y,z,1.162,.053,1.162)
 for(let i=0;i<4;i++){
  const a=i*Math.PI/2,dx=Math.sin(a),dz=Math.cos(a)
  for(const u of [-.196,.196])
   insert('window',tx+dx*.56+dz*u,2.465,z+dz*.56-dx*u,a,1.47,1.75,1.46)
  for(const u of [-1,0,1])
   insert('window',tx+dx*.563+dz*u*.208,3.318,z+dz*.563-dx*u*.208,a,.79,u?.84:1.42,.8)
  const x=tx+(dx+dz)*.496,cz=z+(dz-dx)*.496
  part(brick,x,1.76,cz,.182,3.49,.182)
  for(const y of [.22,1.08,1.87,2.388,3.245])part(trim,x,y,cz,.214,.065,.214)
  octagon(x,cz,3.43,3.65,.127,.123,trim)
  octagon(x,cz,3.65,4.03,.14,.012,slate)
 }
 for(const a of [0,Math.PI/2])gable(tx,z,.897,1.12,a,3.281,.692,[-1,1])
 octagon(tx,z,3.62,3.958,.410,.385,brick)
 octagon(tx,z,3.94,4.003,.423,.423,trim)
 octagon(tx,z,4.003,4.15,.48,.36,slate)
 octagon(tx,z,4.15,5.088,.36,.020,slate)
 for(let i=0;i<8;i++){
  const a=i*Math.PI/4+Math.PI/8
  part(metal,tx+.19*Math.sin(a),4.621,z+.19*Math.cos(a),1.014,.017,.018,a-Math.PI/2,-1.223)
 }
 part(metal,tx,5.11,z,.023,.144,.023)
}
