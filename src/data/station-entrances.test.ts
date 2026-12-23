import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import {stationEntrances,stationArrival} from './stationEntrances.ts';
import {boroughGeography,buildingHeight,containsPoint,type BoroughCell} from '../scene/boroughGeometry.ts';
import {createBoroughMaterials,createBoroughTile} from '../scene/createBoroughTile.ts';
import {roofDetailSites} from '../scene/boroughRoofDetails.ts';
import {destinationLabelHeight} from '../scene/destinationHighlight.ts';
const source=(id:string):BoroughCell=>JSON.parse(fs.readFileSync('public/'+boroughGeography.cells.find(c=>c.id===id)!.url,'utf8'));
const stationCells=['1_4','1_7','6_0','1_0','0_-2','1_-3','3_0','3_2'];

test('station street arrivals match source hosts and outward facade signs; cells release their own geometry',()=>{
 const materials=createBoroughMaterials();let sharedReleased=0;
 const {geometry,material}=materials.stationFront;
 let frontReleased=0;
 for(const resource of [geometry,material])resource.addEventListener('dispose',()=>frontReleased++);
 geometry.computeBoundingBox();
 assert.ok(geometry.boundingBox!.max.z<=1.551,'stay within the original landing depth');
 assert.ok(geometry.boundingBox!.max.y<3.32,'leave the station name and network symbol clear');
 const light=geometry.getAttribute('stationLight');
 assert.equal(light.count,geometry.getAttribute('position').count);
 assert.equal(Math.min(...light.array),0);
 assert.equal(Math.max(...light.array),1);
 materials.setNight(true);assert.ok(material.emissiveIntensity>0);
 materials.setNight(false);assert.equal(material.emissiveIntensity,0);
 for(const sign of materials.stationSigns.values())sign.addEventListener('dispose',()=>sharedReleased++);
 try{for(const [i,id] of stationCells.entries()){
  const entry=stationEntrances[i],data=source(id),host=data.buildings.find(f=>Number(f.id)===entry.building)!;
  assert.ok(host);const before=JSON.stringify(data),a=host.points[entry.edge],b=host.points[entry.edge+1],dx=b[0]-a[0],dz=b[1]-a[1];
  const signed=host.points.slice(1).reduce((sum,q,i)=>sum+host.points[i][0]*q[1]-q[0]*host.points[i][1],0),sign=signed>0?1:-1;
  assert.ok(Math.abs(Math.sin(entry.facing)-dz/Math.hypot(dx,dz)*sign)<1e-8);assert.ok(Math.abs(Math.cos(entry.facing)+dx/Math.hypot(dx,dz)*sign)<1e-8);
  const x=(entry.lng+.115)*6900,z=-(entry.lat-51.549)*11100,t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));
  assert.ok(Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)<.17,'entrance no longer matches stored facade');
  const tile=createBoroughTile(data,materials,undefined,id);
  try{
   assert.equal(tile.root.userData.coverage.stationEntrances,1);
   // Glazed bays share the night material. Only the original portal is the arrival.
   const fronts=tile.root.children.filter((o):o is THREE.InstancedMesh=>o instanceof THREE.InstancedMesh&&o.geometry===geometry);
   assert.equal(fronts.length,1);
   const [front]=fronts;assert.equal(front.count,1);assert.equal(front.material,material);
   const transform=new THREE.Matrix4();front.getMatrixAt(0,transform);
   const outward=new THREE.Vector3(0,0,1).transformDirection(transform);
   assert.ok(Math.abs(outward.x-Math.sin(entry.facing))<1e-5&&Math.abs(outward.z-Math.cos(entry.facing))<1e-5);
   assert.ok(Math.abs(transform.elements[12]-(a[0]+t*dx))<.0001&&Math.abs(transform.elements[14]-(a[1]+t*dz))<.0001);
   const name=tile.root.children.find(o=>o instanceof THREE.Mesh&&o.material===materials.stationSigns.get(entry.name)) as THREE.Mesh;
   assert.ok(name);const p=name.geometry.getAttribute('position'),n=name.geometry.getAttribute('normal');
   for(let j=0;j<p.count;j++){assert.ok(Math.abs(p.getY(j)-.39)<.06);assert.ok(Math.abs(n.getX(j)-Math.sin(entry.facing))<1e-5&&Math.abs(n.getZ(j)-Math.cos(entry.facing))<1e-5);}
   assert.ok(Array.from(p.array).every(Number.isFinite));assert.equal(JSON.stringify(data),before);
   if(entry.network!=='rail'){
    const bar=tile.root.children.find(o=>o instanceof THREE.Mesh&&o.material===materials.stationSigns.get(entry.network.toUpperCase())) as THREE.Mesh;
    assert.ok(bar,'street entrance needs its network bar separate from the station name');
    const normal=bar.geometry.getAttribute('normal'),position=bar.geometry.getAttribute('position');
    for(let j=0;j<normal.count;j++){assert.ok(Math.abs(normal.getX(j)-Math.sin(entry.facing))<1e-5&&Math.abs(normal.getZ(j)-Math.cos(entry.facing))<1e-5,'network lettering must face out from the host wall');assert.ok(position.getY(j)>.56&&position.getY(j)<.62);}
   }
   if('canopy' in entry){
    const canopy=data.buildings.find(f=>Number(f.id)===entry.canopy)!;
    assert.equal(canopy.tags?.building,'roof');
    const shelter=createBoroughTile({buildings:[canopy],roads:[],water:[],parks:[],trees:[],railways:[]},materials);
    try{const bounds=new THREE.Box3().setFromObject(shelter.root);assert.ok(bounds.max.y<.36,'canopy hides the entrance fascia');const roof=shelter.root.children.find(o=>o instanceof THREE.Mesh&&!(o instanceof THREE.InstancedMesh)) as THREE.Mesh;assert.ok(roof);assert.ok(roof.geometry.getAttribute('position').getY(0)>.33,'roof was extruded to the ground');}finally{shelter.dispose();}
   }
   const arrival=stationArrival(entry.name,0,0);assert.deepEqual(arrival,{lat:entry.lat,lng:entry.lng,zoom:45});assert.ok(destinationLabelHeight({...entry,...arrival})>.7);
   let disposed=false;name.geometry.addEventListener('dispose',()=>disposed=true);tile.dispose();assert.ok(disposed);assert.equal(sharedReleased,0);
  }catch(error){tile.dispose();throw error;}
   assert.equal(frontReleased,0);
 }}finally{materials.dispose();}
 assert.equal(frontReleased,2);
 assert.equal(sharedReleased,materials.stationSigns.size);assert.deepEqual(stationArrival('Unverified station',51,-.1,18),{lat:51,lng:-.1,zoom:18});
});

