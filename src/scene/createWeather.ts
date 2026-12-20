import * as THREE from 'three';
export type WeatherSceneKind = 'clear' | 'cloud' | 'rain' | 'snow';

export const mapViewHeight = (width:number) => width <= 760 ? 440 : 420;

/** Compare the ground in view, independent of the camera's home framing. */
export function weatherZoom(camera:THREE.OrthographicCamera, width:number, unitsPerMapUnit:number) {
  return camera.zoom * mapViewHeight(width) * unitsPerMapUnit / (camera.top-camera.bottom);
}

/** Fixed world positions: camera gestures never change the weather's ground footprint. */
export function createWeather(unitsPerMapUnit = 1) {
  const root = new THREE.Group();
  root.name = 'Neighbourhood weather';
  root.scale.setScalar(unitsPerMapUnit);
  const clouds = new THREE.Group();
  root.add(clouds);
  // Soft, shaded density maps replace overlapping transparent solid spheres.
  // One owned texture is shared by all cloud layers; no downloads or new passes.
  const size=256,pixels=new Uint8Array(size*size*4);
  const hash=(x:number,y:number)=>{let n=Math.imul(x,374761393)+Math.imul(y,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
  const field=(x:number,y:number,scale:number)=>{
    const a=Math.floor(x/scale),b=Math.floor(y/scale),u=x/scale-a,v=y/scale-b;
    const sx=u*u*(3-2*u),sy=v*v*(3-2*v);
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(hash(a,b),hash(a+1,b),sx),THREE.MathUtils.lerp(hash(a,b+1),hash(a+1,b+1),sx),sy);
  };
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size-.5,v=y/size-.5;
    let density=0;
    for(const [cx,cy,rx,ry] of [[-.28,-.08,.24,.17],[-.13,.12,.20,.27],[.08,.05,.25,.24],[.30,-.10,.18,.15],[.02,-.17,.34,.13]])density+=Math.exp(-(((u-cx)/rx)**2+((v-cy)/ry)**2)*2);
    const texture=field(x,y,31)*.55+field(x,y,12)*.3+field(x,y,5)*.15;
    // Gradual optical density keeps overlapping layers airy instead of
    // flattening their centres into bright opaque ribbons. Feather every
    // texture border so rotating a bank never reveals its rectangular card.
    const edge=1-THREE.MathUtils.smoothstep(Math.max(Math.abs(u),Math.abs(v)),.38,.50);
    const alpha=(1-Math.exp(-Math.max(0,density+(texture-.5)*.32)*.9))*.78*edge;
    const shade=209+y/size*20+(texture-.5)*12,offset=(y*size+x)*4;
    pixels.set([shade,shade+2,shade+3,alpha*235],offset);
  }
  const cloudMap=new THREE.DataTexture(pixels,size,size,THREE.RGBAFormat);
  cloudMap.name='Soft optical-density clouds';
  cloudMap.colorSpace=THREE.SRGBColorSpace;cloudMap.magFilter=THREE.LinearFilter;cloudMap.minFilter=THREE.LinearMipmapLinearFilter;cloudMap.generateMipmaps=true;cloudMap.needsUpdate=true;
  const cloudMaterial = new THREE.SpriteMaterial({map:cloudMap,color:'#eef0ee',transparent:true,opacity:.38,depthWrite:false,fog:true});
  const underside = cloudMaterial.clone();underside.color.set('#8c9a9f');
  const cells = [{x:90,z:-120,s:1},{x:-140,z:60,s:.9},{x:190,z:180,s:.85},{x:-70,z:-300,s:1.1},{x:35,z:340,s:.85}];
  const banks:{group:THREE.Group;top:THREE.SpriteMaterial;bottom:THREE.SpriteMaterial}[]=[];
  for(const [index,cell] of cells.entries()){
    const group=new THREE.Group();group.position.set(cell.x,74,cell.z);group.scale.setScalar(cell.s);
    const top=cloudMaterial.clone(),bottom=underside.clone();top.rotation=(index-2)*.035;banks.push({group,top,bottom});
    for(const [x,y,z,width,height,dark] of [[0,-5,0,100,25,1],[-16,7,2,76,42,0],[22,1,-3,68,32,0]]){
      const cloud=new THREE.Sprite(dark?bottom:top);cloud.position.set(x,y,z);cloud.scale.set(width,height,1);group.add(cloud);
    }
    clouds.add(group);
  }
  let seed=72;
  const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  const drops=Array.from({length:1600},(_,i)=>{const c=cells[i%cells.length];return {x:i<100?c.x+(random()-.5)*88*c.s:(random()-.5)*940,z:i<100?c.z+(random()-.5)*43*c.s:(random()-.5)*940,phase:random(),speed:.65+random()*.5,length:3.5+random()*3};});
  const positions=new Float32Array(drops.length*6);
  const rainGeometry=new THREE.BufferGeometry();rainGeometry.setAttribute('position',new THREE.BufferAttribute(positions,3).setUsage(THREE.DynamicDrawUsage));
  const rainMaterial=new THREE.LineBasicMaterial({color:'#b0c1c9',transparent:true,opacity:.48,depthWrite:false});
  const rain=new THREE.LineSegments(rainGeometry,rainMaterial);rain.frustumCulled=false;root.add(rain);
  const rippleGeometry=new THREE.RingGeometry(.7,1,12);
  const rippleMaterial=new THREE.MeshBasicMaterial({color:'#c1d6cb',transparent:true,opacity:.35,side:THREE.DoubleSide,depthWrite:false});
  const ripples=new THREE.InstancedMesh(rippleGeometry,rippleMaterial,100);ripples.frustumCulled=false;root.add(ripples);
  const snowGeometry=new THREE.BufferGeometry();snowGeometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array(drops.length*3),3).setUsage(THREE.DynamicDrawUsage));
  const snowMaterial=new THREE.PointsMaterial({color:'#fafaf0',size:.8,transparent:true,opacity:.8,depthWrite:false});
  const snow=new THREE.Points(snowGeometry,snowMaterial);snow.frustumCulled=false;root.add(snow);
  // Each successive field covers less ground. A single 48 m court needs
  // closer drops than a whole park, even with the same pixel ratio.
  const detail=[
    {span:120,height:6,trail:.057,size:2},
    {span:36,height:4,trail:.031,size:2.6},
    {span:12,height:3,trail:.015,size:3.2},
  ].map(({span,height,trail,size},layer)=>{
    const seeds=drops.slice(100+layer*375,850+layer*375);
    const geometry=new THREE.BufferGeometry();
    const vertices=new THREE.BufferAttribute(new Float32Array(seeds.length*6),3).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('position',vertices);
    const streaks=new THREE.LineSegments(geometry,rainMaterial.clone());
    const flakes=new THREE.Points(geometry,snowMaterial.clone());
    flakes.material.size=size;
    streaks.material.color.set('#d2e0ee');
    streaks.visible=flakes.visible=streaks.frustumCulled=flakes.frustumCulled=false;
    root.add(streaks,flakes);
    // Only wrap at the edge of a tile. Panning never drags the rain along.
    const wrap=(p:number,center:number)=>p+span*Math.round((center-p)/span);
    function update(alpha:number,centerX:number,centerZ:number) {
      streaks.visible=kind==='rain'&&alpha>0;
      flakes.visible=kind==='snow'&&alpha>0;
      if(!streaks.visible&&!flakes.visible)return;
      streaks.material.opacity=.67*alpha;
      flakes.material.opacity=.74*alpha;
      const stride=flakes.visible?1:2;
      geometry.setDrawRange(0,seeds.length*stride);
      for(const [i,drop] of seeds.entries()){
        const speed=drop.speed*(flakes.visible?.12:.9);
        const y=height-(drop.phase*height+elapsed*speed)%height;
        const offset=y*drift/65;
        const sway=flakes.visible?Math.sin(elapsed+drop.phase*20)*.13:0;
        const x=wrap(drop.x*span/940-offset+sway,centerX);
        const z=wrap(drop.z*span/940-offset*.35,centerZ);
        vertices.setXYZ(i*stride,x,y,z);
        if(streaks.visible){
          const length=drop.length*trail;
          vertices.setXYZ(i*stride+1,x-drift*length/65,y+length,z-drift*.35*length/65);
        }
      }
      vertices.needsUpdate=true;
    }
    return {update,dispose(){geometry.dispose();streaks.material.dispose();flakes.material.dispose();}};
  });
  const dummy=new THREE.Object3D();
  let kind:WeatherSceneKind='clear',elapsed=0,drift=0,previous:number|undefined;
  function setKind(next:WeatherSceneKind){
    if(kind===next)return;kind=next;root.visible=next!=='clear';rain.visible=ripples.visible=next==='rain';snow.visible=next==='snow';
    for(const bank of banks)bank.top.color.set(next==='rain'?'#d5dfdc':'#f0f1eb');
    clouds.scale.y=next==='cloud'?1.12:1;
  }
  // Keep court surfaces readable through weather, including after rotating the map.
  // Only opacity changes: the clouds and rain retain their world-space positions.
  const projected=new THREE.Vector3();
  function setView(camera:THREE.Camera,zoom:number,courts:THREE.Vector3[],target={x:0,z:0}){
    camera.updateMatrixWorld();root.updateMatrixWorld(true);
    const visibleCourts=courts.map(point=>point.clone().project(camera));
    const distanceFade=THREE.MathUtils.lerp(1,.2,THREE.MathUtils.smoothstep(zoom,1.7,6));
    for(const bank of banks){
      let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
      for(const x of [-54,54])for(const z of [-30,30])for(const y of [-8,28]){
        projected.set(x,y,z).applyMatrix4(bank.group.matrixWorld).project(camera);
        left=Math.min(left,projected.x);right=Math.max(right,projected.x);
        top=Math.min(top,projected.y);bottom=Math.max(bottom,projected.y);
      }
      const acrossCourt=visibleCourts.some(p=>p.x>left-.07&&p.x<right+.07&&p.y>top-.1&&p.y<bottom+.1&&p.z>-1&&p.z<1);
      const clearance=acrossCourt?.14:1;
      bank.top.opacity=.38*distanceFade*clearance;
      bank.bottom.opacity=(kind==='rain'?.16:.08)*distanceFade*clearance;
    }
    // A portrait crop contains fewer drops for the same vertical span.
    // Scale by the square root of the area ratio, keeping wide views unchanged.
    const aspect=camera instanceof THREE.OrthographicCamera?(camera.right-camera.left)/(camera.top-camera.bottom):1;
    const densityZoom=zoom/Math.sqrt(THREE.MathUtils.clamp(aspect,.4,1));
    const street=THREE.MathUtils.smoothstep(densityZoom,3,9);
    const park=THREE.MathUtils.smoothstep(densityZoom,10,22);
    const court=THREE.MathUtils.smoothstep(densityZoom,36,64);
    rain.visible=ripples.visible=kind==='rain'&&street<1;
    snow.visible=kind==='snow'&&street<1;
    rainMaterial.opacity=.48*(1-street);
    rippleMaterial.opacity=.35*(1-street);
    snowMaterial.opacity=.8*(1-street);
    const x=target.x/unitsPerMapUnit,z=target.z/unitsPerMapUnit;
    detail[0].update(street*(1-park),x,z);
    detail[1].update(park*(1-court),x,z);
    detail[2].update(court,x,z);
  }
  function animate(seconds:number,running:boolean,windStrength=.18){
    const dt=previous===undefined?0:Math.min(.05,Math.max(0,seconds-previous));previous=seconds;
    if(running)elapsed+=dt;
    if(kind==='clear'||kind==='cloud')return;
    // A stable illustrative wind axis, with measured strength and slow gusts.
    // Anchor each trajectory at its landing point so gusts do not slide ripples.
    const wind=THREE.MathUtils.clamp(Number.isFinite(windStrength)?windStrength:.18,0,.34);
    drift=(.3+wind*32)*(.86+.14*Math.sin(elapsed*.7));
    const snowPositions=snowGeometry.attributes.position.array as Float32Array;
    drops.forEach((drop,i)=>{
      const phase=(drop.phase+elapsed*drop.speed*(kind==='snow'?.07:.4))%1;
      const y=65*(1-phase)+.4;
      const x=drop.x-(1-phase)*drift,z=drop.z-(1-phase)*drift*.35;
      positions.set([x,y,z,x-drift*drop.length/65,y+drop.length,z-drift*.35*drop.length/65],i*6);
      snowPositions.set([x+Math.sin(elapsed+drop.phase*20)*2,y,z],i*3);
      if(i<100){const scale=.15+phase*1.1;dummy.position.set(drop.x,.4,drop.z);dummy.rotation.x=-Math.PI/2;dummy.scale.setScalar(scale);dummy.updateMatrix();ripples.setMatrixAt(i,dummy.matrix);}
    });
    rainGeometry.attributes.position.needsUpdate=true;snowGeometry.attributes.position.needsUpdate=true;ripples.instanceMatrix.needsUpdate=true;
  }
  root.visible=false;setKind('rain');animate(0,false);
  return {root,setKind,setView,animate,dispose(){detail.forEach(layer=>layer.dispose());banks.forEach(bank=>{bank.top.dispose();bank.bottom.dispose();});cloudMap.dispose();cloudMaterial.dispose();underside.dispose();rainGeometry.dispose();rainMaterial.dispose();rippleGeometry.dispose();rippleMaterial.dispose();snowGeometry.dispose();snowMaterial.dispose();}};
}
