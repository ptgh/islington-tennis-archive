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
