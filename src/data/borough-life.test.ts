import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { OBB } from 'three/addons/math/OBB.js'
import { canalSites } from '../scene/canalDetails.ts'
import { createCanalDetails } from '../scene/mapFurniture.ts'
import fs from 'node:fs'
import {sampleRoadRun} from '../scene/connectedRoadRuns.ts'
import { createBoroughLife,createBoroughLifeAssets,type MovingLife } from '../scene/createBoroughLife.ts'
import { createIslington,streetLifeStarts } from '../scene/createIslington.ts'
import { picnicSites } from '../scene/parkPicnics.ts'
import { venues } from './venues.ts'
import { inPolygon,lifePaths,lifePose,roadLifePose } from '../scene/boroughLifePaths.ts'
import { boroughRoadProfile } from '../scene/boroughStreetEdges.ts'
import { boroughGeography,boroughCourts,type BoroughCell } from '../scene/boroughGeometry.ts'
import { createBoroughMaterials,createBoroughTile } from '../scene/createBoroughTile.ts'
import { canonburyRail } from '../scene/stationRail.ts'
import { createTrafficSpace } from '../scene/trafficSpace.ts'
const source=(id:string):BoroughCell=>JSON.parse(fs.readFileSync('public/'+boroughGeography.cells.find(c=>c.id===id)!.url,'utf8'))

test('Street life can frame actual miniature starting positions before detail streams in',()=>{
 const world=createIslington(venues),assets=createBoroughLifeAssets()
 try{
  for(const kind of Object.keys(streetLifeStarts) as MovingLife[]){
   const point=world.lifeLocation(kind,new THREE.Vector3())
   assert.ok(point,kind)
   const life=createBoroughLife(source(streetLifeStarts[kind].cell),assets)
   try{
    const actor=life.lifeTarget(kind,point)
    const pose=actor?.point.clone()
    assert.ok(actor&&pose&&Math.hypot(point.x-pose.x,point.z-pose.z)<.05,kind)
    life.animate(.5,false,false)
    assert.deepEqual(life.readTarget(actor),pose)
    if(kind==='jogger'||kind==='dog'||kind==='boat'||kind==='courier'||kind==='pram'||kind==='scooter'){
     // The boat accelerates slowly from the end of its canal segment.
     for(let i=0;i<(kind==='boat'?200:10);i++)life.animate(.05,true,false)
     const moved=life.readTarget(actor)
     assert.ok(moved&&moved.distanceTo(pose)>.01,kind)
    }
   }finally{life.dispose()}
  }
  for(const [x,z] of Object.values(picnicSites).flat()){
   const point=new THREE.Vector3(x,0,z)
   assert.deepEqual(world.lifeLocation('picnic',point),point)
  }
  const reader=world.lifeLocation('reader',new THREE.Vector3())
  const materials=createBoroughMaterials(),tile=createBoroughTile(source('2_-1'),materials,undefined,'2_-1')
  try{
   assert.ok(reader&&tile.readerSeats.some(({park,x,z})=>park&&Math.hypot(reader.x-x,reader.z-z)<.001))
   assert.equal(world.lifeMarker(),null)
  }finally{tile.dispose();materials.dispose()}
 }finally{world.dispose();assets.dispose()}
})

test('Street life picks the closest jogger even when walkers share the batch',()=>{
 const assets=createBoroughLifeAssets(),life=createBoroughLife(source('2_-1'),assets)
 try{
  const people=life.root.getObjectByName('Borough person') as THREE.InstancedMesh
  const pose=new THREE.Matrix4()
  let moving=0
  for(let i=0;i<people.count;i++){
   people.getMatrixAt(i,pose)
   const point=new THREE.Vector3().setFromMatrixPosition(pose)
   if(pose.elements[5]<.997){
    moving++
    assert.deepEqual(life.lifeTarget('jogger',point)?.point,point)
   }
  }
  assert.ok(moving>1)
  life.clearTraffic()
  assert.equal(life.lifeTarget('cycle',new THREE.Vector3()),null)
 }finally{life.dispose();assets.dispose()}
})

test('local actors use bounded source paths and keep off buildings and courts',()=>{
 for(const id of ['2_-1','1_-1','3_4']){
  const data=source(id),paths=lifePaths(data)
  assert.ok(paths.cars.length<=6&&paths.walkers.length<=12&&paths.foxes.length<=1&&paths.birds.length<=2&&paths.boats.length<=1)
  assert.ok(paths.pavements.length<=4)
  for(const path of [...paths.cars,...paths.walkers,...paths.pavements,...paths.foxes])for(let i=0;i<=100;i++){
   const {x,z}=sampleRoadRun(path,path.length*i/100)
   assert.ok(!data.buildings.some(f=>inPolygon(x,z,f)),id+' actor inside building')
   assert.ok(!boroughCourts.some(f=>inPolygon(x,z,f)),id+' actor inside court')
  }
 }
})
test('extra pavement walks are centred on the paving and stop clear of junctions, rail and trees',()=>{
 const data=source('2_-1'),paths=lifePaths(data)
 assert.equal(paths.walkers.length,12)
 assert.ok(paths.pavements.length>0)
 const edge=new THREE.Line3(),point=new THREE.Vector3(),nearest=new THREE.Vector3()
 const streets=[...data.roads,...data.railways].filter(r=>!boroughRoadProfile(r.kind).walking)
 for(const path of paths.pavements){
  assert.ok(![...paths.cars,...paths.walkers].some(r=>r.sourceId===path.sourceId))
  for(let n=0;n<=80;n++){
   const {x,z}=sampleRoadRun(path,n*path.length/80)
   assert.ok(!data.water.some(f=>inPolygon(x,z,f)))
   assert.ok(data.trees.every(t=>Math.hypot(x-t.points[0][0],z-t.points[0][1])>.07))
   point.set(x,0,z)
   let onPaving=false
   for(const street of streets)for(let i=1;i<street.points.length;i++){
    const [a,b]=[street.points[i-1],street.points[i]]
    edge.start.set(a[0],0,a[1]);edge.end.set(b[0],0,b[1])
    const width=street.kind==='rail'?.3:boroughRoadProfile(street.kind).width
    const gap=edge.closestPointToPoint(point,true,nearest).distanceTo(point)-width/2
    assert.ok(gap>.04,'crosses the carriageway')
    if(String(street.id).split(':')[0]===path.sourceId&&Math.abs(gap-.07)<1e-6)onPaving=true
   }
   assert.ok(onPaving)
  }
 }
})

