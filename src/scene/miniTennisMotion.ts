import { MathUtils, type Quaternion, Vector3 } from 'three'

const { lerp, smoothstep } = MathUtils

// Blender shoe, in player units. Pitch around the ankle without driving
// either end of the tread through the surface.
export function soleHeight(pitch:number) {
  return .04*Math.cos(pitch)+(pitch>0?.12:-.052)*Math.sin(pitch)
}

// Centre the pool of shade under the part of the sole still on court.
// At toe-off the heel has risen clear and no longer darkens the ground.
export function soleContact(pitch:number) {
  const roll=smoothstep(Math.abs(pitch),0,.52)
  const centre=lerp(.034,pitch>0?.12:-.052,roll)
  return {offset:centre*Math.cos(pitch)-.04*Math.sin(pitch),length:lerp(.16,.068,roll)}
}

// The forefoot carries the turn. Offset the ankle by the change in the
// toe's horizontal reach as the heel rises and the shoe turns in.
export function pivotShoe(yaw:number,push:number,turn:number) {
  const heading=yaw+turn
  const reach=.12*Math.cos(push)-.04*Math.sin(push)
  return {heading,x:.12*Math.sin(yaw)-reach*Math.sin(heading),
    z:.12*Math.cos(yaw)-reach*Math.cos(heading)}
}

// As the hips move off a planted leg, roll up onto the toe before
// releasing it. The pitch change keeps the toe fixed in court space.
// Only draw the shoe into the stride once the leg reaches full length.
export function rollOff(hip:Vector3,ankle:Vector3,heading:number,pitch:number) {
  const length=hip.distanceTo(ankle)
  if(length<=.49)return pitch
  const next=pitch+Math.min(Math.max(0,.84-pitch),(length-.49)*5)
  const dz=.12*(Math.cos(pitch)-Math.cos(next))+.04*(Math.sin(next)-Math.sin(pitch))
  ankle.x+=Math.sin(heading)*dz
  ankle.z+=Math.cos(heading)*dz
  ankle.y+=soleHeight(next)-soleHeight(pitch)
  ankle.sub(hip).clampLength(0,.52).add(hip)
  return next
}

// Carry the frame below the eyes, with two hands during the split and
// adjustment steps. Only open up the arms for a longer chase.
export function racquetCarry(pace:number,turn:number,step:number) {
  // Spread the change of carry over the deceleration into a shuffle.
  // A narrow band here whips both wrists sideways as the feet brake.
  const run=smoothstep(pace,.5,1)
  return {
    x:.058+.14*turn+run*(.15+.07*turn),
    y:.843+.032*step-.055*run,
    z:.492+.04*step-.048*turn*turn,
    angle:1.4-.18*turn-run*(.36+.14*turn),
    guide:1-smoothstep(pace,.75,1)
  }
}

// Rotate around the outside of the hitting shoulder. A straight blend
// between nearly opposite shafts can flip the string bed in a single step.
export function walkingRacquet(axis:Vector3,carry:number|undefined,raised:number,settled:number) {
  const side=-.86
  const angle=carry===1?1.71:carry===2?2.095:side
  const tilt=carry===1?-.86:carry===2?.274:.728
  const az=lerp(Math.atan2(axis.y,axis.x),lerp(side,angle,raised),settled)
  const el=lerp(Math.asin(axis.z),lerp(.728,tilt,raised),settled)
  return axis.set(Math.cos(az)*Math.cos(el),Math.sin(az)*Math.cos(el),Math.sin(el))
}

// A change of direction can make a ball reachable halfway into a turn.
// Ease into that pose with the time left, still reaching the ball on time.
export function returnPreparation(until:number,age:number,missed:number) {
  const entry=smoothstep(age,0,Math.min(.15,Math.max(.001,age+until)))
  return entry*(1-smoothstep(until,.17,.46))*(1-smoothstep(-until,.06,.26))*(1-smoothstep(missed,0,.21))
}

// An out-and-back movement that starts and ends at rest.
function strokeArc(t:number) {
  const arc=4*t*(1-t)
  return arc*arc
}

// Set the strings relative to the incoming ball in the player's frame.
// A drop is caught with a short swing, a slice starts above the ball,
// and a topspin drive loops down before brushing up through contact.
export function groundSet(stroke:string|undefined,height:number,prepare:number,drive:number) {
  if(stroke==='drop')return MathUtils.clamp(height+.18,.48,1.08)
  if(stroke==='slice')return MathUtils.clamp(height+.36,.64,1.26)
  const spin=stroke==='topspin'||stroke==='lob'
  const set=MathUtils.clamp(height-(spin?.19:.12),.39,.94)
  return set+(spin?.39:.29)*Math.sin(Math.PI*prepare)-(spin?.14:.065)*strokeArc(drive)
}

