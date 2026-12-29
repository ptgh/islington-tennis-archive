import * as THREE from 'three'
import {mergeGeometries, toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js'
import parts from './map-furniture.json' with {type:'json'}
import {boroughCourts, boroughCourtDimensions} from './boroughGeometry.ts'
import {cloneArchitecturalFinish} from './miniatureMaterials.ts'

// scripts/build-map-furniture.py exports millimetres. Expand the small indexed
// meshes once per world so each chamfer has a crisp, flat-shaded normal.
function model(...pieces: (typeof parts.timber)[]) {
  const positions:number[]=[]
  for(const {positions:p,indices} of pieces) {
    for(const i of indices) positions.push(p[i*3]/1000,p[i*3+1]/1000,p[i*3+2]/1000)
  }
  const geometry=new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geometry.computeVertexNormals()
  return geometry
}

/** One fitted instance per recorded station wall. Vertex lighting keeps the
 * transom bright and the metalwork dark without adding any scene lights. */
export function createStationFront() {
  const geometry=model(parts.stationStone,parts.stationFrame,parts.stationPanes,parts.stationStrip)
  const p=geometry.getAttribute('position')
  const colors=new Float32Array(p.count*3),light=new Float32Array(p.count)
  let i=0
  for(const [piece,hex] of [[parts.stationStone,'#ded1b6'],[parts.stationFrame,'#36504b'],
    [parts.stationPanes,'#537878'],[parts.stationStrip,'#ffebbe']] as const) {
    const color=new THREE.Color(hex)
    for(let j=0;j<piece.indices.length;j++,i++){
      const y=p.getY(i),z=p.getZ(i)
      color.toArray(colors,i*3)
      if(piece===parts.stationStrip)light[i]=1
      if(piece===parts.stationPanes){
        // Alternate the brightness of the side panes and central doorway.
        const centre=Math.abs(p.getX(i))<1.5
        light[i]=(centre?.31:.17)*y
      }
      if(piece===parts.stationStone){
        // Reflected light falls away towards the outer edge of the landing.
        light[i]=y<.37 ? .18*Math.max(0,1-z/1.55) : .025*y
      }
    }
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3))
  geometry.setAttribute('stationLight',new THREE.BufferAttribute(light,1))
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.67,emissive:'#ffda98',emissiveIntensity:0})
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float stationLight; varying float lightLevel;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nlightLevel=stationLight;')
    shader.fragmentShader='varying float lightLevel;\n'+shader.fragmentShader
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance*=lightLevel;')
  }
  material.customProgramCacheKey=()=> 'borough-station-front-v1'
  return {geometry,material,dispose(){geometry.dispose();material.dispose()}}
}

/** One shared mesh for the casing, recessed intake and fan on flat roofs. */
export function createRoofExtractor() {
  const geometry=model(parts.extractorCase,parts.extractorIntake,parts.extractorVanes)
  const p=geometry.getAttribute('position'),colors=new Float32Array(p.count*3)
  let index=0
  for(const [piece,hex] of [[parts.extractorCase,'#bdc3b7'],[parts.extractorIntake,'#2b3939'],
    [parts.extractorVanes,'#768884']] as const){
    const paint=new THREE.Color(hex)
    for(let i=0;i<piece.indices.length;i++,index++){
      // Contact shadow at the plinth and below the projecting rim.
      const height=p.getY(index)
      const shade=height<1 ? .53+.34*height : 1
      colors.set([paint.r*shade,paint.g*shade,paint.b*shade],index*3)
    }
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3))
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.62,metalness:.16})
  return {geometry,material,dispose(){geometry.dispose();material.dispose()}}
}

/** Shared by streamed pavements and courts. One draw per batch, including ironwork. */
export function createMapBench(timber:THREE.MeshStandardMaterial,iron:THREE.MeshStandardMaterial) {
  const geometry=model(parts.timber,parts.frame,parts.benchBrass)
  const positions=geometry.getAttribute('position'),normal=geometry.getAttribute('normal'),colors:number[]=[],uv:number[]=[]
  const brass=new THREE.Color('#d2ad73'),endGrain=timber.color.clone().multiplyScalar(.67)
  const worn=timber.color.clone().multiplyScalar(1.16)
  const fittings=parts.timber.indices.length+parts.frame.indices.length
  for(let i=0;i<positions.count;i++) {
    const slat=i<parts.timber.indices.length
    // The leading board and upper rail are lighter than the end grain.
    let paint=iron.color
    if(slat){
      paint=timber.color
      if(Math.abs(normal.getZ(i))>.99)paint=endGrain
      else if(positions.getY(i)>.8||positions.getX(i)<-.14)paint=worn
    }else if(i>=fittings||(Math.abs(positions.getZ(i))>.87&&normal.getY(i)>.99)){
      paint=brass
    }
    colors.push(...paint.toArray())
    // Run the wood grain along the seat and back. Keep the frame solid.
    uv.push(slat?positions.getX(i)+positions.getY(i):0,slat?positions.getZ(i):0)
  }
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  const material=timber.clone()
  material.color.set(0xffffff)
  material.vertexColors=true
  return {geometry,material,dispose(){geometry.dispose();material.dispose()}}
}

