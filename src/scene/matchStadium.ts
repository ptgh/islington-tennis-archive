import * as T from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Details } from './matchDetails.ts'
import { ballRunner } from './ballRun.ts'
import { createBallCrewKit, createChangeoverShade, createCourtClockCase, createCourtPad, createCourtsideKit,
  createLandmarkClock, createMatchBoard, createSpectatorKit, createStandAisle,
  createStandSeat, umpireArm, createUmpireChair } from './mapFurniture.ts'
import { createFoliageGeometry } from './miniatureMaterials.ts'
import { createStandSpectators } from './standSpectators.ts'

export type Collection = {x:number; y:number; side:number; end:number; net:boolean; duration:number}
type Match = {sets:number[][]; games:number[]; winner:number|null; format:string}
export type StadiumState = {
  venue:string; timer:number; time:number; match:Match|null; labels:string[]; twoPlayer?:boolean
  collection:Collection|null; clap?:number; server:number; ball:{x:number;y:number;z:number}
}

// Only the active game owns these resources. Never dispose the cached Atlas
// worlds when changing match courts.
export function disposeModels(root:T.Object3D) {
  const assets=new Set<T.BufferGeometry|T.Material>()
  root.traverse(node=>{
    if(node instanceof T.InstancedMesh)node.dispose()
    if(node instanceof T.Mesh || node instanceof T.Sprite) {
      if(node instanceof T.Mesh)assets.add(node.geometry)
      assets.add(node.material)
    }
  })
  for(const asset of assets)asset.dispose()
  root.removeFromParent()
}

// One texture for both match boards, updated only when a score changes.
export function scorePanel(title:string,green:boolean,accent=green?'#976ab0':'#ce6d5d') {
  const canvas=document.createElement('canvas')
  canvas.width=768
  canvas.height=244
  const ctx=canvas.getContext('2d')!
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  let last=''
  function update({match:m,labels,server,twoPlayer}:StadiumState) {
    if(!m)return
    const key=[twoPlayer,m.format,server,...m.games,...m.sets,...labels,m.winner].join('/')
    if(last===key)return
    last=key
    ctx.fillStyle=green?'#102a21':'#122139'
    ctx.fillRect(0,0,768,244)
    ctx.fillStyle=accent
    ctx.fillRect(0,0,768,53)
    // Recess the points column and separate the two rows on the existing
    // board texture. Keep the centre free for up to five set scores.
    ctx.fillStyle=green?'#081d18':'#091628'
    ctx.fillRect(607,54,153,186)
    ctx.fillStyle=green?'#587368':'#536783'
    ctx.fillRect(8,146,752,2)
    ctx.fillRect(605,56,2,184)
    ctx.fillStyle='#e0cd96'
    ctx.fillRect(0,52,768,3)
    for(const x of [18,750]){
      ctx.beginPath()
      ctx.arc(x,26,4,0,Math.PI*2)
      ctx.fill()
    }
    ctx.fillStyle='#fff8de'
    ctx.font='bold 38px Georgia'
    ctx.textAlign='center'
    ctx.fillText(title.toUpperCase(),384,40,734)
    ctx.font=m.format==='five'?'bold 62px sans-serif':'bold 72px sans-serif'
    const first=m.format==='five'?320:388, interval=m.format==='five'?62:76
    for(const i of [0,1]) {
      const y=128+i*92
      ctx.fillStyle='#fff8de'
      ctx.textAlign='left'
      ctx.fillText(twoPlayer?'P'+(i+1):i?'RIVAL':'YOU',68,y)
      ctx.textAlign='center'
      if(m.format!=='set')m.sets.forEach((pair,j)=>ctx.fillText(String(pair[i]),first+interval*j,y))
      if(m.winner===null && m.format!=='tie-break')ctx.fillText(String(m.games[i]),first+interval*m.sets.length,y)
      ctx.fillStyle='#edfa8c'
      ctx.fillText(labels[i],682,y,138)
      if(i===server && m.winner===null) {
        ctx.beginPath()
        ctx.arc(34,y-26,13,0,2*Math.PI)
        ctx.fill()
      }
    }
    texture.needsUpdate=true
  }
  return {texture,update}
}

/** The same Blender figures as Court view, around a match-sized grass apron.
 * The near tiers rise more slowly than either camera's sightline. */
