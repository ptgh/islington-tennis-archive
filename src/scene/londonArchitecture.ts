import * as THREE from 'three';
import {addStationRoofs,kingsAngle,pancrasAngle,stationPoint} from './stationRoofs.ts';
import {createFootprintGables,createFootprintRoof} from './footprintRoof.ts';
import {containsPoint,roofBounds,type GeoFeature} from './boroughGeometry.ts';
import {createLandmarkClock,type RailwayModel} from './mapFurniture.ts';

export type LandmarkParts={
 stationBrick:THREE.Material;brick:THREE.Material;concrete:THREE.Material;glass:THREE.Material
 metal:THREE.Material;slate:THREE.Material;detailPaint:THREE.Material;roof:THREE.Material
 trim:THREE.Material;dark:THREE.Material;red:THREE.Material;planting:THREE.Material
 polygon:(f:GeoFeature,m:THREE.Material,y:number,height?:number)=>void
 part:(m:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number,angle?:number,pitch?:number)=>void
 collect:(m:THREE.Material,g:THREE.BufferGeometry)=>void
 insert:(name:RailwayModel,x:number,y:number,z:number,angle:number,sx?:number,sy?:number,sz?:number)=>void
}
const ids=new Set([-72165470,4256246,4680891,107005576,5022282,
 15694166,46821177,46821178,1018561795,-58731892,-58731893,-58731894,-58731895,-58731896,971709486]);
/** Only the checked source footprints receive a dedicated architectural treatment.
 * Sources: bl.uk/visit/architecture-and-design; standardhotels.com/en-GB/london/properties/london;
 * historicengland.org.uk/advice/constructive-conservation/sustainable-growth-for-historic-places/transport-travel/
 * networkrail.co.uk/who-we-are/our-history/iconic-infrastructure/the-history-of-london-kings-cross-station/
 * historicengland.org.uk/listing/the-list/list-entry/1342037
 * Roof bays, clock proportions and relief remain illustrative, with the original rings/holes. */