// Step towards a soft ball with the opposite foot. Stay flexed through
// contact, then release the weight as the racquet finishes out in front.
export function touchStep(drop:boolean,prepare:number,meet:number,finish:number,height=.68) {
  const loaded=Math.max(prepare,meet+.72*finish)
  return {
    advance:(drop?.081:.075)*loaded,
    bend:(drop?.063:.068)*(meet+.64*finish),
    // Keep the knee and lead shoe under a low pickup until the
    // racquet starts coming back. A high cut can recover straight away.
    support:.68*finish*(1-smoothstep(height,.19,.68))
  }
}

// A drop uses a compact two-handed pickup on the backhand. Start the
// hands closer to the ribs so they can move through the ball in one pass.
// Settle onto the front knee before rolling the rear foot onto its toe.
export function dropSet(wing:number,wind:number,meet:number) {
  const back=Math.max(0,-wing)
  return {
    depth:.29-.08*back,
    shaft:.18-.12*back,
    bend:.043*wind,
    heel:meet*meet
  }
}

// Keep the slice travelling out beside the lead knee while the wrist
// starts back. On a low ball the legs absorb more of the cut.
export function sliceFollow(wing:number,height:number,weight:number,through:number) {
  const cut=smoothstep(through,.02,.56)
  const reach=weight*cut
  const low=1-smoothstep(height,.19,.68)
  return {
    reach,
    bend:(.018+.023*low)*reach,
    spread:wing*(wing<0?.124:.085)*reach,
    // Let the elbow lead the recovery so the wrist doesn't have to roll
    // upright at the same instant as the strings lift off a low ball.
    roll:wing*.18*cut*(1-(1-weight)**3)
  }
}

// Plant a shorter step for drives and lobs. Keep some flex as the weight
// leaves the outside leg, then extend through the finish.
export function driveStep(prepare:number,meet:number,finish:number) {
  return {advance:.043*Math.max(prepare,meet+.55*finish),bend:.036*meet}
}

// The feet and shoulders are still turning as the hands start back.
// Carry the pivot through that overlap, leaving impact and ready untouched.
export function driveFollow(wing:number,spin:boolean,weight:number,through:number) {
  const turn=4*weight*(1-weight)*through
  // A two-handed finish needs less roll to clear the far shoulder.
  const fore=Math.max(0,wing), back=Math.max(0,-wing)
  return {
    turn,
    pivot:(spin?.19:.15)*turn,
    roll:spin ? .28*fore*weight*through+(.105*back-.31*fore)*turn : 0
  }
}

// Lower the two-handed lob beside the shoulder before returning to ready.
// A straight path takes the strings across the player's eyes on the run.
export function recoverLob(strings:Vector3,backhand:number,swing:number) {
  const arc=4*backhand*swing*(1-swing)
  strings.x-=.2*arc
  strings.y-=.16*arc
}

// Read a dipping pass during the split step. Lower the player with the
// racquet, then carry the block out at knee height before standing up.
export function volleySet(height:number,prepare:number,meet:number,finish:number) {
  const low=1-smoothstep(height,.19,.68)
  return {
    // Keep the lead shoe under the punch as the back heel rises. Let
    // the knee straighten before taking the foot back on a low pickup.
    advance:.095*Math.max(prepare,meet+(.6+.17*low)*finish),
    press:(.7+.3*low)*finish*finish,
    bend:low*Math.max(.82*prepare,meet+.68*finish),
    start:MathUtils.clamp(height+.14,.74-.21*low,1.18),
    end:MathUtils.clamp(height-.05,.62-.24*low,1.06)
  }
}

// Drop the head below the hands into the forward swing. Keep the dip
// small on low pickups, returning to the contact angle at full speed.
export function topspinDip(drive:number,height:number) {
  return .2*strokeArc(drive)*smoothstep(height,.2,.58)
}

// Open the upper hand away from the shaft before withdrawing across the
// body. A straight blend back to ready can pass through the lower fist.
const releasePath=new Vector3()
export function releaseGuide(palm:Vector3,frame:Quaternion,weight:number,cut:boolean) {
  const peak=cut?.72:.78
  const arc=smoothstep(weight,0,peak)*(1-smoothstep(weight,peak,.9))
  if(arc)palm.addScaledVector(releasePath.set(0,1,cut?-.8:.22).applyQuaternion(frame),(cut?.052:.073)*arc)
  return palm
}

// Return over the lower fist before closing on the throat.
// The player's local axes already account for handedness.
export function recoverGuide(palm:Vector3,weight:number) {
  const arc=smoothstep(weight,.12,.62)*(1-smoothstep(weight,.62,.9))
  palm.x-=.038*arc
  palm.y+=.04*arc
  palm.z-=.023*arc
  return palm
}

// At the top of a backhand take-back the guide shoulder can follow the
// handle a little. Ease the constraint out before the forward swing so
// the ball, even on a stretched return, still dictates impact.
export function guideRetraction(distance:number,armSpan:number,wind:number) {
  return Math.max(0,distance-armSpan-.034)*smoothstep(wind,.25,.76)
}

