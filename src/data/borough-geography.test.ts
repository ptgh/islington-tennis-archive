import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import * as THREE from 'three'
import { boroughGeography, boroughBounds, overviewBounds, westernLimit, boroughCourts, containsPoint, courtsNearVenue, boroughCourtDimensions, buildingHeight, detailCellLimit, detailCellsInView, footprintArea, type BoroughCell } from '../scene/boroughGeometry.ts'
import lawns from '../scene/borough-lawns.json' with {type:'json'}
import frontages from '../scene/borough-frontages.json' with {type:'json'}
import courtyards from '../scene/borough-courtyards.json' with {type:'json'}
import treeOverlaps from '../scene/borough-tree-overlaps.json' with {type:'json'}
import { terraceLawn, frontGarden, courtyard, hedgeBlocked, type Lawn } from '../scene/terraceLawn.ts'
import gardens from '../scene/borough-gardens.json' with {type:'json'}
import streetTrees from '../scene/borough-street-trees.json' with {type:'json'}
import { boroughRoadProfile, boroughStreetDecorations } from '../scene/boroughStreetEdges.ts'
import { avenueTreeSites, benchSites, flowerBorderSites } from '../scene/boroughFurniture.ts'
import { dormerSites } from '../scene/boroughRoofDetails.ts'
import parkDetails from '../scene/borough-park-details.json' with {type:'json'}
import borders from '../scene/borough-borders.json' with {type:'json'}
import { BOROUGH_NEIGHBOURS, boundaryStrength, createBoroughBoundary, washGeometry, washStrength } from '../scene/createBoroughBoundary.ts'
import { courtPicker, otherCourtPins, watchableCourts } from '../scene/boroughGeometry.ts'
import { projectPoint } from '../scene/courtGeometry.ts'
import { createBoroughMaterials, createBoroughTile } from '../scene/createBoroughTile.ts'
import { bayCornersFit } from '../scene/mapFurniture.ts'
import furnitureParts from '../scene/map-furniture.json' with {type:'json'}
import { createIslington } from '../scene/createIslington.ts'
import { createBoroughCourts, courtLinesVisible, courtLineWidth } from '../scene/createBoroughCourts.ts'
import { venues } from './venues.ts'
import { places } from './places.ts'

const dir=path.resolve('public')
test('the Lewis Street enclosure fits every mapped vertex including the split long edge',()=>{
 const court=boroughCourts.find(c=>c.id===416095810)!
 const {ow,od}=boroughCourtDimensions(court)
 const local=new THREE.Matrix4().makeRotationY(court.rotation).setPosition(court.x,0,court.z).invert()
 const points=court.points.map(([x,z])=>new THREE.Vector3(x,0,z).applyMatrix4(local))
 const bounds=new THREE.Box3().setFromPoints(points)
 assert.ok(bounds.getCenter(new THREE.Vector3()).length()<1e-6)
 assert.ok(Math.abs(bounds.max.x-ow/20)<1e-6&&Math.abs(bounds.max.z-od/20)<1e-6)
})

test('Stationers Park keeps the surveyed lines and the concrete edge clear of the tree trunk',()=>{
 const court=boroughCourts.find(c=>c.id===1377238738)!
 const cell=boroughGeography.cells.find(c=>c.id==='0_-9')!
 const data=JSON.parse(fs.readFileSync(path.join(dir,cell.url),'utf8')) as BoroughCell
 const [x,z]=data.trees.find(t=>t.id===12363283926)!.points[0]
 const {w,d,ow}=boroughCourtDimensions(court)
 const across=Math.abs((x-court.x)*Math.cos(court.rotation)-(z-court.z)*Math.sin(court.rotation))*10
 assert.equal(w,court.width*10)
 assert.equal(d,court.depth*10)
 assert.ok(across-ow/2>.14+.28,'allow 14 cm of concrete and the rotated trunk radius')
})

test('Tufnell run-off polygons retain their footprint around regulation-sized playing rectangles',()=>{
 const venue=venues.find(v=>v.id==='tufnell-park')!,courts=courtsNearVenue(venue.lat,venue.lng)
 assert.equal(courts.length,2)
 for(const court of courts){const dimensions=boroughCourtDimensions(court)
  assert.equal(dimensions.w,10.97);assert.equal(dimensions.d,23.77)
  assert.equal(dimensions.ow,court.width*10);assert.equal(dimensions.od,court.depth*10)
  assert.ok(dimensions.ow>dimensions.w&&dimensions.od>dimensions.d)
 }
 const ordinary=boroughCourtDimensions({width:1.097,depth:2.377})
 assert.ok(Math.abs(ordinary.w-10.97)<1e-9&&Math.abs(ordinary.d-23.77)<1e-9)
 assert.ok(ordinary.ow>ordinary.w&&ordinary.od>ordinary.d)
})
test('close-up landmark anchors fall inside their stored source building footprint bounds',()=>{
 for(const [id,way] of [['union-chapel',27815160],['clock-tower',37371124],['estorick',230253685]] as const){
  const place=places.find(p=>p.id===id)!,[x,z]=projectPoint(place.lng,place.lat)
  const buildings=boroughGeography.cells.flatMap(cell=>(JSON.parse(fs.readFileSync(path.join(dir,cell.url),'utf8')) as BoroughCell).buildings)
  const points=buildings.find(b=>b.id===way)!.points
  assert.ok(x>=Math.min(...points.map(p=>p[0]))&&x<=Math.max(...points.map(p=>p[0])),id)
  assert.ok(z>=Math.min(...points.map(p=>p[1]))&&z<=Math.max(...points.map(p=>p[1])),id)
 }
})
test('borough window clones retain pane detail and light selected rooms without recolouring every window',()=>{
 const materials=createBoroughMaterials()
 try{
  assert.equal(materials.glass.onBeforeCompile,materials.finishes.glazing.onBeforeCompile)
  const color=materials.glass.color.getHex(),shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader,uniforms:{}}
  materials.glass.onBeforeCompile(shader as Parameters<typeof materials.glass.onBeforeCompile>[0],{} as THREE.WebGLRenderer)
  assert.match(shader.fragmentShader,/inverseTransformDirection\(reflect\(-eye,normal\),viewMatrix\)/,'window tint follows the camera')
  assert.match(shader.fragmentShader,/clearGlass=glassVertical\*paneDetail/,'glints fade with the pane detail')
  assert.match(shader.fragmentShader,/roomGlow = mix\(.055, 1.0, occupied\)/,'room occupancy modulates the evening light')
  assert.match(shader.fragmentShader,/totalEmissiveRadiance \*= mix\(.36, roomGlow, paneDetail\)/,'subpixel panes blend to an average glow')
  materials.setNight(true)
  assert.equal(materials.glass.emissiveIntensity,.65)
  assert.ok(materials.doorcase.material.emissiveIntensity>0)
  assert.equal(materials.glass.color.getHex(),color,'unlit panes retain their daytime glass finish')
  materials.setNight(false)
  assert.equal(materials.glass.emissiveIntensity,0)
  assert.equal(materials.doorcase.material.emissiveIntensity,0)
 }finally{materials.dispose()}
})
test('borough ground keeps horizontal texture projection and shared weather after cloning',()=>{
 const materials=createBoroughMaterials()
 try{
  const shaders=[materials.road,materials.paving,materials.parkPath].map(material=>{
   const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader,uniforms:{} as Record<string,{value:number}>}
   material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as THREE.WebGLRenderer)
   assert.match(shader.vertexShader,/architectureWorld\.xz \/ /,'ground projects onto the horizontal plane')
   return shader
  })
  assert.match(shaders[0].vertexShader,/run\*abs\(position.y\)/,'circular junction caps have zero strip length')
  assert.match(shaders[0].fragmentShader,/carriageway.z-abs\(carriageway.x\)/,'tracks taper at both ends')
  for(const i of [1,2])assert.doesNotMatch(shaders[i].fragmentShader,/varying vec4 carriageway|float tyre=/)
  assert.match(shaders[1].vertexShader,/dot\(architectureWorld\.xz,along\)/,'paving follows the street axis')
  assert.match(shaders[1].vertexShader,/vMapUv=slabUv;\s*vBumpMapUv=slabUv;/,'joints align with the relief')
  assert.match(shaders[1].fragmentShader,/pavingStrip.z-length\(pavingStrip.xy\)/,'wear follows the distance to the edge')
  assert.match(shaders[2].fragmentShader,/walkRun.y-abs\(walkRun.x\)/,'park edging stops at the round caps')
  for(const i of [0,2])assert.doesNotMatch(shaders[i].vertexShader,/slabUv|pavingStrip/)
  materials.finishes.setRain(true)
  for(const shader of shaders)assert.equal(shader.uniforms.miniatureRainWetness.value,1)
  materials.finishes.setRain(false)
  for(const shader of shaders)assert.equal(shader.uniforms.miniatureRainWetness.value,0)
  assert.equal(materials.paving.bumpScale,.0018,'borough relief retains its physical scale')
 }finally{materials.dispose()}
})
test('bevelled kerbs preserve the clipped edges at a crossing and share their meshes across cells',()=>{
 const roads=[{id:1,kind:'residential',points:[[-3,-1],[3,1]]},{id:2,kind:'footway',points:[[.5,-2],[-.5,2]]}]
 const {edges}=boroughStreetDecorations(roads)
 assert.ok(edges.length>2)
 const m=createBoroughMaterials()
 let disposed=0
 const shared=[m.dormer,m.flowers,m.detailPaint,m.stem,m.kerb.geometry,m.kerb.material,m.doorcase.geometry,m.doorcase.material,
  m.iron.geometry,m.iron.material,m.rooflight.geometry,m.rooflight.material,m.gardenTable.geometry,m.gardenTable.material]
 for(const resource of shared)resource.addEventListener('dispose',()=>disposed++)
 try{
  const tile=createBoroughTile({buildings:[],roads,parks:[],trees:[],railways:[],water:[]},m)
  try{
   const mesh=tile.root.children.find(o=>o instanceof THREE.InstancedMesh&&o.geometry===m.kerb.geometry) as THREE.InstancedMesh
   assert.equal(mesh.count,edges.length)
   const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader,uniforms:{}}
   m.kerb.material.onBeforeCompile(shader as Parameters<typeof m.kerb.material.onBeforeCompile>[0],{} as THREE.WebGLRenderer)
   assert.match(shader.vertexShader,/metres>=6\.\?metres\/count:0\./,'short kerbs stay clear of inlets')
   assert.match(shader.fragmentShader,/fwidth\(inlet.x\)/,'subpixel slots filter out at map scale')
   mesh.geometry.computeBoundingBox()
   const bounds=mesh.geometry.boundingBox!,matrix=new THREE.Matrix4()
   edges.forEach(({a,b,width},i)=>{
    mesh.getMatrixAt(i,matrix)
    const scale=new THREE.Vector3().setFromMatrixScale(matrix)
    assert.ok(Math.abs((bounds.max.z-bounds.min.z)*scale.z-width)<1e-6)
    for(const [x,[px,pz]] of [[bounds.min.x,a],[bounds.max.x,b]] as const){
     const end=new THREE.Vector3(x,bounds.min.y,0).applyMatrix4(matrix)
     assert.ok(end.distanceTo(new THREE.Vector3(px,.005,pz))<1e-5)
    }
   })
  }finally{tile.dispose()}
  assert.equal(disposed,0,'evicting a cell retains the shared furniture')
 }finally{m.dispose()}
 assert.equal(disposed,shared.length)
})
test('terrace doorways stay clear of window panes and sills on rotated walls',()=>{
 const materials=createBoroughMaterials()
 try{
  const frame=materials.doorcase.geometry
  frame.computeBoundingBox()
  const bounds=frame.boundingBox!
  assert.ok(bounds.min.z>=0&&bounds.max.z<=.621,'cornice remains inside the step depth')
  assert.ok(bounds.max.y>2.42&&bounds.max.y<2.50,'hood clears the shortest regular storey')
  assert.ok(frame.getAttribute('color').array.every(Number.isFinite))
  assert.equal(frame.getAttribute('color').count,frame.getAttribute('position').count)
  const hallLight=frame.getAttribute('hallLight')
  assert.ok(hallLight.array.includes(1),'fanlight glass can glow')
  for(let i=0;i<hallLight.count;i++)if(frame.getAttribute('position').getY(i)<2)assert.equal(hallLight.getX(i),0)
  for(const angle of [0,.63])for(const reverse of [false,true]){
   const points=[[0,0],[1.2,0],[1.2,.64],[0,.64],[0,0]].map(([x,z])=>[x*Math.cos(angle)-z*Math.sin(angle),x*Math.sin(angle)+z*Math.cos(angle)])
   if(reverse)points.reverse()
   const tile=createBoroughTile({buildings:[{id:1,points,tags:{building:'house'}}],roads:[],parks:[],trees:[],railways:[],water:[]},materials)
   try{
    const matrices=(material:THREE.Material)=>tile.root.children.flatMap(o=>o instanceof THREE.InstancedMesh&&o.material===material?Array.from({length:o.count},(_,i)=>{const m=new THREE.Matrix4();o.getMatrixAt(i,m);return m}):[])
    const doors=matrices(materials.door),panes=matrices(materials.glass),frames=matrices(materials.fineTrim)
    const windows=[...panes,...frames]
    assert.ok(doors.length>0&&panes.length>0)
    const cases=matrices(materials.doorcase.material)
    assert.equal(cases.length,doors.length)
    cases.forEach((frame,i)=>{
     const wall=new THREE.Vector3().setFromMatrixPosition(frame)
     const facing=new THREE.Vector3(0,0,1).transformDirection(frame)
     assert.ok(!containsPoint(wall.x+facing.x*.04,wall.z+facing.z*.04,points),'stonework faces outside')
     const centre=wall.addScaledVector(facing,.025).setY(.105)
     assert.ok(centre.distanceTo(new THREE.Vector3().setFromMatrixPosition(doors[i]))<1e-5)
    })
    assert.equal(frames.length,panes.length)
    const trim=tile.root.children.find(o=>o instanceof THREE.InstancedMesh&&o.material===materials.fineTrim) as THREE.InstancedMesh
    assert.equal(trim.geometry,materials.windowFrame)
    assert.ok(trim.geometry.getAttribute('position').count<=18*3,'keep the profiled sash within its close-up budget')
    trim.geometry.computeBoundingBox()
    assert.ok(trim.geometry.boundingBox!.max.z*.1>materials.bay.depth,'stone sill projects beyond the recessed brick face')
    frames.forEach((frame,i)=>{
     const glass=new THREE.Vector3().setFromMatrixPosition(panes[i])
     const face=new THREE.Vector3().setFromMatrixPosition(frame)
     const inward=glass.sub(face).normalize()
     assert.ok(inward.dot(new THREE.Vector3(0,0,1).transformDirection(frame))<-.9999,'sill faces away from the pane')
     assert.ok(containsPoint(face.x+inward.x*.05,face.z+inward.z*.05,points),'sill faces outside the house')
    })
    tile.setFineDetail(false);assert.equal(trim.visible,false)
    tile.setFineDetail(true);assert.equal(trim.visible,true)
    const opening=new THREE.Box3(new THREE.Vector3(-.49,-.49,-.49),new THREE.Vector3(.49,.49,.49))
    for(const door of doors){
     const inverse=door.clone().invert()
     for(const window of windows){
      const box=new THREE.Box3(new THREE.Vector3(-.5,-.5,-.5),new THREE.Vector3(.5,.5,.5)).applyMatrix4(inverse.clone().multiply(window))
      assert.equal(box.intersectsBox(opening),false,'a window or sill crosses a front door')
     }
    }
   }finally{tile.dispose()}
  }
 }finally{materials.dispose()}
})
test('the Highbury Tennis Office gains a single doorway without adding openings to utility sheds',()=>{
 const cell=boroughGeography.cells.find(c=>c.id==='2_-1')!
 const data=JSON.parse(fs.readFileSync(path.join(dir,cell.url),'utf8')) as BoroughCell
 const office=data.buildings.find(f=>f.tags?.name==='Tennis Office')!
 const materials=createBoroughMaterials()
 try{
  for(const [feature,expected] of [[office,1],[{...office,tags:{building:'shed'}},0]] as const){
   const tile=createBoroughTile({buildings:[feature],parks:data.parks,roads:[],trees:[],water:[],railways:[]},materials,undefined,cell.id)
   try{
    const count=(material:THREE.Material)=>tile.root.children.reduce((n,o)=>n+(o instanceof THREE.InstancedMesh&&o.material===material?o.count:0),0)
    assert.equal(count(materials.doorcase.material),expected)
    assert.equal(count(materials.surround.material),expected*3)
    assert.equal(tile.root.children.some(o=>o instanceof THREE.InstancedMesh&&o.geometry===materials.landmarkDetails.hutWindow),Boolean(expected))
   }finally{tile.dispose()}
  }
 }finally{materials.dispose()}
})