test('park and pavement companions keep their gap, turn to chat and exchange the lead without crossing',()=>{
 const assets=createBoroughLifeAssets(),life=createBoroughLife(source('2_-1'),assets)
 try{
  const people=life.root.getObjectByName('Borough person') as THREE.InstancedMesh
  const paths=[...life.routes.walkers,...life.routes.pavements]
  const arms=life.root.getObjectByName('Borough arm') as THREE.InstancedMesh
  assert.equal(life.root.userData.counts.walkingPairs,2)
  for(const [i,seed] of [2793046329,1492711546].entries()){
   const index=paths.findIndex(p=>p.seed===seed),partner=paths.length+i
   const {a,b,length}=paths[index],dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length
   const pose=new THREE.Matrix4()
   function sample(person:number){
    people.getMatrixAt(person,pose)
    const m=pose.elements,x=m[12]-a[0],z=m[14]-a[1],along=x*dx+z*dz
    assert.ok(Math.abs(x*dz-z*dx)<.00002&&along>=-.00002&&along<=length+.00002)
    return {along,facing:m[8]*dx+m[10]*dz}
   }
   let start=false,end=false,forward=false,back=false
   const gestures=new Set<number>()
   for(let frame=0;frame<2500;frame++){
    life.animate(.1,true,false)
    const first=sample(index),second=sample(partner),gap=second.along-first.along
    assert.ok(gap>.1199&&gap<.1601)
    const speaking=[index,partner].filter((person,side)=>{
     arms.getMatrixAt(person*2+side,pose)
     return pose.elements[5]<.7
    })
    if(speaking.length){
     assert.equal(speaking.length,1)
     assert.ok(first.along<.00002||second.along>length-.00002)
     gestures.add(speaking[0])
    }
    if(first.facing>.99&&second.facing<-.99){
     if(first.along<.00002)start=true
     if(second.along>length-.00002)end=true
    }
    if(first.facing>.99&&second.facing>.99)forward=true
    if(first.facing<-.99&&second.facing<-.99)back=true
   }
   assert.ok(start&&end&&forward&&back)
   assert.equal(gestures.size,2)
  }
  const paused=people.instanceMatrix.array.slice()
  const hands=arms.instanceMatrix.array.slice()
  life.animate(5,false,true)
  assert.deepEqual(people.instanceMatrix.array,paused)
  assert.deepEqual(arms.instanceMatrix.array,hands)
 }finally{life.dispose();assets.dispose()}
})

test('shopping swings from the free hand, stays on the pavement and settles while the pair chat',()=>{
 const assets=createBoroughLifeAssets(),life=createBoroughLife(source('2_-1'),assets)
 try{
  const mesh=(name:string)=>life.root.getObjectByName('Borough '+name) as THREE.InstancedMesh
  const people=mesh('person'),arms=mesh('arm'),kit=mesh('cycleleg')
  const {shoppers,cycles,couriers}=life.root.userData.counts
  assert.equal(shoppers,1)
  const shopper=life.routes.walkers.length,start=cycles*8+couriers*3
  const body=new THREE.Matrix4(),pose=new THREE.Matrix4(),point=new THREE.Vector3(),hand=new THREE.Vector3()
  let forward=false,back=false,chatting=false
  for(let frame=0;frame<1200;frame++){
   life.animate(.05,true,false)
   people.getMatrixAt(shopper,body);body.invert()
   arms.getMatrixAt(shopper*2+1,pose)
   hand.set(0,-.0627,.0132).applyMatrix4(pose)
   for(let i=0;i<6;i++){
    kit.getMatrixAt(start+i,pose)
    if(i<2)assert.ok(point.set(0,.5,0).applyMatrix4(pose).distanceTo(hand)<.0013)
    pose.premultiply(body)
    for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5]){
     point.set(x,y,z).applyMatrix4(pose)
     assert.ok(Math.hypot(point.x,point.z)<.055&&point.y>.015&&point.x>.028)
    }
   }
   kit.getMatrixAt(start+2,pose)
   const tilt=Math.atan2(-pose.elements[9]/.031,pose.elements[5]/.035)
   forward||=tilt>.09;back||=tilt<-.09
   arms.getMatrixAt(shopper*2,pose)
   if(pose.elements[5]<.7){chatting=true;assert.ok(Math.abs(tilt)<1e-6)}
  }
  assert.ok(forward&&back&&chatting)
  const bag=()=>kit.instanceMatrix.array.slice(16*start,16*(start+6))
  const paused=bag()
  life.setNight(true);life.animate(2,false,true);life.clearTraffic()
  assert.deepEqual(bag(),paused)
 }finally{life.dispose();assets.dispose()}
})

test('joggers and walkers share the existing batches and keep their clothing on pause',()=>{
 const assets=createBoroughLifeAssets(),life=createBoroughLife(source('2_-1'),assets)
 try{
  const people=life.root.getObjectByName('Borough person') as THREE.InstancedMesh
  const arms=life.root.getObjectByName('Borough arm') as THREE.InstancedMesh
  assert.equal(people.count,life.routes.walkers.length+life.routes.pavements.length+2)
  assert.ok(life.root.userData.counts.joggers>0&&life.root.userData.counts.joggers<people.count)
  const coats=new Set<number>(),tint=new THREE.Color()
  for(let i=0;i<people.count;i++){
   people.getColorAt(i,tint);coats.add(tint.getHex())
   for(let side=0;side<2;side++){
    const sleeve=new THREE.Color();arms.getColorAt(i*2+side,sleeve)
    assert.ok(sleeve.equals(tint))
   }
  }
  assert.ok(coats.size>=4)
  const before=people.instanceColor!.version,pose=new THREE.Matrix4()
  let jogging=false,walking=false
  for(let i=0;i<people.count;i++){
   people.getMatrixAt(i,pose)
   if(pose.elements[5]<.997)jogging=true
   else if(pose.elements[5]===1)walking=true
  }
  assert.ok(jogging&&walking,'jogging gives the body a slight forward lean')
  life.animate(1,true,false);life.animate(1,false,true)
  assert.equal(people.instanceColor!.version,before,'unchanged coats need no per-frame upload')
 }finally{life.dispose();assets.dispose()}
})
test('the shared train reverses in place with the lamps at opposite ends',()=>{
 const assets=createBoroughLifeAssets()
 try{
  const train=assets.geometry.train,p=train.getAttribute('position'),light=train.getAttribute('stationLight')
  train.computeBoundingBox()
  const {min,max}=train.boundingBox!
  assert.ok(min.x>=-.135&&max.x<=.135&&min.z>=-1.870001&&max.z<=1.870001)
  assert.ok(min.y===0&&max.y<.353)
  assert.ok(p.count/3<=1500,'exceeds the original three-car triangle budget')
  const vertices=new Set<string>(),levels=new Set<string>()
  // Export precision is one millimetre. Only the lights should change
  // when the leading cab switches after a stop.
  const key=(i:number,d:number)=>[d*p.getX(i),p.getY(i),d*p.getZ(i)].map(v=>Math.round(v*10000)).join()
  for(let i=0;i<p.count;i++){
   vertices.add(key(i,1))
   if(light.getX(i)>1){assert.ok(p.getZ(i)>1.86);levels.add('head')}
   if(light.getX(i)>0&&p.getZ(i)<-1.86){assert.ok(light.getX(i)<.1);levels.add('tail')}
   if(light.getX(i)>.1&&Math.abs(p.getZ(i))<.56)levels.add('saloon')
  }
  assert.equal(levels.size,3)
  for(let i=0;i<p.count;i++)assert.ok(vertices.has(key(i,-1)),'body changes shape on reversal')
 }finally{assets.dispose()}
})

