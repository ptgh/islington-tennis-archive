import * as THREE from 'three';
import {mappedServices} from '../data/hub.ts';
import {busRoutes} from '../data/busRoutes.ts';
import roadRoutes from '../data/borough-transport.json' with {type:'json'};
import type {TrafficSpace} from './trafficSpace.ts';
import {busRouteLine,type CourtArea} from './courtGeometry.ts';
import {createStringerBody} from './mapFurniture.ts';
export function createGear(project:(lat:number,lng:number)=>THREE.Vector3,courts:CourtArea[]=[],geographic=false,traffic?:TrafficSpace){
 const trafficId=traffic?.scope()+'van';
 const root=new THREE.Group(),box=new THREE.BoxGeometry(1,1,1);
 const mats=new Map<string,THREE.MeshStandardMaterial>();
 function part(g:THREE.Group,c:string,x:number,y:number,z:number,w:number,h:number,d:number){if(!mats.has(c))mats.set(c,new THREE.MeshStandardMaterial({color:c,roughness:.8}));const m=new THREE.Mesh(box,mats.get(c));m.position.set(x,y,z);m.scale.set(w,h,d);m.castShadow=true;m.receiveShadow=true;g.add(m);return m;}
 for(const shop of geographic?[]:mappedServices){const g=new THREE.Group();g.position.copy(project(shop.lat,shop.lng));root.add(g);const wigmore=shop.id==='wigmore-sports';
  part(g,'#c7baa0',0,.3,0,15,.6,12);part(g,wigmore?'#b6a28c':'#9a795a',0,4,0,11,8,8);part(g,'#344f43',0,8.3,0,12,.8,9);
  for(const x of [-3,3])part(g,'#78a3a1',x,2.2,4.08,3.4,3.2,.12);part(g,'#334d43',0,1.8,4.1,1.5,3.6,.2);
  part(g,wigmore?'#283f58':'#4c6b48',0,4.5,4.7,12,.6,2);for(const x of [-4,-2,0,2,4])part(g,'#e9e2c9',x,4.51,4.72,.7,.62,2.05);
  for(const x of [-3,0,3])part(g,'#526e6c',x,6.4,4.1,1.4,1.7,.1);
 }
 const van=new THREE.Group();van.name='Sweet Spot miniature van';van.scale.setScalar(.28);root.add(van);
 const coach=createStringerBody();
 const body=new THREE.Mesh(coach.body,new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8}));
 const heads=new THREE.Mesh(coach.headlights,new THREE.MeshStandardMaterial({color:'#efe9ae',roughness:.3,emissive:'#ffe3a1',emissiveIntensity:.03}));
 const tails=new THREE.Mesh(coach.tails,new THREE.MeshStandardMaterial({color:'#a54835',roughness:.35,emissive:'#fb522e',emissiveIntensity:.02}));
 heads.name='Stringer headlamps';tails.name='Stringer tail lamps';
 body.castShadow=true;body.receiveShadow=true;van.add(body,heads,tails);
 function setNight(night:boolean){
  heads.material.emissiveIntensity=night?1:.03;
  tails.material.emissiveIntensity=night?.65:.02;
 }
 const tyreGeometry=new THREE.CylinderGeometry(.55,.55,.45,12),hubGeometry=new THREE.CylinderGeometry(.26,.26,.47,10);tyreGeometry.rotateZ(Math.PI/2);hubGeometry.rotateZ(Math.PI/2)
 const tyreMaterial=new THREE.MeshStandardMaterial({color:'#303b36',roughness:.95}),hubMaterial=new THREE.MeshStandardMaterial({color:'#b4b9a9',roughness:.55,metalness:.25}),wheels:THREE.Group[]=[]
 for(const x of [-1.4,1.4])for(const z of [-1.6,2]){const wheel=new THREE.Group();wheel.name='Stringer rolling wheel';wheel.position.set(x,.6,z);wheel.add(new THREE.Mesh(tyreGeometry,tyreMaterial),new THREE.Mesh(hubGeometry,hubMaterial));wheel.children.forEach(o=>{o.castShadow=true;o.receiveShadow=true});van.add(wheel);wheels.push(wheel)}
 // The continuous map uses source carriageways; the illustrative town keeps
 // its shared park/court-safe road line. Both vehicles and roads agree.
 const points=geographic?roadRoutes['19'].map(([x,z]):[number,number]=>[x*10,z*10]):busRouteLine(busRoutes.find(route=>route.id==='19')!.points.map(([lng,lat]):[number,number]=>{const p=project(lat,lng);return [p.x,p.z];}),courts);
 const segments=points.slice(1).map((p,i)=>({a:new THREE.Vector3(points[i][0],0,points[i][1]),b:new THREE.Vector3(p[0],0,p[1])}));
 const lengths=segments.map(s=>s.a.distanceTo(s.b)),total=lengths.reduce((a,b)=>a+b,0);let distance=total*.45,yieldTime=0,placed=false;
 function poseAt(progress:number){let d=progress<=total?progress:2*total-progress;for(let i=0;i<segments.length;i++){if(d<=lengths[i]||i===segments.length-1){const {a,b}=segments[i],p=a.clone().lerp(b,d/lengths[i]),heading=Math.atan2(b.x-a.x,b.z-a.z)+(progress>total?Math.PI:0);if(traffic){p.x+=Math.cos(heading)*1.25;p.z-=Math.sin(heading)*1.25;}return {p,heading};}d-=lengths[i];}return null;}
 function animate(delta:number,running:boolean){
  if(running)yieldTime=Math.max(0,yieldTime-delta);
  const reverse=()=>Math.max(distance<=total?0:total,distance-delta*2.5);
  let next=running?(yieldTime>0?reverse():(distance+delta*5)%(total*2)):distance,pose=poseAt(next);if(!pose)return;
  const footprint=({p,heading}:NonNullable<ReturnType<typeof poseAt>>)=>({x:p.x*.1,z:p.z*.1,heading,halfWidth:.115,halfLength:.235});
  if(traffic&&!traffic.move(trafficId,footprint(pose))){
   // At a tight source bend, give an oncoming bus room to finish its turn.
   // Reverse along the same checked lane; never jump aside or ignore occupancy.
   if(!running||delta<=0||!traffic.blockers(trafficId,footprint(pose)).some(p=>Math.cos(p.heading-pose!.heading)<-.25))return;
   yieldTime=2;next=reverse();pose=poseAt(next);
   if(!pose||!traffic.move(trafficId,footprint(pose)))return;
  }
  if(placed){const travelled=(pose.p.x-van.position.x)*Math.sin(pose.heading)+(pose.p.z-van.position.z)*Math.cos(pose.heading);for(const wheel of wheels)wheel.rotation.x+=travelled/(van.scale.x*.55)}
  distance=next;van.position.copy(pose.p);van.rotation.y=pose.heading;placed=true;
 }
 animate(0,false);return {root,van,animate,setNight};
}
