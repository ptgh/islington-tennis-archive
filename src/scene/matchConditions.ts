import * as T from 'three'
import { createMapFloodlight } from './mapFurniture.ts'
import { scorePanel } from './matchStadium.ts'
import { applySceneGrade, SCENE_GRADE } from './renderQuality.ts'

// An illustrative indoor court, independent of the two surveyed outdoor
// pitches. Leave the roof open and cut away the wall nearest each camera.
export function indoorHall() {
  const root=new T.Group()
  const board=scorePanel('Islington Tennis Centre',false,'#386b73')
  const cube=new T.BoxGeometry()
  const finish=new T.MeshStandardMaterial({roughness:.88})
  const glass=new T.MeshBasicMaterial({color:'#fff8de'})
  function wall(length:number,x:number,z:number,yaw:number,back=false){
    const group=new T.Group()
    group.position.set(x,0,z)
    group.rotation.y=yaw
    root.add(group)
    const pieces:{matrix:T.Matrix4;colour:string}[]=[]
    const strips:T.Matrix4[]=[]
    const panel=(x:number,y:number,z:number,w:number,h:number,d:number,colour:string,tilt=0)=>{
      const matrix=new T.Matrix4().makeRotationZ(tilt).scale(new T.Vector3(w,h,d)).setPosition(x,y,z)
      pieces.push({matrix,colour})
    }
    panel(0,4,-.12,length,8,.2,'#76898c')
    panel(0,1.31,.03,length,2.62,.12,'#1b4750')
    panel(0,.095,.12,length,.19,.09,'#14333c')
    panel(0,2.62,.12,length,.055,.12,'#d5ad75')
    panel(0,3.92,.02,length,.17,.18,'#344652')
    panel(0,5.98,.02,length,.14,.18,'#344652')
    panel(0,6.94,.04,length,.18,.23,'#d3d5c9')
    const bays=back?6:10, step=length/bays
    for(let i=0;i<bays;i++){
      const centre=step*(i+.5)-length/2
      // Translucent upper glazing, steel truss webs and pleated rebound curtains.
      panel(centre,4.96,0,step-.1,1.87,.08,'#b4d2d8')
      for(let j=-1;j<=1;j++)panel(centre+j*step/4,4.96,.06,.035,1.9,.08,'#677d81')
      for(let j=0;j<16;j++){
        const u=centre+step*((j+.5)/16-.5)
        panel(u,3.25,0,.028,1.19,.08,'#586e74')
        if(!back)panel(u,1.37,.1,.085,2.4,.04,'#214d55')
      }
      for(const sign of [-1,1])panel(centre+sign*step/4,6.46,.07,Math.hypot(step/2,.92),.074,.12,'#a6b4b0',sign*Math.atan2(.92,step/2))
      panel(centre-step/2,4,.04,.13,8,.23,'#435862')
      panel(centre-step/2,1.39,.19,.21,2.78,.15,'#173e48')
      panel(centre,3.64,.24,2.5,.18,.46,'#45535a')
      strips.push(new T.Matrix4().makeScale(2.38,.085,.23).setPosition(centre,3.59,.38))
    }
    if(back){
      panel(0,1.55,.31,4.81,1.62,.16,'#112b34')
      const sign=new T.Mesh(new T.PlaneGeometry(4.65,1.48),new T.MeshBasicMaterial({map:board.texture}))
      sign.position.set(0,1.55,.4)
      group.add(sign)
      for(const s of [-1,1]){
        panel(7.7*s,1.14,.21,1.42,2.28,.1,'#93aaa7')
        panel(7.7*s,1.12,.28,1.27,2.2,.1,'#24424e')
        panel(7.7*s,1.63,.34,.83,.7,.025,'#8da6ab')
        panel(7.7*s,1.02,.37,1.13,.065,.08,'#cfccc1')
      }
    }
    const structure=new T.InstancedMesh(cube,finish,pieces.length)
    pieces.forEach(({matrix,colour},i)=>{
      structure.setMatrixAt(i,matrix)
      structure.setColorAt(i,new T.Color(colour))
    })
    const lamps=new T.InstancedMesh(cube,glass,strips.length)
    strips.forEach((matrix,i)=>lamps.setMatrixAt(i,matrix))
    group.add(structure,lamps)
    return group
  }
  wall(19.2,-16,0,Math.PI/2,true)
  wall(32,0,-9.6,0)
  const side=wall(32,0,9.6,Math.PI)
  // Bake a narrow wall shadow and soft pools under the strip lights into
  // the apron. Keep the centre free for the game's own markings.
  const surface=new T.PlaneGeometry(32,19.2,96,60)
  const vertices=surface.getAttribute('position'),tints=new Float32Array(vertices.count*3)
  const tint=new T.Color('#345e60')
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i),z=vertices.getY(i)
    const edge=Math.min(16+x,9.6-Math.abs(z))
    const pool=(1-Math.cos(Math.PI*(edge===16+x?z:x)/1.6))*.07
    const value=1-.55*Math.exp(-edge*3)+pool*Math.exp(-.45*(edge-1.6)**2)
    tint.clone().multiplyScalar(value).toArray(tints,i*3)
  }
  surface.setAttribute('color',new T.BufferAttribute(tints,3))
  const apron=new T.Mesh(surface,new T.MeshStandardMaterial({vertexColors:true,roughness:.67}))
  apron.rotation.x=-Math.PI/2
  apron.position.y=-.018
  apron.receiveShadow=true
  root.add(apron)
  return {root,board,side,background:new T.Color('#19313a')}
}

