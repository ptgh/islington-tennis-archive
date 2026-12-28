import * as THREE from 'three'
import { boroughCourts, boroughCourtDimensions, courtsNearVenue } from './boroughGeometry.ts'
import { createClubSurfaces, cloneCourtFinish, courtFenceGeometry, townCourtSurface } from './clubSurfaces.ts'
import { courtBenchFits, createMapCourtKit, createMapFloodlight, createMapNetPost, createParkGate } from './mapFurniture.ts'
import { createCourtNetGeometries } from './courtNet.ts'
import { createTownLife, type RallyCourt } from './createTownLife.ts'
import type { BoroughMaterials } from './createBoroughTile.ts'
import type { MapVenue } from './types.ts'

/** A real court line is thinner than a pixel at every map zoom, so it breaks into dots.
 * Hold about one screen pixel, up to a width that still reads as a line on the court. */
const COURT_LINE_PIXELS=1.1,COURT_LINE_MAX_WIDTH=.05,COURT_LINE_MIN_ZOOM=3.2
export const courtLineWidth=(worldPerPixel:number)=>Math.min(worldPerPixel*COURT_LINE_PIXELS,COURT_LINE_MAX_WIDTH)
/** Below this the court is a few pixels across and reads best as plain colour. */
export const courtLinesVisible=(zoom:number)=>zoom>=COURT_LINE_MIN_ZOOM

// Where parallel courts share run-off, meet at the midpoint of each pair
// of facing corners. Keep the surveyed playing lines and outer edges fixed.
function courtSide(court:typeof boroughCourts[number],side:number){
 const {ow,od}=boroughCourtDimensions(court)
 const start=new THREE.Vector3(side*ow/2,0,-od/2),end=new THREE.Vector3(side*ow/2,0,od/2)
 const sin=Math.sin(court.rotation),cos=Math.cos(court.rotation)
 let lampOffset=.45
 for(const other of boroughCourts){
  if(other===court)continue
  const dx=(other.x-court.x)*10,dz=(other.z-court.z)*10
  const x=dx*cos-dz*sin,z=dx*sin+dz*cos
  if(side*x<=0||Math.abs(z)>3)continue
  const {ow:width,od:depth}=boroughCourtDimensions(other)
  const angle=other.rotation-court.rotation,alignment=Math.cos(angle),skew=Math.sin(angle)
  if(Math.abs(alignment)<.9998)continue
  if(Math.hypot(dx,dz)>=(ow+width)/2||Math.max(Math.abs(z),Math.abs(x*skew+z*alignment))>.5){
   // Distinct fences can be too close for two lamps outside. Tuck the
   // poles just inside where a pair would intersect, as at Finsbury Park.
   const gap=Math.abs(x)-(ow+width*Math.abs(alignment)+depth*Math.abs(skew))/2
   lampOffset=Math.min(lampOffset,gap<.8?-.18:(gap-.45)/2)
   continue
  }
  // The source can trace the next court in the opposite direction.
  const sign=Math.sign(alignment),across=-sign*side*width/2
  for(const point of [start,end]){
   const along=sign*Math.sign(point.z)*depth/2
   point.x=(point.x+x+across*alignment+along*skew)/2
   point.z=(point.z+z+along*alignment-across*skew)/2
  }
  return {start,end,shared:true,lampOffset:-.26}
 }
 return {start,end,shared:false,lampOffset}
}

