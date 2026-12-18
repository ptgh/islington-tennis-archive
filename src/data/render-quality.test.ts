import test from 'node:test';
import assert from 'node:assert/strict';
import {scenePixelRatio,createAdaptiveResolution,createLensFinish,applyViewFocus,fitBoroughHaze,LENS_FINISH,collectOcclusionExclusions} from '../scene/renderQuality.ts';
import {createMiniatureMaterials} from '../scene/miniatureMaterials.ts';
import * as THREE from 'three';

test('solid contact shading excludes blended, cutout and sprite surfaces without changing visibility',()=>{
 const scene=new THREE.Scene(),geometry=new THREE.BoxGeometry(),solid=new THREE.MeshBasicMaterial(),blend=new THREE.MeshBasicMaterial({transparent:true}),cutout=new THREE.MeshBasicMaterial({alphaTest:.4}),spriteMaterial=new THREE.SpriteMaterial();
 const fading=new THREE.MeshBasicMaterial({alphaHash:true,opacity:.4});
 const wall=new THREE.Mesh(geometry,solid),fence=new THREE.Mesh(geometry,blend),net=new THREE.Mesh(geometry,cutout),mixed=new THREE.Mesh(geometry,[solid,blend]),sprite=new THREE.Sprite(spriteMaterial),trim=new THREE.Mesh(geometry,fading);
 fence.visible=false;scene.add(wall,fence,net,mixed,sprite,trim);
 try{
  assert.deepEqual(collectOcclusionExclusions(scene),[fence,net,mixed,sprite,trim]);
  assert.equal(fence.visible,false);assert.equal(wall.visible,true);
 }finally{geometry.dispose();solid.dispose();blend.dispose();cutout.dispose();fading.dispose();spriteMaterial.dispose();}
});

test('render resolution respects phone and desktop pixel budgets',()=>{
 for(const [width,height,device] of [[390,844,3],[1280,900,2],[3840,2160,3],[760,1800,2]]){
  const ratio=scenePixelRatio(width,height,device);
  assert.ok(Number.isFinite(ratio)&&ratio>0);
  assert.ok(width*height*ratio*ratio<=(width<=760?3200000:8500000)+1);
  assert.ok(ratio<=device);
 }
});

test('adaptive resolution rewards sustained headroom and backs off under load',()=>{
 const quality=createAdaptiveResolution();
 let time=1;
 const run=(duration:number,interval:number,submission:number)=>{
  const end=time+duration;
  for(;time<end;time+=interval)quality.sample(time,submission);
 };
 run(4500,1000/60,5);
 assert.equal(quality.scale,1,'brief headroom must not resize buffers');
 run(1500,1000/60,5);
 assert.equal(quality.scale,1.05);
 run(1600,40,20);
 assert.equal(quality.scale,1,'sustained slow frames lower resolution');
 run(30000,40,20);
 assert.equal(quality.scale,.85);
 run(65000,1000/60,5);
 assert.equal(quality.scale,1.15);
 assert.ok(quality.stats.frameMs>0);
});

test('idle, hidden and isolated long gaps cannot drive adaptation',()=>{
 const quality=createAdaptiveResolution();
 for(let i=1;i<=200;i++){
  quality.sample(i*1000,100);
  quality.pause();
 }
 assert.equal(quality.scale,1);
 quality.sample(250000,2000);
 quality.sample(260000,2000);
 assert.equal(quality.scale,1);
});

test('club scheduling uses its existing 30 fps budget without a false downgrade',()=>{
 const quality=createAdaptiveResolution(1000/30);
 for(let i=1;i<300;i++)quality.sample(i*40,15);
 assert.ok(quality.scale>=1);
 const busy=createAdaptiveResolution();
 for(let i=1;i<300;i++)busy.sample(i*20,12);
 assert.equal(busy.scale,1,'hysteresis avoids repeated upgrades and downgrades');
});

test('adaptive pixel budgets stay bounded on phones, desktops and low-DPI screens',()=>{
 assert.equal(scenePixelRatio(1440,900,2,.7),1.4);
 assert.equal(scenePixelRatio(390,844,3,1.15),2.3);
 for(const [width,height,device] of [[390,844,3],[1440,900,2],[3840,2160,3],[1440,900,1]]){
  for(const scale of [.1,.7,1,1.15,5]){
   const ratio=scenePixelRatio(width,height,device,scale);
   assert.ok(ratio>0&&ratio<=device);
   assert.ok(width*height*ratio*ratio<=(width<=760?3200000:8500000)*1.15**2+1);
  }
 }
});

