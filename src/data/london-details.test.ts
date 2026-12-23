import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import {createBoroughMaterials,createBoroughTile} from '../scene/createBoroughTile.ts';
import {buildingHeight,containsPoint,type BoroughCell} from '../scene/boroughGeometry.ts';
import {createBoroughLifeAssets,createBoroughLife} from '../scene/createBoroughLife.ts';
import {destinationOutline,destinationLabelHeight} from '../scene/destinationHighlight.ts';
import {londonArtworks,londonMasts,londonStreetNames} from './londonDetails.ts';
import {places} from './places.ts';
import {busStopSites} from '../scene/boroughFurniture.ts';
import {boroughRoadProfile} from '../scene/boroughStreetEdges.ts';
import {stationPoint} from '../scene/stationRoofs.ts';
const files=fs.readdirSync('public/map/islington').filter(p=>p.endsWith('.json'));
const cells=files.map(p=>({id:p.replace(/-[a-f0-9]+\.json$/,''),data:JSON.parse(fs.readFileSync('public/map/islington/'+p,'utf8')) as BoroughCell}));
for(const id of [-72165470,4256246,4680891,107005576,5022282])test(`London landmark ${id} preserves the source ring and owns finite bounded geometry`,()=>{
 const f=cells.flatMap(c=>c.data.buildings).find(f=>Number(f.id)===id)!;const original=JSON.stringify(f),m=createBoroughMaterials();
 const tile=createBoroughTile({buildings:[f],roads:[],parks:[],trees:[],water:[],railways:[]},m);
 try{
  const wall=tile.root.children.find(o=>o.name===(id===107005576||id===5022282?'Barbican concrete':'London landmark masonry')) as THREE.Mesh;
  assert.ok(wall?.castShadow);const p=wall.geometry.getAttribute('position');
  for(const [x,z] of f.points)assert.ok(Array.from({length:p.count},(_,i)=>i).some(i=>Math.abs(p.getX(i)-x)<.00003&&Math.abs(p.getZ(i)-z)<.00003&&Math.abs(p.getY(i)-.012)<.00001),'mapped base vertex missing');
  tile.root.traverse(o=>{if(o instanceof THREE.Mesh)assert.ok(Array.from(o.geometry.getAttribute('position').array).every(Number.isFinite));});
  const bounds=new THREE.Box3().setFromObject(tile.root);assert.ok(bounds.max.y<buildingHeight(f.tags,f.points)+.15,'architectural crown exceeds its envelope');
  const place=places.find(p=>Number(p.sourceWay)===id)!;assert.ok(destinationLabelHeight(place)>bounds.max.y,'destination label covers its landmark crown');
  if(id===-72165470||id===4256246){
   let rooflightVertices=0;
   tile.root.traverse(o=>{if(o instanceof THREE.Mesh&&!(o instanceof THREE.InstancedMesh)&&o.material===m.glass){const p=o.geometry.getAttribute('position'),n=o.geometry.getAttribute('normal');for(let i=0;i<p.count;i++)if(n.getY(i)>.9){rooflightVertices++;assert.ok(containsPoint(p.getX(i),p.getZ(i),f.points));assert.ok(!f.holes?.some(h=>containsPoint(p.getX(i),p.getZ(i),h)));}}});
   assert.ok(rooflightVertices>0,'station roof has no upward-facing glazing');
  }
  const clock=tile.root.getObjectByName('London landmark clocks') as THREE.Mesh|undefined;
  assert.equal(!!clock,id===-72165470||id===4680891);
  let clockDisposed=false;
  if(clock){
   assert.equal(clock.material,m.detailPaint);
   assert.equal(clock.geometry.getAttribute('color').count,clock.geometry.getAttribute('position').count);
   clock.geometry.addEventListener('dispose',()=>clockDisposed=true);
  }
  assert.equal(JSON.stringify(f),original);let disposed=false;wall.geometry.addEventListener('dispose',()=>disposed=true);tile.dispose();assert.ok(disposed);
  if(clock)assert.ok(clockDisposed);
 }finally{m.dispose();}
});
test('rooflights run down both King’s Cross sheds, the Barlow span and all six northern bays',()=>{
 const m=createBoroughMaterials();
 try{
  for(const kings of [true,false]){
   const f=cells.flatMap(c=>c.data.buildings).find(f=>Number(f.id)===(kings?-72165470:4256246))!;
   const tile=createBoroughTile({buildings:[f],roads:[],parks:[],trees:[],water:[],railways:[]},m);
   try{
    const glazing=tile.root.children.filter(o=>o instanceof THREE.Mesh&&!(o instanceof THREE.InstancedMesh)&&o.material===m.glass);
    const check=(across:number,depth:number,minY:number)=>{
     const p=stationPoint(kings,across,depth);
     const ray=new THREE.Raycaster(new THREE.Vector3(p.x,6,p.y),new THREE.Vector3(0,-1,0));
     const hit=ray.intersectObjects(glazing,false)[0];
     assert.ok(hit&&hit.point.y>minY,`${f.id} missing raised glazing at ${across}, ${depth}`);
    };
    if(kings){
     for(const x of [-1.71,1.71])for(const depth of [1,9,16,24])check(x,depth,2);
     const arches=tile.root.getObjectByName(m.railwayDetails.portal.name) as THREE.InstancedMesh;
     assert.equal(arches.count,6);
     assert.equal(arches.material,m.stationFront.material);
    }else{
     for(const depth of [1,10,21])check(3.84,depth,2.8);
     for(let i=0;i<6;i++)for(const depth of [22,32,43])check(-.48+1.68*i,depth,1.8);
    }
   }finally{tile.dispose();}
  }
 }finally{m.dispose();}
});