test('the Market Road pitches stay on the mapped hall and Highbury counters face out into the park',()=>{
 const m=createBoroughMaterials(),parts=m.landmarkDetails,pick=courtPicker(venues)
 const matrix=new THREE.Matrix4(),point=new THREE.Vector3()
 try{
  for(const [cellId,id] of [['-2_0',30198196],['2_-1',394446745],['2_-1',394446743]] as const){
   const cell=boroughGeography.cells.find(c=>c.id===cellId)!
   const data=JSON.parse(fs.readFileSync(path.join(dir,cell.url),'utf8')) as BoroughCell
   const host=data.buildings.find(f=>f.id===id)!
   const tile=createBoroughTile({buildings:[host],roads:[],parks:data.parks,trees:[],water:[],railways:[]},m,undefined,cellId)
   try{
    const instances=(g:THREE.BufferGeometry)=>tile.root.children.find(o=>o instanceof THREE.InstancedMesh&&o.geometry===g) as THREE.InstancedMesh|undefined
    if(id===30198196){
     const eaves=buildingHeight(host.tags,host.points)+.015
     assert.equal(instances(parts.tennisSign)?.count,2)
     assert.equal(instances(parts.gymBay)?.material,m.stationFront.material)
     for(const [roof,count] of [[parts.tennisEnd,6],[parts.tennisRoof,18],[parts.lanternRoof,9]] as const){
      const mesh=instances(roof)!,vertices=roof.getAttribute('position')
      assert.equal(mesh.count,count)
      for(let i=0;i<count;i++){
       mesh.getMatrixAt(i,matrix)
       assert.ok(Math.abs(matrix.elements[13]-eaves)<1e-5)
       for(let j=0;j<vertices.count;j++){
        point.fromBufferAttribute(vertices,j).applyMatrix4(matrix)
        assert.ok(containsPoint(point.x,point.z,host.points),roof.name+' outside wall')
       }
      }
     }
    }else{
     const counters=instances(parts.hutWindow)!
     assert.equal(counters.count,id===394446745?1:3)
     assert.equal(counters.material,m.stationFront.material)
     const canvas=parts.hutWindow.getAttribute('position')
     for(let i=0;i<counters.count;i++){
      counters.getMatrixAt(i,matrix)
      for(let j=0;j<canvas.count;j++){
       point.fromBufferAttribute(canvas,j).applyMatrix4(matrix)
       assert.equal(pick(point.x,point.z),null,'awnings stay outside court fences')
      }
      point.set(0,0,.5).applyMatrix4(matrix)
      assert.ok(!containsPoint(point.x,point.z,host.points))
      point.set(0,0,-.5).applyMatrix4(matrix)
      assert.ok(containsPoint(point.x,point.z,host.points))
     }
    }
   }finally{tile.dispose()}
  }
 }finally{m.dispose()}
})

test('terrace bays keep the wall on its source edge and the glass behind real brick returns',()=>{
 const m=createBoroughMaterials()
 let disposed=0
 const owned=[m.bay.geometry,m.plane,m.masonry,m.pots.geometry,m.pots.material]
 for(const asset of owned)asset.addEventListener('dispose',()=>disposed++)
 try{
  for(const reverse of [false,true]){
   const angle=.58,c=Math.cos(angle),s=Math.sin(angle)
   const points=[[0,0],[1.2,0],[1.2,.64],[0,.64],[0,0]].map(([x,z])=>[x*c-z*s,x*s+z*c])
   if(reverse)points.reverse()
   const tile=createBoroughTile({buildings:[{id:1,points,tags:{building:'house',height:'9'}}],roads:[],parks:[],trees:[],railways:[],water:[]},m)
   try{
    tile.root.updateMatrixWorld(true)
    const sample=(along:number,y:number,side=0)=>{
     const origin=new THREE.Vector3(c*along+s*.5,y,s*along-c*.5)
     const direction=new THREE.Vector3(-s+side*c,0,c+side*s).normalize()
     // Three's raycaster also intersects hidden sash bars.
     return new THREE.Raycaster(origin,direction).intersectObject(tile.root,true).filter(hit=>hit.object.visible)[0]
    }
    // Upper middle bay and its neighbouring pier, clear of the meeting rail.
    for(const fine of [false,true]){
     tile.setFineDetail(fine)
     const glass=sample(.6,.52),wall=sample(.72,.52)
     assert.equal((glass.object as THREE.Mesh).material,m.glass)
     assert.ok(Math.abs(glass.distance-.516)<.00001)
     assert.equal((wall.object as THREE.Mesh).material,m.masonry)
     assert.ok(Math.abs(wall.distance-.5)<.00001)
    }
    tile.setFineDetail(false)
    // A glancing ray crosses the mouth of the opening then hits its jamb.
    const jamb=sample(.16,.52,1)
    assert.equal((jamb.object as THREE.Mesh).geometry,m.bay.geometry)
    assert.ok(Math.abs(jamb.distance/Math.SQRT2-.508)<.00001)
    const pots=tile.root.children.filter(o=>o instanceof THREE.InstancedMesh&&o.geometry===m.pots.geometry)
    assert.equal(pots.length,1)
    const stacks=pots[0] as THREE.InstancedMesh
    assert.equal(stacks.instanceColor?.count,stacks.count)
    const coating=stacks.geometry.getAttribute('coating'),position=stacks.geometry.getAttribute('position')
    for(let i=0;i<position.count;i++){
     if(position.getY(i)<1.5)assert.equal(coating.getX(i),0,'brick follows the house tint')
     if(position.getY(i)>1.5)assert.equal(coating.getX(i),1,'capstone and clay retain their own finish')
    }
   }finally{tile.dispose()}
  }
  assert.equal(disposed,0,'eviction must leave shared meshes available to later cells')
 }finally{m.dispose()}
 assert.equal(disposed,owned.length)
})

test('uncut facades have an open stone surround with glass behind the jambs at both detail levels',()=>{
 const m=createBoroughMaterials()
 let released=0
 for(const asset of [m.surround.geometry,m.surround.material])asset.addEventListener('dispose',()=>released++)
 try{
  for(const reverse of [false,true]){
   const angle=.71,c=Math.cos(angle),s=Math.sin(angle)
   const points=[[0,0],[1.2,0],[1.2,.8],[0,.8],[0,0]].map(([x,z])=>[x*c-z*s,x*s+z*c])
   if(reverse)points.reverse()
   const tile=createBoroughTile({buildings:[{id:1,points,tags:{building:'warehouse',height:'9'}}],roads:[],parks:[],trees:[],railways:[],water:[]},m)
   try{
    tile.root.updateMatrixWorld(true)
    assert.equal(tile.root.userData.coverage.recessedBuildings,0)
    const sample=(along:number,slant=0)=>{
     const origin=new THREE.Vector3(c*along+s*.5,.514,s*along-c*.5)
     const direction=new THREE.Vector3(-s+c*slant,0,c+s*slant).normalize()
     return new THREE.Raycaster(origin,direction).intersectObject(tile.root,true).find(hit=>hit.object.visible)!
    }
    for(const fine of [false,true]){
     tile.setFineDetail(fine)
     const pane=sample(.3),lip=sample(.475)
     assert.equal((pane.object as THREE.Mesh).material,m.glass)
     assert.equal((lip.object as THREE.Mesh).geometry,m.surround.geometry)
     assert.ok(Math.abs(pane.distance-lip.distance-.017)<1e-5,'17 cm from the stone face to the glass')
     assert.ok(Math.abs(sample(.56).distance-.5)<1e-5,'wall stays on its mapped edge')
    }
    tile.setFineDetail(false)
    const side=sample(-.03,1)
    assert.equal((side.object as THREE.Mesh).geometry,m.surround.geometry)
    assert.ok(Math.abs(side.distance/Math.SQRT2-.49)<1e-5,'oblique ray strikes the inside of the opening')
   }finally{tile.dispose()}
  }
  assert.equal(released,0)
 }finally{m.dispose()}
 assert.equal(released,2)
})

