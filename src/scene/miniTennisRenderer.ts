import * as T from 'three'
import { matchPark } from './matchPark.ts'
import { courtDetails, type Details } from './matchDetails.ts'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { createMapBench, createMapCourtKit, createMapNetPost, createParkDetails, createParkGate,
  createRallyFreeHand, createRallyHand, createRallyHead, createRallyKit, orientRallyGrip } from './mapFurniture.ts'
import { townCourtSurface } from './clubSurfaces.ts'
import { createFoliageGeometry } from './miniatureMaterials.ts'
import { matchBallRadius, fullCourtLens } from './miniCourt.ts'
import { createMatchNet, matchTape } from './courtNet.ts'
import { backhandGrip, createSteps, driveFollow, driveStep, dropSet, elbowBend, groundSet, guideRetraction, incomingSplit, pivotShoe, racquetArc, racquetCarry, receiveTurn, recoverGuide, recoverLob, releaseGuide, returnDrive, returnPreparation, rollOff, serveGrip, serveOffset, serveRise, serveStep, serveWrist, shoulderReach, singleGrip, sliceFollow, smashStep, soleContact, soleHeight, splitStep, strokeOffset, strokeTiming, topspinDip, touchStep, turnSide, volleySet, walkingRacquet, wideBackhand } from './miniTennisMotion.ts'
import { SCENE_TONE_MAPPING } from './renderQuality.ts'
import { indoorHall, matchLight, matchWeather } from './matchConditions.ts'
import { createMatchCrew, createMatchStadium, disposeModels, scorePanel, type StadiumState } from './matchStadium.ts'

type Point = { x:number; y:number; z:number }
type AimPoint = Pick<Point,'x'|'y'> & {range?:{deep:number;short:number;width:number;offset?:number}}
type Player = { hand:'left'|'right'; x:number; y:number; serving:boolean; moved:number; vx?:number; vy?:number; swing:number; contact?:Point; stroke?:string; shot?:string }
type Meeting = Point & {at:number; volley?:boolean}
type State = StadiumState & {
  level?:string; who:Player[]; manual:boolean; queuedHit:boolean; phase:string; conditions:string; showAim?:boolean
  lastBounce?:{x:number; y:number; time:number}|null
  ball:Point & { by:number; held:boolean; t:number; T:number; wS:number; tc:number; landed:boolean; land?:Point; volley?:boolean; meet?:Meeting; preview?:Meeting; strikeAt:number; aimAhead?:boolean }
}
type Projection = { light?:ReturnType<typeof matchLight>; park?:ReturnType<ReturnType<typeof matchPark>>; details?:Details; width:number; height:number; ox:number; oy:number; scale:number; x:number; y:number; elevation:number; ballRadius:number; baseline:boolean; immersive:boolean; focus:0|1|null; replay:boolean; pick?:(x:number,y:number)=>{x:number;y:number}; redraw:()=>void }
type Draw = (state:State, aim:AimPoint|null, classic:boolean, adjusting?:boolean)=>void
type Game = Window & { attachCourt?:(draw:Draw|null,elevation?:number,portrait?:number)=>Projection }
const { smoothstep } = T.MathUtils
const V = T.Vector3
const look=(v:Point)=>T.MathUtils.clamp(Math.atan2(v.x,Math.max(.38,v.z)),-.84,.84)
const tilt=(v:Point)=>T.MathUtils.clamp(Math.atan2(v.y-1.04,Math.max(.52,Math.hypot(v.x,v.z))),-.49,.91)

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
  // Cross-cut the grass and feather the wear where the players push off.
  // Bake once per surface, with a seed independent of gameplay.
  let seed=487
  const random=()=>((seed=seed*16807%2147483647)/2147483647)
  if(grass) {
    ctx.fillStyle='#fffedc15'
    for(let i=0;i<11;i++)ctx.fillRect(-11+2*i,-5.68,1,11.36)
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
    patch(s*11,0,1.85,5.55,grass?'#d6b87261':'#d8e1cd28')
    for(let j=0;j<85;j++){
      const x=s*(10.95+(random()+random()-1)*.88),y=(random()+random()-1)*5
      patch(x,y,.085+random()*.31,.12+random()*.48,grass?'#cda06434':'#e7e6d10e')
    }
    if(grass) patch(0,s*5.95,4.1,.95,'#153c2233')
  }
  // Drag marks on clay, tufts on grass, fine aggregate on painted courts.
  // Bake three scales of grain beneath the lines without extra GPU maps.
  const clay=kind==='clay'
  const grain=document.createElement('canvas')
  function layer(width:number,height:number,strength:number){
    grain.width=width
    grain.height=height
    const paint=grain.getContext('2d')!
    const pixels=paint.createImageData(width,height)
    for(let i=0;i<pixels.data.length;i+=4){
      const value=random()*255
      pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=value
      pixels.data[i+3]=255
    }
    paint.putImageData(pixels,0,0)
    ctx.globalAlpha=strength
    ctx.drawImage(grain,-13.2,-8.4,26.4,16.8)
  }
  ctx.save()
  ctx.globalCompositeOperation='overlay'
  layer(47,31,kind==='concrete'?.088:.05)
  layer(clay?60:319,grass?105:217,clay?.093:.067)
  layer(1056,672,grass||clay?.176:.129)
  ctx.restore()
  // Short shoe slides near the baselines and service lines.
  ctx.lineWidth=clay?.032:.014
  for(const s of [-1,1])for(let i=0;i<135;i++){
    const x=s*((i%5?10.9:5.85)+(random()+random()-1)*1.8),y=(random()-.5)*9.8
    const length=(random()+.12)*(clay?.66:.27)
    ctx.strokeStyle=i%2?'#faf1cd20':'#26251716'
    ctx.beginPath()
    ctx.moveTo(x,y)
    ctx.quadraticCurveTo(x+.04,y+length*.4,x+(random()-.5)*.19,y+length)
    ctx.stroke()
  }
  ctx.strokeStyle='#fff6d9'
  ctx.lineWidth=.093
  ctx.strokeRect(-11,-5.68,22,11.36)
  ctx.strokeRect(-11,-4.6,22,9.2)
  ctx.strokeRect(-6,-4.6,12,9.2)
  ctx.fillStyle=ctx.strokeStyle
  ctx.fillRect(-6,-.045,12,.09)
  for(const s of [-1,1])ctx.fillRect(10.86*s-.14,-.045,.28,.09)
  // Blend only the outside of the run-off into the surrounding surface.
  // The doubles lines and the play area remain entirely opaque.
  ctx.globalCompositeOperation='destination-in'
  for(const [x,y,edge] of [[13.2,0,.06],[0,8.4,.1]]){
    const fade=ctx.createLinearGradient(-x,-y,x,y)
    fade.addColorStop(0,'transparent')
    fade.addColorStop(edge,'black')
    fade.addColorStop(1-edge,'black')
    fade.addColorStop(1,'transparent')
    ctx.fillStyle=fade
    ctx.fillRect(-13.2,-8.4,26.4,16.8)
  }
  const texture=new T.CanvasTexture(court)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  return texture
}

// One continuous seam wraps the felt. Mipmaps blend it back into the
// yellow at map scale, where keeping the ball in sight matters most.
function ballFelt(){
  const canvas=document.createElement('canvas')
  canvas.width=256
  canvas.height=128
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#e1ed59'
  ctx.fillRect(0,0,256,128)
  ctx.beginPath()
  for(let x=-4;x<=260;x++)ctx.lineTo(x,64+32*Math.cos(x*Math.PI/64))
  ctx.strokeStyle='#b8c839'
  ctx.lineWidth=5
  ctx.stroke()
  ctx.strokeStyle='#fffde7'
  ctx.lineWidth=3
  ctx.stroke()
  const map=new T.CanvasTexture(canvas)
  map.wrapS=T.RepeatWrapping
  map.colorSpace=T.SRGBColorSpace
  return map
}