export function addLondonArchitecture(f:GeoFeature,height:number,api:LandmarkParts){
 const id=Number(f.id);if(!ids.has(id))return false;
 const {stationBrick,brick,concrete,glass,roof,trim,metal,dark,red,polygon,part,collect}=api;
 const bounds={minX:Math.min(...f.points.map(p=>p[0])),maxX:Math.max(...f.points.map(p=>p[0])),minZ:Math.min(...f.points.map(p=>p[1])),maxZ:Math.max(...f.points.map(p=>p[1]))};
 const inside=(x:number,z:number)=>containsPoint(x,z,f.points)&&!f.holes?.some(h=>containsPoint(x,z,h));
 const solid=(m:THREE.Material,h:number)=>polygon(f,m,.012,h);
 function faceBands(h:number,floors:number,wall:THREE.Material,wide=false){
  for(const {x,z,dx,dz,len,nx,nz,angle} of elevations(f)){
   if(id===-72165470&&z>200.26&&x>-60.9&&x<-53.99)continue
   part(wall,x,h+.015,z,len,.035,.035,angle);
   const cols=Math.min(48,Math.max(1,Math.floor(len/(wide?.30:.48))));
   for(let floor=0;floor<floors;floor++)for(let col=0;col<cols;col++){
    const t=(col+.5)/cols,px=x+dx*(t-.5),pz=z+dz*(t-.5),y=(floor+.60)*h/floors;
    part(glass,px+nx*.018,y,pz+nz*.018,len/cols*(wide?.83:.58),h/floors*.52,.018,angle);
   }
   if(wide)for(let floor=1;floor<floors;floor++)part(wall,x+nx*.024,floor*h/floors,z+nz*.024,len,.035,.07,angle);
   if(id===4256246||id===-72165470){
    part(trim,x+nx*.025,h-.029,z+nz*.025,len,.041,.071,angle)
    part(wall,x+nx*.029,h/floors,z+nz*.029,len,.057,.085,angle)
    for(let j=0;j<cols;j+=2){
     const t=j/cols-.5,px=x+dx*t+nx*.04,pz=z+dz*t+nz*.04
     part(wall,px,h*.5,pz,.089,h,.115,angle)
     part(trim,px,h-.125,pz,.118,.056,.135,angle)
    }
   }
  }
 }
 function dial(x:number,y:number,z:number,r:number){
  collect(api.detailPaint,createLandmarkClock().scale(r,r,r).translate(x,y,z));
 }
 if(id===107005576){
  // Restored concrete grid, dark top floors and the Euston Road red-pill lift.
  solid(concrete,height*.78);polygon(f,glass,height*.78,height*.22);polygon(f,roof,height+.015);faceBands(height*.78,7,concrete,true);
  // Source north-facing long edge, on the Euston Road side.
  const a=f.points[3],b=f.points[4],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),nx=dz/len,nz=-dx/len,x=(a[0]+b[0])/2,z=(a[1]+b[1])/2,angle=-Math.atan2(dz,dx);
  part(dark,x+nx*.07,height*.50,z+nz*.07,.23,height,.10,angle);
  for(const side of [-1,1])part(trim,x+dx/len*side*.10+nx*.13,height*.50,z+dz/len*side*.10+nz*.13,.015,height,.025,angle);
  const capsule=new THREE.CapsuleGeometry(.105,height*.15,5,12);capsule.rotateY(angle);capsule.translate(x+nx*.19,height*.52,z+nz*.19);collect(red,capsule);
  part(glass,x+nx*.285,height*.52,z+nz*.285,.14,height*.12,.025,angle);
  return true;
 }
 if(id===5022282){
  // Retain the source circular base and the established height cap. Upper bands,
  // equipment galleries and aerials describe the tower without expanding its footprint.
  solid(concrete,height*.69);polygon(f,glass,height*.69,height*.20);polygon(f,concrete,height*.89,height*.06);
  const cx=(bounds.minX+bounds.maxX)/2,cz=(bounds.minZ+bounds.maxZ)/2,r=(bounds.maxX-bounds.minX)*.48;
  for(const level of [.37,.42,.47,.52,.69,.75,.81,.88,.94]){const g=new THREE.CylinderGeometry(r,r,height*.008,32);g.translate(cx,height*level,cz);collect(level<.6?dark:trim,g);}
  // The old microwave dishes have been removed. Keep today's open gallery frames.
  for(let i=0;i<12;i++){const t=i*Math.PI/6;part(trim,cx+Math.cos(t)*r,height*.45,cz+Math.sin(t)*r,.018,height*.16,.018);}
  part(dark,cx,height*.973,cz,.035,height*.054,.035);return true;
 }
 if(id===4680891){
  // Reading-room roofs step down towards the piazza. Each strip clips the
  // source ring; its ridges never replace the outline with a rectangle.
  solid(brick,height*.46);faceBands(height*.46,3,brick);
  const clipped=(ring:number[][],cut:number,keepAbove:boolean)=>{
   const output:number[][]=[];
   for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length],ai=keepAbove?a[1]>=cut:a[1]<=cut,bi=keepAbove?b[1]>=cut:b[1]<=cut;
    if(ai)output.push(a);
    if(ai!==bi){const t=(cut-a[1])/(b[1]-a[1]);output.push([a[0]+t*(b[0]-a[0]),cut]);}
   }
   return output;
  };
  for(const [z0,z1,level] of [[199,205,.86],[205,211,.74],[211,217,.62],[217,223,.50]]){
   const ring=clipped(clipped(f.points.slice(0,-1),z0,true),z1,false);if(ring.length<3)continue;
   const points=[...ring,ring[0]],piece={...f,points,holes:[]};polygon(piece,brick,.012,height*level);
   collect(roof,createFootprintRoof(points,roofBounds(points),height*level+.014,.11));
  }
  // Clock/ventilation tower placed within the mapped library's rear wing.
  const tx=-87.5,tz=208.0;if(inside(tx,tz)){part(brick,tx,height*.72,tz,.45,height*.56,.48);part(dark,tx,height*.98,tz,.37,.03,.40);dial(tx,height*.86,tz+.247,.10);for(let i=0;i<5;i++)part(dark,tx-.14+i*.07,height*.955,tz+.25,.017,.14,.012);}
  return true;
 }
 // These source ways describe passages under the square. Drawing them as
 // apartment blocks hides the entrance arches. Keep their original plan below grade.
 if(id===-58731892||id===-58731893||id===-58731894){
  polygon(f,concrete,-.012)
  return true
 }
 if(id===-58731896||id===971709486||id===-58731895){
  // Small pavilions on the edges of the forecourt.
  solid(stationBrick,.36);faceBands(.36,1,stationBrick,true);polygon(f,metal,.39,.025)
  return true
 }
 if(id===15694166){
  midlandHotel(f,height,api)
  return true
 }
 if(id===46821177||id===46821178||id===1018561795){
  const greatNorthern=id===46821177,gym=id===46821178
  const finish=greatNorthern?stationBrick:gym?brick:concrete
  solid(finish,height);faceBands(height,gym?2:5,finish,!greatNorthern&&!gym)
  polygon(f,roof,height+.014)
  if(gym){
   const b=roofBounds(f.points)
   collect(api.slate,createFootprintRoof(f.points,b,height+.018,.49))
   collect(brick,createFootprintGables(f.points,b,height+.018,.49))
  }else{
   // The Great Northern's curved bays and Platform 37's long fins follow
   // the measured wall runs, including the bend beside the railway.
   for(const {i,x,z,nx,nz,len,angle,dx,dz} of elevations(f)){
    part(trim,x+nx*.022,height-.044,z+nz*.022,len,.054,.062,angle)
    if(greatNorthern){
     part(trim,x+nx*.025,.346,z+nz*.025,len,.046,.078,angle)
     if(i>=14&&i<=18){
      const cx=x-nx*.39,cz=z-nz*.39
      part(stationBrick,cx,height+.106,cz,.21,.19,.15,angle)
      part(trim,cx,height+.203,cz,.245,.038,.182,angle)
      for(const side of [-1,1])part(brick,cx+side*dx/len*.062,height+.259,cz+side*dz/len*.062,.054,.08,.058,angle)
     }
    }else{
     const count=Math.ceil(len/.55)
     for(let j=0;j<count;j++){
      const t=(j+.5)/count-.5
      part(metal,x+t*dx+nx*.048,height/2,z+t*dz+nz*.048,.031,height,.096,angle)
     }
     if(len>4)part(metal,x-nx*.19,height+.079,z-nz*.19,len*.91,.119,.23,angle)
     // Low planted beds on the long rail-facing return of Platform 37.
     if(i===8)for(let j=0;j<9;j++){
      const t=(j+.5)/9-.5,px=x+t*dx-nx*.98,pz=z+t*dz-nz*.98
      part(concrete,px,height+.063,pz,2.18,.096,.97,angle)
      part(api.planting,px,height+.125,pz,2.07,.039,.86,angle)
      if(j%3!==2)part(metal,px,height+.173,pz,.043,.089,.89,angle)
     }
    }
   }
  }
  return true
 }
 const kings=id===-72165470,wallHeight=kings?height*.36:height*.54
 solid(kings?stationBrick:brick,wallHeight)
 faceBands(wallHeight,kings?2:3,kings?stationBrick:brick)
 polygon(f,roof,wallHeight+.015)
 addStationRoofs(f,kings,wallHeight,height,api)
 if(kings)kingsFront(height,api)
 return true
}