export function createMatchStadium(venue:string,title:string) {
  const green=venue!=='arena', club=green?'wimbledon':'queens'
  const root=new T.Group()
  const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.94})
  const tint=(color:string)=>new T.MeshStandardMaterial({color,roughness:.94})
  const wall=green?'#174c38':'#203a68'
  const dark=green?'#11342c':'#142640'
  const trim=green?'#9674ad':'#eaceaf'
  const seats:T.Matrix4[]=[],people:T.Matrix4[]=[]
  const pads:T.Matrix4[]=[],aisles:T.Matrix4[]=[]
  const steps:T.Matrix4[]=[],paints:string[]=[],seatTones:string[]=[]
  function block(x:number,y:number,z:number,w:number,h:number,d:number,color:string) {
    steps.push(new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z))
    paints.push(color)
  }
  function batch(geo:T.BufferGeometry,mat:T.Material,positions:T.Matrix4[],colors?:string[]) {
    const obj=new T.InstancedMesh(geo,mat,positions.length)
    obj.receiveShadow=true
    positions.forEach((matrix,i)=>{
      obj.setMatrixAt(i,matrix)
      if(colors)obj.setColorAt(i,new T.Color(colors[i]))
    })
    root.add(obj)
    return obj
  }
  const {mesh,group}=modelTools(paint)
  const rows=venue==='centre'?9:venue==='number-one'?8:venue==='arena'?7:6
  const endWall=16.15, sideWall=9.76, padOffset=.125, halfCap=.081
  const endFace=endWall-padOffset-halfCap, sideFace=sideWall-padOffset-halfCap
  const aisleSize=new T.Vector3(.7,.325,.91)
  let seed=rows*239
  const random=()=>((seed=seed*16807%2147483647)/2147483647)
  for(const side of [-1,1])for(const end of [false,true]) {
    const depth=end?endWall:sideWall, width=end?19.5:32.7
    const yaw=end?side*Math.PI/2:side>0?0:Math.PI
    function beam(offset:number,y:number,distance:number,length:number,height:number,size:number,color:string) {
      const p=side*(depth+distance)
      if(end)block(p,y,offset,size,height,length,color)
      else block(offset,y,p,length,height,size,color)
    }
    // Fit the Atlas padding to the lower game walls. Butt the short runs
    // against the faces of the long runs so the rolled corners stay clean.
    beam(0,.55,.09,width,1.13,.27,dark)
    const run=2*(end?sideFace:endFace+2*halfCap), count=Math.ceil(run/2)
    const padSize=new T.Vector3(1,.83,run/(2*count))
    for(let i=0;i<count;i++) {
      const offset=run*((i+.5)/count-.5), p=side*(depth-padOffset)
      pads.push(new T.Matrix4().makeRotationY(end?0:Math.PI/2).scale(padSize)
        .setPosition(end?p:offset,0,end?offset:p))
    }
    for(let row=0;row<rows;row++) {
      const h=.89+row*.325, d=.66+row*.91, p=side*(depth+d)
      const span=width+row*1.82+(end?1.82:0)
      beam(0,h*.5-.025,d,span,h+.05,.913,dark)
      const n=Math.floor((span-.8)/1.44)
      for(let i=-n;i<=n;i++) {
        const offset=i*.72
        const seat=new T.Matrix4().makeRotationY(yaw).setPosition(end?p:offset,h,end?offset:p)
        if(Math.abs(i)%12===6) {
          // Each pair of treads rises to the next row. Leave a level landing at the top.
          if(row<rows-1)aisles.push(seat.scale(aisleSize))
          else beam(offset,h+.015,d,.68,.03,.86,'#b9ad94')
          continue
        }
        seats.push(seat)
        const occupied=random()<(green ? .79 : .73)
        if(occupied)people.push(seat)
        // The pan is shaded under a seated spectator. Leave the upper
        // tiers a shade cooler and dimmer than the courtside seats.
        seatTones.push(occupied ? '#b9c1c7' : row<rows*.55 ? '#fffaf1' : '#e2e8ef')
      }
    }
    const rim=.28+rows*.91, top=1.95+rows*.325, span=width+rows*1.82+.8
    beam(0,top-.95,rim,span,1.84,.48,wall)
    beam(0,top,rim,span,.09,.51,trim)
    beam(0,top-.21,rim+.24,span,.13,.085,dark)
    beam(0,top-.14,rim-.25,span,.07,.11,dark)
    const bays=Math.floor((span-1)/6)
    for(let i=-bays;i<=bays;i++) {
      beam(i*3,top-1,rim+.24,.16,1.78,.15,wall)
    }
  }
  const padding=createCourtPad(club)
  const foam=padding.getAttribute('position'),dye=padding.getAttribute('color')
  for(let i=0;i<foam.count;i++){
    const light=.66+.34*T.MathUtils.smoothstep(foam.getY(i),0,1.22)
    dye.setXYZ(i,dye.getX(i)*light,dye.getY(i)*light,dye.getZ(i)*light)
  }
  batch(padding,paint,pads)
  batch(createStandAisle(club),paint,aisles)
  const shadePaint=paint.clone()
  shadePaint.color.set('#c1c9ce')
  batch(createStandSeat(club),shadePaint,seats,seatTones)
  const spectators=createStandSpectators(people,createSpectatorKit(),shadePaint)
  root.add(spectators.root)

  const board=createMatchBoard(club), screen=scorePanel(title,green)
  const face=new T.MeshBasicMaterial({map:screen.texture,toneMapped:false})
  const display=new T.PlaneGeometry(3.6,1.14)
  for(const [x,z,yaw] of [[-8.2,-sideFace+.114,0],[-endFace+.114,0,Math.PI/2]]) {
    // Sit the enamel case on a recessed plinth with a wider weather sill.
    for(const [y,w,h,d,c] of [[.15,4.48,.31,.33,dark],[.299,4.65,.052,.385,wall],[.042,4.59,.084,.38,wall]] as const){
      block(x,y,z,yaw?d:w,h,yaw?w:d,c)
    }
    const base=group(root,x,1.02,z,yaw)
    mesh(base,board)
    mesh(base,display,face,0,0,.097).castShadow=false
  }
  // The enamel dials sit on the same raked cabinets as Court view.
  const clocks=[new T.Matrix4().makeRotationY(Math.PI/2).setPosition(-endFace,0,7.5),
    new T.Matrix4().setPosition(8.2,0,-sideFace)]
  const dial=createLandmarkClock().scale(.605,.605,.605).rotateX(-Math.atan(.4)).translate(0,.765,.405)
  batch(createCourtClockCase(club),paint,clocks).castShadow=true
  batch(dial,paint,clocks)
  // A single grass texture beneath the playable inset carries grain and
  // contact shade where the walls and cabinets meet the turf.
  const grass=document.createElement('canvas')
  grass.width=820
  grass.height=504
  const ctx=grass.getContext('2d')!
  ctx.setTransform(25,0,0,25,410,252)
  ctx.fillStyle='#50763f'
  ctx.fillRect(-16.4,-10.08,32.8,20.16)
  for(let i=0;i<9000;i++){
    const x=random()*32-16,z=random()*19.2-9.6
    if(Math.abs(x)<11.4&&Math.abs(z)<6.2)continue
    ctx.fillStyle=i%2?'#fbffd918':'#1528191c'
    ctx.fillRect(x,z,.025+random()*.06,.028)
  }
  function contact(x:number,z:number,width:number,depth:number){
    ctx.save()
    ctx.translate(x,z)
    ctx.scale(width*.5,depth*.5)
    const gradient=ctx.createRadialGradient(0,0,0,0,0,1)
    gradient.addColorStop(0,'#12261acd')
    gradient.addColorStop(.65,'#172d1d61')
    gradient.addColorStop(1,'#172d1d00')
    ctx.fillStyle=gradient
    ctx.fillRect(-1,-1,2,2)
    ctx.restore()
  }
  for(const side of [-1,1]){
    contact(side*endFace,0,1.56,46)
    contact(0,side*sideFace,72,1.56)
  }
  contact(-endFace+.18,0,1.05,6)
  contact(-8.2,-sideFace+.18,6,1.05)
  contact(-endFace+.3,7.5,1.15,4.2)
  contact(8.2,-sideFace+.3,4.2,1.15)
  contact(0,-8.2,1.9,1.75)
  // Reuse the map's compact branch clusters for low planting, with
  // cupped, scalloped flowers. Both batches stay out of the shadow atlas.
  const greens:T.Matrix4[]=[],flowers:T.Matrix4[]=[],foliage:string[]=[],petals:string[]=[]
  const palette=green?['#afa3d7','#9979b5','#e2cbea','#fff1d6']:['#c45755','#d47163','#e99981','#fff1d6']
  function plant(x:number,z:number,y:number,side:number,count:number,spacing:number){
    for(let j=0;j<count;j++){
      const cx=x+(j-(count-1)/2)*spacing,cz=z+(random()-.5)*.19
      const h=.15+random()*.16,w=spacing*(.87+random()*.4),cy=y+.56*h
      greens.push(new T.Matrix4().makeRotationY(random()*Math.PI).scale(new T.Vector3(w,h,.245)).setPosition(cx,cy,cz))
      foliage.push(['#537044','#6d874b','#486747','#829255'][Math.floor(random()*4)])
      const colour=palette[Math.floor(random()*palette.length)]
      for(let k=0;k<4;k++){
        const angle=k*2.4+random(),size=.047+random()*.047
        flowers.push(new T.Matrix4().makeRotationFromEuler(new T.Euler(-side*(.35+random()*.67),angle,-.44))
          .scale(new T.Vector3(size,size,size)).setPosition(cx+w*.49*Math.cos(angle),cy+h*(.64+random()*.21),cz+.122*Math.sin(angle)))
        petals.push(colour)
      }
    }
  }
  const shade=createChangeoverShade(club)
  // Tuck the bench planters' broad blooms down into the lower foliage.
  const pos=shade.getAttribute('position'),cloth=shade.getAttribute('color')
  for(let i=0;i<pos.count;i++){
    const y=pos.getY(i)
    if(y>.44&&y<.85&&Math.abs(pos.getZ(i))>1.2)pos.setY(i,.44+(y-.44)*.38)
    if(y>1.94){
      const light=.67+.36*T.MathUtils.smoothstep(y,2.04,2.52)
      cloth.setXYZ(i,cloth.getX(i)*light,cloth.getY(i)*light,cloth.getZ(i)*light)
    }
  }
  toCreasedNormals(shade,.85)
  // Single-ply fabric should cast a complete shadow, including the
  // canopy itself rather than just the pole and its scalloped binding.
  const fabric=paint.clone()
  fabric.side=T.DoubleSide
  for(const side of [-1,1]) {
    mesh(root,shade,fabric,side*2.65,0,-7.4).rotation.y=Math.PI/2
    contact(side*2.65,-7.4,5,1.67)
    for(const end of [-1,1])plant(side*2.65+end*1.57,-7.4,.44,-1,4,.225)
  }
  for(const x of [-12.7,-7.9,0,7.9,12.7])for(const side of [-1,1]) {
    if(side<0 && Math.abs(x)<10)continue
    const z=side*9.07
    block(x,.04,z,3.64,.10,.64,dark)
    block(x,.19,z,3.78,.24,.74,wall)
    block(x,.31,z,3.86,.05,.79,dark)
    contact(x,z,5.35,1.53)
    plant(x,z,.325,side,13,.284)
  }
  const bloom=new T.CircleGeometry(1,10).rotateX(-Math.PI/2)
  const tips=bloom.getAttribute('position')
  for(let i=1;i<tips.count;i++){
    const r=i%2 ? 1 : .65
    tips.setXYZ(i,tips.getX(i)*r,r*.42,tips.getZ(i)*r)
  }
  bloom.computeVertexNormals()
  batch(createFoliageGeometry(true),paint,greens,foliage)
  batch(bloom,tint('#ffffff'),flowers,petals)
  batch(new T.BoxGeometry(),tint('#ffffff'),steps,paints)
  const texture=new T.CanvasTexture(grass)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  const apron=mesh(root,new T.PlaneGeometry(32.8,20.16),new T.MeshStandardMaterial({map:texture}),0,-.01)
  apron.rotation.x=-Math.PI/2
  apron.castShadow=false
  function update(state:StadiumState,ball:T.Object3D,ppm:number) {
    screen.update(state)
    spectators.setDetail(ppm)
    spectators.follow(ball.position,state.time,state.collection?state.timer:-1,state.clap)
  }
  return {root,update,background:new T.Color(dark),dispose(){texture.dispose();screen.texture.dispose();disposeModels(root)}}
}