/** One shared stop mesh in borough units. Both flag faces sit just behind the roundels. */
export function createMapBusStop() {
  const geometry=model(parts.stopPost,parts.stopEnamel,parts.stopTrim,parts.stopRoundel).scale(.1,.1,.1)
  const colors=new Float32Array(geometry.getAttribute('position').count*3)
  let index=0
  for(const [piece,hex] of [[parts.stopPost,'#40504b'],[parts.stopEnamel,'#fff6db'],[parts.stopTrim,'#bc4439'],[parts.stopRoundel,'#bc4439']] as const){
    const color=new THREE.Color(hex)
    for(let i=0;i<piece.indices.length;i++)color.toArray(colors,index++*3)
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3))
  // A little reflected light on the pale enamel, leaving the ironwork dark.
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.57,emissive:'#ffedd1',emissiveIntensity:0})
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance *= vColor.rgb;
    `)
  }
  material.customProgramCacheKey=()=> 'borough-stop-enamel-v1'
  return {geometry,material,dispose(){geometry.dispose();material.dispose()}}
}

// Preserve the existing warm night bulb and its pool at the centre of the glass.
export function createMapStreetlight() {
  const post=paintedModel('Swan-neck streetlight',[
    [parts.streetPost,'#455b52'],[parts.streetRim,'#b99962'],[parts.streetGlass,'#e6d9b3'],
  ]).scale(.1,.1,.1)
  // A slightly larger lit shell avoids coplanar faces with the daytime glass.
  const bulb=model(parts.streetGlass).translate(0,-4.8,-1).scale(.105,.105,.105)
  const white=new Float32Array(bulb.getAttribute('position').count*3).fill(1)
  bulb.setAttribute('color',new THREE.BufferAttribute(white,3))
  return {post,bulb}
}

export const createMapWindow=()=>model(parts.townSash)

/** This surround fits an uncut wall. The glass sits at the inside lip, clear
 * of the underlying facade. Only X and Y are scaled to the opening. */
export function createMapSurround(){
  const geometry=model(parts.surround).scale(1,1,.1)
  const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal')
  const colors=new Float32Array(p.count*3)
  let depth=Infinity
  for(let i=0;i<p.count;i++){
    const inside=p.getX(i)*n.getX(i)+p.getY(i)*n.getY(i)<0
    if(inside)depth=Math.min(depth,p.getZ(i))
    const shade=inside?revealShade(n.getY(i),p.getZ(i)<.01):1
    colors.fill(shade,i*3,i*3+3)
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3))
  const material=new THREE.MeshStandardMaterial({color:'#d9cdb6',vertexColors:true,roughness:.94})
  return {geometry,material,depth,dispose(){geometry.dispose();material.dispose()}}
}

// The sill sees sky, the head is sheltered and the two jambs fall in between.
function revealShade(up:number,back:boolean){
  return back?.33+.16*up:.87+.13*up
}

// Centre the stem on the same axis as the original trunk and branch instances.
export const createMapStem=()=>model(parts.stem).scale(1/.35,1/7.6,1/.35).translate(0,-.5,0)

/** Keep the door paint independent of the stone, glass and brass around it. */
export function createMapDoorcase(){
  const geometry=model(parts.doorcase,parts.transom,parts.letterplate)
  const stone=new THREE.Color('#dfd4bb'),glass=new THREE.Color('#46605e'),brass=new THREE.Color('#deb66b')
  const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal')
  const colors=new Float32Array(p.count*3)
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),depth=p.getZ(i)
    if(i>=parts.doorcase.indices.length){
      const colour=i<parts.doorcase.indices.length+parts.transom.indices.length?glass:brass
      colour.toArray(colors,i*3)
      continue
    }
    // Shade the sheltered jambs, step and underside of the cornice. Leave
    // the lip bright so its silhouette survives at street zoom.
    const reveal=p.getX(i)*n.getX(i)<0
    const shade=y<.13?.72:reveal?.55:y>2.37?1.10:y>2.2?.66:1
    const light=shade*(depth<.01?.60:1)
    colors.set([stone.r*light,stone.g*light,stone.b*light],i*3)
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3))
  // Light selected fanlights with a faint bounce down their stone reveals.
  // One static attribute leaves the brass and the base of each door dark.
  const glow=new Float32Array(p.count)
  for(let i=0;i<parts.doorcase.indices.length;i++){
    // From above, the projecting hood hides most of the transom. Carry
    // some of its light onto the inner edges, fading to zero at the step.
    if(p.getY(i)>2.2&&p.getY(i)<2.3)glow[i]=Math.abs(p.getX(i))<.43?.65:.17
  }
  glow.fill(1,parts.doorcase.indices.length,parts.doorcase.indices.length+parts.transom.indices.length)
  geometry.setAttribute('hallLight',new THREE.BufferAttribute(glow,1))
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.83,emissive:'#ffca80',emissiveIntensity:0})
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float hallLight; varying float entranceGlow;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float house=fract(dot(instanceMatrix[3].xz,vec2(.713,1.741)));
      entranceGlow=hallLight*smoothstep(.48,.82,house);`)
    shader.fragmentShader='varying float entranceGlow;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      totalEmissiveRadiance*=entranceGlow;`)
  }
  material.customProgramCacheKey=()=>'borough-hall-light-v1'
  return {geometry,material,dispose(){geometry.dispose();material.dispose()}}
}

/** Each run is one mesh. Fit whole stones between the checked junction ends
 * and soften the joints as they shrink below a pixel. */
export function createMapKerb(){
  const geometry=model(parts.kerb).rotateY(Math.PI/2)
  const material=new THREE.MeshStandardMaterial({color:'#bcb9aa',roughness:.91})
  material.onBeforeCompile=shader=>{
    const varying='varying float kerbBlock; varying vec2 inlet;\n'
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float metres=10.*length(instanceMatrix[0].xyz);
      kerbBlock=(position.x+.5)*max(1.0,floor(metres/.9+.5));
      // Centre a slotted iron inlet in each long run. Keep short pieces
      // and the clipped ends clear, including at footpath crossings.
      float count=max(1.,floor(metres/18.+.5));
      inlet=vec2((position.x+.5)*count,metres>=6.?metres/count:0.);`)
    shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float footprint=max(.002,fwidth(kerbBlock));
      float edge=abs(fract(kerbBlock+.5)-.5);
      float joint=1.0-smoothstep(.015,.035+footprint*.5,edge);
      diffuseColor.rgb*=1.0-.48*joint*min(1.0,.08/footprint);
      float along=(fract(inlet.x)-.5)*inlet.y;
      float px=max(.001,fwidth(inlet.x)*inlet.y);
      float grate=step(6.,inlet.y)*(1.-smoothstep(.28-px,.28+px,abs(along)));
      float bars=cos(along*78.54)*(1.-smoothstep(.02,.065,px));
      vec3 iron=vec3(.115,.135,.13)*(.91+.53*bars);
      diffuseColor.rgb=mix(diffuseColor.rgb,iron,grate*(1.-smoothstep(.10,.38,px)));`)
  }
  material.customProgramCacheKey=()=>'borough-kerb-inlets-v2'
  return {geometry,material,dispose(){geometry.dispose();material.dispose()}}
}

// Both profiles share the world-projected brick finish in one batch.
export function createGardenWall(){
  const wall=model(parts.gardenWall,parts.coping)
  const count=wall.getAttribute('position').count
  const brick=new THREE.Color('#b47b5e'),cap=new THREE.Color('#ded0ae')
  const colors=new Float32Array(count*3)
  for(let i=0;i<count;i++) (i<parts.gardenWall.indices.length?brick:cap).toArray(colors,i*3)
  wall.setAttribute('color',new THREE.BufferAttribute(colors,3))
  return wall
}

export function createGardenIron(){
  const geometry=model(parts.gardenIron)
  const material=new THREE.MeshStandardMaterial({color:'#344942',roughness:.68,metalness:.28})
  return {geometry,material,dispose(){geometry.dispose();material.dispose()}}
}

/** A single draw for the folded lead surround, glazing bar and inset pane. */
export function createRooflight(){
  const geometry=model(parts.flashing,parts.roofGlass)
  const lead=new THREE.Color('#aab0ad'),glass=new THREE.Color('#456879')
  const colors=new Float32Array(geometry.getAttribute('position').count*3)
  for(let i=0;i<colors.length/3;i++)(i<parts.flashing.indices.length?lead:glass).toArray(colors,i*3)
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3))
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.39,metalness:.18})
  return {geometry,material,dispose(){geometry.dispose();material.dispose()}}
}

/** A whole chimney in one instance. Keep the facade brick courses on the
 * stack and let the stone and clay age separately from the house colour. */
