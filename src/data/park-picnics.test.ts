import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import {boroughGeography,boroughCourts,containsPoint,type BoroughCell} from '../scene/boroughGeometry.ts'
import {avenueTreeSites,benchSites} from '../scene/boroughFurniture.ts'
import {boroughRoadProfile} from '../scene/boroughStreetEdges.ts'
import parkDetails from '../scene/borough-park-details.json' with {type:'json'}
import borders from '../scene/borough-borders.json' with {type:'json'}
import {addBenchReader,addParkPicnics,picnicSites} from '../scene/parkPicnics.ts'
import {createBoroughMaterials,createBoroughTile} from '../scene/createBoroughTile.ts'

test('night hides only the picnic groups and readers in the shared Highbury street furniture draw',()=>{
 const {id,url}=boroughGeography.cells.find(c=>c.id==='2_0')!
 const data=JSON.parse(fs.readFileSync('public/'+url,'utf8')) as BoroughCell
 const materials=createBoroughMaterials(),tile=createBoroughTile(data,materials,undefined,id)
 try{
  const mesh=tile.root.children.find(o=>o instanceof THREE.InstancedMesh&&o.material===materials.paint&&o.visible) as THREE.InstancedMesh
  let picnicParts=0
  for(const park of data.parks)addParkPicnics(park.id,()=>picnicParts++)
  const benches=benchSites(data)
  assert.ok(tile.readerSeats.length>0&&tile.readerSeats.length<=3)
  let readerParts=0,collars=0
  for(const seat of tile.readerSeats){
   assert.ok(benches.some(b=>b.x===seat.x&&b.z===seat.z&&b.heading===seat.heading))
   addBenchReader(seat,(colour,x,y,z,w,h,d,angle,pitch=0)=>{
    const u=(x-seat.x)*Math.cos(angle)-(z-seat.z)*Math.sin(angle)
    const v=(x-seat.x)*Math.sin(angle)+(z-seat.z)*Math.cos(angle)
    assert.ok(Math.abs(u)+(w*Math.abs(Math.cos(pitch))+h*Math.abs(Math.sin(pitch)))/2<=.045)
    assert.ok(Math.abs(v)+d/2<=.105&&y>0&&y<.15)
    if(colour==='#bb4838'){
     assert.ok(seat.park)
     collars++
    }
    readerParts++
   })
  }
  assert.ok(collars>0&&collars<=tile.readerSeats.length)
  const count=mesh.count
  assert.ok(count>picnicParts+readerParts&&picnicParts>0&&readerParts>0)
  tile.setNight(true)
  tile.setNight(true)
  assert.equal(mesh.count,count-picnicParts-readerParts)
  tile.setNight(false)
  assert.equal(mesh.count,count)
 }finally{tile.dispose();materials.dispose()}
})

test('picnics fit a two-metre radius on their mapped lawn, clear of neighbouring cells’ paths and scenery',()=>{
 const groups=Object.values(picnicSites).flat(),seen=new Set<string>()
 const line=new THREE.Line3(),point=new THREE.Vector3(),nearest=new THREE.Vector3()
 for(const {url,id,bounds:[left,top,right,bottom]} of boroughGeography.cells){
  const nearby=groups.filter(([x,z])=>x>=left-2&&x<=right+2&&z>=top-2&&z<=bottom+2)
  if(!nearby.length)continue
  const data=JSON.parse(fs.readFileSync('public/'+url,'utf8')) as BoroughCell
  let count=0
  for(const park of data.parks)for(const [x,z] of picnicSites[park.id]??[]){
   assert.ok(containsPoint(x,z,park.points)&&!park.holes?.some(h=>containsPoint(x,z,h)),id)
   seen.add(String(park.id))
   count++
  }
  assert.ok(count<=3,id)
  const furniture=[...benchSites(data),...avenueTreeSites(data)]
  for(const [x,z] of nearby){
   point.set(x,0,z)
   function clear(points:number[][],margin:number){
    for(let i=1;i<points.length;i++){
     line.start.set(points[i-1][0],0,points[i-1][1]);line.end.set(points[i][0],0,points[i][1])
     if(line.distanceSq())assert.ok(line.closestPointToPoint(point,true,nearest).distanceTo(point)>=margin+.2,id)
    }
   }
   for(const p of data.parks){clear(p.points,.5);for(const hole of p.holes??[])clear(hole,.5)}
   for(const area of [...data.buildings,...data.water]){
    assert.ok(!containsPoint(x,z,area.points),id);clear(area.points,.5)
   }
   for(const r of data.roads)clear(r.points,boroughRoadProfile(r.kind).width/2+.14)
   for(const r of data.railways)clear(r.points,.15)
   for(const t of data.trees)assert.ok(Math.hypot(t.points[0][0]-x,t.points[0][1]-z)>.7,id)
   for(const f of furniture)assert.ok(Math.hypot(f.x-x,f.z-z)>.5,id)
  }
 }
 assert.equal(seen.size,Object.keys(picnicSites).length)
 const beds=Object.values(borders).flat()
 for(const details of Object.values(parkDetails))for(const group of Object.values(details))beds.push(...group)
 for(const [x,z] of groups){
  assert.ok(boroughCourts.every(c=>Math.hypot(c.x-x,c.z-z)>Math.max(c.width,c.depth)+.2))
  assert.ok(beds.every(([u,v])=>Math.hypot(u-x,v-z)>.54))
 }
})

test('park visitors stay inside the cleared disc with a bounded number of painted boxes',()=>{
 let shades=0
 for(const [id,sites] of Object.entries(picnicSites)){
  let parts=0,panels=0,poles=0
  addParkPicnics(id,(colour,x,y,z,w,h,d,angle,pitch=0)=>{
   assert.match(colour,/^#[0-9a-f]{6}$/)
   assert.ok(Number.isFinite(angle+y+pitch)&&w>0&&h>0&&d>0)
   assert.ok(sites.some(([u,v])=>Math.hypot(u-x,v-z)+Math.hypot(w,h,d)/2<=.2))
   if(colour==='#83512d')poles++
   if(y>.14){
    panels++
    // Even the downturned outer corners must clear both seated visitors.
    assert.ok(y-(h*Math.cos(pitch)+w*Math.abs(Math.sin(pitch)))/2>.106)
   }
   parts++
  })
  assert.ok(parts>0&&parts<=sites.length*28)
  assert.equal(panels,poles*4)
  shades+=poles
 }
 assert.ok(shades>0&&shades<Object.values(picnicSites).flat().length)
})
