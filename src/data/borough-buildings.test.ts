import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import type {BoroughCell,GeoFeature} from '../scene/boroughGeometry.ts'
import {shopWallSelector} from '../scene/boroughShopfront.ts'
import {roofDetailSites} from '../scene/boroughRoofDetails.ts'
import {createBoroughMaterials,createBoroughTile} from '../scene/createBoroughTile.ts'

const cell=(building:GeoFeature,roads:GeoFeature[]=[]):BoroughCell=>({buildings:[building],roads,water:[],parks:[],railways:[],trees:[]})
const shop={id:2,points:[[0,0],[1,0],[1,.7],[0,.7],[0,0]],tags:{building:'retail'}}
const street={id:3,kind:'primary',points:[[-1,-.75],[2,-.75]]}

test('shopfronts use a single street-facing edge, clear of shared walls and road corners',()=>{
 const data=cell(shop,[street])
 const select=shopWallSelector(data)
 assert.equal(select(shop,1),1)
 assert.equal(select({...shop,points:[...shop.points].reverse()},-1),4)
 assert.equal(select({...shop,tags:{building:'pub'}},1),1)
 assert.equal(select({...shop,tags:{building:'house'}},1),0)
 assert.equal(shopWallSelector(cell(shop,[{...street,kind:'service'}]))(shop,1),0)
 assert.equal(shopWallSelector(cell(shop,[street,{id:4,kind:'service',points:[[1.1,-.75],[1.1,.3]]}]))(shop,1),0)
 data.buildings.push({id:4,points:[[.6,0],[1,0],[1,-.45],[.6,-.45],[.6,0]]})
 assert.equal(select(shop,1),0)
})

test('flower stands stay under the blind and clear the door on either side',()=>{
 const materials=createBoroughMaterials()
 try{
  for(const id of [1,6]){
   const tile=createBoroughTile(cell({...shop,id},[street]),materials)
   try{
    assert.equal(tile.root.userData.coverage.flowerStands,1)
    assert.equal(tile.root.userData.coverage.marketStalls,0)
    const mesh=tile.root.children.find(o=>o instanceof THREE.InstancedMesh&&o.material===materials.paint) as THREE.InstancedMesh
    const matrix=new THREE.Matrix4(),colour=new THREE.Color()
    let checked=0
    for(let i=0;i<mesh.count;i++){
     mesh.getColorAt(i,colour)
     if(!['315551','f2be51','f1dfbc','d76579'].includes(colour.getHexString()))continue
     mesh.getMatrixAt(i,matrix)
     for(const x of [-.5,.5])for(const z of [-.5,.5]){
      const p=new THREE.Vector3(x,.5,z).applyMatrix4(matrix)
      assert.ok(p.y<.20&&p.z>-.13&&p.z<-.03&&p.x>.20&&p.x<.80)
     }
     checked++
    }
    assert.equal(checked,4)
   }finally{tile.dispose()}
  }
 }finally{materials.dispose()}
})

test('canvas falls towards the pavement and solar rows stay on the cleared roof, sharing the painted batch',()=>{
 const materials=createBoroughMaterials()
 const block={id:7,points:[[2,2],[6,5],[3,9],[-1,6],[2,2]],tags:{building:'apartments',height:'10'}}
 const sites=roofDetailSites(block)
 const data=cell(shop,[street])
 data.buildings.push(block)
 const tile=createBoroughTile(data,materials)
 try{
  const batches=tile.root.children.filter(o=>o instanceof THREE.InstancedMesh&&o.material===materials.paint&&o.visible) as THREE.InstancedMesh[]
  assert.equal(batches.length,1)
  const mesh=batches[0],matrix=new THREE.Matrix4(),colour=new THREE.Color()
  let blinds=0,panels=0
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix)
   mesh.getColorAt(i,colour)
   if(colour.getHexString()==='f1e6d0'){
    const back=new THREE.Vector3(-.5,0,0).applyMatrix4(matrix),front=new THREE.Vector3(.5,0,0).applyMatrix4(matrix)
    assert.ok(back.y>front.y&&front.y>.21&&front.z>-.14&&front.z<back.z&&back.z<0)
    blinds++
   }
   if(colour.getHexString()==='37566b'){
    for(const x of [-.5,.5])for(const z of [-.5,.5]){
     const point=new THREE.Vector3(x,0,z).applyMatrix4(matrix)
     assert.ok(point.y>1.015&&sites.some(p=>Math.hypot(p.x-point.x,p.z-point.z)<.43))
    }
    panels++
   }
  }
  assert.ok(blinds>1)
  assert.equal(panels,12*sites.length)
 }finally{tile.dispose();materials.dispose()}
})

