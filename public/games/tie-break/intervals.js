// Presentation only. Positions here are snapshots, never physics inputs.
// A separate sequence keeps ambient choices out of the opponent's random stream.
import { inTieBreak, server } from './match.js';

const mix = (a,b,t) => a+(b-a)*t;
const clamp = t => Math.max(0,Math.min(1,t));
function ease(t) { t=clamp(t); return t*t*(3-2*t); }
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const spot = (a,b,t) => ({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t)});
const facing = i => i ? Math.PI/2 : -Math.PI/2;
function turn(from,to,t) {
  return from+Math.atan2(Math.sin(to-from),Math.cos(to-from))*ease(t);
}
function walk(i,a,b,t,time,start=facing(i),end=facing(i)) {
  const d=distance(a,b);
  const heading=d<.1 ? end : Math.atan2(b.x-a.x,b.y-a.y);
  // Turn in place before a short walk back the other way. Reserve a
  // little overlap for the push-off but face forward by the first stride.
  const pivot=angle=>Math.min(time*.29,.16*Math.acos(Math.cos(angle)));
  const enter=pivot(heading-start),exit=pivot(end-heading);
  const out=enter?clamp(t/enter):1, back=exit?clamp(1-(time-t)/exit):0;
  const yaw=turn(turn(start,heading,out),end,back);
  const u=clamp((t-.7*enter)/(time-.7*(enter+exit)));
  // Short ease at either end, constant walking speed through the middle.
  const v=u<.16 ? u*u/.32 : u>.84 ? .84-(1-u)**2/.32 : u-.08;
  return {...spot(a,b,v/.84),heading,yaw,pivot:enter>.18 && out<1?out:exit>.18?back:0,
    stride:d*v/.84, walking:Math.min(1,d)*ease(u*6)*ease((1-u)*6)};
}
function home(i,next,side) {
  return {x:(i?-1:1)*(i===next?11.4:11.8),y:side*(i===next?1.6:-3)};
}

export function rollPath(ball,net) {
  const s=Math.sign(ball.x)||(ball.by?-1:1);
  const pace=Math.max(1,Math.hypot(ball.vx,ball.vy));
  const dx=s*Math.max(.18,Math.abs(ball.vx)/pace), dy=ball.vy/pace;
  const length=Math.max(0,Math.min((13.08-Math.abs(ball.x))/Math.abs(dx),
    dy ? (8.28-Math.sign(dy)*ball.y)/Math.abs(dy) : Infinity));
  const stop=net ? {x:s*1.04,y:ball.y+dy*.19} :
    {x:ball.x+dx*length,y:ball.y+dy*length};
  const duration=net?.84:Math.min(1.45,.22+1.45*length/Math.max(8,pace*.62));
  return {stop,duration};
}

export function changeEnds(m,result){
  if(result==='Point' && inTieBreak(m))return (m.points[0]+m.points[1])%6===0;
  const games=result==='Game'?m.games:result==='Set'?m.sets.at(-1):null;
  return !!games && (games[0]+games[1])%2===1;
}

function pass(from,to,f){
  const bounce=.76;
  const q=f<bounce?f/bounce:(f-bounce)/(1-bounce);
  return {...spot(from,to,f),z:f<bounce?mix(1.09,.04,q)+6.6*q*(1-q):.04+1.04*q*(2-q)};
}

function changeWalk(from,to,i,t,sit,drinkTime) {
  const sign=i?-1:1;
  const seat={x:sign*2.65,y:sit?-7.28:-6.74};
  // One player leaves the bench first. Separate lanes clear the outside
  // of the post and bring each player to the opposite baseline.
  const aisle={x:sign*1.45,y:i?-6.75:-7.74};
  const exit={x:-sign*1.45,y:aisle.y};
  const far={x:-to.x,y:-to.y};
  const arrive=distance(from,seat)/3.55+.24;
  const rest=drinkTime+(i?.45:0);
  if(t<arrive)return walk(i,from,seat,t,arrive,facing(i),0);
  t-=arrive;
  if(t<rest)return {...seat,yaw:0,walking:0,stride:0,
    sit:sit?ease(t/.43)*ease((rest-t)/.44):0,
    drink:ease((t-.16)/.42)*ease((rest-t-.11)/.51)};
  t-=rest;
  if(t<.73)return walk(i,seat,aisle,t,.73,0,facing(i));
  t-=.73;
  if(t<1.18)return walk(i,aisle,exit,t,1.18,facing(i),facing(i));
  t-=1.18;
  const homeTime=distance(exit,far)/3.75;
  return t>=homeTime?null:walk(i,exit,far,t,homeTime,facing(i),-facing(i));
}