test('hotel windows, dormers and spires share Blender meshes through cell eviction',()=>{
 const f=cells.flatMap(c=>c.data.buildings).find(f=>Number(f.id)===15694166)!;
 const m=createBoroughMaterials(),released=new Set<THREE.BufferGeometry>();
 const models=Object.values(m.railwayDetails);
 for(const g of models)g.addEventListener('dispose',()=>released.add(g));
 try{
  const tile=createBoroughTile({buildings:[f],roads:[],parks:[],trees:[],water:[],railways:[]},m);
  try{
   for(const g of [m.railwayDetails.window,m.railwayDetails.dormer,m.railwayDetails.spire]){
    const mesh=tile.root.getObjectByName(g.name);
    assert.ok(mesh instanceof THREE.InstancedMesh&&mesh.geometry===g&&mesh.count>1);
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
   }
   assert.ok(tile.root.getObjectByName('London landmark clocks'));
   const rooms=tile.root.children.filter(o=>o instanceof THREE.InstancedMesh&&o.geometry===m.railwayDetails.window);
   assert.equal(rooms.length,2);
   const pane=m.railwayDetails.window.getAttribute('stationLight');
   assert.ok(pane.array.some(x=>x>0)&&pane.array.some(x=>x===0));
   m.setNight(true);
   assert.ok(rooms.some(o=>o instanceof THREE.Mesh&&o.material===m.stationFront.material)&&m.stationFront.material.emissiveIntensity>0);
   m.setNight(false);
   assert.equal(m.stationFront.material.emissiveIntensity,0);
  }finally{tile.dispose();}
  assert.equal(released.size,0);
 }finally{m.dispose();}
 assert.equal(released.size,models.length);
});