function* elevations(f:GeoFeature){
 const signed=f.points.slice(1).reduce((sum,b,i)=>sum+f.points[i][0]*b[1]-b[0]*f.points[i][1],0)
 const sign=signed>0?1:-1
 for(let i=1;i<f.points.length;i++){
  const a=f.points[i-1],b=f.points[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz)
  if(len<.25)continue
  yield {i,x:(a[0]+b[0])/2,z:(a[1]+b[1])/2,nx:dz/len*sign,nz:-dx/len*sign,angle:-Math.atan2(dz,dx),dx,dz,len}
 }
}

function kingsFront(height:number,{stationBrick,trim,metal,glass,detailPaint,part,collect,insert}:LandmarkParts){
 const block=(m:THREE.Material,x:number,y:number,out:number,w:number,h:number,d:number)=>{
  const p=stationPoint(true,x,-out)
  part(m,p.x,y,p.y,w,h,d,kingsAngle)
 }
 // Cubitt's two semicircular screens stand just proud of the complete
 // south wall, including the slight change of angle at its eastern end.
 for(const side of [-1,1]){
  const centre=side*1.75,base=.622,r=1.38
  const p=stationPoint(true,centre,-.055)
  const screen=new THREE.CircleGeometry(r,40,0,Math.PI)
  collect(glass,screen.rotateY(kingsAngle).translate(p.x,base,p.y))
  const surround=new THREE.RingGeometry(r-.012,r+.115,40,1,0,Math.PI)
  collect(stationBrick,surround.rotateY(kingsAngle).translate(p.x,base,p.y))
  const rim=new THREE.RingGeometry(r-.024,r+.008,40,1,0,Math.PI)
  const lip=stationPoint(true,centre,-.073)
  collect(trim,rim.rotateY(kingsAngle).translate(lip.x,base,lip.y))
  for(let i=-5;i<=5;i++){
   const dx=i*r/6,h=Math.sqrt(r*r-dx*dx)
   block(i%2?metal:trim,centre+dx,base+h/2,.082,.023,h,.023)
  }
  for(const y of [.24,.52,.80,1.08])block(trim,centre,base+y,.085,2*Math.sqrt(r*r-y*y),.022,.026)
  block(stationBrick,centre,.321,.042,2.9,.624,.108)
  for(const i of [-1,0,1]){
   const p=stationPoint(true,centre+.843*i,-.136)
   insert('portal',p.x,.014,p.y,kingsAngle,1.29,.97,1)
  }
  block(trim,centre,.608,.118,2.92,.069,.194)
  block(stationBrick,centre,base+r+.047,.078,.17,.149,.087)
 }
 block(stationBrick,0,height*.5,-.19,.664,height,.75)
 for(const h of [.21,.635,.749,.968,.998])block(trim,0,height*h,-.19,.738,.049,.814)
 for(const side of [-1,1]){
  block(stationBrick,side*.295,height*.47,.193,.064,height*.9,.059)
  for(const y of [.98,1.47,1.96,2.34])block(metal,side*.106,y,.194,.092,.209,.024)
 }
 const centre=stationPoint(true,0,.19)
 for(const side of [0,1,-1,2]){
  const angle=kingsAngle+side*Math.PI/2,reach=side%2===0?.379:.335
  const g=createLandmarkClock().scale(.212,.212,.212).rotateY(angle)
  collect(detailPaint,g.translate(centre.x+reach*Math.sin(angle),height*.86,centre.y+reach*Math.cos(angle)))
 }
}