// The downward-facing lenses disappear at steep viewing angles. Draw their
// soft spill as one depth-tested batch, using the actual Blender lens centres.
function floodlightGlow(lens:THREE.BufferGeometry,masts:THREE.Matrix4[]){
 lens.computeBoundingBox()
 const head=lens.boundingBox!.getCenter(new THREE.Vector3())
 const geometry=new THREE.PlaneGeometry(3.8,3.8)
 const material=new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,
  vertexShader:`varying vec2 offset;
   void main(){
    vec4 centre=modelViewMatrix*instanceMatrix[3];
    // Put the spill just in front of the hood, still occluded by trees and walls.
    centre.xyz+=vec3(position.xy,0.75)*length(instanceMatrix[0].xyz);
    offset=uv*2.0-1.0;
    gl_Position=projectionMatrix*centre;
   }`,
  fragmentShader:`varying vec2 offset;
   void main(){
    float r2=dot(offset,offset);
    float spill=0.105*exp(-5.0*r2)+0.60*exp(-38.0*r2);
    gl_FragColor=vec4(1.0,0.89,0.65,spill);
   }`,
 })
 const glow=new THREE.InstancedMesh(geometry,material,masts.length)
 glow.name='Mapped court lamp glow'
 const matrix=new THREE.Matrix4()
 masts.forEach((mast,i)=>glow.setMatrixAt(i,matrix.makeTranslation(head).premultiply(mast)))
 glow.visible=false
 return glow
}

