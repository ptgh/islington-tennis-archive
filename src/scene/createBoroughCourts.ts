import * as THREE from 'three'
import { boroughCourts, boroughCourtDimensions } from './boroughGeometry.ts'
import { createClubSurfaces, cloneCourtFinish, courtFenceGeometry, townCourtSurface } from './clubSurfaces.ts'
import { courtBenchFits, createMapFloodlight } from './mapFurniture.ts'
import { createCourtNetGeometries } from './courtNet.ts'
import { createTownLife } from './createTownLife.ts'
import type { BoroughMaterials } from './createBoroughTile.ts'

/** A real court line is thinner than a pixel at every map zoom, so it breaks into dots.
 * Hold about one screen pixel, up to a width that still reads as a line on the court. */
const COURT_LINE_PIXELS=1.1,COURT_LINE_MAX_WIDTH=.05,COURT_LINE_MIN_ZOOM=3.2
export const courtLineWidth=(worldPerPixel:number)=>Math.min(worldPerPixel*COURT_LINE_PIXELS,COURT_LINE_MAX_WIDTH)
/** Below this the court is a few pixels across and reads best as plain colour. */
export const courtLinesVisible=(zoom:number)=>zoom>=COURT_LINE_MIN_ZOOM

/** Real court dimensions/orientations. Indoor courts remain inside their mapped halls. */
export function createBoroughCourts(materials:BoroughMaterials,invalidate:()=>void) {
 const root=new THREE.Group();root.name='Islington mapped tennis courts'
 const surfaces=createClubSurfaces(materials.finishes.hardCourt,invalidate)
 const outer=cloneCourtFinish(surfaces.synthetic);outer.color.set('#42787a')
 // Keep the source surface and shared wear textures. Only the hard-court
 // illustration takes the blue paint, with a green run-off at every site.
 surfaces.synthetic.color.multiply(new THREE.Color(.45,1.8,3.6))
 outer.color.multiply(new THREE.Color(.45,1.35,.65))
 const {housing,lens}=createMapFloodlight()
 const seats:THREE.Matrix4[]=[],masts:THREE.Matrix4[]=[]
 const lamp=new THREE.MeshStandardMaterial({color:'#e0dfcc',emissive:'#fff3ca',emissiveIntensity:0})
 const line=materials.white.clone(),lineWidth={value:.008}
 line.emissive.copy(line.color)
 line.emissiveIntensity=0
 line.onBeforeCompile=shader=>{
  shader.uniforms.courtLineWidth=lineWidth
  // Each line is a unit box scaled by its instance: widen only its narrow horizontal axis.
  shader.vertexShader='uniform float courtLineWidth;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   float lineX=length(instanceMatrix[0].xyz),lineZ=length(instanceMatrix[2].xyz);
   if(lineX<lineZ)transformed.x*=max(1.0,courtLineWidth/lineX);else transformed.z*=max(1.0,courtLineWidth/lineZ);`)
 }
 line.customProgramCacheKey=()=>'borough-court-line-v1'
 const litLine=cloneCourtFinish(line)
 // Four soft pools in court UVs, shared by every lit court of a given finish.
 // Preserve the original wear shader and cache key for each surface type.
 const floodlit=new Map<THREE.MeshStandardMaterial,THREE.MeshStandardMaterial>()
 function withLights(base:THREE.MeshStandardMaterial){
  const cached=floodlit.get(base)
  if(cached)return cached
  const finish=cloneCourtFinish(base)
  finish.emissive.set(base===outer?'#428d77':base===surfaces.synthetic?'#548db7':base.color)
  finish.emissiveIntensity=0
  const previous=finish.onBeforeCompile
  finish.onBeforeCompile=(shader,renderer)=>{
   previous.call(finish,shader,renderer)
   shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
    #include <emissivemap_fragment>
    vec2 lightOffset = (abs(courtUv - 0.5) - vec2(0.27, 0.30)) * vec2(2.7, 4.1);
    totalEmissiveRadiance *= 0.36 + 0.64 * exp(-dot(lightOffset, lightOffset));`)
  }
  finish.customProgramCacheKey=()=>base.customProgramCacheKey()+'-floodlight-v1'
  floodlit.set(base,finish)
  return finish
 }
 const detailMeshes:THREE.InstancedMesh[]=[]
 const courtNets=createCourtNetGeometries(1.07,.045),owned:THREE.BufferGeometry[]=[courtNets.net,courtNets.tape,housing,lens]
 const fenceEdges:{a:THREE.Vector3;b:THREE.Vector3}[]=[]
 const animated:Parameters<typeof createTownLife>[0]=[]
 const batches=new Map<THREE.Material,THREE.Matrix4[]>(),transform=new THREE.Object3D()
 function part(g:THREE.Group,material:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number){
  transform.position.set(x,y,z);transform.scale.set(w,h,d);transform.rotation.set(0,0,0);transform.updateMatrix()
  const matrix=g.matrixWorld.clone().multiply(transform.matrix),list=batches.get(material)??[]
  list.push(matrix);batches.set(material,list)
 }
 for(const c of boroughCourts){
  const g=new THREE.Group();g.position.set(c.x,0,c.z);g.rotation.y=c.rotation;g.scale.setScalar(.1);g.updateMatrixWorld(true)
  const {w,d,ow,od}=boroughCourtDimensions(c)
  const playing=surfaces[townCourtSurface(c.surface)],paint=c.lit?litLine:line
  part(g,surfaces.concrete,0,.06,0,ow+.28,.08,od+.28)
  part(g,c.lit?withLights(outer):outer,0,.12,0,ow,.04,od)
  part(g,c.lit?withLights(playing):playing,0,.15,0,w,.02,d)
  for(const side of [-1,1]){
   part(g,paint,side*w/2,.19,0,.08,.012,d)
   part(g,paint,side*w*.375,.19,0,.08,.012,d)
   part(g,paint,0,.19,side*d/2,w,.012,.10)
   part(g,paint,0,.19,side*(d/2-.10),.08,.012,.20)
   part(g,paint,0,.19,side*d*.27,w*.75,.012,.08)
   part(g,surfaces.steel,side*w*.57,.685,0,.08,1.07,.08)
   for(const along of [false,true]){
    const a=new THREE.Vector3(along?side*ow/2:-ow/2,0,along?-od/2:side*od/2).applyMatrix4(g.matrixWorld),b=new THREE.Vector3(along?side*ow/2:ow/2,0,along?od/2:side*od/2).applyMatrix4(g.matrixWorld)
    if(fenceEdges.some(edge=>(edge.a.distanceTo(a)<.02&&edge.b.distanceTo(b)<.02)||(edge.a.distanceTo(b)<.02&&edge.b.distanceTo(a)<.02)))continue
    fenceEdges.push({a,b})
    const width=along?od:ow,fg=courtFenceGeometry(width,2.4);owned.push(fg)
    const fence=new THREE.Mesh(fg,surfaces.fence);fence.name='Mapped court fence';fence.position.set(along?side*ow/2:0,1.35,along?0:side*od/2);fence.rotation.y=along?Math.PI/2:0;fence.updateMatrix();fence.applyMatrix4(g.matrixWorld);fence.receiveShadow=true;root.add(fence)
    for(let at=-width/2;at<=width/2+.001;at+=width/Math.ceil(width/3.6))part(g,surfaces.steel,along?side*ow/2:at,1.35,along?at:side*od/2,.055,2.4,.055)
    part(g,surfaces.steel,along?side*ow/2:0,2.55,along?0:side*od/2,along?.05:width,.05,along?width:.05)
   }
  }
  part(g,paint,0,.19,0,.08,.012,d*.54)
  const net=new THREE.Mesh(courtNets.net,materials.finishes.net);net.position.set(0,.685,0);net.scale.set(w*1.12,1.07,1);net.updateMatrix();net.applyMatrix4(g.matrixWorld);root.add(net)
  const tape=new THREE.Mesh(courtNets.tape,materials.white);tape.position.set(0,1.22,0);tape.scale.set(w*1.12,.045,.04);tape.updateMatrix();tape.applyMatrix4(g.matrixWorld);root.add(tape)
  const strapBase=.16,strapTop=1.22-courtNets.sag
  part(g,materials.white,0,(strapBase+strapTop)/2,0,.045,strapTop-strapBase,.065)
  // Both models face local -X. Turn them towards the net on the left.
  for(const side of [1,-1]){
   const seat=new THREE.Matrix4().makeRotationY(side===1?0:Math.PI)
    .setPosition(side*(ow/2+1.4),0,0).premultiply(g.matrixWorld)
   const x=seat.elements[12],z=seat.elements[14]
   if(!courtBenchFits(x,z)||seats.some(m=>Math.hypot(m.elements[12]-x,m.elements[14]-z)<.205))continue
   seats.push(seat)
   break
  }
  if(c.lit)for(const side of [-1,1])for(const end of [-1,1]){
   masts.push(new THREE.Matrix4().makeRotationY(side===1?0:Math.PI)
    .setPosition(side*(ow/2+.45),0,end*(od/2-.7)).premultiply(g.matrixWorld))
  }
  if(w>7&&w<20&&d>16&&d<34)animated.push({center:new THREE.Vector3(c.x,0,c.z),rotation:c.rotation,scale:.1,halfLength:d*.5*.9,groundY:.016,nightPlayable:c.lit})
 }
 function batch(geometry:THREE.BufferGeometry,material:THREE.Material,matrices:THREE.Matrix4[]){
  if(!matrices.length)return
  const mesh=new THREE.InstancedMesh(geometry,material,matrices.length)
  matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix))
  mesh.receiveShadow=true;mesh.castShadow=material===materials.bench.material||material===surfaces.steel
  mesh.computeBoundingSphere();root.add(mesh)
  if(material===line||material===litLine||geometry!==materials.box)detailMeshes.push(mesh)
 }
 for(const [material,matrices] of batches)batch(materials.box,material,matrices)
 batch(materials.bench.geometry,materials.bench.material,seats)
 batch(housing,surfaces.steel,masts)
 batch(lens,lamp,masts)
 const life=createTownLife(animated,[],()=>new THREE.Vector3(),[],false);root.add(life.root)
 return {root,setView(camera:THREE.OrthographicCamera,zoom:number,cssWidth:number){lineWidth.value=courtLineWidth((camera.right-camera.left)/zoom/cssWidth);for(const mesh of detailMeshes)mesh.visible=courtLinesVisible(zoom)},setNight(value:boolean){
  life.setNight(value);lamp.emissiveIntensity=value?2:0
  line.emissiveIntensity=value?.045:0
  litLine.emissiveIntensity=value?.5:0
  for(const [base,finish] of floodlit)finish.emissiveIntensity=value?(base===outer?.25:.44):0
 },setActivity:life.setActivity,animate:life.animate,dispose(){
  owned.forEach(g=>g.dispose());line.dispose();litLine.dispose();outer.dispose();lamp.dispose()
  floodlit.forEach(f=>f.dispose());surfaces.dispose()
  const geometries=new Set<THREE.BufferGeometry>(),mats=new Set<THREE.Material>()
  life.root.traverse(o=>{if(o instanceof THREE.Mesh){geometries.add(o.geometry);(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>mats.add(m))}})
  geometries.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());root.traverse(o=>{if(o instanceof THREE.InstancedMesh)o.dispose()})
 }}
}
