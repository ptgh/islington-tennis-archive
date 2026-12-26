import * as T from 'three'
import { createFlowerBorder, createMapBench, createMapCourtKit, createMapNetPost, createRallyKit } from './mapFurniture.ts'
import { townCourtSurface } from './clubSurfaces.ts'
import { applySceneGrade, SCENE_TONE_MAPPING } from './renderQuality.ts'
import { createMatchStadium, disposeModels, scorePanel, type StadiumState } from './matchStadium.ts'

type Point = { x:number; y:number; z:number }
type Player = { x:number; y:number; serving:boolean; moved:number; vx?:number; vy?:number; swing:number; contact?:Point; stroke?:string }
type State = StadiumState & {
  who:Player[]; manual:boolean; queuedHit:boolean; phase:string
  ball:Point & { by:number; held:boolean; t:number; T:number; wS:number; tc:number; landed:boolean; land?:Point; volley?:boolean }
}
type Projection = { width:number; height:number; ox:number; oy:number; scale:number; x:number; y:number; baseline:boolean; immersive:boolean; pick?:(x:number,y:number)=>{x:number;y:number}; redraw:()=>void }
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
  const colours={grass:'#507c4a',clay:'#ba704d',synthetic:'#267483',concrete:'#668384'}
  const kind=townCourtSurface(surface)
  const grass=kind==='grass'
  ctx.fillStyle=colours[kind]
  ctx.fillRect(-11,-5.68,22,11.36)
  for(let i=0;i<11;i++){
    ctx.fillStyle=grass?'#fffedc15':'#fffedc04'
    ctx.fillRect(-11+2*i,-5.68,1,11.36)
  }
  // Cross-cut the grass and feather the wear where the players push off.
  // Bake once per surface, with a seed independent of gameplay.
  let seed=487
  const random=()=>((seed=seed*16807%2147483647)/2147483647)
  if(grass) {
    ctx.fillStyle='#1c472511'
    for(let j=0;j<6;j++)ctx.fillRect(-11,-5.68+j*1.9,22,.95)
  }
  function patch(x:number,y:number,w:number,h:number,colour:string){
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(w,h)
    const gradient=ctx.createRadialGradient(0,0,0,0,0,1)
    gradient.addColorStop(0,colour)
    gradient.addColorStop(1,colour.slice(0,7)+'00')
    ctx.fillStyle=gradient
    ctx.fillRect(-1,-1,2,2)
    ctx.restore()
  }
  for(const s of [-1,1]){
    patch(s*11,0,1.85,5.55,grass?'#d6b87261':'#ffebb83b')
    for(let j=0;j<85;j++){
      const x=s*(10.95+(random()+random()-1)*.88),y=(random()+random()-1)*5
      patch(x,y,.085+random()*.31,.12+random()*.48,grass?'#cda06434':'#ffeacb16')
    }
    if(grass) patch(0,s*5.95,4.1,.95,'#153c2233')
  }
  for(let i=0;i<52000;i++){
    const x=random()*26.4-13.2,y=random()*16.8-8.4
    ctx.fillStyle=i%2?'#fffdea19':'#173c3621'
    ctx.fillRect(x,y,.014+random()*.038,.014+random()*.013)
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

// A separate illustrated surround for local matches in Full view. The map
// keeps its original camera and geometry. Build only on first use.
function parkSurround(){
  const root=new T.Group()
  const blocks:T.Matrix4[]=[],colours:string[]=[]
  function block(x:number,y:number,z:number,w:number,h:number,d:number,colour:string){
    blocks.push(new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z))
    colours.push(colour)
  }
  block(0,-.19,0,210,.2,210,'#427345')
  block(0,-.062,0,31,.1,18.6,'#346957')
  block(-18,-.085,0,2,.1,130,'#b0a188')
  const fence='#204839', canvas='#28584b'
  for(const s of [-1,1]){
    block(0,.8,s*9.2,31,1.6,.08,canvas)
    block(0,1.62,s*9.2,31,.06,.1,'#d7ce9b')
    block(0,.12,s*9.14,31,.24,.1,fence)
    for(let i=-5;i<=5;i++){
      block(i*3.1,1,s*9.16,.09,2,.1,fence)
      block(i*3.1,2,s*9.16,.115,.065,.13,'#d7ce9b')
    }
    for(let i=-4;i<=4;i++)block(i*3.1,.018,s*9,.28,.045,.28,'#5e6455')
  }
  block(-15.42,1.13,0,.12,2.26,18.4,canvas)
  block(-15.42,2.28,0,.14,.065,18.5,'#d7ce9b')
  for(let i=-3;i<=3;i++)block(-15.34,1.28,i*3.05,.11,2.56,.1,fence)
  // A smaller timber-framed scoreboard on the park windscreen. It uses
  // the same match data as the show courts and stays out of the map.
  const board=scorePanel('Islington Tennis',true,'#396b58')
  block(-15.23,1.26,0,.14,1.46,4.27,'#ac7b4a')
  block(-15.13,2.01,0,.27,.07,4.38,'#e3c994')
  const face=new T.Mesh(new T.PlaneGeometry(4.12,1.32),new T.MeshBasicMaterial({map:board.texture,toneMapped:false}))
  face.rotation.y=Math.PI/2
  face.position.set(-15.15,1.26,0)
  root.add(face)
  const crowns:T.Matrix4[]=[],leaves:string[]=[]
  for(let i=0;i<42;i++){
    const x=i<18?-22-Math.cos(i*7)*1.3:-16+(i%12)*3.6
    const z=i<18?(i-8.5)*4.8:(i<30?-1:1)*(13+Math.cos(i)*1.4)
    block(x,1.6,z,.32,3.6,.3,'#654e39')
    for(let k=0;k<6;k++){
      const a=i+k*2.4, r=1.36+.4*Math.cos(a)
      crowns.push(new T.Matrix4().makeScale(r*1.25,r,r).setPosition(x+Math.cos(a)*1.26,3+k*.42,z+Math.sin(a)*1.26))
      leaves.push(['#214d36','#2c5c39','#35683e','#437644','#538345','#6e934d'][k])
    }
  }
  function batch(geometry:T.BufferGeometry,matrices:T.Matrix4[],tints?:string[]){
    const mesh=new T.InstancedMesh(geometry,new T.MeshStandardMaterial({vertexColors:!tints}),matrices.length)
    matrices.forEach((matrix,i)=>{
      mesh.setMatrixAt(i,matrix)
      if(tints)mesh.setColorAt(i,new T.Color(tints[i]))
    })
    mesh.receiveShadow=true
    mesh.castShadow=matrices===blocks || !tints
    root.add(mesh)
  }
  batch(new T.BoxGeometry(),blocks,colours)
  batch(new T.IcosahedronGeometry(1,0),crowns,leaves)
  const beds:T.Matrix4[]=[]
  for(const s of [-1,1])for(let j=0;j<5;j++)beds.push(new T.Matrix4().setPosition(-14.75,0,s*(3+j*1.32)))
  batch(createFlowerBorder(),beds)
  return {root,board}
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
  // Mipmapped weave stays legible close up and softens in the map view.
  const weave=document.createElement('canvas')
  weave.width=weave.height=32
  const thread=weave.getContext('2d')!
  thread.fillStyle='#ffffff22'
  thread.fillRect(0,0,32,32)
  thread.fillStyle='#fff'
  thread.fillRect(0,0,4,32)
  thread.fillRect(0,0,32,4)
  const netting=new T.CanvasTexture(weave)
  netting.wrapS=netting.wrapT=T.RepeatWrapping
  netting.repeat.set(52,8)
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
      color:'#113733',map:netting,side:T.DoubleSide,transparent:true,opacity:.87,depthWrite:false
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
    const torso=new T.Group()
    body.add(torso)
    function oval(mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,parent=body){
      const node=mesh(parent,sphere,mat,x,y,z)
      node.scale.set(w,h,d)
      return node
    }
    mesh(torso,kit.shirt,polo)
    mesh(torso,kit.whites)
    mesh(torso,cube,ivory,0,.824,.136).scale.set(.022,.075,.013)
    oval(skin,0,.935,0,.052,.055,.052,torso)
    oval(skin,0,1.035,0,.105,.105,.105,torso)
    oval(i?hair:ivory,0,1.107,-.013,.107,.057,.102,torso)
    oval(hair,0,1.045,-.073,.09,.075,.04,torso)
    if(i)oval(hair,0,1.04,-.126,.055,.08,.062,torso)
    const racket=mesh(body,kit.racket)
    const up=new V(0,1,0),direction=new V(),basis=new T.Matrix4()
    const joint=(x:number,y:number)=>new V(x,y,0).applyQuaternion(torso.quaternion).add(torso.position)
    function segment(mat:T.Material,r:number){
      const part=oval(mat,0,0,0,r,1,r)
      return (a:T.Vector3,b:T.Vector3)=>{
        part.position.lerpVectors(a,b,.5)
        part.scale.y=a.distanceTo(b)*.5+r*.63
        part.quaternion.setFromUnitVectors(up,direction.subVectors(b,a).normalize())
      }
    }
    const limbs=[-1,1].map(side=>({
      side,thigh:segment(skin,.066), calf:segment(skin,.059), foot:mesh(body,kit.shoe),
      sleeve:segment(polo,.074), upper:segment(skin,.058), lower:segment(skin,.05),
      wrist:segment(ivory,.055), hand:oval(skin,0,0,0,.05,.054,.054)
    }))
    let contact:Point|undefined, impact=new V()
    return (state:State,p:Projection)=>{
      const person=state.who[i],b=state.ball,s=i?1:-1
      // Both players face local +Z. Reverse the stride when backing up and
      // let a lateral run widen the stance without crossing the ankles.
      const running=Math.min(1,person.moved/6), stride=state.time*17+i*1.6
      const step=Math.sin(stride)*running
      const sideways=-s*(person.vy??0)/Math.max(1,person.moved)
      const forward=s*(person.vx??0)/Math.max(1,person.moved)
      body.position.set(person.x*p.x,.002,person.y*p.y)
      body.rotation.y=s*Math.PI/2
      const local=(q:Point)=>new V(-s*(q.y-person.y)*p.y/size,(q.z-body.position.y)/size,s*(q.x-person.x)*p.x/size)
      const ball=local(b), stroke=person.stroke
      const service=person.serving && (state.phase==='toss'||state.phase==='serve-wait')
      const toss=service&&!b.held?smoothstep(b.t,0,.34):0
      const rise=toss?smoothstep(b.t,.4,.59):0
      const incoming=state.phase==='rally' && b.by!==i
      const prepare=incoming?smoothstep(ball.z,-.4,.2)*(1-smoothstep(ball.z,1.6,4.5)):0
      const swing=person.swing<0?0:1-smoothstep(person.swing,.7,1)
      const through=smoothstep(person.swing,.35,.75)
      // Take the contact in the player's frame once. Sprinting across
      // the old contact point mustn't switch wings mid-follow-through.
      if(swing && person.contact && contact!==person.contact){
        contact=person.contact
        impact=local(contact)
      }
      const hit=swing && person.contact ? impact.clone() : null
      const wing=person.serving || (!prepare && !hit) || (hit??ball).x>-.08 ? 1 : -1
      const overhead=person.serving||stroke==='smash'
      const wind=service?toss*(1-rise):prepare*smoothstep(ball.z,.73,1.67)*(stroke==='volley' ? .38 : 1)
      const release=person.serving?swing*(1-through):0
      const lift=.067*(rise+release)
      const load=.047*wind+.017*running+.012*Math.sin(stride*2)*running
      torso.rotation.set(.092+.1*running*forward-.23*(toss+release)+.16*swing*through,
        wing*(.52*wind-.42*swing*through),-.14*running*sideways-.12*wing*wind)
      torso.position.set(.025*wing*wind,.4+lift-load,0).sub(direction.set(0,.4,0).applyQuaternion(torso.quaternion))

      // Wind up on the incoming side. Let the string bed meet the ball,
      // then finish across the body, high on spin and short for a volley.
      const strings=new V(.36,.88+.026*Math.sin(state.time*4+i),.38)
      if(service){
        strings.set(.54-.19*toss,.66+.67*toss,.16-.51*toss).lerp(ball,rise)
      } else if(prepare){
        const high=stroke==='slice'||stroke==='drop'
        const set=stroke==='smash'?new V(.4,1.53,-.15):
          stroke==='volley'?new V(.47*wing,.96,.42):new V(.72*wing,high?1.11:.54,wing<0 ? .21 : -.13)
        strings.lerp(set,prepare).lerp(ball,.86*prepare*(1-smoothstep(ball.z,.8,1.68)))
      }
      if(hit){
        const finish=overhead?new V(person.serving && stroke==='topspin' ? .37 : -.39,.54,.48):
          stroke==='volley'?new V(.34*wing,.94,.77):
          stroke==='drop'?new V(.41*wing,.73,.61):
          stroke==='slice'?new V(.49*wing,.46,.69):
          stroke==='lob'?new V(.16*wing,1.3,.56):new V(-.43*wing,stroke==='topspin'?1.24:1,.43)
        hit.lerp(finish,through)
        hit.z+=.14*Math.sin(Math.PI*through)
        strings.lerp(hit,swing)
      }
      const shoulderPivot=joint(.205,.78)
      // Keep some wrist angle at contact. A sprint can carry the shoulder
      // past the ball during follow-through, so cap the reach of the arm.
      const axis=strings.clone().sub(shoulderPivot)
      axis.x+=.13*wing
      axis.z-=.15
      axis.normalize()
      const hold=strings.addScaledVector(axis,-.43).sub(shoulderPivot).clampLength(0,.55).add(shoulderPivot)
      racket.position.copy(hold)
      const open=stroke==='slice'||stroke==='lob'||stroke==='drop'
      const facing=new V(0,(open ? .32 : stroke==='topspin'?-.16:0)*(prepare+swing),1)
      const across=facing.clone().cross(axis).normalize()
      racket.quaternion.setFromRotationMatrix(basis.makeBasis(axis,across,direction.crossVectors(axis,across)))
      for(const {side,thigh,calf,foot,sleeve,upper,lower,wrist,hand} of limbs){
        const toe=Math.max(0,Math.cos(stride)*side)*running
        const ankle=new V(side*(.21-.046*running+step*sideways*.117),.04+toe*.12+lift,
          side*(step*forward*.21-.074*wind*wing))
        const hip=joint(.095*side,.4)
        const knee=hip.clone().lerp(ankle,.5)
        knee.z+=.069+toe*.076+load
        thigh(hip,knee);calf(knee,ankle);foot.position.copy(ankle)
        foot.rotation.set(toe*.52,side*.1+.52*sideways*running,0)
        const shoulder=side===1?shoulderPivot:joint(-.205,.78)
        const palm=side===1?hold:service && b.held?ball:
          new V(-.23-.16*wind,.59+.17*wind,.25+step*.14)
        if(side<0 && toss)palm.lerp(new V(-.21,1.18,.21),wind)
        if(side<0 && wing<0 && !overhead)palm.lerp(hold.clone().addScaledVector(axis,.083),prepare+swing*(1-through))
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
  const footprint=new T.RingGeometry(.62,.676,48)
  const feet=players.map(()=>new T.Mesh(footprint,new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,opacity:.72,toneMapped:false
  })))
  feet.forEach(ring=>{ring.rotation.x=-Math.PI/2;scene.add(ring)})
  // A soft contact shadow directly below the ball separates height from
  // the angled sun shadow, especially when a return passes the net.
  const shade=document.createElement('canvas')
  shade.width=shade.height=64
  const pen=shade.getContext('2d')!
  const fade=pen.createRadialGradient(32,32,0,32,32,32)
  fade.addColorStop(0,'#0c2a22')
  fade.addColorStop(1,'#0c2a2200')
  pen.fillStyle=fade
  pen.fillRect(0,0,64,64)
  const shadow=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    map:new T.CanvasTexture(shade),transparent:true,depthWrite:false
  }))
  shadow.rotation.x=-Math.PI/2
  scene.add(shadow)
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
  const baselineCam=new T.PerspectiveCamera(35,1,.1,180)
  const ray=new T.Vector3()
  const backdrop=new T.Color('#396342')
  let park:ReturnType<typeof parkSurround>|undefined, immersive=false, paired=false
  function pick(x:number,y:number){
    ray.set(2*x/game.innerWidth-1,1-2*y/game.innerHeight,.5).unproject(baselineCam).sub(baselineCam.position)
    ray.multiplyScalar(-baselineCam.position.y/Math.min(-.0001,ray.y)).add(baselineCam.position)
    return {x:ray.x,y:ray.z}
  }
  let projection:Projection, ppm=1, current='', grass:T.CanvasTexture|undefined
  let stadium:ReturnType<typeof createMatchStadium>|undefined
  function draw(state:State,target:Point|null,classic:boolean){
    if(canvas.hidden!==classic)canvas.hidden=classic
    const venue=state.match?state.venue:'local'
    if(current!==venue || immersive!==projection.immersive || paired!==!!state.twoPlayer) {
      paired=!!state.twoPlayer
      immersive=projection.immersive
      if(immersive && venue==='local' && !park){
        park=parkSurround()
        scene.add(park.root)
      }
      if(park)park.root.visible=immersive && venue==='local'
      if(current!==venue) {
        current=venue
        stadium?.dispose()
        const label=venue==='local'?'':Array.from(game.document.querySelectorAll<HTMLOptionElement>('#venue option')).find(o=>o.value===venue)?.textContent||''
        stadium=label?createMatchStadium(venue,label.split(' · ').pop()!):undefined
        if(stadium)scene.add(stadium.root)
        courtMaterial.map=stadium?(grass??=paintCourt('grass')):texture
        onVenue?.(label)
      }
      scene.background=stadium?.background??(immersive?backdrop:null)
      resize()
    }
    if(classic || !projection)return
    const b=state.ball
    players.forEach(update=>update(state,projection))
    feet.forEach((ring,i)=>{
      ring.visible=state.manual && (!i||paired) && (state.phase==='serve-wait'||state.phase==='rally'||state.phase==='toss')
      if(!ring.visible)return
      ring.position.set(state.who[i].x*projection.x,.015,state.who[i].y*projection.y)
      const ready=state.queuedHit && b.by!==i
      ring.material.color.set(ready?'#eaff73':paired?(i?'#ffae86':'#95ffdb'):'#fff8df')
      ring.material.opacity=ready?1:.82
    })
    ball.scale.setScalar(.195)
    ball.position.set(b.x*projection.x,b.z,b.y*projection.y)
    if(park?.root.visible)park.board.update(state)
    stadium?.update(state,ball,ppm)
    shadow.visible=!state.collection && !b.held
    shadow.position.set(ball.position.x,.009,ball.position.z)
    shadow.scale.setScalar(.55+b.z*.19)
    shadow.material.opacity=.68/(1+b.z*.95)
    const size=T.MathUtils.clamp(.86*ppm,21,33)
    const markerScale=(sprite:T.Sprite)=>{
      if(!immersive)return size/ppm
      const depth=-ray.copy(sprite.position).applyMatrix4(baselineCam.matrixWorldInverse).z
      return size*2*depth/(game.innerHeight*baselineCam.projectionMatrix.elements[5])
    }
    aim.visible=!!target && (paired || state.phase!=='rally' || b.by===1)
    if(target) {
      aim.position.set(target.x*projection.x,.012,target.y*projection.y)
      aim.scale.setScalar(markerScale(aim)*(state.queuedHit ? .8 : 1))
    }
    landing.visible=state.phase==='rally' && (paired||b.by===1) && !b.volley && !b.landed && !!b.land
    if(landing.visible && b.land) {
      landing.position.set(b.land.x*projection.x,.012,b.land.y*projection.y)
      landing.scale.setScalar(markerScale(landing)*(1.24-.62*smoothstep(b.t,0,b.T)))
    }
    renderer.render(scene,immersive?baselineCam:camera)
  }
  input.after(canvas)
  projection=game.attachCourt(draw)
  projection.pick=pick
  function resize(){
    const rect=input!.getBoundingClientRect()
    if(!rect.width||!rect.height)return
    const {width,height,ox,oy,scale,baseline}=projection
    ground.scale.set(projection.x,1,projection.y)
    // The input canvas remains the projection reference. Extend the same
    // camera beyond it to show the stands behind the HUD, including on resize.
    const wide=stadium||immersive
    const w=wide?game.innerWidth:rect.width,h=wide?game.innerHeight:rect.height
    const cx=(stadium?rect.left:0)+ox*rect.width/width
    const cy=(stadium?rect.top:0)+oy*rect.height/height
    ppm=rect.width*scale/width
    camera.position.set(20,baseline?20:20*Math.sqrt(2/3),baseline?0:20)
    camera.lookAt(0,0,0)
    Object.assign(camera,{left:-cx/ppm,right:(w-cx)/ppm,top:cy/ppm,bottom:(cy-h)/ppm,near:.1,far:90})
    camera.updateProjectionMatrix()
    if(immersive){
      // Frame the near player's feet, far toss and both tramlines. Raise
      // the sightline on phones. The off-axis frustum accounts for the HUD.
      const ratio=rect.width/rect.height
      const portrait=T.MathUtils.clamp(1.5-ratio,0,1)
      // A longer lens makes the far baseline easier to read on a shared
      // screen. Keep the near doubles alleys inside the frame on phones.
      const distance=(paired?32:28)+portrait*7, rise=(paired?11.5:9.5)+portrait*31
      const near=Math.atan2(rise,distance-13.3), far=Math.atan2(rise-3.5,distance+12.2)
      const angle=(near+far)/2
      const nearest=(distance-12.65)*Math.cos(angle)+(rise-2.2)*Math.sin(angle)
      const half=Math.max((near-far)/2,Math.atan2(6.55,nearest*ratio))
      baselineCam.position.set(distance,rise,0)
      baselineCam.lookAt(distance-Math.cos(angle),rise-Math.sin(angle),0)
      baselineCam.fov=T.MathUtils.radToDeg(2*half)
      baselineCam.setViewOffset(rect.width,rect.height,-rect.left,-rect.top,w,h)
      baselineCam.updateMatrixWorld()
      ppm=rect.height/(2*Math.tan(half)*Math.hypot(distance,rise))
    }
    const budget=wide && w>=1000 && h>550 ? 2_800_000 : 1_900_000
    renderer.setPixelRatio(Math.min(2,window.devicePixelRatio,Math.sqrt(budget/(w*h)),2400/Math.max(w,h)))
    renderer.setSize(w,h,!wide)
    if(wide)canvas.style.width=canvas.style.height='100%'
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
    park?.board.texture.dispose()
    shadow.material.map?.dispose()
    aim.material.map?.dispose()
    landing.material.map?.dispose()
    netting.dispose()
    texture.dispose()
    sun.shadow.dispose()
    renderer.dispose()
    if(!context.isContextLost())context.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