test('quality presets retain their promised detail bounds and switch without rebuilding',()=>{
 const quality=createAdaptiveResolution();
 assert.ok(quality.setPreset('high'));
 assert.equal(quality.scale,1.15);
 for(let i=1;i<=400;i++)quality.sample(i*40,25);
 assert.equal(quality.scale,1,'High preserves at least the original resolution budget');
 assert.ok(quality.setPreset('battery'));
 assert.equal(quality.scale,.8);
 for(let i=1;i<=1000;i++)quality.sample(20000+i*16.667,4);
 assert.equal(quality.scale,.85,'Battery saver cannot grow to a full-size buffer');
 assert.equal(quality.setPreset('battery'),false,'repeat renders must not reset adaptation');
 quality.setPreset('balanced');
 assert.equal(quality.scale,1);
});

test('sharper focus widens the sharp region and restores the original finish exactly',()=>{
 const lens=createLensFinish();
 const saturation=lens.uniforms.saturation.value,grain=lens.uniforms.grain.value;
 applyViewFocus(lens.uniforms,true);
 assert.ok(lens.uniforms.band.value>LENS_FINISH.band);
 assert.ok(lens.uniforms.blur.value<LENS_FINISH.blur);
 assert.equal(lens.uniforms.saturation.value,saturation);
 assert.equal(lens.uniforms.grain.value,grain);
 applyViewFocus(lens.uniforms,false);
 assert.equal(lens.uniforms.band.value,LENS_FINISH.band);
 assert.equal(lens.uniforms.blur.value,LENS_FINISH.blur);
});

test('miniature surfaces include repeatable relief and see-through netting',()=>{
 const finishes=createMiniatureMaterials();
 assert.ok(finishes.hardCourt.map&&finishes.hardCourt.bumpMap);
 assert.ok(finishes.grass.bumpMap&&finishes.ballast.bumpMap);
 assert.ok(finishes.timber.map);
 assert.ok(finishes.net.alphaMap&&finishes.net.alphaTest>0);
 const netBytes=finishes.net.alphaMap!.image.data;
 let coverage=0;for(let i=1;i<netBytes.length;i+=4)coverage+=netBytes[i]/255;
 coverage/=netBytes.length/4;
 assert.ok(finishes.net.transparent&&coverage*finishes.net.opacity>finishes.net.alphaTest,'averaged distant net wires remain visible and translucent');
 const data=finishes.net.alphaMap.image.data;
 assert.ok(data.includes(0)&&data.includes(255));
 finishes.dispose();finishes.dispose();
});
test('borough haze follows camera tilt, leaving the target clear and easing at either zoom extreme',()=>{
 const camera=new THREE.OrthographicCamera(-330,330,210,-210,1,3400)
 const fog=new THREE.Fog('#bacdd2'),target=new THREE.Vector3(80,0,-110)
 for(const offset of [new THREE.Vector3(275,480,475),new THREE.Vector3(620,395,60)]){
  camera.position.copy(target).add(offset)
  camera.lookAt(target)
  camera.updateMatrixWorld()
  function farEdge(zoom:number){
   camera.zoom=zoom
   camera.updateProjectionMatrix()
   fitBoroughHaze(fog,camera,target)
   assert.ok(fog.near>=offset.length()&&fog.far>fog.near)
   const ray=new THREE.Raycaster()
   ray.setFromCamera(new THREE.Vector2(0,1),camera)
   const point=ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0)),new THREE.Vector3())!
   return THREE.MathUtils.smoothstep(-point.applyMatrix4(camera.matrixWorldInverse).z,fog.near,fog.far)
  }
  const neighbourhood=farEdge(6)
  assert.ok(neighbourhood>.06&&neighbourhood<.2)
  assert.ok(farEdge(60)<.02,'street views remain clear')
  assert.ok(farEdge(.55)<neighbourhood,'the borough plan retains contrast')
 }
})

