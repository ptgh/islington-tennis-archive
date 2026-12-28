import * as THREE from 'three'
import { boroughGeography } from './boroughGeometry.ts'
import { projectPoint } from './courtGeometry.ts'

/** Neighbouring areas the source map reaches into. Names only: their outlines are not stored. */
export const BOROUGH_NEIGHBOURS=[
 {name:'Camden',lat:51.542,lng:-.144},
 {name:'Haringey',lat:51.5765,lng:-.102},
 {name:'Hackney',lat:51.558,lng:-.0805},
 {name:'City of London',lat:51.518,lng:-.095},
].map(place=>{const [x,z]=projectPoint(place.lng,place.lat);return {...place,x,z}})

/** Above this zoom the neighbour names are off the point: the view is a single street. */
export const NEIGHBOUR_LABEL_MAX_ZOOM=8
const LINE_PIXELS=2.2,WASH_REACH=6000
const DAY={wash:'#efe8d4',washOpacity:.05,line:'#fff4d2',lineOpacity:.85,trace:'#ffcf5e'}
const NIGHT={wash:'#14242a',washOpacity:.1,line:'#d9cfae',lineOpacity:.55,trace:'#ffe2a0'}
/** A pen stroke travels the whole boundary once per lap, leaving a fading tail behind it. */
const TRACE_LAP_SECONDS=16,TRACE_TAIL=.16

/** Full strength at map scale; gone by street scale, where the flat overlay would cross façades. */
export function boundaryStrength(zoom:number){return 1-THREE.MathUtils.smoothstep(zoom,10,20)}
/** The wash is for reading the map; by the time you are looking at a place it has gone. */
export function washStrength(zoom:number){return 1-THREE.MathUtils.smoothstep(zoom,6,12)}
/** Above the ground layers but below every court surface, building and tree, so the
 * depth test leaves anything standing on the map at full strength. */
const WASH_HEIGHT=.012

/** Ring of the borough, kept separate so tests can check the same points the mesh uses. */
export function washGeometry(ring:number[][]){
 const shape=new THREE.Shape([[-WASH_REACH,-WASH_REACH],[WASH_REACH,-WASH_REACH],[WASH_REACH,WASH_REACH],[-WASH_REACH,WASH_REACH]].map(([x,y])=>new THREE.Vector2(x,y)))
 shape.holes.push(new THREE.Path(ring.slice(0,-1).map(([x,z])=>new THREE.Vector2(x,-z))))
 const geometry=new THREE.ShapeGeometry(shape);geometry.rotateX(-Math.PI/2);geometry.translate(0,WASH_HEIGHT,0);return geometry
}

/** Share the two sides of each bend so the line stays closed as its width changes. */
function ribbonGeometry(ring:number[][]){
 const positions:number[]=[],sides:number[]=[],along:number[]=[],indices:number[]=[]
 const distance=[0]
 const normals=ring.slice(1).map(([x,z],i)=>{
  const normal=new THREE.Vector2(ring[i][1]-z,x-ring[i][0])
  distance.push(distance[i]+normal.length())
  return normal.normalize()
 })
 const perimeter=distance[normals.length]
 const join=new THREE.Vector2()
 for(let i=0;i<ring.length;i++){
  // Bisect the corner, limiting the mitre at sharp turns. Duplicate only
  // the seam so the highlight has both the start and the end of its lap.
  const incoming=normals[(i+normals.length-1)%normals.length],outgoing=normals[i%normals.length]
  join.addVectors(incoming,outgoing).normalize()
  join.divideScalar(Math.max(.5,join.dot(outgoing)))
  const [x,z]=ring[i],place=distance[i]/perimeter
  positions.push(x,.07,z,x,.07,z)
  sides.push(join.x,join.y,-join.x,-join.y)
  along.push(place,place)
  const first=2*i
  if(i<normals.length)indices.push(first,first+1,first+2,first+1,first+3,first+2)
 }
 const geometry=new THREE.BufferGeometry()
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
 geometry.setAttribute('edgeSide',new THREE.Float32BufferAttribute(sides,2))
 geometry.setAttribute('edgeAlong',new THREE.Float32BufferAttribute(along,1))
 geometry.setIndex(indices);return geometry
}

/** Outside Islington recedes a little; inside is left exactly as rendered. */
export function createBoroughBoundary(){
 const root=new THREE.Group();root.name='Islington boundary'
 const ring=boroughGeography.boundary
 const overlay=(depthTest:boolean)=>new THREE.MeshBasicMaterial({transparent:true,depthTest,depthWrite:false,fog:false,side:THREE.DoubleSide})
 const washMaterial=overlay(true),lineMaterial=overlay(false),halfWidth={value:.5},tracePlace={value:-1},traceColor={value:new THREE.Color(DAY.trace)}
 lineMaterial.onBeforeCompile=shader=>{
  shader.uniforms.boundaryHalfWidth=halfWidth;shader.uniforms.boundaryTrace=tracePlace;shader.uniforms.boundaryTraceColor=traceColor
  shader.vertexShader='attribute vec2 edgeSide;\nattribute float edgeAlong;\nuniform float boundaryHalfWidth;\nuniform float boundaryTrace;\nvarying float boundaryGlow;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   boundaryGlow=boundaryTrace<0.0?0.0:pow(max(0.0,1.0-fract(boundaryTrace-edgeAlong)/${TRACE_TAIL.toFixed(3)}),2.0);
   transformed.xz+=edgeSide*boundaryHalfWidth*(1.0+boundaryGlow*.9);`)
  shader.fragmentShader='varying float boundaryGlow;\nuniform vec3 boundaryTraceColor;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   diffuseColor.rgb=mix(diffuseColor.rgb,boundaryTraceColor,boundaryGlow);
   diffuseColor.a=min(1.0,diffuseColor.a*(1.0+boundaryGlow*.6));`)
 }
 lineMaterial.customProgramCacheKey=()=>'borough-boundary-ribbon-v2'
 const wash=new THREE.Mesh(washGeometry(ring),washMaterial);wash.name='Outside Islington wash';wash.renderOrder=30;wash.frustumCulled=false
 const line=new THREE.Mesh(ribbonGeometry(ring),lineMaterial);line.name='Islington boundary line';line.renderOrder=31;line.frustumCulled=false
 root.add(wash,line)
 let palette=DAY,strength=1,washFade=1,clock=0
 function apply(){
  washMaterial.color.set(palette.wash);lineMaterial.color.set(palette.line);traceColor.value.set(palette.trace)
  washMaterial.opacity=palette.washOpacity*washFade;lineMaterial.opacity=palette.lineOpacity*strength
  wash.visible=washFade>.001;line.visible=strength>.001
 }
 apply()
 return {root,
  setView(camera:THREE.OrthographicCamera,zoom:number,cssWidth:number){
   strength=boundaryStrength(zoom);washFade=washStrength(zoom);halfWidth.value=LINE_PIXELS*(camera.right-camera.left)/zoom/cssWidth/2;apply()
  },
  setNight(value:boolean){palette=value?NIGHT:DAY;apply()},
  /** Advances only while the world runs, so Pause holds the stroke where it is. */
  animate(delta:number){clock=(clock+delta/TRACE_LAP_SECONDS)%1;tracePlace.value=clock},
  dispose(){wash.geometry.dispose();line.geometry.dispose();washMaterial.dispose();lineMaterial.dispose()},
 }
}