// Cubic Hermite offset for the racquet head. The set and finish ease to
// rest, but the incoming and outgoing curves share a velocity at impact.
export function strokeOffset(u:number,seconds:number,after:boolean){
  return seconds*(after?u*(1-u)**2:-u*u*(1-u))
}

// Take the racquet out of the backswing as the ball arrives. If the player
// hasn't pressed hit, slow to a check swing short of the contact point.
export function returnDrive(until:number,duration:number,committed:boolean) {
  const u=MathUtils.clamp(1-until/duration,0,1)
  return committed ? u : u-Math.max(0,u-.6)**2/.8
}

// A running player can pass through the path of the ball during the unit
// turn. Lead the choice of side a little and pass through the ready pose.
export function turnSide(previous:number|undefined,offset:number,lateral:number,until:number,dt:number) {
  // Give the chosen wing a few centimetres of leeway on a body shot.
  // Tiny last steps would otherwise keep reversing the shoulder turn.
  const threshold=.09-.035*(previous??0)
  const side=offset-lateral*MathUtils.clamp(until,0,.12)>threshold ? 1 : -1
  return previous===undefined ? side : previous+MathUtils.clamp(side-previous,-dt*14,dt*14)
}

// Swing starts at .35 on impact. Block a volley and recover immediately,
// but give the looping strokes time to wrap around the far shoulder.
export function strokeTiming(swing:number,stroke:string|undefined,serving:boolean) {
  const punch=!serving && (stroke==='volley'||stroke==='drop')
  // Give groundstrokes another beat to extend towards the target before
  // the elbows fold across the chest. Keep the initial contact speed.
  const lob=!serving && stroke==='lob'
  const drop=punch && stroke==='drop'
  const duration=serving?.42:drop?.28:punch?.26:stroke==='topspin'?.515:lob?.44:stroke==='drive'?.43:stroke==='slice'?.415:.39
  const finish=MathUtils.clamp((swing-.35)/duration,0,1)
  // Blend out long finishes before the recovery stride carries the hand
  // across the chest, especially on a one-handed backhand slice.
  // Let the drop soften earlier than a volley. The low finish needs
  // more time to return to the upright carry as the feet change direction.
  // A kick still travels out to the hitting side while the flatter
  // serves have already started folding across the body.
  // Start releasing about 140 ms after contact on the kick, 100 ms otherwise.
  const serveRecovery=stroke==='topspin'?.67:.48
  // Bring the frame off the far shoulder at the same time after
  // impact on a long topspin loop as on a flat drive.
  const driveRecovery=stroke==='topspin'?.39:stroke==='drive'?.47:.72
  // A block has a short forward path. Let the head start back sooner
  // and use the rest of the swing to bring it up to the ready position.
  // Start lifting a slice while the elbow is still extended so the
  // wrist has the rest of the cut to roll back to the ready bevel.
  const recover=serving?serveRecovery:drop?.42:punch?.58:lob?.35:stroke==='slice'?.225:driveRecovery
  const weight=swing<0?0:1-smoothstep(swing,.35+duration*recover,drop?.98:1)
  // Ease the shoulder and strings towards the outgoing line without
  // adding sideways speed at impact. Keep the turn short on a block.
  const steer=weight*strokeArc(finish)*(punch?.6:1)
  return {finish,through:smoothstep(finish,0,1),weight,duration,steer}
}

// Bring the frame up before the optional power tap. Reserve the last
// bit of extension for the falling toss on an automatic serve.
export function serveRise(t:number,strikeAt:number) {
  const load=Math.min(.28,strikeAt*.53)
  const early=smoothstep(t,load,Math.min(.45,strikeAt))
  return lerp(early,smoothstep(t,strikeAt*.7,strikeAt),.12)
}

// Follow the toss up in one pass. A second, late backswing here would
// pull the strings away again during the wait for an automatic serve.
export function serveOffset(rise:number,remaining:number) {
  const dt=Math.max(0,remaining)
  return -rise*dt/(1+dt/.013)
}

// Wind up around the wrist. Steering by the strings here pulls the hand
// across the face as the racquet drops and can flip the elbow inside out.
export function serveWrist(hold:Vector3,shoulder:Vector3,toss:number,drop:number,rise:number) {
  const reach=rise*rise
  hold.x=lerp(lerp(.14,shoulder.x+.2-.065*drop-.09*rise,toss),hold.x,reach)
  hold.y=lerp(lerp(.616,shoulder.y+.21+.034*drop+.154*rise,toss),hold.y,reach)
  hold.z=lerp(lerp(.16,shoulder.z+.16-.25*drop+.18*rise,toss),hold.z,reach)
  return hold
}

// Lead the last part of the reach with the shoulder. A hard stop at
// full arm span straightens the elbow in a single frame. Join the two
// parts of the reach with a quadratic tangent to both.
export function shoulderReach(distance:number,span:number) {
  const extra=distance-span
  const ease=.064
  if(extra>=ease)return extra
  return Math.max(0,extra+ease)**2/(4*ease)
}

