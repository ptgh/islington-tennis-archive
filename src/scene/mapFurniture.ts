import * as THREE from 'three'
import parts from './map-furniture.json' with {type:'json'}
import {boroughCourts, boroughCourtDimensions} from './boroughGeometry.ts'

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

/** Shared by streamed pavements and courts. One draw per batch, including ironwork. */
export function createMapBench(timber:THREE.MeshStandardMaterial,iron:THREE.MeshStandardMaterial) {
  const geometry=model(parts.timber,parts.frame)
  const positions=geometry.getAttribute('position'),colors:number[]=[],uv:number[]=[]
  for(let i=0;i<positions.count;i++) {
    const slat=i<parts.timber.indices.length
    colors.push(...(slat?timber:iron).color.toArray())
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

// Preserve the existing warm night bulb and its pool at the centre of the glass.
export function createMapStreetlight() {
  const post=model(parts.streetPost,parts.streetGlass).scale(.1,.1,.1)
  const count=post.getAttribute('position').count
  const paint=new THREE.Color('#455b52'),glass=new THREE.Color('#e6d9b3')
  const colors=new Float32Array(count*3)
  for(let i=0;i<count;i++) (i<parts.streetPost.indices.length?paint:glass).toArray(colors,i*3)
  post.setAttribute('color',new THREE.BufferAttribute(colors,3))
  // A slightly larger lit shell avoids coplanar faces with the daytime glass.
  const bulb=model(parts.streetGlass).translate(0,-4.8,-1).scale(.105,.105,.105)
  const white=new Float32Array(bulb.getAttribute('position').count*3).fill(1)
  bulb.setAttribute('color',new THREE.BufferAttribute(white,3))
  return {post,bulb}
}

export const createMapWindow=()=>model(parts.window)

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

/** Keep the lip sunlit and the inside sooty without a separate flue material. */
export function createMapPot() {
  const geometry=model(parts.pot)
  const p=geometry.getAttribute('position'),n=geometry.getAttribute('normal')
  const clay=new THREE.Color('#b16140'),lip=new THREE.Color('#cf8b61'),soot=new THREE.Color('#3f3934')
  const colors=new Float32Array(p.count*3)
  for(let i=0;i<p.count;i++){
    const inside=Math.hypot(p.getX(i),p.getZ(i))<.1
    const colour=n.getY(i)>.99&&p.getY(i)>.55?lip:inside?soot:clay
    colour.toArray(colors,i*3)
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3))
  const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.93})
  return {geometry,material,dispose(){geometry.dispose();material.dispose()}}
}

/** The Blender bay spans one storey and one column. Read the pane dimensions
 * from its back ring so the glass still fits if the opening is edited. */
export function createMapBay() {
  const geometry=model(parts.bay).scale(1/3.2,1/3,.1)
  const p=geometry.getAttribute('position'),back=new THREE.Box3()
  const colors=new Float32Array(p.count*3)
  for(let i=0;i<p.count;i++){
    const recessed=p.getZ(i)<0
    if(recessed)back.expandByPoint(new THREE.Vector3().fromBufferAttribute(p,i))
    // Contact shade deepens towards the glass inside the masonry returns.
    const shade=recessed?.48:1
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

export const createMapFloodlight=()=>({housing:model(parts.housing),lens:model(parts.lens)})

/** One shared post with a painted shaft, dark socket and brass cable cap. */
export function createMapNetPost(){
  const geometry=model(parts.netPost)
  geometry.name='Mapped net post'
  const p=geometry.getAttribute('position'),colors=new Float32Array(p.count*3)
  const socket=new THREE.Color('#273c39'),shaft=new THREE.Color('#24554a'),cap=new THREE.Color('#c9ab72')
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),paint=y>1.04?cap:y<.07?socket:shaft
    paint.toArray(colors,i*3)
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3))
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