// A separate illustrated surround for local matches in Full view. The map
// keeps its original camera and geometry. Build only on first use.
function parkSurround(bench:ReturnType<typeof createMapBench>){
  const root=new T.Group()
  let seed=2751
  const random=()=>((seed=seed*16807%2147483647)/2147483647)
  const place=(x:number,y:number,z:number,angle=0,w=1,h=w,d=w)=>
    new T.Matrix4().makeRotationY(angle).scale(new V(w,h,d)).setPosition(x,y,z)
  function finish(canvas:HTMLCanvasElement){
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    map.anisotropy=4
    const material=new T.MeshStandardMaterial({map,roughness:1})
    material.addEventListener('dispose',()=>map.dispose())
    return material
  }
  // The path, verges and soft shade from the distant trees lie outside
  // the court's shadow atlas. Bake them together once in ground metres.
  const lawn=document.createElement('canvas')
  lawn.width=lawn.height=1280
  const ctx=lawn.getContext('2d')!
  ctx.setTransform(16,0,0,16,640,640)
  ctx.fillStyle='#668054'
  ctx.fillRect(-40,-40,80,80)
  function wash(x:number,z:number,r:number,colour:string){
    const shade=ctx.createRadialGradient(x,z,0,x,z,r)
    shade.addColorStop(0,colour)
    shade.addColorStop(1,colour.slice(0,7)+'00')
    ctx.fillStyle=shade
    ctx.fillRect(x-r,z-r,2*r,2*r)
  }
  for(let i=0;i<300;i++)wash(random()*55-39,random()*66-33,1+random()*5,i%2?'#bdbe6661':'#093c3562')
  ctx.beginPath()
  ctx.moveTo(-24,-40)
  ctx.bezierCurveTo(-13,-20,-23,5,-17,17)
  ctx.bezierCurveTo(-13,25,-14,30,-18,40)
  for(const [w,c] of [[3.18,'#56663f'],[3.04,'#9e8c72'],[2.74,'#bead93'],[2.28,'#c6b699']] as const){
    ctx.lineWidth=w
    ctx.strokeStyle=c
    ctx.stroke()
  }
  for(let i=0;i<30000;i++){
    const x=random()*46-30,z=random()*48-24
    ctx.fillStyle=i%2?'#fff8cb24':'#16322831'
    ctx.fillRect(x,z,.04+.12*random(),.055)
  }
  ctx.fillStyle='#326756'
  ctx.fillRect(-15.5,-9.3,33,18.6)
  ctx.strokeStyle='#21483c'
  ctx.lineWidth=.13
  ctx.strokeRect(-15.4,-9.17,33,18.34)
  const grass=new T.Mesh(new T.PlaneGeometry(80,80),finish(lawn))
  grass.rotation.x=-Math.PI/2
  grass.position.y=-.021
  grass.receiveShadow=true
  root.add(grass)
  const blocks:T.Matrix4[]=[],colours:string[]=[]
  function block(x:number,y:number,z:number,w:number,h:number,d:number,colour:string){
    blocks.push(new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z))
    colours.push(colour)
  }
  block(0,-.19,0,210,.2,210,'#668054')
  // Link mesh continues above the canvas. Its mipmaps keep the far side
  // soft and avoid fine lines crawling across the players.
  const wire=document.createElement('canvas')
  wire.width=wire.height=64
  const link=wire.getContext('2d')!
  link.strokeStyle='#244638'
  link.lineWidth=4
  link.moveTo(0,0);link.lineTo(64,64)
  link.moveTo(0,64);link.lineTo(64,0)
  link.stroke()
  const netting=finish(wire)
  netting.map!.wrapS=netting.map!.wrapT=T.RepeatWrapping
  netting.side=T.DoubleSide
  netting.transparent=true
  netting.opacity=.84
  netting.depthWrite=false
  netting.forceSinglePass=true
  function wireTop(x:number,y:number,z:number,width:number,angle:number){
    const geo=new T.PlaneGeometry(width,.74)
    const uv=geo.getAttribute('uv')
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*width*4,uv.getY(i)*3)
    const strip=new T.Mesh(geo,netting)
    strip.position.set(x,y,z)
    strip.rotation.y=angle
    root.add(strip)
  }
  // One reusable panel of green canvas. Bake the weave, stitched hems,
  // eyelets and shade near the ground once, leaving the middle quiet
  // behind the ball. Keep this independent of the seeded trees.
  const cloth=document.createElement('canvas')
  cloth.width=512;cloth.height=320
  const fabric=cloth.getContext('2d')!
  const dye=fabric.createLinearGradient(0,0,0,320)
  dye.addColorStop(0,'#497767')
  dye.addColorStop(.3,'#386657')
  dye.addColorStop(.72,'#335e50')
  dye.addColorStop(1,'#183b34')
  fabric.fillStyle=dye
  fabric.fillRect(0,0,512,320)
  fabric.fillStyle='#e1efd90b'
  for(let y=1;y<320;y+=3)fabric.fillRect(0,y,512,1)
  for(let x=1;x<512;x+=3)fabric.fillRect(x,0,1,320)
  const folds=fabric.createLinearGradient(0,0,512,0)
  for(const edge of [0,1]){
    folds.addColorStop(edge,'#071d19bd')
    folds.addColorStop(Math.abs(edge-.045),'#071d192e')
    folds.addColorStop(Math.abs(edge-.08),'#c3e4ce10')
    folds.addColorStop(Math.abs(edge-.19),'#c3e4ce00')
  }
  fabric.fillStyle=folds
  fabric.fillRect(0,0,512,320)
  fabric.strokeStyle='#143e35'
  fabric.lineWidth=13
  fabric.strokeRect(6,6,500,308)
  fabric.lineWidth=1
  fabric.strokeStyle='#749381'
  fabric.strokeRect(13.5,13.5,485,293)
  fabric.setLineDash([3,2])
  fabric.strokeRect(16.5,16.5,479,287)
  for(const y of [7,313])for(let x=16;x<512;x+=40){
    fabric.beginPath();fabric.arc(x,y,2.6,0,Math.PI*2)
    fabric.fillStyle='#bbac7b';fabric.fill()
    fabric.beginPath();fabric.arc(x,y,1.6,0,Math.PI*2)
    fabric.fillStyle='#132c26';fabric.fill()
  }
  // Pin both sides to the posts and let the centre billow slightly.
  const panel=new T.PlaneGeometry(1,1,8,4)
  const points=panel.getAttribute('position')
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),y=points.getY(i)
    const bow=(1-4*x*x)*(1-4*y*y)
    points.setZ(i,.045*bow)
  }
  panel.computeVertexNormals()
  const screens:T.Matrix4[]=[]
  const fence='#24463f', trim='#567567'
  for(const s of [-1,1]){
    for(let i=-5;i<5;i++)screens.push(place((i+.5)*3.1,.8,s*9.16,s<0?0:Math.PI,3.1,1.6,1))
    wireTop(0,1.97,s*9.2,31,0)
    block(0,2.34,s*9.2,31,.058,.068,fence)
    block(0,1.59,s*9.2,31,.05,.103,trim)
    block(0,.09,s*9.14,31,.18,.1,fence)
    for(let i=-5;i<=5;i++){
      block(i*3.1,1.18,s*9.16,.084,2.36,.11,fence)
      block(i*3.1,2.37,s*9.16,.114,.053,.14,trim)
      block(i*3.1,.16,s*9.1,.143,.32,.17,trim)
    }
  }
  const entrance=new T.Mesh(createParkGate(),new T.MeshStandardMaterial({vertexColors:true}))
  entrance.rotation.y=Math.PI
  entrance.position.set(-4.65,0,9.06)
  entrance.castShadow=entrance.receiveShadow=true
  root.add(entrance)
  for(let i=-3;i<3;i++)screens.push(place(-15.38,1.13,(i+.5)*3.06,Math.PI/2,3.06,2.26,1))
  block(-15.34,.07,0,.12,.14,18.4,fence)
  block(-15.42,2.26,0,.14,.06,18.5,trim)
  block(-15.42,3,0,.075,.055,18.5,fence)
  wireTop(-15.42,2.63,0,18.4,Math.PI/2)
  for(let i=-3;i<=3;i++)block(-15.38,1.5,i*3.06,.109,3.02,.086,fence)
  // A smaller timber-framed scoreboard on the park windscreen. It uses
  // the same match data as the show courts and stays out of the map.
  const board=scorePanel('Islington Tennis',true,'#396b58')
  for(const s of [-1,1]){
    block(-15.32,1.25,s*1.86,.13,1.61,.095,fence)
    // Low timber troughs hold planting clear of the baseline run-off.
    block(-14.91,.1,s*6.86,.71,.2,3.94,'#865c40')
    block(-14.91,.21,s*6.86,.76,.05,4,'#b28b60')
    block(-14.91,.24,s*6.86,.64,.02,3.87,'#443b2e')
    block(-14.55,.036,s*6.86,.035,.072,3.94,'#543e2f')
    for(const offset of [-1.88,0,1.88]){
      block(-14.535,.12,s*6.86+offset,.045,.16,.075,'#533f2e')
      block(-14.51,.145,s*6.86+offset,.012,.025,.025,'#cca76b')
    }
  }
  block(-15.23,1.26,0,.14,1.46,4.27,'#ac7b4a')
  block(-15.13,2.01,0,.27,.07,4.38,'#e3c994')
  const face=new T.Mesh(new T.PlaneGeometry(4.12,1.32),new T.MeshBasicMaterial({map:board.texture,toneMapped:false}))
  face.rotation.y=Math.PI/2
  face.position.set(-15.15,1.26,0)
  root.add(face)
  function batch(geometry:T.BufferGeometry,matrices:T.Matrix4[],options:{
    tints?:T.ColorRepresentation[]; material?:T.MeshStandardMaterial; cast?:boolean
  }={}){
    const {tints,material=new T.MeshStandardMaterial({vertexColors:geometry.hasAttribute('color')}),cast=false}=options
    const mesh=new T.InstancedMesh(geometry,material,matrices.length)
    matrices.forEach((matrix,i)=>{
      mesh.setMatrixAt(i,matrix)
      if(tints)mesh.setColorAt(i,new T.Color(tints[i]))
    })
    mesh.receiveShadow=true
    mesh.castShadow=cast
    root.add(mesh)
    return mesh
  }
  batch(new T.BoxGeometry(),blocks,{tints:colours,cast:true})
  const screenFinish=finish(cloth)
  screenFinish.side=T.DoubleSide
  batch(panel,screens,{material:screenFinish,cast:true})
  // Share the map's sculpted boughs and Blender forks. A single fixed
  // canopy batch adds no leaves to the dynamic court shadow pass.
  const {trunk,lamp,rail,flowers,meadow,bed,pergola}=createParkDetails()
  bed.dispose()
  pergola.dispose()
  const trunks:T.Matrix4[]=[],crowns:T.Matrix4[]=[],leaves:T.Color[]=[]
  const shades=['#588051','#4f7c60','#608555','#779553','#92a465','#598063']
  function tree(x:number,z:number,size:number){
    const angle=random()*Math.PI*2, spread=.8+random()*.47
    trunks.push(place(x,-.03,z,-angle,size*spread,size,size*spread))
    const tint=new T.Color(shades[Math.floor(random()*shades.length)])
    for(let k=0;k<4;k++){
      const a=angle+k*2.399, reach=k ? .49*size*spread : 0
      const w=size*(k ? .47 : .67), h=k ? 1.29+random()*.27 : 1.76
      crowns.push(place(x+reach*Math.cos(a),size*h,z+reach*Math.sin(a),-a,w*spread,w,w*spread))
      leaves.push(tint.clone().multiplyScalar(k ? .86+random()*.21 : 1.24))
    }
    wash(x,z,size*.72,'#1d321fc5')
    wash(x+.61*size,z-.54*size,size*1.57,'#152e2b80')
    for(let i=0;i<27;i++)wash(x+size*(random()*2-.42),z+size*(random()*2-1.55),size*(.1+random()*.37),'#19372140')
  }
  for(let i=0;i<12;i++){
    tree(-23-random()*2,i*4.5-25+random(),2.1+random()*1.49)
    tree(-32-random()*4,i*5.3-30+random(),3.1+random()*1.9)
  }
  for(const s of [-1,1])for(let i=0;i<6;i++)tree(-14+i*4.7+random(),s*(13+random()*1.8),2.15+random()*1.38)
  const sprigs=document.createElement('canvas')
  sprigs.width=sprigs.height=128
  const leaf=sprigs.getContext('2d')!
  leaf.fillStyle='#cecece'
  leaf.fillRect(0,0,128,128)
  for(let i=0;i<530;i++){
    leaf.fillStyle=i%2?'#ffffdaaa':'#7986858c'
    leaf.beginPath()
    leaf.ellipse(128*random(),128*random(),2+random()*5,1.9,random()*Math.PI,0,Math.PI*2)
    leaf.fill()
  }
  const canopy=finish(sprigs)
  canopy.vertexColors=true
  canopy.map!.wrapS=canopy.map!.wrapT=T.RepeatWrapping
  canopy.map!.repeat.set(1.6,1.6)
  const trunksMesh=batch(trunk,trunks,{cast:true})
  // Broken planting around the two corners leaves a quiet backdrop
  // behind the returner. Keep the path and its furniture outside the fence.
  const grassTufts:T.Matrix4[]=[],borders:T.Matrix4[]=[],rails:T.Matrix4[]=[],seats:T.Matrix4[]=[]
  function shrub(x:number,z:number,width:number,height:number,base=0){
    crowns.push(place(x,base+height*.35,z,random()*Math.PI,width,height,width*.75))
    leaves.push(new T.Color(shades[Math.floor(random()*shades.length)]))
    wash(x,z,width*1.5,'#16312499')
  }
  for(let i=0;i<23;i++)shrub(-26-random()*4,2.34*i-26,1.4+random(),.6+random()*1.61)
  for(const s of [-1,1]){
    borders.push(place(-14.94,.24,s*7.22,s*Math.PI/2,.48,.24,.24))
    grassTufts.push(place(-14.92,.24,s*5.92,-s*Math.PI/2,.3,.42,.18))
    for(let j=0;j<6;j++)shrub(-14.99+random()*.16,s*(8.46-j*.64),.22+random()*.09,.105+random()*.09,.24)
    for(let i=0;i<7;i++){
      const x=-14+i*3.7
      grassTufts.push(place(x,0,s*(10.5+random()*.9),random()*.35,.42,.42+random()*.24,.4))
      if(i%3!==1)borders.push(place(x+random(),0,s*(11.6+random()),random()*Math.PI,.38+random()*.33,.27+random()*.28,.53))
      for(let j=0;j<3;j++)shrub(x+random()*3,s*(11.61+random()*1.7),.5+random()*.92,.37+random()*.65)
    }
    for(let i=0;i<5;i++)rails.push(place(-21.1,-.03,s*(2.79+i*5.58),Math.PI/2))
    seats.push(place(-20.45,-.02,s*13.13,Math.PI))
    wash(-16.4,s*11.3,.68,'#162820ad')
    for(const i of [-1,0,1])wash(-20.3,s*13.13+i*.55,.85,'#192c2399')
  }
  // A distant hedge breaks up the horizon under the boughs in close-ups.
  for(let i=-7;i<=7;i++){
    shrub(-35+random()*2,4.7*i,4.6,2.7+random()*1.6)
    if(i<=2)for(const s of [-1,1])shrub(4.7*i,s*22,4.4,2.2+random()*1.3)
  }
  const leavesMesh=batch(createFoliageGeometry(),crowns,{tints:leaves,material:canopy})
  batch(bench.geometry,seats,{material:bench.material})
  batch(rail,rails)
  batch(lamp,[place(-16.4,-.03,-11.3),place(-16.46,-.03,11.3)])
  batch(meadow,grassTufts)
  batch(flowers,borders,{cast:true})
  function sway(time:number,strength:number){
    const angle=strength*.016*Math.sin(time*4.2)
    for(const mesh of [trunksMesh,leavesMesh]){
      mesh.matrixAutoUpdate=false
      mesh.matrix.elements[4]=angle
      mesh.matrixWorldNeedsUpdate=true
    }
  }
  return {root,board,sway}
}

