import * as THREE from 'three'
import type { GeoFeature } from './boroughGeometry.ts'
import type { LandmarkParts } from './londonArchitecture.ts'
import { createLandmarkClock } from './mapFurniture.ts'

// The two library wings meet at an acute angle. Work along each surveyed
// elevation so a roof or wall can never bridge the re-entrant piazza.
// https://historicengland.org.uk/listing/the-list/list-entry/1426345
export function addLibrary(f:GeoFeature,api:LandmarkParts,base:number){
 const {part,brick,metal,glass,slate,trim,insert,collect}=api
 const p=f.points
 api.polygon(f,api.roof,base+.018)
 function wing(origin:number[],angle:number){
  const c=Math.cos(angle),s=Math.sin(angle)
  const at=(u:number,d:number)=>({x:origin[0]+c*u+s*d,z:origin[1]+c*d-s*u})
  function box(m:THREE.Material,u:number,d:number,y:number,w:number,h:number,depth:number){
   const {x,z}=at(u,d)
   part(m,x,y,z,w,h,depth,angle)
  }
  function hip(u:number,d:number,y:number,w:number,depth:number,rise:number){
   const {x,z}=at(u,d)
   // Four mitred slate faces and a flat cap on a recessed glazed band.
   const roof=new THREE.CylinderGeometry(.78,1,rise,4,1,false,Math.PI/4).toNonIndexed()
   roof.computeVertexNormals()
   roof.scale(w/Math.SQRT2,1,depth/Math.SQRT2).rotateY(angle).translate(x,y+rise/2,z)
   collect(slate,roof)
  }
  // Slender glazing bars above the slate caps break up the view from overhead.
  function rooflight(u:number,d:number,y:number,w:number,depth:number,bays:number){
   box(metal,u,d,y+.023,w,.061,depth)
   box(glass,u,d,y+.055,w-.086,.026,depth-.083)
   for(let i=1;i<bays;i++)box(api.roof,u+w*(i/bays-.5),d,y+.078,.03,.022,depth)
   box(api.roof,u,d,y+.077,w,.026,.029)
  }
  return {angle,at,box,hip,rooflight}
 }
 const front=wing(p[55],Math.atan2(p[55][1]-p[54][1],p[54][0]-p[55][0]))
 const {at,box,hip,angle}=front
 // Two six-bay reading blocks and the raised flat spine between them.
 for(const d of [-2.62,-7.96]){
  box(brick,3.08,d,base+.068,7.07,.145,4.77)
  for(let i=0;i<2;i++){
   const w=7.10-i*1.72,depth=4.81-i*1.16,y=base+.131+i*.267
   box(glass,3.08,d,y+.064,w-.12,.14,depth-.12)
   for(const side of [-1,1])for(let j=0;j<=6;j++){
    box(trim,3.08+(j-3)*(w-.13)/6,d+side*(depth-.112)/2,y+.063,.05,.136,.072)
    box(metal,3.08+side*(w-.112)/2,d+(j-3)*(depth-.13)/6,y+.063,.055,.136,.042)
   }
   hip(3.08,d,y+.126,w,depth,.15)
  }
  for(let j=0;j<6;j++){
   const pos=at(-.551,d+(j-2.5)*.763)
   insert('libraryShade',pos.x,.202,pos.z,angle-Math.PI/2,1.48,1.12,1)
  }
  for(const side of [-1,1]){
   front.rooflight(3.08,d+side*.692,base+.673,3.575,.50,6)
   box(metal,3.08,d+side*2.374,base+.171,7.014,.036,.075)
  }
 }
 box(brick,3.51,-5.285,base+.23,6.63,.471,1.11)
 box(slate,3.51,-5.285,base+.478,6.76,.064,1.21)
 for(const u of [1.24,2.71,4.18,5.65])front.rooflight(u,-5.285,base+.507,1.04,.62,3)

 // Five paired roundels, then the glazed lobby behind the projecting canopy.
 for(let i=0;i<5;i++){
  const u=(i+.5)*.833
  box(brick,u,.023,.441,.804,.85,.098)
  box(glass,u,.078,.184,.694,.273,.035)
  for(const side of [-1,1]){
   const {x,z}=at(u+.175*side,.085)
   collect(metal,new THREE.CylinderGeometry(.099,.099,.035,16).rotateX(Math.PI/2).rotateY(angle).translate(x,.652,z))
  }
 }
 box(trim,2.086,.068,.872,4.214,.047,.123)
 box(glass,5.008,.282,.25,1.35,.46,.084)
 for(let j=0;j<4;j++)box(trim,4.364+j*.421,.332,.237,.027,.46,.048)
 for(let j=0;j<3;j++)box(api.concrete,5.0,.498-j*.08,.023+j*.023,1.68,.048,.19)
 box(metal,5.00,.394,.485,1.79,.063,.574)
 for(const u of [4.186,5.814])box(trim,u,.596,.251,.048,.471,.05)

 // The south-facing clock shaft marks the join between entrance and east block.
 const clock=at(6.197,.186)
 box(brick,6.197,-.177,.769,.647,1.512,.719)
 for(let j=0;j<3;j++){
  box(api.red,6.197,-.177,1.484+j*.07,.676-.096*j,.044,.75-.085*j)
  if(j<2)box(brick,6.197,-.177,1.517+j*.07,.588-.096*j,.071,.653-.085*j)
 }
 collect(api.detailPaint,createLandmarkClock().scale(.194,.194,.194).rotateY(angle).translate(clock.x,1.228,clock.z))
 for(let j=-2;j<=2;j++)box(metal,6.197+j*.099,.194,.521,.041,.94,.038)

 // Midland Road runs on a separate bearing. Stop short of the slanting
 // southern edge, preserving the low conference centre at the street corner.
 const east=wing(p[38],Math.atan2(p[41][0]-p[38][0],p[41][1]-p[38][1]))
 east.box(brick,-1.797,5.645,base+.24,3.496,.493,11.21)
 east.hip(-1.797,5.645,base+.478,3.58,11.31,.193)
 east.box(glass,-1.797,5.645,base+.705,1.07,.09,8.29)
 east.box(metal,-1.797,5.645,base+.758,1.17,.049,8.38)
 for(let i=0;i<3;i++)
  east.rooflight(-1.797,2.973+i*2.672,base+.78,.871,2.267,2)
 for(let i=0;i<13;i++)
  east.box(api.roof,-1.797,1.82+i*.6375,base+.858,.95,.023,.033)
 for(let j=0;j<10;j++){
  const d=.627+j*1.11
  for(const offset of [-.23,.23]){
   const pos=east.at(-.035,d+offset)
   insert('libraryShade',pos.x,.542,pos.z,east.angle+Math.PI/2,1.13,1.17,1)
  }
  east.box(trim,.068,d-.515,.252,.173,.487,.086)
 }
 east.box(metal,.054,5.635,.503,.29,.061,11.34)
 east.hip(-1.8,13.23,base+.018,3.52,4.13,.295)
 east.rooflight(-1.8,13.08,base+.309,1.92,.763,4)
 // The colonnade returns along the frontage to Euston Road.
 for(let j=0;j<6;j++){
  const {x,z}=at(4.292+j*.624,7.321)
  insert('libraryShade',x,.178,z,angle,1.47,.926,1)
 }
 box(metal,5.85,7.381,.685,3.9,.058,.16)
 for(let i=0;i<5;i++){
  const {x,z}=east.at(-3.595,9.74+i*1.174)
  insert('libraryShade',x,.229,z,east.angle-Math.PI/2,1.66,1,1)
 }
 // North roof terrace, circular pergola and screened plant.
 const terrace=at(7.996,-7.69)
 const ring=new THREE.TorusGeometry(.79,.056,6,32).rotateX(Math.PI/2)
 collect(trim,ring.translate(terrace.x,base+.45,terrace.z))
 for(let i=0;i<12;i++){
  const a=i*Math.PI/6
  part(metal,terrace.x+Math.sin(a)*.78,base+.228,terrace.z+Math.cos(a)*.78,.049,.433,.049,a)
 }
 for(let i=-3;i<=3;i++)box(trim,7.996+i*.218,-7.69,base+.493,.052,.066,2*Math.sqrt(.78-i*i*.0475))
 front.rooflight(7.69,-4.67,base+.017,1.65,1.48,4)
 east.box(brick,-2.35,-1.575,base+.14,1.48,.254,1.867)
 east.hip(-2.35,-1.575,base+.258,1.59,1.945,.136)
 east.box(brick,-6.53,-3.43,base+.17,3.63,.36,5.35)
 east.hip(-6.53,-3.43,base+.344,3.72,5.4,.188)
 for(const d of [-4.76,-3.46,-2.16]){
  east.box(metal,-6.53,d,base+.566,2.22,.098,.793)
  east.box(api.roof,-6.53,d,base+.616,2.276,.045,.832)
  for(let j=-5;j<=5;j++)east.box(metal,-6.53+j*.179,d,base+.646,.094,.023,.577)
 }
}

