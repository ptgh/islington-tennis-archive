import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as THREE from 'three'
import {boroughGeography,boroughCourts,type BoroughCell} from '../scene/boroughGeometry.ts'
import {inPolygon} from '../scene/boroughLifePaths.ts'
import {boroughRoadProfile} from '../scene/boroughStreetEdges.ts'
import {createBoroughLife,createBoroughLifeAssets} from '../scene/createBoroughLife.ts'
import {picnicSites} from '../scene/parkPicnics.ts'

const source=(url:string):BoroughCell=>JSON.parse(fs.readFileSync('public/'+url,'utf8'))
const reach=.15

test('each dog shares a walker’s checked park path and has room to turn at either end',()=>{
 const assets=createBoroughLifeAssets(),cells=boroughGeography.cells.map(c=>source(c.url))
 const parks=cells.flatMap(c=>c.parks),visited=new Set<string|number>()
 const pose=new THREE.Matrix4(),point=new THREE.Vector3(),nearest=new THREE.Vector3(),line=new THREE.Line3()
 let total=0
 try{
  for(const data of cells){
   const life=createBoroughLife(data,assets)
   try{
    const dogs=life.root.getObjectByName('Borough dog') as THREE.InstancedMesh
    if(!dogs)continue
    const people=life.root.getObjectByName('Borough person') as THREE.InstancedMesh
    assert.ok(dogs.count<=2)
    for(let i=0;i<dogs.count;i++){
     dogs.getMatrixAt(i,pose)
     const dog=new THREE.Vector3().setFromMatrixPosition(pose)
     const path=life.routes.walkers.find((_,j)=>{
      people.getMatrixAt(j,pose)
      return point.set(.055,0,.074).applyMatrix4(pose).distanceTo(dog)<.00005
     })
     assert.ok(path&&path.width===.18)
     const {a,b,length}=path
     const park=parks.find(f=>inPolygon(a[0],a[1],f)&&inPolygon(b[0],b[1],f))
     assert.ok(park)
     visited.add(park.id)
     total++
     // Include geometry from neighbouring cells. Samples at most .02 apart
     // plus a .01 buffer cover the entire swept disc, including turns.
     const left=Math.min(a[0],b[0])-1,right=Math.max(a[0],b[0])+1
     const top=Math.min(a[1],b[1])-1,bottom=Math.max(a[1],b[1])+1
     const nearby=cells.filter((_,j)=>{
      const [x,z,u,v]=boroughGeography.cells[j].bounds
      return x<=right&&u>=left&&z<=bottom&&v>=top
     })
     const samples=Math.ceil(length/.02)
     for(let j=0;j<=samples;j++)assert.ok(inPolygon(a[0]+(b[0]-a[0])*j/samples,a[1]+(b[1]-a[1])*j/samples,park))
     function clear(points:number[][],margin:number){
      for(let n=1;n<points.length;n++){
       const [x,z]=points[n-1],[u,v]=points[n]
       if(Math.max(x,u)<left||Math.min(x,u)>right||Math.max(z,v)<top||Math.min(z,v)>bottom)continue
       line.start.set(x,0,z);line.end.set(u,0,v)
       for(let j=0;j<=samples;j++){
        point.set(a[0]+(b[0]-a[0])*j/samples,0,a[1]+(b[1]-a[1])*j/samples)
        if(line.distanceSq())line.closestPointToPoint(point,true,nearest)
        else nearest.copy(line.start)
        assert.ok(nearest.distanceTo(point)>=reach+.01+margin)
       }
      }
     }
     for(const cell of nearby){
      for(const f of [...cell.buildings,...cell.water]){
       assert.ok(!inPolygon(a[0],a[1],f))
       clear(f.points,0)
       for(const hole of f.holes??[])clear(hole,0)
      }
      for(const f of [...cell.railways,...cell.roads]){
       const profile=boroughRoadProfile(f.kind)
       if(profile.walking)continue
       clear(f.points,profile.width/2)
      }
      for(const t of cell.trees)clear([t.points[0],t.points[0]],.07)
     }
     for(const c of boroughCourts){
      assert.ok(!inPolygon(a[0],a[1],c))
      clear(c.points,.1)
     }
     for(const p of Object.values(picnicSites).flat())clear([p,p],.2)
    }
   }finally{life.dispose()}
  }
  assert.equal(total,27)
  assert.equal(visited.size,19)
 }finally{assets.dispose()}
})

test('the lead follows the same hand, paws trot in diagonal pairs and pause freezes both',()=>{
 const assets=createBoroughLifeAssets(),life=createBoroughLife(source(boroughGeography.cells.find(c=>c.id==='-3_-4')!.url),assets)
 try{
  const mesh=(name:string)=>life.root.getObjectByName('Borough '+name) as THREE.InstancedMesh
  const dog=mesh('dog'),paws=mesh('paw'),arms=mesh('arm'),people=mesh('person')
  const target=life.lifeTarget('dog')!
  assert.ok(target&&dog.count===1&&paws.count===4)
  const body=new THREE.Matrix4(),owner=new THREE.Matrix4(),paw=new THREE.Matrix4()
  const point=new THREE.Vector3(),tip=new THREE.Vector3()
  dog.getMatrixAt(0,body)
  const index=life.routes.walkers.findIndex((_,i)=>{
   people.getMatrixAt(i,owner)
   return point.set(.055,0,.074).applyMatrix4(owner).distanceTo(target.point)<.00005
  })
  assert.ok(index>=0)
  const vertices=dog.geometry.getAttribute('position')
  for(let i=0;i<vertices.count;i++){
   point.fromBufferAttribute(vertices,i)
   assert.ok(Math.hypot(point.x+.055,point.z+.074)<reach)
  }
  let moving=false,stopped=false
  for(let frame=0;frame<1000;frame++){
   life.animate(.05,true,false)
   dog.getMatrixAt(0,body);arms.getMatrixAt(index*2+1,owner)
   tip.set(-.018,.071,-.062).applyMatrix4(body)
   assert.ok(point.set(0,-.062,.013).applyMatrix4(owner).distanceTo(tip)<.002)
   const step=paws.instanceMatrix.array[9]
   moving||=Math.abs(step)>.35
   stopped||=step===0
   for(let j=0;j<4;j++){
    paws.getMatrixAt(j,paw)
    assert.ok(Math.abs(paw.elements[9]-(j===0||j===3?step:-step))<.00001)
   }
  }
  assert.ok(moving&&stopped)
  const before=[dog,paws].map(m=>m.instanceMatrix.array.slice())
  life.setNight(true);life.animate(2,false,true)
  for(const [i,m] of [dog,paws].entries())assert.deepEqual(m.instanceMatrix.array,before[i])
 }finally{life.dispose();assets.dispose()}
})