test('inset windows avoid the acute tip of a mapped wedge, even at the ring seam',()=>{
 const cell=boroughGeography.cells.find(c=>c.id==='4_8')!
 const data=JSON.parse(fs.readFileSync(path.join(dir,cell.url),'utf8')) as BoroughCell
 const ring=data.buildings.find(b=>b.id===1489661566)!.points
 const atTip=[...ring.slice(5,-1),...ring.slice(0,6)]
 assert.equal(bayCornersFit(ring),false)
 assert.equal(bayCornersFit(atTip),false)
 assert.equal(bayCornersFit(atTip.reverse()),false)
})

test('narrow edges stay closed and courtyards retain their original extruded shell',()=>{
 const m=createBoroughMaterials()
 const points=[[0,0],[.18,0],[1.2,0],[1.2,.7],[0,.7],[0,0]]
 try{
  for(const holes of [undefined,[[[.4,.2],[.7,.2],[.7,.4],[.4,.4],[.4,.2]]]]){
   const tile=createBoroughTile({buildings:[{id:2,points,holes}],roads:[],parks:[],trees:[],railways:[],water:[]},m)
   try{
    tile.root.updateMatrixWorld(true)
    assert.equal(tile.root.userData.coverage.recessedBuildings,holes?0:1)
    const hit=new THREE.Raycaster(new THREE.Vector3(.09,.5,-.5),new THREE.Vector3(0,0,1)).intersectObject(tile.root,true)[0]
    assert.ok(hit&&Math.abs(hit.distance-.5)<.00001)
    if(holes){
     const ray=new THREE.Raycaster(new THREE.Vector3(.55,2,.3),new THREE.Vector3(0,-1,0))
     assert.equal(ray.intersectObject(tile.root,true).length,0,'nothing roofs over the courtyard')
    }
   }finally{tile.dispose()}
  }
 }finally{m.dispose()}
})

test('one continuous extract contains the full boundary and every listed venue, including nearby clubs',()=>{
 assert.equal(boroughGeography.boundarySource,'https://api.openstreetmap.org/api/0.6/relation/51821/full')
 assert.deepEqual(boroughGeography.boundary[0],boroughGeography.boundary.at(-1))
 for(const point of [...boroughGeography.boundary,...venues.map(v=>projectPoint(v.lng,v.lat))])assert.ok(point[0]>=boroughBounds.minX&&point[0]<=boroughBounds.maxX&&point[1]>=boroughBounds.minZ&&point[1]<=boroughBounds.maxZ)
 for(const id of ['highbury-fields','islington-tennis-centre','rosemary-gardens','tufnell-park','elizabeth-garrett-anderson','coolhurst','barbican']){const venue=venues.find(v=>v.id===id)!;assert.ok(courtsNearVenue(venue.lat,venue.lng).length>0,id)}
 const spa=venues.find(v=>v.id==='spa-fields')!
 const shared=courtsNearVenue(spa.lat,spa.lng)
 assert.deepEqual(shared.map(c=>c.id),[138566168],'Spa Fields uses the mapped tennis and basketball enclosure')
 const court=shared[0]
 assert.ok(court.width>1.7&&court.width<1.8&&court.depth>3.2&&court.depth<3.4)
 assert.equal(courtPicker(venues)(court.x,court.z)?.id,spa.id)
 assert.equal(spa.courts,null,'a shared pitch is not a dedicated tennis court count')
 assert.equal(courtsNearVenue(51.5462388,-.1211113).length,2,'indoor Centre courts are not drawn outside the hall')
})
test('all content-addressed cells exist, totals match, and building footprints have one owner',()=>{
 const counts={buildings:0,roads:0,parks:0,trees:0,railways:0,water:0},ids=new Set<string>()
 for(const cell of boroughGeography.cells){
  assert.match(cell.url,/^map\/islington\/-?\d+_-?\d+-[a-f0-9]{10}\.json$/)
  const data=JSON.parse(fs.readFileSync(path.join(dir,cell.url),'utf8')) as BoroughCell
  for(const kind of Object.keys(counts) as (keyof typeof counts)[]){assert.equal(data[kind].length,cell.counts[kind]);counts[kind]+=data[kind].length}
  for(const f of data.buildings){assert.ok(!ids.has(String(f.id)),`duplicate ${f.id}`);ids.add(String(f.id));assert.deepEqual(f.points[0],f.points.at(-1))}
 }
 assert.deepEqual(counts,boroughGeography.counts)
 assert.ok(fs.statSync(path.join(dir,'map/islington-overview.png')).size>100000)
 assert.equal(new Set(boroughCourts.map(c=>c.id)).size,boroughCourts.length)
})
test('only omit mapped trunks inside solid building footprints, including neighbouring cells',()=>{
 const hidden=new Set(treeOverlaps)
 const pending=new Map<number,number[]>()
 const cells=boroughGeography.cells.map(({url})=>JSON.parse(fs.readFileSync(path.join(dir,url),'utf8')) as BoroughCell)
 for(const {trees} of cells)for(const tree of trees){
  if(hidden.has(Number(tree.id)))pending.set(Number(tree.id),tree.points[0])
 }
 assert.equal(pending.size,treeOverlaps.length)
 for(const {buildings} of cells)for(const building of buildings){
  for(const [id,[x,z]] of pending){
   if(containsPoint(x,z,building.points)&&!building.holes?.some(h=>containsPoint(x,z,h)))pending.delete(id)
  }
 }
 assert.deepEqual([...pending.keys()],[])
})

test('gabled windows face down the pitch and avoid stacks and cutouts',()=>{
 const angle=.73,c=Math.cos(angle),s=Math.sin(angle)
 const bounds={x:8,z:2,angle,width:1,depth:1.5}
 const rotate=([x,z]:number[])=>[8+x*c+z*s,2-x*s+z*c]
 const f={id:42,points:[[-.5,-.75],[.5,-.75],[.5,.75],[-.5,.75],[-.5,-.75]].map(rotate)}
 const [first,second]=dormerSites(f,bounds,.3,[],1)
 assert.ok(Math.abs(first.angle-angle-Math.PI/2)<1e-6)
 assert.ok(Math.abs(first.lift-.144)<1e-6)
 assert.deepEqual(dormerSites(f,bounds,.3,[first],1),[second])
 const notch={...f,points:[[-.5,-.75],[.5,-.75],[.5,.30],[.32,.30],[.32,.40],[.5,.40],[.5,.75],[-.5,.75],[-.5,-.75]].map(rotate)}
 assert.deepEqual(dormerSites(notch,bounds,.3,[],1),[first])
})

test('flower beds follow the path without crossing park edges, islands or occupied sites',()=>{
 const park={id:1,points:[[0,-10],[60,-10],[60,10],[0,10],[0,-10]],holes:[[[5,-8],[10,-8],[10,-1],[5,-1],[5,-8]]]}
 const sites=flowerBorderSites([{a:[1,0],b:[59,0],width:2}],[park],1,3,(x,z,r)=>Math.hypot(x-30,z-3.25)<r)
 assert.equal(sites.length,3)
 for(const {x,z} of sites){
  assert.equal(Math.abs(z),3.25)
  assert.ok(x>=2&&x<=58)
  assert.ok(z>0||x<=3||x>=12)
  assert.ok(Math.hypot(x-30,z-3.25)>=2)
 }
 for(const cell of Object.values(borders)){
  assert.ok(cell.length<=16)
  for(const [x,z] of cell)assert.ok(boroughCourts.every(c=>Math.hypot(c.x-x,c.z-z)>=Math.max(c.width,c.depth)+.199))
 }
})

test('the full park planting fits its original clearance, including the back of the bed',()=>{
 const materials=createBoroughMaterials()
 try{
  const p=materials.flowers.getAttribute('position')
  let tallest=0
  for(let i=0;i<p.count;i++){
   assert.ok(Math.hypot(p.getX(i),p.getZ(i))<=2)
   tallest=Math.max(tallest,p.getY(i))
  }
  assert.ok(tallest>1&&tallest<1.2)
  assert.ok(p.count<=480*3)
 }finally{materials.dispose()}
})

test('hanging signs clear heads and produce trays stay under the blind away from either door',()=>{
 const materials=createBoroughMaterials()
 try{
  for(const id of [2,4])for(const building of ['retail','pub']){
   const shop={id,points:[[0,0],[.48,0],[.48,.7],[0,.7],[0,0]],tags:{building,height:'6'}}
   const tile=createBoroughTile({buildings:[shop],roads:[{id:3,kind:'primary',points:[[-1,-.8],[2,-.8]]}],
    water:[],parks:[],railways:[],trees:[]},materials)
   try{
    const furniture=tile.root.children.find(o=>o instanceof THREE.InstancedMesh&&o.material===materials.paint&&o.visible) as THREE.InstancedMesh
    const tint=new THREE.Color(),matrix=new THREE.Matrix4()
    let count=0
    for(let i=0;i<furniture.count;i++){
     furniture.getColorAt(i,tint)
     if(tint.getHex()!==(building==='pub'?0xc99d50:0x815637))continue
     furniture.getMatrixAt(i,matrix)
     const {x,y,z}=new THREE.Vector3().setFromMatrixPosition(matrix)
     const scale=new THREE.Vector3().setFromMatrixScale(matrix)
     assert.ok(z-scale.z/2>=-.14&&z+scale.z/2<0)
     assert.ok(x-scale.x/2>0&&x+scale.x/2<.48)
     const door=id===2?.114:.366
     assert.ok(Math.abs(x-door)>scale.x/2+.05)
     if(building==='pub')assert.ok(y-scale.y/2>.21)
     else assert.ok(y+scale.y/2<.2)
     count++
    }
    assert.equal(count,1)
   }finally{tile.dispose()}
  }
 }finally{materials.dispose()}
})