// Retain the map height cap and mapped pedestal. The open tiers and
// wider glazed crown follow the silhouette of the former Post Office Tower.
// https://historicengland.org.uk/listing/the-list/list-entry/1350342
export function addTelecomTower(f:GeoFeature,api:LandmarkParts,h:number){
 const {collect,part,metal,concrete,trim,glass,insert}=api
 const xs=f.points.map(p=>p[0]),zs=f.points.map(p=>p[1])
 const x=(Math.max(...xs)+Math.min(...xs))/2,z=(Math.max(...zs)+Math.min(...zs))/2
 function drum(m:THREE.Material,lo:number,hi:number,r:number,top=r){
  collect(m,new THREE.CylinderGeometry(top,r,(hi-lo)*h,32).translate(x,(lo+hi)*h/2,z))
 }
 function fins(lo:number,hi:number,r:number,count:number){
  for(let i=0;i<count;i++){
   const a=i*Math.PI*2/count
   part(trim,x+Math.sin(a)*r,h*(lo+hi)/2,z+Math.cos(a)*r,.022,h*(hi-lo),.041,a)
  }
 }
 for(const level of [.169,.206,.242])drum(metal,level,level+.007,.661)
 fins(.16,.25,.645,16)
 drum(glass,.25,.567,.61)
 for(let i=0;i<=10;i++){
  const y=.25+.031*i
  drum(concrete,y,y+.007,.654)
 }
 fins(.25,.567,.61,16)
 drum(concrete,.566,.765,.325)
 for(let i=0;i<5;i++){
  const y=.581+.037*i
  drum(metal,y,y+.012,.337)
  insert('btGallery',x,h*y,z,i*Math.PI/24)
 }
 drum(concrete,.748,.775,.47,.792)
 drum(glass,.775,.918,.779)
 fins(.776,.919,.78,24)
 for(let i=0;i<=6;i++){
  const y=.771+.024*i
  drum(i===4?metal:trim,y,y+.006,.817)
 }
 drum(metal,.92,.938,.77,.56)
 drum(concrete,.937,.957,.455)
 drum(metal,.956,.967,.219)
 for(let i=0;i<12;i++){
  const a=i*Math.PI/6
  part(trim,x+Math.sin(a)*.33,.961*h,z+Math.cos(a)*.33,.02,.113,.023,a)
 }
 insert('btMast',x,h*.964,z,.31,.91,h*.036/.766,.91)
}