test('layered foliage stays deterministic, bounded and within the existing geometry budget',()=>{
 const first=createMiniatureMaterials(),second=createMiniatureMaterials()
 const geometry=first.foliageGeometry,positions=geometry.getAttribute('position'),normals=geometry.getAttribute('normal')
 assert.ok(positions.count/3<=336,'richer crowns must not increase per-instance triangle cost')
 assert.ok(first.foliageShadowGeometry.getAttribute('position').count/3<=120,'clustered shadow proxies remain low poly')
 assert.ok(first.shrubGeometry.getAttribute('position').count/3<=80,'garden planting has a separate small geometry budget')
 assert.equal(normals.count,positions.count)
 assert.equal(geometry.getAttribute('uv').count,positions.count)
 const uv=geometry.getAttribute('uv')
 for(let i=0;i<positions.count;i+=3){
  const area=(uv.getX(i+1)-uv.getX(i))*(uv.getY(i+2)-uv.getY(i))-(uv.getX(i+2)-uv.getX(i))*(uv.getY(i+1)-uv.getY(i))
  assert.ok(Math.abs(area)>1e-6,'each bough facet samples a patch of leaves')
 }
 assert.equal(geometry.getAttribute('color').count,positions.count)
 const leafKinds=geometry.getAttribute('foliageLeaf')
 assert.equal(leafKinds.count,positions.count)
 assert.ok(Array.from(leafKinds.array).every(n=>n===0||n===1))
 assert.ok(Array.from(leafKinds.array).filter(n=>n===1).length/6>=60,'overlapping folded leaves supply silhouette detail')
 const repeat=first.foliage.map!.repeat
 for(let i=0;i<positions.count;i+=3)if(leafKinds.getX(i)){
  for(let k=1;k<3;k++){
   assert.ok(Math.abs(uv.getX(i+k)-uv.getX(i))*repeat.x<.5,'a folded tip samples a local patch of leaves')
   assert.ok(Math.abs(uv.getY(i+k)-uv.getY(i))*repeat.y<.5)
  }
 }
 assert.ok(Array.from(first.shrubGeometry.getAttribute('foliageLeaf').array).every(n=>n===0),'low planting stays a shaded mass')
 const shrub=first.shrubGeometry.getAttribute('position')
 for(let i=0;i<shrub.count;i++){
  const radius=Math.hypot(shrub.getX(i),shrub.getY(i),shrub.getZ(i))
  assert.ok(radius>.8&&radius<=1.00001,'garden foliage stays within its planted radius')
 }
 for(let i=0;i<positions.count;i++){
  const values=[positions.getX(i),positions.getY(i),positions.getZ(i),normals.getX(i),normals.getY(i),normals.getZ(i)]
  assert.ok(values.every(Number.isFinite))
  assert.ok(Math.max(...values.slice(0,3).map(Math.abs))<1.3,'crown retains its existing planting envelope')
  assert.ok(Math.abs(Math.hypot(...values.slice(3))-1)<1e-5)
 }
 assert.deepEqual(positions.array,second.foliageGeometry.getAttribute('position').array)
 const alpha=first.foliage.alphaMap!
 assert.equal(first.foliageDepth.alphaMap,alpha,'visible and full-depth leaf cutouts share their owned mask')
 assert.equal(first.foliageShadowDepth.alphaTest,0,'low-poly shadow proxies keep the cheap opaque pass')
 const pixels=(alpha.image as {data:Uint8Array}).data
 const gaps=pixels.filter((v,i)=>i%4===1&&v/255<first.foliage.alphaTest).length*4/pixels.length
 assert.ok(gaps>.03&&gaps<.25,'leaf clusters leave occasional gaps without a heavily perforated canopy')
 let coverage=0;for(let i=1;i<pixels.length;i+=4)coverage+=pixels[i]/255
 assert.ok(coverage/(pixels.length/4)>first.foliage.alphaTest,'distant averaged mip levels retain the crown')
 let alphaReleased=0;alpha.addEventListener('dispose',()=>alphaReleased++)
 let released=0;geometry.addEventListener('dispose',()=>released++)
 first.dispose();first.dispose();second.dispose()
 assert.equal(released,1);assert.equal(alphaReleased,1)
});
test('lens finish keeps a sharp centre band and soft tilt-shift edges',async()=>{
 const {createLensFinish,LENS_FINISH}=await import('../scene/renderQuality.ts');
 const lens=createLensFinish();
 assert.ok(LENS_FINISH.band>0&&LENS_FINISH.band<.5);
 assert.ok(lens.uniforms.blur.value>0&&lens.uniforms.vignette.value<.5);
});