function midlandHotel(f:GeoFeature,h:number,api:LandmarkParts){
 const {brick,slate,trim,part,collect,polygon,insert}=api
 polygon(f,brick,.012,h)
 // Split the L at the two inner corners so each closed roof runs along
 // its own wing. Both halves retain the mapped outer walls.
 const ring=f.points
 const front=[...ring.slice(0,12),...ring.slice(33)]
 const west=[...ring.slice(11,34),ring[11]]
 // Use the street elevations for the ridges. The courtyard side tapers,
 // so the longest wall alone would pitch the roof across the dormers.
 function roofWing(wing:number[][],centre:THREE.Vector2,angle:number,width:number){
  const bounds={x:centre.x,z:centre.y,angle,width}
  collect(slate,createFootprintRoof(wing,bounds,h+.012,.56))
  collect(brick,createFootprintGables(wing,bounds,h+.012,.56))
  return (x:number,z:number)=>{
   const across=(x-centre.x)*Math.cos(angle)-(z-centre.y)*Math.sin(angle)
   return h+.012+.56*Math.max(0,1-2*Math.abs(across)/width)
  }
 }
 const frontY=roofWing(front,stationPoint(false,2,-1.15),pancrasAngle+Math.PI/2,2.36)
 const westY=roofWing(west,stationPoint(false,-3,0),pancrasAngle-.262,4.8)
 // Hood moulds, string courses and projecting bays follow the Euston Road
 // frontage, wrapping around the return to Midland Road.
 for(const {i,x,z,nx,nz,dx,dz,len} of elevations(f)){
  const angle=Math.atan2(nx,nz)
  for(const y of [.055,.28,.74,1])part(trim,x+nx*.02,h*y,z+nz*.02,len,.037,.075,angle)
  const count=Math.max(1,Math.round(len/.425))
  for(let col=0;col<count;col++){
   const t=(col+.5)/count-.5,px=x+t*dx,pz=z+t*dz
   for(let floor=0;floor<4;floor++){
    insert('window',px+nx*.014,(floor+.1)*h/4,pz+nz*.014,angle,Math.min(1.03,len/count*3.5),h*.56,1)
   }
   if((i>=5&&i<=11||i>=22&&i<=24)&&col%2===0&&len>.38){
    const y=(i<=11?frontY:westY)(px,pz)
    insert('dormer',px-nx*.01,y,pz-nz*.01,angle,1.1)
   }
  }
  if(len>.59){
   for(const side of [-1,1])part(brick,x+dx*side*.47+nx*.052,h*.51,z+dz*side*.47+nz*.052,.081,h*1.02,.12,angle)
  }
 }
 // The clock and corner pinnacles sit within the eastern end of the hotel.
 const tower=(u:number,d:number,scale:number,clock=false)=>{
  const p=stationPoint(false,u,d),a=pancrasAngle,stage=h+1.52*scale
  const place=(m:THREE.Material,y:number,width:number,depth:number)=>{
   part(m,p.x,y,p.y,width*scale,depth,width*scale,a)
  }
  place(brick,(stage+h)/2,1.01,stage-h)
  for(const offset of [.08,.36,1.38])place(trim,stage-offset*scale,1.07,.047*scale)
  insert('spire',p.x,stage,p.y,a,scale*1.1)
  if(!clock)return
  for(let i=0;i<4;i++){
   const angle=a+i*Math.PI/2,dx=Math.sin(angle),dz=Math.cos(angle)
   collect(api.detailPaint,createLandmarkClock().scale(.303,.303,.303).rotateY(angle)
    .translate(p.x+dx*.51,stage-.78,p.y+dz*.51))
   const x=p.x+(dx+dz)*.455,z=p.y+(dz-dx)*.455
   part(brick,x,stage-.59,z,.137,1.57,.137,a)
   insert('spire',x,stage+.19,z,a,.21,.37,.21)
  }
 }
 tower(7.49,-1.38,1,true)
 tower(-5.33,-4.85,.59)
 tower(-2.9,-1.28,.43)
 tower(2.1,-1.69,.36)
}