test('gantry and deck supports clear mapped rail beds, streets and adjacent buildings across cells',()=>{
 const area=cells.filter(c=>['-2_3','-2_4','-3_3','-3_4'].includes(c.id));
 const buildings=area.flatMap(c=>c.data.buildings);
 const deck=(f:typeof buildings[number])=>Number(f.id)>=1423007800&&Number(f.id)<=1423007806;
 const segments=area.flatMap(({data})=>[...data.railways,...data.roads].flatMap(f=>{
  const radius=data.railways.includes(f)?.15:boroughRoadProfile(f.kind).width/2;
  return f.points.slice(1).map(([x,z],i)=>({
   line:new THREE.Line3(new THREE.Vector3(f.points[i][0],0,f.points[i][1]),new THREE.Vector3(x,0,z)),radius,
  }));
 }));
 const m=createBoroughMaterials(),matrix=new THREE.Matrix4(),feet:THREE.Vector3[]=[];
 let hangers=0;
 try{
  for(const {id,data} of area){
   const tile=createBoroughTile({buildings:data.buildings.filter(deck),railways:data.railways,roads:[],parks:[],trees:[],water:[]},m,undefined,id);
   try{
    assert.ok(tile.root.getObjectByName(m.railwayDetails.truss.name));
    for(const o of tile.root.children)if(o instanceof THREE.InstancedMesh){
     for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,matrix);
      const p=new THREE.Vector3().setFromMatrixPosition(matrix);
      if(o.material===m.concrete)feet.push(p.setY(0));
      if(o.material===m.paint&&Math.abs(p.y-.605)<.0001)hangers++;
     }
    }
   }finally{tile.dispose();}
  }
 }finally{m.dispose();}
 assert.equal(hangers,100,'include track intersections on the other side of a cell boundary');
 assert.equal(feet.length,22+21,'each gantry footing and deck pier has a single owner');
 const nearest=new THREE.Vector3();
 for(const p of feet){
  for(const {line,radius} of segments){
   line.closestPointToPoint(p,true,nearest);
   assert.ok(p.distanceTo(nearest)>radius+.1,`support at ${p.toArray()} obstructs a rail or street`);
  }
  assert.ok(!buildings.some(f=>!deck(f)&&containsPoint(p.x,p.z,f.points)));
 }
});

test('detail records match stored roof hosts, road ways and unique artwork cells',()=>{
 for(const mast of londonMasts){const f=cells.flatMap(c=>c.data.buildings).find(f=>Number(f.id)===mast.buildingId)!;assert.ok(f);assert.ok(containsPoint((mast.lng+.115)*6900,-(mast.lat-51.549)*11100,f.points));}
 const roads=new Set(cells.flatMap(c=>c.data.roads.map(r=>String(r.id).split(':')[0])));
 for(const street of londonStreetNames)assert.ok(roads.has(String(street.id)));
 for(const art of londonArtworks){const x=(art.lng+.115)*6900,z=-(art.lat-51.549)*11100;assert.equal(cells.filter(c=>c.id===`${Math.floor(x/40)}_${Math.floor(z/40)}`).length,1);}
});
test('black cab overlays and walking officers inherit accepted poses and pause with their original routes',()=>{
 const assets=createBoroughLifeAssets();let cabs=0,officers=0;
 try{
  assets.geometry.taxi.computeBoundingBox();const bounds=assets.geometry.taxi.boundingBox!;assert.ok(bounds.min.x>=-.103&&bounds.max.x<=.103&&bounds.min.z>=-.2&&bounds.max.z<=.2);
  for(const cell of cells.filter(c=>['-2_4','-2_5','-3_5','1_-1'].includes(c.id))){
   const life=createBoroughLife(cell.data,assets);try{
    life.animate(.3,true,true);const car=life.root.getObjectByName('Borough car') as THREE.InstancedMesh,taxi=life.root.getObjectByName('Borough taxi') as THREE.InstancedMesh,person=life.root.getObjectByName('Borough person') as THREE.InstancedMesh,officer=life.root.getObjectByName('Borough officer') as THREE.InstancedMesh,a=new THREE.Matrix4(),b=new THREE.Matrix4();
    for(const [overlay,base] of [[taxi,car],[officer,person]])if(overlay)for(let i=0;i<overlay.count;i++){overlay.getMatrixAt(i,a);if(a.elements[15]!==1)continue;base.getMatrixAt(i,b);assert.deepEqual(a.elements,b.elements);if(overlay===taxi)cabs++;else officers++;}
    const before=[taxi,officer].filter(Boolean).map(m=>Array.from(m.instanceMatrix.array));life.animate(10,false,false);for(const [i,m]of [taxi,officer].filter(Boolean).entries())assert.deepEqual(Array.from(m.instanceMatrix.array),before[i]);
    life.clearTraffic();life.animate(10,false,false);
    if(taxi)assert.ok(Array.from(taxi.instanceMatrix.array).every(value=>value===0),'cleared traffic leaves a cab body behind');
    if(officer)assert.deepEqual(Array.from(officer.instanceMatrix.array),before[taxi?1:0],'clearing road traffic also clears pedestrians');
    life.animate(.05,true,false);
    if(taxi)for(let i=0;i<taxi.count;i++){taxi.getMatrixAt(i,a);if(a.elements[15]!==1)continue;car.getMatrixAt(i,b);assert.deepEqual(a.elements,b.elements,'resumed cab differs from accepted road pose');}
   }finally{life.dispose();}
  }
  assert.ok(cabs>0);assert.ok(officers>0);
 }finally{assets.dispose();}
});