test('rich cell walls retain source footprint vertices and pitched detail stays finite',()=>{
 const cell=boroughGeography.cells.find(c=>c.x>80&&c.x<120&&c.z<0&&c.z> -40)!
 const data=JSON.parse(fs.readFileSync(path.join(dir,cell.url),'utf8')) as BoroughCell
 const materials=createBoroughMaterials(),tile=createBoroughTile(data,materials,undefined,cell.id)
 try{
  assert.equal(tile.root.userData.coverage.buildings,data.buildings.length)
  const wallVertices:number[][]=[]
  tile.root.traverse(o=>{if(o instanceof THREE.Mesh){assert.ok(Array.from(o.geometry.getAttribute('position').array).every(Number.isFinite));if(o.name==='Borough mapped walls'){const a=o.geometry.getAttribute('position');for(let i=0;i<a.count;i++)wallVertices.push([a.getX(i),a.getZ(i)])}}})
  for(const f of data.buildings.slice(0,12))for(const [x,z] of f.points)assert.ok(wallVertices.some(p=>Math.abs(p[0]-x)<.00002&&Math.abs(p[1]-z)<.00002))
  assert.ok(tile.root.children.some(o=>o.name==='Borough footprint roofs'))
  for(const [geometry,limit] of [[materials.dormer,24],[materials.flowers,16]] as const){
   const group=tile.root.children.filter(o=>o instanceof THREE.InstancedMesh&&o.geometry===geometry) as THREE.InstancedMesh[]
   assert.equal(group.length,1)
   assert.ok(group[0].count>0&&group[0].count<=limit)
   assert.equal(group[0].material,materials.detailPaint)
   assert.equal(geometry.getAttribute('position').count,geometry.getAttribute('color').count)
   if(geometry===materials.dormer){
    assert.ok(geometry.getAttribute('position').count<=148*3,'retain the original dormer budget')
    // These eligible Highbury houses follow more than a full batch of distant roofs in source order.
    const houses=data.buildings.filter(f=>[32116777,32116800,32116803].includes(Number(f.id)))
    assert.equal(houses.length,3)
    const matrix=new THREE.Matrix4()
    const sites=Array.from({length:group[0].count},(_,i)=>{
     group[0].getMatrixAt(i,matrix)
     return new THREE.Vector3().setFromMatrixPosition(matrix)
    })
    for(const f of houses)assert.ok(sites.some(p=>containsPoint(p.x,p.z,f.points)),`missing courtside dormer on ${f.id}`)
   }
  }
  const shade=tile.root.children.filter(o=>o instanceof THREE.InstancedMesh&&o.material===materials.treeShade) as THREE.InstancedMesh[]
  const {trees,decorativePlanting,avenuePlanting,gardenPlanting}=tile.root.userData.coverage
  const shrubs=tile.root.children.filter(o=>o instanceof THREE.InstancedMesh&&o.geometry===materials.finishes.shrubGeometry) as THREE.InstancedMesh[]
  const grass=tile.root.children.filter(o=>o instanceof THREE.InstancedMesh&&o.material===materials.finishes.grass) as THREE.InstancedMesh[]
  assert.equal(grass.length,1,'one shared draw for terrace lawns and hedges')
  const seats=tile.root.children.filter(o=>o instanceof THREE.InstancedMesh&&o.geometry===materials.bench.geometry) as THREE.InstancedMesh[]
  assert.equal(seats.length,1,'street seating shares the court bench mesh in a single batch')
  assert.equal(seats[0].count,tile.root.userData.coverage.illustrativeBenches)
  const yards=courtyards['2_-1']
  assert.equal(tile.root.userData.coverage.courtyards,yards.length)
  assert.equal(seats[0].count,benchSites(data).length+yards.length)
  const plots=lawns['2_-1']
  const hedges=plots.reduce((n,[id,,,omit])=>omit?n:n+Number(id%4!==0)+Number(id%3===0),0)
  const fronts=frontages['2_-1']
  const walls=tile.root.children.filter(o=>o instanceof THREE.InstancedMesh&&o.geometry===materials.gardenWall) as THREE.InstancedMesh[]
  assert.equal(walls.length,1,'all wall spans and piers share a single batch')
  assert.ok(walls[0].count>=fronts.length*2)
  const plotsByHouse=new Map(data.buildings.map(b=>[b.id,b]))
  const tables=tile.root.children.filter(o=>o instanceof THREE.InstancedMesh&&o.geometry===materials.gardenTable.geometry) as THREE.InstancedMesh[]
  assert.equal(tables.length,1,'garden tables and chairs share one draw')
  assert.ok(tables[0].count>0&&tables[0].count<=10)
  assert.equal(tables[0].count,tile.root.userData.coverage.gardenTables)
  const patios=plots.filter(([id])=>id%3!==0).map(([id,e,d])=>{
   const house=plotsByHouse.get(id)!
   return {...terraceLawn(house,e,d)!,entry:frontGarden(house,e,d)!.entry,paving:.16+(id%5)*.025}
  })
  const placement=new THREE.Matrix4(),points=tables[0].geometry.getAttribute('position')
  for(let i=0;i<tables[0].count;i++){
   tables[0].getMatrixAt(i,placement)
   const set=Array.from({length:points.count},(_,j)=>new THREE.Vector3().fromBufferAttribute(points,j).applyMatrix4(placement))
   assert.ok(patios.some(p=>set.every(({x,z})=>{
    const u=(x-p.x)*p.nz-(z-p.z)*p.nx,v=(x-p.x)*p.nx+(z-p.z)*p.nz+p.depth/2
    return Math.abs(u)<=p.width/2-.07&&Math.abs(u-p.entry)>=.07&&v>=0&&v<=p.paving
   })),'entire set stays on its patio with a clear route to the door')
  }
  const frontPlots=fronts.map(([id,edge,depth])=>frontGarden(plotsByHouse.get(id)!,edge,depth)!)
  const iron=tile.root.children.find(o=>o instanceof THREE.InstancedMesh&&o.geometry===materials.iron.geometry) as THREE.InstancedMesh
  assert.ok(iron.count>0)
  const panel=new THREE.Matrix4()
  for(let i=0;i<iron.count;i++){
   iron.getMatrixAt(i,panel)
   const ends=[-.5,.5].map(z=>new THREE.Vector3(0,0,z).applyMatrix4(panel))
   assert.ok(frontPlots.some(p=>ends.every(({x,z})=>{
    const u=(x-p.x)*p.nz-(z-p.z)*p.nx,v=(x-p.x)*p.nx+(z-p.z)*p.nz
    return Math.abs(v-p.depth/2+.022)<1e-5&&Math.abs(u)<=p.width/2+1e-5&&Math.abs(u-p.entry)>=p.path/2+.04-1e-5
   })),'both ends stay on the wall and clear of the path and gate pier')
  }
  tile.setFineDetail(false);assert.ok(!iron.visible&&walls[0].visible)
  tile.setFineDetail(true);assert.ok(iron.visible)
  assert.equal(grass[0].count,plots.length+hedges+fronts.length+yards.length*2)
  assert.equal(grass[0].instanceColor?.count,grass[0].count)
  assert.ok(gardenPlanting>0)
  assert.equal(shrubs.length,1)
  assert.ok(tile.root.userData.coverage.frontPlanting>=fronts.length)
  assert.ok(tile.root.userData.coverage.courtyardPlanting>=yards.length*2)
  const {borderPlanting,frontPlanting,courtyardPlanting}=tile.root.userData.coverage
  assert.ok(borderPlanting>0&&borderPlanting<=plots.length*2)
  assert.equal(shrubs[0].count,gardenPlanting*3+frontPlanting+courtyardPlanting+borderPlanting)
  const tints=new Set<number>(),tint=new THREE.Color()
  for(let i=0;i<shrubs[0].count;i++){shrubs[0].getColorAt(i,tint);tints.add(tint.getHex())}
  assert.ok(tints.size>=7,'mixed planting shares one draw')
  const rearPlots=plots.filter(p=>!p[3]).map(([id,edge,depth])=>terraceLawn(plotsByHouse.get(id)!,edge,depth)!)
  const furniture=tile.root.children.find(o=>o instanceof THREE.InstancedMesh&&o.material===materials.paint&&o.visible) as THREE.InstancedMesh
  const stacks=tile.root.children.find(o=>o instanceof THREE.InstancedMesh&&o.geometry===materials.pots.geometry) as THREE.InstancedMesh
  const sites=Array.from({length:stacks.count},(_,i)=>{
   stacks.getMatrixAt(i,panel)
   return new THREE.Vector3().setFromMatrixPosition(panel)
  })
  let posts=0,aerials=0,greenhouses=0
  for(let i=0;i<furniture.count;i++){
   furniture.getColorAt(i,tint)
   if(tint.getHex()===0x568580){
    furniture.getMatrixAt(i,panel)
    const {x,z}=new THREE.Vector3().setFromMatrixPosition(panel)
    assert.ok(rearPlots.some(p=>{
     const u=(x-p.x)*p.nz-(z-p.z)*p.nx,v=(x-p.x)*p.nx+(z-p.z)*p.nz
     return Math.abs(u)+.1<p.width/2-.08&&v+p.depth/2>.4&&v+.135<p.depth/2-.08
    }),'glazing and eaves clear the patio and garden boundaries')
    greenhouses++
   }
   if(tint.getHex()===0x485359){
    furniture.getMatrixAt(i,panel)
    const {x,y,z}=new THREE.Vector3().setFromMatrixPosition(panel)
    const foot=y-new THREE.Vector3().setFromMatrixScale(panel).y/2
    assert.ok(sites.some(p=>Math.hypot(p.x-x,p.z-z,p.y+.155-foot)<.00002),'mast sits between the chimney pots')
    aerials++
   }
   if(tint.getHex()!==0x886c48)continue
   furniture.getMatrixAt(i,panel)
   const {x,z}=new THREE.Vector3().setFromMatrixPosition(panel)
   assert.ok(rearPlots.some(p=>{
    const u=(x-p.x)*p.nz-(z-p.z)*p.nx,v=(x-p.x)*p.nx+(z-p.z)*p.nz
    return Math.abs(u)<p.width/2-.08&&v+p.depth/2>.3&&v<p.depth/2-.08
   }),'line post stays inside the rear lawn beyond the patio')
   posts++
  }
  assert.ok(posts>0&&posts<=6)
  assert.ok(aerials>0&&aerials<=12)
  assert.equal(aerials,tile.root.userData.coverage.aerials)
  assert.equal(posts,tile.root.userData.coverage.dryingLines*2)
  assert.ok(greenhouses>0&&greenhouses<=2)
  assert.equal(greenhouses,tile.root.userData.coverage.greenhouses)
  for(let i=0;i<borderPlanting+frontPlanting;i++){
   shrubs[0].getMatrixAt(i,panel)
   const {x,z}=new THREE.Vector3().setFromMatrixPosition(panel)
   const scale=new THREE.Vector3().setFromMatrixScale(panel),radius=Math.max(scale.x,scale.z)
   if(i<borderPlanting){
    assert.ok(rearPlots.some(p=>{
     const u=(x-p.x)*p.nz-(z-p.z)*p.nx,v=(x-p.x)*p.nx+(z-p.z)*p.nz
     return Math.abs(u)+radius<=p.width/2-.05&&v+radius<=p.depth/2-.06&&v-radius>=.3-p.depth/2
    }),'borders stay inside the rear plot and clear of paving and hedges')
   }else{
    assert.ok(frontPlots.some(p=>{
     const u=(x-p.x)*p.nz-(z-p.z)*p.nx,v=(x-p.x)*p.nx+(z-p.z)*p.nz
     return Math.abs(u)+radius<=p.width/2&&Math.abs(v)+radius<=p.depth/2&&Math.abs(u-p.entry)>=p.path/2+radius
    }),'front planting leaves the door path clear')
   }
  }
  assert.equal(shade.length,1,'share one shade batch per planted cell')
  const disc=materials.circle,vertices=disc.getAttribute('position')
  let area=0
  for(let i=0;i<disc.index!.count;i+=3){
   const [a,b,c]=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(vertices,disc.index!.getX(i+j)))
   const up=b.sub(a).cross(c.sub(a)).y
   assert.ok(up>0)
   area+=up/2
  }
  assert.ok(Math.abs(area-.75)<1e-6,'flat caps retain the area of the original twelve-sided disc')
  assert.equal(shade[0].count,trees+decorativePlanting+avenuePlanting+gardenPlanting+borderPlanting)
  assert.equal(materials.treeShade.depthWrite,false)
  const matrix=new THREE.Matrix4()
  const visibleTrees=data.trees.filter(({points:[[x,z]]})=>!data.buildings.some(f=>containsPoint(x,z,f.points)&&!f.holes?.some(h=>containsPoint(x,z,h))))
  assert.ok(visibleTrees.length<data.trees.length,'this terrace contains a conflicting trunk')
  assert.equal(trees,visibleTrees.length)
  visibleTrees.forEach((tree,i)=>{
   shade[0].getMatrixAt(i,matrix)
   const position=new THREE.Vector3().setFromMatrixPosition(matrix)
   const [x,z]=tree.points[0]
   assert.ok(Math.hypot(position.x-x,position.z-z)<.00002)
   assert.ok(position.y>-.004&&position.y<0,'shade sits above grass and below water')
  })
  const leaves=tile.root.children.filter(o=>o instanceof THREE.InstancedMesh&&o.geometry===materials.finishes.foliageGeometry) as THREE.InstancedMesh[]
  assert.equal(leaves.length,1,'street trees share the existing crown draw')
  const crowns=Array.from({length:leaves[0].count},(_,i)=>{
   leaves[0].getMatrixAt(i,matrix)
   return new THREE.Vector3().setFromMatrixPosition(matrix)
  })
  for(const [x,z] of streetTrees['2_-1']){
   assert.equal(crowns.filter(p=>Math.hypot(p.x-x,p.z-z)<.00002).length,1,'one compact street crown')
  }
  assert.ok(Math.abs(buildingHeight({height:'12'})-1.2)<1e-10)
  assert.ok(Math.abs(buildingHeight({'building:levels':'4'})-1.2)<1e-10)
  assert.ok(Number.isFinite(buildingHeight({height:'unknown'})))
 }finally{tile.dispose();materials.dispose()}
})

test('Stringer movement stays at a bounded physical speed after extended map animation',()=>{
 const world=createIslington(venues)
 try{
  let previous=world.vanPosition.clone(),maximum=0
  for(let frame=1;frame<=600;frame++){world.animate(frame/60,false,true,false);maximum=Math.max(maximum,world.vanPosition.distanceTo(previous));previous.copy(world.vanPosition)}
  assert.ok(maximum<.012,`van step ${maximum} exceeds the five-metres-per-second route speed`)
 }finally{world.dispose()}
})

