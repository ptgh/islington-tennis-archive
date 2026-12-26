import * as T from 'three'
import { createMapBench, createMapCourtKit, createMapNetPost, createRallyKit } from './mapFurniture.ts'
import { townCourtSurface } from './clubSurfaces.ts'
import { applySceneGrade, SCENE_TONE_MAPPING } from './renderQuality.ts'
import { createMatchStadium, disposeModels, type StadiumState } from './matchStadium.ts'

type Point = { x:number; y:number; z:number }
type Player = { x:number; y:number; serving:boolean; moved:number; swing:number; contact?:Point }
type State = StadiumState & {
  who:Player[]; queuedHit:boolean; phase:string
  ball:Point & { by:number; held:boolean; t:number; T:number; wS:number; tc:number; landed:boolean; land?:Point; volley?:boolean }
}
type Projection = { width:number; height:number; ox:number; oy:number; scale:number; x:number; y:number; baseline:boolean; redraw:()=>void }
type Draw = (state:State, aim:Point|null, classic:boolean)=>void
type Game = Window & { attachCourt?:(draw:Draw|null)=>Projection }
const { smoothstep } = T.MathUtils
const V = T.Vector3

// Texture the inset once. The markings and the hit test use the same axes.
function paintCourt(surface:string) {
  const court = document.createElement('canvas')
  court.width=1584
  court.height=1008
  const ctx=court.getContext('2d')!
  ctx.translate(792,504)
  ctx.scale(60,60)
  ctx.fillStyle=surface==='grass'?'#50763f':'#377468'
  ctx.fillRect(-13.2,-8.4,26.4,16.8)
  const colours={grass:'#5a8051',clay:'#ba704d',synthetic:'#267483',concrete:'#668384'}
  const kind=townCourtSurface(surface)
  ctx.fillStyle=colours[kind]
  ctx.fillRect(-11,-5.68,22,11.36)
  for(let i=0;i<11;i++){
    ctx.fillStyle=kind==='grass'?'#fffedc12':'#fffedc04'
    ctx.fillRect(-11+2*i,-5.68,1,11.36)
  }
  // Fine two-tone grain and rubbed patches near both baselines.
  let seed=487
  const random=()=>((seed=seed*16807%2147483647)/2147483647)
  for(let i=0;i<34000;i++){
    const x=random()*26.4-13.2,y=random()*16.8-8.4
    ctx.fillStyle=i%2?'#fffdea13':'#173c361a'
    ctx.fillRect(x,y,.032,.022)
  }
  for(const s of [-1,1]){
    const gradient=ctx.createRadialGradient(s*10.65,0,0,s*10.65,0,4.2)
    gradient.addColorStop(0,'#ede0ad27')
    gradient.addColorStop(1,'#ede0ad00')
    ctx.fillStyle=gradient
    ctx.fillRect(s*10.65-3,-4.3,6,8.6)
  }
  ctx.strokeStyle='#fff6d9'
  ctx.lineWidth=.093
  ctx.strokeRect(-11,-5.68,22,11.36)
  ctx.strokeRect(-11,-4.6,22,9.2)
  ctx.strokeRect(-6,-4.6,12,9.2)
  ctx.fillStyle=ctx.strokeStyle
  ctx.fillRect(-6,-.045,12,.09)
  for(const s of [-1,1])ctx.fillRect(10.86*s-.14,-.045,.28,.09)
  const texture=new T.CanvasTexture(court)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  return texture
}