test('the Canonbury view frames a real run, with the train and its lights on one layer',()=>{
 const materials=createBoroughMaterials(),data=source(canonburyRail.cell)
 const tile=createBoroughTile(data,materials,undefined,canonburyRail.cell)
 const {life}=tile,geometry=materials.lifeAssets.geometry.train
 let releases=0
 geometry.addEventListener('dispose',()=>releases++)
 try{
  const path=life.routes.train!
  assert.ok(path&&data.railways.some(f=>f.id===canonburyRail.line))
  const [ax,az]=path.a,[bx,bz]=path.b,dx=(bx-ax)/path.length,dz=(bz-az)/path.length
  assert.ok(Math.hypot(canonburyRail.x-(ax+bx)/2,canonburyRail.z-(az+bz)/2)<.001)
  const train=life.root.getObjectByName('Borough train') as THREE.InstancedMesh
  assert.equal(train.count,1)
  assert.equal(train.geometry,geometry)
  assert.equal(train.material,materials.stationFront.material)
  materials.setNight(true)
  assert.ok(materials.stationFront.material.emissiveIntensity>0)
  life.setTrains(false);assert.equal(train.visible,false)
  life.setTrains(true);assert.equal(train.visible,true)
  const matrix=train.instanceMatrix.array,before=matrix.slice()
  life.animate(5,false,false);assert.deepEqual(matrix,before)
  const directions=new Set<number>()
  for(let i=0;i<100;i++){
   life.animate(.2,false,true)
   const x=matrix[12]-ax,z=matrix[14]-az,along=x*dx+z*dz
   assert.ok(Math.abs(x*dz-z*dx)<.0001&&Math.abs(matrix[13]-.02)<.0001)
   assert.ok(along>1.87&&along<path.length-1.87,'cab beyond the checked run')
   directions.add(Math.round(matrix[8]*dx+matrix[10]*dz))
  }
  assert.deepEqual(directions,new Set([1,-1]))
  for(const g of [materials.railwayDetails.relay,materials.railwayDetails.verge]){
   const fixtures=tile.root.getObjectByName(g.name) as THREE.InstancedMesh
   assert.equal(fixtures.geometry,g)
   g.computeBoundingBox()
   const pose=new THREE.Matrix4()
   for(let i=0;i<fixtures.count;i++){
    fixtures.getMatrixAt(i,pose)
    for(const x of [g.boundingBox!.min.x,g.boundingBox!.max.x])for(const z of [g.boundingBox!.min.z,g.boundingBox!.max.z]){
     const p=new THREE.Vector3(x,0,z).applyMatrix4(pose)
     assert.ok((p.x-ax)*dz-(p.z-az)*dx>.15,'fitting crosses the ballast')
     assert.ok(!data.buildings.some(f=>inPolygon(p.x,p.z,f)))
    }
   }
  }
 }finally{tile.dispose();assert.equal(releases,0);materials.dispose()}
 assert.equal(releases,1)
})

test('narrowboat full hull stays in mapped water throughout its reversible run',()=>{
 const data=source('3_4'),paths=lifePaths(data);assert.equal(paths.boats.length,1)
 const assets=createBoroughLifeAssets()
 try{
  assets.geometry.boat.computeBoundingBox();const bounds=assets.geometry.boat.boundingBox!
  assert.ok(bounds.min.x>=-.100001&&bounds.max.x<=.100001&&bounds.min.z>=-.900001&&bounds.max.z<=.900001,'boat detail exceeds the hull checked against source water')
 }finally{assets.dispose()}
 for(const path of paths.boats){
  const dx=(path.b[0]-path.a[0])/path.length,dz=(path.b[1]-path.a[1])/path.length
  for(let i=0;i<=200;i++){
   const p=lifePose(path,i*4,.035,8)
   for(const end of [-1,0,1])for(const side of [-1,1])assert.ok(data.water.some(f=>inPolygon(p.x+dx*end*.9-dz*side*.1,p.z+dz*end*.9+dx*side*.1,f)),'boat crosses towpath')
  }
 }
})
test('canal fittings stay on their mapped water and clear of moored and moving hulls',()=>{
 // Test the actual Blender extents, including shortened berths. A full
 // straight run sweeps a single box because the boat reverses without turning.
 function strip(a:number[],b:number[],width:number,end:number){
  const x=b[0]-a[0],z=b[1]-a[1]
  const pose=new THREE.Matrix4().makeRotationY(Math.atan2(x,z)).setPosition(a[0]+x/2,0,a[1]+z/2)
  return new OBB(new THREE.Vector3(),new THREE.Vector3(width,1,Math.hypot(x,z)/2+end)).applyMatrix4(pose)
 }
 const models=createCanalDetails()
 try{
  for(const g of Object.values(models))g.computeBoundingBox()
  for(const [id,way] of [['-1_4',190850081],['3_4',4958493],['3_4',243916280],['2_4',295138067],['6_3',373395041]] as const){
   const cell=source(id),water=cell.water.find(f=>f.id===way)!
   const banks=[water.points,...water.holes??[]].flatMap(r=>r.slice(1).map((b,i)=>strip(r[i],b,0,0)))
   const channels=lifePaths(cell).boats.map(r=>strip(r.a,r.b,.12,.95))
   const sites=canalSites([water])
   const footprints=[...sites].flatMap(([name,matrices])=>matrices.map(matrix=>{
    const box=new OBB().fromBox3(models[name].boundingBox!)
    const centre=box.center.clone().applyMatrix4(matrix)
    box.applyMatrix4(matrix).center.copy(centre)
    return {name,box}
   }))
   assert.ok(footprints.length>0 && footprints.length<180,String(way))
   for(const item of footprints){
    const {box,name}=item,{x,z}=box.center
    const label=way+' '+name+' at '+x.toFixed(2)+','+z.toFixed(2)
    assert.ok(inPolygon(x,z,water),label)
    // The lock beams deliberately overhang the banks.
    if(name!=='gate')assert.ok(!banks.some(b=>b.intersectsOBB(box)),label+' crosses waterline')
    assert.ok(!channels.some(b=>b.intersectsOBB(box)),label+' obstructs boat motion')
    if(['navy','green','claret','kayaks'].includes(name)){
     for(const other of footprints)if(other!==item)assert.ok(!box.intersectsOBB(other.box),label+' meets '+other.name)
    }
   }
  }
 }finally{for(const g of Object.values(models))g.dispose()}
})

test('canal models share geometry across cell visits and follow night and pause controls',()=>{
 const materials=createBoroughMaterials(),navy=materials.canalDetails.navy
 const light=navy.getAttribute('stationLight').array
 let releases=0
 navy.addEventListener('dispose',()=>releases++)
 try{
  assert.ok(light.some(v=>v>.3)&&light.some(v=>v>0&&v<.1))
  for(const night of [true,false]){
   const tile=createBoroughTile(source('3_4'),materials)
   try{
    const moored=tile.root.getObjectByName(navy.name) as THREE.InstancedMesh
    assert.equal(moored.geometry,navy)
    assert.equal(moored.material,materials.stationFront.material)
    materials.setNight(night)
    assert.equal(materials.stationFront.material.emissiveIntensity>0,night)
    const moving=tile.life.root.getObjectByName('Borough boat') as THREE.InstancedMesh
    assert.equal(moving.geometry,materials.lifeAssets.geometry.boat)
    const before=moving.instanceMatrix.array.slice()
    tile.life.animate(10,false,false)
    assert.deepEqual(moving.instanceMatrix.array,before)
    tile.life.animate(10,true,false)
    assert.notDeepEqual(moving.instanceMatrix.array,before)
   }finally{tile.dispose()}
   assert.equal(releases,0)
  }
 }finally{materials.dispose()}
 assert.equal(releases,1)
})