test('bus follow anchors share the rendered vehicle position and freeze with world motion',()=>{
 const world=createIslington(venues),point=new THREE.Vector3(),before=new THREE.Vector3()
 try{
  assert.equal(world.startBusRide('missing'),false)
  assert.equal(world.startBusRide('19'),true)
  world.busPosition('19',point)
  assert.ok(point.distanceTo(world.anchors.get('highbury-fields')!)<30,'ride begins near the courts on the existing route')
  assert.equal(world.busPosition('missing',point),false)
  assert.equal(world.busPosition('19',before),true)
  assert.ok(before.toArray().every(Number.isFinite))
  for(let frame=1;frame<=120;frame++)world.animate(frame/60,true,true,true)
  assert.equal(world.busPosition('19',point),true)
  assert.ok(point.distanceTo(before)>.1,'the selected vehicle actually travels')
  before.copy(point)
  world.animate(3,false,false,false);world.busPosition('19',point)
  assert.ok(point.distanceTo(before)<1e-9,'pause freezes the vehicle and its follow anchor')
 }finally{world.dispose()}
})

test('a shed-sized building with no recorded height stays one storey, and a terrace does not',()=>{
 const square=(metres:number)=>{const side=Math.sqrt(metres)/10;return [[0,0],[side,0],[side,side],[0,side],[0,0]]}
 assert.ok(Math.abs(footprintArea(square(100))-1)<1e-9)
 assert.equal(buildingHeight({building:'yes'},square(13)),.32)
 assert.equal(buildingHeight({building:'yes'},square(60)),.95)
 assert.ok(Math.abs(buildingHeight({building:'yes',height:'12'},square(13))-1.2)<1e-10,'a recorded height always wins')
})

test('3D detail appears only once its budget nearly fills the view',()=>{
 const cells=Array.from({length:40},(_,i)=>({x:i*40,z:0})),target={x:0,z:0}
 assert.equal(detailCellLimit(1440),24);assert.equal(detailCellLimit(390),16)
 assert.deepEqual(detailCellsInView(cells.slice(0,24),target,20),[],'too many cells: flat overview, not a patch')
 const shown=detailCellsInView(cells.slice(0,23),target,20)
 assert.equal(shown.length,20);assert.equal(shown[0].x,0);assert.equal(shown.at(-1)!.x,19*40)
})

test('the borough stroke shares its corners and closes the travelling highlight without a gap',()=>{
 const boundary=createBoroughBoundary()
 try{
  const line=boundary.root.getObjectByName('Islington boundary line') as THREE.Mesh
  const side=line.geometry.getAttribute('edgeSide'),along=line.geometry.getAttribute('edgeAlong')
  const points=boroughGeography.boundary
  assert.equal(side.count,2*points.length)
  const offset=(i:number)=>new THREE.Vector2(side.getX(i),side.getY(i))
  assert.equal(along.getX(0),0)
  assert.equal(along.getX(side.count-2),1)
  assert.deepEqual(offset(0),offset(side.count-2))
  for(let i=0;i<points.length;i++){
   const normal=offset(2*i)
   assert.ok(normal.length()>=.999 && normal.length()<=2.001)
   assert.ok(normal.add(offset(2*i+1)).length()<1e-6)
   if(i)assert.ok(along.getX(2*i)>along.getX(2*i-2))
  }
 }finally{boundary.dispose()}
})

test('the wash covers everything outside the real boundary and nothing inside it',()=>{
 const positions=washGeometry(boroughGeography.boundary).getAttribute('position'),index=washGeometry(boroughGeography.boundary).getIndex()!
 const washed=(x:number,z:number)=>{for(let i=0;i<index.count;i+=3){const [a,b,c]=[0,1,2].map(k=>[positions.getX(index.getX(i+k)),positions.getZ(index.getX(i+k))]);const side=(p:number[],q:number[])=>(x-q[0])*(p[1]-q[1])-(p[0]-q[0])*(z-q[1]);const s=[side(a,b),side(b,c),side(c,a)];if(s.every(v=>v>=0)||s.every(v=>v<=0))return true}return false}
 const highbury=venues.find(v=>v.id==='highbury-fields')!,[x,z]=projectPoint(highbury.lng,highbury.lat)
 assert.equal(washed(x,z),false)
 for(const place of BOROUGH_NEIGHBOURS){assert.equal(containsPoint(place.x,place.z,boroughGeography.boundary),false,place.name);assert.equal(washed(place.x,place.z),true,place.name)}
 assert.equal(boundaryStrength(6),1);assert.equal(boundaryStrength(25),0)
 assert.equal(washStrength(5),1);assert.equal(washStrength(12),0,'the wash has gone by the time you are looking at a place')
 assert.ok(positions.getY(0)<.014,'below every court playing surface')
})

test('negative source IDs still select a valid lawn tint when the cell loads',()=>{
 const cell=boroughGeography.cells.find(c=>c.id==='4_8')!
 const data=JSON.parse(fs.readFileSync(path.join(dir,cell.url),'utf8')) as BoroughCell
 const materials=createBoroughMaterials()
 const tile=createBoroughTile(data,materials,undefined,cell.id)
 try{
  const lawns=tile.root.children.find(o=>o instanceof THREE.InstancedMesh&&o.material===materials.finishes.grass) as THREE.InstancedMesh
  assert.ok(lawns.instanceColor?.array.every(Number.isFinite))
 }finally{tile.dispose();materials.dispose()}
})

test('garden paths line up with the first door on either winding and fit inside the plot',()=>{
 for(const length of [.45,.62,.72,.9]){
  const points=[[0,0],[length,0],[length,1],[0,1],[0,0]]
  for(const ring of [points,points.slice().reverse()]){
   const edge=ring===points?1:4
   const plot=frontGarden({id:3,points:ring},edge,.5)!
   const {x,z,nx,nz,width,path,entry}=plot
   const door=ring[edge-1][0]+(ring[edge][0]-ring[edge-1][0])/(2*Math.floor(length/.32))
   assert.ok(Math.abs(x+nz*entry-door)<1e-8)
   assert.ok(z-nx*entry<0)
   assert.ok(Math.abs(entry)+path/2<width/2)
   assert.equal(path,length>=.7?.26:.12)
  }
 }
})

test('courtyards, terrace lawns and front gardens keep whole plots off mapped features across cells',()=>{
 const plots:(Lawn&{front?:boolean})[]=[],trees=Object.values(gardens).flat()
 for(const [id,records] of Object.entries(frontages)){
  const cell=boroughGeography.cells.find(c=>c.id===id)!
  const data=JSON.parse(fs.readFileSync(path.join(dir,cell.url),'utf8')) as BoroughCell
  assert.ok(records.length<=64)
  assert.equal(new Set(records.map(r=>r[0])).size,records.length)
  for(const [house,edge,depth] of records){
   const f=data.buildings.find(b=>b.id===house)!
   const plot=frontGarden(f,edge,depth)!
   assert.ok(plot&&depth>=.16&&depth<=.82&&Math.abs(plot.entry)+plot.path/2<plot.width/2,id)
   assert.ok(!boroughCourts.some(c=>Math.hypot(c.x-plot.x,c.z-plot.z)<Math.max(c.width,c.depth)+.5))
   plots.push({...plot,front:true})
  }
 }
 for(const [id,records] of Object.entries(lawns)){
  const cell=boroughGeography.cells.find(c=>c.id===id)!
  const data=JSON.parse(fs.readFileSync(path.join(dir,cell.url),'utf8')) as BoroughCell
  assert.ok(records.length<=64)
  assert.equal(new Set(records.map(r=>r[0])).size,records.length)
  for(const [house,edge,depth,omit] of records){
   const f=data.buildings.find(b=>b.id===house)!
   const plot=terraceLawn(f,edge,depth)!
   assert.ok(plot&&plot.width>0&&plot.depth>0&&!containsPoint(plot.x,plot.z,f.points),id)
   assert.equal(Boolean(omit),hedgeBlocked(plot,trees))
   assert.ok(!boroughCourts.some(c=>Math.hypot(c.x-plot.x,c.z-plot.z)<Math.max(c.width,c.depth)+.5))
   plots.push(plot)
  }
 }
 for(const [id,records] of Object.entries(courtyards)){
  const cell=boroughGeography.cells.find(c=>c.id===id)!
  const data=JSON.parse(fs.readFileSync(path.join(dir,cell.url),'utf8')) as BoroughCell
  assert.ok(records.length<=16)
  assert.equal(new Set(records.map(r=>r[0])).size,records.length)
  for(const [block,edge,depth,limit] of records){
   const f=data.buildings.find(b=>b.id===block)!
   const plot=courtyard(f,edge,depth,limit)!
   assert.ok(plot&&plot.width>=.78&&plot.width<=2.8&&[.64,.94].includes(depth),id)
   const clearPoint=(x:number,z:number,margin:number)=>{
    const dx=x-plot.x,dz=z-plot.z
    return Math.abs(dx*plot.nz-dz*plot.nx)>plot.width/2+margin||
     Math.abs(dx*plot.nx+dz*plot.nz)>depth/2+margin
   }
   assert.ok(boroughCourts.every(c=>clearPoint(c.x,c.z,Math.max(c.width,c.depth)+.5)),id)
   assert.ok(trees.every(([x,z])=>clearPoint(x,z,.4)),id)
   // Exclude overlap with gardens and earlier courtyards on all four axes.
   const radius=(p:Lawn,u:number,v:number)=>(Math.abs(p.nx*u+p.nz*v)*p.depth+Math.abs(p.nz*u-p.nx*v)*p.width)/2
   for(const other of plots){
    const dx=plot.x-other.x,dz=plot.z-other.z
    if(Math.abs(dx)>3||Math.abs(dz)>3)continue
    const clear=(u:number,v:number)=>Math.abs(dx*u+dz*v)>=radius(plot,u,v)+radius(other,u,v)
    assert.ok(clear(plot.nx,plot.nz)||clear(plot.nz,-plot.nx)||clear(other.nx,other.nz)||clear(other.nz,-other.nx),id)
   }
   plots.push({...plot,front:true})
  }
 }
 // Verify each segment independently by clipping it to the plot in local space.
 // Include the widest rotated courtyard with the tree clearance on both axes.
 const reach=Math.hypot(2.8/2+1.09,.94/2+1.09)
 for(const {id,url,bounds:[l,t,r,b]} of boroughGeography.cells){
  const nearby=plots.filter(({x,z})=>x>=l-reach&&x<=r+reach&&z>=t-reach&&z<=b+reach)
  if(!nearby.length)continue
  const data=JSON.parse(fs.readFileSync(path.join(dir,url),'utf8')) as BoroughCell
  function check(points:number[][],margin:number,area=false,frontMargin=margin){
   const xs=points.map(p=>p[0]),zs=points.map(p=>p[1])
   const left=Math.min(...xs)-reach,right=Math.max(...xs)+reach,top=Math.min(...zs)-reach,bottom=Math.max(...zs)+reach
   for(const {x,z,angle,width,depth,front} of nearby){
    if(x<left||x>right||z<top||z>bottom)continue
    if(area)assert.ok(!containsPoint(x,z,points),id)
    const m=front?frontMargin:margin
    const box=new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(),new THREE.Vector3(width+m*2,1,depth+m*2))
    const local=points.map(([u,v])=>new THREE.Vector3(u-x,0,v-z).applyAxisAngle(THREE.Object3D.DEFAULT_UP,-angle))
    assert.ok(!local.some(p=>box.containsPoint(p)),id)
    for(let i=1;i<local.length;i++){
     const a=local[i-1],d=local[i].clone().sub(a),length=d.length()
     if(!length)continue
     const hit=new THREE.Ray(a,d.normalize()).intersectBox(box,new THREE.Vector3())
     assert.ok(!hit||a.distanceTo(hit)>length,id)
    }
   }
  }
  for(const f of data.buildings)check(f.points,.04,true)
  for(const f of data.water)check(f.points,.49,true)
  for(const f of data.parks)check(f.points,.94,true)
  for(const f of data.railways)check(f.points,.74)
  for(const f of data.trees)check(f.points,1.09)
  for(const f of data.roads){
   const {walking,width}=boroughRoadProfile(f.kind)
   check(f.points,width/2+(walking?.54:.71),false,width/2+(walking?.025:.15))
  }
 }
})