// The game clock and all input stay in the original iframe. A second, inert
// canvas shares its grid cell underneath the transparent drill markings.
export function attachMiniCourt(frame:HTMLIFrameElement,surface='',onVenue?:(name:string)=>void) {
  const game=frame.contentWindow as Game
  const input=frame.contentDocument?.querySelector<HTMLCanvasElement>('#c')
  if(!input||!game.attachCourt)return
  const canvas=input.ownerDocument.createElement('canvas')
  canvas.id='models'
  canvas.setAttribute('aria-hidden','true')
  const context=canvas.getContext('webgl2',{alpha:true,antialias:true})
  if(!context)return // The existing standalone game also works without WebGL.
  const renderer=new T.WebGLRenderer({canvas,context,alpha:true,antialias:true})
  renderer.toneMapping=SCENE_TONE_MAPPING
  applySceneGrade(renderer,{saturation:{value:1}},false)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const scene=new T.Scene()
  scene.add(new T.HemisphereLight('#fff9ec','#b9cabe',1.56))
  const sun=new T.DirectionalLight('#fff1d7',1.88)
  sun.position.set(-7,15,6)
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  Object.assign(sun.shadow.camera,{left:-16,right:16,bottom:-16,top:16,near:.1,far:45})
  sun.shadow.normalBias=.019
  sun.shadow.bias=-.0003
  scene.add(sun)
  const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.9})
  const solid=(color:string)=>new T.MeshStandardMaterial({color,roughness:.9})
  const sphere=new T.IcosahedronGeometry(1,1), cube=new T.BoxGeometry()
  function mesh(parent:T.Object3D,geo:T.BufferGeometry,mat:T.Material=paint,x=0,y=0,z=0){
    const node=new T.Mesh(geo,mat)
    parent.add(node)
    node.position.set(x,y,z)
    node.castShadow=node.receiveShadow=true
    return node
  }
  const ground=new T.Group()
  scene.add(ground)
  const texture=paintCourt(surface)
  const courtMaterial=new T.MeshStandardMaterial({map:texture})
  const floor=mesh(ground,new T.PlaneGeometry(26.4,16.8),courtMaterial)
  floor.rotation.x=-Math.PI/2
  floor.castShadow=false
  const posts=createMapNetPost()
  const wood=solid('#af7852'),iron=solid('#28493e')
  const bench=createMapBench(wood,iron), accessories=createMapCourtKit()
  wood.dispose()
  const ivory=solid('#fff6dc')
  for(const s of [-1,1]){
    mesh(ground,posts,paint,0,0,s*6.12)
    const seat=new T.Group()
    ground.add(seat)
    seat.position.set(2.65*s,.012,-7.4)
    seat.rotation.y=Math.PI/2
    mesh(seat,bench.geometry,bench.material)
    mesh(seat,accessories)
    const tape=mesh(ground,cube,ivory,0,.99,s*3.06)
    tape.scale.set(.068,.081,6.13)
    tape.rotation.x=-s*.022
    const screen=mesh(ground,new T.PlaneGeometry(6.12,.93),new T.MeshStandardMaterial({
      color:'#113733',side:T.DoubleSide,transparent:true,opacity:.42,depthWrite:false
    }),0,.502,s*3.06)
    screen.rotation.y=Math.PI/2
    screen.rotation.x=-s*.022
    screen.castShadow=false
  }
  mesh(ground,cube,ivory,0,.47).scale.set(.07,.94,.064)
  const kit=createRallyKit()
  function player(i:number) {
    const body=new T.Group()
    scene.add(body)
    const skin=solid(i?'#9e6347':'#cd9268'), polo=solid(i?'#d7785b':'#5b9589')
    const hair=solid(i?'#3f3431':'#684633')
    const size=1.82
    body.scale.setScalar(size)
    function oval(mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number){
      const node=mesh(body,sphere,mat,x,y,z)
      node.scale.set(w,h,d)
      return node
    }
    mesh(body,kit.shirt,polo)
    mesh(body,kit.whites)
    mesh(body,cube,ivory,0,.824,.136).scale.set(.022,.075,.013)
    oval(skin,0,.935,0,.052,.055,.052)
    oval(skin,0,1.035,0,.105,.105,.105)
    oval(i?hair:ivory,0,1.107,-.013,.107,.057,.102)
    oval(hair,0,1.045,-.073,.09,.075,.04)
    if(i)oval(hair,0,1.04,-.126,.055,.08,.062)
    const racket=mesh(body,kit.racket)
    const up=new V(0,1,0)
    function segment(mat:T.Material,r:number){
      const part=oval(mat,0,0,0,r,1,r)
      return (a:T.Vector3,b:T.Vector3)=>{
        part.position.lerpVectors(a,b,.5)
        part.scale.y=a.distanceTo(b)*.5+r*.63
        part.quaternion.setFromUnitVectors(up,new V().subVectors(b,a).normalize())
      }
    }
    const limbs=[-1,1].map(side=>({
      side,thigh:segment(skin,.066), calf:segment(skin,.059), foot:mesh(body,kit.shoe),
      sleeve:segment(polo,.074), upper:segment(skin,.058), lower:segment(skin,.05),
      wrist:segment(ivory,.055), hand:oval(skin,0,0,0,.05,.054,.054)
    }))
    return (state:State,p:Projection)=>{
      const person=state.who[i],b=state.ball,s=i?1:-1
      const running=Math.min(1,person.moved/4), step=Math.sin(state.time*15)*running
      const service=person.serving && (state.phase==='toss'||state.phase==='serve-wait')
      const toss=service&&!b.held?smoothstep(b.t,0,.41):0
      const until=b.by===i||state.phase!=='rally'?1:(i?b.tc:b.wS)-b.t
      const wind=service?toss:smoothstep(.42-until,0,.42)
      const swing=person.swing<0?0:1-smoothstep(person.swing,.62,1)
      body.position.set(person.x*p.x,.02+Math.abs(step)*.07,person.y*p.y)
      body.rotation.y=s*Math.PI/2
      const local=(q:Point)=>new V(-s*(q.y-person.y)*p.y/size,(q.z-body.position.y)/size,s*(q.x-person.x)*p.x/size)
      let strings=new V(.36+.44*wind,.86-.22*wind,.35-.54*wind)
      if(service)strings.set(.54,.66+.75*toss,.16-.47*toss)
      if(swing && person.contact){
        const hit=local(person.contact)
        const sweep=person.swing-.35
        hit.x-=sweep*(person.serving ? .56 : 1.76)
        hit.y+=sweep*(person.serving?-1.7:1.03)
        hit.z+=sweep*.51
        strings.lerp(hit,swing)
      }
      const axis=strings.clone().sub(new V(.21,.746,0)).normalize()
      const hold=strings.clone().addScaledVector(axis,-.43)
      racket.position.copy(hold)
      const facing=new V(0,0,1)
      const across=facing.clone().cross(axis).normalize()
      racket.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(axis,across,axis.clone().cross(across)))
      for(const {side,thigh,calf,foot,sleeve,upper,lower,wrist,hand} of limbs){
        const ankle=new V(side*(.144+.08*(1-running)),.039+Math.max(0,-step*side)*.115,step*side*.21)
        const hip=new V(.095*side,.4,0)
        const knee=hip.clone().lerp(ankle,.5)
        knee.z+=.07+Math.max(0,step*side)*.08
        thigh(hip,knee);calf(knee,ankle);foot.position.copy(ankle);foot.rotation.x=Math.max(0,-step*side)*.47
        const shoulder=new V(.205*side,.78,0)
        const palm=side===1?hold:service?(b.held?local(b):new V(-.21,.75+toss*.4,.21)):new V(-.23-.16*wind,.59+.17*wind,.25+step*.14)
        const elbow=shoulder.clone().lerp(palm,.5)
        elbow.y-=Math.max(0,.15-shoulder.distanceTo(palm)*.31)
        elbow.x+=.047*side
        upper(shoulder,elbow);sleeve(shoulder,shoulder.clone().lerp(elbow,.51))
        lower(elbow,palm);wrist(palm.clone().lerp(elbow,.16),palm.clone().lerp(elbow,.28))
        hand.position.copy(palm)
      }
    }
  }
  const players=[player(0),player(1)]
  const ball=mesh(scene,sphere,new T.MeshStandardMaterial({color:'#e1ed59',emissive:'#515510'}))
  ball.scale.setScalar(.195)
  // A screen-facing sight stays round regardless of court aspect or camera.
  // A pin marks the precise contact, even across white service lines.
  function marker(incoming:boolean) {
    const icon=document.createElement('canvas')
    icon.width=icon.height=128
    const ctx=icon.getContext('2d')!
    ctx.translate(64,64)
    ctx.lineCap='round'
    ctx.lineJoin='round'
    ctx.fillStyle='#10312644'
    ctx.beginPath()
    ctx.arc(0,0,49,0,Math.PI*2)
    ctx.fill()
    for(const outline of [true,false]) {
      ctx.strokeStyle=ctx.fillStyle=outline?'#103126cd':incoming?'#fffdf0':'#eaff73'
      ctx.lineWidth=outline?16:9
      ctx.beginPath()
      ctx.arc(0,0,outline?13:9,0,Math.PI*2)
      ctx.fill()
      for(let i=0;i<4;i++) {
        ctx.beginPath()
        if(incoming) {
          ctx.moveTo(48,-14);ctx.lineTo(35,0);ctx.lineTo(48,14)
        } else ctx.arc(0,0,48,.22,Math.PI/2-.22)
        ctx.stroke()
        ctx.rotate(Math.PI/2)
      }
    }
    const map=new T.CanvasTexture(icon)
    map.colorSpace=T.SRGBColorSpace
    const sprite=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false,depthTest:false,toneMapped:false}))
    sprite.renderOrder=4
    scene.add(sprite)
    return sprite
  }
  const aim=marker(false),landing=marker(true)
  const camera=new T.OrthographicCamera()
  let projection:Projection, ppm=1, current='', grass:T.CanvasTexture|undefined
  let stadium:ReturnType<typeof createMatchStadium>|undefined
  function draw(state:State,target:Point|null,classic:boolean){
    if(canvas.hidden!==classic)canvas.hidden=classic
    const venue=state.match?state.venue:'local'
    if(current!==venue) {
      current=venue
      stadium?.dispose()
      const label=venue==='local'?'':Array.from(game.document.querySelectorAll<HTMLOptionElement>('#venue option')).find(o=>o.value===venue)?.textContent||''
      stadium=label?createMatchStadium(venue,label.split(' · ').pop()!):undefined
      if(stadium)scene.add(stadium.root)
      scene.background=stadium?.background??null
      courtMaterial.map=stadium?(grass??=paintCourt('grass')):texture
      onVenue?.(label)
      resize()
    }
    if(classic || !projection)return
    const b=state.ball
    players.forEach(update=>update(state,projection))
    ball.scale.setScalar(.195)
    ball.position.set(b.x*projection.x,b.z,b.y*projection.y)
    stadium?.update(state,ball,ppm)
    const size=T.MathUtils.clamp(.86*ppm,21,33)
    aim.visible=!!target && !(state.phase==='rally' && b.by===0)
    if(target) {
      aim.position.set(target.x*projection.x,.012,target.y*projection.y)
      aim.scale.setScalar(size/ppm*(state.queuedHit ? .8 : 1))
    }
    landing.visible=state.phase==='rally' && b.by===1 && !b.volley && !b.landed && !!b.land
    if(landing.visible && b.land) {
      landing.position.set(b.land.x*projection.x,.012,b.land.y*projection.y)
      landing.scale.setScalar(size/ppm*(1.24-.62*smoothstep(b.t,0,b.T)))
    }
    renderer.render(scene,camera)
  }
  input.after(canvas)
  projection=game.attachCourt(draw)
  function resize(){
    const rect=input!.getBoundingClientRect()
    if(!rect.width||!rect.height)return
    const {width,height,ox,oy,scale,baseline}=projection
    ground.scale.set(projection.x,1,projection.y)
    // The input canvas remains the projection reference. Extend the same
    // camera beyond it to show the stands behind the HUD, including on resize.
    const w=stadium?game.innerWidth:rect.width,h=stadium?game.innerHeight:rect.height
    const cx=(stadium?rect.left:0)+ox*rect.width/width
    const cy=(stadium?rect.top:0)+oy*rect.height/height
    ppm=rect.width*scale/width
    camera.position.set(20,baseline?20:20*Math.sqrt(2/3),baseline?0:20)
    camera.lookAt(0,0,0)
    Object.assign(camera,{left:-cx/ppm,right:(w-cx)/ppm,top:cy/ppm,bottom:(cy-h)/ppm,near:.1,far:90})
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(2,window.devicePixelRatio,1800/Math.max(w,h)))
    renderer.setSize(w,h,!stadium)
    if(stadium)canvas.style.width=canvas.style.height='100%'
  }
  const observer=new ResizeObserver(()=>{
    resize()
    // Reproject the players and both sights even if play is paused.
    projection.redraw()
  })
  observer.observe(input)
  observer.observe(game.document.documentElement)
  return ()=>{
    observer.disconnect()
    game.attachCourt?.(null)
    canvas.remove()
    stadium?.dispose()
    disposeModels(scene)
    grass?.dispose()
    aim.material.map?.dispose()
    landing.material.map?.dispose()
    texture.dispose()
    sun.shadow.dispose()
    renderer.dispose()
    if(!context.isContextLost())context.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