test('small flocks bank and glide in succession on the original flight circles',()=>{
 const assets=createBoroughLifeAssets(),pose=new THREE.Matrix4(),wing=new THREE.Matrix4()
 try{
  for(const [id,size] of [['1_-1',2],['2_-1',3],['1_-3',3],['1_-4',3]] as const){
   const life=createBoroughLife(source(id),assets)
   try{
    const birds=life.root.getObjectByName('Borough bird') as THREE.InstancedMesh
    const wings=life.root.getObjectByName('Borough wing') as THREE.InstancedMesh
    const flying=life.root.userData.counts.flyingBirds
    assert.equal(flying,life.routes.birds.length+size-1)
    const centres=Array.from({length:flying},()=>new THREE.Vector3())
    const glides=new Set<number>(),strokes=new Set<number>()
    let staggered=false
    for(let frame=0;frame<440;frame++){
     life.animate(.05,true,false)
     let leadGliding=false
     for(let i=0;i<flying;i++){
      const path=life.routes.birds[i<size?0:1]
      birds.getMatrixAt(i,pose)
      const centre=centres[i].setFromMatrixPosition(pose)
      assert.ok(Math.abs(Math.hypot(centre.x-path.x,centre.z-path.z)-path.radius)<.00002)
      if(i<size&&id==='1_-3')assert.ok(centre.y>1.99)
      if(i<size&&id==='1_-4')assert.ok(centre.y<1.89)
      for(let j=0;j<i;j++)assert.ok(centre.distanceTo(centres[j])>.109)
      // Subtract the bank to read the wing angle relative to the body.
      const bank=Math.atan2(pose.elements[1],pose.elements[5])
      assert.ok(bank>.11&&bank<.37)
      wings.getMatrixAt(2*i+1,wing)
      assert.deepEqual(wing.elements.slice(12,15),pose.elements.slice(12,15))
      const flap=Math.atan2(wing.elements[1],wing.elements[5])-bank
      if(Math.abs(flap-.08)<.000001)glides.add(i)
      if(Math.abs(flap)>.6)strokes.add(i)
      if(i===0)leadGliding=Math.abs(flap-.08)<.000001
      if(i===1&&leadGliding&&Math.abs(flap)>.45)staggered=true
     }
    }
    assert.equal(glides.size,flying);assert.equal(strokes.size,flying)
    assert.ok(staggered)
    const paused=[birds,wings].map(m=>m.instanceMatrix.array.slice())
    life.setNight(true);life.animate(1,false,true)
    for(const [i,m] of [birds,wings].entries()){
     assert.ok(!m.visible);assert.deepEqual(m.instanceMatrix.array,paused[i])
    }
   }finally{life.dispose()}
  }
 }finally{assets.dispose()}
})

test('picnic pigeons hop and peck on the grass, sharing the airborne flock’s batches and pause clock',()=>{
 const assets=createBoroughLifeAssets(),pose=new THREE.Matrix4(),point=new THREE.Vector3()
 let groups=0
 try{
  for(const {id} of boroughGeography.cells){
   const data=source(id),lawns=data.parks.flatMap(p=>picnicSites[p.id]?.slice(0,1)??[])
   if(!lawns.length)continue
   groups+=lawns.length
   const life=createBoroughLife(data,assets)
   try{
    const birds=life.root.getObjectByName('Borough bird') as THREE.InstancedMesh
    const wings=life.root.getObjectByName('Borough wing') as THREE.InstancedMesh
    const flying=life.root.userData.counts.flyingBirds
    assert.ok(flying>0)
    assert.equal(birds.count,flying+lawns.length*2)
    assert.equal(wings.count,birds.count*2)
    // Sweep a full peck / hop cycle at each site, including wing tips.
    let hopped=false,pecked=false
    for(let frame=0;frame<51;frame++){
     life.animate(.025,true,false)
     for(const mesh of [birds,wings]){
      const vertices=mesh.geometry.getAttribute('position'),perBird=mesh===birds?1:2
      for(let n=flying*perBird;n<mesh.count;n++){
       mesh.getMatrixAt(n,pose)
       const [x,z]=lawns[Math.floor((n/perBird-flying)/2)]
       if(mesh===birds){
        if(pose.elements[13]>.027)hopped=true
        if(pose.elements[9]<-.54)pecked=true
       }
       for(let v=0;v<vertices.count;v++){
        point.fromBufferAttribute(vertices,v).applyMatrix4(pose)
        const r=Math.hypot(point.x-x,point.z-z)
        assert.ok(r>.2&&r<.3&&point.y>=-.004,id)
       }
      }
     }
    }
    assert.ok(hopped&&pecked)
    const paused=[birds,wings].map(mesh=>mesh.instanceMatrix.array.slice())
    life.animate(5,false,true)
    for(const [i,mesh] of [birds,wings].entries())assert.deepEqual(mesh.instanceMatrix.array,paused[i])
    life.setNight(true)
    assert.ok(!birds.visible&&!wings.visible)
    life.setNight(false)
    assert.ok(birds.visible&&wings.visible)
   }finally{life.dispose()}
  }
  assert.equal(groups,Object.keys(picnicSites).length)
 }finally{assets.dispose()}
})