test('public art builds once in its source cell, and roadside plates stay bounded',()=>{
 const materials=createBoroughMaterials();let artworks=0,masts=0,signs=0;
 try{for(const cell of cells.filter(c=>['-2_4','-2_5','-3_4','-3_5'].includes(c.id))){
  const tile=createBoroughTile(cell.data,materials,undefined,cell.id);
  try{const details=tile.root.userData.coverage.londonDetails;artworks+=details.artworks;masts+=details.masts;signs+=details.streetNames;assert.ok(details.streetNames<=5);}finally{tile.dispose();}
 }assert.equal(artworks,2);assert.equal(masts,2);assert.ok(signs>0);}finally{materials.dispose();}
});
test('King’s Cross selection stays at its eaves instead of floating at the clock crown',()=>{
 const f=cells.flatMap(c=>c.data.buildings).find(f=>Number(f.id)===-72165470)!;
 const outline=destinationOutline(f);try{outline.computeBoundingBox();assert.ok(Math.abs(outline.boundingBox!.max.y-(buildingHeight(f.tags,f.points)*.36+.04))<.00001);}finally{outline.dispose();}
});
test('public art keeps its source anchor, casts shadows and releases cell geometry without disposing shared metals',()=>{
 const materials=createBoroughMaterials();let released=0;
 for(const material of [materials.bronze,materials.weatheringSteel])material.addEventListener('dispose',()=>released++);
 try{for(const art of londonArtworks){
  const x=(art.lng+.115)*6900,z=-(art.lat-51.549)*11100,tile=createBoroughTile({buildings:[],roads:[],parks:[],trees:[],railways:[],water:[]},materials,undefined,`${Math.floor(x/40)}_${Math.floor(z/40)}`);
  try{
   const mesh=tile.root.getObjectByName(art.kind==='newton'?'London bronze sculpture':'London weathering steel sculpture') as THREE.Mesh;
   assert.ok(mesh?.castShadow);assert.equal(mesh.material,art.kind==='newton'?materials.bronze:materials.weatheringSteel);
   const bounds=new THREE.Box3().setFromObject(mesh);assert.ok(bounds.min.x>x-.4&&bounds.max.x<x+.4&&bounds.min.z>z-.4&&bounds.max.z<z+.4);
   assert.ok(bounds.min.y>=0&&bounds.max.y<destinationLabelHeight(places.find(p=>p.sourceNode===String(art.id))!));
   assert.ok(Array.from(mesh.geometry.getAttribute('position').array).every(Number.isFinite));
   if(art.kind==='paradigm'){const colors=mesh.geometry.getAttribute('color');assert.equal(colors.count,mesh.geometry.getAttribute('position').count);assert.ok(new Set(Array.from(colors.array)).size>4);}
   let disposed=false;mesh.geometry.addEventListener('dispose',()=>disposed=true);tile.dispose();assert.ok(disposed);assert.equal(released,0);
  }catch(error){tile.dispose();throw error;}
 }}finally{materials.dispose();}
 assert.equal(released,2);
});
test('street plates have independent outward-facing text on both sides of the backing',()=>{
 const materials=createBoroughMaterials(),tile=createBoroughTile({buildings:[],roads:[{id:4256091,kind:'residential',points:[[0,0],[4,0]]}],parks:[],trees:[],railways:[],water:[]},materials);
 try{
  const material=materials.streetSigns.get('Argyle Street')!,mesh=tile.root.children.find(o=>o instanceof THREE.Mesh&&o.material===material) as THREE.Mesh;
  assert.equal(material.side,THREE.FrontSide);assert.equal(tile.root.userData.coverage.londonDetails.streetNames,1);
  const p=mesh.geometry.getAttribute('position'),n=mesh.geometry.getAttribute('normal');assert.equal(p.count,12);
  for(const side of [-1,1]){const vertices:number[]=Array.from({length:p.count},(_,i)=>i).filter(i=>n.getZ(i)*side>.99);assert.equal(vertices.length,6);for(const i of vertices)assert.ok(Math.abs(p.getZ(i)-(.38+.007*side))<1e-5);}
 }finally{tile.dispose();materials.dispose();}
});
test('bus-stop flags keep recorded coordinates and face along the nearest source carriageway',()=>{
 const materials=createBoroughMaterials();let checked=0;
 try{for(const cell of cells.filter(c=>['-2_4','-2_5','-3_5'].includes(c.id))){
  const stops=busStopSites(cell.data,cell.id),tile=createBoroughTile(cell.data,materials,undefined,cell.id);
  try{
   const flags=tile.root.getObjectByName('London bus stop flags') as THREE.InstancedMesh;
   const p=flags.geometry.getAttribute('position'),n=flags.geometry.getAttribute('normal');
   assert.ok(stops.length>0&&stops.length<=12);assert.ok(Array.from(p.array).every(Number.isFinite));
   assert.equal(flags.geometry,materials.busStop.geometry);
   assert.equal(flags.count,stops.length);
   for(const [index,stop] of stops.entries()){
    const pose=new THREE.Matrix4();
    flags.getMatrixAt(index,pose);
    const expected=new THREE.Matrix4().makeRotationY(stop.heading).setPosition(stop.x,0,stop.z);
    assert.ok(pose.elements.every((v,i)=>Math.abs(v-expected.elements[i])<.00004));
    assert.equal(stop.x,(stop.lng+.115)*6900);assert.equal(stop.z,-(stop.lat-51.549)*11100);
    const runs=cell.data.roads.filter(r=>!boroughRoadProfile(r.kind).walking).flatMap(r=>r.points.slice(1).map((b,i)=>{const a=r.points[i],dx=b[0]-a[0],dz=b[1]-a[1],l2=dx*dx+dz*dz,t=l2?Math.max(0,Math.min(1,((stop.x-a[0])*dx+(stop.z-a[1])*dz)/l2)):0;return {dx,dz,d:Math.hypot(stop.x-a[0]-dx*t,stop.z-a[1]-dz*t)};})).filter(r=>Math.hypot(r.dx,r.dz)>=.001).sort((a,b)=>a.d-b.d);
    assert.ok(Math.abs(Math.sin(stop.heading+Math.atan2(runs[0].dz,runs[0].dx)))<1e-8);
    const nx=Math.sin(stop.heading),nz=Math.cos(stop.heading);
    for(const side of [-1,1]){
     const normal=new THREE.Vector3(),point=new THREE.Vector3();
     let vertices=0;
     for(let i=0;i<p.count;i++){
      if(Math.abs(p.getZ(i)-side*.007)>1e-6)continue;
      normal.fromBufferAttribute(n,i).transformDirection(pose);
      point.fromBufferAttribute(p,i).applyMatrix4(pose);
      assert.ok(Math.hypot(point.x-stop.x,point.z-stop.z)<.04&&Math.abs(point.y-.299)<.032);
      assert.ok(Math.abs(normal.x-nx*side)<1e-5&&Math.abs(normal.z-nz*side)<1e-5);
      vertices++;
     }
     assert.equal(vertices,120,'expected 20 outward-facing ring segments per side');
    }
    checked++;
   }
   let disposed=false;
   flags.addEventListener('dispose',()=>disposed=true);
   let sharedDisposed=false;
   const trackRelease=()=>{sharedDisposed=true};
   flags.geometry.addEventListener('dispose',trackRelease);
   tile.dispose();
   flags.geometry.removeEventListener('dispose',trackRelease);
   assert.ok(disposed&&!sharedDisposed);
  }catch(error){tile.dispose();throw error;}
 }}finally{materials.dispose();}
 assert.ok(checked>10);
});