test('station halls retain the source walls and seat the glazed roofs inside each footprint',()=>{
 const materials=createBoroughMaterials(),parts=materials.landmarkDetails;
 const build=(buildings:BoroughCell['buildings'])=>createBoroughTile({buildings,roads:[],water:[],parks:[],trees:[],railways:[]},materials);
 try{for(const [i,id] of stationCells.entries()){
  const {name,building,network}=stationEntrances[i],host=source(id).buildings.find(f=>Number(f.id)===building)!;
  const tile=build([host]),height=buildingHeight(host.tags,host.points);
  try{
   const instances=tile.root.children.filter((o):o is THREE.InstancedMesh=>o instanceof THREE.InstancedMesh);
   const count=(g:THREE.BufferGeometry)=>instances.reduce((n,m)=>n+(m.geometry===g?m.count:0),0);
   assert.equal(count(parts.oxbloodArch),name==='Holloway Road'?6:0);
   assert.equal(count(parts.arsenalRing),name==='Arsenal'?1:0);
   assert.equal(count(parts.signCase),network==='rail'?0:1);
   assert.equal(count(parts.bookingHall)>0,name!=='Canonbury');
   const walls=tile.root.children.find((o):o is THREE.Mesh=>o instanceof THREE.Mesh&&!(o instanceof THREE.InstancedMesh)&&
    [materials.stationBrick,materials.londonBrick,materials.concrete].some(m=>m===o.material));
   assert.ok(walls,name);
   const vertices=walls.geometry.getAttribute('position'),point=new THREE.Vector3(),matrix=new THREE.Matrix4();
   for(const [x,z] of host.points)for(const y of [.012,height+.012]){
    const corner=new THREE.Vector3(x,y,z);
    let found=false;
    for(let j=0;j<vertices.count&&!found;j++)found=point.fromBufferAttribute(vertices,j).distanceTo(corner)<.00003;
    assert.ok(found,name+' lost part of its mapped wall');
   }
   assert.ok(count(parts.hallRoof)+count(parts.lanternRoof)>0,name);
   for(const m of instances){
    assert.ok(m.instanceMatrix.array.every(Number.isFinite));
    if(m.geometry!==parts.hallRoof&&m.geometry!==parts.lanternRoof)continue;
    assert.equal(m.material,materials.stationFront.material,name+' needs continuous lighting across the hall');
    const positions=m.geometry.getAttribute('position');
    for(let j=0;j<m.count;j++){
     m.getMatrixAt(j,matrix);
     let low=Infinity;
     for(let k=0;k<positions.count;k++){
      point.fromBufferAttribute(positions,k).applyMatrix4(matrix);low=Math.min(low,point.y);
      assert.ok(containsPoint(point.x,point.z,host.points)&&!host.holes?.some(h=>containsPoint(point.x,point.z,h)),name+' roof overhang');
     }
     assert.ok(Math.abs(low-height-.015)<.00001,name+' detached roof light');
    }
   }
  }finally{tile.dispose();}
  if(name==='Arsenal'){
   const unrelated=build([{...host,id:1}]);
   try{
    assert.equal(unrelated.root.userData.coverage.stationEntrances,0);
    assert.ok(!unrelated.root.children.some(o=>o instanceof THREE.InstancedMesh&&[parts.arsenalRing,parts.signCase,parts.lanternRoof].includes(o.geometry)));
   }finally{unrelated.dispose();}
  }
 }}finally{materials.dispose();}
});