test('life animation freezes on pause and night swaps flying birds for foxes',()=>{
 const assets=createBoroughLifeAssets(),life=createBoroughLife(source('1_-1'),assets)
 try{
  assert.ok(life.root.userData.counts.people>0&&life.root.userData.counts.trains>0&&life.root.userData.counts.foxes>0)
  const mesh=life.root.getObjectByName('Borough car') as THREE.InstancedMesh
  const before=Array.from(mesh.instanceMatrix.array)
  life.animate(1,true,true);assert.notDeepEqual(Array.from(mesh.instanceMatrix.array),before)
  const moved=Array.from(mesh.instanceMatrix.array);life.animate(10,false,false);assert.deepEqual(Array.from(mesh.instanceMatrix.array),moved)
  const fox=life.root.getObjectByName('Borough fox')!,bird=life.root.getObjectByName('Borough bird')!
  const train=life.root.getObjectByName('Borough train')!;assert.equal(train.visible,true);life.setTrains(false);assert.equal(train.visible,false);life.setTrains(true);assert.equal(train.visible,true);
  life.setNight(false);assert.equal(fox.visible,false);assert.equal(bird.visible,true)
  life.setNight(true);assert.equal(fox.visible,true);assert.equal(bird.visible,false)
  life.root.traverse(o=>{if(o instanceof THREE.InstancedMesh)assert.ok(Array.from(o.instanceMatrix.array).every(Number.isFinite))})
  let disposed=0;mesh.addEventListener('dispose',()=>disposed++);life.dispose();assert.equal(disposed,1)
 }finally{assets.dispose()}
})
test('signals cycle through red, amber and green, and the car stops at red',()=>{
 const data=source('1_-1'),assets=createBoroughLifeAssets(),life=createBoroughLife(data,assets)
 try{
  const route=life.routes.cars.find(r=>r.width>=.75)
  assert.ok(route)
  let red=false,amber=false,green=false
  for(let second=0;second<route.length/.5*3+30;second+=.25){const p=lifePose(route,second,.5,5);red||=p.stopped;amber||=p.amber;green||=!p.stopped&&!p.amber}
  assert.ok(red&&amber&&green)
 }finally{life.dispose();assets.dispose()}
})
test('water ripple and foliage/grass gust clocks are shared and do not allocate new textures',()=>{
 const materials=createBoroughMaterials()
 try{
  const water={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader,uniforms:{} as Record<string,{value:number}>}
  materials.water.onBeforeCompile(water as Parameters<typeof materials.water.onBeforeCompile>[0],{} as THREE.WebGLRenderer)
  materials.animateSurfaces(12,.2);assert.equal(water.uniforms.waterTime.value,12);assert.equal(water.uniforms.waterWind.value,.2)
  assert.match(water.fragmentShader,/normal = normalize\(normal \+ waterTilt/)
  const grass={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader,uniforms:{} as Record<string,{value:number}>}
  materials.finishes.parkGrass.onBeforeCompile(grass as Parameters<typeof materials.water.onBeforeCompile>[0],{} as THREE.WebGLRenderer)
  materials.finishes.setWind(12,.03);assert.equal(grass.uniforms.miniatureLawnTime.value,12);assert.equal(grass.uniforms.miniatureLawnWind.value,.03)
 }finally{materials.dispose()}
})

test('a whole narrowboat hull clears a mapped footbridge and an island between sample corners',()=>{
 const data:BoroughCell={buildings:[],parks:[],trees:[],railways:[],roads:[{id:1,kind:'footway',points:[[-1,0],[1,0]]}],water:[{id:2,points:[[-.3,-10],[.3,-10],[.3,10],[-.3,10],[-.3,-10]],holes:[[[-.2,4],[.2,4],[.2,5],[-.2,5],[-.2,4]]]}]}
 const paths=lifePaths(data);assert.equal(paths.boats.length,1)
 const path=paths.boats[0]
 for(let t=0;t<1200;t+=2){const p=lifePose(path,t,.035,8);assert.ok(Math.abs(p.z)>1.08,'boat hull intersects the footbridge');assert.ok(inPolygon(p.x,p.z,data.water[0]))}
})
test('evicting one activity cell does not dispose another cell’s shared models',()=>{
 const assets=createBoroughLifeAssets(),a=createBoroughLife(source('1_-1'),assets),b=createBoroughLife(source('2_-1'),assets)
 let disposed=0;assets.geometry.car.addEventListener('dispose',()=>disposed++)
 a.dispose();assert.equal(disposed,0);b.animate(.5,true,true);b.dispose();assert.equal(disposed,0)
 assets.dispose();assert.equal(disposed,1)
})
test('Blender streetlights face the road and share a fixed centre with their bulbs and pools',()=>{
 const assets=createBoroughLifeAssets(),life=createBoroughLife(source('1_-1'),assets)
 try{
  const posts=life.root.getObjectByName('Borough streetlight') as THREE.InstancedMesh
  const bulbs=life.root.getObjectByName('Borough streetlight bulbs') as THREE.InstancedMesh
  const pools=life.root.getObjectByName('Borough streetlight pools') as THREE.InstancedMesh
  assert.ok(posts.count>0)
  assert.equal(posts.count,bulbs.count);assert.equal(posts.count,pools.count)
  assert.deepEqual(pools.instanceColor!.array,bulbs.instanceColor!.array)
  assert.equal(assets.poolMaterial.depthWrite,false)
  const p=pools.geometry.getAttribute('position'),ground=new THREE.Box3(),halo=new THREE.Box3()
  for(let i=0;i<p.count;i++){
   const v=new THREE.Vector3().fromBufferAttribute(p,i)
   if(v.y>.2)halo.expandByPoint(v)
   else ground.expandByPoint(v)
  }
  assert.ok(ground.max.x>ground.max.z,'oval spread runs along the kerb')
  const matrix=new THREE.Matrix4(),point=new THREE.Vector3()
  const roads=life.routes.cars.flatMap(r=>[.25,.75].map(t=>sampleRoadRun(r,r.length*t)))
  for(let i=0;i<posts.count;i++){
   posts.getMatrixAt(i,matrix)
   const foot=new THREE.Vector3().setFromMatrixPosition(matrix)
   const centre=new THREE.Vector3(0,.48,.1).applyMatrix4(matrix)
   bulbs.getMatrixAt(i,matrix)
   assert.ok(point.setFromMatrixPosition(matrix).distanceTo(centre)<.00005)
   pools.getMatrixAt(i,matrix);point.setFromMatrixPosition(matrix)
   assert.ok(Math.hypot(point.x-centre.x,point.z-centre.z)<.00005)
   assert.ok(halo.getCenter(new THREE.Vector3()).applyMatrix4(matrix).distanceTo(centre)<.00005)
   assert.ok(new THREE.Vector3(0,0,1).transformDirection(matrix).dot(centre.clone().sub(foot))>.099)
   const nearest=(v:THREE.Vector3)=>Math.min(...roads.map(p=>Math.hypot(p.x-v.x,p.z-v.z)))
   assert.ok(nearest(point)<nearest(foot))
  }
  const versions=[posts,bulbs,pools].map(m=>m.instanceMatrix.version)
  life.setNight(true);life.animate(.05,true,true)
  assert.deepEqual([posts,bulbs,pools].map(m=>m.instanceMatrix.version),versions)
 }finally{life.dispose();assets.dispose()}
})

test('bicycles and motorbikes move, street lamps switch on at night, and hidden cells release traffic',()=>{
 const assets=createBoroughLifeAssets(),space=createTrafficSpace(),life=createBoroughLife(source('1_-1'),assets,space)
 try{
  const cycle=life.root.getObjectByName('Borough cycle') as THREE.InstancedMesh,motor=life.root.getObjectByName('Borough motorbike') as THREE.InstancedMesh
  assert.ok(cycle?.count&&motor?.count)
  motor.geometry.computeBoundingBox()
  const bounds=motor.geometry.boundingBox!
  assert.ok(Math.max(-bounds.min.x,bounds.max.x)<=.05&&Math.max(-bounds.min.z,bounds.max.z)<=.12,
   'rider and luggage fit the checked motorbike footprint')
  const before=[cycle,motor].map(m=>Array.from(m.instanceMatrix.array))
  for(let i=0;i<100;i++)life.animate(.05,true,false)
  for(const [i,m] of [cycle,motor].entries())assert.notDeepEqual(Array.from(m.instanceMatrix.array),before[i])
  const bulbs=life.root.getObjectByName('Borough streetlight bulbs')!,pools=life.root.getObjectByName('Borough streetlight pools')!
  assert.equal(bulbs.visible,false);assert.equal(pools.visible,false)
  life.setNight(true);assert.equal(bulbs.visible,true);assert.equal(pools.visible,true)
  assert.ok(space.size>0);life.clearTraffic();assert.equal(space.size,0)
  assert.ok(Array.from(cycle.instanceMatrix.array).every(v=>v===0),'hidden cell retained a stale vehicle pose')
  life.animate(.05,true,false);assert.ok(space.size>0)
  life.dispose();assert.equal(space.size,0)
 }finally{assets.dispose()}
})

test('pedestrian strides stay attached at the joints and freeze while only trains run',()=>{
 const assets=createBoroughLifeAssets(),life=createBoroughLife(source('1_-1'),assets)
 try{
  const body=life.root.getObjectByName('Borough person') as THREE.InstancedMesh
  const legs=life.root.getObjectByName('Borough leg') as THREE.InstancedMesh
  const arms=life.root.getObjectByName('Borough arm') as THREE.InstancedMesh
  assert.equal(legs.count,body.count*2);assert.equal(arms.count,body.count*2)
  const a=new THREE.Matrix4(),b=new THREE.Matrix4(),joint=new THREE.Vector3()
  const before=Array.from(legs.instanceMatrix.array)
  for(let frame=0;frame<40;frame++){
   life.animate(.1,true,true)
   for(let person=0;person<body.count;person++){
    body.getMatrixAt(person,a)
    for(const side of [-1,1])for(const [limb,x,y] of [[legs,.017,.08],[arms,.037,.1325]] as const){
     limb.getMatrixAt(person*2+(side===1?1:0),b)
     joint.set(side*x,y,0).applyMatrix4(a)
     assert.ok(joint.distanceTo(new THREE.Vector3().setFromMatrixPosition(b))<1e-5,'limb detached from joint')
    }
   }
  }
  assert.notDeepEqual(Array.from(legs.instanceMatrix.array),before)
  const paused=[legs,arms,body].map(m=>Array.from(m.instanceMatrix.array))
  life.animate(2,false,true)
  for(const [i,m] of [legs,arms,body].entries())assert.deepEqual(Array.from(m.instanceMatrix.array),paused[i])
 }finally{life.dispose();assets.dispose()}
})

test('road users keep left, wait without steering, then turn only at bounded endpoints',()=>{
 const path={a:[0,0],b:[0,10],length:10,width:1,seed:0};
 let old=roadLifePose(path,0,.5),turns=0;
 for(let time=.02;time<120;time+=.02){const p=roadLifePose(path,time,.5),yaw=Math.atan2(Math.sin(p.heading-old.heading),Math.cos(p.heading-old.heading));
  assert.ok(Math.abs(yaw)<.04,'steering jumped or spun');assert.ok(Math.hypot(p.x-old.x,p.z-old.z)<.02,'lane change teleported');
  assert.ok(p.z>=-.126&&p.z<=10.126&&Math.abs(p.x)<=.126,'turn left its source-road envelope');
  if(p.stopped&&old.stopped){assert.ok(Math.abs(p.x-old.x)<1e-9&&Math.abs(p.z-old.z)<1e-9);assert.ok(Math.abs(yaw)<1e-9);}
  if(p.turning){turns++;assert.ok(p.z<=.126||p.z>=9.874,'turn occurred mid-road');}
  else assert.ok(p.forward?p.x>0:p.x<0,'vehicle left its UK lane');old=p;
 }
 assert.ok(turns>100);
});
test('cyclists use independent checked road runs instead of being trapped under cars',()=>{
 const paths=lifePaths(source('1_-1'));assert.ok(paths.cycles.length>0);
 for(const r of paths.cycles)assert.ok(!paths.cars.some(car=>car.seed===r.seed));
});

test('street-life shortcuts locate a rendered rider and release duplicate-cell ownership on disposal',()=>{
 const data=source('1_-1'),assets=createBoroughLifeAssets(),space=createTrafficSpace(),first=createBoroughLife(data,assets,space),second=createBoroughLife(data,assets,space);
 try{const cyclist=first.lifeTarget('cycle')?.point;assert.ok(cyclist&&cyclist.toArray().every(Number.isFinite));assert.equal(second.lifeTarget('cycle'),null);
 first.dispose();second.animate(.05,true,false);assert.ok(second.lifeTarget('cycle'));const fox=second.lifeTarget('fox')?.point;assert.ok(fox&&fox.toArray().every(Number.isFinite));
 }finally{first.dispose();second.dispose();assets.dispose()}
});
test('a pram stays in both hands through the turn, rolls on the paving and pauses independently of road traffic',()=>{
 const assets=createBoroughLifeAssets(),life=createBoroughLife(source('-1_-5'),assets)
 try{
  const mesh=(name:string)=>life.root.getObjectByName('Borough '+name) as THREE.InstancedMesh
  const parts=mesh('cycleleg'),axles=mesh('axle'),arms=mesh('arm'),people=mesh('person')
  const owner=life.routes.walkers.findIndex(p=>p.seed===56584746)
  const frame=new THREE.Matrix4(),wheel=new THREE.Matrix4(),arm=new THREE.Matrix4(),body=new THREE.Matrix4()
  const hand=new THREE.Vector3(),vertex=new THREE.Vector3()
  assert.equal(life.root.userData.counts.prams,1)
  let turns=0,rolling=false,heading=0
  for(let n=0;n<520;n++){
   life.animate(.1,true,false)
   people.getMatrixAt(owner,body)
   if(heading*body.elements[10]<0)turns++
   heading=body.elements[10]
   body.invert()
   parts.getMatrixAt(parts.count-10,frame)
   for(let j=0;j<2;j++){
    arms.getMatrixAt(owner*2+j,arm)
    hand.set(0,-.0627,.0132).applyMatrix4(arm).applyMatrix4(frame.clone().invert())
    assert.ok(Math.max(Math.abs(hand.x),Math.abs(hand.y),Math.abs(hand.z))<=.5)
    axles.getMatrixAt(axles.count-2+j,wheel)
    assert.ok(Math.abs(wheel.elements[13]-.01625)<.00001)
    if(Math.abs(wheel.elements[5])<.05)rolling=true
   }
   for(const m of [parts,axles]){
    const vertices=m.geometry.getAttribute('position')
    for(let i=m.count-(m===parts?10:2);i<m.count;i++){
     m.getMatrixAt(i,frame);frame.premultiply(body)
     for(let j=0;j<vertices.count;j++){
      vertex.fromBufferAttribute(vertices,j).applyMatrix4(frame)
      assert.ok(Math.hypot(vertex.x,vertex.z)<.17)
     }
    }
   }
  }
  assert.ok(rolling&&turns>=2)
  const pose=()=>[parts.instanceMatrix.array.slice(-160),axles.instanceMatrix.array.slice(-32)]
  const paused=pose()
  life.animate(10,false,true);life.clearTraffic()
  assert.deepEqual(pose(),paused)
 }finally{life.dispose();assets.dispose()}
})

test('a child kicks then glides with an adult, keeping both hands on the bar and one foot planted on the scooter',()=>{
 const assets=createBoroughLifeAssets(),life=createBoroughLife(source('2_0'),assets)
 try{
  const mesh=(name:string)=>life.root.getObjectByName('Borough '+name) as THREE.InstancedMesh
  const parts=mesh('cycleleg'),axles=mesh('axle'),people=mesh('person'),legs=mesh('leg'),arms=mesh('arm')
  const adult=life.routes.walkers.findIndex(p=>p.seed===321902963)
  const child=life.routes.walkers.length+life.routes.pavements.length
  const pose=new THREE.Matrix4(),bar=new THREE.Matrix4(),point=new THREE.Vector3(),centre=new THREE.Vector3()
  assert.equal(life.root.userData.counts.scooters,1)
  let turns=0,kicks=0,gliding=false,heading=0
  for(let n=0;n<760;n++){
   life.animate(.1,true,false)
   people.getMatrixAt(child,pose);centre.setFromMatrixPosition(pose)
   if(heading*pose.elements[10]<0)turns++
   heading=pose.elements[10]
   people.getMatrixAt(adult,pose)
   const gap=centre.distanceTo(point.setFromMatrixPosition(pose))
   assert.ok(gap>.1199&&gap<.161)
   parts.getMatrixAt(parts.count-3,bar);bar.invert()
   for(let side=0;side<2;side++){
    arms.getMatrixAt(child*2+side,pose)
    point.set(0,-.0627,.0132).applyMatrix4(pose).applyMatrix4(bar)
    assert.ok(Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z))<=.5)
    axles.getMatrixAt(axles.count-2+side,pose)
    assert.ok(Math.abs(pose.elements[13]-.01025)<.00001)
    legs.getMatrixAt(child*2+side,pose)
    const sole=Math.min(...[-.012,.024].map(z=>point.set(0,-.08,z).applyMatrix4(pose).y))
    if(!side)assert.ok(Math.abs(sole-.014)<.00001)
    else{
     assert.ok(sole>=.00499)
     if(sole>.011)gliding=true
     if(gliding&&sole<.0055){gliding=false;kicks++}
    }
   }
  }
  assert.ok(turns>=2&&kicks>=10)
  const snapshot=()=>[parts.instanceMatrix.array.slice(-80),axles.instanceMatrix.array.slice(-32),legs.instanceMatrix.array.slice()]
  const paused=snapshot()
  life.animate(10,false,true);life.clearTraffic()
  assert.deepEqual(snapshot(),paused)
 }finally{life.dispose();assets.dispose()}
})