test('shared stop flags fit behind the red rings and night finishes restore daylight exactly',()=>{
 const materials=createBoroughMaterials();
 const {busStop,road,parkPath}=materials;
 const pavement=parkPath.color.clone(),asphalt=road.color.clone();
 let releases=0;
 for(const asset of [busStop.geometry,busStop.material])asset.addEventListener('dispose',()=>releases++);
 try {
  const p=busStop.geometry.getAttribute('position');
  assert.equal(p.count,busStop.geometry.getAttribute('color').count);
  for(let i=0;i<p.count;i++){
   assert.ok(Math.abs(p.getX(i))<=.05001&&p.getY(i)>=0&&p.getY(i)<.34);
   // Above the collar, only the painted ring and bar stand proud of the enamel.
   if(p.getY(i)>.24 && Math.abs(p.getZ(i))>=.0065){
    assert.ok(Math.abs(p.getZ(i))<.00711&&p.getY(i)>.267&&p.getY(i)<.331);
    assert.ok(busStop.geometry.getAttribute('color').getY(i)<.08);
   }
  }
  for(let i=0;i<2;i++){
   materials.setNight(true);
   assert.ok(busStop.material.emissiveIntensity>0&&parkPath.color.r>pavement.r&&road.color.r>asphalt.r);
   materials.setNight(false);
   assert.equal(busStop.material.emissiveIntensity,0);
   assert.ok(road.color.equals(asphalt)&&parkPath.color.equals(pavement));
  }
 } finally {materials.dispose()}
 assert.equal(releases,2);
});

