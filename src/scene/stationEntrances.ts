import * as THREE from 'three';
import {stationEntrances} from '../data/stationEntrances.ts';
import type {GeoFeature} from './boroughGeometry.ts';
import type {LandmarkParts} from './londonArchitecture.ts';
import {addStationHall} from './stationHalls.ts';

/** Recorded station canopies are open shelters, not solid facades. */
export function addStationCanopy(f:GeoFeature,api:{roof:THREE.Material;metal:THREE.Material;polygon:(f:GeoFeature,m:THREE.Material,y:number,height?:number)=>void;part:(m:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number,angle?:number)=>void}){
 const entry=stationEntrances.find(e=>'canopy' in e&&e.canopy===Number(f.id));if(!entry||!('canopyPosts' in entry))return false;
 api.polygon(f,api.roof,.34,.018);
 for(const i of entry.canopyPosts){const [x,z]=f.points[i];api.part(api.metal,x,.17,z,.015,.34,.015);}
 // Span the two outside posts with a fascia. Seams across the roof follow
 // the slight taper of the stored awning all the way back to the wall.
 const [a,b,c,d]=entry.canopyPosts.map(i=>f.points[i])
 function span([x,z]:number[],[u,v]:number[],y:number,h:number,w:number){
  api.part(api.metal,(x+u)/2,y,(z+v)/2,Math.hypot(u-x,v-z),h,w,Math.atan2(z-v,u-x))
 }
 span(c,d,.339,.034,.023)
 const count=Math.ceil(Math.hypot(c[0]-d[0],c[1]-d[1])/.159)
 for(let i=0;i<=count;i++){
  const t=i/count
  span([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],[d[0]+(c[0]-d[0])*t,d[1]+(c[1]-d[1])*t],.358,.003,.009)
 }
 return true;
}

function entranceWidth(entry:(typeof stationEntrances)[number]){
 return 'width' in entry?entry.width:entry.name==='Farringdon'?.84:entry.name==='Angel'?.52:.5;
}

export function createStationSignMaterials(){
 const signs=new Map<string,THREE.MeshStandardMaterial>();
 // Street roundels identify the network; the separate fascia names the station.
 // https://content.tfl.gov.uk/tfl-interchange-signs-standard.pdf
 for(const text of [...stationEntrances.map(entry=>entry.name),'UNDERGROUND','OVERGROUND']){
  let map:THREE.CanvasTexture|undefined;
  if(typeof document!=='undefined'){
   const entry=stationEntrances.find(entry=>entry.name===text),aspect=entry?(entranceWidth(entry)+.08)/.115:.265/.05;
   // Match the drawn fascia without stretching letters or raising its pixel budget.
   const h=Math.floor(Math.sqrt(1024*192/aspect)),canvas=document.createElement('canvas');canvas.width=Math.floor(h*aspect);canvas.height=h;const w=canvas.width,ctx=canvas.getContext('2d');
   if(ctx){ctx.fillStyle='#233e62';ctx.fillRect(0,0,w,h);ctx.fillStyle='#f4efdf';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`600 ${Math.round(h*.56)}px sans-serif`;ctx.fillText(text.toUpperCase(),w/2,h*.52,w*.94);map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;}
  }
  signs.set(text,new THREE.MeshStandardMaterial({color:map?'#ffffff':'#233e62',...(map?{map,emissiveMap:map}:{}),roughness:.8,emissive:'#e8dfc5',emissiveIntensity:0}));
 }
 return signs;
}

/** Recessed-looking street portals sit on the recorded host wall, never its roof.
 * Their exact proportions are miniature detail, not surveyed station architecture. */
export function addStationEntrance(f:GeoFeature,height:number,api:LandmarkParts & {front:THREE.Material;orange:THREE.Material;signs:Map<string,THREE.MeshStandardMaterial>}){
 const entry=stationEntrances.find(e=>e.building===Number(f.id));if(!entry)return false;
 const a=f.points[entry.edge],b=f.points[entry.edge+1];if(!a||!b)return false;
 const x=(entry.lng+.115)*6900,z=-(entry.lat-51.549)*11100,dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);
 if(length<.001)return false;
 const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(length*length))),px=a[0]+dx*t,pz=a[1]+dz*t,angle=-Math.atan2(dz,dx),nx=Math.sin(entry.facing),nz=Math.cos(entry.facing);
 const {part,collect,front,dark,trim,red,orange,signs}=api;
 const piece=(m:THREE.Material,u:number,y:number,out:number,w:number,h:number,d:number)=>part(m,px+dx/length*u+nx*out,y,pz+dz/length*u+nz*out,w,h,d,angle);
 const width=entranceWidth(entry);
 addStationHall(f,height,entry,px,pz,width*10,api)
 // Map the six-metre Blender entrance to the host wall, leaving the
 // threshold depth and the height of the fascia unchanged.
 part(front,px,0,pz,width/6,.1,.1,entry.facing)
 // Name fascia and network symbol use the station's actual name and network.
 piece(dark,0,.39,.035,width+.10,.13,.045);
 const name=new THREE.PlaneGeometry(width+.08,.115);name.rotateY(entry.facing);name.translate(px+nx*.060,.39,pz+nz*.060);collect(signs.get(entry.name)!,name);
 if(entry.network==='rail'){
  // Essex Road is National Rail: a double arrow on a pale plate, not a roundel.
  piece(trim,0,.59,.066,.30,.24,.015);
  for(const [a,b] of [
   [[-.132,.03],[.132,.03]],[[-.132,-.03],[.132,-.03]],
   [[-.07,.10],[.07,.03]],[[.07,.03],[-.07,-.04]],
   [[.07,.04],[-.07,-.03]],[[-.07,-.03],[.07,-.10]],
  ]){
   const dx=b[0]-a[0],dy=b[1]-a[1],g=new THREE.PlaneGeometry(Math.hypot(dx,dy),.019);
   g.rotateZ(Math.atan2(dy,dx));g.rotateY(entry.facing);
   const u=(a[0]+b[0])/2;g.translate(px+Math.cos(entry.facing)*u+nx*.075,.59+(a[1]+b[1])/2,pz-Math.sin(entry.facing)*u+nz*.075);collect(red,g);
  }
 }else{
  const tiled=entry.name==='Arsenal'
  if(!tiled){
   const ring=new THREE.RingGeometry(.073,.108,32);ring.rotateY(entry.facing);ring.translate(px+nx*.064,.59,pz+nz*.064);collect(entry.network==='overground'?orange:red,ring);
  }
  const bar=new THREE.PlaneGeometry(tiled?.35:.265,tiled?.059:.05);bar.rotateY(entry.facing);bar.translate(px+nx*.072,.59,pz+nz*.072);collect(signs.get(entry.network.toUpperCase())!,bar);
 }
 return true;
}