// As the hand draws back in, the preferred elbow direction can briefly
// line up with the arm and reverse. Limit the swivel around the arm, not
// the motion of the hand. The elbow stays on the same two-bone circle.
const swivel=new Vector3()
export function elbowBend(previous:Vector3,arm:Vector3,preferred:Vector3,dt?:number) {
  preferred.projectOnPlane(arm)
  previous.projectOnPlane(arm)
  if(preferred.lengthSq()<1e-6){
    if(dt!==undefined && previous.lengthSq()>.0001)return previous.normalize()
    preferred.set(0,1,0)
    if(Math.abs(arm.y)>.9)preferred.set(0,0,1)
    preferred.projectOnPlane(arm)
  }
  preferred.normalize()
  if(dt===undefined || previous.lengthSq()<.0001)return previous.copy(preferred)
  previous.normalize()
  const angle=Math.atan2(swivel.crossVectors(previous,preferred).dot(arm),previous.dot(preferred))
  return previous.applyAxisAngle(arm,MathUtils.clamp(angle,-16*dt,16*dt))
}

// Seconds either side of impact, heights in court metres. Roll onto the
// front toe before take-off and soften the front knee on landing.
export function serveStep(height:number,t:number,tossTime=0) {
  // On a long toss the legs have to be ready for a second tap near
  // the apex. A replay with a known early strike needs no head start.
  const strikeAt=tossTime-t
  if(t<0)t*=1-.8*smoothstep(tossTime,.165,.475)*smoothstep(strikeAt,.46,.62)
  const high=smoothstep(height,2.54,2.9)
  const lift=high*4.905*Math.max(0,.213**2-(t+.024)**2)
  const toe=high*smoothstep(t,-.298,-.208)*(1-smoothstep(t,.105,.21))
  const land=high*(1-smoothstep(Math.abs(t-.224),0,.077))
  // The rear leg counterbalances the reach, then swings back under
  // the hips as the front knee takes the landing.
  const counter=high*smoothstep(t,-.12,.07)*(1-smoothstep(t,.15,.295))
  // Bring the hips over the lead foot in flight, then centre the
  // weight as the rear foot comes back underneath the player.
  const shift=.076*high*smoothstep(t,.025,.189)*(1-smoothstep(t,.2,.305))
  return {lift,toe,land,counter,shift}
}

// A quick serve or a manual volley can beat the predicted strike. Finish
// the step already under way without jumping to its apex or hopping twice.
export function incomingSplit(t:number,previous:number|undefined,dt:number) {
  if(previous===undefined)return t
  if(!dt)return previous
  if(previous<-.22 || previous>=.18)return Math.max(.18,t)
  return MathUtils.clamp(t,previous+dt,previous+1.2*dt)
}

// Read the outgoing line as the feet land, then yield to the running
// stride and the full stroke preparation.
export function receiveTurn(t:number,running:number,offset:number) {
  const read=smoothstep(t,.04,.16)*(1-smoothstep(t,.16,.38))
  return .38*(1-running)*read*MathUtils.clamp(offset/2.4,-1,1)
}

// Briefly unweight both feet as the opponent strikes. The receiver
// pushes off the forefeet, then lands flexed for the first lateral step.
export function splitStep(t:number,running:number) {
  const ready=1-running
  const toe=ready*smoothstep(t,-.14,-.075)*(1-smoothstep(t,.04,.11))
  const lift=ready*4.905*Math.max(0,.078**2-(t+.006)**2)
  const bend=ready*(.032*(1-smoothstep(Math.abs(t+.14),0,.079))+
    .047*(1-smoothstep(Math.abs(t-.106),0,.074)))
  return {toe,lift,bend}
}

// Time is relative to contact. Judge the height in court metres so a
// change of camera or player scale cannot turn a grounded putaway into a jump.
export function smashStep(height:number,t:number) {
  const high=smoothstep(height,1.93,2.35)
  const drive=smoothstep(t,-.2,-.08)*(1-smoothstep(t,.055,.16))
  const lift=high*4.905*Math.max(0,.112**2-t*t)
  const bend=.054*(1-smoothstep(Math.abs(t+.205),0,.106))+
    (.018+.044*high)*(1-smoothstep(Math.abs(t-.157),0,.088))
  return {drive,lift,bend}
}

// Use the original width at impact so the hands can follow through even
// after the player runs past the ball. A slice uses a single hand.
export function wideBackhand(wing:number,stroke:string|undefined,x:number) {
  return stroke==='drive'||stroke==='topspin'||stroke==='lob'
    ? Math.max(0,-wing)*smoothstep(-x,.58,.81) : 0
}