// The game clock and all input stay in the original iframe. A second, inert
// canvas shares its grid cell underneath the transparent drill markings.
export function attachMiniCourt(frame:HTMLIFrameElement,surface='',onVenue?:(name:string)=>void,elevation=Math.PI/6,portrait=Math.PI/4,onChange?:(active:boolean)=>void) {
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
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  const scene=new T.Scene()
  const sky=new T.HemisphereLight('#fff9ec','#b9cabe',1.56)
  scene.add(sky)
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
  const courtMaterial=new T.MeshStandardMaterial({map:texture,transparent:true})
  const start=new Date()
  const localHour=start.getHours()+start.getMinutes()/60
  const weather=matchWeather(renderer,scene,sky,sun,courtMaterial)
  const floor=mesh(ground,new T.PlaneGeometry(26.4,16.8),courtMaterial)
  floor.renderOrder=-1
  floor.rotation.x=-Math.PI/2
  floor.castShadow=false
  const posts=createMapNetPost()
  const wood=solid('#af7852'),iron=solid('#28493e')
  const bench=createMapBench(wood,iron)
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
  netting.repeat.set(144,12)
  const ivory=solid('#fff6dc')
  const {halfWidth,centre,slope,depth}=matchTape
  const screen=mesh(ground,createMatchNet(64,6),new T.MeshStandardMaterial({
    color:'#113733',map:netting,side:T.DoubleSide,transparent:true,opacity:.87,depthWrite:false
  }))
  screen.rotation.y=Math.PI/2
  screen.castShadow=false
  const tapes:T.Mesh[]=[]
  for(const s of [-1,1]){
    // The map model winds along local -Z. Here the net runs along Z,
    // so turn each crank out to the side, clear of the mesh.
    mesh(ground,posts,paint,0,0,s*halfWidth).rotation.y=-s*Math.PI/2
    const seat=new T.Group()
    ground.add(seat)
    seat.position.set(2.65*s,.012,-7.4)
    seat.rotation.y=Math.PI/2
    mesh(seat,bench.geometry,bench.material)
    // Each player's holdall sits at the outer end of their bench.
    mesh(seat,createMapCourtKit(undefined,s>0?'#287977':'#c25a36')).scale.z=s
    const tape=mesh(ground,new T.BoxGeometry(1,1,1,1,1,32),ivory,0,centre+(slope*halfWidth-depth)/2,s*halfWidth/2)
    tapes.push(tape)
    tape.scale.set(.068,depth,halfWidth+.01)
    tape.rotation.x=-s*Math.atan(slope)
  }
  mesh(ground,cube,ivory,0,centre/2).scale.set(.07,centre,.064)
  const kit=createRallyKit(true)
  const grip=toCreasedNormals(createRallyHand(),1.2)
  const freeHand=toCreasedNormals(createRallyFreeHand(),1.2)
  // Smooth only the curved panels of this game's non-indexed kit, in
  // place. The map retains its own faceted instances and sharp hems.
  for(const piece of [kit.shirt,kit.whites,kit.shoe,kit.shorts,kit.sock])toCreasedNormals(piece,.98)
  // Profiles run from the proximal joint (0) to the next joint (1).
  // Round the ends into each other so a bent knee still has a silhouette.
  const profile=(rows:[number,number][])=>new T.LatheGeometry(rows.map(([y,r])=>new T.Vector2(r,y)),8)
  const thighShape=profile([[0,.059],[.3,.061],[.8,.048],[1,.044],[1.09,.038],[1.14,.023],[1.16,0]])
  const calfShape=profile([[-.14,0],[-.07,.031],[0,.037],[.31,.047],[.6,.039],[1,.03]])
  const sleeveShape=profile([[-.28,0],[-.24,.029],[-.14,.048],[.06,.057],[.29,.055],[.56,.049],[.57,.038]])
  const upperShape=profile([[0,.04],[.54,.043],[.95,.032],[1.13,.026],[1.18,0]])
  const forearmShape=profile([[-.14,0],[.05,.035],[.34,.037],[.8,.026],[1,.024]])
  const cuffShape=new T.CylinderGeometry(.034,.036,.041,10)
  const racketScale=.82, stringCentre=.43*racketScale
  // Share the ball's soft gradient between all four shoes.
  const shade=document.createElement('canvas')
  shade.width=shade.height=64
  const pen=shade.getContext('2d')!
  const fade=pen.createRadialGradient(32,32,0,32,32,32)
  fade.addColorStop(0,'#0c2a22')
  fade.addColorStop(1,'#0c2a2200')
  pen.fillStyle=fade
  pen.fillRect(0,0,64,64)
  const contactMap=new T.CanvasTexture(shade)
  const soleShade=new T.PlaneGeometry(1,1)
  const palms=[new V(),new V()]
  function player(i:number) {
    const body=new T.Group()
    scene.add(body)
    const complexion=i?'#9e6347':'#cd9268'
    const skin=solid(complexion), polo=solid(i?'#d7785b':'#5b9589')
    const torso=new T.Group()
    body.add(torso)
    // A higher hip and narrower shoulders on the active players keep
    // their original height while leaving room for a longer stride.
    const hipHeight=.52
    torso.scale.set(.73,.84,.8)
    function oval(mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,parent=body){
      const node=mesh(parent,sphere,mat,x,y,z)
      node.scale.set(w,h,d)
      return node
    }
    mesh(torso,kit.shirt,polo)
    mesh(torso,kit.whites)
    const placket=mesh(torso,cube,ivory,0,.826,.123)
    placket.scale.set(.016,.079,.012)
    placket.rotation.x=-.54
    oval(skin,0,.935,0,.052,.055,.052,torso)
    const head=new T.Group()
    torso.add(head)
    head.position.y=.943
    const face=createRallyHead(complexion,i?'#3f3431':'#684633',!i)
    mesh(head,toCreasedNormals(face,.84),paint,0,-head.position.y,0)
    const racket=mesh(body,kit.racket)
    racket.scale.setScalar(racketScale)
    const up=new V(0,1,0),direction=new V(),basis=new T.Matrix4()
    const joint=(x:number,y:number,z=0)=>new V(x,y,z).multiply(torso.scale).applyQuaternion(torso.quaternion).add(torso.position)
    function segment(mat:T.Material,shape:T.BufferGeometry){
      const part=mesh(body,shape,mat)
      return (a:T.Vector3,b:T.Vector3)=>{
        part.position.copy(a)
        part.scale.y=Math.max(.06,a.distanceTo(b))
        part.quaternion.setFromUnitVectors(up,direction.subVectors(b,a).normalize())
      }
    }
    function contactShade(){
      const shade=new T.Mesh(soleShade,new T.MeshBasicMaterial({map:contactMap,transparent:true,depthWrite:false}))
      shade.rotation.x=-Math.PI/2
      body.add(shade)
      return shade
    }
    const limbs=[-1,1].map(side=>({
      side,bend:new V(),thigh:segment(skin,thighShape), calf:segment(skin,calfShape), foot:mesh(body,kit.shoe),
      shorts:mesh(body,kit.shorts),sock:mesh(body,kit.sock),
      sleeve:segment(polo,sleeveShape), upper:segment(skin,upperShape), lower:segment(skin,forearmShape),
      wrist:mesh(body,cuffShape,ivory), hand:mesh(body,side===1?grip:freeHand,skin),shade:contactShade()
    }))
    const secondGrip=mesh(body,grip,skin)
    secondGrip.scale.z=-1
    const bottle=mesh(body,new T.CylinderGeometry(.032,.032,.149,10),solid('#c8ded9'))
    mesh(bottle,new T.CylinderGeometry(.019,.028,.038,10),iron,0,.089,0)
    const steps=createSteps()
    let contact:Point|undefined, impact=new V(), previous=-1, crouch=0, sideways=0, forward=0, guiding=1
    let sideOfBall:number|undefined, lastReach:Meeting|undefined, reachTime=0, turnStart=0
    let reaction:number|undefined
    let headTurn=0,headNod=0
    const reachPoint=new V()
    return (state:State,p:Projection)=>{
      // A volley can clip the net before the wrist has unwound. Let
      // that arm finish its stroke before taking up the carrying pose.
      const finishing=state.phase==='point-end' && state.who[i].swing>=0
      const pose=finishing?undefined:p.details?.poses?.[i], bend=pose?.bend??0
      const idle=p.details?.rest?.[i], fixing=idle?.strings??0, resting=pose?.rest??0
      const settled=pose?.settled??1
      const raised=(1-(pose?.lower??0))*(1-resting)
      const shoulderCarry=pose?.carry===1?raised:0
      const both=pose?.carry===2?raised:0
      const sit=pose?.sit??0, drink=pose?.drink??0
      bottle.visible=drink>0
      const person=pose?{...state.who[i],...pose,serving:false,swing:-1,moved:0}:state.who[i],b=state.ball,s=i?1:-1
      // Solve both players in the same frame with +X on the hitting side.
      // Mirror the whole skeleton, including the thumb and supporting hand.
      const mirror=person.hand==='right'?-1:1
      const lateral=-s*mirror
      // The kit is 1.16 units tall. Preserve the map silhouette and use
      // an approximately 1.81 m player behind the baseline camera.
      const size=p.immersive?1.565:1.82
      body.scale.set(mirror*size,size,size)
      // Recompute contact in the replay camera's court scale after a rewind.
      const reset=previous<0 || state.time<previous
      if(reset){
        contact=undefined
        lastReach=undefined
        sideOfBall=undefined
        guiding=1
        headTurn=headNod=0
        crouch=sideways=forward=0
      }
      const dt=reset ? 0 : T.MathUtils.clamp(state.time-previous,0,.08)
      const gripDt=reset ? undefined : dt
      previous=state.time
      // The upper body carries momentum over the planted leg on a stop
      // or reversal. Player coordinates and the reach test stay exact.
      const balance=1-Math.exp(-dt*16)
      const speed=Math.max(3,person.moved)
      sideways+=((person.moved?lateral*(person.vy??0)/speed:0)-sideways)*balance
      forward+=((person.moved?s*(person.vx??0)/speed:0)-forward)*balance
      body.position.set(person.x*p.x,.002,person.y*p.y)
      body.rotation.y=pose?Math.atan2(p.x*Math.sin(pose.yaw),p.y*Math.cos(pose.yaw)):s*Math.PI/2
      function local(q:Point){
        const v=new V(q.x*p.x,q.z,q.y*p.y)
        if(q.z<.9)v.y-=(p.ballRadius-ballRadiusAt(v))*(1-smoothstep(q.z,p.ballRadius,.9))
        return v.set(lateral*(v.z-body.position.z),v.y-body.position.y,s*(v.x-body.position.x)).divideScalar(size)
      }
      const ball=local(b)
      const service=person.serving && (state.phase==='toss'||state.phase==='serve-wait')
      const toss=service&&!b.held?smoothstep(b.t,0,Math.min(.31,b.strikeAt*.61)):0
      const strikeAt=b.strikeAt
      const rise=toss?serveRise(b.t,strikeAt):0
      const drop=toss?smoothstep(b.t,strikeAt*.36,Math.min(.38,strikeAt*.77)):0
      const incoming=state.phase==='rally' && b.by!==i
      const human=!i||state.twoPlayer
      const manual=state.manual && human
      // A sprint can carry the player past a reachable ball. Release the
      // stretch in body space instead of snapping the arm back to the chest.
      if(!incoming || !manual)lastReach=undefined
      else if(b.preview){
        if(!lastReach || b.t-reachTime>.21)turnStart=b.t-(reset?.15:dt)
        lastReach=b.preview
        reachTime=b.t
        reachPoint.copy(local(b.preview))
      }
      const missed=lastReach ? b.t-reachTime : 0
      const plan=incoming ? (manual?lastReach:b.meet) : undefined
      const until=plan ? plan.at-(lastReach?reachTime:b.t) : 0
      const prepare=plan?returnPreparation(until,lastReach?reachTime-turnStart:.15,missed):
        incoming&&!manual?smoothstep(ball.z,-.4,.2)*(1-smoothstep(ball.z,1.6,4.5)):0
      const selected=incoming && !state.queuedHit?person.shot:person.stroke
      const volley=incoming && (b.volley||plan?.volley)
      const stroke=volley?(plan?.volley && selected==='drive' && plan.z>1.75?'smash':'volley'):selected
      const {weight:swing,finish:finishTime,through,duration:followTime,steer:turnWeight}=strokeTiming(person.swing,stroke,person.serving)
      // Take the contact in the player's frame once. Sprinting across
      // the old contact point mustn't switch wings mid-follow-through.
      if(swing && person.contact && contact!==person.contact){
        contact=person.contact
        impact=local(contact).multiplyScalar(size)
      }
      const hit=swing && person.contact ? impact.clone().divideScalar(size) : null
      const target=hit??(lastReach?reachPoint:plan && (until>0 || !state.queuedHit)?local(plan):ball)
      const overhead=person.serving||stroke==='smash'
      const kick=person.serving && stroke==='topspin'
      const sliceServe=person.serving && stroke==='slice'
      if(overhead || (!prepare && !hit))sideOfBall=undefined
      else if(!missed && (!hit || sideOfBall===undefined)){
        const stride=manual ? lateral*(person.vy??0)*p.y/size : 0
        sideOfBall=turnSide(sideOfBall,target.x,stride,until,dt)
      }
      if(lastReach && !missed){
        // Meet a running shot relative to the next stride. Reaching for
        // the world-space mark from here would pull the arms past it.
        const lead=T.MathUtils.clamp(until,0,.16)/size
        reachPoint.x-=lateral*(person.vy??0)*p.y*lead
        reachPoint.z-=s*(person.vx??0)*p.x*lead
      }
      const wing=sideOfBall??1
      const committed=!state.match || !human || state.queuedHit
      // Start the topspin loop just before the end of the unit turn.
      // The grip can drop with the frame instead of snapping down late.
      const duration=stroke==='volley'?.096:stroke==='drop'?.125:stroke==='topspin'?.19:.155
      const backhand=overhead?0:(1-wing)*.5
      const slice=stroke==='slice' && !overhead
      const lob=stroke==='lob' && !overhead
      const drive=plan ? returnDrive(until,duration,committed)
        : !committed || manual ? 0 : T.MathUtils.clamp((1.45-ball.z)/.68,0,1)
      const accelerating=smoothstep(drive,0,1)
      const wind=service?toss*(1-rise):prepare*(1-accelerating)*(stroke==='volley' ? .38 : 1)
      const release=person.serving?swing*(1-through):0
      const meet=service?rise:hit?swing*(1-through):prepare*accelerating
      const contactX=hit?impact.x/size:target.x
      const wide=wideBackhand(wing,stroke,contactX)*meet
      const intercept=hit?contact:plan
      // A drill plays the swing faster. Run the serve landing through
      // the same fraction of the swing so it finishes before recovery.
      const elapsed=(person.swing-.35)*(state.match || person.serving ? .5 : .3)
      const serve=service && !b.held ? serveStep(b.z,b.t-strikeAt,b.t)
        : person.serving && hit && contact ? serveStep(contact.z,elapsed) : null
      const counter=serve?.counter??0
      const smash=stroke==='smash' && intercept ? smashStep(intercept.z,hit?elapsed:-until) : null
      const smashWeight=hit?1:prepare
      const toe=smash ? smash.drive*smashWeight : 0
      const net=!!smash || stroke==='volley'
      const finish=swing*through
      const soft=slice||stroke==='drop'
      const ground=!overhead && (stroke==='drive'||stroke==='topspin')
      const finishTurn=ground && hit ? driveFollow(wing,stroke==='topspin',swing,through) : null
      const turning=finishTurn?.turn??0
      const cutFinish=slice && hit ? sliceFollow(wing,target.y,swing,through) : null
      const cushion=stroke==='drop' && !hit ? dropSet(wing,wind,meet) : null
      const softStep=soft ? touchStep(stroke==='drop',prepare,meet,finish,target.y) : null
      const approach=ground || lob ? driveStep(prepare,meet,finish) : softStep
      const lowFinish=softStep?.support??0
      const block=stroke==='volley'?volleySet(target.y,prepare,meet,finish):null
      const stepIn=smash ? .095*Math.max(prepare,swing*(1-smoothstep(finishTime,.45,1))) : block?.advance??approach?.advance??0
      const lift=serve ? serve.lift/size : smash ? smash.lift*smashWeight/size : meet*T.MathUtils.clamp((target.y-1.52)*.54,0,.205)
      // Get down to low groundstrokes during the turn. Waiting until the
      // strings reach the ball leaves no time for the knees to extend.
      const low=block?.bend??((meet+(overhead?0:.68*wind))*(1-smoothstep(target.y,.19,.68))+lowFinish)
      // Stagger the server's feet. The receiver waits with knees flexed
      // and a hand on the throat until committing to a side.
      const stance=service?1-toss:0
      const serveDrive=person.serving ? rise+release : 0
      // Settle the last shuffle during the take-back.
      // Waiting for contact can leave the leading shoe behind the hips.
      const plant=meet>.12 || ((approach!==null || block!==null) && prepare>.55)
      const brace=!!block && (hit ? elapsed<.036 : !!plan && until<.105)
      // Walking between points uses a separate gait. Never pass a
      // walking shoe or a rotated position back to the rally solver.
      const stride=steps(state.time,lateral*state.who[i].y*p.y/size,s*state.who[i].x*p.x/size,
        person.serving?.085:wing*(net?stepIn:.095*Math.max(prepare,meet+lowFinish+.45*turning)),plant,stepIn,brace)
      const {turn,pace:running,step}=pose?{turn:0,pace:0,step:0}:stride
      const feet=pose?stride.feet.map(shoe=>({...shoe})):stride.feet
      // The site projects the two court axes at different scales. Count
      // steps by distance on that surface, including on a diagonal.
      const bearing=pose?.heading??0
      const gait=pose?pose.stride*4.84*Math.hypot(p.x*Math.sin(bearing),p.y*Math.cos(bearing)):0
      if(pose)for(const shoe of feet){
        const phase=gait+(shoe.side>0?Math.PI:0)
        const u=phase/Math.PI%2
        // Step around on the balls of the feet before the underarm pass.
        const pivotStep=Math.max(0,shoe.side*Math.sin(2*Math.PI*(pose.pivot??0)))
        const skip=Math.max(0,Math.sin(phase))*pose.walking
        // Move the planted shoe back by exactly the ground travelled.
        // Roll off the toe, then swing the free foot to a heel landing.
        const reach=Math.PI/(2*4.84*size)
        const swing=u<1 ? 2*u-1-.32*Math.sin(2*Math.PI*u) : 3-2*u
        shoe.x=shoe.side*(.177-.065*pose.walking+.044*bend-.024*pivotStep)
        shoe.z=reach*swing*pose.walking+.221*sit
        shoe.yaw=.12*shoe.side
        shoe.lift=.057*skip+.043*pivotStep
        shoe.pitch=(.14+.29*Math.cos(phase))*skip+.22*pivotStep
      }
      // A small split step on the opponent's strike, then absorb the
      // landing through the knees before pushing off towards the ball.
      reaction=incoming ? incomingSplit(b.t,reset?undefined:reaction,dt)
        : state.phase==='toss'&&!service ? b.t-strikeAt
        : state.phase==='rally' ? b.t-(b.meet?.at??b.tc??Infinity) : 1
      const split=splitStep(reaction,running)
      const read=incoming && b.land ? receiveTurn(b.t,running,lateral*(b.land.y-person.y)) : 0
      const readyTurn=turn+read
      const heel=.61*(serve?.toe??0)+.18*split.toe
      const hop=split.lift/size
      const ready=service?0:(1-running)*(1-prepare)*(1-swing)
      const travel=(1-prepare)*(1-swing)*(service?0:1)
      // On a drive, carry the hitting elbow up on the forehand and
      // the supporting elbow across on the two-handed backhand.
      const follow=ground ? finish : 0
      const wrap=follow*Math.max(0,wing), backWrap=follow*Math.max(0,-wing)
      const guideLift=backWrap+(lob?.7*backhand*finish:0)
      // Extend along the outgoing line before wrapping around the shoulder.
      // The recorded destination stays fixed even if the next aim changes.
      const line=hit && b.land && contact ? T.MathUtils.clamp(
        lateral*(b.land.y-contact.y)*p.y/Math.max(1,Math.abs(b.land.x-contact.x)*p.x),-.55,.55) : 0
      const steer=line*turnWeight
      const compact=stroke==='volley'||stroke==='drop'
      const pivot=overhead||net?0:(1-running)*(compact?.4:stroke==='slice'?.68:1)*(.33*meet+.52*finish+(finishTurn?.pivot??0))
      const coil=service?.121*wind*(1-(serve?.toe??0)):cushion?.bend??(lob?.112:.082)*wind
      const load=.203*sit+.234*bend+.115*resting-(idle?.breath??0)+coil+(approach?.bend??0)+(stroke==='volley'?.17:.104)*low+.023*running+.038*step*step+.03*ready+
        (smash?smash.bend*smashWeight/size:0)+.052*(serve?.land??0)+split.bend+(cutFinish?.bend??0)
      // Keep the hitting shoulder in front through a backhand cut. A
      // forehand slice opens towards the net with a shorter follow-through.
      const unwind=slice ? wing*(.86*wind+(.18+.39*backhand)*meet+(.63*backhand-.31)*finish)
        : wing*(.86*wind+.18*meet-(compact?.29:sliceServe?.54:lob?.62:.96)*finish-.12*turning)
      torso.rotation.set(.092+1.03*bend+.76*resting+.12*fixing+.09*ready+.15*forward-.23*(toss+release)+(overhead?.32:.16)*finish+.3*low+
        (smash?.16*meet:stroke==='volley'?.11*meet:0)+.13*counter,
        .39*stance+unwind+.32*steer+travel*(.58*readyTurn+.135*step)-.39*wide,
        -.17*sideways-(service?.26:.12)*wing*wind+(overhead?.29*meet:0))
      const transfer=(idle?.shift??0)+T.MathUtils.clamp(target.x*.22,-.14,.14)*meet-.045*wide-(serve?.shift??0)+.075*travel*read
      // Carry the hips over the front shoe while the strings extend.
      // A running volley already has that momentum from the stride.
      const press=(block?.press??0)*(1-running)
      torso.position.set(.075*wing*wind+transfer-.07*wing*finish,hipHeight+lift-load,.093*meet+(overhead?.132:.076)*finish+.068*pivot+.046*press)
        .sub(direction.set(0,.4*torso.scale.y,0).applyQuaternion(torso.quaternion))
      // Sink into a wide plant rather than stretching a straight leg.
      // Ease out as the trailing shoe catches up under the hips.
      let compression=0
      for(const shoe of feet){
        const hip=joint(.095*shoe.side,.4)
        const spread=(hip.x-shoe.x)**2+(hip.z-shoe.z)**2
        const height=hip.y-lift-shoe.lift-soleHeight(shoe.pitch)
        compression=Math.max(compression,height-Math.sqrt(Math.max(.1,.52**2-spread)))
      }
      const bendRate=compression>crouch?35:17
      crouch=T.MathUtils.lerp(crouch,Math.min(.094,compression),1-Math.exp(-dt*bendRate))
      // The leg extends before leaving the court. Carry the hips up with
      // the ankle as the lead heel comes off the ground.
      const riseFromFeet=soleHeight(heel)-.04+hop-crouch
      torso.position.y+=riseFromFeet

      // Blend sight angles before the follow-through moves the frame
      // away from the impact point. Track fast departures without a jerk.
      const followBall=smoothstep(finishTime,.3,.95)
      const track=1-Math.exp(-dt*(hit?14:18))
      headTurn=T.MathUtils.lerp(headTurn,.73*(hit?T.MathUtils.lerp(look(hit),look(ball),followBall):look(ball)),track)
      headNod=T.MathUtils.lerp(headNod,-.69*(hit?T.MathUtils.lerp(tilt(hit),tilt(ball),followBall):tilt(ball)),track)

      // Wind up on the incoming side. Let the string bed meet the ball,
      // then finish across the body, high on spin and short for a volley.
      const rest=racquetCarry(running,readyTurn,step)
      const dip=stroke==='topspin' && prepare ? topspinDip(drive,target.y)*prepare : 0
      // Carry the ready grip with the shoulders as the split step lands.
      const strings=new V(rest.x,rest.y+riseFromFeet-split.bend+.009*Math.sin(state.time*4+i),rest.z)
      // Reach across for a lob over the other shoulder instead of pulling
      // the hips sideways to keep the racquet vertical.
      const smashAngle=smash?T.MathUtils.clamp(.18-target.x,-.62,.85):0
      if(service){
        strings.copy(ball)
      } else if(prepare){
        // Fold the elbow with the head behind the shoulder, then
        // extend into a smash as the guiding arm folds away.
        const set=smash?new V(.48,1.295,-.31):
          block?new V(.47*wing-.13*backhand,block.start,.42-.15*backhand):
          cushion?new V(.53*wing,groundSet(stroke,target.y,prepare,drive),cushion.depth):
          new V(.72*wing,groundSet(stroke,target.y,prepare,drive),.04-.17*wing)
        // Carry the frame closer and more upright during the unit turn.
        // Unwind before impact so the strings still meet the recorded ball.
        if(ground){
          set.y+=.17*wind
          set.x-=.09*wing*wind
        }
        // Keep the raised frame beside the shoulder, out of the eye line.
        if(slice && wing<0){
          set.x-=.105*wing
          set.z+=.09*wing
        }
        set.z+=.44*(1-wing*wing)
        strings.lerp(set,prepare).lerp(target,meet)
        strings.y-=stringCentre*dip
      }
      if(hit){
        const end=sliceServe?new V(-.54,.63,.55):overhead?new V(kick?.48:-.42,.55,.49):
          block?new V(.41*wing,block.end,.72):
          stroke==='drop'?new V(.46*wing,T.MathUtils.clamp(hit.y-.035,.39,1.08),.55):
          slice?new V((.64+.08*backhand)*wing,T.MathUtils.clamp(hit.y-.055,.34,.94),.68):
          lob?new V((.36+.16*backhand)*wing,1.28,.65-.15*backhand):new V(-.47*wing,stroke==='topspin'?1.19:1.05,.38)
        hit.lerp(end,through)
        const arc=Math.sin(Math.PI*through)
        hit.x+=.34*steer
        hit.z+=(compact?.024:overhead?.19:lob?.118-.075*backhand:.118)*arc
        hit.y+=(stroke==='topspin'?.175:slice?-.095:stroke==='drop'?-.029:.025)*arc
        strings.lerp(hit,swing)
        // Let the frame travel around the shoulder while the hands
        // stay in front. Otherwise the handle can cross the guide wrist.
        strings.x+=.045*backWrap-.17*wrap
        if(cutFinish)strings.x+=cutFinish.spread
        strings.z-=.31*backWrap
        if(lob)recoverLob(strings,backhand,swing)
      }
      if(prepare || service || hit){
        // Brush up and out for a kick, across the ball for a slice.
        const across=sliceServe?4.2:kick?3.1:-wing*(overhead?.52:1.18)
        const brush=kick?.85:sliceServe?-.68:overhead?-1.55:stroke==='slice'?-2.1:stroke==='topspin'?4.2:
          stroke==='lob'?4.75:stroke==='drive'?2.25:stroke==='drop'?-.94:0
        const pace=kick?7.2:sliceServe?8.2:overhead?9:stroke==='volley'||stroke==='drop'?2.6:6.3
        const offset=hit?strokeOffset(finishTime,followTime*(state.match?.5:.3),true):
          service ? (b.held?0:serveOffset(rise,strikeAt-b.t)) : strokeOffset(drive,duration,false)*prepare
        strings.addScaledVector(direction.set(across,brush,pace),offset)
        strings.y=Math.max(.14,strings.y)
      }
      const shoulderPivot=joint(.186,.78)
      // In the ready position the head sits above the hands. At contact
      // turn the handle across the incoming ball.
      const reach=strings.clone().sub(shoulderPivot)
      const open=stroke==='slice'||stroke==='lob'||stroke==='drop'
      const pitch=smash?-.31:overhead?-.12:open?.29:stroke==='volley'?.12:stroke==='topspin'?-.14:0
      const faceWeight=meet+(soft || lob ? .75*finish : 0)
      const facing=new V(0,pitch*faceWeight,1).normalize()
      const slope=T.MathUtils.clamp(reach.y*1.65,-.84,.85)
      const square=racquetArc(wing,slope,stroke,person.serving,through,contactX)+smashAngle*(1-through)
      // Keep the drop pickup in front with the second hand on the grip.
      const pickup=stroke==='drop' ? .24*Math.max(0,-wing) : 0
      const set=service?.25+toss-2.38*drop:overhead?1.21:
        slice?.61+.23*backhand:open||compact?.61-pickup:.47-.69*drive+(ground?.48*wind:0)
      const setAngle=Math.PI/2+wing*(set-Math.PI/2)
      const active=service?1:hit?swing:prepare
      const roll=finishTurn?.roll??cutFinish?.roll??0
      // Turn the frame up before the final extension of the serving arm.
      const squareUp=service?rise+.55*rise*(1-rise):hit?1:meet
      const angle=T.MathUtils.lerp(rest.angle,T.MathUtils.lerp(setAngle,square,squareUp),active)-roll-wing*dip
      // Let the head lag behind the hands on a backhand, especially
      // when stretching across the body for a running ball.
      const depth=service ? .93-1.45*toss-1.02*drop : hit ? .18 : compact ? cushion?.shaft??.18 : smash?-.84:-.42
      // Lead a backhand block with the knuckles, keeping the head to
      // the side of the face rather than in line with the forearm.
      const hingeBack=backhand*(block?.55:soft?.28:0)
      const tiltZ=T.MathUtils.lerp(1.02-.24*running,depth,active)-hingeBack*prepare*(1-accelerating)
      const lag=overhead||net||cushion?0:Math.max(0,-wing)*prepare*accelerating*(1-accelerating**3)
      const driveZ=T.MathUtils.lerp(tiltZ,(overhead?0:.08)-Math.sin(angle)*pitch,meet)-.29*wide
      // Fold the head back over the opposite shoulder on a forehand too.
      // This leaves the wrist at an angle to the grip as the elbow rises.
      const axis=new V(Math.cos(angle),Math.sin(angle),driveZ-(.65+.32*running)*lag-.86*wrap-1.28*backWrap).normalize()
      if(pose){
        if(pose.shake!=null)axis.set(.21,-.64,-.73).normalize()
        else walkingRacquet(axis,pose.carry,raised,settled)
      }
      if(fixing)axis.lerp(new V(-.76,.64,.11),fixing).normalize()
      if(steer){
        facing.applyAxisAngle(up,steer)
        axis.applyAxisAngle(up,steer)
      }
      // Allow the felt to compress against the near face of the strings.
      const radius=ballRadiusAt(new V(b.x*p.x,b.z,b.y*p.y))
      strings.addScaledVector(facing,-.85*radius*meet/size)
      // Aim the serving hand at its impact position while the head
      // trails behind. Using the tilted shaft here would throw the wrist
      // across the body and then bring it back in the last few frames.
      const atContact=service ? direction.set(Math.cos(square),Math.sin(square),-Math.sin(square)*pitch).normalize() : axis
      const hold=strings.addScaledVector(atContact,-stringCentre)
      if(pose){
        const walking=new V(.32,.51-.16*bend,.16+.086*Math.sin(gait)*pose.walking)
        if(shoulderCarry)walking.lerp(new V(.247,.747,.183),shoulderCarry)
        if(both)walking.lerp(new V(.065,.625,.298),both)
        walking.lerp(new V(.174,.385,.237),resting)
        hold.lerp(walking,settled)
      }
      if(fixing)hold.lerp(new V(.148,.628,.332),fixing)
      if(service)serveWrist(hold,shoulderPivot,toss,drop,rise)
      const lean=direction.subVectors(hold,shoulderPivot)
      // Two .216 segments leave a little flex at .428. Reach with the
      // shoulder and transfer weight instead of lengthening the forearm.
      const span=.428
      lean.setLength(T.MathUtils.clamp(shoulderReach(lean.length()+.023*wide,span),0,.25)*meet)
      shoulderPivot.add(lean)
      // Let the chest tip into a stretch while keeping the hips nearer
      // the planted foot. Preserve the solved hitting shoulder exactly.
      torso.rotation.x+=lean.z
      torso.rotation.z-=lean.x
      torso.position.add(direction.subVectors(shoulderPivot,joint(.186,.78)))
      // Allow the shoulders to turn beneath a steady head.
      head.rotation.set(-.25*drink+headNod*(1-fixing)+.44*fixing-.62*torso.rotation.x,headTurn-.8*torso.rotation.y,-.72*torso.rotation.z,'YXZ')
      // Keep both hands together when a shuffle turns into a backhand.
      // Allow a few frames to bring the free arm back after braking.
      guiding+=T.MathUtils.clamp(rest.guide-guiding,-8*dt,7*dt)
      const guide=travel*T.MathUtils.lerp(guiding,1,backhand*smoothstep(prepare,0,.12))
      const carry=travel-guide
      const cut=stroke==='slice'||stroke==='volley'
      // Free the guide hand before the short volley punch so it can
      // counterbalance the block without snapping away from the throat.
      const releaseWeight=block && plan ? smoothstep(until,.015,.206) : 1-accelerating
      const support=(cut ? prepare*releaseWeight : prepare+swing)*backhand
      const weight=pose?T.MathUtils.lerp(guide,both,settled):Math.min(1,guide+support)*(1-fixing)
      const gripAt=(.089+.05*(cut ? weight : guide))*racketScale
      const guideShoulder=joint(-.186,.78)
      // Bring the handle inside the guide arm's reach during the turn
      // and the two-handed finish. Leave the impact pose untouched.
      const tuck=soft ? wind*backhand : backWrap
      if(tuck){
        const extension=direction.copy(hold).addScaledVector(axis,gripAt).sub(guideShoulder)
        hold.sub(extension.setLength(guideRetraction(extension.length(),span,tuck)))
      }
      hold.sub(shoulderPivot).clampLength(0,span).add(shoulderPivot)
      racket.position.copy(hold)
      const across=facing.clone().cross(axis)
      if(across.lengthSq()<1e-6)across.crossVectors(up,axis)
      across.normalize()
      racket.quaternion.setFromRotationMatrix(basis.makeBasis(axis,across,direction.crossVectors(axis,across)))
      // Turn the forearm over after contact. Keep the face quiet for a
      // block volley and slightly open through the cut of a slice.
      racket.rotateX(.48*travel+wing*finish*(overhead?.93:stroke==='topspin'?.82:open?-.27:compact?0:.45))
      if(service)racket.rotateX(-1.1*drop*wind)
      for(const [index,{side,bend:armBend,thigh,calf,foot,shorts,sock,sleeve,upper,lower,wrist,hand,shade}] of limbs.entries()){
        const shoe=feet[index]
        const trail=side===1 ? serveDrive+.72*finish*(person.serving?1:0)+.5*toe+.58*counter : 0
        // A running stride already lifts the heel. Keep the free shoe low
        // through contact so the next step can take the player's weight.
        const heelRise=.32*(cushion?.heel??meet)+.18*finish+.2*turning+.115*(cutFinish?.reach??0)
        const push=heel+(overhead ? .29*toe : ((1-running)*heelRise+.1*press)*Math.max(0,side*wing))
        let pitch=shoe.pitch+.52*trail+push
        // The first recovery stride can start in the air. Don't stack
        // its lift on top of the jump and bounce twice before landing.
        const stride=serve ? Math.max(shoe.lift*(1-serve.toe),lift) : shoe.lift*(1-.35*running*meet)+lift
        const clearance=stride+hop+.081*trail
        // Unwind the outside foot with the hip. Let the stride take over
        // as that shoe leaves the ground for recovery.
        const turnIn=-side*pivot*Math.max(0,side*wing)*(1-smoothstep(shoe.lift,0,.08))
        const {heading,x,z}=pivotShoe(shoe.yaw,push,turnIn)
        const ankle=new V(shoe.x+x,soleHeight(pitch)+clearance,shoe.z+z-.16*trail)
        const hip=joint(.095*side,.4)
        // Let airborne shoes follow the rotating hips on a serve or
        // wide smash, keeping the knees slightly bent.
        if(serve || (toe && side===1)){
          const free=serve ? (side===1?trail:serve.toe) : toe
          const tucked=direction.subVectors(ankle,hip).clampLength(0,.51).add(hip)
          ankle.lerp(tucked,smoothstep(free,0,.55))
        }
        if(!overhead || (smash && side<0))pitch=rollOff(hip,ankle,heading,pitch)
        const knee=hip.clone().lerp(ankle,.5)
        // The knee bends across the hip–ankle axis, along the shoe's
        // heading. Adding bend straight ahead lengthened the trailing shin.
        const leg=direction.subVectors(ankle,hip)
        const kneeFlex=Math.sqrt(Math.max(.0006,.263**2-.25*leg.lengthSq()))
        const pole=new V(Math.sin(heading),0,Math.cos(heading))
        knee.add(pole.projectOnPlane(leg).setLength(kneeFlex))
        thigh(hip,knee);calf(knee,ankle);foot.position.copy(ankle)
        shorts.position.copy(hip)
        shorts.scale.y=hip.distanceTo(knee)/.263
        shorts.quaternion.setFromUnitVectors(up,direction.subVectors(hip,knee).normalize())
        sock.position.copy(ankle)
        sock.quaternion.setFromUnitVectors(up,direction.subVectors(knee,ankle).normalize())
        foot.rotation.set(pitch,heading,0,'YXZ')
        const contact=soleContact(pitch)
        shade.position.set(ankle.x+contact.offset*Math.sin(heading),.002,ankle.z+contact.offset*Math.cos(heading))
        shade.scale.set(.157,2*contact.length,1)
        shade.rotation.set(-Math.PI/2,heading,0,'YXZ')
        shade.material.opacity=.72*(1-smoothstep(ankle.y-soleHeight(pitch),0,.09))
        const shoulder=side===1?shoulderPivot:guideShoulder
        const palm=side===1?hold:new V(-.23-.16*wind+.15*carry*turn,
          .59+.17*wind+carry*(.04-.062*step),.25+.19*wind-.17*step*carry)
        // The free arm gauges a high ball, or reaches across during a
        // forehand turn, then folds in as the hitting arm comes through.
        if(side<0 && overhead && !service){
          if(smash){
            palm.lerp(new V(-.12,1.24,.29),wind)
            // Follow the rotating chest. A fixed point can leave the
            // hand behind the shirt as the player leans into the ball.
            palm.lerp(joint(-.16,.64,.26),meet+.82*finish)
          }else palm.lerp(joint(-.14,.64,.25),meet+.82*finish)
        }
        if(side<0 && !overhead && wing>0){
          // The guide arm tracks the height of the feed, then draws
          // towards the ribs to make space for the racquet to come through.
          const height=T.MathUtils.clamp(target.y,.4,1.1)
          palm.lerp(new V(.14,.64+.26*height,.46),wind*wing)
          palm.lerp(new V(-.18,.57+.16*height,.36),wing*meet)
          palm.lerp(slice?joint(-.19,.72,.32):new V(-.15,.79,.29),wing*finish)
        }
        // Release the throat as the slice accelerates. Open the free
        // arm behind the body to balance the long forward reach.
        // Pass outside the shoulder so the elbow stays open through the cut.
        if(side<0 && slice && backhand)palm.lerp(new V(-.51,.81,-.31),backhand*(finish+.62*meet))
        if(side<0 && block && wing<0){
          // Open from the shoulder as the fingers leave the throat. Waiting
          // for the punch folds the wrist back against the shoulder first.
          // Bring the arm forward as the punch finishes, before the guide
          // hand has to catch up with the rising handle.
          const open=plan ? prepare*(1-releaseWeight) : meet+.75*finish*(1-guide)
          palm.lerp(new V(-.5,.68-.16*low,-.1),-wing*open)
          if(plan)palm.x+=wing*.56*open*(1-open)
        }
        if(side<0 && service){
          // Cradle the ball above the fingers, then release it on the toss.
          palm.set(ball.x,1.15/size-.052-(p.details?.press??0),ball.z)
          palm.lerp(new V(-.16,1.32,.26),b.held?0:smoothstep(b.t,0,Math.min(.22,strikeAt*.48)))
          palm.lerp(joint(-.14,.64,.25),rise)
        }
        // Guide a backhand slice by the throat, then release it into
        // the cut. On a two-handed drive the second hand stays on the grip.
        if(side<0){
          if(pose){
            palm.set(-.27,.53,.16-.1*Math.sin(gait)*pose.walking)
            if(pose.shake){
              const other=new V(0,1.16+.046*Math.sin(state.time*10),-.13*p.y)
              palm.lerp(body.worldToLocal(other),pose.shake)
            } else if(p.details?.coin && i===0 || p.details?.can?.centre && p.details.can.i===i){
              palm.lerp(body.worldToLocal(new V((i?-.32:.32)*p.x,1.096,-.19*p.y)),.95)
            }
            if(drink){
              palm.lerp(joint(-.066,.896,.247),drink)
              bottle.rotation.x=-1.13*drink
              bottle.position.copy(palm)
            }
            palm.lerp(new V(-.169,.387,.231),resting)
            if(pose.throw && pose.release){
              const release=new V(pose.release.x*p.x,1.09,pose.release.y*p.y)
              palm.lerp(body.worldToLocal(release),pose.throw)
            }
            if(bend && pose.pickup){
              const ground=new V(pose.pickup.x*p.x,.066,pose.pickup.y*p.y)
              ground.y=ballRadiusAt(ground)
              body.worldToLocal(ground)
              palm.lerp(ground,bend)
            }
          }
          if(fixing){
            const touch=hold.clone().addScaledVector(axis,stringCentre+.028*Math.sin(state.time*12))
            palm.lerp(touch,fixing)
          }
          const gripPoint=hold.clone().addScaledVector(axis,gripAt)
          if(weight){
            // On a backhand block the free hand has further to travel.
            // Lead the returning handle and ease the fingers onto it.
            const close=Math.min(1,weight/.9)
            palm.lerp(gripPoint,block && hit ? close+backhand*close*(1-close) : close)
            if(backhand && (cut || hit))releaseGuide(palm,racket.quaternion,weight,cut)
            else if(hit && !overhead)recoverGuide(palm,weight)
            // Reach from the shoulder for the last few centimetres.
            const reach=direction.subVectors(palm,shoulder)
            shoulder.add(reach.setLength(T.MathUtils.clamp(shoulderReach(reach.length(),span),0,.048)*weight))
          }
          palm.sub(shoulder).clampLength(0,span).add(shoulder)
          secondGrip.visible=weight>.8 && palm.distanceToSquared(gripPoint)<.018**2
          // Keep closed fingers on the handle as the wrist settles.
          if(secondGrip.visible)secondGrip.position.copy(gripPoint)
        }
        const elbow=shoulder.clone().lerp(palm,.5)
        const arm=direction.subVectors(palm,shoulder)
        const flex=Math.sqrt(Math.max(.0006,.216**2-.25*arm.lengthSq()))
        const hinge=new V(side*.64,-1,-.41)
        if(side>0 && smash)hinge.lerp(new V(.9,-.14,-.55),wind)
        if(side>0 && wide)hinge.lerp(new V(-.36,-.82,-.96),wide)
        if(side>0 && wrap)hinge.lerp(new V(.84,.15,.58),wrap)
        if(side<0 && guideLift)hinge.lerp(new V(-1,.8,.66),guideLift)
        arm.normalize()
        elbow.addScaledVector(elbowBend(armBend,arm,hinge,gripDt),flex)
        upper(shoulder,elbow);sleeve(shoulder,elbow)
        lower(elbow,palm)
        wrist.quaternion.setFromUnitVectors(up,direction.subVectors(elbow,palm).normalize())
        wrist.position.copy(palm).addScaledVector(direction,.057)
        hand.position.copy(palm)
        if(side<0 && pose)body.localToWorld(palms[i].copy(palm))
        // Keep the heel of the hand on its bevel as the serve folds down.
        if(both && (side===1 || secondGrip.visible))backhandGrip(direction,racket.quaternion,side,both*settled,'drive')
        else if(side===1 && shoulderCarry)singleGrip(direction,racket.quaternion,'volley',.76*shoulderCarry*settled)
        else if(side===1 && person.serving)serveGrip(direction,racket.quaternion,toss,swing)
        else if(side===1 && smash)serveGrip(direction,racket.quaternion,Math.max(prepare,swing))
        else if(support && (side===1 ? !cut : secondGrip.visible))backhandGrip(direction,racket.quaternion,side,support,stroke)
        else if(side===1 && !overhead && (cut || wing>0)){
          const grip=block ? Math.max(prepare,swing) : lob ? Math.max(prepare,meet+.72*finish) : meet+.82*finish+.8*wind
          singleGrip(direction,racket.quaternion,stroke,soft || ground ? Math.max(prepare,swing) : grip)
        }
        if(side===1)orientRallyGrip(hand,axis,direction,gripDt)
        else {
          if(secondGrip.visible){
            orientRallyGrip(secondGrip,axis,direction,hand.visible?undefined:gripDt)
          }else hand.quaternion.setFromUnitVectors(up,direction.negate())
          hand.visible=!secondGrip.visible
        }
      }
    }
  }
  const players=[player(0),player(1)]
  const footprint=new T.RingGeometry(.62,.676,48)
  const feet=players.map(()=>new T.Mesh(footprint,new T.MeshBasicMaterial({
    transparent:true,depthWrite:false,opacity:.72,toneMapped:false
  })))
  feet.forEach(ring=>{ring.rotation.x=-Math.PI/2;scene.add(ring)})
  const reducedMotion=game.matchMedia('(prefers-reduced-motion: reduce)')
  const imprint=new T.Mesh(new T.RingGeometry(.76,1,40),new T.MeshBasicMaterial({
    color:'#fffbe4',transparent:true,depthWrite:false,toneMapped:false
  }))
  imprint.rotation.x=-Math.PI/2
  scene.add(imprint)
  // A soft contact shadow directly below the ball separates height from
  // the angled sun shadow, especially when a return passes the net.
  const shadow=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
    map:contactMap,transparent:true,depthWrite:false
  }))
  shadow.rotation.x=-Math.PI/2
  scene.add(shadow)
  const felt=ballFelt()
  const feltMaterial=new T.MeshStandardMaterial({map:felt,emissive:'#515510',roughness:1})
  const ball=mesh(scene,new T.SphereGeometry(1,24,16),feltMaterial)
  const updateDetails=courtDetails(scene,screen,tapes,felt,contactMap)
  const visitPark=matchPark(ground,contactMap)
  const faded=new T.Color('#b9bf8c')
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
  // Keep the aiming cues on the playing surface. The five dots show
  // direction only, leaving the net and incoming ball unobstructed.
  const guidePaint=new T.MeshBasicMaterial({color:'#eaff73',transparent:true,opacity:.84,depthWrite:false,toneMapped:false})
  const dots=Array.from({length:5},(_,i)=>{
    const dot=new T.Shape()
    dot.absarc(.84+i*.49,0,.121-i*.016,0,Math.PI*2,false)
    return dot
  })
  const guide=new T.Mesh(new T.ShapeGeometry(dots,8).rotateX(-Math.PI/2),guidePaint)
  const box=new T.Mesh(new T.PlaneGeometry(1,1),guidePaint.clone())
  box.material.opacity=.14
  box.rotation.x=-Math.PI/2
  ground.add(box)
  scene.add(guide)
  const camera=new T.OrthographicCamera()
  const baselineCam=new T.PerspectiveCamera(35,1,.1,180)
  const courtside=new T.PerspectiveCamera(24,1,.05,90)
  let lastFocus:number|null=null, lastTime=-1, along=0, across=0
  function track(state:State,focus:0|1){
    const p=state.who[focus], end=focus?-1:1
    const dt=state.time-lastTime
    // Damp the pan in game time so replays, pauses and frame rate changes
    // all use the same path. Cut cleanly on rewinds and changes of end.
    const snap=lastFocus!==focus || dt<0 || dt>.15 ||
      Math.hypot(p.x-along,p.y-across)>2 || state.phase==='serve-wait' && !p.moved
    const ease=snap?1:1-Math.exp(-dt*13)
    along+=(p.x-along)*ease
    across+=(p.y-across)*ease
    lastFocus=focus
    lastTime=state.time
    // Stay inside the sideline furniture. Near the net, raise the eye
    // so that the tape does not run through the player's torso.
    const z=T.MathUtils.clamp(across-4.2*end*(p.hand==='right'?-1:1),-5.65,5.65)
    const distance=Math.sqrt(8.45**2-(across-z)**2)
    courtside.position.set(along-end*distance,2.5+1.5*(1-smoothstep(Math.abs(along),1,5)),z)
    courtside.lookAt(along-end*.22,1.29,across)
    courtside.updateMatrixWorld()
  }
  const ray=new T.Vector3()
  const parkHaze=new T.Fog('#b5d8e2',17,56)
  let park:ReturnType<typeof parkSurround>|undefined, immersive=false, paired=false
  function pick(x:number,y:number){
    ray.set(2*x/game.innerWidth-1,1-2*y/game.innerHeight,.5).unproject(baselineCam).sub(baselineCam.position)
    ray.multiplyScalar(-baselineCam.position.y/Math.min(-.0001,ray.y)).add(baselineCam.position)
    return {x:ray.x,y:ray.z}
  }
  let projection:Projection, ppm=1, renderedElevation=0, current='', grass:T.CanvasTexture|undefined
  function pixelsPerUnit(position:T.Vector3){
    if(!immersive)return ppm
    const depth=-ray.copy(position).applyMatrix4(baselineCam.matrixWorldInverse).z
    return game.innerHeight*baselineCam.projectionMatrix.elements[5]/(2*depth)
  }
  function ballRadiusAt(position:T.Vector3){
    // No screen-space enlargement or cap when the camera is right by the player.
    return projection.focus!=null ? .04 : matchBallRadius(pixelsPerUnit(position),immersive)
  }
  let staff:ReturnType<typeof createMatchCrew>|undefined
  let stadium:ReturnType<typeof createMatchStadium>|undefined
  let hall:ReturnType<typeof indoorHall>|undefined,acrylic:T.CanvasTexture|undefined
  let changing=false
  function draw(state:State,target:AimPoint|null,classic:boolean,adjusting=false){
    if(canvas.hidden!==classic)canvas.hidden=classic
    const venue=state.match?state.venue:'local'
    if(current!==venue || immersive!==projection.immersive || paired!==!!state.twoPlayer || renderedElevation!==projection.elevation) {
      paired=!!state.twoPlayer
      immersive=projection.immersive
      if(immersive && venue==='local' && !park){
        park=parkSurround(bench)
        scene.add(park.root)
      }
      if(park)park.root.visible=immersive && venue==='local'
      if(current!==venue) {
        current=venue
        if(staff){disposeModels(staff.root); staff=undefined}
        stadium?.dispose()
        const label=venue==='local'?'':Array.from(game.document.querySelectorAll<HTMLOptionElement>('#venue option')).find(o=>o.value===venue)?.textContent||''
        const indoor=venue==='indoor'
        if(indoor&&!hall){
          hall=indoorHall()
          scene.add(hall.root)
        }
        if(hall)hall.root.visible=indoor
        stadium=label&&!indoor?createMatchStadium(venue,label.split(' · ').pop()!):undefined
        if(stadium)scene.add(stadium.root)
        courtMaterial.map=stadium?(grass??=paintCourt('grass')):indoor?(acrylic??=paintCourt('acrylic')):texture
        onVenue?.(label)
      }
      scene.fog=park?.root.visible?parkHaze:null
      scene.background=stadium?.background??(hall?.root.visible?hall.background:scene.fog?.color??null)
      resize()
    }
    const change=!!projection?.details?.change
    if(changing!==change){changing=change;onChange?.(change)}
    if(classic || !projection)return
    const details=projection.details
    const staffed=!!state.match && !state.twoPlayer && (state.level==='club'||state.level==='expert')
    if(staffed && !staff){
      staff=createMatchCrew(venue==='arena'?'queens':'wimbledon')
      ground.add(staff.root)
    }
    if(staff)staff.root.visible=staffed
    updateDetails(details,state.time,projection.x,projection.y,reducedMotion.matches)
    const focus=projection.focus
    if(focus!=null)track(details?.poses?{...state,who:state.who.map((p,i)=>({...p,...details.poses![i]}))}:state,focus)
    else lastFocus=null
    // These cutaway sets have only one back wall. Put it behind the
    // player being filmed, leaving the regular overhead views intact.
    if(park?.root.visible){
      park.root.rotation.y=focus===0?Math.PI:0
      // Soften only the distant trees, even with the camera pulled back.
      parkHaze.near=focus==null?baselineCam.position.length()+16:17
      parkHaze.far=parkHaze.near+39
      parkHaze.color.set(state.conditions==='lights'?'#1b3048':state.conditions==='clear'||state.conditions==='breeze'?'#b5d8e2':'#c6d1d2')
    }
    if(hall)hall.root.rotation.y=focus===0?Math.PI:0
    const outside=state.match && state.venue!=='indoor'
    const day=outside && state.conditions!=='lights'?matchLight(localHour,state.time):undefined
    projection.light=day
    const night=day?day.night>.5:state.conditions==='lights'
    if(day&&park?.root.visible)parkHaze.color.lerp(new T.Color('#1b3048'),day.night)
    const local=!!state.match && venue==='local'
    const busy=!!(details?.runner||details?.opening||details?.closing||details?.change||details?.rest?.some(r=>r.strings)||details?.poses?.some(p=>p.rest))
    projection.park=visitPark(state.time,night,state.conditions==='rain'||state.conditions==='delay',
      reducedMotion.matches||!local||projection.replay,busy,details?.poses??state.who,state.ball,immersive)
    if(park?.root.visible)park.sway(state.time,projection.park.strength)
    weather(state.match?state.conditions:'clear',state.time,immersive,projection.park.rain,day,busy||!!projection.park.active)
    if(hall?.root.visible){
      hall.side.visible=projection.baseline
      hall.board.update(state)
    }
    const b=state.ball
    players.forEach(update=>update(state,projection))
    feet.forEach((ring,i)=>{
      ring.visible=!details?.poses && !projection.replay && focus==null && state.manual && (!i||paired) && (state.phase==='serve-wait'||state.phase==='rally'||state.phase==='toss')
      if(!ring.visible)return
      ring.position.set(state.who[i].x*projection.x,.015,state.who[i].y*projection.y)
      const ready=state.queuedHit && b.by!==i
      ring.material.color.set(ready?'#eaff73':paired?(i?'#ffae86':'#95ffdb'):'#fff8df')
      ring.material.opacity=ready?1:.82
    })
    const visual=details?.ball??b
    ball.visible=!details?.hidden
    feltMaterial.color.set(0xffffff).lerp(faded,Math.min(.64,(details?.wear??0)*.019))
    ball.position.set(visual.x*projection.x,visual.z,visual.y*projection.y)
    // Use the recorded flight clock so pausing and slow motion stay in sync.
    const spin=state.phase==='toss'?3:state.who[b.by].stroke==='slice'?-12:17
    ball.rotation.set(.38,.57,(b.t??0)*spin*(b.by?1:-1))
    const radius=ballRadiusAt(ball.position)
    ball.scale.setScalar(radius)
    // Ground the smaller ball at the bounce without changing shot physics.
    ball.position.y-=(projection.ballRadius-radius)*(1-smoothstep(b.z,projection.ballRadius,.9))
    if(details?.ball)ball.position.y=Math.max(radius,visual.z)
    if(details?.inHand!=null)ball.position.copy(palms[details.inHand])
    if(staffed)staff?.update(details,ball,projection.x,projection.y)
    if(park?.root.visible)park.board.update(state)
    stadium?.update(details && state.collection?{...state,collection:null}:state,ball,ppm)
    shadow.visible=ball.visible && (!!details?.ball || (!state.collection && !b.held))
    shadow.position.set(ball.position.x,.009,ball.position.z)
    shadow.scale.setScalar(radius*2.75+visual.z*.13)
    shadow.material.opacity=.68/(1+visual.z*.95)
    // Keep the actual landing on the court through a quick return. Use
    // simulation time so the mark stays put on pause and in slow motion.
    const mark=state.lastBounce
    const age=mark?(state.time-mark.time)/.29:1
    imprint.visible=!staffed && !!state.match && age>=0 && age<1
    if(imprint.visible && mark) {
      imprint.position.set(mark.x*projection.x,.013,mark.y*projection.y)
      const scale=focus!=null ? .24 : T.MathUtils.clamp(11/pixelsPerUnit(imprint.position),.22,.55)
      imprint.scale.setScalar(scale*(reducedMotion.matches?1:.72+.52*smoothstep(age,0,.7)))
      imprint.material.opacity=.88*(1-smoothstep(age,.14,1))
    }
    const size=T.MathUtils.clamp(.86*ppm,21,33)
    const markerScale=(sprite:T.Sprite)=>size/pixelsPerUnit(sprite.position)
    const outgoing=!paired && state.phase==='rally' && b.by===0
    const preview=outgoing || (!paired && b.by===1 && (state.phase==='serve-wait'||state.phase==='toss'))
    aim.visible=(!staffed || !!state.showAim) && !details?.poses && focus==null && !!target && (!outgoing || !!b.aimAhead)
    const locked=state.queuedHit && !adjusting
    const serving=!preview && state.phase==='serve-wait'
    box.visible=aim.visible && (serving || (!!target?.range && !locked))
    guide.visible=aim.visible && !preview && state.phase!=='toss' && !locked
    if(aim.visible && target) {
      aim.position.set(target.x*projection.x,.012,target.y*projection.y)
      aim.scale.setScalar(markerScale(aim)*(locked || preview ? .8 : 1))
      // The serve strip follows the active box. Drops and lobs span both wings.
      if(box.visible){
        const range=target.range
        box.scale.set(range ? range.short-range.deep : 5.9,range?.width ?? 4.5,1)
        const offset=range ? range.offset ?? 0 : 2.3
        box.position.set((range ? -(range.short+range.deep)/2 : 3)*Math.sign(target.x),.006,offset*Math.sign(target.y))
      }
      if(guide.visible){
        const from=serving ? b : b.meet??b.preview??state.who[1-b.by]
        const dx=(from.x-target.x)*projection.x, dz=(from.y-target.y)*projection.y
        guide.position.copy(aim.position)
        guide.rotation.y=-Math.atan2(dz,dx)
        guide.scale.setScalar(Math.min(Math.hypot(dx,dz)/4,T.MathUtils.clamp(aim.scale.x,.78,1.35)))
      }
    }
    landing.visible=!staffed && !projection.replay && focus==null && state.phase==='rally' && (paired||b.by===1) && !b.volley && !b.landed && !!b.land
    if(landing.visible && b.land) {
      landing.position.set(b.land.x*projection.x,.012,b.land.y*projection.y)
      landing.scale.setScalar(markerScale(landing)*(1.24-.62*smoothstep(b.t,0,b.T)))
    }
    const meeting=immersive && !reducedMotion.matches && details?.poses?.[0].shake!=null
    if(meeting){
      // The baseline view puts the two players directly behind one another.
      courtside.position.set(2.18,2.7,-7.75)
      courtside.lookAt(0,1.03,0)
      lastFocus=null
    }
    renderer.render(scene,meeting||focus!=null?courtside:immersive?baselineCam:camera)
  }
  input.after(canvas)
  projection=game.attachCourt(draw,elevation,portrait)
  projection.pick=pick
  // Draw the first frame before the parent reveals the iframe, even when paused.
  projection.redraw()
  function resize(){
    const rect=input!.getBoundingClientRect()
    if(!rect.width||!rect.height)return
    const {width,height,ox,oy,scale,baseline}=projection
    ground.scale.set(projection.x,1,projection.y)
    // The input canvas remains the projection reference. Extend the same
    // camera beyond it to show the stands behind the HUD, including on resize.
    const show=stadium||hall?.root.visible
    const wide=show||immersive
    const w=wide?game.innerWidth:rect.width,h=wide?game.innerHeight:rect.height
    const cx=(show?rect.left:0)+ox*rect.width/width
    const cy=(show?rect.top:0)+oy*rect.height/height
    ppm=rect.width*scale/width
    renderedElevation=projection.elevation
    camera.position.setFromSphericalCoords(40,Math.PI/2-projection.elevation,baseline?Math.PI/2:Math.PI/4)
    camera.lookAt(0,0,0)
    Object.assign(camera,{left:-cx/ppm,right:(w-cx)/ppm,top:cy/ppm,bottom:(cy-h)/ppm,near:.1,far:90})
    camera.updateProjectionMatrix()
    if(immersive){
      // Frame the near player's feet, far toss and both tramlines. Raise
      // the sightline on phones. The off-axis frustum accounts for the HUD.
      const {distance,rise,angle,half}=fullCourtLens(rect.width/rect.height,paired)
      baselineCam.position.set(distance,rise,0)
      baselineCam.lookAt(distance-Math.cos(angle),rise-Math.sin(angle),0)
      baselineCam.fov=T.MathUtils.radToDeg(2*half)
      baselineCam.setViewOffset(rect.width,rect.height,-rect.left,-rect.top,w,h)
      baselineCam.updateMatrixWorld()
      // Leave room for the racquet on portrait screens, and frame the
      // feet and toss between the score and the shot controls.
      courtside.fov=T.MathUtils.radToDeg(2*Math.atan(Math.max(1.88,1.94*rect.height/rect.width)/8.25))
      courtside.setViewOffset(rect.width,rect.height,-rect.left,-rect.top,w,h)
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
    acrylic?.dispose()
    hall?.board.texture.dispose()
    park?.board.texture.dispose()
    contactMap.dispose()
    aim.material.map?.dispose()
    landing.material.map?.dispose()
    netting.dispose()
    texture.dispose()
    felt.dispose()
    sun.shadow.dispose()
    renderer.dispose()
    if(!context.isContextLost())context.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