test('local cars keep their paint and roll both axles only as far as traffic permits',()=>{
 const assets=createBoroughLifeAssets(),space=createTrafficSpace()
 let blocked=false
 const life=createBoroughLife(source('2_-1'),assets,{...space,move:(id,p)=>!blocked&&space.move(id,p)})
 try{
  const cars=life.root.getObjectByName('Borough car') as THREE.InstancedMesh
  const axles=life.root.getObjectByName('Borough axle') as THREE.InstancedMesh
  assert.equal(axles?.count,cars.count*2+2)
  // Check both wheels through the whole revolution against the reserved footprint.
  const vertex=new THREE.Vector3()
  for(const mesh of [cars,axles]){
   const points=mesh.geometry.getAttribute('position')
   for(let i=0;i<points.count;i++){
    vertex.fromBufferAttribute(points,i)
    assert.ok(Math.abs(vertex.x)<=.103)
    if(mesh===cars)assert.ok(Math.abs(vertex.z)<=.200001)
    else assert.ok(Math.hypot(vertex.y,vertex.z)<=.037501)
   }
  }
  const paint=new Set<number>(),colour=new THREE.Color(),upload=cars.instanceColor!.version
  for(let i=0;i<cars.count;i++){cars.getColorAt(i,colour);paint.add(colour.getHex())}
  assert.ok(paint.size>3)
  const pose=new THREE.Matrix4(),wheel=new THREE.Matrix4(),local=new THREE.Matrix4()
  const previous=new THREE.Vector3(),now=new THREE.Vector3()
  cars.getMatrixAt(0,pose);previous.setFromMatrixPosition(pose)
  let phase=0,stops=0
  for(let frame=0;frame<380;frame++){
   life.animate(.05,true,false)
   cars.getMatrixAt(0,pose);now.setFromMatrixPosition(pose)
   const delta=previous.distanceTo(now)
   if(!delta)stops++
   phase+=delta/.0375;previous.copy(now)
   for(let i=0;i<2;i++){
    axles.getMatrixAt(i,wheel)
    local.copy(pose).invert().multiply(wheel)
    const [x,y,z]=local.elements.slice(12)
    assert.ok(Math.hypot(x,y-.0375,z-(i===0?-.12:.12))<1e-5)
    assert.ok(Math.abs(local.elements[5]-Math.cos(phase))<.002&&Math.abs(local.elements[6]-Math.sin(phase))<.002)
   }
  }
  assert.ok(stops>0&&phase>50)
  const wheels=()=>axles.instanceMatrix.array.slice(0,cars.count*2*16)
  const waiting=wheels()
  blocked=true;life.animate(.25,true,false)
  assert.deepEqual(wheels(),waiting)
  blocked=false;life.animate(2,false,true)
  assert.deepEqual(wheels(),waiting)
  assert.equal(cars.instanceColor!.version,upload)
  life.clearTraffic();assert.ok(wheels().every(v=>v===0))
 }finally{life.dispose();assets.dispose()}
})

