import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createMapStreetlight } from './mapFurniture.ts'

export function createStreetlightSpill() {
 // An oval along the kerb and a small halo at the swan neck share one draw.
 // The local Z axis points into the street. Both pieces remain depth tested.
 const pool=new THREE.CircleGeometry(1,16).rotateX(-Math.PI/2).scale(.70,1,.46)
 const halo=new THREE.PlaneGeometry(.39,.39).translate(0,.479,0)
 const poolGeometry=mergeGeometries([pool,halo])!
 pool.dispose();halo.dispose()
 const poolMaterial=new THREE.MeshBasicMaterial({transparent:true,blending:THREE.AdditiveBlending,depthWrite:false})
 poolMaterial.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 lampPool;\n'+shader.vertexShader.replace('#include <project_vertex>',`
   #include <project_vertex>
   lampPool=vec3(uv*2.-1.,step(.2,position.y));
   if(lampPool.z>.5){
    vec4 head=modelViewMatrix*instanceMatrix*vec4(0.,.479,0.,1.);
    // Keep the small glow visible between street and neighbourhood zooms.
    // Cap its radius so it never becomes a map marker in the distance.
    float units=length(instanceMatrix[0].xyz);
    float spread=units*clamp(.074/(projectionMatrix[1][1]*units),1.,2.35);
    head.xy+=vec2(position.x,position.y-.479)*spread;
    head.z+=.034*units;
    gl_Position=projectionMatrix*head;
   }`)
  shader.fragmentShader='varying vec3 lampPool;\n'+shader.fragmentShader.replace('#include <alphamap_fragment>',`
   #include <alphamap_fragment>
   float r2=dot(lampPool.xy,lampPool.xy);
   float halo=.13*exp(-4.7*r2)+.75*exp(-42.*r2);
   float spill=.165*exp(-4.1*r2)+.086*exp(-14.*r2);
   diffuseColor.a*=mix(spill,halo,lampPool.z)*max(0.,1.-r2);`)
 }
 poolMaterial.customProgramCacheKey=()=> 'borough-lantern-spill-v4'
 return {poolGeometry,poolMaterial}
}

export const CLUB_UNITS_PER_MAP_UNIT = 10

/** The club maps use metres. Keep the glow, lens and pool on the same arm. */
export function createClubStreetlights(sites: {x:number; z:number; heading:number}[]) {
  const {post,bulb} = createMapStreetlight()
  const {poolGeometry,poolMaterial} = createStreetlightSpill()
  const posts = new THREE.InstancedMesh(post, new THREE.MeshStandardMaterial({vertexColors:true,roughness:.8}), sites.length)
  const bulbs = new THREE.InstancedMesh(bulb, new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}), sites.length)
  const pools = new THREE.InstancedMesh(poolGeometry, poolMaterial, sites.length)
  const pose = new THREE.Object3D()
  pose.scale.setScalar(CLUB_UNITS_PER_MAP_UNIT)
  const colour = new THREE.Color(), softWhite = new THREE.Color('#fff0c8')
  sites.forEach(({x,z,heading},i) => {
    pose.rotation.y = heading
    pose.position.set(x,.10,z)
    pose.updateMatrix()
    posts.setMatrixAt(i,pose.matrix)
    pose.position.set(x + Math.sin(heading),4.90,z + Math.cos(heading))
    pose.updateMatrix()
    bulbs.setMatrixAt(i,pose.matrix)
    pose.position.y = .11
    pose.updateMatrix()
    pools.setMatrixAt(i,pose.matrix)
    colour.set('#ffda98').lerp(softWhite,Math.abs(Math.sin(x*.31+z*.18)))
    bulbs.setColorAt(i,colour)
    pools.setColorAt(i,colour)
  })
  return {posts,bulbs,pools}
}