export function intervals(seed=Date.now()) {
  let visit, spare, batch, current, mark, netHit, idleAt, breathAt, effort, strings, rhythm, carry;
  let changes=0, opening;
  const wear=[0,0,0,0];
  function random() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  function reset(g) {
    batch=g.match; changes=0; current=0; wear.fill(0);
    visit=spare=mark=netHit=null;
    opening=g.time; idleAt=g.time; breathAt=g.time; effort=0; strings=false; rhythm=.39+random()*.043; carry=0;
  }
  function bounce(g,b) {
    if(!g.match)return;
    if(Math.hypot(b.vx,b.vy,b.vz)>18)
      mark={x:b.x,y:b.y,at:g.time,angle:Math.atan2(b.vy,b.vx)};
  }
  function finish(g,reason,result) {
    if(!g.match)return;
    opening=null;
    const ball={...g.ball}, net=reason==='net';
    if(result){
      breathAt=g.time;
      effort=clamp((g.rally-5)/12);
      strings=g.rally<16 && random()<.4;
      carry=(carry+1+Number(random()<.5))%3;
    }
    rhythm=.39+random()*.043;
    idleAt=Infinity;
    if(net)netHit={at:g.time,y:ball.y,z:ball.z,by:ball.by};
    wear[current]+=Math.max(1,g.rally);
    const fault=!result, n=g.score[0]+g.score[1];
    const next=server(g.match);
    const side=(g.match.points.reduce((a,b)=>a+b)%2?-1:1)*(next?-1:1);
    const {stop,duration}=rollPath(ball,net);
    const change=changeEnds(g.match,result);
    if(change){
      changes++; wear.fill(0); current=0; spare=null; strings=false;
    }
    const sit=change && result!=='Point' && changes>1;
    const leave=!change && !fault && !spare && Math.abs(stop.y)>7.85 && random()<.24;
    if(spare && spare.until<=n)spare=null;
    const collector=stop.x>0?0:1;
    const from=g.who.map(({x,y})=>({x,y})),to=[0,1].map(i=>home(i,next,side));
    const unwind=g.who.map(p=>p.swing>=0?(1-p.swing)*.5:0);
    const pick={x:stop.x-Math.sign(stop.x)*.39,y:stop.y*.982};
    const reach=Math.max(duration,.28+distance(from[collector],pick)/(2.35+random()*.33));
    const handoff=next!==collector;
    const across=handoff?Math.max(1.06,distance(stop,to[next])/13):0;
    visit={change,sit,drinkTime:(sit?3.21:1.27)+random()*.35,at:g.time,from,to,unwind,next,ball,net,stop,duration,collector,pick,reach,across,leave,fault,
      start:current,age:wear[current],rally:g.rally};
    if(leave)spare={...stop,until:n+1+(random()<.5?0:1),index:current};
    if(leave || fault || random()<.32)do {current=(current+1)%4} while(spare?.index===current);
  }
  function skip() { opening=null; visit=null; idleAt=Infinity; strings=false; }
  function idle(g,view,at){
    if(g.phase!=='serve-wait')return view;
    const t=g.time-at;
    const heavier=effort*Math.exp(-(g.time-breathAt)/8);
    view.rest=g.who.map((_,i)=>({
      breath:(.007+heavier*.012)*Math.sin(g.time*(2.08+i*.18)+i+.9*effort*Math.sin((g.time-breathAt)*1.1)),
      shift:.033*Math.sin(g.time*(1.34+i*.21)+i*3.7),
      strings:strings && i!==g.server ? ease((t-1.85)/.41)*ease((4.26-t)/.43):0
    }));
    const beat=g.server===1&&!g.twoPlayer ? rhythm*.60 : rhythm;
    if(t>=0 && t<3*beat){
      const u=(t/beat)%1;
      const h=2*Math.abs(u-.5);
      view.ball={...g.ball,z:.065+1.085*h*(2-h)};
      view.bounces=1+Math.floor(t/beat);
      view.press=.12*(1-h);
    }
    return view;
  }
  function meeting(g,view,elapsed,still){
    const closing=opening===null;
    const places=closing?visit.from:g.who;
    const net=[{x:.501,y:.11},{x:-.501,y:.11}];
    const arrival=closing&&!still?.26+Math.max(...places.map((p,i)=>distance(p,net[i])))/3.75:0;
    const since=elapsed-arrival;
    const shake=ease(since/.34)*ease((1.19-since)/.34);
    const leave=1.97, duration=leave+(still?0:3.58);
    if(closing && since>1.24)return {...view,hidden:true,poses:net.map((p,i)=>({...p,yaw:facing(i),walking:0,stride:0,shake:0}))};
    if(!closing && elapsed>=duration)return idle(g,view,opening+duration);
    const poses=net.map((p,i)=>{
      if(closing && since<0)return walk(i,places[i],p,elapsed,arrival);
      if(!closing && since>leave)return walk(i,p,places[i],since-leave,3.58);
      return {...p,yaw:facing(i),stride:0,walking:0,shake:closing?shake:0};
    });
    if(!closing){
      // Use the existing starting order, including alternating rematches.
      if(elapsed<1.03)view.coin={t:elapsed,server:g.server};
      else view.can={t:elapsed-1.03,i:g.server,centre:true};
    }
    return {...view,poses,closing,opening:!closing,hidden:true};
  }
  function sample(g,still) {
    if(batch!==g.match)reset(g);
    const elapsed=visit?g.time-visit.at:Infinity;
    const rest=visit?.rally>=16 && !visit.fault && !still ? 1.34 : 0;
    const t=Math.max(0,elapsed-rest);
    if(g.phase==='toss'||g.phase==='rally'||(g.phase==='serve-wait'&&g.who.some(p=>p.moved)))skip();
    const view={mark,netHit,spare:spare && (!visit?.leave||elapsed>=visit.duration)?spare:null,
      wear:wear[current],number:current};
    // A computer serve starts after .85 seconds. Cut from the coin to
    // the ready stance in that window, without postponing the toss.
    const automatic=g.server===1&&!g.twoPlayer;
    if(opening!==null && g.phase==='serve-wait'){
      if(!automatic)return meeting(g,view,g.time-opening,still);
      const clock=(g.time-opening)*3;
      return clock<1.97 ? meeting(g,view,clock,true) : view;
    }
    if(!visit)return idle(g,view,idleAt);

    const {from,to,next,ball,net,stop,duration,collector:i,pick,reach,across,leave,fault,age}=visit;
    const u=clamp(elapsed/duration);
    const z=net?Math.max(.04,ball.z-5*elapsed*elapsed):mix(ball.z,.04,u)+Math.min(.46,duration*.38)*4*u*(1-u);
    const loose={...spot(ball,stop,1-(1-u)**2),z};
    if(g.phase==='over') {
      const final=meeting(g,view,elapsed,still);
      if(elapsed<1.45){ final.hidden=false; final.ball=loose; }
      return final;
    }
    const waiting=g.phase==='serve-wait';
    const carryPose=(pose,j,style)=>({...pose,carry:style,
      settled:ease((elapsed-visit.unwind[j])/.39),
      rest:j===i?ease(elapsed/.31)*ease((rest-elapsed)/.34):0});
    const releaseAt=reach+.82;
    if(!waiting || (!still && !leave && !fault && t<releaseAt+across)){
      if(!leave||u<1)view.ball=loose;
      else view.hidden=true;
      view.wear=age;
    }
    // Return the view to the server in time to read the incoming serve.
    if(automatic && waiting)return idle(g,view,g.time-g.timer);
    if(visit.change){
      const {sit,drinkTime}=visit;
      // On short computer breaks show the last step up to the bench
      // and the drink. Longer visits can play out the whole walk.
      const quick=next===1 && !g.twoPlayer;
      const poses=from.map((p,j)=>quick ?
        changeWalk({x:j?-2.96:2.96,y:-6.44},to[j],j,elapsed,sit,1.22) :
        changeWalk(p,to[j],j,elapsed,sit,drinkTime));
      const completed=()=>Math.max(...from.map((p,j)=>{
        const s=j?-1:1;
        return distance(p,{x:s*2.65,y:sit?-7.28:-6.74})/3.55+.24+drinkTime+(j?.45:0)+.73+1.18+
          distance({x:-s*1.45,y:j?-6.75:-7.74},{x:-to[j].x,y:-to[j].y})/3.75;
      }));
      if(still?elapsed<1.3:poses.some(Boolean)){
        view.change=true;
        if(!still)view.signal=ease(elapsed/.59)*ease((2.07-elapsed)/.65);
        if(!still)view.poses=poses.map((p,j)=>p??{x:-to[j].x,y:-to[j].y,yaw:-facing(j),walking:0,stride:0});
        if(elapsed>.72){view.hidden=true;view.can={i:next,t:elapsed-.72};}
        return view;
      }
      return idle(g,view,visit.at+(still?1.3:completed()));
    }
    if(still || fault)return idle(g,view,g.time-g.timer);
    if(!g.twoPlayer && (g.level==='club'||g.level==='expert') && !leave){
      const reachTime=.58+distance(stop,{x:0,y:6.84})/6.9;
      const release=reachTime+.47;
      const flight=Math.max(.8,distance(stop,to[next])/13.5);
      const done=release+Math.max(flight,reachTime);
      if(t>=done && waiting)return idle(g,view,visit.at+done+rest);
      const phase=t<reachTime?2.16*t/reachTime:t<release?2.16+.5*(t-reachTime)/.47:
        2.66+1.44*(t-release)/reachTime;
      view.runner={stop,phase,next};
      view.poses=from.map((p,j)=>carryPose(walk(j,p,to[j],t,.44+distance(p,to[j])/2.9),j,(carry+j)%3));
      if(t<release)view.ball=loose;
      else if(t<release+flight)view.ball=pass(stop,to[next],(t-release)/flight);
      else view.hidden=true;
      return view;
    }
    const start=releaseAt+across;
    const back=.42+distance(pick,to[i])/2.6;
    const other=.62+distance(from[1-i],to[1-i])/2.5;
    const done=leave?Math.max(other,.62+distance(from[i],to[i])/2.5):Math.max(other,start+back);
    if(t>=done && waiting)return idle(g,view,visit.at+done+rest);
    view.poses=from.map((p,j)=>carryPose(walk(j,p,to[j],t-.18,.44+distance(p,to[j])/2.5),j,(carry+j)%3));
    if(leave){if(u===1)view.hidden=true;return view;}
    const yaw=Math.atan2(stop.x-pick.x,stop.y-pick.y);
    const send=Math.atan2(to[next].x-pick.x,to[next].y-pick.y);
    const pose=view.poses[i]=carryPose(t<start ? walk(i,from[i],pick,t-.14,reach-.14,facing(i),yaw)
      : walk(i,pick,to[i],t-start,back,send),i,carry);
    // Free the supporting hand first and keep the frame low until the
    // ball is pocketed or has left the hand. Use the same point for the
    // end of the underarm motion and the beginning of the flight.
    const release=t-releaseAt;
    pose.lower=ease((t-reach+.65)/.53)*ease((.63-release)/.49);
    pose.bend=ease((t-reach+.22)/.41)*ease((reach+.61-t)/.42);
    pose.pickup=stop;
    if(t>=reach+.19 && t<start){
      pose.pivot=clamp((t-reach-.19)/.63);
      pose.yaw=turn(pose.yaw,send,pose.pivot);
      // Once the fingers close, bring the ball around with the hips.
      const d=distance(pick,stop);
      pose.pickup={x:pick.x+d*Math.sin(pose.yaw),y:pick.y+d*Math.cos(pose.yaw)};
    }
    if(across){
      pose.release=spot(pick,to[next],.49/distance(pick,to[next]));
      pose.throw=ease((release+.26)/.26)*ease((.38-release)/.38);
    }
    if(t>reach+.19 && release<=0) {
      view.inHand=i;
    } else if(release>0 && release<across) {
      view.ball=pass(pose.release,to[next],release/across);
    } else if(release>=across) view.hidden=true;
    return view;
  }
  return {reset,finish,bounce,sample,skip};
}