test('the piazza remains open between the British Library entrance and the sculpture',()=>{
 const f=cells.flatMap(c=>c.data.buildings).find(f=>Number(f.id)===4680891)!;
 const m=createBoroughMaterials(),tile=createBoroughTile({buildings:[f],roads:[],parks:[],trees:[],water:[],railways:[]},m);
 try{
  // A horizontal sightline parallel to the five bays, in front of the entrance.
  // Clipping the concave footprint along world Z used to span this with a wall.
  const a=f.points[55],b=f.points[54];
  const along=new THREE.Vector3(b[0]-a[0],0,b[1]-a[1]).normalize();
  const start=new THREE.Vector3(a[0],.35,a[1]).add(along).add(new THREE.Vector3(-along.z,0,along.x));
  const end=start.clone().addScaledVector(along,4.5);
  const meshes=tile.root.children.filter(o=>o instanceof THREE.Mesh);
  for(const [p,q] of [[start,end],[end,start]]){
   const ray=new THREE.Raycaster(p,q.clone().sub(p).normalize(),0,p.distanceTo(q));
   assert.equal(ray.intersectObjects(meshes,false).length,0,'wall crosses the piazza');
  }
  const front=new THREE.Raycaster(start,new THREE.Vector3(along.z,0,-along.x),0,1.1);
  assert.ok(front.intersectObjects(meshes,false).length,'missing south elevation');
 }finally{tile.dispose();m.dispose();}
});