export function createMapPot(masonry:THREE.MeshStandardMaterial) {
  const geometry=model(parts.chimney,parts.capstone,parts.pot)
  const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal')
  const stone=new THREE.Color('#b4a58c'),clay=new THREE.Color('#af5f3e'),lip=new THREE.Color('#ce855e'),soot=new THREE.Color('#302c29')
  const colors=new Float32Array(p.count*3),coating=new Float32Array(p.count)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    if(i<parts.chimney.indices.length){
      // Soot beneath the projecting cap, with lighter brick near the roof.
      colors.fill(y>1.49?.54:.97,3*i,3*i+3)
      continue
    }
    coating[i]=1
    const radius=Math.hypot(Math.abs(x)-.38,z)
    const cap=i<parts.chimney.indices.length+parts.capstone.indices.length
    const colour=cap?stone:radius<.1?soot:n.getY(i)>.99?lip:clay
    const shade=cap?(y>1.6?1:.62):(.86+.14*Math.sin(34*x+21*z))*(y<1.71?.68:1)
    colors.set([colour.r*shade,colour.g*shade,colour.b*shade],3*i)
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3))
  geometry.setAttribute('coating',new THREE.BufferAttribute(coating,1))
  const material=cloneArchitecturalFinish(masonry,'#ffffff'),prepare=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.onBeforeCompile=(shader,renderer)=>{
    prepare.call(material,shader,renderer)
    shader.vertexShader='attribute float coating; varying vec4 firedClay;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      firedClay=vec4(color,coating);
      #include <project_vertex>`)
    shader.fragmentShader='varying vec4 firedClay;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      // Narrow rain streaks and soot deposits fixed in metres, including on
      // neighbouring stacks of the same house.
      float stain=masonryNoise(masonryWorld.xz*3.2+masonryWorld.y*.36);
      diffuseColor.rgb=mix(diffuseColor.rgb,firedClay.rgb,firedClay.a)*mix(.55,1.12,stain);`)
  }
  material.customProgramCacheKey=()=>key+'-chimney-soot-v1'
  return {geometry,material,dispose(){geometry.dispose();material.dispose()}}
}

/** One table, two chairs. Keep the iron dark under each patio's paint tint. */
export function createGardenTable(){
  const geometry=model(parts.bistroTop,parts.bistroSlats,parts.bistroFrame)
  const p=geometry.getAttribute('position'),colors=new Float32Array(p.count*3)
  const top=new THREE.Color('#f1e3c0'),seat=new THREE.Color('#cf9764'),iron=new THREE.Color('#445246')
  for(let i=0;i<p.count;i++){
    const colour=i<parts.bistroTop.indices.length?top:i<parts.bistroTop.indices.length+parts.bistroSlats.indices.length?seat:iron
    colour.toArray(colors,i*3)
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3))
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.79})
  return {geometry,material,dispose(){geometry.dispose();material.dispose()}}
}

/** The Blender bay spans one storey and one column. Read the pane dimensions
 * from its back ring so the glass still fits if the opening is edited. */
export function createMapBay() {
  const geometry=model(parts.bay).scale(1/3.2,1/3,.1)
  const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal'),back=new THREE.Box3()
  const colors=new Float32Array(p.count*3)
  for(let i=0;i<p.count;i++){
    const recessed=p.getZ(i)<0
    if(recessed)back.expandByPoint(new THREE.Vector3().fromBufferAttribute(p,i))
    // Contact shade deepens towards the glass inside the masonry returns.
    const shade=n.getZ(i)>.99?1:revealShade(n.getY(i),recessed)
    colors.fill(shade,i*3,i*3+3)
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3))
  const size=back.getSize(new THREE.Vector3()),centre=back.getCenter(new THREE.Vector3())
  return {geometry,width:size.x,height:size.y,offset:centre.y,depth:-centre.z}
}

/** A pair of 16 cm returns can meet inside a pointed footprint. At least
 * 20 degrees leaves room for the first jamb about a metre from the corner. */
export function bayCornersFit(ring:number[][]) {
  for(let i=0;i<ring.length-1;i++) {
    const [x,z]=ring[i],[ax,az]=ring[i===0?ring.length-2:i-1],[bx,bz]=ring[i+1]
    const dot=(ax-x)*(bx-x)+(az-z)*(bz-z)
    if(dot>0 && dot>.94*Math.hypot(ax-x,az-z)*Math.hypot(bx-x,bz-z))return false
  }
  return true
}

export const createMapFloodlight=()=>({
  housing:paintedModel('Mapped floodlight mast',[[parts.housing,'#485d56'],[parts.lampFins,'#8b9a91']]),
  lens:model(parts.lens),
})

/** Painted gate leaf in the plane of the fence, with its latch facing +Z. */
export function createParkGate(){
  return paintedModel('Park court gates',[
    [parts.parkGate,'#24534a'],[parts.gateFittings,'#a3b5b0'],[parts.gateTrim,'#eacb84'],
    [parts.gateScreen,'#194f41'],[parts.gateCoping,'#e4c989'],[parts.gateSeams,'#194f41'],
  ])
}

/** One accessory mesh per existing court seat, in the same local frame.
 * The paving, holdall and racquet share one instanced draw. */
export function createMapCourtKit(club?:'wimbledon'|'queens',bagColour='#c25a36'){
  const pieces = [[parts.benchFlags,'#afa797'],[parts.courtBag,bagColour],
    [parts.bagStraps,'#243a42'],[parts.bagPiping,'#f0d8ac'],
    [parts.courtFlask,'#318f91'],[parts.courtFlaskLid,'#fff0c8'],[parts.courtBalls,'#e4f74b'],
    [club?parts.racquetHoop:parts.parkHoop,'#135442'],[club?parts.racquetCord:parts.parkCord,'#fff2cb'],
    [parts.courtTowel,'#fff6df'],[parts.towelStripe,club==='wimbledon'?'#665085':club==='queens'?'#293b68':'#176456']] as const
  return paintedModel('Mapped courtside kit',pieces)
}

/** Two shaded benches flank the net on a show court. */
export function createChangeoverShade(club:'wimbledon'|'queens'){
  return paintedModel('Atlas changeover parasols',[
    [parts.parasolPole,'#28443a'],[parts.parasolCream,'#fff5da'],
    [parts.parasolCloth,club==='wimbledon'?'#285744':'#233e6c'],[parts.parasolBrass,'#ceaa62'],
    [parts.planterLeaves,'#6c964d'],[parts.planterSprigs,'#3e6a42'],[parts.planterHearts,'#f8bd4e'],
    [parts.planterBlooms,club==='wimbledon'?'#9066b5':'#df6253'],
  ])
}

function paintedModel(name:string,pieces:readonly (readonly [typeof parts.timber,string])[]){
  const geometry=model(...pieces.map(([piece])=>piece))
  geometry.name=name
  const colors=new Float32Array(geometry.getAttribute('position').count*3)
  let index=0
  for(const [piece,hex] of pieces){
    const color=new THREE.Color(hex)
    for(let i=0;i<piece.indices.length;i++)color.toArray(colors,index++*3)
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3))
  return geometry
}

type RallyKit=Record<'shirt'|'whites'|'shoe'|'racket',THREE.BufferGeometry>

// Maps retain four batches. During a match the shorts follow the thighs
// and the socks follow the shins as the shoes roll onto their toes.
export function createRallyKit(active:true):RallyKit & Record<'sock'|'shorts',THREE.BufferGeometry>
export function createRallyKit(active?:boolean):RallyKit
export function createRallyKit(active=false){
  const kit={
    shirt:model(parts.rallyPolo),
    whites:paintedModel('Rally whites',active ?
      [[parts.rallyWhites,'#f6efd9'],[parts.rallyYoke,'#f6efd9']] :
      [[parts.rallyWhites,'#f6efd9'],[parts.rallyMapShorts,'#f6efd9'],
       [parts.rallyVisor,'#f6efd9'],[parts.rallyPeak,'#f6efd9']]),
    shoe:paintedModel('Court shoe',active ?
      [[parts.rallyUpper,'#f5efda'],[parts.rallyTread,'#395851']] :
      [[parts.rallyShoe,'#f5efda'],[parts.rallySole,'#395851']]),
    racket:paintedModel('Rally racquet',[
      [parts.rallyFrame,'#d9db9b'],[parts.rallyGrip,'#324e46'],[parts.rallyStrings,'#fff2cb'],
    ]),
  }
  if(!active)return kit
  return {
    ...kit,
    sock:paintedModel('Court sock',[[parts.rallySock,'#f5efda'],[parts.rallyStripe,'#395851']]),
    shorts:paintedModel('Shorts leg',[[parts.rallyShorts,'#f6efd9']]),
  }
}

export function createRallyHead(skin:string,hair:string,cap:boolean){
  const pieces:[typeof parts.timber,string][]=[
    [parts.rallyFace,skin],[parts.rallyFeatures,cap?'#804f40':'#56342e'],
    [parts.rallyEyes,cap?'#dfc3a8':'#c8a28b'],[parts.rallyIris,'#493329'],
    [parts.rallyHair,hair],[parts.rallyVisor,'#f7efd8'],
  ]
  if(cap)pieces.push([parts.rallyCrown,'#f7efd8'],[parts.rallyPeak,'#f7efd8'])
  else pieces.push([parts.rallyCrop,hair])
  return paintedModel('Rally head',pieces)
}

export function createRallyHand(){
  const grip=model(parts.rallyHand)
  grip.name='Rally grip hand'
  return grip
}

export function createRallyFreeHand(){
  const palm=model(parts.rallyFreeHand)
  palm.name='Rally toss hand'
  return palm
}

const wristAxis=new THREE.Vector3(), palmNormal=new THREE.Vector3(), gripBasis=new THREE.Matrix4()
const previousWrist=new THREE.Vector3()

/** Lock the fingers around the handle (+Y), with the heel of the hand
 * towards the elbow (+X). Ease only the roll as the elbow crosses the
 * handle axis. Omit dt to initialise a pose. A repeated frame has zero
 * elapsed time, so keep the existing roll around the handle. */
export function orientRallyGrip(hand:THREE.Object3D,axis:THREE.Vector3,direction:THREE.Vector3,dt?:number){
  previousWrist.set(1,0,0).applyQuaternion(hand.quaternion).projectOnPlane(axis)
  if(previousWrist.lengthSq()<.0025){
    palmNormal.set(0,0,1).applyQuaternion(hand.quaternion)
    previousWrist.crossVectors(axis,palmNormal)
  }
  previousWrist.normalize()
  wristAxis.copy(direction).projectOnPlane(axis)
  if(wristAxis.lengthSq()<.0025)wristAxis.copy(previousWrist)
  else {
    wristAxis.normalize()
    if(dt!==undefined && dt>=0){
      palmNormal.crossVectors(axis,previousWrist)
      const roll=Math.atan2(wristAxis.dot(palmNormal),wristAxis.dot(previousWrist))
      wristAxis.copy(previousWrist).applyAxisAngle(axis,THREE.MathUtils.clamp(roll,-24*dt,24*dt))
    }
  }
  palmNormal.crossVectors(wristAxis,axis)
  hand.quaternion.setFromRotationMatrix(gripBasis.makeBasis(wristAxis,axis,palmNormal))
}

/** The seated kit uses the bench or chair's own metre frame. Keep the
 * headwear separate so the brim turns with the head, above a fixed collar. */
export function umpireArm(side:number) {
  function half(part:typeof parts.umpireSleeves) {
    return {positions:part.positions,indices:part.indices.filter(i=>side*part.positions[i*3+2]>0)}
  }
  return paintedModel('Signalling arm',[[half(parts.umpireSleeves),'#2f4755'],[half(parts.umpireCuffs),'#f7eed7']])
}

export function createCourtsideKit(role:'park'|'wimbledon'|'queens',articulated=false){
  const park=role==='park', wimbledon=role==='wimbledon'
  const cuffs:[typeof parts.umpireCuffs,string][] = articulated ? [] : [[parts.umpireCuffs,'#f7eed7']]
  return {
    body:paintedModel('Courtside figure',park?[
      [parts.reserveIvory,'#fff5dc'],[parts.reserveDark,'#284a48'],[parts.reserveTrim,'#e3ed78'],
    ]:[
      [parts.umpireIvory,'#f7eed7'],...cuffs,[parts.umpireDark,'#27383b'],[parts.umpireTrim,'#c98d51'],
    ]),
    jacket: park?model(parts.reserveJacket):articulated?model(parts.umpireJacket):model(parts.umpireJacket,parts.umpireSleeves),
    hat:paintedModel('Courtside headwear',park?[
      [parts.reserveHat,'#fff5dc'],[parts.reserveRibbon,'#fff5dc'],
    ]:[
      [parts.umpireHat,'#f5e3b9'],[parts.umpireRibbon,wimbledon?'#664a84':'#25395b'],
    ]),
  }
}

/** The standing crew can hold a spare at the waist or behind the back.
 * Skin and hair use per-instance colours, like the rally players. */
export function createBallCrewKit(club:'wimbledon'|'queens'){
  const green=club==='wimbledon'
  const polo=green?'#283f5c':'#38678b', stripe=green?'#79b396':'#a4d6e8', ivory='#fff4db'
  return {
    back:paintedModel('Baseline crew',[
      [parts.crewBackPolo,polo],[parts.crewBackWhites,ivory],[parts.crewBackStripe,stripe],
    ]),
    backSkin:paintedModel('Baseline legs and neck',[[parts.crewBackSkin,'#ffffff']]),
    arms:paintedModel('Baseline arms',[[parts.crewArms,'#ffffff']]),
    spare:paintedModel('Spare tennis balls',[[parts.crewSpare,'#e3ed78']]),
    net:paintedModel('Kneeling net crew',[
      [parts.crewNetPolo,polo],[parts.crewNetWhites,ivory],[parts.crewNetStripe,stripe],
    ]),
    netSkin:paintedModel('Net crew limbs and neck',[[parts.crewNetSkin,'#ffffff']]),
    shirt:paintedModel('Runner polo',[[parts.runnerShirt,polo],[parts.runnerTrim,stripe],[parts.runnerCollar,ivory]]),
    sleeve:paintedModel('Runner sleeves',[[parts.runnerSleeve,polo],[parts.runnerCuff,ivory]]),
    shorts:paintedModel('Runner shorts',[[parts.runnerShorts,polo]]),
    shoes:paintedModel('Runner shoes',[[parts.runnerWhite,ivory],[parts.runnerSole,polo],[parts.runnerSockBand,stripe]]),
    face:paintedModel('Ball crew heads',[[parts.crewFace,'#ffffff']]),
    cap:paintedModel('Ball crew caps',[[parts.crewCap,green?polo:ivory],[parts.crewPiping,green?ivory:polo]]),
    hair:paintedModel('Ball crew hair',[[parts.crewHair,'#ffffff']]),
    tail:paintedModel('Ball crew ponytails',[[parts.crewPonytail,'#ffffff']]),
  }
}

// Separate the windows so every route can share the same dusk lighting.
export function createBusBody(){
  return {
    body:paintedModel('Double-decker coachwork',[
      [parts.busEnamel,'#c45442'],[parts.busIvory,'#eee7ce'],
      [parts.busFrame,'#36423f'],[parts.busVents,'#91a39b'],
    ]),
    glass:model(parts.busPanes),
  }
}

export function createStringerBody(){
  return {
    body:paintedModel('Stringer coachwork',[
      [parts.vanIvory,'#eee5ca'],[parts.vanGreen,'#507b68'],[parts.vanTrim,'#33463d'],
      [parts.vanGlass,'#749da2'],[parts.vanStripe,'#476450'],[parts.vanLemon,'#e6eab8'],
    ]),
    headlights:model(parts.vanLamps),
    tails:model(parts.vanRuby),
  }
}

export function createMatchBoard(club:'wimbledon'|'queens'){
  return paintedModel('Enamel match board',[
    [parts.scoreEnamel,club==='wimbledon'?'#174539':'#203558'],
    [parts.scoreBeading,'#e2bf78'],[parts.scoreLouvres,'#345751'],
  ])
}

export function createStandSeat(club:'wimbledon'|'queens'){
  const green=club==='wimbledon'
  const geometry=paintedModel('Folding seats',[
    [parts.standShell,green?'#4b8269':'#be7568'],[parts.standBracket,green?'#264637':'#613f3d'],
  ])
  const p=geometry.getAttribute('position'),color=geometry.getAttribute('color')
  for(let i=0;i<parts.standShell.indices.length;i++){
    // More light on the rolled shoulder, less at the seat hinge.
    const light=p.getY(i)>.75?1.25:p.getZ(i)>.15?.82:1
    color.setXYZ(i,color.getX(i)*light,color.getY(i)*light,color.getZ(i)*light)
  }
  return geometry
}

export function createStandAisle(club:'wimbledon'|'queens'){
  return paintedModel('Aisle steps and handrails',[
    [parts.aisleTreads,club==='wimbledon'?'#657b6d':'#a47a6b'],
    [parts.aisleNosing,'#d4ceb6'],[parts.aisleRail,'#abb8ad'],
  ])
}

// White parts take an instance colour. One kit is shared by all the bowls
// at a club. Soften the knit and skin without rounding the brims or glasses.
export function createSpectatorKit(){
  const soft=(...args:Parameters<typeof paintedModel>)=>toCreasedNormals(paintedModel(...args),1.38)
  return {
    knit:soft('Spectator knits',[[parts.fanKnit,'#ffffff'],[parts.fanCollar,'#ccd4d2']]),
    lap:soft('Spectator chinos and shoes',[[parts.fanChinos,'#809499'],[parts.fanIvory,'#fff4dc']]),
    left:soft('Spectator left forearms',[[parts.fanForearmLeft,'#ffffff']]),
    right:soft('Spectator right forearms',[[parts.fanForearmRight,'#ffffff']]),
    programme:paintedModel('Programmes',[[parts.fanCover,'#24574e'],[parts.fanPages,'#ffedc6']]),
    head:soft('Spectator heads',[[parts.fanHead,'#ffffff'],[parts.fanFeatures,'#564139']]),
    glasses:paintedModel('Sunglasses',[[parts.fanGlasses,'#283b3d']]),
    straw:paintedModel('Straw hats',[[parts.fanStraw,'#f8dfaa'],[parts.fanRibbon,'#243f51']]),
    cap:paintedModel('Peaked caps',[[parts.fanCap,'#ffffff']]),
    hair:soft('Swept hair',[[parts.fanHair,'#ffffff']]),
    crop:soft('Cropped hair',[[parts.fanCrop,'#ffffff']]),
    distantBody:paintedModel('Distant spectators',[[parts.fanDistantKnit,'#ffffff'],[parts.fanDistantLap,'#66757a']]),
    distantHead:paintedModel('Distant headwear',[[parts.fanDistantHead,'#ffffff']]),
  }
}

export function createWimbledonRoof(){
  return {
    truss:paintedModel('Retractable roof trusses',[
      [parts.roofChords,'#f5f4ec'],[parts.roofWeb,'#ced8d2'],[parts.roofCarriage,'#52665b'],
    ]),
    fold:paintedModel('Folded roof fabric',[[parts.roofPleat,'#dce1d9']]),
    rib:paintedModel('Tapered roof ribs',[[parts.roofRib,'#d0d8cd'],[parts.roofFlange,'#faf9ef']]),
  }
}

export function createQueensGallery(){
  return {
    frame:paintedModel('Grandstand trestles',[
      [parts.standTrestle,'#52665b'],[parts.standStays,'#919f97'],
    ]),
    guard:paintedModel('Grandstand rails',[
      [parts.standGuard,'#b8c5bd'],[parts.standEnamel,'#243f72'],[parts.standStripe,'#eddec2'],
    ]),
  }
}

export const createClubTrunk=()=>paintedModel('Flared trunks and forks',[
  [parts.clubBark,'#726048'],[parts.clubForks,'#806b51'],
])

export const createWallIvy=()=>paintedModel('Trailing wall ivy',[
  [parts.ivyShade,'#385638'],[parts.ivyLeaf,'#557647'],[parts.ivyTips,'#789449'],
])

export const createLandmarkClock=()=>paintedModel('Enamel clock',[
  [parts.clockBezel,'#bb9459'],[parts.clockFace,'#fff4d4'],[parts.clockHands,'#203e34'],
])

export const createRoofLantern=()=>paintedModel('Club roof lanterns',[
  [parts.lanternCurb,'#76877d'],[parts.lanternPanes,'#456b63'],[parts.lanternBars,'#c2c9b7'],
])

export const createCourtClockCase=(club:'wimbledon'|'queens')=>paintedModel('Courtside clock cases',[
  [parts.courtClockCase,club==='wimbledon'?'#185443':'#243f72'],
  [parts.courtClockVents,club==='wimbledon'?'#44735b':'#486387'],[parts.courtClockTrim,'#c1a16a'],
])

// Reuse the station entrance lighting. Only the glass takes the warm
// emission, leaving iron frames, masonry and slate in the ambient light.
function glazed(name:string,pieces:Parameters<typeof paintedModel>[1],glass:typeof parts.timber,strength=.57){
  const g=paintedModel(name,pieces),light=new Float32Array(g.getAttribute('position').count)
  let start=0
  for(const [piece] of pieces){
    const end=start+piece.indices.length
    if(piece===glass)light.fill(strength,start,end)
    start=end
  }
  g.setAttribute('stationLight',new THREE.BufferAttribute(light,1))
  return g
}

/** The mapped runs are straight. Assemble a single reversible unit once,
 * sharing the station glazing finish and the original 12.8 m coach pitch. */
export function createMapTrain(){
  const coach=glazed('Passenger coach',[
    [parts.coachIvory,'#e7ded0'],[parts.coachOrange,'#ce6d37'],[parts.coachRoof,'#72827d'],
    [parts.coachIron,'#303f3d'],[parts.coachAluminium,'#bac3b5'],[parts.coachPanes,'#456971'],
  ],parts.coachPanes)
  // The ceiling lights catch the top of each pane. Keep the narrower
  // door glazing a little darker than the seating bays.
  const panes=coach.getAttribute('position'),light=coach.getAttribute('stationLight')
  for(let i=0;i<panes.count;i++){
    if(!light.getX(i))continue
    const door=Math.abs(panes.getX(i))>1.33
    light.setX(i,(panes.getY(i)-1.37)*(door?.42:.59))
  }
  const cab=(front:boolean)=>glazed('Cab and gangway',[
    [parts.railCab,'#e3b56a'],[parts.railMask,'#293b3b'],[parts.railScreen,'#557880'],
    [parts.railLamps,front?'#fff0c5':'#bb4132'],
  ],parts.railLamps,front?1.3:.04)
  const sections=[coach,coach.clone().translate(0,0,12.8),coach.clone().translate(0,0,-12.8),
    cab(true).translate(0,0,12.8),cab(false).rotateY(Math.PI).translate(0,0,-12.8)]
  const train=mergeGeometries(sections)!
  sections.forEach(g=>g.dispose())
  train.name='Three-car London train'
  return train.scale(.1,.1,.1)
}

/** Enamel, cabin top and rubbing strake vary independently of the brasswork.
 * Only the panes glow when moored. Running boats use the traffic material. */
export function createNarrowboat(name:string,cabin:string,roof:string,stripe:string,fit?:'solar'|'garden'){
  const fittings:Parameters<typeof paintedModel>[1]=fit==='solar'
    ? [[parts.boatPanelFrame,'#bac2bc'],[parts.boatSolar,'#213952']]
    : fit==='garden' ? [[parts.boatPlanters,'#af5536'],[parts.boatHerbs,'#94aa4a']] : []
  const g=glazed(name,[
    [parts.boatHull,'#293e3e'],[parts.boatStripe,stripe],[parts.boatCabin,cabin],
    [parts.boatRoof,roof],[parts.boatCoachlines,'#f2dfb4'],[parts.boatBrass,'#d2a560'],
    ...fittings,[parts.boatGlass,'#385865'],
  ],parts.boatGlass,.42)
  // Pick out occupied rooms along the cabin. Cutoffs fall between panes.
  const p=g.getAttribute('position'),light=g.getAttribute('stationLight')
  for(let i=0;i<p.count;i++){
    if(!light.getX(i))continue
    const z=p.getZ(i)
    const dark=fit==='solar' ? z < -1.1 : fit==='garden' ? z > 1.4 : Math.abs(z)<1.1
    if(dark)light.setX(i,.025)
    else if(p.getY(i)>2.2)light.setX(i,.21)
  }
  return g
}

export function createCanalDetails(){
  return {
    claret:createNarrowboat('Claret narrowboats','#983e34','#b75a43','#e4b75c'),
    navy:createNarrowboat('Navy narrowboats','#294965','#a4bfc2','#bc553a','solar'),
    green:createNarrowboat('Green narrowboats','#28564b','#628278','#dfb361','garden'),
    deck:paintedModel('Timber pontoons',[
      [parts.pontoonFrame,'#53453b'],[parts.pontoonBoards,'#b68e66'],[parts.pontoonCaps,'#e6dbbd'],
    ]),
    coping:paintedModel('Quay railings',[
      [parts.quayCoping,'#beb199'],[parts.quayRail,'#303e3d'],
    ]),
    ring:paintedModel('Lifebuoy stations',[
      [parts.buoyStand,'#464d46'],[parts.buoyEnamel,'#dc4e26'],[parts.buoyBands,'#fff4d4'],
    ]),
    reeds:paintedModel('Floating rush beds',[
      [parts.reedBasket,'#73604a'],[parts.reedClump,'#627242'],
      [parts.reedBlades,'#95a455'],[parts.reedSeeds,'#bc8c52'],
    ]),
    kayaks:paintedModel('Paddling club kayaks',[
      [parts.kayakSeats,'#293b3a'],[parts.kayakRed,'#c95337'],
      [parts.kayakGold,'#e5af3c'],[parts.kayakBlue,'#46869e'],
    ]),
    gate:paintedModel('Mitre gates',[
      [parts.lockTimber,'#343b37'],[parts.lockRails,'#efe8d3'],[parts.lockPaddles,'#897661'],
    ]),
  }
}

/** Park pieces share their paint and the existing evening window light. */
export function createParkDetails(){
  return {
    trunk:createClubTrunk(),
    lamp:glazed('Park lanterns',[
      [parts.parkStandard,'#34443b'],[parts.parkBrass,'#b28a4e'],[parts.parkOpal,'#f7e5bd'],
    ],parts.parkOpal,.94),
    rail:paintedModel('Split chestnut rails',[
      [parts.chestnutPosts,'#836849'],[parts.chestnutRails,'#ae8e65'],
    ]),
    meadow:paintedModel('Meadow grasses and daisies',[
      [parts.meadowLeaf,'#718945'],[parts.meadowStraw,'#9fac64'],
      [parts.meadowDaisy,'#fff6d3'],[parts.meadowGold,'#ffda69'],
    ]),
    flowers:paintedModel('Pollinator borders',[
      [parts.pollinatorBank,'#476537'],[parts.pollinatorShoots,'#81a056'],
      [parts.pollinatorSpires,'#b591c6'],[parts.pollinatorFlowers,'#fff2cf'],
    ]),
    bed:paintedModel('Raised vegetable beds',[
      [parts.raisedTimber,'#a18158'],[parts.raisedSoil,'#584534'],[parts.raisedSage,'#a1b96a'],
      [parts.raisedKale,'#417047'],[parts.raisedFlowers,'#f5ad52'],
    ]),
    pergola:paintedModel('Rose pergola',[
      [parts.rosePergola,'#836241'],[parts.roseVines,'#527738'],[parts.roseClusters,'#eb948b'],
      [parts.roseHearts,'#ffd4a7'],
    ]),
  }
}

/** Metre-sized, painted inserts for stations and the running lines. */
export function createRailwayDetails(){
  const lancet = [[parts.lancetHood,'#e1c497'],[parts.lancetGlass,'#365055']] as const
  return {
    portal:glazed('King’s Cross entrance arches',[
      [parts.portalStone,'#d3b588'],[parts.portalIron,'#223d39'],[parts.portalGlass,'#486969'],
    ],parts.portalGlass),
    window:glazed('Midland pointed windows',lancet,parts.lancetGlass),
    dormer:glazed('Midland gabled dormers',[
      ...lancet,[parts.hotelDormer,'#a2533e'],[parts.hotelCoping,'#cfad85'],
    ],parts.lancetGlass),
    spire:paintedModel('Midland slate spires',[
      [parts.towerSlate,'#405564'],[parts.towerRidges,'#829187'],[parts.towerFinial,'#c89d60'],
    ]),
    truss:paintedModel('Railway lattice girders',[[parts.railTruss,'#75837e']]),
    relay:paintedModel('Lineside cabinets',[
      [parts.relayCase,'#829688'],[parts.relayFrame,'#465449'],[parts.relayPlate,'#efbe5c'],
    ]),
    verge:paintedModel('Flowering railway banks',[
      [parts.parkBank,'#435f36'],[parts.parkShoots,'#829641'],[parts.parkBlossom,'#af93bb'],
    ]),
  }
}
export type RailwayModel=keyof ReturnType<typeof createRailwayDetails>

function stationDetails(){
  return {
    oxbloodArch:glazed('Holloway Road faience arches',[
      [parts.tubeFaience,'#792e28'],[parts.tubeMouldings,'#ac5040'],
      [parts.tubeBronze,'#534936'],[parts.tubeGlass,'#36525b'],
    ],parts.tubeGlass,.27),
    faienceBay:glazed('Cowcross Street paired windows',[
      [parts.hallStone,'#ede3cb'],[parts.hallFrame,'#667773'],[parts.hallGlass,'#415862'],
    ],parts.hallGlass,.32),
    bookingHall:glazed('Station concourse glazing',[
      [parts.lobbyMullions,'#314c4e'],[parts.lobbyGlass,'#56787a'],[parts.lobbySill,'#c9c1a8'],
    ],parts.lobbyGlass,.44),
    hallRoof:glazed('Station roof lights',[
      [parts.hallRibs,'#88918a'],[parts.hallRoofGlass,'#4f7479'],
    ],parts.hallRoofGlass,.075),
    lanternRoof:glazed('Pitched station roof lights',[
      [parts.lanternZinc,'#87918c'],[parts.lanternGlass,'#3f5d65'],
    ],parts.lanternGlass,.075),
    awning:paintedModel('Station awning brackets',[
      [parts.stationShade,'#57787a'],[parts.stationEdge,'#e0d8bd'],[parts.stationBraces,'#364e52'],
    ]),
    signCase:glazed('Station sign housings',[
      [parts.roundelCase,'#f6efd8'],[parts.roundelMount,'#334349'],
    ],parts.roundelCase,.15),
    arsenalRing:paintedModel('Gillespie Road tilework',[
      [parts.arsenalTiles,'#ce4938'],[parts.arsenalGrout,'#8e392e'],
    ]),
  }
}

function tennisDetails(){
  const roof=[[parts.hallZinc,'#a2b0ac'],[parts.hallSeams,'#5e7376']] as const
  const shop=(name:string,paint:string,letters:typeof parts.timber)=>glazed(name,[
    [parts.shopJoinery,paint],[parts.shopGlass,'#416468'],[parts.shopStone,'#f1e6c9'],
    [parts.shopBrass,'#e4b75e'],[letters,'#ffefc9'],
  ],parts.shopGlass,.45)
  return {
    wigmore:shop('Wigmore Sports','#243f55',parts.wigmoreName),
    yorkShop:shop('All Things Tennis','#225340',parts.yorkName),
    veranda:glazed('York Bridge veranda',[
      [parts.yorkFrame,'#28624e'],[parts.yorkShade,'#f6ebcd'],[parts.yorkGlass,'#406166'],
    ],parts.yorkGlass,.29),
    tennisEnd:paintedModel('Market Road end bays',roof),
    tennisRoof:glazed('Market Road pitched roofs',[
      ...roof,[parts.hallDaylight,'#69918e'],
    ],parts.hallDaylight,.061),
    gymBay:glazed('Market Road cladding',[
      [parts.gymPanel,'#bfc3b7'],[parts.gymTrim,'#375554'],[parts.gymPane,'#426368'],
    ],parts.gymPane,.25),
    tennisSign:glazed('Islington Tennis Centre fascia',[
      [parts.tennisFascia,'#1e5847'],[parts.tennisLettering,'#fff4dd'],
    ],parts.tennisLettering,.58),
    hutWindow:glazed('Highbury shuttered counters',[
      [parts.hutJoinery,'#23584a'],[parts.hutFrame,'#f1dfba'],[parts.hutGlass,'#46696c'],
      [parts.parkCanvas,'#246550'],[parts.parkPiping,'#f3e8c8'],
    ],parts.hutGlass,.32),
  }
}

export function createLandmarkDetails(){
  return {
    ...stationDetails(),
    ...tennisDetails(),
    lodgeWindow:glazed('Canonbury sash windows',[
      [parts.lodgeSash,'#ecdcc0'],[parts.lodgePane,'#375058'],
    ],parts.lodgePane,.38),
    balcony:paintedModel('Regency window guards',[[parts.lodgeGuard,'#243934']]),
    lodgeGate:paintedModel('Spearhead railings',[[parts.lodgeFence,'#2e423b']]),
    lodgeArch:paintedModel('Segmental arch heads',[[parts.lodgeArch,'#ad865c']]),
    fanlight:glazed('Northampton Lodge entrance',[
      [parts.lodgeStone,'#ecdfc3'],[parts.lodgeDoor,'#1c4138'],[parts.lodgeFan,'#416066'],
    ],parts.lodgeFan),
    loadingDoor:glazed('Wharf loading arch',[
      [parts.wharfBrick,'#a5523e'],[parts.wharfDoor,'#205181'],
      [parts.wharfGlass,'#3b5d66'],[parts.wharfStone,'#e8d5ad'],
    ],parts.wharfGlass),
    wharfWindow:glazed('Warehouse windows',[
      [parts.wharfHead,'#a15740'],[parts.wharfFrame,'#275a87'],[parts.wharfPane,'#46676d'],
    ],parts.wharfPane,.38),
    hoist:paintedModel('Waterside pulley',[[parts.wharfHoist,'#31403f']]),
    theatreDoors:glazed('Rosebery Avenue doors',[
      [parts.theatreRed,'#b53530'],[parts.theatreSteel,'#d8cfb8'],[parts.theatreGlass,'#3e5a60'],
    ],parts.theatreGlass,.75),
    banner:paintedModel('Theatre banners',[
      [parts.theatrePanel,'#29373f'],[parts.theatreRibbon,'#d45440'],[parts.theatreRibbonEdge,'#e4b972'],
    ]),
    projection:glazed('Foyer projection',[
      [parts.theatreFoldBack,'#b04b36'],[parts.theatreFold,'#e7b477'],
    ],parts.theatreFold,.51),
    curtainBay:glazed('Glazed curtain wall',[
      [parts.curtainPane,'#557682'],[parts.curtainFin,'#a6b6af'],[parts.curtainSpandrel,'#364f54'],
    ],parts.curtainPane,.25),
    canopyArm:paintedModel('Foyer canopy stays',[[parts.foyerBrace,'#b4bab3']]),
    pilaster:paintedModel('Town Hall pilasters',[[parts.hallPier,'#dfd5be']]),
    pediment:paintedModel('Town Hall pediment',[
      [parts.hallTympanum,'#b8ae94'],[parts.hallCornice,'#ebe1c9'],
    ]),
    rose:glazed('Union Chapel rose window',[
      [parts.roseStone,'#e1c297'],[parts.roseBlue,'#365665'],[parts.roseRuby,'#8a4340'],
    ],parts.roseRuby,.36),
    chapelPorch:glazed('Union Chapel recessed doorway',[
      [parts.chapelArch,'#d9bd92'],[parts.chapelDoors,'#634330'],[parts.chapelFan,'#2b4d51'],
    ],parts.chapelFan),
    lantern:paintedModel('Union Chapel roof lantern',[
      [parts.chapelLantern,'#415459'],[parts.lanternPosts,'#cfbe9f'],
    ]),
    marketArch:paintedModel('Caledonian arched buttresses',[[parts.marketArch,'#dfceaa']]),
    marketClock:glazed('Caledonian enamel dials',[
      [parts.marketRim,'#464946'],[parts.marketFace,'#fff2d7'],[parts.marketHands,'#1d312e'],
    ],parts.marketFace,.78),
    marketVane:paintedModel('Caledonian weather vane',[[parts.marketVane,'#8c7341']]),
    libraryShade:glazed('Reading room sunshades',[
      [parts.libraryShade,'#b3b7ae'],[parts.libraryGlass,'#34545a'],
    ],parts.libraryGlass,.38),
    btGallery:paintedModel('BT Tower open galleries',[
      [parts.telecomDeck,'#cdcec1'],[parts.telecomRail,'#607576'],
    ]),
    btMast:paintedModel('BT Tower lattice aerial',[
      [parts.telecomMast,'#bac2bf'],[parts.telecomLight,'#c94035'],
    ]),
  }
}
export type LandmarkModel=RailwayModel|keyof ReturnType<typeof createLandmarkDetails>

export const createBalconyBracket=()=>paintedModel('Pavilion balcony brackets',[
  [parts.balconyBracket,'#e3d9bf'],
])

/** The clubs use the same open-backed sash and deep stone returns as the
 * borough. Bake their offsets into a single frame, leaving the glass separate
 * so it still takes the night lighting. The outside face points along +Z. */
export const SASH_GLASS_DEPTH=.035
export function createClubSash(hood:boolean){
  const pieces:[typeof parts.timber,string][]=[
    [parts.surround,'#dfd5bf'],[parts.window,'#eee6d3'],
  ]
  if(hood)pieces.push([parts.windowHood,'#ccb99c'],[parts.windowKey,'#eee2c7'])
  const g=paintedModel(hood?'Stone hoods and sashes':'Recessed sashes',pieces)
  const p=g.getAttribute('position'),n=g.getAttribute('normal'),color=g.getAttribute('color')
  const start=parts.surround.indices.length
  for(let i=0;i<start;i++){
    if(p.getX(i)*n.getX(i)+p.getY(i)*n.getY(i)>=0)continue
    const v=revealShade(n.getY(i),p.getZ(i)<.10)
    color.setXYZ(i,color.getX(i)*v,color.getY(i)*v,color.getZ(i)*v)
  }
  for(let i=start;i<start+parts.window.indices.length;i++)p.setZ(i,p.getZ(i)+SASH_GLASS_DEPTH+.008)
  return g
}

export function createDormer(detailed=true){
  const pieces:[typeof parts.timber,string][]=[
    [parts.dormerCheeks,'#b9b6a8'],[parts.dormerSlate,'#495d69'],
    [parts.dormerRidge,'#758693'],[parts.dormerGlass,'#3c6070'],
  ]
  if(detailed)pieces.push([parts.dormerSash,'#efe2c7'],[parts.dormerBars,'#efe2c7'],[parts.dormerVents,'#675e50'])
  return paintedModel(detailed?'Gabled dormers':'Distant dormers',pieces)
}

export function createFlowerBorder(club?:'wimbledon'|'queens'){
  const pieces:[typeof parts.timber,string][]=[
    [parts.borderMulch,'#604c38'],[parts.borderSage,'#8ea957'],[parts.borderLeaf,'#3e703b'],
    [parts.borderSpires,club==='queens'?'#ee7360':'#ba96e6'],[parts.borderFlowers,'#ffe5a0'],
  ]
  if(club)pieces.push([parts.flowerBox,club==='queens'?'#243f72':'#21553f'],[parts.flowerBoxLip,'#706847'])
  else pieces.push([parts.parkBank,'#416134'],[parts.parkShoots,'#87a254'],[parts.parkBlossom,'#efba93'])
  return paintedModel(club?'Courtside planters':'Flower borders',pieces)
}

export function createCourtPad(club:'wimbledon'|'queens'){
  const green=club==='wimbledon'
  return paintedModel('Show court surrounds',[
    [parts.courtPad,green?'#21553f':'#243f72'],[parts.courtRim,green?'#44735b':'#486387'],
    [parts.courtBase,green?'#173b32':'#172b4c'],[parts.courtBand,green?'#b892d4':'#eddec2'],
  ])
}

/** Blender chair in metres, facing the net from the positive X sideline. */
export function createUmpireChair(club:'wimbledon'|'queens'='wimbledon') {
  const green=club==='wimbledon'
  return paintedModel('Atlas umpire chairs',[
    [parts.chairFrame,green?'#275845':'#25395b'],[parts.chairSeat,'#faf3d9'],
    [parts.chairPanels,green?'#185443':'#243f72'],[parts.chairTrim,green?'#ac90ce':'#f4dabe'],
  ])
}

/** The cable, drum and grip share the post's existing instanced draw. */
export function createMapNetPost(){
  const brass='#c9ab72'
  const geometry=paintedModel('Mapped net post',[
    [parts.netPost,'#24554a'],[parts.netWinder,brass],[parts.netGrip,'#743a28'],[parts.netCable,'#e2e1ca'],
  ])
  const p=geometry.getAttribute('position'),colors=geometry.getAttribute('color')
  const socket=new THREE.Color('#273c39'),cap=new THREE.Color(brass)
  for(let i=0;i<parts.netPost.indices.length;i++){
    const y=p.getY(i)
    if(y>1.04)colors.setXYZ(i,cap.r,cap.g,cap.b)
    if(y<.07)colors.setXYZ(i,socket.r,socket.g,socket.b)
  }
  return geometry
}

// A 1.84 m seat fits inside a 1.02 m radius. Keep it outside every enclosure,
// including rotated neighbours, and leave the gap empty on crowded rows.
const enclosures=boroughCourts.map(c=>{
  const {ow,od}=boroughCourtDimensions(c)
  return {x:c.x,z:c.z,cos:Math.cos(c.rotation),sin:Math.sin(c.rotation),halfX:ow*.05+.102,halfZ:od*.05+.102}
})
export function courtBenchFits(x:number,z:number) {
  return !enclosures.some(c=>{
    const dx=x-c.x,dz=z-c.z
    return Math.abs(dx*c.cos-dz*c.sin)<c.halfX&&Math.abs(dx*c.sin+dz*c.cos)<c.halfZ
  })
}
