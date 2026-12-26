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

const wool=['#eee2bc','#b3cdae','#d88970','#699992','#f9edda','#9cb8cf','#e2b765','#556a83','#c6b2c6']
const skin=['#975735','#e2b187','#77422c','#c88655','#f1c6a0']
const hair=['#49322d','#936040','#c39564','#382b2b','#c4b7a3']

/** Keep batches local to one bowl for frustum culling. The seat matrices
 * already include the mapped rotation, club scale and local tier height. */
export function createStandSpectators(seats:THREE.Matrix4[],kit:ReturnType<typeof createSpectatorKit>,paint:THREE.Material){
  const root=new THREE.Group(),detail=new THREE.Group(),distant=new THREE.Group()
  root.name='Stand spectators'
  root.add(detail,distant)
  distant.visible=false
  const random=sequence(Math.round(seats[0].elements[12]*1000))
  const pick=(palette:string[])=>palette[Math.floor(random()*palette.length)]
  const people=seats.map((seat,index)=>{
    const height=.95+.11*random()
    const body=seat.clone().multiply(new THREE.Matrix4().makeTranslation(0,.39*(1-height),0).scale(new THREE.Vector3(1,height,1)))
    const neck=body.clone().multiply(new THREE.Matrix4().makeTranslation(0,.823,-.09))
    const roll=random()
    const style=roll<.3?'straw':roll<.65?'cap':'hair'
    return {index,seat,body,neck,inverse:neck.clone().invert(),turn:.58+.26*random(),skin:pick(skin),
      knit:pick(wool),programme:random()<.22,style,
      tint:style==='straw'?'#f8dfaa':pick(style==='cap'?wool:hair)}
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
  detail.add(batch(kit.lap,people,'seat'),batch(kit.knit,people,'body',p=>p.knit),
    batch(kit.hands,people,'body',p=>p.skin),batch(kit.programme,people.filter(p=>p.programme),'body'),heads)
  const styles=(['straw','cap','hair'] as const).map(style=>{
    const group=people.filter(p=>p.style===style)
    const mesh=batch(kit[style],group,'neck',style==='straw'?undefined:p=>p.tint)
    detail.add(mesh)
    return {mesh,group}
  })
  distant.add(batch(kit.distantBody,people,'seat',p=>p.knit),batch(kit.distantHead,people,'seat',p=>p.tint))
  const scale=new THREE.Vector3().setFromMatrixScale(seats[0]).x
  // Look down the seat's local -Z axis. Share the same turn for face and
  // brim and leave some of the movement to the eyes, as the officials do.
  const target=new THREE.Vector3(),sight=new THREE.Vector3(),pose=new THREE.Matrix4(),turn=new THREE.Euler(0,0,0,'YXZ')
  function faceBall(){
    for(const {mesh,group} of styles){
      group.forEach((p,i)=>{
        sight.copy(target).applyMatrix4(p.inverse)
        turn.y=p.turn*Math.atan2(-sight.x,-sight.z)
        turn.x=.55*Math.atan2(sight.y,Math.hypot(sight.x,sight.z))
        pose.makeRotationFromEuler(turn).premultiply(p.neck)
        mesh.setMatrixAt(i,pose)
        heads.setMatrixAt(p.index,pose)
      })
      mesh.instanceMatrix.needsUpdate=true
    }
    heads.instanceMatrix.needsUpdate=true
  }
  function follow(ball:THREE.Vector3){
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
