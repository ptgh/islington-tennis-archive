import * as T from 'three'
type Spot={x:number;y:number}
export type BreakPose=Spot & {
  yaw:number;heading?:number;walking:number;stride:number;settled?:number
  bend?:number;pickup?:Spot;throw?:number;release?:Spot;lower?:number;pivot?:number
  rest?:number;carry?:number;sit?:number;drink?:number;shake?:number
}
export type Details={
  poses?:BreakPose[]; ball?:Spot & {z:number}; inHand?:number; hidden?:boolean; spare?:Spot
  mark?:Spot & {at:number;angle:number}; netHit?:{at:number;y:number;z:number;by:number}
  signal?:number; runner?:{stop:Spot;phase:number;next:number}
  change?:boolean; coin?:{t:number;server:number};opening?:boolean;closing?:boolean;can?:{i:number;t:number;centre?:boolean}; wear:number; press?:number; rest?:{breath:number;shift:number;strings:number}[]
}

// The mesh moves in its local normal, with the hem and posts pinned.
export function courtDetails(scene:T.Scene,net:T.Mesh,tapes:T.Mesh[],felt:T.Texture,soft:T.Texture) {
  const spare=new T.Mesh(new T.SphereGeometry(.069,12,8),new T.MeshStandardMaterial({map:felt,color:'#cecf97'}))
  spare.castShadow=true
  const scuff=new T.Mesh(new T.PlaneGeometry(.66,.22),new T.MeshBasicMaterial({
    map:soft,transparent:true,depthWrite:false,color:'#344a50'}))
  const grains=new T.InstancedMesh(new T.IcosahedronGeometry(.016,0),new T.MeshBasicMaterial({
    color:'#ddce9b',transparent:true,depthWrite:false}),10)
  grains.frustumCulled=false
  scene.add(spare,scuff,grains)
  const parts=[net,...tapes].map((mesh,k)=>{
    const pos=mesh.geometry.getAttribute('position')
    return {k,pos,original:pos.array.slice()}
  })
  const coin=new T.Mesh(new T.CylinderGeometry(.051,.051,.009,18),new T.MeshStandardMaterial({color:'#d4a549',metalness:.35}))
  scene.add(coin)
  const tin=new T.Group()
  const shell=new T.Mesh(new T.CylinderGeometry(.067,.067,.293,14),new T.MeshStandardMaterial({color:'#387263'}))
  const rim=new T.Mesh(new T.CylinderGeometry(.071,.071,.028,14),new T.MeshStandardMaterial({color:'#dfb967'}))
  const lid=new T.Mesh(new T.CylinderGeometry(.074,.074,.024,14),new T.MeshStandardMaterial({color:'#ede6c4'}))
  rim.position.y=.14
  tin.add(shell,rim,lid)
  const newBalls=[0,1,2].map(i=>{
    const b=new T.Mesh(spare.geometry,spare.material)
    b.position.y=.075*i-.06
    b.scale.setScalar(.79)
    tin.add(b)
    return b
  })
  scene.add(tin)
  const matrix=new T.Matrix4()
  let flexed=false
  return (details:Details|undefined,time:number,x:number,y:number,reduced:boolean)=>{
    coin.visible=!!details?.coin
    if(details?.coin){
      const {t,server}=details.coin
      const u=Math.min(1,t/.93)
      coin.position.set((server?-1:1)*(.18*u-.09),1.22+3.1*u*(1-u),-.06)
      coin.rotation.x=(server?7:6)*Math.PI*u
    }
    const can=details?.can
    tin.visible=!!can && can.t>=0 && can.t<1.58
    if(can && tin.visible){
      const u=T.MathUtils.smoothstep(can.t,.12,.61)
      if(can.centre)tin.position.set((can.i?-.36:.36)*x,1.12,-.18*y)
      else tin.position.set((can.i?-2.1:2.1)*x,.62,-7.28*y)
      lid.position.set(.17*u,.174+.093*Math.sin(Math.PI*u)-.143*u,0)
      lid.rotation.z=u*.48
      newBalls.forEach((b,i)=>{b.position.y=.075*i-.06+u*.09})
    }
    spare.visible=!!details?.spare
    if(details?.spare)spare.position.set(details.spare.x*x,.071,details.spare.y*y)
    const mark=details?.mark
    const age=mark?time-mark.at:Infinity
    scuff.visible=!!mark && age>=0 && age<7
    grains.visible=scuff.visible && !reduced && age<.38
    if(mark && scuff.visible){
      scuff.rotation.set(-Math.PI/2,-mark.angle,0,'YXZ')
      scuff.position.set(mark.x*x,.008,mark.y*y)
      scuff.material.opacity=.34*(1-T.MathUtils.smoothstep(age,1,7))
      if(grains.visible){
        const u=age/.38
        grains.material.opacity=.41*(1-u)
        for(let j=0;j<10;j++){
          const drift=u*(.2+j*.024), a=mark.angle+Math.sin(j*7.74)*1.5
          matrix.makeTranslation(mark.x*x+Math.cos(a)*drift,.015+(.32+.03*j)*u*(1-u),mark.y*y+Math.sin(a)*drift)
          grains.setMatrixAt(j,matrix)
        }
        grains.instanceMatrix.needsUpdate=true
      }
    }
    const hit=details?.netHit
    const t=hit?time-hit.at:Infinity
    const active=!!hit && !reduced && t>=0 && t<.87
    if(!active&&!flexed)return
    for(const {k,pos,original} of parts){
      const normal=k?0:2
      for(let j=0;j<pos.count;j++){
        let push=0
        if(active && hit){
          const z=k?(k===1?-3.06:3.06)+original[3*j+2]*6.13:-original[3*j]
          const h=k?1:original[3*j+1]
          const d=Math.abs(z-hit.y)
          const front=d-t*15
          const wave=.19*Math.exp(-3.8*d*d-8*t)+.062*Math.cos(front*5)*Math.exp(-2*front*front-3*t)
          push=(hit.by?1:-1)*wave*Math.min(1,(6.12-Math.abs(z))*3,h*4)*Math.exp(-2*(h-hit.z)**2)
        }
        if(k)pos.setX(j,original[j*3+normal]+push/.068)
        else pos.setZ(j,original[j*3+normal]+push)
      }
      pos.needsUpdate=true
    }
    flexed=active
  }
}