test('rooftop beds and pergolas stay inside cleared discs on a rotated block and skip an occupied nest site',()=>{
 const materials=createBoroughMaterials()
 try{
  for(const id of [3,22]){
   const block={id,points:[[2,2],[6,5],[3,9],[-1,6],[2,2]],tags:{building:'apartments',height:'10'}}
   const sites=roofDetailSites(block).filter(site=>!site.nest)
   const tile=createBoroughTile(cell(block),materials)
   try{
    assert.equal(sites.length,id===3?2:1)
    assert.equal(tile.root.userData.coverage.roofGardens,sites.length)
    const mesh=tile.root.children.find(o=>o instanceof THREE.InstancedMesh&&o.material===materials.paint) as THREE.InstancedMesh
    const matrix=new THREE.Matrix4(),colour=new THREE.Color()
    let beds=0,rafters=0
    for(let i=0;i<mesh.count;i++){
     mesh.getColorAt(i,colour)
     const rafter=colour.getHexString()==='dbb782'
     if(!rafter&&colour.getHexString()!=='976549')continue
     mesh.getMatrixAt(i,matrix)
     for(const x of [-.5,.5])for(const z of [-.5,.5]){
      const corner=new THREE.Vector3(x,-.5,z).applyMatrix4(matrix)
      assert.ok(corner.y>(rafter?1.25:1.015)&&sites.some(p=>Math.hypot(p.x-corner.x,p.z-corner.z)<.43))
     }
     if(rafter)rafters++
     else beds++
    }
    assert.equal(beds,sites.length*2)
    assert.equal(rafters,sites.length*5)
    assert.equal(tile.root.userData.coverage.roofPergolas,sites.length)
   }finally{tile.dispose()}
  }
 }finally{materials.dispose()}
})

test('window boxes and paired bay trees face the street on either winding and clear the door',()=>{
 const materials=createBoroughMaterials()
 try{
  for(const reversed of [false,true]){
   const house={...shop,tags:{building:'house',height:'6'},points:reversed?[...shop.points].reverse():shop.points}
   const data=cell(house,[street])
   const tile=createBoroughTile(data,materials)
   try{
    assert.equal(tile.root.userData.coverage.windowBoxes,1)
    assert.equal(tile.root.userData.coverage.plantedDoors,1)
    const painted=tile.root.children.filter(o=>o instanceof THREE.InstancedMesh&&o.material===materials.paint&&o.visible) as THREE.InstancedMesh[]
    assert.equal(painted.length,1)
    const matrix=new THREE.Matrix4(),colour=new THREE.Color()
    let blooms=0,pots=0
    for(let i=0;i<painted[0].count;i++){
     painted[0].getColorAt(i,colour)
     if(colour.getHexString()==='d28a63'){
      painted[0].getMatrixAt(i,matrix)
      const {x,z}=new THREE.Vector3().setFromMatrixPosition(matrix)
      const door=reversed?5/6:1/6
      assert.ok(Math.abs(Math.abs(x-door)-.106)<.001 && z<0 && z>-.11)
      pots++
     }
     if(!['e25440','f1ab9b','fff1cb','a38acb'].includes(colour.getHexString()))continue
     painted[0].getMatrixAt(i,matrix)
     const {x,y,z}=new THREE.Vector3().setFromMatrixPosition(matrix)
     assert.ok(Math.abs(x-.5)<.1&&y>.39&&y<.5&&z<0&&z>-.05)
     blooms++
    }
    assert.equal(blooms,3)
    assert.equal(pots,2)
   }finally{tile.dispose()}
   data.buildings.push({...house,id:9,points:house.points.map(([x,z])=>[x,z-.7])})
   assert.equal(shopWallSelector(data)(house,reversed?-1:1,'planter'),0)
   assert.equal(shopWallSelector(cell(house,[]))(house,reversed?-1:1,'planter'),0)
  }
 }finally{materials.dispose()}
})