// The lower and upper hands close on opposing bevels. Once set they
// follow the frame through the stroke even as the elbows change height.
const bevel=new Vector3(),handle=new Vector3()
// The serving forearm lines up with the shaft at full extension. Keep
// the hand on the same bevel through the turn and release on recovery.
export function serveGrip(wrist:Vector3,frame:Quaternion,extension:number,swingWeight=0) {
  bevel.set(0,-Math.SQRT1_2,-Math.SQRT1_2)
  // The swing already eases out. Applying the toss ramp again compresses
  // most of the wrist turn into the last few frames of the follow-through.
  const hold=swingWeight ? Math.sqrt(swingWeight) : smoothstep(extension,.32,.95)
  return wrist.lerp(bevel.applyQuaternion(frame),hold)
}

// Hold the same bevel through contact and the first part of the finish.
// Rotate one bevel for open-faced shots, including the drop.
export function singleGrip(wrist:Vector3,frame:Quaternion,stroke:string|undefined,weight:number) {
  // Hold the bevel a little longer on a drive so the rotating elbow
  // cannot turn the hand over and back as the frame comes off the shoulder.
  if(stroke==='drive'||stroke==='topspin')weight=Math.sqrt(weight)
  const cut=stroke==='slice'||stroke==='drop'
  const open=cut||stroke==='lob'||stroke==='volley'
  if(open)bevel.set(0,0,-1)
  else bevel.set(0,-Math.SQRT1_2,-Math.SQRT1_2)
  // Both the volley and slice already ease back to ready. Easing the
  // grip again concentrates the wrist turn in the middle of recovery.
  const grip=stroke==='volley'||stroke==='slice'?Math.min(1,weight/.85):
    open?smoothstep(weight,0,.85):smoothstep(weight,stroke==='topspin'?0:.14,.76)
  // The forearm can almost line up with the handle on a low slice.
  // Give its direction around the shaft equal weight as the arm folds.
  if(stroke==='slice' && grip>0 && grip<1){
    wrist.projectOnPlane(handle.set(1,0,0).applyQuaternion(frame))
    wrist.divideScalar(Math.max(.25,wrist.length()))
  }
  // Keep a little pressure on the bevel while the low slice unwinds.
  // Both the contact grip and the fully released palm stay unchanged.
  const hold=stroke==='slice'?Math.sqrt(grip)*(1+.1*(1-grip)):cut?Math.sqrt(grip):grip
  return wrist.lerp(bevel.applyQuaternion(frame),hold)
}

export function backhandGrip(wrist:Vector3,frame:Quaternion,side:number,support:number,stroke?:string) {
  if(side===1)bevel.set(0,-.88,-.48)
  else bevel.set(0,1,-.08)
  // The upper hand travels back up the handle during recovery. Keep
  // the heel on its bevel until the fingers begin to release.
  if(side<0){
    // On a lob the elbow drops late. Start rolling off the bevel
    // gently from the top of the arc. A drop has a shorter finish.
    if(stroke==='lob')return wrist.lerp(bevel.applyQuaternion(frame),1-Math.max(0,1-support)**2)
    // A topspin wrap carries the hand farther around the shoulder.
    // Stay on the bevel through that turn, then unwind as the arm lowers.
    if(stroke==='topspin'||stroke==='drop')return wrist.lerp(bevel.applyQuaternion(frame),1-Math.max(0,1-support/.8)**2.8)
    // On a block volley the supporting hand leaves before the hit.
    // Close the fingers over the whole preparation, without a late twist.
    if(stroke==='volley')return wrist.lerp(bevel.applyQuaternion(frame),1-Math.max(0,1-support/.85)**1.7)
    support=Math.sqrt(support)
  }else if(stroke==='topspin'){
    // Keep the lower palm aligned while the longer loop clears the shoulder.
    support=support**.7
  }
  // Let the lower hand unwind as the frame wraps over the shoulder.
  // The upper hand still holds its bevel until the handle comes down.
  const wrap=side>0 && (stroke==='topspin'||stroke==='drive'||stroke==='lob')
  return wrist.lerp(bevel.applyQuaternion(frame),smoothstep(support,wrap?0:.08,wrap?.95:.85))
}

// Describe the handle-to-head direction as an angle in the string plane
// and a forward component. Interpolating through the camera axis instead
// would flip the frame over when the handle crossed the chest.
export function racquetArc(wing:number,slope:number,stroke:string|undefined,serving:boolean,through:number,contactX=0) {
  if(serving || stroke==='smash') {
    const kick=serving && stroke==='topspin'
    return lerp(1.44,kick?-.72:serving && stroke==='slice'?3.26:3.73,through)
  }
  // Carry the cut out towards the target. A drop absorbs the pace
  // with the head still above the hands, a slice skims just below.
  const finish=stroke==='volley'?.31:stroke==='slice'?-.18:stroke==='drop'?.28:
    stroke==='lob'?1.02:stroke==='topspin'?2.7:2.36
  const start=stroke==='volley'?Math.max(.18,Math.atan(slope)):Math.atan(slope)
  // Keep the hands below a high ball. Make space for the butt by
  // leading with the hands in depth instead of lifting both wrists.
  const angle=lerp(start+.12*wideBackhand(wing,stroke,contactX),finish,through)
  return Math.PI/2+wing*(angle-Math.PI/2)
}