// Reuse the borough's Blender mast and downlights. The inset is already
// surrounded by the mapped posts, so only show extra hardware in Full view.
function floodlights(){
  const root=new T.Group(),poles=new T.Group()
  root.add(poles)
  const {housing,lens}=createMapFloodlight()
  const paint=new T.MeshStandardMaterial({color:'#41585a'}),lamp=new T.MeshBasicMaterial({color:'#fff8da'})
  for(const s of [-1,1])for(const end of [-1,1]){
    for(const [geo,mat] of [[housing,paint],[lens,lamp]] as const){
      const mesh=new T.Mesh(geo,mat)
      mesh.position.set(end*10.4,0,s*9.54)
      mesh.rotation.y=-s*Math.PI/2
      poles.add(mesh)
    }
    const spot=new T.SpotLight('#eff6ff',190,29,1.04,.89,2)
    spot.position.set(end*10.4,6.6,s*9.1)
    spot.target.position.set(end*6,0,s*1.8)
    root.add(spot,spot.target)
  }
  return {root,poles}
}

function shower(){
  const material=new T.MeshBasicMaterial({color:'#dcebf5',transparent:true,opacity:.37,depthWrite:false})
  const drops=new T.InstancedMesh(new T.BoxGeometry(.012,.21,.012),material,980)
  const matrix=new T.Matrix4().makeRotationX(.14)
  drops.frustumCulled=false
  drops.instanceMatrix.setUsage(T.DynamicDrawUsage)
  function fall(time:number,delay:boolean){
    drops.count=delay?980:440
    for(let i=0;i<drops.count;i++){
      const h=8-((i*.7341+time*(6.3+i%5*.4))%8)
      matrix.setPosition(i*13.271%26-13,h,i*7.312%15-8+h*.14)
      drops.setMatrixAt(i,matrix)
    }
    drops.instanceMatrix.needsUpdate=true
  }
  return {drops,fall}
}

// The physics clock advances by .8 per wall second. A day takes 24
// unpaused minutes. Use the visitor's hour, independent of London listings.
export function matchLight(start:number,time:number){
  const hour=(start+time/48)%24
  const height=Math.sin((hour-6)*Math.PI/12)
  const night=1-T.MathUtils.smoothstep(height,-.19,.12)
  const low=(1-night)*(1-T.MathUtils.smoothstep(height,.08,.57))
  const direction=Math.cos((hour-6)*Math.PI/12)
  return {hour,night,height,low,direction}
}