test('the overview courier can still start when adjacent cells claim their roads first',()=>{
 const assets=createBoroughLifeAssets(),traffic=createTrafficSpace()
 const {cell,x,z}=streetLifeStarts.courier,[col,row]=cell.split('_').map(Number)
 const neighbours=boroughGeography.cells.filter(({id})=>{
  const [u,v]=id.split('_').map(Number)
  return id!==cell&&Math.abs(u-col)<=1&&Math.abs(v-row)<=1
 }).map(({id})=>createBoroughLife(source(id),assets,traffic))
 const life=createBoroughLife(source(cell),assets,traffic)
 try{
  life.clearTraffic()
  life.animate(.04,true,false)
  const rider=life.lifeTarget('courier')
  assert.ok(rider&&Math.hypot(rider.point.x-x,rider.point.z-z)<.05)
 }finally{life.dispose();neighbours.forEach(n=>n.dispose());assets.dispose()}
})

test('the courier shortcut follows only a packed rider and clears with traffic',()=>{
 const assets=createBoroughLifeAssets(),life=createBoroughLife(source('-1_-1'),assets),plain=createBoroughLife(source('-1_-5'),assets)
 try{
  assert.ok(plain.lifeTarget('cycle'))
  assert.equal(plain.lifeTarget('courier'),null)
  const nearest=life.lifeTarget('cycle')!,courier=life.lifeTarget('courier',nearest.point)!
  assert.notEqual(nearest.index,courier.index)
  const bikes=life.root.getObjectByName('Borough cycle') as THREE.InstancedMesh
  const kit=life.root.getObjectByName('Borough cycleleg') as THREE.InstancedMesh
  assert.equal(kit.count,8*bikes.count+3)
  const inverse=new THREE.Matrix4(),pose=new THREE.Matrix4()
  function local(index:number,end=0){
   kit.getMatrixAt(index,pose)
   return new THREE.Vector3(0,end,0).applyMatrix4(pose).applyMatrix4(inverse)
  }
  for(let frame=0;frame<100;frame++){
   life.animate(.05,true,false)
   bikes.getMatrixAt(courier.index,inverse);inverse.invert()
   assert.ok(local(bikes.count*8).distanceTo(new THREE.Vector3(0,.151,-.061))<.00002)
   const centre=new THREE.Vector3()
   for(const side of [-1,1]){
    const leg=courier.index*8+(side===1?4:0)
    assert.ok(local(leg,-.5).distanceTo(new THREE.Vector3(side*.021,.115,-.025))<.00002)
    assert.ok(local(leg,.5).distanceTo(local(leg+1,-.5))<.00002,'knee detached')
    const foot=local(leg+2)
    foot.z-=.006
    assert.ok(foot.distanceTo(local(leg+1,.5))<.00002,'ankle detached')
    assert.ok(foot.distanceTo(local(leg+3,.5))<.0071,'shoe slipped off the pedal')
    centre.addScaledVector(foot,.5)
   }
   assert.ok(centre.distanceTo(new THREE.Vector3(0,.056,-.005))<.00002,'pedals out of phase')
  }
  life.clearTraffic()
  assert.equal(life.lifeTarget('courier'),null)
  assert.equal(life.readTarget(courier),null)
 }finally{life.dispose();plain.dispose();assets.dispose()}
})