function modelTools(paint:T.Material) {
  function mesh(parent:T.Object3D,geometry:T.BufferGeometry,material:T.Material=paint,x=0,y=0,z=0) {
    const part=new T.Mesh(geometry,material)
    parent.add(part)
    part.position.set(x,y,z)
    part.castShadow=part.receiveShadow=true
    return part
  }
  function group(parent:T.Object3D,x:number,y:number,z:number,yaw:number) {
    const node=new T.Group()
    parent.add(node)
    node.position.set(x,y,z)
    node.rotation.y=yaw
    return node
  }
  return {mesh,group}
}

// One official and one runner, independent of the choice of venue.
export function createMatchCrew(club:'wimbledon'|'queens') {
  const root=new T.Group()
  const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.94})
  const tint=(color:string)=>new T.MeshStandardMaterial({color,roughness:.94})
  const {mesh,group}=modelTools(paint)
  const seat=group(root,0,0,-8.27,Math.PI/2)
  mesh(seat,createUmpireChair(club))
  const official=createCourtsideKit(club,true)
  mesh(seat,official.body)
  mesh(seat,official.jacket,tint('#2f4755'))
  const hat=mesh(seat,official.hat,paint,-.065,2.48,0)
  const sphere=new T.IcosahedronGeometry(1,1)
  const faceTint=tint('#b78259')
  mesh(seat,sphere,faceTint,-.065,2.486,0).scale.set(.054,.06,.054)
  mesh(hat,sphere,faceTint,0,.105,0).scale.set(.106,.108,.104)
  mesh(hat,sphere,tint('#493e34'),.073,.118,0).scale.set(.045,.081,.094)
  const arms=[-1,1].map(side=>{
    const pivot=group(seat,-.046,2.37,side*.19,0)
    const sleeve=mesh(pivot,umpireArm(side))
    sleeve.position.copy(pivot.position).negate()
    mesh(sleeve,sphere,faceTint,-.268,2.27,side*.128).scale.setScalar(.064)
    return {side,pivot}
  })

  // The net post is outside both service boxes. Starting on its centre
  // line lets the runner go down either half without crossing the net.
  const crew=group(root,0,0,0,-Math.PI/2)
  crew.updateMatrix()
  const kit=createBallCrewKit(club)
  for(const key of ['back','backSkin','arms','spare'] as const)kit[key].dispose()
  const body=group(crew,6.84,0,0,-Math.PI/2)
  body.scale.setScalar(1.33)
  const skin=tint('#b87951'),hair=tint('#412f27')
  const uniform=mesh(body,kit.net)
  mesh(uniform,kit.netSkin,skin)
  const head=mesh(body,kit.face,skin,0,.617,.222)
  mesh(head,kit.cap)
  mesh(head,kit.hair,hair)
  mesh(head,kit.tail,hair)
  const run=ballRunner(body,uniform,head,crew.matrix,(parent,key,a,b,c,w=1,h=1,d=1)=>{
    const part=key==='skin'?mesh(parent,sphere,skin,a,b,c):mesh(parent,kit[key],paint,a,b,c)
    part.scale.set(w,h,d)
    return part
  })
  const pickup={from:new T.Vector3(),to:new T.Vector3(),receiver:new T.Vector3()}
  const hand=new T.Object3D()
  function update(details:Details|undefined,ball:T.Object3D,x:number,y:number) {
    hat.rotation.y=.74*Math.atan2(ball.position.x/x,ball.position.z/y+8.27)
    for(const {pivot,side} of arms){
      const amount=(details?.signal??0)*side
      pivot.rotation.set(-.68*amount,1.98*amount,0,'YXZ')
    }
    const runner=details?.runner
    if(!runner){run(-1,hand,0);return}
    const {phase,stop,next}=runner
    pickup.to.set(stop.y,.05,-stop.x)
    pickup.receiver.set(0,1,next?11.4:-11.4)
    run(phase,hand,ball.scale.x,pickup)
    if(phase>=2.16 && phase<2.66)ball.position.set(hand.position.x*x,hand.position.y,hand.position.z*y)
  }
  return {root,update}
}