test('roof detail clearance respects concave outlines, courtyard holes and cell budgets',()=>{
 const hole=[[2,2],[4,2],[4,4],[2,4],[2,2]],f={id:11,points:[[0,0],[6,0],[6,2],[4,2],[4,6],[0,6],[0,0]],holes:[hole]};
 const sites=roofDetailSites(f);assert.ok(sites.length>0&&sites.length<=2);
 for(const site of sites)for(let i=0;i<64;i++){
  const x=site.x+Math.cos(i*Math.PI/32)*.429,z=site.z+Math.sin(i*Math.PI/32)*.429;
  assert.ok(containsPoint(x,z,f.points));assert.ok(!containsPoint(x,z,hole));
 }
 const materials=createBoroughMaterials();
 try{for(const id of ['1_4','1_7','6_0']){
  const tile=createBoroughTile(source(id),materials,undefined,id);try{assert.ok(tile.root.userData.coverage.illustrativeRoofDetails>0&&tile.root.userData.coverage.illustrativeRoofDetails<=24);assert.ok(tile.root.userData.coverage.illustrativeNests<=2);}finally{tile.dispose();}
 }}finally{materials.dispose();}
});

test('flat roof extractors share one batch, sit on the membrane and stay within the cleared site',()=>{
 const materials=createBoroughMaterials(),{geometry,material}=materials.extractor;
 let released=0;
 for(const resource of [geometry,material])resource.addEventListener('dispose',()=>released++);
 const points=[[0,0],[4,3],[1,7],[-3,4],[0,0]];
 const building={id:7,points,tags:{building:'commercial',height:'10'}};
 const sites=roofDetailSites(building);
 try{
  for(const id of [7,9]){
   const tile=createBoroughTile({buildings:[{...building,id}],roads:[],water:[],parks:[],trees:[],railways:[]},materials);
   try{
    const fans=tile.root.children.filter(o=>o instanceof THREE.InstancedMesh&&o.geometry===geometry) as THREE.InstancedMesh[];
    if(id===9){assert.equal(fans.length,0,'retain the round cowl variant');continue;}
    assert.equal(fans.length,1);
    assert.equal(fans[0].count,sites.length);
    const p=geometry.getAttribute('position');
    assert.equal(p.count,geometry.getAttribute('color').count);
    assert.ok(p.count<=300*3);
    sites.forEach(({x,z},i)=>{
     const matrix=new THREE.Matrix4();
     fans[0].getMatrixAt(i,matrix);
     const bounds=new THREE.Box3();
     for(let j=0;j<p.count;j++){
      const v=new THREE.Vector3().fromBufferAttribute(p,j).applyMatrix4(matrix);
      bounds.expandByPoint(v);
      assert.ok(Math.hypot(v.x-x,v.z-z)<.43);
     }
     assert.ok(Math.abs(bounds.min.y-1.015)<1e-5&&bounds.max.y<1.15);
    });
   }finally{tile.dispose();}
   assert.equal(released,0);
  }
 }finally{materials.dispose();}
 assert.equal(released,2);
});