export function matchWeather(renderer:T.WebGLRenderer,scene:T.Scene,sky:T.HemisphereLight,sun:T.DirectionalLight,floor:T.MeshStandardMaterial){
  let lights:ReturnType<typeof floodlights>|undefined,rain:ReturnType<typeof shower>|undefined
  let current=''
  const still=matchMedia('(prefers-reduced-motion: reduce)')
  let shadeAt=0, visibility=0
  const shade={value:new T.Vector4()}
  // Multiply the painted surface by shade only. A single scalloped cloud
  // travels through court UVs, so it cannot spill outside the mapped pitch.
  floor.onBeforeCompile=shader=>{
    shader.uniforms.uShade=shade
    shader.fragmentShader='uniform vec4 uShade;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 turf = vMapUv - .5;
      float lane = turf.x + .34*turf.y*uShade.y;
      float branch = smoothstep(-.8,.8,sin(lane*23.)+.27*sin(lane*53.));
      float edge = smoothstep(-.38,.39,turf.y*uShade.y+.19*lane);
      float blue = uShade.x*edge*(.075+.23*branch);
      vec2 cloud = vec2(turf.x-uShade.z,turf.y*.82-.09);
      float bank = length(cloud)+.039*sin(cloud.x*18.)+.022*cos(cloud.y*24.+cloud.x*9.);
      float dim = (1.-smoothstep(.18,.42,bank))*uShade.w;
      diffuseColor.rgb *= (vec3(1.)-vec3(1.,.85,.54)*blue)*(1.-dim);
    `)
  }
  const dawn=new T.Color('#ffcb8b'), dusk=new T.Color('#a6c1eb')
  return (kind:string,time:number,immersive:boolean,passing=0,day?:ReturnType<typeof matchLight>,quiet=false)=>{
    const night=kind==='lights',inside=kind==='indoor',wet=kind==='rain'||kind==='delay'
    if(kind!==current){
      current=kind
      const diffuse=wet||kind==='cloud'
      applySceneGrade(renderer,{saturation:{value:1}},night)
      sky.color.set(night?'#a6c1eb':diffuse?'#e2ecf5':inside?'#eff6ff':'#fff9ef')
      sky.intensity=night?.91:inside?2.28:diffuse?1.95:1.48
      sun.color.set(inside||diffuse||night?'#edf5ff':'#fff4e4')
      sun.intensity=night?.48:inside?.89:diffuse?.53:1.74
      sun.position.set(inside?-2:-7,15,inside?2:6)
      floor.roughness=wet?.39:inside?.65:1
      floor.color.set(wet?'#c7d5de':'#ffffff')
      if(night&&!lights){lights=floodlights();scene.add(lights.root)}
      if(lights)lights.root.visible=night
      if(wet&&!rain){rain=shower();scene.add(rain.drops)}
      if(rain)rain.drops.visible=wet
    }
    const amount=day?.night??Number(night)
    if(day){
      const {height,low,direction}=day
      // Cross between park visits. Fade at the edges and when play at
      // the benches begins, so the shade never blinks off.
      const cloudTime=(time+2*Math.sin(time*.009)+17)%139
      const dt=Math.max(0,Math.min(time-shadeAt,.1))
      shadeAt=time
      visibility=T.MathUtils.damp(visibility,quiet||wet?0:1,4,dt)
      const cover=still.matches?0:.16*(1-amount)*visibility
      shade.value.set(low,direction,cloudTime/24*2-1,cover)
      const diffuse=wet||kind==='cloud'
      const blend=T.MathUtils.lerp
      applySceneGrade(renderer,{saturation:{value:1}},false,blend(1,SCENE_GRADE.night.exposure/SCENE_GRADE.day.exposure,amount))
      sky.color.set(diffuse?'#e2ecf5':'#fff9ef').lerp(dusk,amount)
      sky.intensity=blend(diffuse?1.95:1.48,.91,amount)
      sun.color.set(diffuse?'#edf5ff':'#fff4e4').lerp(dawn,low*.76).lerp(dusk,amount)
      sun.intensity=blend(diffuse?.53:1.74,.48,amount)
      sun.position.set(-14*direction,5+12*Math.max(0,height)+9*amount,7)
    } else shade.value.set(0,0,0,0)
    if(amount>0&&!lights){lights=floodlights();scene.add(lights.root)}
    if(lights){
      lights.root.visible=amount>0
      lights.poles.visible=immersive
      for(const light of lights.root.children)if(light instanceof T.SpotLight)light.intensity=190*amount
    }
    if(passing&&!rain){rain=shower();scene.add(rain.drops)}
    if(rain){
      rain.drops.visible=wet||passing>0
      rain.drops.material.opacity=wet?.37:.19*passing
      if(rain.drops.visible)rain.fall(still.matches?0:time,kind==='delay')
    }
  }
}