test('couriers sway with the pedals, bank into the turn and stay inside the original traffic footprint',()=>{
 const assets=createBoroughLifeAssets(),space=createTrafficSpace()
 let blocked=false
 const life=createBoroughLife(source('2_-1'),assets,{...space,move:(id,p)=>!blocked&&space.move(id,p)})
 try{
  const mesh=(name:string)=>life.root.getObjectByName('Borough '+name) as THREE.InstancedMesh
  const bikes=mesh('cycle'),kit=mesh('cycleleg'),spokes=mesh('spoke')
  const frame=new THREE.Matrix4(),road=new THREE.Matrix4(),part=new THREE.Matrix4(),v=new THREE.Vector3()
  const route=life.routes.cycles[0]
  assert.equal(life.lifeTarget('courier')?.index,0)
  const pack=bikes.count*8
  const pieces=[[bikes,0,1],[kit,0,8],[kit,pack,3],[spokes,0,2]] as const
  const snapshot=()=>pieces.map(([batch,start,count])=>batch.instanceMatrix.array.slice(16*start,16*(start+count)))
  let left=false,right=false,stop=false,turn=false
  for(let n=1;n<=600;n++){
   life.animate(.05,true,false)
   bikes.getMatrixAt(0,frame)
   // The initial draw advances vehicle clocks by one second.
   const expected=roadLifePose(route,1+n*.05,.24,2),roll=frame.elements[1]
   if(expected.stopped){assert.equal(roll,0);stop=true}
   else if(expected.turning){
    if(roll>.05&&!turn){
     const banked=snapshot()
     blocked=true;life.animate(.5,true,false);blocked=false
     assert.deepEqual(snapshot(),banked)
     life.animate(1,false,true)
     assert.deepEqual(snapshot(),banked)
     turn=true
    }
   }else{left||=roll>.025;right||=roll<-.025}
   // Remove the heading but keep the lean when measuring actual clearance.
   road.makeRotationY(expected.heading).setPosition(expected.x,.015,expected.z).invert()
   for(const [batch,start,count] of pieces){
    const vertices=batch.geometry.getAttribute('position')
    for(let i=start;i<start+count;i++){
     batch.getMatrixAt(i,part);part.premultiply(road)
     for(let j=0;j<vertices.count;j++){
      v.fromBufferAttribute(vertices,j).applyMatrix4(part)
      assert.ok(Math.abs(v.x)<=.045&&Math.abs(v.z)<=.12&&v.y>=-.00001)
     }
    }
   }
   frame.invert()
   for(let wheel=0;wheel<2;wheel++){
    spokes.getMatrixAt(wheel,part)
    v.setFromMatrixPosition(part).applyMatrix4(frame)
    assert.ok(Math.hypot(v.x,v.y-.037,v.z-(wheel?.075:-.075))<.00002)
   }
  }
  assert.ok(left&&right&&stop&&turn)
 }finally{life.dispose();assets.dispose()}
})

test('cyclist pedals and spokes follow movement and freeze while only trains animate',()=>{
 const assets=createBoroughLifeAssets(),life=createBoroughLife(source('1_-1'),assets)
 try{const legs=life.root.getObjectByName('Borough cycleleg') as THREE.InstancedMesh,spokes=life.root.getObjectByName('Borough spoke') as THREE.InstancedMesh;assert.ok(legs&&spokes);const before=Array.from(spokes.instanceMatrix.array);for(let i=0;i<60;i++)life.animate(.05,true,false);assert.notDeepEqual(Array.from(spokes.instanceMatrix.array),before);const paused=[Array.from(legs.instanceMatrix.array),Array.from(spokes.instanceMatrix.array)];life.animate(2,false,true);assert.deepEqual(Array.from(legs.instanceMatrix.array),paused[0]);assert.deepEqual(Array.from(spokes.instanceMatrix.array),paused[1]);life.clearTraffic();assert.ok(Array.from(legs.instanceMatrix.array).every(v=>v===0));assert.ok(Array.from(spokes.instanceMatrix.array).every(v=>v===0));}finally{life.dispose();assets.dispose()}
})
test('connected traffic bodies retain clearance through bends and endpoint turns',()=>{
 for(const id of ['1_-1','2_-1','3_4']){const data=source(id),paths=lifePaths(data);for(const r of paths.cars)for(let i=0;i<=240;i++){const p=roadLifePose(r,i/240*(r.length/.5+7)*2,.5,5),dx=Math.sin(p.heading),dz=Math.cos(p.heading);for(const side of [-1,1])for(const end of [-1,1]){const x=p.x+dz*.103*side+dx*.20*end,z=p.z-dx*.103*side+dz*.20*end;assert.ok(!data.buildings.some(f=>inPolygon(x,z,f)),id+' traffic body crossed a building');assert.ok(!data.water.some(f=>inPolygon(x,z,f)),id+' traffic body crossed water');assert.ok(!boroughCourts.some(f=>inPolygon(x,z,f)),id+' traffic body crossed a court');}}}
})

 test('night vehicle lamps stay attached to accepted cars, freeze on pause and clear with traffic',()=>{
 const assets=createBoroughLifeAssets(),life=createBoroughLife(source('1_-1'),assets)
 try{
  const cars=life.root.getObjectByName('Borough car') as THREE.InstancedMesh,lights=life.root.getObjectByName('Borough vehicle lights') as THREE.InstancedMesh
  assert.equal(lights.count,cars.count*4);assert.equal(lights.visible,false);life.setNight(true);assert.equal(lights.visible,true)
  const body=new THREE.Matrix4(),lamp=new THREE.Matrix4(),expected=new THREE.Vector3(),actual=new THREE.Vector3()
  let moving=false,braking=false
  for(let frame=0;frame<1800;frame++){
   life.animate(.05,true,false)
   for(let i=0;i<cars.count;i++){
    cars.getMatrixAt(i,body);if(body.elements[15]!==1)continue
    for(const end of [-1,1])for(const side of [-1,1]){const index=i*4+(end===1?2:0)+(side===1?1:0);lights.getMatrixAt(index,lamp);expected.set(side*.055,.09,end*.204).applyMatrix4(body);actual.setFromMatrixPosition(lamp);assert.ok(expected.distanceTo(actual)<1e-4,'lamp detached from accepted car')}
    const c=new THREE.Color();lights.getColorAt(i*4,c);moving||=c.r<.5;braking||=c.r>.5
   }
  }
  assert.ok(moving&&braking,'rear lamps never distinguished moving and waiting')
  const poses=Array.from(lights.instanceMatrix.array),colors=Array.from(lights.instanceColor!.array);life.animate(2,false,true);assert.deepEqual(Array.from(lights.instanceMatrix.array),poses);assert.deepEqual(Array.from(lights.instanceColor!.array),colors)
  life.clearTraffic();assert.ok(Array.from(lights.instanceMatrix.array).every(v=>v===0));life.setNight(false);assert.equal(lights.visible,false)
 }finally{life.dispose();assets.dispose()}
})