test('landmark visits share Blender details across tile eviction and clear their labels',()=>{
 const m=createBoroughMaterials(),details=m.landmarkDetails;
 const disposed=new Set<THREE.BufferGeometry>();
 for(const g of Object.values(details))g.addEventListener('dispose',()=>disposed.add(g));
 try{
  for(const [id,slug,expected] of [
   [27815160,'union-chapel',[[details.rose,1],[details.chapelPorch,1],[details.lantern,1]]],
   [37371124,'clock-tower',[[details.marketArch,8],[details.marketClock,4],[details.marketVane,1]]],
   [4680891,'british-library',[[details.libraryShade,43]]],
   [5022282,'bt-tower',[[details.btGallery,5],[details.btMast,1]]],
   [230253685,'estorick',[[details.fanlight,2],[details.lodgeArch,4],[details.balcony,3]]],
   [190831613,'canal-museum',[[details.loadingDoor,2],[details.hoist,1]]],
   [98992534,'sadlers-wells',[[details.theatreDoors,8],[details.projection,1],[details.banner,2]]],
   [27511817,'kings-place',[[details.canopyArm,2]]],
   [27822406,'town-hall',[[details.pilaster,6],[details.pediment,2]]],
   [34038687,'barbican-centre',[]],
  ] as const){
   const f=cells.flatMap(c=>c.data.buildings).find(f=>Number(f.id)===id)!;
   const original=JSON.stringify(f);
   const tile=createBoroughTile({buildings:[f],roads:[],parks:[],trees:[],water:[],railways:[]},m);
   try{
    for(const [g,count] of expected){
     const meshes=tile.root.children.filter((o):o is THREE.InstancedMesh=>o instanceof THREE.InstancedMesh&&o.geometry===g);
     assert.equal(meshes.reduce((n,mesh)=>n+mesh.count,0),count,g.name);
     if([details.marketClock,details.rose,details.fanlight,details.loadingDoor,details.theatreDoors,details.projection].includes(g)){
      assert.ok(meshes.every(mesh=>mesh.material===m.stationFront.material));
     }
    }
    const bounds=new THREE.Box3().setFromObject(tile.root);
    assert.ok(destinationLabelHeight(places.find(p=>p.id===slug)!)>bounds.max.y,slug);
    if(slug==='union-chapel'){
     assert.ok(Math.abs(bounds.max.y-5.182)<.001);
     assert.ok(tile.root.getObjectByName('London landmark masonry'));
    }
    assert.equal(JSON.stringify(f),original);
   }finally{tile.dispose();}
   assert.equal(disposed.size,0,'eviction released a shared model');
  }
 }finally{m.dispose();}
 assert.equal(disposed.size,Object.keys(details).length);
});

test('arts venues retain each mapped corner and seat the roof lights inside the walls',()=>{
 const m=createBoroughMaterials();
 try{
  for(const id of [230253685,190831613,98992534,27511817,27822406,34038687]){
   const f=cells.flatMap(c=>c.data.buildings).find(f=>Number(f.id)===id)!;
   const tile=createBoroughTile({buildings:[f],roads:[],parks:[],trees:[],water:[],railways:[]},m);
   try{
    const meshes=tile.root.children.filter((o):o is THREE.Mesh=>o instanceof THREE.Mesh);
    const base=meshes.find(o=>!(o instanceof THREE.InstancedMesh)&&o.material===(
     id===34038687||id===27511817?m.concrete:id===230253685||id===190831613?m.stationBrick:m.londonBrick));
    assert.ok(base?.castShadow);
    const p=base.geometry.getAttribute('position');
    for(const [x,z] of f.points)assert.ok(Array.from({length:p.count},(_,i)=>i).some(i=>
     Math.abs(p.getX(i)-x)<.00003&&Math.abs(p.getZ(i)-z)<.00003&&Math.abs(p.getY(i)-.012)<.00001),String(id));
    let gables=0;
    for(const mesh of meshes){
     const pos=mesh.geometry.getAttribute('position');
     assert.ok(Array.from(pos.array).every(Number.isFinite));
     if(mesh instanceof THREE.InstancedMesh||mesh.material!==m.glass)continue;
     for(let i=0;i<pos.count;i++){
      assert.ok(containsPoint(pos.getX(i),pos.getZ(i),f.points),`roof light outside ${id}`);
      gables++;
     }
    }
    if(id!==190831613)assert.ok(gables>0,String(id));
    if(id===27511817){
     const glazing=meshes.filter(o=>o instanceof THREE.InstancedMesh&&o.geometry===m.landmarkDetails.curtainBay);
     assert.equal(glazing.length,2,'lit and unlit panels should each draw in one batch');
     const screen=new THREE.Box3();
     for(const mesh of glazing)screen.expandByObject(mesh);
     assert.ok(screen.min.x<-49.51&&screen.min.x>-49.61,'York Way glazing should stand clear of the inner wall');
     const kerb=-50.3969+boroughRoadProfile('primary').width/2;
     assert.ok(new THREE.Box3().setFromObject(tile.root).min.x>kerb,'canopy reaches the road');
    }
   }finally{tile.dispose();}
  }
 }finally{m.dispose();}
});
