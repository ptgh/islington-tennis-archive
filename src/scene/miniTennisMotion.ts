import { MathUtils } from 'three'

const { lerp, smoothstep } = MathUtils

// Blender shoe, in player units. Pitch around the ankle without driving
// either end of the tread through the surface.
export function soleHeight(pitch:number) {
  return .04*Math.cos(pitch)+(pitch>0?.12:-.052)*Math.sin(pitch)
}

// Cubic Hermite offset for the racquet head. The set and finish ease to
// rest, but the incoming and outgoing curves share a velocity at impact.
export function strokeOffset(u:number,seconds:number,after:boolean){
  return seconds*(after?u*(1-u)**2:-u*u*(1-u))
}

const shoe=(side:number)=>({
  side,x:0,z:0,yaw:0,lift:0,pitch:0,
  fromX:0,fromZ:0,fromYaw:0,fromLift:0,fromPitch:0,air:0,takeOff:0,
})
type Shoe=ReturnType<typeof shoe>

function takeOff(foot:Shoe,phase=0){
  foot.fromX=foot.x
  foot.fromZ=foot.z
  foot.fromYaw=foot.yaw
  foot.fromLift=foot.lift
  foot.fromPitch=foot.pitch
  foot.takeOff=phase
}

function swingTo(foot:Shoe,x:number,z:number,yaw:number,t:number,height:number){
  const arc=Math.sin(Math.PI*t), w=smoothstep(t,0,1)
  foot.x=lerp(foot.fromX,x,w)
  foot.z=lerp(foot.fromZ,z,w)
  foot.yaw=lerp(foot.fromYaw,yaw,w)
  foot.lift=foot.fromLift*(1-w)+height*arc
  foot.pitch=foot.fromPitch*(1-w)+height*arc*(4.5-6*t)
  foot.air=t<1?t:0
}

/** The two court axes are expressed in the player's frame, in model units.
 * Store an actual foothold through stance, even while speed is changing.
 * Only the airborne leg is steered towards the next foothold. */
export function createSteps(){
  const feet=[shoe(-1),shoe(1)]
  let lastX=0,lastZ=0,lastTime=-1,phase=0,moving=false,turn=0,pace=0
  return (time:number,x:number,z:number,stance:number,plant:boolean)=>{
    const dt=time-lastTime, dx=x-lastX, dz=z-lastZ, travel=Math.hypot(dx,dz)
    const reset=lastTime<0 || dt<0 || dt>.16 || travel>dt*11+.01
    lastTime=time;lastX=x;lastZ=z
    if(reset){
      phase=turn=pace=0
      moving=false
      for(const foot of feet){
        foot.x=foot.side*.194
        foot.z=-foot.side*stance
        foot.yaw=foot.side*.15+stance*3
        foot.lift=foot.pitch=foot.air=0
      }
    }else if(dt>0){
      const speed=travel/dt, run=Math.min(1,speed/4.2)
      const lateral=dx/(travel||1), forward=dz/(travel||1)
      const ease=1-Math.exp(-dt*18)
      pace=lerp(pace,run,ease)
      // Small side steps stay open to the net. Turn into a longer chase.
      turn=lerp(turn,lateral*(.25+.96*smoothstep(speed,.55,3.15)),ease)
      // Switch out of the running cycle as a player brakes for the hit.
      // Keep striding on running shots and when sprinting out of the turn.
      if(speed>.06 && !(plant && speed<1.6)){
        const cadence=Math.min(2.82,1.24+.29*speed,speed*3.8)
        const ground=Math.min(.5,.48*cadence/speed)
        const reach=.5*speed*ground/cadence
        const width=.19-.088*run
        // Push off the outside foot, with separate tracks for the two
        // shoes on a shuffle. A sprint turns the hips into the stride.
        if(!moving)phase=(dx>0?0:.5)+Math.min(.21,ground*.68)
        const before=phase
        phase=(phase+cadence*dt)%1
        for(const foot of feet){
          const start=(before+(foot.side>0?.5:0))%1
          const t=(phase+(foot.side>0?.5:0))%1
          if(t<ground && (!moving||!foot.air)){
            foot.x-=dx
            foot.z-=dz
            // A new chase can interrupt the final recovery step.
            foot.air=0
            foot.lift=Math.max(0,foot.lift-dt*1.6)
            foot.pitch=Math.sign(foot.pitch)*Math.max(0,Math.abs(foot.pitch)-dt*6)
            continue
          }
          if(!moving || !foot.air){
            const supported=Math.max(0,1-(t-ground)/(cadence*dt))
            foot.x-=dx*supported
            foot.z-=dz*supported
            takeOff(foot,Math.max(start,ground))
          }
          // Changing pace alters the next stance, never the fraction
          // already travelled through this swing.
          const u=t<start?1:(t-foot.takeOff)/(1-foot.takeOff)
          const track=width*Math.cos(turn)+.046*Math.abs(lateral)*(1-run)
          swingTo(foot,foot.side*track+reach*lateral,
            -foot.side*width*Math.sin(turn)+reach*forward,turn+foot.side*.12,
            u,.041+.105*run)
          // Match the ground velocity at take-off and touchdown, including
          // the portion of a frame that fell after the sole landed.
          const lag=(t<start?t:(1-foot.takeOff)*u*(1-u)*(1-2*u))*speed/cadence
          foot.x-=lag*lateral
          foot.z-=lag*forward
        }
        moving=true
      }else{
        // Finish the last stride, then bring one shoe at a time back
        // under the hips. Leave the loaded foot planted through impact.
        for(const foot of feet){
          const tx=foot.side*.194,tz=-foot.side*stance
          const narrow=plant && foot.x*foot.side<.165
          if(moving && (foot.air || narrow)){
            takeOff(foot)
            foot.air=0
          }else if(!foot.air){
            foot.x-=dx
            foot.z-=dz
            if(plant || feet.some(f=>f.air) || Math.hypot(foot.x-tx,foot.z-tz)<.065)continue
            takeOff(foot)
          }
          const t=Math.min(1,foot.air+dt*(plant?11:7.5))
          swingTo(foot,tx,tz,foot.side*.15+stance*3,t,Math.max(.01,.046-foot.fromLift))
        }
        moving=false
      }
    }
    return {feet,turn,pace,step:Math.cos(phase*2*Math.PI)*pace}
  }
}
