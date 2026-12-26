import * as THREE from 'three'
import type { createSpectatorKit } from './mapFurniture.ts'

// Local repeatable sequence so reseating a row never changes another court.
function sequence(seed:number){
  return () => {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
}

/** Scatter singles, pairs and small parties. A stair always breaks a party. */
export function spectatorRow(seed:number){
  const random=sequence(seed)
  let left=0
  return (aisle:boolean)=>{
    if(aisle){left=0;return false}
    if(left===0 && random()<.106)left=1+Math.floor(random()*3)
    if(!left)return false
    left--
    return true
  }
}

const wool=['#e2d8bc','#b3cdae','#c8816a','#699992','#f9edda','#9cb8cf','#cfad66','#556a83','#c6b2c6',
  '#95a2a1','#e3cfca','#5b6073','#b1b6a5','#b19b84','#e4e1cc','#a65f59','#86a8ad','#345769']
const skin=['#975735','#e2b187','#77422c','#c88655','#f1c6a0','#b87551','#ddb38d','#88523b']
const hair=['#49322d','#936040','#c39564','#382b2b','#c4b7a3','#594c42','#342e2c','#90735b']
const trousers=['#f3edde','#969fb3','#b8bbb4','#747e94','#e2c9aa']

/** Keep batches local to one bowl for frustum culling. The seat matrices
 * already include the mapped rotation, club scale and local tier height. */
export function createStandSpectators(seats:THREE.Matrix4[],kit:ReturnType<typeof createSpectatorKit>,paint:THREE.Material){
  const root=new THREE.Group(),detail=new THREE.Group(),distant=new THREE.Group()
  root.name='Stand spectators'
  root.add(detail,distant)
  distant.visible=false
  const random=sequence(Math.round(seats[0].elements[12]*1000))
  const pick=(palette:string[])=>palette[Math.floor(random()*palette.length)]
  let frames=0
  const people=seats.map((seat,index)=>{
    // Tilt around the seat pan. The lap and feet stay on the tread.
    const height=.89+.22*random(),width=.89+.19*random()
    const body=seat.clone().multiply(new THREE.Matrix4().makeTranslation(0,.39,0))
      .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(.08-.26*random(),.21*random()-.105,.13*random()-.065)))
      .scale(new THREE.Vector3(width,height,1))
      .multiply(new THREE.Matrix4().makeTranslation(0,-.39,0))
    const neck=body.clone().multiply(new THREE.Matrix4().makeTranslation(0,.823,-.09))
    const roll=random()
    const style=roll<.19?'straw':roll<.43?'cap':roll<.63?'hair':'crop'
    const programme=random()<.17
    return {index,seat,body,neck,inverse:neck.clone().invert(),turn:.53+.33*random(),skin:pick(skin),
      knit:pick(wool),trousers:pick(trousers),programme,style,glasses:random()<.18?frames++:-1,
      tint:style==='straw'?pick(['#fff1cf','#daaf79','#ffffff']):pick(style==='cap'?wool:hair),
      phase:random()*Math.PI*2,delay:.08+random()*.34,claps:!programme&&random()<.68,pace:13+random()*7}
  })
  type Person=typeof people[number]
  const colour=new THREE.Color()
  function batch(geometry:THREE.BufferGeometry,group:Person[],joint:'seat'|'body'|'neck',tint?:(person:Person)=>string){
    const mesh=new THREE.InstancedMesh(geometry,paint,group.length)
    mesh.name=geometry.name
    mesh.receiveShadow=true
    group.forEach((p,i)=>{
      mesh.setMatrixAt(i,p[joint])
      if(tint)mesh.setColorAt(i,colour.set(tint(p)))
    })
    if(joint==='neck')mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    return mesh
  }
  const heads=batch(kit.head,people,'neck',p=>p.skin)
  const glasses=batch(kit.glasses,people.filter(p=>p.glasses>=0),'neck')
  detail.add(batch(kit.lap,people,'seat',p=>p.trousers),batch(kit.knit,people,'body',p=>p.knit),
    batch(kit.programme,people.filter(p=>p.programme),'body'),heads,glasses)
  const arms=([-1,1] as const).map(side=>{
    const mesh=batch(side<0?kit.left:kit.right,people,'body',p=>p.skin)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    detail.add(mesh)
    const elbow=new THREE.Matrix4().makeTranslation(side*.203,.564,-.168)
    return {mesh,side,elbow,inverse:elbow.clone().invert()}
  })
  const styles=(['straw','cap','hair','crop'] as const).map(style=>{
    const group=people.filter(p=>p.style===style)
    const mesh=batch(kit[style],group,'neck',p=>p.tint)
    detail.add(mesh)
    return {mesh,group}
  })
  distant.add(batch(kit.distantBody,people,'seat',p=>p.knit),batch(kit.distantHead,people,'seat',p=>p.tint))
  const scale=new THREE.Vector3().setFromMatrixScale(seats[0]).x
  // Look down the seat's local -Z axis. Share the same turn for face and
  // brim and leave some of the movement to the eyes, as the officials do.
  const target=new THREE.Vector3(),trailing=new THREE.Vector3(),sight=new THREE.Vector3()
  const pose=new THREE.Matrix4(),turn=new THREE.Euler(0,0,0,'YXZ')
  const {smoothstep}=THREE.MathUtils
  let clock=-1,elapsed=-1,remaining=0,armsRaised=false
  function faceBall(){
    const applauding=elapsed>0&&remaining>0
    for(const {mesh,group} of styles){
      group.forEach((p,i)=>{
        // Quicker observers lead their neighbours without needing a
        // separate animation clock or target history for every spectator.
        sight.lerpVectors(target,trailing,2*p.delay).applyMatrix4(p.inverse)
        const beat=clock*.94+p.phase, reaction=elapsed-p.delay
        const nod=p.claps?smoothstep(reaction,0,.18)*(1-smoothstep(reaction,.18,.47)):0
        const glance=p.programme?smoothstep(reaction,.6,1.06)*(1-smoothstep(reaction,1.45,1.97)):0
        turn.y=p.turn*Math.atan2(-sight.x,-sight.z)*(1-glance)+.03*Math.cos(beat)
        turn.x=.55*Math.atan2(sight.y,Math.hypot(sight.x,sight.z))+.024*Math.sin(beat)-.16*nod-.49*glance
        turn.z=.065*Math.sin(clock*.61+p.phase)
        pose.makeRotationFromEuler(turn).premultiply(p.neck)
        mesh.setMatrixAt(i,pose)
        heads.setMatrixAt(p.index,pose)
        if(p.glasses>=0)glasses.setMatrixAt(p.glasses,pose)
        if(p.claps && (applauding||armsRaised)){
          // Lift both forearms, clap at individual tempos and ease back to
          // the lap. Programme holders keep their hands on the booklet.
          const lift=smoothstep(reaction,0,.23)*smoothstep(remaining,0,.34)
          const apart=.5+.5*Math.cos(p.pace*reaction)
          turn.x=lift*(.54+.26*apart)
          turn.z=0
          for(const arm of arms){
            turn.y=arm.side*lift*(.10-.74*apart)
            pose.makeRotationFromEuler(turn).premultiply(arm.elbow).multiply(arm.inverse).premultiply(p.body)
            arm.mesh.setMatrixAt(p.index,pose)
          }
        }
      })
      mesh.instanceMatrix.needsUpdate=true
    }
    if(applauding||armsRaised)for(const arm of arms)arm.mesh.instanceMatrix.needsUpdate=true
    armsRaised=applauding
    heads.instanceMatrix.needsUpdate=true
    glasses.instanceMatrix.needsUpdate=true
  }
  function follow(ball:THREE.Vector3,time=0,dead=-1,applause=1.75-dead){
    // Both callers supply their own simulation clock. The distant batch
    // stays static and pausing does not advance the reaction.
    const dt=time-clock
    if(dt>0&&dt<.045)return
    if(clock===time&&target.equals(ball)&&dead===elapsed&&remaining===applause)return
    if(dt<=0 || dt>.3)trailing.copy(ball)
    else trailing.lerp(ball,1-Math.exp(-6*dt))
    clock=time
    elapsed=dead
    remaining=applause
    target.copy(ball)
    if(detail.visible)faceBall()
  }
  function setDetail(pixelsPerMetre:number){
    // Below three pixels across the shoulders, use just two static draws.
    const close=pixelsPerMetre*scale>=5.5
    if(close===detail.visible)return
    detail.visible=close
    distant.visible=!close
    if(close)faceBall() // Also refresh when zooming into a paused rally.
  }
  return {root,follow,setDetail}
}
