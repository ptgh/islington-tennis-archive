import * as T from 'three'

type Spot={x:number;y:number}
type Creature='cat'|'fox'|'squirrel'|'pigeon'|'owl'|'birds'|'visitor'|'shower'
const {smoothstep:fade,lerp}=T.MathUtils
const pi=Math.PI
const cycle=139
// One diary of short visits, timed in seconds on the paused game clock.
// Overlapping candidates are impossible, even when the weather changes.
export function parkVisit(time:number,night:boolean){
  const n=Math.floor(time/cycle)
  const drift=3*Math.sin(n*4.36)+2*Math.sin(n*1.78)
  const t=time-n*cycle-drift
  const visits:[number,number,Creature][]=[
    [13,8,night?'owl':'birds'],[38,17,night?'fox':n%2?'squirrel':'cat'],
    [74,14,n%3===1?'shower':night?'owl':'pigeon'],[107,13,n%2?'visitor':night?'owl':'birds']
  ]
  for(const [start,length,name] of visits)if(t>=start && t<start+length)
    return {name,t:t-start,length,id:n*cycle+start}
}

// Low-poly visitors and leaves share one small, reusable draw buffer.
export function matchPark(parent:T.Group,soft:T.Texture) {
  const shapes=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshStandardMaterial({roughness:.92}),128)
  shapes.frustumCulled=false
  shapes.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const shade=new T.Mesh(new T.PlaneGeometry(7,4.5),new T.MeshBasicMaterial({map:soft,transparent:true,depthWrite:false}))
  shade.rotation.x=-pi/2
  parent.add(shapes,shade)
  const m=new T.Matrix4(), frame=new T.Matrix4(), col=new T.Color(), sizes=new T.Vector3()
  let count=0, previous=-1, fled=Infinity, origin=0
  function place(x:number,h:number,z:number,yaw=0,size=1) {
    frame.makeRotationY(yaw).scale(sizes.setScalar(size)).setPosition(x,h,z)
  }
  function part(x:number,h:number,z:number,w:number,r:number,d:number,color:string,roll=0) {
    m.makeRotationZ(roll).scale(sizes.set(w,r,d)).setPosition(x,h,z).premultiply(frame)
    shapes.setMatrixAt(count,m)
    shapes.setColorAt(count++,col.set(color))
  }
  function animal(type:Creature,t:number,move:number){
    const fox=type==='fox', squirrel=type==='squirrel'
    const coat=fox?'#bc6732':squirrel?'#8a847b':'#d28b41', light=squirrel?'#e0d8cd':'#f2dcb4'
    const step=Math.sin(t*14)*move, sit=1-move
    part(-.08,.21-.036*sit,0,.264,.162,.141,coat)
    part(.071,.24+.057*sit,0,.21,.139,.132,coat,.21+.75*sit)
    part(.16,.236+.046*sit,0,.1,.111,.108,light)
    const y=.38+.068*sit+.014*step, x=.295-.114*sit
    part(x,y,0,.169,.151,.15,coat)
    part(x+.106,y-.026,0,fox?.139:.075,.069,.086,light)
    part(x+(fox?.22:.17),y-.012,0,.022,.023,.029,'#332e29')
    for(const s of [-1,1]){
      part(x+.111,y+.036,.077*s,.026,.027,.019,'#252b25')
      part(x-.035,y+.121,.089*s,.065,.103,.055,coat,-.12)
      part(x-.004,y+.124,.091*s,.035,.067,.036,light)
      for(const leg of [-1,1]){
        const phase=s*leg*step, limb=leg*.167+phase*.046
        part(limb,.124,.075*s,.049,.137,.052,fox?'#463930':coat,phase*.49)
        part(limb+.019+phase*.052,.032+.045*Math.max(0,phase),.075*s,.069,.034,.047,light)
      }
    }
    for(let j=0;j<7;j++){
      const u=j/6, high=squirrel?.49:fox?.094:.283
      const w=(squirrel?.087:fox?.069:.037)*(1+.26*Math.sin(pi*u))
      part(-.28-.33*u+.185*sit*u*u,.207+high*u+.044*Math.sin(5*u+2*t),.139*u*Math.sin(2*t+u),w+.024,w,w,j>=5&&!squirrel?light:coat)
    }
  }
  function bird(t:number,owl:boolean,flight:number) {
    const feather=owl?'#876342':'#788293', bib=owl?'#ead5a8':'#476660'
    const peck=flight||owl?0:Math.max(0,Math.sin(5.4*t))**4
    part(0,.154,0,.17,owl?.21:.123,.133,feather,owl?1.16:.28)
    part(-.16,.137,0,.136,.052,.074,'#454c59')
    part(.093,.234,0,.079,.121,.083,bib,-.18)
    const h=(owl?.347:.312)-.22*peck
    part(.126+.078*peck,h,0,owl?.149:.087,owl?.152:.088,owl?.148:.085,feather)
    for(const s of [-1,1]){
      part(.114,.047,.044*s,.031,.051,.022,'#d49f64')
      const wing=flight*Math.sin(t*18)
      part(-.042,.182+wing*.127,(.102+flight*.169)*s,.146,.076,.055+flight*.19,'#424c56')
      if(owl)part(.234,h,.064*s,.063,.078,.074,bib)
      part((owl?.285:.187)+peck*.078,h+.009,.044*s,.017,.021,.018,'#202522')
    }
    part((owl?.291:.231)+peck*.078,h-.03,0,.057,.022,.025,'#c69950',-.36)
  }
  return (time:number,night:boolean,wet:boolean,still:boolean,busy:boolean,who:Spot[],ball:Spot,full:boolean)=>{
    count=0
    const strength=still?0:fade(Math.sin(time*.203+.71*Math.sin(time*.083)),.77,1)
    shade.visible=!still
    shade.position.set(-7+strength*.56,.006,6.12+.19*Math.sin(time*.38))
    shade.material.opacity=.113+.059*strength
    if(!still&&!wet){
      for(let j=0;j<15;j++){
        const u=(time/(4.7+j*.13)+j*.319)%1
        const r=.088*Math.sin(pi*u)*(j<3?1:strength)
        if(r<.004)continue
        place((j%2?1:-1)*(2+j*.61)+1.9*strength*u,3.96*(1-u)+.03,
          (j%3?1:-1)*(6.74+.78*Math.sin(8*u+j))-.38*strength*u,3*u+j)
        part(0,0,0,r,r*.17,r*.55,j%2?'#92924f':'#b99c55',u*13)
      }
    }
    const visit=still?undefined:parkVisit(time,night)
    let active:Creature|undefined, rain=0
    if(visit){
      const {name,t,length,id}=visit
      if(id!==previous){previous=id;fled=Infinity}
      if(busy || wet)fled=-100
      const enter=fade(t,0,2.92)
      let x=-12.36+enter*4.6
      const z=name==='pigeon'?6.68:7.62
      const danger=who.some(p=>Math.hypot(p.x-x,p.y-z)<2.64)||Math.hypot(ball.x-x,ball.y-z)<2.21
      if(((danger&&name!=='shower'&&name!=='birds'&&name!=='owl')||t>length-3)&&fled===Infinity){fled=t;origin=x}
      const exit=fade(t-fled,0,2.81)
      if(exit<1){
        active=name
        if(name==='shower')rain=fade(t,0,2)*fade(length-t,0,3)
        else if(name==='visitor'){
          place(-4.65,0,full?9.65:8.12,pi/2,Math.min(1,enter*6,(1-exit)*6))
          for(const s of [-1,1]){
            part(0,.39,.12*s,.112,.433,.107,'#324349')
            part(.07,.06,.12*s,.157,.066,.087,'#f1e6c9')
            part(.054,1.07,.266*s,.094,.333,.096,'#467c70',.28)
          }
          part(0,1.025,0,.211,.421,.299,'#467c70')
          part(.02,1.524,0,.167,.202,.171,'#b5855e')
          part(0,1.625,0,.187,.136,.192,'#41382f')
        }else if(name==='birds'){
          for(let i=0;i<3;i++){
            const u=t/length
            place(-11+i*.68,3.18+.52*Math.sin(4*u+i),-12+u*25-i, -pi/2,.67*Math.sin(u*pi))
            bird(t+i,false,1)
          }
        }else if(name==='owl'){
          place(0,1.078,6.12,-.54,Math.min(1,t*2,(length-t)*2))
          bird(t,true,0)
        }else{
          const pigeon=name==='pigeon'
          if(exit)x=lerp(origin,-13,exit)
          const scale=Math.min(1,enter*7,(1-exit)*8)
          place(x,pigeon?exit*4.12:.008,z+(pigeon?exit*2:0),.08+.72*enter+2.3*fade(t-fled,0,.43),
            scale*(name==='fox'?1.38:name==='squirrel'?.73:1.1))
          if(pigeon)bird(t,false,fade(t-fled,0,.24))
          else animal(name,t,Math.max(1-fade(enter,.76,1),fade(t-fled,0,.45)))
        }
      }
    }
    shapes.count=count
    shapes.visible=count>0
    if(count){
      shapes.instanceMatrix.needsUpdate=true
      if(shapes.instanceColor)shapes.instanceColor.needsUpdate=true
    }
    const flying=active==='pigeon' && fled!==Infinity
    const cue=active==='cat' && visit!.t>=3 && fled===Infinity ? 'cat' :
      active==='owl' && visit!.t>.8?'owl':flying?'wings':active==='birds'?'birds':
      strength>.74 && !active && !busy?'leaves':undefined
    return {active,strength,rain,flying,cue}
  }
}
