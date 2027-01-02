import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Box3, Color, InstancedMesh, Line3, Matrix4, Vector3 } from 'three'
import { createBoroughMaterials, createBoroughTile } from '../scene/createBoroughTile.ts'
import { boroughBounds, boroughCourts, boroughGeography, containsPoint, westernLimit, type BoroughCell } from '../scene/boroughGeometry.ts'
import { boroughRoadProfile } from '../scene/boroughStreetEdges.ts'
import { isHighburyTerrace } from '../scene/highburyTerrace.ts'
import { lifePaths } from '../scene/boroughLifePaths.ts'
import parking from '../scene/borough-parking.json' with {type:'json'}
import transport from './borough-transport.json' with {type:'json'}
import { boroughAmenities } from './boroughAmenities.ts'
import { projectPoint } from '../scene/courtGeometry.ts'

test('parklets, convertibles, trades vans and roof ladders stay inside the original parked car clearance',()=>{
 const materials=createBoroughMaterials(),id='2_-1'
 const tile=createBoroughTile({buildings:[],roads:[],parks:[],railways:[],trees:[],water:[]},materials,undefined,id)
 try{
  const {workVans:vans,parklets,illustrativeParkedCars,convertibles}=tile.root.userData.coverage
  assert.ok(vans>0&&vans<=3)
  assert.ok(convertibles>0&&convertibles<=2)
  assert.equal(parklets,1)
  assert.equal(parklets+illustrativeParkedCars,parking[id].length)
  const batch=tile.root.children.find(o=>o instanceof InstancedMesh&&o.material===materials.paint) as InstancedMesh
  const colour=new Color(),world=new Matrix4(),box=new Box3()
  const unit=new Box3(new Vector3(-.5,-.5,-.5),new Vector3(.5,.5,.5))
  const local=parking[id].map(([x,z,yaw])=>new Matrix4().makeRotationY(yaw).setPosition(x,0,z).invert())
  let rails=0,backs=0,screens=0
  for(let i=0;i<batch.count;i++){
   batch.getColorAt(i,colour)
   if(colour.getHexString()==='b0babc')rails++
   if(colour.getHexString()==='cfcfc2')screens++
   batch.getMatrixAt(i,world)
   assert.ok(local.some(frame=>{
    box.copy(unit).applyMatrix4(new Matrix4().multiplyMatrices(frame,world))
    if(box.min.x<-.216||box.max.x>.216||box.min.z<-.091||box.max.z>.091)return false
    if(colour.getHexString()==='ddbc84'){
     assert.ok(box.min.z>.06,'seat back faces the traffic')
     backs++
    }
    return true
   }))
  }
  assert.equal(rails,2*vans)
  assert.equal(screens,convertibles)
  assert.equal(backs,parklets)
 }finally{tile.dispose();materials.dispose()}
})

test('parked cars face along the left kerb and clear neighbouring streets and moving traffic',()=>{
 const cars=Object.entries(parking).flatMap(([id,sites])=>sites.map(([x,z,yaw])=>({id,p:new Vector3(x,0,z),yaw,hosts:0})))
 assert.ok(cars.length>0)
 const edge=new Line3(),nearest=new Vector3()
 function distance(p:Vector3,line:number[][]){
  let gap=Infinity
  for(let i=1;i<line.length;i++){
   edge.start.set(line[i-1][0],0,line[i-1][1]);edge.end.set(line[i][0],0,line[i][1])
   gap=Math.min(gap,edge.closestPointToPoint(p,true,nearest).distanceToSquared(p))
  }
  return Math.sqrt(gap)
 }
 const stops=boroughAmenities.busStops.map(s=>projectPoint(s.lng,s.lat))
 for(const {p} of cars){
  assert.ok(p.z>=boroughBounds.minZ+.24&&p.z<=boroughBounds.maxZ-.24&&p.x>=westernLimit(p.z)+.24&&p.x<=boroughBounds.maxX-.24,'survey edge')
  for(const other of cars)if(other.p!==p)assert.ok(other.p.distanceToSquared(p)>=.25,'parked cars overlap')
  for(const line of Object.values(transport))assert.ok(distance(p,line)>=1,'bus or Stringer route')
  for(const [x,z] of stops)assert.ok(Math.hypot(x-p.x,z-p.z)>=1.3,'bus stop')
  for(const {points} of boroughCourts)assert.ok(!containsPoint(p.x,p.z,points)&&distance(p,points)>=.5,'court')
 }
 // Query by actual feature bounds, not the cell that owns the car.
 for(const {id,url,bounds:[left,top,right,bottom]} of boroughGeography.cells){
  const data=JSON.parse(fs.readFileSync('public/'+url,'utf8')) as BoroughCell
  const nearby=cars.filter(({p})=>p.x>=left-1&&p.x<=right+1&&p.z>=top-1&&p.z<=bottom+1)
  assert.ok(cars.filter(c=>c.id===id).length<=(data.buildings.some(isHighburyTerrace)?7:18),id)
  if(!nearby.length)continue
  const groups=new Map<string,number>(),paths=lifePaths(data)
  for(const car of nearby){
   const {p,yaw}=car
   for(const r of [...paths.cars,...paths.cycles,...paths.motors])assert.ok(distance(p,r.points??[r.a,r.b])>=.66,id+' traffic')
   for(const f of [...data.buildings,...data.water,...data.parks])assert.ok(!containsPoint(p.x,p.z,f.points)&&distance(p,f.points)>=.3,id+' land use')
   for(const f of data.railways)assert.ok(distance(p,f.points)>=.6,id+' rail')
   for(const f of data.trees)assert.ok(Math.hypot(p.x-f.points[0][0],p.z-f.points[0][1])>=.4,id+' tree')
   for(const road of data.roads){
    if(distance(p,road.points)>=boroughRoadProfile(road.kind).width/2+.28)continue
    assert.equal(car.id,id);assert.equal(road.kind,'residential');assert.equal(road.points.length,2)
    const way=String(road.id).split(':')[0]
    groups.set(way,(groups.get(way)??0)+1)
    assert.ok(groups.get(way)!<=3,id+' crowded kerb')
    assert.ok(Math.min(nearest.distanceTo(edge.start),nearest.distanceTo(edge.end))>.739,id+' junction')
    // +X is the car's nose. Its local left normal must point from the
    // carriageway centre to the parking spot, within the bake's rounding.
    assert.ok(Math.abs(p.x-nearest.x+.143*Math.sin(yaw))<.001&&Math.abs(p.z-nearest.z+.143*Math.cos(yaw))<.001,id+' heading or setback')
    car.hosts++
   }
  }
 }
 for(const car of cars)assert.equal(car.hosts,1,car.id+' needs one residential segment per parked car')
})