test('foliage transmission retains wind and uses the existing shadowed direct light',()=>{
 const finishes=createMiniatureMaterials(.1)
 try{
  const shader={vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader,uniforms:{}}
  finishes.foliage.onBeforeCompile(shader as Parameters<typeof finishes.foliage.onBeforeCompile>[0],{} as THREE.WebGLRenderer)
  assert.match(shader.vertexShader,/attribute float foliageLeaf/)
  assert.match(shader.vertexShader,/miniatureWindTime/)
  assert.match(shader.fragmentShader,/directLight.color \* \(.018 \+ .102 \* leafTransmission\)/)
  assert.match(shader.fragmentShader,/directLight.color \*= .*getShadow/,'existing shadow attenuation remains ahead of the leaf light')
  assert.equal(finishes.foliage.transparent,false,'leaves add no transparent rendering pass')
  const depth={vertexShader:THREE.ShaderLib.depth.vertexShader,fragmentShader:THREE.ShaderLib.depth.fragmentShader,uniforms:{}}
  finishes.foliageShadowDepth.onBeforeCompile(depth as Parameters<typeof finishes.foliageShadowDepth.onBeforeCompile>[0],{} as THREE.WebGLRenderer)
  assert.match(depth.vertexShader,/miniatureWindTime/)
  assert.match(depth.fragmentShader,/length\(crownOffset\)/,'coverage fades towards each canopy edge')
  assert.doesNotMatch(depth.fragmentShader,/gl_FragCoord\.xy/,'dapple stays fixed to the tree as the camera moves')
  assert.doesNotMatch(shader.fragmentShader,/crownOffset/,'the visible crown remains intact')
 }finally{finishes.dispose()}
})

test('streamed occlusion exclusions follow cell arrival and eviction without rescanning retained cells',async()=>{
 const {createOcclusionExclusionTracker}=await import('../scene/renderQuality.ts')
 const root=new THREE.Group(),first=new THREE.Group(),second=new THREE.Group(),replacement=new THREE.Group()
 const geometry=new THREE.PlaneGeometry(),leaf=new THREE.MeshBasicMaterial({alphaTest:.3}),solid=new THREE.MeshBasicMaterial()
 const canopy=new THREE.Mesh(geometry,leaf),wall=new THREE.Mesh(geometry,solid),hidden=new THREE.Mesh(geometry,leaf),next=new THREE.Mesh(geometry,leaf)
 first.add(canopy,wall);second.add(hidden);replacement.add(next);hidden.visible=false
 let scans=0;const traverse=first.traverse.bind(first)
 first.traverse=callback=>{scans++;traverse(callback)}
 const exclusions=createOcclusionExclusionTracker(root)
 try{
  assert.deepEqual(exclusions(),[])
  root.add(first)
  const initial=exclusions();assert.deepEqual(initial,[canopy]);assert.equal(scans,1)
  assert.equal(exclusions(),initial,'unchanged membership reuses the cached list')
  root.add(second);assert.deepEqual(exclusions(),[canopy,hidden]);assert.equal(scans,1,'cell arrival does not rescan existing geometry')
  first.visible=false;assert.deepEqual(exclusions(),[canopy,hidden]);assert.equal(scans,1)
  assert.equal(hidden.visible,false,'tracking never changes visibility')
  root.remove(first);root.add(replacement)
  assert.deepEqual(exclusions(),[hidden,next],'equal-count replacement removes evicted cell references')
  root.remove(second,replacement);assert.deepEqual(exclusions(),[])
  root.add(first);assert.deepEqual(exclusions(),[canopy]);assert.equal(scans,2,'a reattached group is scanned afresh after eviction')
 }finally{geometry.dispose();leaf.dispose();solid.dispose()}
})

test('a machine holding its frame rate keeps full resolution however long draw submission takes',()=>{
 const quality=createAdaptiveResolution();
 for(let i=1;i<=1200;i++)quality.sample(i*19,16);
 assert.equal(quality.scale,1.15,'19 ms frames are headroom; cutting pixels cannot shorten CPU work');
});

