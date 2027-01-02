import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import {boroughGeography,highburyNorthCourts,courtsNearVenue,type BoroughCell,type GeoFeature} from '../scene/boroughGeometry.ts'
import {venues} from './venues.ts'
import {createBoroughMaterials,createBoroughTile} from '../scene/createBoroughTile.ts'
import {HIGHBURY_TERRACE_IDS,isHighburyTerrace} from '../scene/highburyTerrace.ts'

const cell=boroughGeography.cells.find(c=>c.id==='2_-1')!
const data=JSON.parse(fs.readFileSync('public/'+cell.url,'utf8')) as BoroughCell
const house=data.buildings.find(f=>f.id===32116783)!
const only=(f:GeoFeature):BoroughCell=>({buildings:[f],roads:[],parks:[],trees:[],railways:[],water:[]})

test('Highbury close-up follows the three northern courts',()=>{
 const venue=venues.find(v=>v.id==='highbury-fields')!
 const expected=courtsNearVenue(venue.lat,venue.lng).sort((a,b)=>a.z-b.z).slice(0,3)
 assert.deepEqual(new Set(highburyNorthCourts),new Set(expected))
 assert.ok(expected.every(c=>c.lit&&c.surface==='asphalt'))
})

test('the Highbury pilot is limited to thirteen checked source footprints and leaves their records intact',()=>{
 assert.equal(HIGHBURY_TERRACE_IDS.size,13)
 assert.equal(data.buildings.filter(isHighburyTerrace).length,13)
 assert.equal(isHighburyTerrace({...house,id:32116780}),false)
 assert.equal(isHighburyTerrace({...house,holes:[house.points]}),false)
 const original=JSON.stringify(data),materials=createBoroughMaterials(),tile=createBoroughTile(data,materials,undefined,cell.id)
 try{
  assert.equal(JSON.stringify(data),original)
  const paintedParts=tile.root.children.filter(o=>o instanceof THREE.InstancedMesh&&materials.highbury.walls.includes(o.material as THREE.MeshStandardMaterial)) as THREE.InstancedMesh[]
  assert.ok(paintedParts.length>0)
  for(const mesh of paintedParts){
   const color=mesh.geometry.getAttribute('color')
   assert.ok(color&&Array.from(color.array).every(v=>v===1),'instanced parapets and stacks need neutral vertex colours')
  }
  let triangles=0,draws=0
  tile.root.traverse(o=>{if(o instanceof THREE.Mesh){
   triangles+=(o.geometry.index?.count??o.geometry.getAttribute('position').count)/3*(o instanceof THREE.InstancedMesh?o.count:1);draws++
   assert.ok(Array.from(o.geometry.getAttribute('position').array).every(Number.isFinite))
   if(o instanceof THREE.InstancedMesh&&o.material===materials.paint&&o.geometry===materials.slab){
    assert.equal(o.castShadow,false)
    const a=o.instanceMatrix.array
    for(let i=0;i<o.count*16;i+=16){
     assert.equal(Math.abs(a[i+1])+Math.abs(a[i+9]),0,'an open underside must face straight down')
     assert.ok(a[i+5]>0)
    }
   }
  }})
  assert.ok(triangles<690000,`pilot cell triangle budget: ${triangles}`)
  assert.ok(draws<=70,`pilot cell draw budget: ${draws}`)
 }finally{tile.dispose();materials.dispose()}
})

test('Highbury sash openings expose recessed glass while adjacent brick faces outwards for either ring winding',()=>{
 const materials=createBoroughMaterials()
 try{
  for(const reverse of [false,true]){
   const f={...house,points:reverse?[...house.points].reverse():house.points}
   const tile=createBoroughTile(only(f),materials)
   try{
    tile.root.updateMatrixWorld(true)
    const sign=Math.sign(f.points.slice(1).reduce((sum,b,i)=>sum+f.points[i][0]*b[1]-b[0]*f.points[i][1],0))
    for(let i=1;i<f.points.length;i++){
     const a=f.points[i-1],b=f.points[i],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz),nx=dz/length*sign,nz=-dx/length*sign
     if(nx<.8)continue
     const ray=(u:number)=>new THREE.Raycaster(new THREE.Vector3(a[0]+dx/length*u+nx*.5,.508,a[1]+dz/length*u+nz*.5),new THREE.Vector3(-nx,0,-nz)).intersectObject(tile.root,true)[0]
     const pane=ray(length/2+.035),brick=ray(length/3)
     assert.ok(pane&&pane.distance>.510&&pane.distance<.530,'glass must sit inside an actual wall opening')
     assert.equal((pane.object as THREE.Mesh).material,materials.glass)
     assert.ok(brick&&Math.abs(brick.distance-.5)<.0001,'the wall between windows must be closed and face outwards')
     assert.ok(materials.highbury.walls.includes((brick.object as THREE.Mesh).material as THREE.MeshStandardMaterial))
    }
   }finally{tile.dispose()}
  }
 }finally{materials.dispose()}
})

test('Highbury finish ownership is shared by cells and disposed once by the world',()=>{
 const materials=createBoroughMaterials(),one=createBoroughTile(only(house),materials),two=createBoroughTile(only(house),materials)
 let disposed=0
 const owned=[...materials.highbury.walls,materials.highbury.render,materials.highbury.recess]
 for(const material of owned)material.addEventListener('dispose',()=>disposed++)
 one.dispose();assert.equal(disposed,0)
 two.dispose();assert.equal(disposed,0)
 materials.dispose();assert.equal(disposed,owned.length)
})