const shoe=(side:number)=>({
  side,x:0,z:0,yaw:0,lift:0,pitch:0,
  fromX:0,fromZ:0,fromYaw:0,fromLift:0,fromPitch:0,air:0,takeOff:0,
  carryX:0,carryZ:0,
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

function swingTo(foot:Shoe,x:number,z:number,yaw:number,t:number,height:number,dt:number,lagX=0,lagZ=0){
  // Keep the same clearance, easing the heel down in the second half.
  const s=Math.sin(Math.PI*t), w=smoothstep(t,0,1)
  const arc=s*(.4+.6*s-.2*(1-s)*smoothstep(t,.5,1))
  // A reversal moves the target across the entire stance. Bound the
  // swing and pivot in player space without dragging a planted shoe.
  const dx=lerp(foot.fromX,x,w)-lagX-foot.x, dz=lerp(foot.fromZ,z,w)-lagZ-foot.z
  const rate=Math.min(1,dt*7/Math.hypot(dx,dz))
  foot.x+=dx*rate
  foot.z+=dz*rate
  foot.yaw+=MathUtils.clamp(lerp(foot.fromYaw,yaw,w)-foot.yaw,-dt*15,dt*15)
  // While braking, carry the airborne foot over the court until it
  // clears the other leg. Finish on the same beat without lifting twice.
  foot.lift=foot.fromLift*(1-w*w)+Math.max(0,height-foot.fromLift)*arc
  foot.pitch=foot.fromPitch*(1-w)+height*arc*(4.5-6*t)
  foot.air=t<1-1e-8?t:0
}

/** The two court axes are expressed in the player's frame, in model units.
 * Store an actual foothold through stance, even while speed is changing.
 * Only the airborne leg is steered towards the next foothold. */
export function createSteps(){
  const feet=[shoe(-1),shoe(1)]
  let lastX=0,lastZ=0,lastTime=-1,phase=0,moving=false,turn=0,pace=0
  return (time:number,x:number,z:number,stance:number,plant:boolean,advance=0,brace=false)=>{
    const dt=time-lastTime, dx=x-lastX, dz=z-lastZ, travel=Math.hypot(dx,dz)
    const reset=lastTime<0 || dt<0 || dt>.16 || travel>dt*11+.01
    lastTime=time;lastX=x;lastZ=z
    if(reset){
      phase=turn=pace=0
      moving=false
      for(const foot of feet){
        foot.x=foot.side*.194
        foot.z=advance-foot.side*stance
        foot.yaw=foot.side*.15+stance*3
        foot.fromYaw=foot.lift=foot.pitch=foot.air=0
      }
    }else if(dt>0){
      const [a,b]=feet, leftAir=a.air, rightAir=b.air
      const speed=travel/dt, run=Math.min(1,speed/4.2)
      const lateral=dx/(travel||1), forward=dz/(travel||1)
      const ease=1-Math.exp(-dt*18)
      pace=lerp(pace,run,ease)
      // Small side steps stay open to the net. Turn into a longer chase.
      turn=lerp(turn,lateral*(.25*smoothstep(speed,.1,.55)+.96*smoothstep(speed,.55,3.15)),ease)
      // Switch out of the running cycle as a player brakes for the hit.
      // Keep striding on running shots and when sprinting out of the turn.
      if(speed>.55 && !(plant && speed<1.6)){
        const cadence=Math.min(2.82,1.24+.29*speed)
        const ground=Math.min(.5,(.48-.18*(1-run)*Math.abs(lateral))*cadence/speed)
        const reach=.5*speed*ground/cadence
        const width=.19-.088*run
        // Push off the outside foot, with separate tracks for the two
        // shoes on a shuffle. A sprint turns the hips into the stride.
        if(!moving){
          const leadRight=feet[0].air || feet[1].air ? feet[1].lift>feet[0].lift : dx>0
          phase=(leadRight?0:.5)+Math.min(.21,ground*.68)
        }
        const before=phase
        phase=(phase+cadence*dt)%1
        for(const foot of feet){
          const start=(before+(foot.side>0?.5:0))%1
          const t=(phase+(foot.side>0?.5:0))%1
          // When the trailing toes still point into the old run, land
          // under that hip instead of crossing the push-off foot. Release
          // this shorter step earlier so the hips don't outrun the leg.
          const cut=foot.side*lateral<0 ? smoothstep(-foot.fromYaw*lateral,.16,.32) : 0
          const stretch=Math.hypot(foot.x-foot.side*.07-dx,foot.z-dz)-(.36-.045*cut*run)
          const release=stretch>0
          if(t<ground && (!moving||!foot.air) && !release){
            foot.x-=dx
            foot.z-=dz
            // A new chase can interrupt the final recovery step.
            foot.air=0
            foot.lift=Math.max(0,foot.lift-dt*1.6)
            foot.pitch=Math.sign(foot.pitch)*Math.max(0,Math.abs(foot.pitch)-dt*6)
            continue
          }
          const anchorX=foot.x-dx,anchorZ=foot.z-dz,heading=foot.yaw
          if(!moving || !foot.air){
            if(moving || !foot.air)foot.carryX=foot.carryZ=0
            const supported=release?0:Math.max(0,1-(t-ground)/(cadence*dt))
            foot.x-=dx*supported
            foot.z-=dz*supported
            takeOff(foot,t<ground ? start : Math.max(start,ground))
          }
          // Changing pace alters the next stance, never the fraction
          // already travelled through this swing.
          const u=t<start?1:(t-foot.takeOff)/(1-foot.takeOff)
          const track=width*Math.cos(turn)+.052*Math.abs(lateral)
          // Match the ground velocity at both ends, including any part
          // of the frame after touchdown. Keep the heel close mid-stride.
          let lag=(t<start?t:(1-foot.takeOff)*u*(1-u)*(1-2*u)**3)*speed/cadence
          // A recovery step can already be in the air as the run starts.
          // Keep its momentum instead of pushing off the court a second time.
          if(foot.fromLift && u<.5)lag*=1-smoothstep(foot.fromLift,0,.035)*(1-smoothstep(u,0,.5))
          const braking=smoothstep(pace-run,0,.18)
          // The foot that stepped into a wide volley has further to travel
          // back under the hips. Brake it earlier even on a shallow diagonal,
          // keeping full reach from a neutral stance or on a sustained run.
          const extended=smoothstep(Math.hypot(foot.fromX,foot.fromZ),.21,.28)
          const returning=plant && foot.side*stance>0 ? smoothstep(-forward,0,.45)
            : smoothstep(-forward+.19*extended,.33,.55)*smoothstep(run-pace,.025,.125)
          // Set the leading shoe before a lateral landing. The trailing
          // leg and full sprints need the rest of the stride for reach.
          const leading=smoothstep(foot.side*turn,1,1.16)*(1-smoothstep(speed,4.2,5.7))
          const land=smoothstep(foot.air,.76-.2*returning,plant?.995-.12*braking:.995)
            *Math.max(braking,leading,smoothstep(Math.abs(forward),0,.45))
          // A diagonal retreat can start the swing early. Ease the toe
          // off its mark as the leg extends instead of dropping all support
          // the instant the stride crosses the release distance.
          const push=(1-smoothstep(u,0,.16))*(1-smoothstep(foot.fromLift,0,.02))
          // A stretched leg can reach the release limit just before
          // touchdown. Finish landing before choosing a new foothold.
          const touchdown=foot.air>.9 ? 1-smoothstep(foot.lift,.003,.007) : 0
          const settle=Math.max(touchdown,release?push*(1-smoothstep(stretch,0,.09)):Math.max(land,push))
          // A short adjustment can turn into a chase mid-step. Continue
          // its velocity briefly, easing it out before the foot lands.
          const follow=.14*u*(1-u)**3
          swingTo(foot,foot.side*track+reach*lateral*(1-cut),
            -foot.side*width*Math.sin(turn)*(1-cut)+reach*forward,turn+foot.side*.12,
            u,.037+.105*pace,dt,lag*lateral-follow*foot.carryX,lag*forward-follow*foot.carryZ)
          foot.x=lerp(foot.x,anchorX,settle)
          foot.z=lerp(foot.z,anchorZ,settle)
          foot.yaw=lerp(foot.yaw,heading,settle)
        }
        moving=true
      }else{
        // Absorb small weight shifts on planted shoes. If the player is
        // still edging across, step just ahead of the hips, one foot at a time.
        let adjusting=feet.some(f=>f.air)
        // Braking in the flight phase of a sprint leaves both shoes up.
        // Finish the more advanced stride in 50 ms to take the weight.
        const landing=moving && feet[0].air && feet[1].air
          ? (feet[0].air>feet[1].air ? feet[0] : feet[1]) : null
        // When both feet need to move, open the stance in the direction
        // of travel first. Keep the rig's left and right indices stable.
        const leadX=.06*dx/dt,leadZ=.06*dz/dt
        // After a cut both shoes can be on one side of the hips. Move the
        // inside foot first so the support shoe has space to settle.
        const rightFirst=leadX>0 || (leadX===0 && b.x<0)
        for(let i=0;i<2;i++){
          const foot=feet[rightFirst ? 1-i : i]
          // On a volley the opposite foot steps into the shot. Offset the
          // whole stance so the other foot can keep its existing foothold.
          const tx=foot.side*.194+leadX,tz=advance-foot.side*stance+leadZ
          const yaw=foot.side*.15+stance*3
          // The trailing foot lands ahead of its mark on purpose. Judge
          // width once the hips catch up or it can lift again immediately.
          const narrow=plant && (foot.x-leadX)*foot.side<.14
          // A compact step into a slice can be shorter than the normal
          // adjustment threshold. Keep the support foot planted behind it.
          const stepIn=plant && advance>0 && foot.side*stance<0 && tz-foot.z>.116
          // A chase can end exactly on the stance marks with a shoe
          // pointing down the sideline. Turn it on the next free step.
          const twisted=!plant && speed<.1 && Math.abs(foot.yaw-yaw)>.35
          // When braking for a shot the stance target keeps moving as
          // the hips slow down. Take the weight on the landing spot,
          // then adjust on the next step instead of dragging the sole.
          // A shorter stride can skim the ground earlier. Only settle
          // it early when slowing down, not during a continuing shuffle.
          const skimming=foot.air>.8 && foot.lift<.006 && (speed<.55 || pace-run>.01)
          // A wide back foot already has room to bear weight. Finish
          // the descent there instead of pulling it forward under the hips.
          const braced=(dz<0 || !travel) && foot.air>.67 && foot.side*stance>0 && foot.side*foot.x>.19 && foot.z<-.07
          if(plant && (foot.air>.92 || skimming || braced)){
            foot.carryX=foot.carryZ=0
            foot.x-=dx
            foot.z-=dz
            foot.lift=Math.max(0,foot.lift-dt*1.6)
            if(!foot.lift)foot.air=foot.pitch=0
            continue
          }
          if(moving && foot.air){
            // A stop just before touchdown should not drag that foot to
            // neutral. Let it take the weight until the other shoe lands.
            // When both shoes are airborne the leading one can still
            // be under the hips. Land there and open on the next step.
            if(foot.air>.9 && speed<.55 && (foot.side*foot.x>.1 || foot===landing)){
              foot.x-=dx
              foot.z-=dz
              foot.air=foot.pitch=foot.lift=0
              continue
            }
            // Finish a descending stride promptly so the supporting leg
            // can adjust after this shoe takes the player's weight.
            takeOff(foot,plant ? .7*smoothstep(foot.air,.4,.8) : foot===landing ? .625 : 0)
            foot.air=0
          }else if(!foot.air){
            foot.x-=dx
            foot.z-=dz
            // A small late correction can lift the front shoe right at
            // impact. Hold it through the block unless still chasing.
            const gap=Math.hypot(foot.x-tx,foot.z-tz)
            if(adjusting || (brace && speed<.75 && gap<.23))continue
            // A slightly wider, square landing can take weight straight
            // away. Don't lift it again just to pull it closer to the hip.
            const settled=speed<.1 && foot.side*foot.x>.194 && Math.abs(foot.z-tz)<.08
            if(!stepIn && !narrow && !twisted && gap<(plant?.155:settled?.13:.086))continue
            takeOff(foot)
            adjusting=true
          }
          const t=Math.min(1,foot.air+dt*(plant?11:7.5)/(1-foot.takeOff))
          // Clear the court on a longer shuffle. A descending shoe
          // already has clearance so avoid lifting it again.
          const length=Math.hypot(tx-foot.fromX,tz-foot.fromZ)
          const lift=.035+.03*smoothstep(length,.18,.36)
          const oldX=foot.x,oldZ=foot.z
          swingTo(foot,tx,tz,yaw,t,foot.takeOff ? 0 : lift,dt)
          foot.carryX=(foot.x-oldX)/dt
          foot.carryZ=(foot.z-oldZ)/dt
        }
        moving=false
      }
      // Keep separate tracks across the direction the shoes point. Pushing
      // radially apart lets a swinging foot flip sides when braking diagonally.
      const sx=b.x-a.x, sz=b.z-a.z
      const yaw=(a.yaw+b.yaw)*.5, right=Math.cos(yaw), back=-Math.sin(yaw)
      const gap=sx*right+sz*back
      // Include the touchdown frame before the foothold becomes fixed.
      const lift=a.lift+b.lift
      const cushion=.05*smoothstep(lift,.015,.065)
      if(gap<.115+cushion && (a.air || b.air || leftAir || rightAir)){
        // Ease apart before the two tracks meet, without a sideways
        // kick as the inside shoe first touches the clearance limit.
        const overlap=.115-gap
        const shift=overlap>=cushion ? overlap : (overlap+cushion)**2/(4*cushion)
        // During a change of direction the higher shoe can clear the
        // other track without pulling the pushing toes off their mark.
        const weight=a.air && b.air && lift>0 ? a.lift/lift : a.air || (!b.air && leftAir) ? 1 : 0
        a.x-=right*shift*weight
        a.z-=back*shift*weight
        b.x+=right*shift*(1-weight)
        b.z+=back*shift*(1-weight)
      }
    }
    return {feet,turn,pace,step:Math.cos(phase*2*Math.PI)*pace}
  }
}