for(const [name,planting,limit] of [['gardens',gardens,48],['street trees',streetTrees,16]] as const)
test(`illustrative ${name} stay clear of mapped features, including across cell edges`,()=>{
 const street=name==='street trees'
 const sites=Object.values(planting).flat()
 assert.ok(sites.length>0)
 for(const [id,group] of Object.entries(planting)){
  assert.ok(boroughGeography.cells.some(c=>c.id===id)&&group.length<=limit,id)
  for(const [x,z] of group){
   assert.ok(Number.isFinite(x)&&Number.isFinite(z))
   if(street){
    assert.ok(x>=westernLimit(z)+.4&&x<=boroughBounds.maxX-.4,id)
    assert.ok(z>=boroughBounds.minZ+.4&&z<=boroughBounds.maxZ-.4,id)
   }
   assert.ok(!boroughCourts.some(c=>Math.hypot(x-c.x,z-c.z)<Math.max(c.width,c.depth)+.5),id)
  }
 }
 for(const {id,url,bounds:[l,t,r,b]} of boroughGeography.cells){
  const nearby=sites.filter(([x,z])=>x>=l-1.2&&x<=r+1.2&&z>=t-1.2&&z<=b+1.2)
  if(!nearby.length)continue
  const data=JSON.parse(fs.readFileSync(path.join(dir,url),'utf8')) as BoroughCell
  function check(points:number[][],radius:number,area=false){
   const xs=points.map(p=>p[0]),zs=points.map(p=>p[1])
   const left=Math.min(...xs)-radius,right=Math.max(...xs)+radius,top=Math.min(...zs)-radius,bottom=Math.max(...zs)+radius
   for(const [x,z] of nearby){
    if(x<left||x>right||z<top||z>bottom)continue
    if(area)assert.ok(!containsPoint(x,z,points),id)
    const point=new THREE.Vector3(x,0,z),line=new THREE.Line3()
    for(let i=1;i<points.length;i++){
     line.start.set(points[i-1][0],0,points[i-1][1])
     line.end.set(points[i][0],0,points[i][1])
     if(line.distanceSq()===0)continue
     assert.ok(line.closestPointToPoint(point,true,new THREE.Vector3()).distanceTo(point)>=radius-1e-8,id)
    }
   }
  }
  for(const f of data.buildings)check(f.points,street?.44:.45,true)
  for(const f of data.water)check(f.points,.5,true)
  for(const f of data.parks)check(f.points,.95,true)
  for(const f of data.railways)check(f.points,.75)
  for(const f of data.roads){
   const {walking,width}=boroughRoadProfile(f.kind)
   // Street crowns have a four-metre clearance beyond the path/pavement.
   check(f.points,width/2+(street?(walking?.415:.54):(walking?.55:.72)))
  }
  for(const tree of data.trees){
   const [x,z]=tree.points[0]
   assert.ok(nearby.every(([u,v])=>Math.hypot(x-u,z-v)>=1.1),id)
  }
 }
})

test('every park walk tree stays in its park and clear of courts',()=>{
 for(const cell of boroughGeography.cells.slice(0,300)){
  const data=JSON.parse(fs.readFileSync(path.join(dir,cell.url),'utf8')) as BoroughCell
  const sites=avenueTreeSites(data);assert.ok(sites.length<=36)
  for(const site of sites){
   assert.ok(data.parks.some(p=>containsPoint(site.x,site.z,p.points)),cell.id)
   assert.ok(!data.buildings.some(b=>containsPoint(site.x,site.z,b.points)),cell.id)
   assert.ok(!boroughCourts.some(c=>Math.hypot(c.x-site.x,c.z-site.z)<Math.max(c.width,c.depth)),cell.id)
  }
 }
})

test('park planting and furniture stay within each green, clear of paths, rails, courts and buildings across cells',()=>{
 const owners:Record<string,number>={'2_0':-187941211,'1_-4':17975628,'-2_0':17999028,'0_3':32137072,'3_3':34065881}
 const radii:Record<string,number>={plane:.82,wood:.58,fruit:.52,scrub:.24,lamp:.2,rail:.295,meadow:.36,flowers:.30,pergola:.32,bed:.23}
 assert.deepEqual(Object.keys(parkDetails).sort(),Object.keys(owners).sort())
 const points=Object.entries(parkDetails).flatMap(([id,groups])=>{
  const cell=boroughGeography.cells.find(c=>c.id===id)!
  const data=JSON.parse(fs.readFileSync(path.join(dir,cell.url),'utf8')) as BoroughCell
  const park=data.parks.find(p=>p.id===owners[id])!
  const sites=Object.entries(groups).flatMap(([kind,rows])=>rows.map(([x,z,angle])=>{
   const radius=radii[kind]
   assert.ok(Number.isFinite(angle)&&radius>0,kind)
   assert.ok(containsPoint(x,z,park.points)&&!park.holes?.some(h=>containsPoint(x,z,h)),id)
   assert.ok(boroughCourts.every(c=>Math.hypot(c.x-x,c.z-z)>=Math.max(c.width,c.depth)+radius),id)
   return {x,z,radius}
  }))
  assert.ok(sites.length>0&&sites.length<=200,id)
  return sites
 })
 const a=new THREE.Vector3(),b=new THREE.Vector3(),line=new THREE.Line3()
 for(const {url,id,bounds:[l,t,r,bottom]} of boroughGeography.cells){
  const nearby=points.filter(p=>p.x>=l-2&&p.x<=r+2&&p.z>=t-2&&p.z<=bottom+2)
  if(!nearby.length)continue
  const data=JSON.parse(fs.readFileSync(path.join(dir,url),'utf8')) as BoroughCell
  function check(ring:number[][],margin:number,area=false){
   for(const {x,z,radius} of nearby){
    if(area)assert.ok(!containsPoint(x,z,ring),id)
    a.set(x,0,z)
    for(let i=1;i<ring.length;i++){
     line.start.set(ring[i-1][0],0,ring[i-1][1])
     line.end.set(ring[i][0],0,ring[i][1])
     if(line.distanceSq())assert.ok(line.closestPointToPoint(a,true,b).distanceTo(a)>=radius+margin,id)
    }
   }
  }
  for(const f of [...data.buildings,...data.water])check(f.points,0,true)
  for(const f of data.railways)check(f.points,.15)
  for(const f of data.roads){
   const {width,walking}=boroughRoadProfile(f.kind)
   check(f.points,width/2+(walking?.015:.14))
  }
 }
})

test('Maria Fidelis borders fit the mapped green and leave the enclosure and bench clear',()=>{
 const court=boroughCourts.find(c=>c.id===1423690318)!,{ow}=boroughCourtDimensions(court)
 const cell=boroughGeography.cells.find(c=>c.id==='-3_5')!
 const data=JSON.parse(fs.readFileSync(path.join(dir,cell.url),'utf8')) as BoroughCell
 const green=data.parks.find(p=>p.id===1022714331)!
 const materials=createBoroughMaterials(),tile=createBoroughTile(data,materials,undefined,cell.id)
 try{
  const geometry=materials.parkDetails.flowers
  const mesh=tile.root.getObjectByName(geometry.name) as THREE.InstancedMesh
  assert.equal(mesh.geometry,geometry)
  assert.equal(mesh.count,8)
  geometry.computeBoundingBox()
  const {min,max}=geometry.boundingBox!,matrix=new THREE.Matrix4()
  const courtSpace=new THREE.Matrix4().makeRotationY(court.rotation).setPosition(court.x,0,court.z).invert()
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,matrix)
   for(const u of [min.x,max.x])for(const v of [min.z,max.z]){
    const p=new THREE.Vector3(u,max.y,v).applyMatrix4(matrix)
    assert.ok(containsPoint(p.x,p.z,green.points)&&p.y<.1)
    p.applyMatrix4(courtSpace)
    assert.ok(Math.abs(p.x)>ow/20&&Math.abs(p.z)>.3)
   }
  }
 }finally{tile.dispose();materials.dispose()}
})

test('park models share geometry across visits, with canopy proxies and night-only lamp pools',()=>{
 const materials=createBoroughMaterials(),models=materials.parkDetails
 const disposed=new Set<THREE.BufferGeometry>()
 for(const g of Object.values(models))g.addEventListener('dispose',()=>disposed.add(g))
 try{
  for(const [id,name] of [['2_0','lamp'],['1_-4','rail'],['-2_0','bed'],['0_3','pergola'],['3_3','flowers'],['2_0','lamp']] as const){
   const cell=boroughGeography.cells.find(c=>c.id===id)!
   const data=JSON.parse(fs.readFileSync(path.join(dir,cell.url),'utf8')) as BoroughCell
   const tile=createBoroughTile(data,materials,undefined,id)
   try{
    const mesh=tile.root.getObjectByName(models[name].name) as THREE.InstancedMesh
    assert.equal(mesh.geometry,models[name])
    assert.ok(mesh.count>0&&mesh.count<=32)
    assert.equal(tile.root.children.find(o=>o instanceof THREE.Mesh&&o.geometry===materials.finishes.foliageGeometry)?.castShadow,false)
    if(id==='2_0'){
     const pools=tile.life.root.getObjectByName('Borough streetlight pools') as THREE.InstancedMesh
     tile.life.setNight(true);assert.equal(pools.visible,true)
     const m=new THREE.Matrix4()
     parkDetails[id].lamp.forEach(([x,z],i)=>{
      pools.getMatrixAt(pools.count-mesh.count+i,m)
      const head=new THREE.Vector3(0,.479,0).applyMatrix4(m)
      assert.ok(head.distanceTo(new THREE.Vector3(x,.398,z))<.005)
     })
     tile.life.setNight(false);assert.equal(pools.visible,false)
    }
   }finally{tile.dispose()}
   assert.equal(disposed.size,0)
  }
 }finally{materials.dispose()}
 assert.equal(disposed.size,Object.keys(models).length)
})

test('the overview includes all twelve courts on the York Bridge extension',()=>{
 const park=otherCourtPins.find(site=>site.id==='regents-park')!
 assert.equal(park.courts.length,12)
 const points=park.courts.flatMap(c=>c.points)
 assert.ok(points.some(([x])=>x<boroughBounds.minX))
 const {minX,minZ,maxX,maxZ}=overviewBounds
 assert.ok(points.every(([x,z])=>x>=minX&&x<=maxX&&z>=minZ&&z<=maxZ))
 const png=fs.readFileSync(path.join(dir,'map/islington-overview.png'))
 assert.equal(png.readUInt32BE(20),Math.round(png.readUInt32BE(16)*(maxZ-minZ)/(maxX-minX)))
})

test('the desktop overview preserves full resolution losslessly and phones get a smaller map',()=>{
 const png=fs.readFileSync(path.join(dir,'map/islington-overview.png'))
 const desktop=fs.readFileSync(path.join(dir,'map/islington-overview.webp'))
 const phone=fs.readFileSync(path.join(dir,'map/islington-overview-phone.webp'))
 assert.equal(desktop.toString('ascii',12,16),'VP8L')
 // Lossless WebP packs width and height minus one into two 14-bit fields.
 const dimensions=desktop.readUInt32LE(21)
 assert.equal((dimensions&0x3fff)+1,png.readUInt32BE(16))
 assert.equal(((dimensions>>>14)&0x3fff)+1,png.readUInt32BE(20))
 assert.ok(desktop.length<png.length/2)
 assert.ok(phone.length>100000&&phone.length<desktop.length&&phone.length<png.length/3)
})

test('every mapped court belongs to a listed venue or a named site, never both or neither',()=>{
 const linked=new Set(venues.flatMap(v=>courtsNearVenue(v.lat,v.lng).map(c=>c.id)))
 const named=otherCourtPins.flatMap(site=>site.courts.map(c=>c.id))
 assert.equal(new Set(named).size,named.length,'a court appears under one site only')
 for(const court of boroughCourts)assert.equal(linked.has(court.id)!==named.includes(court.id),true,`court ${court.id}`)
 for(const site of otherCourtPins){assert.equal(site.courts.length,site.courtIds.length,site.name);assert.ok(Number.isFinite(site.x)&&site.name.length>2)}
})

test('the Courts list holds every venue and site, split by the real boundary',()=>{
 const {islington,nearby}=watchableCourts(venues)
 assert.equal(islington.length+nearby.length,venues.length+otherCourtPins.length)
 assert.ok(islington.some(c=>c.id==='highbury-fields'));assert.ok(nearby.some(c=>c.id==='coolhurst'));assert.ok(nearby.some(c=>c.id==='finsbury-park'))
 assert.equal(islington.some(c=>c.id==='finsbury-park'),false)
 assert.deepEqual(nearby.map(c=>c.name),[...nearby.map(c=>c.name)].sort((a,b)=>a.localeCompare(b)))
})

test('map labels placed by transform opt out of the global button transition',()=>{
 const rule=fs.readFileSync('src/scene/TownMap.css','utf8').match(/\.court-site\{[^}]*\}/)![0]
 assert.match(rule,/transition:none/)
})