// A breathable windbreak on the short ends. Shade it on the existing mesh
// so there is no second transparent plane, extra draw or change to picking.
function endFenceFinish(wire:THREE.MeshStandardMaterial) {
 const finish=wire.clone()
 finish.name='Mapped court windbreak'
 finish.customProgramCacheKey=()=>'borough-end-fence-v4'
 finish.onBeforeCompile=shader=>{
  // courtFenceGeometry tiles its UVs every eight metres along the fence.
  shader.vertexShader='varying vec3 fencePoint;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
   #include <uv_vertex>
   fencePoint=vec3(position.xy,uv.x*8.0-position.x);`)
  shader.fragmentShader='varying vec3 fencePoint;\n'+shader.fragmentShader.replace('#include <alphamap_fragment>',`
   #include <alphamap_fragment>
   float pixel=max(fwidth(fencePoint.y),0.001);
   float side=fencePoint.z-abs(fencePoint.x)-0.12;
   float edge=min(side,0.78-abs(fencePoint.y+0.15));
   float cover=smoothstep(-pixel,pixel,edge)*(1.0-smoothstep(0.13,0.42,pixel));
   float hem=1.0-smoothstep(0.05,0.05+pixel,edge);
   float fold=cos(fencePoint.x*3.6+fencePoint.y*0.8);
   vec3 canvas=vec3(0.021,0.113,0.088)*(1.0+0.06*fold-0.24*hem);
   // Light binding and brass eyelets along both hems. Filter the fittings
   // away before they become a row of flickering pixels at street scale.
   float seam=abs(abs(fencePoint.y+.15)-.716);
   float aa=max(pixel,fwidth(fencePoint.x));
   float hemStitch=(1.0-smoothstep(.014,.014+aa,seam))*(1.0-smoothstep(.05,.15,aa));
   float stud=length(vec2(fract(fencePoint.x+.5)-.5,seam));
   float eyelet=(1.0-smoothstep(.012,.012+aa,abs(stud-.031)))*(1.0-smoothstep(.025,.08,aa));
   canvas=mix(canvas,vec3(.12,.25,.18),hemStitch);
   canvas=mix(canvas,vec3(.63,.45,.19),eyelet);
   diffuseColor.rgb=mix(diffuseColor.rgb,canvas,cover);
   diffuseColor.a=mix(diffuseColor.a,0.56+0.25*hem+0.17*diffuseColor.a,cover);`)
 }
 return finish
}

// Keep the apron and playing paint distinct even under a dark surface scan.
// The shared, mipmapped aggregate is also present before the scans arrive.
function courtPaint(material:THREE.MeshStandardMaterial,aggregate:THREE.Texture,apron:boolean){
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey()
 material.onBeforeCompile=(shader,renderer)=>{
  previous.call(material,shader,renderer)
  shader.uniforms.courtAggregate={value:aggregate}
  shader.vertexShader='varying vec2 paintMetres;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
   #include <uv_vertex>
   paintMetres=(uv-.5)*10.0*vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[2].xyz));`)
  // The two green aprons meet edge to edge. An angled join needs four
  // corners rather than shifting or scaling the entire playing rectangle.
  if(apron)shader.vertexShader='attribute vec4 apronLeft,apronRight;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec4 ends=position.x<0.0?apronLeft:apronRight;
   transformed.xz=position.z<0.0?ends.xy:ends.zw;`)
  shader.fragmentShader='uniform sampler2D courtAggregate; varying vec2 paintMetres;\n'+shader.fragmentShader.replace('#include <alphamap_fragment>',`
   #include <alphamap_fragment>
   float grit=texture2D(courtAggregate,paintMetres/16.0).r-.65;
   float mottling=texture2D(courtAggregate,paintMetres/57.0).r-.65;
   diffuseColor.rgb=mix(diffuseColor.rgb,${apron?'vec3(.045,.205,.143),.62':'vec3(.068,.306,.457),.48'});
   diffuseColor.rgb*=1.0+grit*.56+mottling*.20-${apron?'edge*.15':'baseline*footfall*irregular*.10'};`)
 }
 material.customProgramCacheKey=()=>key+(apron?'-apron':'-paint')+'-v1'
}

/** Real court dimensions/orientations. Indoor courts remain inside their mapped halls. */
export function createBoroughCourts(materials:BoroughMaterials,invalidate:()=>void,venues:MapVenue[]) {
 const root=new THREE.Group();root.name='Islington mapped tennis courts'
 const surfaces=createClubSurfaces(materials.finishes.hardCourt,invalidate)
 const windbreak=endFenceFinish(surfaces.fence)
 const kit=createMapCourtKit(),kitFinish=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.86})
 const publicCourts=new Set(venues.filter(v=>v.access==='public').flatMap(v=>courtsNearVenue(v.lat,v.lng)))
 const gate=createParkGate(),gates:THREE.Matrix4[]=[]
 const outer=cloneCourtFinish(surfaces.synthetic);outer.color.set('#42787a')
 // Keep the source surface and shared wear textures. Only the hard-court
 // illustration takes the blue paint, with a green run-off at every site.
 surfaces.synthetic.color.multiply(new THREE.Color(.45,1.8,3.6))
 outer.color.multiply(new THREE.Color(.45,1.35,.65))
 courtPaint(surfaces.synthetic,materials.finishes.hardCourt.map!,false)
 courtPaint(outer,materials.finishes.hardCourt.map!,true)
 const {housing,lens}=createMapFloodlight()
 const seats:THREE.Matrix4[]=[],masts:THREE.Matrix4[]=[],posts:THREE.Matrix4[]=[]
 const post=createMapNetPost(),postFinish=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.59,metalness:.26})
 const litBinding=materials.white.clone()
 litBinding.emissive.copy(litBinding.color)
 litBinding.emissiveIntensity=0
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
 const courtDetails=new Map<number,{net:THREE.Mesh;tape:THREE.Mesh<THREE.BufferGeometry,THREE.Material>;paint:THREE.Material;firstLine:number;lineCount:number;firstPost:number;strap:number;rally?:number}>()
 const tapeHeight=.055,courtNets=createCourtNetGeometries(1.07,tapeHeight)
 const owned:THREE.BufferGeometry[]=[courtNets.net,courtNets.tape,housing,lens,post,kit,gate]
 const fenceEdges:{a:THREE.Vector3;b:THREE.Vector3}[]=[]
 const apronCorners=new Map<THREE.Material,{left:number[];right:number[]}>()
 const animated:RallyCourt[]=[]
 const batches=new Map<THREE.Material,THREE.Matrix4[]>(),transform=new THREE.Object3D()
 function part(g:THREE.Group,material:THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number,yaw=0){
  transform.position.set(x,y,z);transform.scale.set(w,h,d);transform.rotation.set(0,yaw,0);transform.updateMatrix()
  const matrix=g.matrixWorld.clone().multiply(transform.matrix),list=batches.get(material)??[]
  list.push(matrix);batches.set(material,list)
 }
 for(const c of boroughCourts){
  const g=new THREE.Group();g.position.set(c.x,0,c.z);g.rotation.y=c.rotation;g.scale.setScalar(.1);g.updateMatrixWorld(true)
  const {w,d,ow,od}=boroughCourtDimensions(c)
  let needsGate=publicCourts.has(c)
  const postOffset=w*.57,binding=c.lit?litBinding:materials.white
  const playing=surfaces[townCourtSurface(c.surface)],paint=c.lit?litLine:line
  const firstLine=batches.get(paint)?.length??0,firstPost=posts.length
  part(g,surfaces.concrete,0,.06,0,ow+.28,.08,od+.28)
  const left=courtSide(c,-1),right=courtSide(c,1),apron=c.lit?withLights(outer):outer
  const corners=apronCorners.get(apron)??{left:[],right:[]}
  for(const edge of [left,right]){
   const points=edge===left?corners.left:corners.right
   points.push(edge.start.x/ow,edge.start.z/od,edge.end.x/ow,edge.end.z/od)
  }
  apronCorners.set(apron,corners)
  part(g,apron,0,.12,0,ow,.04,od)
  part(g,c.lit?withLights(playing):playing,0,.15,0,w,.02,d)
  for(const side of [-1,1]){
   part(g,paint,side*w/2,.19,0,.08,.012,d)
   part(g,paint,side*w*.375,.19,0,.08,.012,d)
   part(g,paint,0,.19,side*d/2,w,.012,.10)
   part(g,paint,0,.19,side*(d/2-.10),.08,.012,.20)
   part(g,paint,0,.19,side*d*.27,w*.75,.012,.08)
   posts.push(new THREE.Matrix4().makeTranslation(side*postOffset,.16,0).premultiply(g.matrixWorld))
   for(const along of [false,true]){
    const edge=side<0?left:right,tip=side<0?'start':'end'
    if(along&&edge.shared)continue
    const from=along?edge.start:left[tip],to=along?edge.end:right[tip]
    const a=from.clone().applyMatrix4(g.matrixWorld),b=to.clone().applyMatrix4(g.matrixWorld)
    if(fenceEdges.some(edge=>(edge.a.distanceTo(a)<.02&&edge.b.distanceTo(b)<.02)||(edge.a.distanceTo(b)<.02&&edge.b.distanceTo(a)<.02)))continue
    fenceEdges.push({a,b})
    const width=from.distanceTo(to),yaw=Math.atan2(from.z-to.z,to.x-from.x)
    const centre=from.clone().lerp(to,.5),fg=courtFenceGeometry(width,2.4);owned.push(fg)
    const fence=new THREE.Mesh(fg,along?surfaces.fence:windbreak);fence.name='Mapped court fence';fence.position.set(centre.x,1.35,centre.z);fence.rotation.y=yaw;fence.updateMatrix();fence.applyMatrix4(g.matrixWorld);fence.receiveShadow=true;root.add(fence)
    const spans=Math.ceil(width/3.6),pitch=width/spans
    for(let i=0;i<=spans;i++){
     const post=from.clone().lerp(to,i/spans)
     part(g,surfaces.steel,post.x,1.35,post.z,.055,2.4,.055)
    }
    part(g,surfaces.steel,centre.x,2.55,centre.z,width,.05,.05,yaw)
    // An illustrative gate, never a surveyed entrance. Fit one frame between
    // uprights, away from the bench, only on a side with clear space outside.
    if(along&&needsGate&&pitch>1.8){
     for(const end of [1,-1]){
      const at=end*pitch*(spans%2?1:1.5)
      const landing=new THREE.Vector3(side*(ow/2+1.08),0,at).applyMatrix4(g.matrixWorld)
      if(!courtBenchFits(landing.x,landing.z))continue
      gates.push(new THREE.Matrix4().makeRotationY(side*Math.PI/2)
       .setPosition(side*ow/2,.15,at).premultiply(g.matrixWorld))
      needsGate=false
      break
     }
    }
   }
  }
  part(g,paint,0,.19,0,.08,.012,d*.54)
  const net=new THREE.Mesh(courtNets.net,materials.finishes.net);net.position.set(0,.685,0);net.scale.set(postOffset*2,1.07,1);net.updateMatrix();net.applyMatrix4(g.matrixWorld);root.add(net)
  const tape=new THREE.Mesh(courtNets.tape,binding);tape.name='Mapped court net tape';tape.position.set(0,1.22,0);tape.scale.set(postOffset*2,tapeHeight,.04);tape.updateMatrix();tape.applyMatrix4(g.matrixWorld);root.add(tape)
  const strapBase=.16,strapTop=1.22-courtNets.sag
  const rally=w>7&&w<20&&d>16&&d<34?animated.length:undefined
  const strap=batches.get(binding)?.length??0
  courtDetails.set(c.id,{net,tape,paint,firstLine,lineCount:batches.get(paint)!.length-firstLine,firstPost,strap,rally})
  part(g,binding,0,(strapBase+strapTop)/2,0,.045,strapTop-strapBase,.065)
  // Only seat a waiting player where a public court already has a safe bench.
  let courtside:RallyCourt['courtside']
  for(const side of [1,-1]){
   const seat=new THREE.Matrix4().makeRotationY(side===1?0:Math.PI)
    .setPosition(side*(ow/2+1.4),.076,0).premultiply(g.matrixWorld)
   const x=seat.elements[12],z=seat.elements[14]
   if(!courtBenchFits(x,z)||seats.some(m=>Math.hypot(m.elements[12]-x,m.elements[14]-z)<.205))continue
   seats.push(seat)
   if(publicCourts.has(c))courtside={seat,role:'park'}
   break
  }
  if(c.lit)for(const side of [-1,1])for(const end of [-1,1]){
   const edge=side<0?left:right,corner=end<0?edge.start:edge.end
   // Pair inward-facing lamps at a shared end instead of putting each
   // mast inside its neighbour's run-off.
   masts.push(new THREE.Matrix4().makeRotationY(side===1?0:Math.PI)
    .setPosition(corner.x+side*edge.lampOffset,0,corner.z-end*.7).premultiply(g.matrixWorld))
  }
  if(rally!==undefined)animated.push({center:new THREE.Vector3(c.x,0,c.z),rotation:c.rotation,scale:.1,halfLength:d/2,singles:w*.375,groundY:.016,nightPlayable:c.lit,courtside})
 }
 function batch(geometry:THREE.BufferGeometry,material:THREE.Material,matrices:THREE.Matrix4[]){
  if(!matrices.length)return
  const mesh=new THREE.InstancedMesh(geometry,material,matrices.length)
  matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix))
  mesh.receiveShadow=true;mesh.castShadow=material===materials.bench.material||material===surfaces.steel||material===postFinish||material===kitFinish
  mesh.computeBoundingSphere();root.add(mesh)
  if(material===line||material===litLine||material===materials.white||material===litBinding||
     geometry!==materials.box&&!apronCorners.has(material))detailMeshes.push(mesh)
 }
 for(const [material,matrices] of batches){
  const corners=apronCorners.get(material)
  if(!corners){batch(materials.box,material,matrices);continue}
  const geometry=materials.box.clone()
  geometry.setAttribute('apronLeft',new THREE.InstancedBufferAttribute(new Float32Array(corners.left),4))
  geometry.setAttribute('apronRight',new THREE.InstancedBufferAttribute(new Float32Array(corners.right),4))
  owned.push(geometry)
  batch(geometry,material,matrices)
 }
 batch(materials.bench.geometry,materials.bench.material,seats)
 batch(kit,kitFinish,seats)
 batch(gate,kitFinish,gates)
 batch(post,postFinish,posts)
 batch(housing,kitFinish,masts)
 batch(lens,lamp,masts)
 const glow=floodlightGlow(lens,masts)
 owned.push(glow.geometry);root.add(glow)
 let close=true,tapeDepth=.004
 const life=createTownLife(animated,[],()=>new THREE.Vector3(),[],false);root.add(life.root)
 // Mini tennis supplies its own lines and net. Temporarily fill the selected
 // range with the last court's instances, keeping the existing draw calls.
 function omit(material:THREE.Material,first:number,count:number){
  const mesh=detailMeshes.find(m=>m.material===material)!
  const {array,itemSize}=mesh.instanceMatrix
  const start=first*itemSize,end=start+count*itemSize
  const saved=array.slice(start,end)
  mesh.count-=count
  array.copyWithin(start,mesh.count*itemSize,(mesh.count+count)*itemSize)
  mesh.instanceMatrix.needsUpdate=true
  return ()=>{
   array.set(saved,start)
   mesh.count+=count
   mesh.instanceMatrix.needsUpdate=true
  }
 }
 let active:number|undefined,restore:(()=>void)|undefined
 return {root,setView(camera:THREE.OrthographicCamera,zoom:number,cssWidth:number,playingId?:number){
  if(playingId!==active){
   restore?.()
   restore=undefined
   active=playingId
   const selected=active===undefined?undefined:courtDetails.get(active)
   life.setPlaying?.(selected?.rally)
   if(selected){
    const {net,tape,paint,firstLine,lineCount,firstPost,strap}=selected
    const lines=omit(paint,firstLine,lineCount),uprights=omit(postFinish,firstPost,2),centre=omit(tape.material,strap,1)
    net.visible=tape.visible=false
    restore=()=>{lines();uprights();centre();net.visible=tape.visible=true}
   }
  }
  lineWidth.value=courtLineWidth((camera.right-camera.left)/zoom/cssWidth)
  close=courtLinesVisible(zoom)
  // At rally zoom the 4 cm tape breaks into dots. Widen only its depth,
  // preserving the cable height and sag. Keep the real width in the overview.
  const depth=close?THREE.MathUtils.clamp(lineWidth.value*1.25,.004,.018):.004
  if(depth!==tapeDepth){
   tapeDepth=depth
   for(const {tape} of courtDetails.values())tape.scale.z=depth
  }
  for(const mesh of detailMeshes)mesh.visible=close
  glow.visible=close&&lamp.emissiveIntensity>0
 },setNight(value:boolean){
  life.setNight(value);lamp.emissiveIntensity=value?2:0
  glow.visible=close&&value
  litBinding.emissiveIntensity=value?.48:0
  line.emissiveIntensity=value?.045:0
  litLine.emissiveIntensity=value?.5:0
  for(const [base,finish] of floodlit)finish.emissiveIntensity=value?(base===outer?.25:.44):0
 },setActivity:life.setActivity,animate:life.animate,dispose(){
  owned.forEach(g=>g.dispose());line.dispose();litLine.dispose();outer.dispose();lamp.dispose()
  kitFinish.dispose();windbreak.dispose()
  postFinish.dispose();litBinding.dispose();glow.material.dispose()
  floodlit.forEach(f=>f.dispose());surfaces.dispose()
  const geometries=new Set<THREE.BufferGeometry>(),mats=new Set<THREE.Material>()
  life.root.traverse(o=>{if(o instanceof THREE.Mesh){geometries.add(o.geometry);(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>mats.add(m))}})
  geometries.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());root.traverse(o=>{if(o instanceof THREE.InstancedMesh)o.dispose()})
 }}
}
