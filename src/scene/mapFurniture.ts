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
export const createMapFloodlight=()=>({housing:model(parts.housing),lens:model(parts.lens)})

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