test('every court drawn on the map can be picked, across its whole enclosure and nowhere else',()=>{
 const pick=courtPicker(venues)
 for(const court of boroughCourts){
  assert.equal(pick(court.x,court.z)?.courtId,court.id,`court ${court.id}`)
  const {ow,od}=boroughCourtDimensions(court),half=[ow*.05*.9,od*.05*.9]
  for(const [sx,sz] of [[1,1],[1,-1],[-1,1],[-1,-1]]){
   const lx=sx*half[0],lz=sz*half[1],c=Math.cos(court.rotation),s=Math.sin(court.rotation)
   assert.ok(pick(court.x+lx*c+lz*s,court.z-lx*s+lz*c),`corner of court ${court.id}`)
  }
 }
 const site=otherCourtPins.find(s=>s.id==='parliament-hill')!
 assert.deepEqual(pick(site.courts[0].x,site.courts[0].z),{id:'parliament-hill',name:site.name,courtId:site.courts[0].id,view:5})
 assert.equal(pick(boroughBounds.minX,boroughBounds.minZ),null)
})

test('side-by-side courts share continuous run-off with no fences crossing the playing lines',()=>{
 const materials=createBoroughMaterials(),courts=createBoroughCourts(materials,()=>{},venues)
 const matrix=new THREE.Matrix4(),tips:THREE.Vector3[]=[],joins:THREE.Line3[]=[]
 const fences=courts.root.children.filter(o=>o.name==='Mapped court fence') as THREE.Mesh<THREE.PlaneGeometry>[]
 const aprons=courts.root.children.filter(o=>o instanceof THREE.InstancedMesh&&o.geometry.hasAttribute('apronLeft')) as THREE.InstancedMesh[]
 let disposed=0
 try{
  for(const panel of fences){
   const half=panel.geometry.parameters.width/2
   for(const x of [-half,half])tips.push(new THREE.Vector3(x,0,0).applyMatrix4(panel.matrix).setY(0))
  }
  const meets=(a:THREE.Vector3,b:THREE.Vector3)=>a.distanceTo(b)<.001 // 1 cm
  assert.ok(tips.every((a,i)=>tips.some((b,j)=>i!==j&&meets(a,b))),'all screen ends meet')
  for(const court of boroughCourts){
   const {w,d}=boroughCourtDimensions(court)
   const local=new THREE.Matrix4().makeRotationY(court.rotation).setPosition(court.x,0,court.z).invert()
   const half=new THREE.Vector3(w*.05+.05,1,d*.05+.05)
   const lines=new THREE.Box3(half.clone().negate(),half)
   for(let i=0;i<tips.length;i+=2){
    const a=tips[i].clone().applyMatrix4(local),b=tips[i+1].clone().applyMatrix4(local)
    assert.ok(!lines.intersectsTriangle(new THREE.Triangle(a,b,a.clone().setY(.24))),String(court.id))
   }
  }
  for(const mesh of aprons){
   mesh.geometry.addEventListener('dispose',()=>disposed++)
   for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix)
    for(const name of ['apronLeft','apronRight']){
     const edge=mesh.geometry.getAttribute(name)
     const a=new THREE.Vector3(edge.getX(i),0,edge.getY(i)).applyMatrix4(matrix).setY(0)
     const b=new THREE.Vector3(edge.getZ(i),0,edge.getW(i)).applyMatrix4(matrix).setY(0)
     assert.ok(tips.some(t=>meets(t,a))&&tips.some(t=>meets(t,b)),'paint reaches end screens')
     joins.push(new THREE.Line3(a,b))
    }
   }
  }
  assert.equal(joins.length,boroughCourts.length*2)
  const shared=joins.filter(({start:a,end:b},i)=>joins.some(({start:c,end:d},j)=>
   i!==j&&((meets(a,c)&&meets(b,d))||(meets(a,d)&&meets(b,c)))))
  assert.equal(shared.length,54*2,'both edges coincide on each shared strip')
 }finally{courts.dispose();materials.dispose()}
 assert.equal(disposed,2,'lit and unlit apron buffers released')
})

test('both players rally behind each mapped baseline and inside the end fence',()=>{
 const materials=createBoroughMaterials(),courts=createBoroughCourts(materials,()=>{},venues)
 try{
  const matches=boroughCourts.flatMap(c=>{
   const {w,d,od}=boroughCourtDimensions(c)
   if(!(w>7&&w<20&&d>16&&d<34))return []
   const local=new THREE.Matrix4().makeRotationY(c.rotation).setPosition(c.x,0,c.z)
    .scale(new THREE.Vector3(.1,.1,.1)).invert()
   return [{id:c.id,lit:c.lit,d,od,local}]
  })
  let shoes!:THREE.InstancedMesh,balls!:THREE.InstancedMesh
  courts.root.traverse(n=>{
   if(!(n instanceof THREE.InstancedMesh))return
   if(n.geometry.name==='Court shoe')shoes=n
   if(n.geometry instanceof THREE.IcosahedronGeometry&&n.count===matches.length)balls=n
  })
  assert.equal(shoes.count,4*matches.length)
  shoes.geometry.computeBoundingBox()
  const matrix=new THREE.Matrix4(),box=new THREE.Box3()
  for(let step=0;step<24;step++){
   matches.forEach(({id,d,od,local},i)=>{
    for(let j=0;j<4;j++){
     shoes.getMatrixAt(i*4+j,matrix)
     box.copy(shoes.geometry.boundingBox!).applyMatrix4(matrix.premultiply(local))
     const [near,far]=j<2?[-box.max.z,-box.min.z]:[box.min.z,box.max.z]
     assert.ok(near>d/2+.2 && far<od/2-.35,`court ${id}, foot ${j}, step ${step}`)
    }
   })
   courts.animate(.18,true,false)
  }
  // The map is paused while Mini tennis takes over a single court.
  const camera=new THREE.OrthographicCamera(),paused=shoes.instanceMatrix.array.slice()
  const lit=matches.find(m=>m.lit)!,unlit=matches.find(m=>!m.lit)!
  for(const [playing,night] of [[lit,true],[lit,false],[unlit,false],[unlit,true],[undefined,true],[undefined,false]] as const){
   courts.setView(camera,50,390,playing?.id)
   courts.setNight(night)
   matches.forEach((match,i)=>{
    const visible=match!==playing&&(!night||match.lit)
    balls.getMatrixAt(i,matrix)
    assert.equal(matrix.determinant()!==0,visible,`ball at court ${match.id}`)
    for(let j=0;j<4;j++){
     shoes.getMatrixAt(i*4+j,matrix)
     assert.equal(matrix.determinant()!==0,visible,`foot ${j} at court ${match.id}`)
    }
   })
  }
  assert.deepEqual(shoes.instanceMatrix.array,paused,'resume the exact frame on closing Mini tennis')
 }finally{courts.dispose();materials.dispose()}
})

test('single-sided dormer glazing, bars and louvres face the street',()=>{
 const {dormerGlass,dormerBars,dormerVents}=furnitureParts
 for(const {positions,indices} of [dormerGlass,dormerBars,dormerVents]){
  for(let i=0;i<indices.length;i+=3){
   const [a,b,c]=indices.slice(i,i+3).map(k=>new THREE.Vector3().fromArray(positions,k*3))
   assert.ok(THREE.Triangle.getNormal(a,b,c,new THREE.Vector3()).z>.99)
  }
 }
})

test('the spare racquet rests on its rim without moving the strings relative to the frame',()=>{
 const {racquetHoop,racquetCord,parkHoop,parkCord}=furnitureParts
 const flat=[...racquetHoop.positions,...racquetCord.positions]
 const leaning=[...parkHoop.positions,...parkCord.positions]
 assert.equal(racquetHoop.positions.length,parkHoop.positions.length)
 assert.equal(flat.length,leaning.length)
 assert.equal(Math.min(...parkHoop.positions.filter((_,i)=>i%3===1)),0)
 // Both sets of vertices are independently rounded to millimetres on export.
 const distance=(p:number[],i:number,j:number)=>Math.hypot(p[i]-p[j],p[i+1]-p[j+1],p[i+2]-p[j+2])
 for(let i=0;i<racquetHoop.positions.length;i+=3)for(let j=racquetHoop.positions.length;j<flat.length;j+=3){
  assert.ok(Math.abs(distance(flat,i,j)-distance(leaning,i,j))<=3,'strings and hoop share a single rigid transform')
 }
})

test('all mapped surfaces follow their source centres and only recorded floodlights illuminate them',()=>{
 const materials=createBoroughMaterials(),courts=createBoroughCourts(materials,()=>{},venues)
 const batches=courts.root.children.filter(o=>o instanceof THREE.InstancedMesh) as THREE.InstancedMesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>[]
 const camera=new THREE.OrthographicCamera(),matrix=new THREE.Matrix4()
 const lines=batches.filter(m=>m.material.customProgramCacheKey()==='borough-court-line-v1')
 const lit=boroughCourts.filter(c=>c.lit)
 const furniture=batches.filter(m=>!(m.geometry instanceof THREE.BoxGeometry))
 const bench=furniture.find(m=>m.geometry===materials.bench.geometry)!
 const kit=furniture.find(m=>m.geometry.name==='Mapped courtside kit')!
 const gates=furniture.find(m=>m.geometry.name==='Park court gates')!
 const fences=courts.root.children.filter(o=>o.name==='Mapped court fence') as THREE.Mesh<THREE.PlaneGeometry,THREE.MeshStandardMaterial>[]
 const screens=fences.filter(m=>m.material.name==='Mapped court windbreak')
 const posts=furniture.find(m=>m.geometry.name==='Mapped net post')!
 const glow=furniture.find(m=>m.name==='Mapped court lamp glow')!
 const tapes=courts.root.children.filter(o=>o.name==='Mapped court net tape') as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>[]
 const straps=batches.filter(m=>tapes.some(t=>t.material===m.material))
 const nets=courts.root.children.filter(o=>o instanceof THREE.Mesh&&o.material===materials.finishes.net)
 let disposed=0,screenDisposals=0
 try{
  assert.equal(lines.length,2)
  assert.equal(furniture.length,7,'one borough batch each for benches, kit, gates, posts, housings, lenses and glow')
  assert.ok(screens.length>0&&screens.length<fences.length)
  assert.equal(new Set(screens.map(m=>m.material)).size,1,'end panels share their finish')
  assert.equal(new Set(fences.map(m=>m.material.alphaMap)).size,1,'all panels reuse the same wire texture')
  screens[0].material.addEventListener('dispose',()=>screenDisposals++)
  assert.equal(posts.count,boroughCourts.length*2)
  const postVertices=posts.geometry.getAttribute('position')
  assert.ok(postVertices.count<=164*3,'the tension cable and crank retain the original post budget')
  assert.equal(posts.geometry.getAttribute('color').count,postVertices.count)
  for(let i=0;i<postVertices.count;i++){
   assert.ok(Math.abs(postVertices.getX(i))<=.0921 && postVertices.getY(i)<=1.1101)
   assert.ok(postVertices.getZ(i)>=-.1901 && postVertices.getZ(i)<=.0921,'within the original crank clearance')
  }
  assert.equal(tapes.length,boroughCourts.length)
  assert.equal(nets.length,boroughCourts.length)
  const view=new THREE.OrthographicCamera(-10,10)
  courts.setView(view,5,400)
  assert.ok(tapes.every(m=>m.scale.z>.01&&m.scale.z<.015),'tape stays legible at a pixel per 10 cm')
  courts.setView(view,5,100)
  assert.ok(tapes.every(m=>m.scale.z===.018),'cap the width at street zoom')
  courts.setView(view,50,1024)
  assert.ok(tapes.every(m=>m.scale.z===.004),'retain the real tape depth close up')
  assert.equal(straps.reduce((n,m)=>n+m.count,0),boroughCourts.length)
  const details=[posts,...lines,...straps].map(mesh=>({mesh,count:mesh.count,data:mesh.instanceMatrix.array.slice()}))
  for(const i of [0,0,Math.floor(boroughCourts.length/2),boroughCourts.length-1]){
   courts.setView(camera,50,1024,boroughCourts[i].id)
   assert.equal(posts.count,boroughCourts.length*2-2)
   assert.equal(lines.reduce((n,m)=>n+m.count,0),11*(boroughCourts.length-1))
   assert.deepEqual(nets.filter(n=>!n.visible).map(n=>n.id),[nets[i].id])
   assert.deepEqual(tapes.filter(n=>!n.visible).map(n=>n.id),[tapes[i].id])
   assert.equal(straps.reduce((n,m)=>n+m.count,0),boroughCourts.length-1)
   for(const mesh of straps)for(let j=0;j<mesh.count;j++){
    mesh.getMatrixAt(j,matrix)
    assert.ok(Math.hypot(matrix.elements[12]-boroughCourts[i].x,matrix.elements[14]-boroughCourts[i].z)>.001,'no second strap under the active game')
   }
  }
  courts.setView(camera,50,1024)
  assert.ok([...tapes,...nets].every(m=>m.visible))
  for(const {mesh,count,data} of details){
   assert.equal(mesh.count,count)
   assert.deepEqual(mesh.instanceMatrix.array,data)
  }
  assert.equal(glow.visible,false)
  const masts=furniture.find(m=>m!==glow&&m.count===lit.length*4)!
  const poles:THREE.Vector3[]=[]
  for(let i=0;i<masts.count;i++){
   masts.getMatrixAt(i,matrix)
   const pole=new THREE.Vector3().setFromMatrixPosition(matrix)
   assert.ok(poles.every(p=>p.distanceTo(pole)>.05),'paired floodlights are at least half a metre apart')
   poles.push(pole)
  }
  for(const mesh of furniture){
   mesh.geometry.addEventListener('dispose',()=>disposed++)
   assert.ok(Array.from(mesh.geometry.getAttribute('normal').array).every(Number.isFinite))
   if(mesh!==bench&&mesh!==kit&&mesh!==posts&&mesh!==gates)assert.equal(mesh.count,lit.length*4)
  }
  assert.ok(bench.count>0)
  assert.equal(kit.count,bench.count)
  const seat=bench.geometry.getAttribute('position')
  assert.ok(seat.count<=220*3,'the shared bench includes its brasswork in the original budget')
  assert.equal(bench.geometry.getAttribute('color').count,seat.count)
  const positions=kit.geometry.getAttribute('position'),accessory=new THREE.Matrix4()
  assert.ok(positions.count<=300*3,'bounded triangle count per kit')
  assert.equal(kit.geometry.getAttribute('color').count,positions.count)
  for(const vertices of [seat,positions])for(let i=0;i<vertices.count;i++){
   assert.ok(Math.hypot(vertices.getX(i),vertices.getZ(i))<=1.02,'inside the checked bench footprint')
  }
  kit.geometry.computeBoundingBox()
  const pick=courtPicker(venues)
  const publicIds=new Set(venues.filter(v=>v.access==='public').flatMap(v=>courtsNearVenue(v.lat,v.lng).map(c=>c.id)))
  const waiting:THREE.InstancedMesh[]=[]
  courts.root.traverse(o=>{if(o instanceof THREE.InstancedMesh&&o.geometry.name==='Courtside figure')waiting.push(o)})
  assert.equal(waiting.length,1,'all waiting players share one body mesh')
  const publicSeats=new Map<number,THREE.Matrix4>()
  for(let i=0;i<bench.count;i++){
   bench.getMatrixAt(i,matrix)
   // A bench faces -X, 1.4 m beyond the sideline. Look just inside its own fence.
   const inside=new THREE.Vector3(-1.6,0,0).applyMatrix4(matrix)
   const hit=pick(inside.x,inside.z)
   if(hit&&publicIds.has(hit.courtId))publicSeats.set(hit.courtId,matrix.clone())
  }
  assert.ok(publicSeats.size>0)
  assert.equal(waiting[0].count,publicSeats.size)
  for(let i=0;i<waiting[0].count;i++){
   waiting[0].getMatrixAt(i,matrix)
   const inside=new THREE.Vector3(-1.6,0,0).applyMatrix4(matrix)
   const id=pick(inside.x,inside.z)!.courtId
   assert.ok(publicSeats.get(id)?.elements.every((v,j)=>Math.abs(v-matrix.elements[j])<1e-5))
   publicSeats.delete(id)
  }
  assert.equal(gates.material,kit.material)
  assert.ok(gates.geometry.getAttribute('position').count<=420*3,'bounded triangle count per gate')
  gates.geometry.computeBoundingBox()
  const frame=gates.geometry.boundingBox!
  assert.ok(frame.min.y===0&&frame.max.y<=2.4)
  assert.ok(frame.min.z>=-.13&&frame.max.z<=.4,'the latch and cap stay close to the fence')
  for(let i=0;i<gates.count;i++){
   gates.getMatrixAt(i,matrix)
   const origin=new THREE.Vector3().setFromMatrixPosition(matrix)
   const hit=pick(origin.x,origin.z)!
   assert.ok(publicIds.delete(hit.courtId),'one gate per public court')
   const c=boroughCourts.find(c=>c.id===hit.courtId)!
   const local=origin.sub(new THREE.Vector3(c.x,0,c.z)).applyAxisAngle(new THREE.Vector3(0,1,0),-c.rotation).multiplyScalar(10)
   const {ow,od}=boroughCourtDimensions(c),pitch=od/Math.ceil(od/3.6)
   assert.ok(Math.abs(Math.abs(local.x)-ow/2)<.0003&&Math.abs(local.y-.15)<1e-6)
   const centre=(local.z+od/2)/pitch
   assert.ok(Math.abs(centre%1-.5)<.0003&&Math.max(-frame.min.x,frame.max.x)<pitch/2,'between two uprights')
   const landing=new THREE.Vector3(0,0,1.08).applyMatrix4(matrix)
   assert.equal(pick(landing.x,landing.z),null,'latch faces out to clear space')
  }
  assert.equal(publicIds.size,0,'all current public sites have room for their gates')
  for(let i=0;i<bench.count;i++){
   bench.getMatrixAt(i,matrix)
   kit.getMatrixAt(i,accessory)
   assert.ok(accessory.equals(matrix),'seat and kit share position and orientation')
   assert.ok(Math.abs(kit.geometry.boundingBox!.clone().applyMatrix4(accessory).min.y)<1e-6,'flags meet the ground')
   assert.equal(pick(matrix.elements[12],matrix.elements[14]),null,'no seat in a neighbouring enclosure')
  }
  const layers=batches.filter(m=>m.material.customProgramCacheKey().startsWith('club-surface-')&&m.count!==boroughCourts.length)
  const painted=layers.filter(m=>m.material.customProgramCacheKey().startsWith('club-surface-synthetic-'))
  assert.equal(new Set(painted.map(m=>m.material.customProgramCacheKey())).size,4,'separate paint and apron for daylight and floodlights')
  for(const {material} of painted){
   const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader,uniforms:{} as Record<string,{value:unknown}>}
   material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as THREE.WebGLRenderer)
   assert.equal(shader.uniforms.courtAggregate.value,materials.finishes.hardCourt.map)
   assert.match(shader.fragmentShader,/float baseline =/,'retains the scanned surface wear')
   assert.equal(shader.fragmentShader.includes('vec2 lightOffset'),material.customProgramCacheKey().includes('floodlight'))
  }
  const seen=new Map<number,number>()
  courts.setNight(true)
  assert.equal(glow.visible,true)
  for(const [i,c] of boroughCourts.entries()){
   const {emissive,emissiveIntensity}=tapes[i].material
   assert.equal(emissiveIntensity>0&&emissive.getHex()!==0,c.lit)
   for(const side of [-1,1]){
    posts.getMatrixAt(2*i+(side===1?1:0),matrix)
    const cable=new THREE.Vector3(0,1.06,0).applyMatrix4(matrix)
    assert.ok(cable.distanceTo(new THREE.Vector3(side*.5,0,0).applyMatrix4(tapes[i].matrix))<.00005,'tape meets the post')
    assert.ok(cable.distanceTo(new THREE.Vector3(side*.5,.5,0).applyMatrix4(nets[i].matrix))<.00005,'net meets the post')
   }
  }
  for(const mesh of layers){
   for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix)
    const c=boroughCourts.find(c=>Math.hypot(matrix.elements[12]-c.x,matrix.elements[14]-c.z)<.00002)!
    assert.ok(c)
    assert.equal(mesh.material.emissiveIntensity>0&&mesh.material.emissive.getHex()!==0,c.lit)
    seen.set(c.id,(seen.get(c.id)??0)+1)
   }
  }
  for(const c of boroughCourts)assert.equal(seen.get(c.id),2,'one playing area and one surround')
  assert.equal(lines.find(m=>m.material.emissiveIntensity>.1)?.count,lit.length*11)
  courts.setNight(false)
  assert.equal(glow.visible,false)
  for(const m of [...lines,...layers,...tapes])assert.ok(m.material.emissiveIntensity===0||m.material.emissive.getHex()===0)
  for(const zoom of [2,30]){
   courts.setView(camera,zoom,390)
   for(const m of [...lines,...furniture])assert.equal(m.visible,zoom===30&&m!==glow)
   courts.setNight(true)
   assert.equal(glow.visible,zoom===30)
   courts.setNight(false)
  }
  courts.setNight(true)
  courts.setView(camera,2,390)
  assert.equal(glow.visible,false)
 }finally{courts.dispose();materials.dispose()}
 assert.equal(disposed,7,'shared furniture is released once')
 assert.equal(screenDisposals,1,'shared end panel finish is released once')
})

test('permanent courtside forks are capped and other trees gain limbs only at street zoom',()=>{
 const venue=venues.find(v=>v.id==='tufnell-park')!
 const [court]=courtsNearVenue(venue.lat,venue.lng)
 const materials=createBoroughMaterials()
 materials.stem.computeBoundingBox()
 const stemBounds=materials.stem.boundingBox!
 assert.equal(stemBounds.min.y,-.5)
 assert.equal(stemBounds.max.y,.5)
 assert.ok(stemBounds.min.z< -3,'a visible fork extends out from the central stem')
 assert.ok(stemBounds.max.x>2,'a second fork branches out in another direction')
 assert.ok(materials.stem.getAttribute('position').count<=36*3,'retain the shared stem triangle budget')
 const trunkCount=(distance:number)=>{
  const trees=Array.from({length:40},(_,id)=>({id,points:[[court.x+distance,court.z+id*.01]]}))
  const tile=createBoroughTile({buildings:[],roads:[],parks:[],trees,railways:[],water:[]},materials)
  try{
   const [trunks,limbs]=tile.root.children.filter(m=>m instanceof THREE.InstancedMesh&&m.material===materials.trunk) as THREE.InstancedMesh[]
   assert.equal(trunks.geometry,materials.stem)
   assert.equal(limbs.geometry,materials.stem)
   assert.equal(limbs.count,distance===3?8*2:40*2)
   tile.setFineDetail(false);assert.ok(trunks.visible&&!limbs.visible)
   tile.setFineDetail(true);assert.ok(limbs.visible)
   return trunks.count
  }finally{tile.dispose()}
 }
 try{
  assert.equal(trunkCount(3),40+32*3)
  assert.equal(trunkCount(12),40)
 }finally{materials.dispose()}
})

test('beside a rotated fence, prune the tree without moving its surveyed base',()=>{
 const court=boroughCourts.find(c=>c.id===1423690318)!
 const {ow}=boroughCourtDimensions(court),materials=createBoroughMaterials()
 const sizeAt=(gap:number)=>{
  const x=court.x+Math.cos(court.rotation)*(ow/20+gap)
  const z=court.z-Math.sin(court.rotation)*(ow/20+gap)
  const tile=createBoroughTile({buildings:[],roads:[],parks:[],trees:[{id:1,points:[[x,z]]}],railways:[],water:[]},materials)
  try{
   const trunks=tile.root.children.find(m=>m instanceof THREE.InstancedMesh&&m.material===materials.trunk) as THREE.InstancedMesh
   const matrix=new THREE.Matrix4()
   trunks.getMatrixAt(0,matrix)
   const base=new THREE.Vector3().setFromMatrixPosition(matrix)
   assert.ok(Math.hypot(base.x-x,base.z-z)<.00002)
   return new THREE.Vector3().setFromMatrixScale(matrix).y
  }finally{tile.dispose()}
 }
 try{
  assert.ok(sizeAt(.08)<sizeAt(1.8))
  assert.equal(sizeAt(1.8),sizeAt(2.2))
 }finally{materials.dispose()}
})

test('court lines hold a pixel when close, stop growing further out, and go when a court is tiny',()=>{
 assert.ok(Math.abs(courtLineWidth(.02)-.022)<1e-9,'about one pixel at rally zoom')
 assert.equal(courtLineWidth(.5),.05,'never thick enough to fill a court')
 assert.ok(courtLineWidth(.005)<.008,'real width wins once the line is wider than a pixel');assert.equal(courtLinesVisible(2),false);assert.equal(courtLinesVisible(6),true)
})

