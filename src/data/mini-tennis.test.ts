import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, MathUtils, Matrix4, Object3D, OrthographicCamera, PerspectiveCamera, Triangle, Vector3 } from 'three';
import { ballRunner } from '../scene/ballRun.ts';
import { createMatchNet, matchTape } from '../scene/courtNet.ts';
import { createRallyHand, createRallyKit, orientRallyGrip } from '../scene/mapFurniture.ts';
import { backhandGrip, createSteps, driveFollow, driveStep, dropSet, elbowBend, groundSet, guideRetraction, incomingSplit, pivotShoe, racquetArc, racquetCarry, receiveTurn, recoverGuide, recoverLob, releaseGuide, returnDrive, returnPreparation, rollOff, serveGrip, serveOffset, serveRise, serveStep, serveWrist, shoulderReach, singleGrip, sliceFollow, smashStep, soleContact, soleHeight, splitStep, strokeOffset, strokeTiming, topspinDip, touchStep, turnSide, volleySet } from '../scene/miniTennisMotion.ts';
import { boroughCourtDimensions, boroughCourts, boroughGeography, buildingHeight, containsPoint, courtPicker, highburyNorthCourts, type BoroughCell } from '../scene/boroughGeometry.ts';
import { chooseMiniCourt, matchBallRadius, fullCourtLens, miniCamera, miniCourtCorners, miniElevation, rallyCorners, rallyOffset } from '../scene/miniCourt.ts';
import { venues } from './venues.ts';

const {MAP_EDGE,serverForPoint,matchWinner,targetIsIn,pointerTarget,dragTarget,moveDrag,canQueueReturn,volleyContact,serveTargets,returnTargets,drillTargets,practiceFocus,retryRing,retryGuide,targetRadius,hitsTarget,targetCorrection,moveAim,padAim}=await import(new URL('../../public/games/tie-break/rules.js',import.meta.url).href);

const {pointReplay}=await import(new URL('../../public/games/tie-break/replay.js',import.meta.url).href);

const {courtSound}=await import(new URL('../../public/games/tie-break/courtSound.js',import.meta.url).href);

test('missing court recordings signal an impact fallback, and muting stops only active sources',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response(new Uint8Array([0])));
  let decodes=0;
  const effects=courtSound({async decodeAudioData(){decodes++; throw Error('unavailable codec');}});
  const game={venue:'local',faults:0};
  assert.equal(effects.play('serve',1,game),false);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(decodes,3);
  for(const kind of ['serve','hit','net','bounce'])assert.equal(effects.play(kind,1,game),false);
  assert.equal(effects.play('point',1,game),undefined);
  assert.equal(effects.play('point',1,{venue:'wimbledon',faults:2}),undefined);

  let stopped=0;
  const finished={stop:()=>assert.fail('already finished'),onended:()=>{}};
  effects.track(finished);
  finished.onended();
  effects.track({stop:()=>stopped++});
  effects.clear();
  effects.clear();
  assert.equal(stopped,1);
});

test('a long point replays the last stroke at half speed with the original contact, then shows the landing',()=>{
  const replay=pointReplay();
  const contact={x:10,y:2,z:1};
  const landing={x:-9,y:1.2,time:5.8};
  const live={who:[{x:0,hand:'left',contact},{x:-11,hand:'right'}],ball:{by:1,t:0,x:0},time:0,phase:'rally',score:[0,0],lastBounce:null as typeof landing|null};
  for(let i=0;i<=900;i++){
    live.time=i/150;
    live.ball.by=i<750?1:0;
    live.ball.t=live.time-(i<750?3:5);
    live.ball.x=i;
    live.lastBounce=live.time>=landing.time?landing:null;
    live.who[0].x=i/100;
    replay.record(live);
  }
  live.score[0]++;
  live.lastBounce=null;
  live.ball.x=live.who[0].x=0;
  assert.ok(replay.begin());
  const start=replay.sample();
  assert.equal(start.focus,0);
  assert.ok(Math.abs(start.frame.time-4.48)<.007);
  assert.equal(start.progress,0);
  // Cross the contact between display frames.
  assert.ok(replay.advance(1.06));
  const impact=replay.sample();
  assert.equal(impact.focus,0);
  assert.equal(impact.frame.ball.x,750);
  assert.equal(impact.frame.lastBounce,null);
  assert.equal(impact.frame.who[0].x,7.5);
  assert.equal(impact.frame.who[0].contact,contact);
  assert.equal(impact.frame.who[0].hand,'left');
  assert.equal(impact.frame.who[1].hand,'right');
  assert.ok(replay.advance(.5));
  assert.equal(replay.sample().focus,null);
  assert.equal(replay.advance(2),false);
  assert.equal(replay.sample().progress,1);
  assert.equal(replay.sample().frame.ball.x,900);
  assert.deepEqual(replay.sample().frame.lastBounce,landing);
  assert.equal(replay.sample().frame.score,undefined);
  assert.deepEqual(live.score,[1,0]);
});

test('a power serve replays the chosen toss height and keeps a decisive landing visible',()=>{
  const replay=pointReplay();
  const toss={by:0,t:.22,strikeAt:.62};
  const snapshot={who:[{},{}],phase:'toss'};
  replay.record({...snapshot,ball:toss,time:1.22});
  replay.record({...snapshot,time:1.41,phase:'rally',ball:{by:0,t:0}});
  replay.record({...snapshot,time:2,phase:'point-end',ball:{by:0,t:.59},lastBounce:{x:-6.1,y:1,time:2}});
  assert.ok(replay.begin());
  assert.ok(Math.abs(replay.sample().frame.ball.strikeAt-.41)<1e-6);
  assert.equal(toss.strikeAt,.62);
  replay.advance(.39);
  assert.equal(replay.sample().frame.ball.t,0);
  assert.ok(replay.advance(1.2));
  assert.equal(replay.sample().progress,1);
  assert.equal(replay.sample().frame.lastBounce.x,-6.1);
  assert.equal(replay.advance(.21),false);
});

test('the rival prepares its final shot in replay without rewriting either human player’s choice',()=>{
  for(const twoPlayer of [true,false]){
    const replay=pointReplay();
    const who=[{shot:'drop'},{shot:'drive',stroke:'drive'}];
    replay.record({time:1,phase:'rally',who,ball:{by:0,t:.6}});
    who[1].stroke='lob';
    replay.record({time:1.41,phase:'rally',who,ball:{by:1,t:0}});
    replay.record({time:2.3,phase:'point-end',who,ball:{by:1,t:.89}});
    assert.ok(replay.begin(twoPlayer));
    const start=replay.sample().frame;
    assert.equal(start.who[0].shot,'drop');
    assert.equal(start.who[1].shot,twoPlayer?'drive':'lob');
    assert.equal(who[1].shot,'drive');
    replay.advance(.83);
    assert.equal(replay.sample().frame.who[1].stroke,'lob');
  }
});

test('a replay cannot repeat or carry a previous serve across a reset',()=>{
  const replay=pointReplay();
  const record=(time:number,t:number)=>replay.record({who:[{},{}],ball:{by:1,t},time,phase:'rally'});
  record(1,0);
  record(1.3,.3);
  assert.ok(replay.begin());
  assert.equal(replay.sample().focus,1);
  replay.reset();
  assert.equal(replay.active,false);
  assert.equal(replay.begin(),false);
  record(4,0);
  assert.equal(replay.begin(),false);
  record(4.2,.2);
  assert.ok(replay.begin());
  assert.equal(replay.sample().frame.time,4);
  replay.advance(.21);
  assert.equal(replay.sample().focus,null);
});

test('practice focus favours repeated misses, breaking ties in order of play',()=>{
  assert.equal(practiceFocus([]),undefined);
  assert.equal(practiceFocus(['Down the T','Deep corner']),'Down the T');
  assert.equal(practiceFocus(['Wide','Deep middle','Deep middle']),'Deep middle');
  assert.equal(practiceFocus(['Body','Wide','Wide','Body']),'Body');
});

test('picking a missed ring replays the original pairs, even for a shared landing spot',()=>{
  const pairs=drillTargets('plus');
  const misses=[0,1,3].map(i=>({attempt:pairs[i],target:pairs[i].follow}));
  assert.deepEqual(retryRing(misses,{x:-8.7,y:3}),[pairs[0],pairs[1]]);
  assert.deepEqual(retryRing(misses,{x:-8.8,y:-3}),[pairs[3]]);
  assert.equal(retryRing(misses,{x:0,y:0}),undefined);
  assert.equal(retryRing(misses,undefined),undefined);
  const serves=[pairs[0],pairs[2]].map(attempt=>({attempt,target:attempt}));
  assert.deepEqual(retryRing(serves,{x:-4.4,y:-2.6}),[pairs[2]]);
});

test('retries remember the exact miss and reveal it only on the right shot',()=>{
  const [a,b]=drillTargets('plus');
  const point={x:-6.5,y:3};
  assert.equal(a.follow.x,b.follow.x);
  assert.equal(a.follow.y,b.follow.y);
  const misses=[
    {attempt:a,target:a.follow,point,correction:targetCorrection(point,a.follow)},
    {attempt:b,target:b.follow,point:null,correction:'Tap earlier to return'},
  ];
  const [first,second]=retryRing(misses,a.follow);
  assert.equal(retryGuide(misses,first,false),undefined);
  assert.equal(retryGuide(misses,first,true).point,point);
  assert.equal(retryGuide(misses,first,true).correction,'Aim deeper');
  assert.equal(retryGuide(misses,second,true).point,null);
  assert.equal(retryGuide(misses,second,true).correction,'Tap earlier to return');
  assert.equal(retryGuide(misses,drillTargets('plus')[0],true),undefined);
  assert.equal(retryGuide([],a,true),undefined);
});

test('Serve + 1 alternates sides and follows each legal serve with a reachable deep target',()=>{
  const pairs=drillTargets('plus');
  assert.equal(pairs.length,6);
  for(const [i,pair] of pairs.entries()){
    assert.equal(pair.side,i%2?-1:1);
    assert.equal(pair.follow.side,pair.side);
    assert.equal(pointerTarget(pair,true,pair.side).y,pair.y);
    assert.ok(pair.follow.x<-8);
    const aimed=pointerTarget(pair.follow,false,pair.side);
    assert.ok(targetIsIn(aimed,pair.side)&&hitsTarget(aimed,pair.follow));
    assert.ok(!hitsTarget(pair,pair.follow));
    assert.equal(pair.follow.y,[3,3,0,-3,-3,0][i]);
  }
});

test('Return + 1 changes direction after the deep return and keeps the feed on retries',()=>{
  const pairs=drillTargets('receive');
  assert.equal(pairs.length,6);
  for(const [i,pair] of pairs.entries()){
    const {side,follow,...first}=pair;
    assert.deepEqual(first,returnTargets[i]);
    assert.equal(side,i%2?-1:1);
    assert.equal(follow.side,side);
    assert.equal(follow.y,first.y?-3*Math.sign(first.y):3*side);
    assert.equal(follow.label,'Open lane');
    assert.ok(follow.x>first.x);
    assert.ok(hitsTarget(pointerTarget(follow,false,side),follow));
    assert.ok(!hitsTarget(first,follow));
    assert.deepEqual(retryRing([{attempt:pair,target:follow}],follow),[pair]);
  }
});

test('Crosscourt to line alternates wings and replays the right feed when two shots share a ring',()=>{
  const pairs=drillTargets('change');
  assert.equal(pairs.length,6);
  for(const [i,pair] of pairs.entries()){
    assert.equal(pair.side,i%2?-1:1);
    assert.equal(pair.follow.side,pair.side);
    assert.equal(Math.sign(pair.y),pair.side);
    assert.equal(pair.follow.y,-pair.y);
    assert.equal(pair.follow.label,'Down the line');
    for(const shot of [pair,pair.follow]){
      assert.ok(shot.x+targetRadius < -6&&shot.x-targetRadius > -11);
      assert.ok(Math.abs(shot.y)+targetRadius<4.6);
      assert.ok(hitsTarget(pointerTarget(shot,false,pair.side),shot));
    }
  }
  const [a,b,c]=pairs;
  const misses=[{attempt:a,target:a.follow},{attempt:b,target:b},{attempt:c,target:c.follow}];
  assert.deepEqual(retryRing(misses,b),[a,b]);
  assert.equal(retryGuide(misses,a,false),undefined);
  assert.equal(retryGuide(misses,a,true),misses[0]);
  assert.equal(retryGuide(misses,b,false),misses[1]);
});

test('serve and volley mirrors three finishes and intercepts both feeds before the bounce',()=>{
  const pairs=drillTargets('volley');
  assert.equal(pairs.length,6);
  for(const [i,pair] of pairs.entries()){
    const {side,follow}=pair;
    assert.equal(side,i%2?-1:1);
    assert.equal(follow.side,side);
    assert.equal(pair.label,'Wide');
    assert.equal(follow.label,['Deep volley','Angled volley','Middle volley'][Math.floor(i/2)]);
    assert.ok(follow.y===0||Math.sign(follow.y)===side);
    for(const shot of [pair,follow]){
      const aim=pointerTarget(shot,shot===pair,side);
      assert.ok(targetIsIn(aim,side)&&hitsTarget(aim,shot));
      assert.ok(Math.abs(shot.y)+targetRadius<4.6);
    }
    const x=-9.5,y=-side*5,duration=.94;
    const vx=(6.7-x)/duration,vy=(1.45*side-y)/duration;
    const contact=volleyContact({x,y,vx,vy});
    assert.ok(contact.at>0&&contact.at<duration);
    assert.ok(contact.x>0&&contact.x<6);
    assert.ok(Math.abs(x+vx*contact.at-contact.x)<1e-8);
    assert.equal(contact.y,y+vy*contact.at);
  }
  const misses=[4,5].map(i=>({attempt:pairs[i],target:pairs[i].follow}));
  assert.deepEqual(retryRing(misses,pairs[4].follow),pairs.slice(-2));
});

test('missed shots retain the original feed side through consecutive retries',()=>{
 for(const kind of ['serve','return']){
  const full:{x:number;y:number;side:number}[]=drillTargets(kind);
  const retries=[full[1],full[3],full[4],full[5]];
  assert.deepEqual(retries.map(t=>t.side),[-1,-1,1,-1]);
  for(const t of retries){
   assert.equal(pointerTarget(t,kind==='serve',t.side).y,t.y);
   assert.equal(targetIsIn({...t,serve:kind==='serve'},t.side),true);
  }
  assert.deepEqual(full.map(({side,...point})=>point),kind==='serve'?serveTargets:returnTargets);
 }
});

test('dragging from the near court fine-tunes a serve without crossing the service lines',()=>{
  for(const side of [1,-1]){
    const start={x:8,y:1.5},target={x:-4.4,y:-side*2.3,serve:true};
    assert.deepEqual(dragTarget(start,start,target,side),target);
    const fine=dragTarget(start,{x:7,y:1.9},target,side);
    assert.equal(fine.x,-4.9);
    assert.ok(Math.abs(fine.y-target.y-.2)<1e-6);
    for(const sign of [1,-1]){
      const edge=dragTarget(start,{x:sign*60,y:sign*60},target,side);
      assert.equal(edge.x,sign>0?-3.4:-5.2);
      assert.equal(edge.y,-side*(sign===side?.8:3.8));
    }
    assert.deepEqual(target,{x:-4.4,y:-side*2.3,serve:true});
  }
});

test('a held return tracks the far court directly and adjusts from a fixed anchor on the near half',()=>{
  const shot={x:-7.2,y:-2.5,serve:false,style:'drive',queuedAt:.3};
  const start={x:6,y:2},far={x:-9,y:3.5};
  assert.deepEqual(dragTarget(far,{x:-5,y:-1},shot,1),{x:-5,y:-1,serve:false});
  // A rotation can put the re-anchored thumb on the other side of the net.
  assert.deepEqual(dragTarget({...far,relative:true},{x:-8,y:3.1},shot,1),{x:-6.7,y:-2.7,serve:false});
  assert.deepEqual(dragTarget(start,{x:4,y:3},shot,1),{x:-8.2,y:-2,serve:false});
  assert.deepEqual(dragTarget(start,start,shot,1),{x:-7.2,y:-2.5,serve:false});
  assert.deepEqual(shot,{x:-7.2,y:-2.5,serve:false,style:'drive',queuedAt:.3});
});

test('near-side touch drags on a small inset keep short depth ranges controllable',()=>{
  for(const touchHeight of [72,113,225]){
    const start={x:4,y:0,inset:true,touchHeight},step=8*29/touchHeight
    const point={...start,x:start.x+step,y:1}
    for(const style of ['serve','drop','lob']){
      const target={x:style==='lob'?-9:-4.5,y:-2,serve:style==='serve',style}
      const drag={start,target}
      const moved=moveDrag(drag,point,1)
      assert.ok(Math.abs(moved.x-target.x-.4)<1e-6)
      assert.equal(moved.y,-1.5)
      assert.ok(Math.abs(moveDrag(drag,start,1).x-target.x)<1e-6)
    }
    const drive={x:-8,y:0,serve:false,style:'drive'}
    assert.equal(dragTarget(start,point,drive,1).x,-8+(point.x-start.x)/2)
    assert.equal(dragTarget({...start,x:-8},{x:-4,y:0},{...drive,style:'drop'},1).x,-4)
  }
})

test('small inset depth adjustments soften sideways thumb drift until the player steers',()=>{
  for(const side of [-1,1])for(const touchHeight of [72,113,225])for(const style of ['serve','drop','lob']){
    const start={x:4,y:0,inset:true,touchHeight},unit=29/touchHeight
    const target={x:style==='lob'?-9:-4.5,y:-2*side,serve:style==='serve',style}
    const drag={start,target,still:true,x:0,y:10}
    const move=(across:number,down:number)=>moveDrag(drag,
      {...start,x:start.x+down*unit,y:across*unit*side},side,
      {clientX:-across*side,clientY:10+down,pointerType:'touch',type:'pointermove'})
    const fine=move(2,8)
    assert.ok(Math.abs(fine.x-target.x-.4)<1e-6)
    assert.ok(Math.abs(fine.y-target.y-.1*side)<1e-6)
    const back=move(0,10)
    assert.ok(Math.abs(back.y-target.y)<1e-6)
    const steer=move(3,10)
    assert.ok(Math.abs(steer.y-back.y-1.5*unit*side)<1e-6)
    assert.ok(Math.abs(move(2,10).y-steer.y+.5*unit*side)<1e-6)
  }
})

test('a fine wobble inside a placement limit cannot bias the next turn on the inset',()=>{
  for(const side of [-1,1])for(const touchHeight of [72,113,225])for(const style of ['serve','drop','lob','drive','topspin','slice']){
    const unit=29/touchHeight,serve=style==='serve'
    const target={x:serve?-4:style==='drop'?-3.5:-9,y:-(serve?3.69:3.84)*side,style,serve}
    for(const depth of [false,true]){
      if(depth && (serve || style==='drop' || style==='lob'))continue
      const drag={start:{x:5,y:0,inset:true,touchHeight},target:depth?{...target,x:-9.69,y:0}:target,still:true,x:0,y:0}
      const axis=depth?'x':'y',origin=drag.target[axis]
      const steer=(d:number)=>{
        const dx=depth?d:8,dy=side*(depth?8:d)
        return moveDrag(drag,{...drag.start,x:5-dx*unit,y:-dy*unit},side,
          {clientX:dy,clientY:-dx,pointerType:'touch',type:'pointermove'})[axis]
      }
      assert.ok(Math.abs(Math.abs(steer(2)-origin)-.1)<1e-6)
      assert.ok(Math.abs(steer(0)-origin)<1e-6)
      assert.ok(Math.abs(steer(-6)-origin-(depth?1:side)*3*unit)<1e-6)
    }
  }
})

test('a thumb wobble beyond a placement limit returns to the chosen line on the inset',()=>{
  for(const touchHeight of [72,113,225])for(const side of [-1,1])for(const style of ['serve','drop','lob','drive','topspin','slice']){
    const unit=29/touchHeight,serve=style==='serve',start={x:5,y:0,inset:true,touchHeight}
    for(const depth of [true,false])for(const direction of [-1,1]){
      const target={...pointerTarget({x:depth?direction*20:-4,y:depth?-side:direction*20},serve,side,style),style}
      const drag={start,target,still:true,x:0,y:0}
      const axis=depth?'x':'y'
      const move=(d:number)=>{
        const dx=depth?8:-d*direction,dy=depth?d*direction:8
        return moveDrag(drag,{...start,x:start.x+dy*unit,y:-dx*unit},side,
          {clientX:dx,clientY:dy,pointerType:'touch',type:'pointermove'})[axis]
      }
      assert.equal(move(2),target[axis])
      assert.equal(move(0),target[axis],'a clipped wobble must not pull a straight drag off the line')
      assert.ok(Math.abs(move(-1)-target[axis]+direction*.05)<1e-6)
      assert.equal(move(5),target[axis])
      const step=depth && (serve || style==='drop' || style==='lob') ? .05 : .5*unit
      assert.ok(Math.abs(move(4)-target[axis]+direction*step)<1e-6,'an engaged axis reverses immediately')
    }
  }
})

test('switching strokes while steering across the inset measures depth from the new preview',()=>{
  for(const touchHeight of [72,113,225])for(const side of [-1,1])for(const sign of [-1,1]){
    const unit=29/touchHeight,start={x:5,y:0,inset:true,touchHeight}
    // Chrome reported a 3px landscape turn across y=128 with these coordinates.
    const reversal=127.96929168701172-130.9692840576172
    for(const travel of [1,-2.99,reversal,-3]){
      const style=sign>0?'lob':'drop'
      const drag={start,target:{x:sign>0?-8:-4,y:0,serve:false,style},still:true,x:0,y:0}
      const move=(down:number)=>moveDrag(drag,{...start,x:start.x+down*unit,y:-8*side*unit},side,
        {clientX:8*side,clientY:down,pointerType:'touch',type:'pointermove'})
      const preview=move(2*sign)
      drag.target.style='drive'
      const corrected=move((2+travel)*sign)
      const expected=travel*(travel<=reversal ? .5*unit : .05)
      assert.equal(corrected.y,preview.y)
      assert.ok(Math.abs(corrected.x-preview.x-sign*expected)<1e-6)
    }
  }
})

test('steering a lob or drop sideways preserves the original depth when switching back',()=>{
  for(const touchHeight of [undefined,72,113,225])for(const side of [-1,1])for(const style of ['drop','lob']){
    const depth=style==='lob'?-4:-8
    const start={x:5,y:0,touchHeight}
    const target={...pointerTarget({x:depth,y:0},false,side,style),style}
    const drag={start,target,still:true,x:0,y:0}
    const across={...start,y:side*2}
    const adjusted=moveDrag(drag,across,side,{clientX:-12*side,clientY:0,pointerType:'touch'},true,depth)
    assert.deepEqual(pointerTarget(adjusted,false,side,style),{x:target.x,y:side,serve:false})
    assert.deepEqual(pointerTarget(adjusted,false,side,'slice'),{x:depth,y:side,serve:false})
    // A deliberate depth change starts at the visible preview and sticks.
    const delta=style==='lob'?-1:1
    const moved=moveDrag(drag,{...across,x:start.x+delta},side,
      {clientX:-12*side,clientY:7*delta,pointerType:'touch'},true,depth)
    assert.ok((moved.x-target.x)*delta>0)
    assert.deepEqual(pointerTarget(moved,false,side,'slice'),moved)
  }
})

test('an angled drag along a preview limit keeps the old depth until the spot moves inward',()=>{
  for(const style of ['drop','lob']){
    const depth=style==='lob'?-4:-8
    const target={...pointerTarget({x:depth,y:0},false,1,style),style}
    const start={x:5,y:0},drag={start,target,still:true,x:0,y:0}
    // On the angled court, a horizontal finger movement steers both axes.
    const sign=style==='lob'?1:-1
    const swipe=(d:number)=>moveDrag(drag,{x:start.x+sign*d,y:-sign*d},1,
      {clientX:sign*d*12,clientY:0,pointerType:'touch'},false,depth)
    const across=swipe(1)
    assert.equal(across.x,depth)
    assert.equal(across.y,-sign*.5)
    assert.equal(drag.target.x,target.x)
    assert.equal(swipe(.75).x,target.x-sign*.125,'reversing moves off the displayed limit immediately')
  }
})

test('fine aim reverses immediately at both limits and stays relative across the net',()=>{
  for(const side of [-1,1]){
    const serve={start:{x:2,y:0},target:{x:-4,y:-2*side,serve:true}};
    assert.deepEqual(moveDrag(serve,{x:9,y:6*side},side),{x:-3.4,y:-.8*side,serve:true});
    assert.deepEqual(moveDrag(serve,{x:8,y:5*side},side),{x:-3.9,y:-1.3*side,serve:true});
    const shot={x:-8,y:0,serve:false,style:'lob',queuedAt:.3};
    const drag={start:{x:1,y:0,inset:true},target:shot};
    moveDrag(drag,{x:-6,y:10,inset:true},side);
    assert.deepEqual(moveDrag(drag,{x:-5,y:9,inset:true},side),{x:-9.3,y:3.45,serve:false});
    assert.equal(drag.start.inset,true);
    assert.equal(drag.target.style,'lob');
    assert.equal(drag.target.queuedAt,.3);
    assert.equal(shot.x,-8);
  }
});

test('a lifting thumb keeps the last visible aim without filtering fine adjustments during a drag',()=>{
  for(const start of [{x:3,y:1},{x:-8,y:1,inset:true}]){
    const drag={start,target:{x:-8,y:1,serve:false,style:'lob'},still:true,x:70,y:90};
    const step=start.x<0 ? .25 : .125;
    const move=(clientX:number,type='pointermove',pointerType='touch')=>moveDrag(
      type==='pointerup'?{...drag}:drag,{...start,y:1+(70-clientX)/4},1,{clientX,clientY:90,type,pointerType});
    assert.equal(move(71),undefined,'ignore initial tap drift');
    assert.equal(move(78).y,1-8*step);
    assert.equal(move(77).y,1-7*step,'a single pixel can still adjust a moving thumb');
    assert.equal(move(79,'pointerup'),undefined,'ignore lift drift relative to the latest movement');
    assert.equal(move(80,'pointerup').y,1-10*step,'keep deliberate final movement');
    assert.equal(move(78,'pointerup','mouse').y,1-8*step);
  }
});

test('lifting after an inset adjustment keeps the quiet axis steady during a final nudge',()=>{
  for(const touchHeight of [72,113,225])for(const side of [-1,1])for(const style of ['serve','drop','lob','drive','topspin','slice']){
    const unit=29/touchHeight,start={x:5,y:0,inset:true,touchHeight}
    const serve=style==='serve',target={x:serve||style==='drop'?-4:style==='lob'?-9:-7.2,y:-side,serve,style}
    for(const depth of [true,false])for(const initialOffset of [2,5]){
      const quiet=depth?'y':'x',active=depth?'x':'y'
      const steer=(offset:number,type:string,travel=12)=>{
        const drag={start,target,still:true,x:0,y:0}
        const move=(travel:number,drift:number,event:string)=>{
          const dx=depth?travel:drift,dy=-side*(depth?drift:travel)
          return moveDrag(drag,{...start,x:start.x+dx*unit,y:dy*unit},side,
            {clientX:-dy,clientY:dx,pointerType:'touch',type:event})
        }
        return [move(8,initialOffset,'pointermove'),move(travel,initialOffset+offset,type)]
      }
      assert.equal(steer(2.5,'pointerup',10.5)[1],undefined,'a slight diagonal lift leaves both axes alone')
      // A diagonal drag has already engaged both axes. The last nudge
      // should still hold the other coordinate steady on release.
      for(const offset of [-2,1,2]){
        const [prior,lift]=steer(offset,'pointerup')
        assert.equal(lift[quiet],prior[quiet])
        assert.equal(lift[active],steer(offset,'pointermove')[1][active])
      }
      assert.deepEqual(steer(3,'pointerup'),steer(3,'pointermove'),'keep intentional diagonal steering')
    }
  }
})

test('direct inset lifts keep the last visible width or depth while steering the other axis',()=>{
  for(const touchHeight of [72,113,225])for(const side of [-1,1])for(const style of ['serve','drop','lob','drive','topspin','slice']){
    const unit=29/touchHeight,serve=style==='serve'
    const x=serve||style==='drop'?-4:style==='lob'?-8.7:-7
    const start={x:x-5*unit,y:0,inset:true,touchHeight}
    const drag={start,target:{...pointerTarget(start,serve,side,style),style},still:true,x:0,y:0}
    const move=(across:number,down:number,type='pointerup')=>moveDrag({...drag},
      {...start,x:x+down*unit,y:-side*(2+across*unit)},side,
      {clientX:side*(2/unit+across),clientY:5+down,pointerType:'touch',type})
    const prior=moveDrag(drag,{...start,x,y:-2*side},side,
      {clientX:side*2/unit,clientY:5,pointerType:'touch',type:'pointermove'})
    assert.equal(move(2.5,2.5),undefined)
    assert.deepEqual(move(2,4),{...move(2,4,'pointermove'),y:prior.y})
    assert.deepEqual(move(4,-2),{...move(4,-2,'pointermove'),x:prior.x})
    assert.deepEqual(move(3,3),move(3,3,'pointermove'))
  }
})

test('quick inset releases without a move event steady the tap but retain deliberate steering',()=>{
  for(const touchHeight of [72,113,225])for(const side of [-1,1])for(const serve of [true,false])for(const relative of [true,false]){
    const unit=29/touchHeight,target={x:serve?-4:-7,y:-2*side,serve}
    const start={x:relative?5:target.x,y:relative?0:target.y,inset:true,touchHeight}
    const move=(across:number,down:number,type='pointerup',lastPoint?:{x:number,y:number})=>moveDrag(
      {start,target,still:true,x:0,y:0,lastPoint},
      {...start,x:start.x+down*unit,y:start.y-across*side*unit},side,
      {clientX:side*across,clientY:down,pointerType:'touch',type})
    assert.equal(move(2.5,2.5),undefined)
    assert.deepEqual(move(2,4),move(0,4,'pointermove'))
    assert.deepEqual(move(4,-2),move(4,0,'pointermove'))
    assert.deepEqual(move(3,3),move(3,3,'pointermove'))
    // A rotation re-anchors a held thumb, leaving the old move behind.
    if(relative)assert.deepEqual(move(2,4,'pointerup',{x:1,y:4}),move(2,4))
  }
})

test('direct touch aim holds the other axis until it engages even when a move precedes lift',()=>{
  for(const touchHeight of [undefined,72,113])for(const side of [-1,1])for(const width of [true,false]){
    const start={x:-7,y:-side,touchHeight},unit=touchHeight?29/touchHeight:.05
    const fresh=()=>({start,target:{...start,serve:false},still:true,x:0,y:0})
    const move=(drag:ReturnType<typeof fresh>,travel:number,wobble:number,type='pointermove')=>{
      const dx=side*(width?travel:wobble),dy=width?wobble:travel
      return moveDrag(drag,{...start,x:start.x+dy*unit,y:start.y-dx*unit},side,
        {clientX:dx,clientY:dy,pointerType:'touch',type},!touchHeight)
    }
    const drag=fresh()
    assert.deepEqual(move(drag,5,2.5),move(fresh(),5,2.5,'pointerup'))
    assert.deepEqual(move(drag,6,-2),move(fresh(),6,0))
    const turn=move(drag,7,3)
    assert.deepEqual(turn,move(fresh(),7,3))
    const axis=width?'x':'y'
    const reversal=move(drag,6,2)
    assert.ok(Math.abs(Math.abs(reversal[axis]-turn[axis])-unit)<1e-6,'one pixel steers back after the turn')
  }
})

test('relative baseline aim stays on the line when a thumb wobbles and comes back',()=>{
  for(const side of [-1,1])for(const serve of [true,false])for(const width of [true,false]){
    const target=pointerTarget({x:width?-20:-4,y:width?-side:-20*side},serve,side)
    for(const start of [{x:5,y:0},{x:-.5,y:0,relative:true}]){
      const drag={start,target,still:true,x:0,y:0}
      const move=(travel:number,wobble:number)=>{
        const dx=side*(width?travel:wobble),dy=width?-wobble:travel
        return moveDrag(drag,{x:start.x+dy/16,y:start.y-dx/16},side,
          {clientX:dx,clientY:dy,pointerType:'touch',type:'pointermove'},true)
      }
      const axis=width?'x':'y'
      assert.equal(move(5,2.5)[axis],target[axis])
      assert.equal(move(6,0)[axis],target[axis],'a clipped wobble must not pull a straight drag off the line')
      assert.equal(move(7,-2)[axis],target[axis])
      const turn=move(8,-3)
      assert.equal(turn[axis],target[axis]+(width?1:side)*3/32)
      assert.equal(move(9,-2)[axis],target[axis]+(width?1:side)*2/32)
    }
  }
})

test('a tiny release past the threshold keeps a tap or a straight drag at its visible placement',()=>{
  for(const initial of [0,5])for(const side of [-1,1])for(const width of [true,false])for(const start of [
    {x:-7,y:-side,touchHeight:72},{x:-7,y:-side},{x:4,y:0}
  ]){
    const unit=start.touchHeight?29/start.touchHeight:.05
    const steer=(minor:number,major:number)=>{
      const drag={start,target:{x:-7,y:-side,serve:false},still:true,x:0,y:0}
      const move=(travel:number,wobble:number,type:string)=>{
        const dx=side*(width?travel:wobble),dy=width?wobble:travel
        return moveDrag(drag,{...start,x:start.x+dy*unit,y:start.y-dx*unit},side,
          {clientX:dx,clientY:dy,pointerType:'touch',type},!start.touchHeight)
      }
      const visible=move(initial,2.9,'pointermove')??drag.target
      return [visible,move(initial+major,2.9+minor,'pointerup')]
    }
    assert.equal(steer(.2,0)[1],undefined)
    const [prior,nudge]=steer(.2,4)
    const quiet=width?'x':'y',active=width?'y':'x'
    assert.equal(nudge[quiet],prior[quiet])
    assert.notEqual(nudge[active],prior[active])
    assert.notEqual(steer(3,0)[1][quiet],prior[quiet])
  }
})

test('the first diagonal thumb wobble holds the tap until one axis engages',()=>{
  for(const touchHeight of [undefined,72,113])for(const startX of [-7,5])for(const side of [-1,1]){
    const start={x:startX,y:-side,touchHeight},target={x:-7,y:-side,serve:false}
    const drag={start,target,still:true,x:0,y:0}
    const move=(d:number)=>moveDrag(drag,{...start,x:start.x+d*.1,y:start.y-side*d*.1},side,
      {clientX:side*d,clientY:d,pointerType:'touch',type:'pointermove'})
    assert.equal(move(2.5),undefined)
    assert.equal(move(-2.9),undefined)
    const turn=move(3)
    assert.ok(turn.x>target.x)
    assert.ok(move(2).x<turn.x,'one pixel still steers once engaged')
  }
})

test('touch release ignores small wobble on both views and keeps diagonal court turns intact',()=>{
  for(const side of [-1,1])for(const serve of [true,false])for(const relative of [true,false]){
    const target={x:serve?-4:-7,y:-2*side,serve}
    const start=relative?{x:5,y:0}:target
    const drag={start,target,still:true,x:0,y:0}
    const move=(dx:number,dy:number,type='pointerup',baseline=true)=>moveDrag({...drag},
      {x:start.x+dy*.06,y:start.y-dx*.05*side},side,
      {clientX:side*dx,clientY:dy,pointerType:'touch',type},baseline)
    assert.equal(move(2.5,2.5),undefined)
    assert.deepEqual(move(2,4),move(0,4,'pointermove'))
    assert.deepEqual(move(4,-2),move(4,0,'pointermove'))
    assert.deepEqual(move(3,3),move(3,3,'pointermove'))
    assert.equal(move(2.5,2.5,'pointerup',false),undefined)
    const diagonal=move(2,4,'pointerup',false)
    assert.deepEqual(diagonal,move(2,4,'pointermove',false))
    assert.ok(diagonal.x!==target.x && diagonal.y!==target.y,'a diagonal camera preserves both coordinates')
    const prior=moveDrag(drag,{x:start.x+.24,y:start.y-.2*side},side,
      {clientX:side*4,clientY:4,pointerType:'touch',type:'pointermove'},true)
    assert.equal(move(6,8).y,prior.y)
    assert.equal(move(8,2).x,prior.x)
  }
})

test('changing placement keeps the original lob deep and drop shot short',()=>{
  for(const side of [1,-1])for(const x of [7,-8]){
    const start={x,y:0};
    for(const style of ['drop','lob']){
      const shot={...pointerTarget(start,false,side,style),style};
      const moved=dragTarget(start,{x:style==='drop'?-20:20,y:side*30},shot,side);
      assert.equal(moved.x,style==='drop'?-4.6:-7.5);
      assert.equal(moved.y,side*3.95);
    }
  }
});

test('arrow taps fine-tune serves and queued returns without changing the stroke or the repeat step',()=>{
  const serve={x:-4,y:-2,serve:true};
  assert.equal(moveAim(serve,'ArrowUp',1,true).x,-4.2);
  assert.equal(moveAim(serve,'ArrowUp',1).x,-4.6);
  const lob={x:-7.5,y:1,serve:false,style:'lob',queuedAt:.3};
  assert.equal(moveAim(lob,'ArrowDown',1,true).x,-7.5);
  assert.equal(moveAim(lob,'ArrowLeft',1,true).y,1.2);
  assert.deepEqual(lob,{x:-7.5,y:1,serve:false,style:'lob',queuedAt:.3});
});

test('the arrow keys follow the screen on a diagonal match court, even for fine adjustments',()=>{
  for(const camera of [{x:1,y:1,elevation:Math.PI/6},{x:.81,y:1.22,elevation:1}]){
    for(const serve of [false,true])for(const fine of [true,false]){
      const start={x:-4.3,y:-2,serve};
      for(const [key,x,y] of [['ArrowUp',0,-1],['ArrowRight',1,0],['ArrowDown',0,1],['ArrowLeft',-1,0]] as const){
        const aim=moveAim(start,key,1,fine,camera);
        const dx=aim.x-start.x,dy=aim.y-start.y;
        const right=dx*camera.x-dy*camera.y,down=(dx*camera.x+dy*camera.y)*Math.sin(camera.elevation);
        assert.ok(right*x+down*y>0 && Math.abs(right*y-down*x)<1e-10,key);
        assert.ok(Math.abs(Math.hypot(dx,dy)-(fine?.2:.6))<1e-10);
      }
    }
  }
});

test('diagonal pad aim follows screen axes at both ends and retains analog precision on stretched courts',()=>{
  for(const camera of [{x:1,y:1,elevation:Math.PI/6},{x:1.22,y:.72,elevation:1.1}]){
    for(const end of [-1,1])for(const serve of [true,false])for(const [x,y] of [[0,-1],[1,0],[-.3,.4]]){
      const target={x:-4.3*end,y:-2,serve};
      const spot=padAim(target,x,y,.03,1,end,camera);
      const dx=spot.x*end-target.x,dy=spot.y-target.y;
      const right=dx*camera.x-dy*camera.y,down=(dx*camera.x+dy*camera.y)*Math.sin(camera.elevation);
      assert.ok(right*x+down*y>0 && Math.abs(right*y-down*x)<1e-10);
      assert.ok(Math.abs(Math.hypot(dx,dy)-.03*(serve?6:9.5)*Math.hypot(x,y))<1e-10);
    }
  }
});

test('pad adjustments respect the queued shot limits and the far player’s baseline direction',()=>{
  const drop={x:4.5,y:0,serve:false,style:'drop',queuedAt:.15};
  assert.equal(padAim(drop,0,1,.05,1,-1).x,-4.6);
  assert.equal(padAim(drop,0,-1,.05,1,-1).x,-4.05);
  assert.equal(padAim(drop,1,0,.05,1,-1).y,-.5);
  assert.deepEqual(drop,{x:4.5,y:0,serve:false,style:'drop',queuedAt:.15});
});

test('bounce cues bring keyboard aim closer to the target from either side',()=>{
 const target={x:-8,y:0};
 for(const [x,y,cue,key] of [[-7,0,'Aim deeper','ArrowUp'],[-9,0,'Aim shorter','ArrowDown'],
   [-8,1,'Aim right','ArrowRight'],[-8,-1,'Aim left','ArrowLeft']] as const){
   const landing={x,y,serve:false};
   assert.equal(targetCorrection(landing,target),cue);
   assert.ok(hitsTarget(moveAim(landing,key,1),target));
 }
});

test('deep return rings stay inside the lines and are reachable by pointer and keyboard',()=>{
 assert.equal(returnTargets.length,6);
 for(const [i,t] of returnTargets.entries()){
  const side=i%2?-1:1;
  assert.equal(Math.sign(t.y),i<2?side:i<4?-side:0);
  assert.ok(t.x-targetRadius>-11&&t.x+targetRadius<-6&&Math.abs(t.y)+targetRadius<4.6);
  assert.deepEqual(pointerTarget(t,false,side),{x:t.x,y:t.y,serve:false});
  let aim=pointerTarget({x:-7.2,y:-side*2.3},false,side);
  for(let n=0;n<16&&!hitsTarget(aim,t);n++){
   aim=moveAim(aim,Math.abs(aim.x-t.x)>.3?'ArrowUp':aim.y<t.y?'ArrowLeft':'ArrowRight',side);
  }
  assert.ok(hitsTarget(aim,t));
 }
});

test('the six serve targets alternate boxes, are reachable and score at the painted radius',()=>{
 assert.equal(serveTargets.length,6);
 for(const [i,t] of serveTargets.entries()){
  const side=i%2?-1:1;
  assert.deepEqual(pointerTarget(t,true,side),{x:t.x,y:t.y,serve:true});
  assert.ok(targetIsIn({...t,serve:true},side));
  assert.ok(hitsTarget({...t,x:t.x+targetRadius-.001},t));
  assert.equal(hitsTarget({...t,y:t.y+targetRadius+.001},t),false);
  for(const key of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight']){
   let aim=pointerTarget(t,true,side);
   for(let n=0;n<20;n++)aim=moveAim(aim,key,side);
   assert.ok(targetIsIn(aim,side));
   assert.ok(aim.x>=-5.2&&aim.x<=-3.4);
  }
 }
 assert.deepEqual(moveAim({x:-9.7,y:0,serve:false},'ArrowUp',1),{x:-9.8,y:0,serve:false});
});

test('mini tennis keeps tie-break service order and requires a two-point lead',()=>{
 assert.deepEqual(Array.from({length:9},(_,n)=>serverForPoint(0,n)),[0,1,1,0,0,1,1,0,0]);
 assert.deepEqual(Array.from({length:5},(_,n)=>serverForPoint(1,n)),[1,0,0,1,1]);
 for(const score of [[0,0],[6,0],[7,6],[10,10],[12,11]])assert.equal(matchWinner(score),null);
 for(const [score,winner] of [[[7,0],0],[[6,8],1],[[14,12],0]] as const)assert.equal(matchWinner(score),winner);
});
test('mini tennis timing targets respect both sidelines and the diagonal service box',()=>{
 for(const side of [-1,1]){
  assert.ok(targetIsIn({y:-side*4.6,serve:true},side));
  assert.equal(targetIsIn({y:side*2,serve:true},side),false);
  assert.equal(targetIsIn({y:0,serve:true},side),false);
  assert.equal(targetIsIn({y:-side*4.601,serve:true},side),false);
  assert.ok(targetIsIn({y:side*4.6,serve:false},side));
  assert.equal(targetIsIn({y:side*4.601,serve:false},side),false);
 }
});
test('pointer placement preserves short, deep and angled landing spots inside the court',()=>{
 for(const point of [{x:-3,y:-3.5},{x:-9.5,y:3.5},{x:-6,y:0}])assert.deepEqual(pointerTarget(point,false,1),{...point,serve:false});
 assert.deepEqual(pointerTarget({x:100,y:-100},false,1),{x:-2.8,y:-3.95,serve:false});
 assert.deepEqual(pointerTarget({x:-100,y:100},false,1),{x:-9.8,y:3.95,serve:false});
 assert.deepEqual(pointerTarget({x:NaN,y:Infinity},false,1),{x:-7.2,y:0,serve:false});
});
test('pointer serves stay in the diagonal service box on either side',()=>{
 for(const side of [-1,1])for(const point of [{x:-3,y:4},{x:-10,y:-4},{x:20,y:0}]){
  const target=pointerTarget(point,true,side);
  assert.ok(target.x>=-5.2&&target.x<=-3.4);
  assert.ok(targetIsIn(target,side));
  assert.ok(Math.abs(target.y)>=.8&&Math.abs(target.y)<=3.8);
 }
});
test('incoming flight can queue a return without a narrow timing window',()=>{
 const ball={by:1,hit:false,t:.1,wS:1.15};
 assert.ok(canQueueReturn('rally',ball));
 assert.equal(canQueueReturn('rally',{...ball,by:0}),false);
 assert.equal(canQueueReturn('rally',{...ball,hit:true}),false);
 assert.equal(canQueueReturn('rally',{...ball,t:1.2}),false);
 assert.equal(canQueueReturn('point-end',ball),false);
 assert.equal(canQueueReturn('rally',null),false);
});

test('a tap beats proximity within the venue and never carries to a different site',()=>{
  const [near,tapped]=highburyNorthCourts;
  assert.equal(chooseMiniCourt(near)?.court.id,near.id);
  assert.equal(chooseMiniCourt(near,'highbury-fields',tapped.id)?.court.id,tapped.id);
  assert.equal(chooseMiniCourt(near,'spa-fields',tapped.id)?.court.id,138566168);
  assert.equal(chooseMiniCourt(near,'unknown'),null);
});

test('taps in shared Highbury run-off choose the nearer tramline and keep the same view for play',()=>{
 const pick=courtPicker(venues);
 const [a,b]=[30476122,394442292].map(id=>boroughCourts.find(c=>c.id===id)!);
 for(const [near,far] of [[a,b],[b,a]]){
  const side=pick(near.x+.47*(far.x-near.x),near.z+.47*(far.z-near.z))!;
  assert.equal(side.courtId,near.id);
  assert.ok(side.view);
  assert.equal(chooseMiniCourt(far,side.id,side.courtId)?.view,side.view);
 }
});

test('each corner of the map preview stays on the tapped court and matches its game',()=>{
  const pick=courtPicker(venues);
  for(const court of boroughCourts){
    const pitch=chooseMiniCourt(court,undefined,court.id)!;
    const corners=miniCourtCorners(court);
    assert.equal(corners.length,4);
    for(const [i,{x,z}] of corners.entries()){
      assert.equal(pick(x,z)?.courtId,court.id,String(court.id));
      const next=corners[(i+1)%4];
      assert.ok(Math.abs(Math.hypot(x-next.x,z-next.z)-(i%2?pitch.length:pitch.width))<1e-6);
    }
  }
});

test('the inset covers its own lines and leaves every neighbouring tramline clear of grass',()=>{
  for (const court of boroughCourts) {
    const pitch=chooseMiniCourt(court,undefined,court.id)!;
    const {w,d,ow,od}=boroughCourtDimensions(court);
    if(pitch.id==='lewis-street'){
      assert.equal(w,10.97);
      assert.equal(d,23.77);
      assert.ok(Math.abs(ow-18.67)<.01&&Math.abs(od-31.19)<.01);
    }
    const [a,b,c]=rallyCorners(court);
    assert.ok(Math.abs(Math.hypot(b.x-a.x,b.z-a.z)*10-ow)<1e-6);
    assert.ok(Math.abs(Math.hypot(c.x-b.x,c.z-b.z)*10-od)<1e-6);
    const width=pitch.width*10, length=pitch.length*10;
    assert.ok(width>=w*1.14-1e-6 && length>d, String(court.id));
    assert.ok(width*MAP_EDGE<ow && length*MAP_EDGE<od, String(court.id));
    // Project the other court's full doubles rectangle onto both local axes.
    const cos=Math.cos(court.rotation),sin=Math.sin(court.rotation);
    for (const other of boroughCourts) {
      if (court===other) continue;
      const dx=(other.x-court.x)*10, dz=(other.z-court.z)*10;
      const c=Math.abs(Math.cos(other.rotation-court.rotation));
      const s=Math.abs(Math.sin(other.rotation-court.rotation));
      const next=boroughCourtDimensions(other);
      const side=Math.abs(dx*cos-dz*sin)-(width*MAP_EDGE+next.w*c+next.d*s)/2;
      const end=Math.abs(dx*sin+dz*cos)-(length*MAP_EDGE+next.d*c+next.w*s)/2;
      assert.ok(Math.max(side,end)>.7,`${court.id} beside ${other.id}`);
    }
  }
});

test('the game matches the inset corners of every selectable enclosure from either end',()=>{
  const pick=courtPicker(venues);
  const camera=new OrthographicCamera(-300,300,210,-210,.1,2000);
  for(const court of boroughCourts){
    const site=pick(court.x,court.z)!;
    const pitch=chooseMiniCourt(court,site.id,court.id)!;
    assert.equal(pitch.court.id,court.id);
    const aspect=pitch.length/pitch.width;
    assert.ok(aspect>=1&&aspect<=3);
    for(const elevation of new Set([Math.PI/6,miniElevation(pitch)]))for(const sign of [-1,1]){
      const from={x:sign*275,z:sign*475};
      const span=620;
      const {offset,zoom,lift}=miniCamera(pitch,from,span,.5,false,elevation);
      camera.position.copy(offset);
      camera.lookAt(0,0,0);
      camera.zoom=zoom;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const long=new Vector3(Math.sin(court.rotation),0,Math.cos(court.rotation));
      if(long.dot(offset)<0)long.negate();
      const across=new Vector3(-long.z,0,long.x);
      for(const a of [-1,1])for(const b of [-1,1]){
        const v=new Vector3(0,.016,0).addScaledVector(long,a*pitch.length/2).addScaledVector(across,b*pitch.width/2).project(camera);
        assert.ok(Math.abs(v.x*600-span/2*(a*aspect-b)/(aspect+1))<1e-7);
        assert.ok(Math.abs(-v.y*420+lift-span/2*Math.sin(elevation)*(a*aspect+b)/(aspect+1))<1e-7);
      }
    }
  }
});

test('every match and watched rally clears the local building footprints from either approach',()=>{
  const cache=new Map<string,BoroughCell['buildings']>();
  const up=new Vector3(0,1,0);
  for(const court of boroughCourts){
    const pitch=chooseMiniCourt(court,undefined,court.id)!;
    const {x,z,rotation}=court;
    // Full pixel grass edge plus 30 cm facade relief. At 30° even a 90 m
    // building casts less than 17 map units of projection onto the court.
    const half=new Vector3(pitch.width*MAP_EDGE/2+.03,1,pitch.length*MAP_EDGE/2+.03);
    const inset=new Box3(half.clone().negate(),half);
    const walls:{a:Vector3;b:Vector3;height:number;id:string|number}[]=[];
    for(const {url,bounds} of boroughGeography.cells){
      if(x<bounds[0]-20||x>bounds[2]+20||z<bounds[1]-20||z>bounds[3]+20)continue;
      if(!cache.has(url))cache.set(url,JSON.parse(readFileSync(new URL('../../public/'+url,import.meta.url),'utf8')).buildings);
      for(const building of cache.get(url)!){
        const {points,holes=[],id}=building;
        const height=buildingHeight(building.tags,points)+.31; // include the tallest pitched ridge
        const limit=half.length()+height*Math.sqrt(3);
        if(points.every(p=>p[0]<x-limit)||points.every(p=>p[0]>x+limit)||
           points.every(p=>p[1]<z-limit)||points.every(p=>p[1]>z+limit))continue;
        assert.ok(!containsPoint(x,z,points)||holes.some(h=>containsPoint(x,z,h)),String(id));
        for(const ring of [points,...holes]){
          const local=ring.map(([u,v])=>new Vector3(u-x,0,v-z).applyAxisAngle(up,-rotation));
          for(let i=1;i<local.length;i++)walls.push({a:local[i-1],b:local[i],height,id});
        }
      }
    }
    // Project each wall down the sightline. Check both triangles of its
    // swept rectangle so even a sliver at a corner or a courtyard counts.
    const obstruction=(offset:Vector3,area=inset)=>{
      const ray=offset.clone().applyAxisAngle(up,-rotation).setY(0).divideScalar(-offset.y);
      return walls.find(({a,b,height})=>{
        const c=a.clone().addScaledVector(ray,height),d=b.clone().addScaledVector(ray,height);
        return area.intersectsTriangle(new Triangle(a,b,c))||area.intersectsTriangle(new Triangle(b,c,d));
      });
    };
    // The concrete lip extends 14 cm beyond each edge of the fence.
    const {ow,od}=boroughCourtDimensions(court);
    const slab=new Vector3(ow*.05+.014,1,od*.05+.014);
    const atGround=obstruction(up,new Box3(slab.clone().negate(),slab));
    assert.ok(!atGround,`Enclosure ${court.id} enters building ${atGround?.id}`);
    for(const single of [true,false]){
      const hit=obstruction(rallyOffset(pitch.id,single));
      assert.ok(!hit,`Watch ${court.id}, single ${single}, building ${hit?.id}`);
    }
    for(const baseline of [true,false])for(const sign of [1,-1]){
      const from={x:sign*275,z:sign*475};
      const {offset}=miniCamera(pitch,from,330,.5,baseline);
      const hit=obstruction(offset);
      assert.ok(!hit,`Play ${court.id}, baseline ${baseline}, building ${hit?.id}`);
      if(offset.x*from.x+offset.z*from.z<0){
        assert.ok(obstruction(new Vector3(-offset.x,offset.y,-offset.z)),`Unnecessary turn at ${court.id}`);
      }
    }
  }
});

test('Full view frames the near baseline and the far toss in solo and shared play',()=>{
  for(const ratio of [.45,.65,1,1.25,1.6,2,3.6])for(const paired of [true,false]){
    const {distance,rise,angle,half}=fullCourtLens(ratio,paired);
    const camera=new PerspectiveCamera(2*half*180/Math.PI,ratio,.1,180);
    camera.position.set(distance,rise,0);
    camera.lookAt(distance-Math.cos(angle),rise-Math.sin(angle),0);
    camera.updateMatrixWorld();
    for(const [x,h] of [[13.3,0],[12.65,2.2],[-12.2,3.5],[-11,0]])for(const z of [-6.12,6.12]){
      const v=new Vector3(x,h,z).project(camera);
      assert.ok(Math.abs(v.x)<1 && Math.abs(v.y)<=1+1e-8);
    }
    if(ratio>=1.5){
      const corner=new Vector3(11,0,5.68).project(camera);
      assert.ok(Math.abs(corner.x)<.75 && Math.abs(corner.y)<.72);
    }
  }
});

test('Both cameras keep a smaller visible ball through changes in depth and viewport size',()=>{
  for(const full of [false,true])for(const ppm of [18,25,42,55,85,120,200]){
    const diameter=matchBallRadius(ppm,full)*2*ppm;
    assert.ok(diameter>=5-1e-8 && diameter<=(full?9.6:7)+1e-8);
  }
  assert.ok(matchBallRadius(85,true)<.05);
  assert.ok(matchBallRadius(32,false)<.1);
  assert.ok(matchBallRadius(10,false)<=.155);
});

const {newMatch, server, pointCall, pointLabels, scoreColumns, inTieBreak, pressure, award, shots, collectionPlan, matchConditions, shotWeather, hitsMatchNet} =
  await import(new URL('../../public/games/tie-break/match.js',import.meta.url).href);

test('point and replay calls distinguish the scorer from the player who missed',()=>{
  const match=newMatch('set',0);
  for(const result of ['point','point','point','game']){
    assert.equal(pointCall(award(match,1,'missed',0),1,'missed'),'Rival wins the '+result+' · You missed');
  }
  assert.deepEqual(match.games,[0,1]);
  assert.equal(pointCall('Point',0,'net'),'You win the point · Rival hit the net');
  assert.equal(pointCall('Point',1,'out'),'Rival wins the point · You hit it out');
  const names=['P1','P2'];
  assert.equal(pointCall('Set',1,'double fault',names),'P2 wins the set · P1 double-faulted');
  assert.equal(pointCall('Game',0,'ace',names),'P1 wins the game · Ace');
  assert.equal(pointCall('Point',1,'winner',names),'P2 wins the point');
});

test('evening play follows the individual map court and indoor play is sheltered',()=>{
  for(const court of boroughCourts){
    assert.equal(matchConditions('local',court.lit,'lights'),court.lit?'lights':'clear');
  }
  assert.equal(matchConditions('centre',true,'lights'),'clear');
  for(const kind of ['cloud','breeze','rain','delay','lights']){
    assert.equal(matchConditions('indoor',true,kind),'indoor');
    assert.equal(matchConditions('local',true,kind),kind);
  }
  assert.equal(matchConditions('local',true,'indoor'),'clear');
});

test('a low shot clears the centre strap but catches the higher tape near the posts',()=>{
  assert.equal(hitsMatchNet(0,1.06),false);
  for(const side of [-1,1]){
    assert.equal(hitsMatchNet(side*4.5,1.06),true);
    assert.equal(hitsMatchNet(side*5.8,1.2),false);
    assert.equal(hitsMatchNet(side*6.3,.6),false);
  }
});

test('the game net hangs level at the court and meets the collision tape across both halves',()=>{
  const net=createMatchNet();
  try{
    const p=net.getAttribute('position'),uv=net.getAttribute('uv');
    assert.equal(p.count,6);
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i);
      assert.equal(y,uv.getY(i),'the weave spacing follows the height above the ground');
      if(i>=3)assert.ok(Math.abs(y-.012)<1e-6);
      else{
        const top=y+matchTape.depth/2;
        assert.ok(hitsMatchNet(x,top+.046));
        assert.ok(!hitsMatchNet(x,top+.048));
      }
    }
  }finally{net.dispose()}
});

test('crosswind agrees with predicted landing, favours lobs and stays mild on serve',()=>{
  for(const t of [.7,1,1.6,2.3])for(const serve of [true,false]){
    const {acceleration,drift}=shotWeather('breeze',t,serve);
    assert.ok(drift<0 && Math.abs(drift)<=(serve?.1:.45));
    assert.ok(Math.abs(.5*acceleration*t*t-drift)<1e-9);
  }
  assert.ok(shotWeather('breeze',1.6,false).drift<shotWeather('breeze',1,false).drift);
  assert.ok(shotWeather('rain',1,false).bounce<1);
  for(const kind of ['indoor','clear','cloud','lights'])assert.deepEqual(shotWeather(kind,1,false),{drift:0,acceleration:0,bounce:1});
});
const {stick,assignPads} = await import(new URL('../../public/games/tie-break/gamepad.js',import.meta.url).href);

test('controller aim ignores drift, respects diagonals and lets the D-pad take over',()=>{
  const pad={axes:[.13,-.08],buttons:Array.from({length:16},()=>({pressed:false}))};
  assert.deepEqual(stick(pad),[0,0]);
  pad.axes=[1,-1];
  const [x,y]=stick(pad);
  assert.ok(Math.abs(Math.hypot(x,y)-1)<1e-10 && x>0 && y===-x);
  pad.buttons[14].pressed=true;
  assert.deepEqual(stick(pad),[-.55,0]);
  pad.buttons[13].pressed=true;
  assert.deepEqual(stick(pad),[-.55,.55]);
});

test('a single runner on the correct side retrieves the real ball and resets after a skip',()=>{
  const frame=new Matrix4().makeRotationY(-Math.PI/2);
  const stations=new Set();
  for(const end of [-1,1])for(const x of [.02,9.75])for(const side of [-1,1]){
    const plan=collectionPlan({x:end*x,y:side*4.5,vx:end*19,vy:side*9});
    assert.equal(plan.end,end);
    assert.equal(plan.net,x<1);
    assert.equal(plan.side,plan.net?-end:side);
    assert.ok(Math.abs(plan.y)<=7.6 && plan.x*end>=.94 && plan.x*end<=13.8);
    stations.add([plan.end,plan.side,plan.net].join('/'));
    const body=new Object3D(),uniform=new Object3D(),head=new Object3D(),ball=new Object3D();
    body.position.set(plan.side*(plan.net?6.84:5.2),0,-end*(plan.net ? .62 : 14.8));
    body.scale.setScalar(1.33);
    const home=body.position.clone();
    const update=ballRunner(body,uniform,head,frame,(parent,_key,a,b,c,w=1,h=1,d=1)=>{
      const part=new Object3D();
      part.position.set(a,b,c);
      part.scale.set(w,h,d);
      parent.add(part);
      return part;
    },!plan.net);
    const pickup={from:new Vector3(side*4.5,1,-end*x),to:new Vector3(plan.y,.12,-plan.x)};
    update(0,ball,.195,pickup);
    assert.ok(ball.position.distanceTo(new Vector3(end*x,1,side*4.5))<1e-8);
    update(2.15,ball,.195,pickup);
    const stop=new Vector3(plan.x,.12,plan.y);
    assert.ok(ball.position.distanceTo(stop)<1e-8);
    assert.equal(uniform.scale.x,0);
    update(2.17,ball,.195,pickup);
    assert.ok(ball.position.distanceTo(stop)<.12);
    update(3,ball,.195,pickup);
    assert.ok(ball.position.y>.35);
    update(-1,ball,.195);
    assert.deepEqual(body.position,home);
    assert.equal(uniform.scale.x,1);
    assert.equal(head.position.y,plan.net ? .617 : .891);
  }
  assert.equal(stations.size,6);
});
function playGame(m: ReturnType<typeof newMatch>, winner:number) {
  for(let i=0;i<4;i++)award(m,winner,'winner',0);
}

test('Match centre separates points from games and keeps the final score after the counters reset',()=>{
  const m=newMatch('set',0);
  award(m,0,'ace',0);
  assert.deepEqual(scoreColumns(m),[['Games',[0,0]],['Points',['15','0']]]);
  for(const i of [1,0,1,0,1,0])award(m,i,'winner',0);
  assert.deepEqual(scoreColumns(m),[['Games',[0,0]],['Points',['Ad','40']]]);
  award(m,0,'winner',0);
  for(let i=0;i<5;i++)playGame(m,0);
  assert.deepEqual(scoreColumns(m),[['Games',[6,0]]]);
});

test('deuce, advantage, break points and second serves keep the server until a game ends',()=>{
  const m=newMatch('set',0);
  for(const i of [0,1,1,0,0,1])award(m,i,'winner',0);
  assert.equal(pressure(m),'Deuce');
  for(let n=0;n<4;n++){
    award(m,1,'double fault',2);
    assert.deepEqual(pointLabels(m),['40','Ad']);
    assert.equal(pressure(m),'Break point · Rival');
    assert.equal(server(m),0);
    award(m,0,'ace',1);
    assert.equal(pressure(m),'Deuce');
  }
  assert.deepEqual(m.stats.aces,[4,0]);
  assert.deepEqual(m.stats.doubleFaults,[4,0]);
  assert.deepEqual(m.stats.servicePoints,[14,0]);
  assert.deepEqual(m.stats.firstServes,[6,0]);
  award(m,1,'winner',0);
  assert.equal(award(m,1,'winner',0),'Game');
  assert.deepEqual(m.games,[0,1]);
  assert.equal(server(m),1);
  assert.deepEqual(pointLabels(m),['0','0']);
});

test('6–6 tie-break serve rotation, extended tie-break and three-set decider',()=>{
  const m=newMatch('three',0);
  for(let i=0;i<12;i++)playGame(m,i%2);
  assert.ok(inTieBreak(m));
  for(let i=0;i<16;i++){
    assert.equal(server(m),[0,1,1,0][i%4]);
    award(m,i%2,'winner',0);
  }
  award(m,0,'winner',0);
  assert.equal(pressure(m),'Set point · You');
  assert.deepEqual(scoreColumns(m),[['1',[6,6]],['TB',['9','8']]]);
  assert.equal(award(m,0,'winner',0),'Set');
  assert.deepEqual(scoreColumns(m),[['1',[7,6]],['2',[0,0]],['Points',['0','0']]]);
  assert.equal(server(m),1);
  assert.ok(!inTieBreak(m));
  for(let i=0;i<6;i++)playGame(m,1);
  assert.equal(m.winner,null);
  for(let i=0;i<10;i++)playGame(m,i%2);
  playGame(m,0);
  for(let i=0;i<3;i++)award(m,0,'winner',0);
  assert.equal(pressure(m),'Match point · You');
  assert.equal(award(m,0,'winner',0),'Match');
  assert.equal(m.winner,0);
  assert.deepEqual(m.sets,[[7,6],[0,6],[7,5]]);
  assert.deepEqual(scoreColumns(m),[['1',[7,6]],['2',[0,6]],['3',[7,5]]]);
  const over=structuredClone(m);
  award(m,1,'winner',0);
  assert.deepEqual(m,over);
});

test('best of five continues after two sets won and awards a deciding set only once',()=>{
  const m=newMatch('five',0);
  for(const i of [1,0,0,1,1]){
    assert.equal(m.winner,null);
    for(let game=0;game<6;game++)playGame(m,i);
  }
  assert.equal(m.winner,1);
  assert.deepEqual(m.sets,[[0,6],[6,0],[6,0],[0,6],[0,6]]);
  const straight=newMatch('five',1);
  for(let i=0;i<18;i++)playGame(straight,0);
  assert.equal(straight.winner,0);
  assert.equal(straight.sets.length,3);
});

test('single set ends at six by two and quick mode still plays a standalone tie-break',()=>{
  const m=newMatch('set',1);
  for(const i of [0,1,0,1,0,1,0,1,0,0])playGame(m,i);
  assert.equal(m.winner,0);
  assert.deepEqual(m.sets,[[6,4]]);
  const quick=newMatch('tie-break',1);
  for(let i=0;i<12;i++)award(quick,i%2,'winner',0);
  award(quick,1,'winner',0);
  assert.equal(quick.winner,null);
  award(quick,1,'winner',0);
  assert.equal(quick.winner,1);
  assert.deepEqual(quick.points,[6,8]);
  assert.deepEqual(scoreColumns(quick),[['Points',[6,8]]]);
  assert.ok(shots.slice.bounce<shots.drive.bounce && shots.topspin.bounce>shots.drive.bounce);
  assert.ok(shots.lob.time>shots.topspin.time && shots.drop.carry<shots.slice.carry);
});

test('portrait play fits the mapped court across the screen from either end',()=>{
  const camera=new OrthographicCamera(-200,200,310,-310,.1,2000);
  for(const court of boroughCourts){
    const pitch=chooseMiniCourt(court,undefined,court.id)!;
    for(const sign of [-1,1]){
      const from={x:sign*275,z:sign*475};
      const {offset,zoom,lift}=miniCamera(pitch,from,330,.5,true);
      const elevation=miniElevation(pitch,true);
      camera.position.copy(offset);
      camera.lookAt(0,0,0);
      camera.zoom=zoom;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      for(const {x,z} of miniCourtCorners(court)){
        const v=new Vector3(x-court.x,.016,z-court.z).project(camera);
        assert.ok(Math.abs(Math.abs(v.x*400)-165)<1e-7);
        assert.ok(Math.abs(Math.abs(-v.y*620+lift)-165*pitch.length/pitch.width*Math.sin(elevation))<1e-7);
      }
    }
  }
});

const {movePlayer,inReach,forehandSide,recoveryPace,receivingStance,assistedReturn,prepareReturn}=await import(new URL('../../public/games/tie-break/footwork.js',import.meta.url).href);

test('a moving receiver turns early for a crossing shot without extending live reach',()=>{
  for(const end of [-1,1])for(const side of [-1,1]){
    let first=Infinity,contact=Infinity;
    for(let tick=0;tick<65;tick++){
      const t=tick/150;
      const player=Object.freeze({x:end*9.4,y:side*(3.75-7.3*t),vx:0,vy:-side*7.3});
      const ball=Object.freeze({t,kind:'rally',landed:true,x:end*(5.9+9*t),y:0,z:.22+4.1*t-7*t*t,vx:end*9,vy:0,vz:4.1-14*t});
      const preview=prepareReturn(player,ball,end,14,.22);
      if(preview){
        first=Math.min(first,t);
        assert.ok(Math.abs(preview.at-49/150)<1e-8);
      }
      if(inReach(player,ball,end)){
        contact=t;
        assert.equal(preview.at,t);
        break;
      }
      if(!tick){
        assert.equal(prepareReturn({...player,vy:0},ball,end,14,.22),undefined);
        assert.equal(prepareReturn({...player,vy:-player.vy},ball,end,14,.22),undefined);
      }
    }
    assert.equal(contact,49/150);
    assert.ok(contact-first>.28,'make room for a backswing before live contact');
  }
});

test('manual preparation anticipates high volleys on either side and waits for a service bounce',()=>{
  for(const end of [-1,1]){
    const p={x:end*5,y:0};
    const b=Object.freeze({x:end*2,y:0,z:2.2,vx:end*12,vy:0,vz:-.6,acceleration:0,t:.5,T:1,kind:'rally',landed:false});
    const overhead=prepareReturn(p,b,end,14,.22);
    assert.ok(overhead.volley && overhead.z>1.75 && overhead.at>b.t);
    assert.equal(inReach(p,b,end),false);
    assert.equal(inReach(p,overhead,end),true);
    assert.equal(prepareReturn(p,{...b,kind:'serve'},end,14,.22),undefined);
    assert.equal(prepareReturn({...p,y:3},b,end,14,.22),undefined);
    const serve={...b,kind:'serve',T:.68,vz:-4,land:{x:end*4.16,y:0},v2x:end*7,v2y:0,rebound:.62};
    const ground=prepareReturn(p,serve,end,14,.22);
    assert.ok(ground.at>serve.T && !ground.volley && ground.landed && ground.z>.31);
    assert.equal(inReach(p,ground,end),true);
  }
});

test('a queued return waits for the last recovery step without extending reach or time',()=>{
  const ball={x:8,y:4,z:.48,landed:true,meet:{at:.85},t:.85,wE:1.03};
  const player={x:8.72,y:2.67,tx:8.72,ty:3.06};
  assert.equal(assistedReturn(player,ball,true),'wait');
  player.y+=.06;
  assert.equal(assistedReturn(player,{...ball,t:.86},true),'hit');
  assert.equal(assistedReturn(player,{...ball,t:.86},false),'wait');
  assert.equal(assistedReturn(player,{...ball,t:.84},true),'wait');
  assert.equal(assistedReturn(player,{...ball,t:1.04},true),'miss');
});

test('a missed volley passes the player before the bounce can decide the point',()=>{
  const ball={x:2.8,y:3.8,z:2,volley:true,landed:false,meet:{at:.76},t:.76,wE:.76};
  const player={x:3.62,y:3.24,tx:3.62,ty:3.24};
  assert.equal(assistedReturn(player,ball,true),'hit');
  assert.equal(assistedReturn(player,ball,false),'passed');
  assert.equal(assistedReturn({...player,y:0},ball,true),'passed');
});

test('changing ends or changing hands reverses the toss and the preferred wing',()=>{
  for(const end of [1,-1]){
    assert.equal(forehandSide({hand:'left'},end),end);
    assert.equal(forehandSide({hand:'right'},end),-end);
  }
});

test('both players leave room on the incoming side and take volleys farther in front',()=>{
  for(const end of [1,-1])for(const side of [-1,1]){
    const ball={x:end*5,y:side*3,z:1.1,landed:true};
    const player={y:0,hand:end===1?'left':'right'};
    const ground=receivingStance(player,ball,end,false);
    const net=receivingStance(player,ball,end,true);
    // Opposite hands at opposite ends put both forehands on the same sideline.
    assert.ok(Math.abs(ball.y-ground.ty-side*(side===1?.94:.84))<1e-8);
    const body=receivingStance({...player,y:ball.y},ball,end,false);
    assert.ok(body.ty<ball.y,'move off a body ball onto the forehand');
    for(const {tx,ty} of [ground,net]){
      assert.ok((tx-ball.x)*end>0 && (ball.y-ty)*side>.5);
      assert.ok(inReach({x:tx,y:ty},ball,end));
    }
    assert.ok((net.tx-ground.tx)*end>0);
    assert.ok(Math.abs(net.ty-ball.y)<Math.abs(ground.ty-ball.y));
  }
});

test('the Blender grip clears the curled fingers and supports both hand positions',()=>{
  const hand=createRallyHand(),kit=createRallyKit(true);
  try{
    const fingers=hand.getAttribute('position'),shaft=kit.racket.getAttribute('position');
    const scale=.82,gripRadius=.019*scale;
    for(let i=0;i<fingers.count;i++){
      const radius=Math.hypot(fingers.getX(i),fingers.getZ(i));
      assert.ok(radius>gripRadius-.0025,'limit overlap with the wrapped handle');
    }
    hand.computeBoundingBox();
    const {min,max}=hand.boundingBox!;
    assert.ok(max.y<.089*scale+min.y,'room for the second fist on a drive');
    const guideEnd=.139+max.y/scale;
    for(let i=0;i<shaft.count;i++){
      if(shaft.getX(i)<0 || shaft.getX(i)>guideEnd)continue;
      assert.ok(Math.hypot(shaft.getY(i),shaft.getZ(i))<.024,'delay the fork until the guide fingers clear it');
    }
  }finally{
    hand.dispose();
    Object.values(kit).forEach(g=>g.dispose());
  }
});

test('the grip follows the handle without snapping when the elbow crosses its axis',()=>{
  const hand=new Object3D(), axis=new Vector3(0,1,0);
  const geometry=createRallyHand();
  geometry.computeBoundingBox();
  const bounds=geometry.boundingBox!;
  assert.ok(bounds.min.y>-.08*.82 && bounds.max.y<.135*.82,'fingers fit between butt and finishing tape');
  geometry.dispose();
  for(const dx of [1,.01,0,-.01,-1]){
    const before=hand.quaternion.clone();
    orientRallyGrip(hand,axis,new Vector3(dx,1,0).normalize(),1/60);
    assert.ok(before.angleTo(hand.quaternion)<.41);
    assert.ok(new Vector3(0,1,0).applyQuaternion(hand.quaternion).distanceTo(axis)<1e-7);
  }
  const overhead=new Vector3(.1,1,.12).normalize();
  orientRallyGrip(hand,overhead,overhead,1/60);
  assert.ok(new Vector3(0,1,0).applyQuaternion(hand.quaternion).distanceTo(overhead)<1e-7);
});

test('the serving hand holds one bevel as the forearm passes through the racquet axis',()=>{
  const frame=new Object3D(), hand=new Object3D();
  for(const angle of [1.18,1.44,1.58]){
    frame.rotation.set(.19,.22,angle);
    const shaft=new Vector3(1,0,0).applyQuaternion(frame.quaternion);
    for(const offset of [-.1,0,.1]){
      const elbow=new Vector3(-1,offset,.01).normalize().applyQuaternion(frame.quaternion);
      assert.deepEqual(serveGrip(elbow.clone(),frame.quaternion,0),elbow);
      orientRallyGrip(hand,shaft,serveGrip(elbow,frame.quaternion,1));
      const heel=new Vector3(1,0,0).applyQuaternion(hand.quaternion).applyQuaternion(frame.quaternion.clone().invert());
      assert.ok(heel.y<-.7 && heel.z<-.7);
    }
  }
});

test('the serving hand unwinds progressively as the racquet returns to ready',()=>{
  const frame=new Object3D();
  // A quarter turn from the contact bevel back to the relaxed wrist.
  const contact=new Vector3(0,-Math.SQRT1_2,-Math.SQRT1_2);
  const ready=new Vector3(0,-Math.SQRT1_2,Math.SQRT1_2);
  for(const style of ['drive','slice','topspin'])for(const fps of [30,60,120]){
    let previous=contact;
    for(let i=0;i<=Math.ceil(.325*fps);i++){
      const {weight}=strokeTiming(.35+2*i/fps,style,true);
      const hand=serveGrip(ready.clone(),frame.quaternion,0,weight);
      assert.ok(hand.angleTo(ready)<=previous.angleTo(ready)+1e-7);
      assert.ok(hand.angleTo(previous)*fps<16,'avoid a sudden turn late in the release');
      if(i/fps<=.09)assert.ok(hand.distanceTo(contact)<1e-7);
      previous=hand;
    }
    assert.ok(previous.distanceTo(ready)<1e-7);
  }
});

test('the smash grip follows the racquet through contact as the forearm crosses the shaft',()=>{
  for(const fps of [30,60,120]){
    const frame=new Object3D(),hand=new Object3D();
    for(let tick=-Math.round(.15*fps);tick<=.1*fps;tick++){
      const t=tick/fps;
      const prepare=t<0?returnPreparation(-t,.15,0):0;
      const {weight,through}=strokeTiming(t<0?-1:.35+2*t,'smash',false);
      const angle=racquetArc(1,0,'smash',false,through);
      frame.rotation.set(0,0,angle);
      frame.rotateX(.93*through);
      const shaft=new Vector3(1,0,0).applyQuaternion(frame.quaternion);
      const arm=new Vector3(-1,2*t,.01).normalize().applyQuaternion(frame.quaternion);
      orientRallyGrip(hand,shaft,serveGrip(arm,frame.quaternion,Math.max(prepare,weight)),1/fps);
      if(t<-.06)continue;
      const heel=new Vector3(1,0,0).applyQuaternion(hand.quaternion).applyQuaternion(frame.quaternion.clone().invert());
      assert.ok(heel.distanceTo(new Vector3(0,-Math.SQRT1_2,-Math.SQRT1_2))<1e-7);
    }
  }
});

test('single-handed shots hold their bevel as the elbow and frame turn',()=>{
  for(const style of ['drive','topspin','slice','drop','volley','lob']){
    const frame=new Object3D(),hand=new Object3D();
    for(const spin of [-.25,0,.25,.5]){
      frame.rotation.set(spin,.1,spin);
      const axis=new Vector3(1,0,0).applyQuaternion(frame.quaternion);
      const elbow=new Vector3(.3,spin,-.4).normalize();
      assert.deepEqual(singleGrip(elbow.clone(),frame.quaternion,style,0),elbow);
      orientRallyGrip(hand,axis,singleGrip(elbow,frame.quaternion,style,.85));
      const heel=new Vector3(1,0,0).applyQuaternion(hand.quaternion).applyQuaternion(frame.quaternion.clone().invert());
      const open=style==='slice'||style==='lob'||style==='drop'||style==='volley';
      assert.ok(heel.distanceTo(new Vector3(0,open?0:-1,-1).normalize())<1e-7);
    }
  }
});

test('the elbow stays on its arc as the hand reverses, freezes and starts a new replay',()=>{
  const arm=new Vector3(0,0,1);
  for(const side of [-1,1])for(const fps of [30,60,120]){
    const pole=new Vector3(side,0,0);
    for(let i=0;i<fps*.3;i++){
      const prior=pole.clone();
      elbowBend(pole,arm,new Vector3(i?-side:0,0,1),1/fps);
      assert.ok(prior.angleTo(pole)<=16/fps+1e-8);
      assert.ok(Math.abs(pole.length()-1)<1e-8 && Math.abs(pole.dot(arm))<1e-8);
    }
    const stopped=pole.clone();
    assert.ok(stopped.x*side<-.99);
    elbowBend(pole,arm,new Vector3(side,0,0),0);
    assert.ok(stopped.distanceTo(pole)<1e-8);
    elbowBend(pole,arm,new Vector3(side,0,0));
    assert.ok(pole.x*side>.99);
  }
});

test('the serving wrist drops behind the shoulder on the hitting side before extending',()=>{
  const shoulder=new Vector3(.18,.71,-.15),contact=new Vector3(.07,1.52,.19);
  const raised=serveWrist(contact.clone(),shoulder,1,0,0);
  const loaded=serveWrist(contact.clone(),shoulder,1,1,0);
  assert.ok(raised.z>shoulder.z && loaded.z<shoulder.z);
  assert.ok(loaded.y>shoulder.y && loaded.distanceTo(shoulder)<.428);
  for(const at of [.22,.515,.55,.62]){
    for(let i=0;i<=60;i++){
      const rise=serveRise(i/60*at,at);
      const wrist=serveWrist(contact.clone(),shoulder,1,1,rise);
      assert.ok(wrist.x>0,'do not pull the wrist across the face');
      if(i===60)assert.ok(wrist.distanceTo(contact)<1e-8);
    }
  }
});

test('the two hands hold opposing bevels as the backhand rises and roll freely on release',()=>{
  const frame=new Object3D();
  for(const angle of [0,.4,1.02]){
    frame.rotation.set(.22,-.19,Math.PI-angle);
    const axis=new Vector3(1,0,0).applyQuaternion(frame.quaternion);
    const [lower,upper]=[1,-1].map(side=>{
      const hand=new Object3D(), elbow=new Vector3(.3,-.6,-.2).normalize();
      assert.deepEqual(backhandGrip(elbow.clone(),frame.quaternion,side,0),elbow);
      orientRallyGrip(hand,axis,backhandGrip(elbow,frame.quaternion,side,1));
      assert.ok(new Vector3(0,1,0).applyQuaternion(hand.quaternion).distanceTo(axis)<1e-7);
      return new Vector3(1,0,0).applyQuaternion(hand.quaternion);
    });
    assert.ok(lower.dot(upper)<-.8);
    // The bevels oppose each other without turning the heel of the
    // lower hand away from its wrist through the face of the strings.
    const face=new Vector3(0,0,1).applyQuaternion(frame.quaternion);
    assert.ok(lower.dot(face)<0 && upper.dot(face)<0);
  }
});

test('the grip holds its roll on repeated replay frames and aligns immediately on a fresh pose',()=>{
  const hand=new Object3D(), axis=new Vector3(0,1,0), elbow=new Vector3(0,0,1);
  const wrist=()=>new Vector3(1,0,0).applyQuaternion(hand.quaternion);
  orientRallyGrip(hand,axis,elbow);
  assert.ok(wrist().distanceTo(elbow)<1e-7);
  elbow.set(1,0,0);
  orientRallyGrip(hand,axis,elbow,1/150);
  const moving=hand.quaternion.clone();
  assert.ok(wrist().distanceTo(elbow)>1);
  orientRallyGrip(hand,axis,elbow,0);
  assert.ok(moving.angleTo(hand.quaternion)<1e-7);
  orientRallyGrip(hand,axis,elbow,undefined);
  assert.ok(wrist().distanceTo(elbow)<1e-7);
});

test('a disconnected gamepad leaves the other end assigned, even with sparse browser indices',()=>{
  const start=assignPads([1,3],[null,null],false);
  assert.deepEqual(start,[1,3]);
  assert.deepEqual(assignPads([3,1],start,true),start);
  const missing=assignPads([3],start,true);
  assert.deepEqual(missing,[null,3]);
  assert.deepEqual(assignPads([3,4],missing,true),[4,3]);
  assert.deepEqual(assignPads([1],start,true),[1,null]);
  assert.deepEqual(assignPads([3],missing,false),[3,null]);
  assert.deepEqual(assignPads([],start,true),[null,null]);
});

test('both ends use the same screen directions but only reach their own half of the court',()=>{
  for(const end of [1,-1]){
    const p={x:end*11.4,y:end*1.6,vx:0,vy:0,moved:0};
    for(let i=0;i<90;i++)movePlayer(p,1,0,true,false,end,1/120,end);
    assert.equal(p.x,end*11.4);
    assert.ok(p.y<end*1.6 && p.y*end>=.5);
    for(let i=0;i<240;i++)movePlayer(p,0,-end,true,true,0,1/120,end);
    assert.equal(p.x,end*1.1);
    const b={x:end*.6,y:p.y,z:1.4,kind:'serve',landed:false};
    assert.equal(inReach(p,b,end),false);
    assert.equal(inReach(p,{...b,landed:true},end),true);
    assert.equal(inReach(p,{...b,kind:'rally'},end),true);
    assert.equal(inReach(p,{...b,kind:'rally',x:-b.x},end),false);
    assert.equal(inReach(p,{...b,kind:'rally',z:2.7},end),false);
    for(let i=0;i<240;i++)movePlayer(p,0,end,true,true,0,1/120,end);
    assert.equal(p.x,end*12.55);
  }
});

test('two-player tie-break pressure, server changes and winners use the correct side',()=>{
  const m=newMatch('tie-break',0);
  const servers=[];
  for(let i=0;i<6;i++){
    servers.push(server(m));
    award(m,1,'winner',0);
  }
  assert.deepEqual(servers,[0,1,1,0,0,1]);
  assert.equal(pressure(m,['P1','P2']),'Match point · P2');
  assert.equal(award(m,1,'ace',0),'Match');
  assert.equal(m.winner,1);
  assert.deepEqual(m.stats.aces,[0,1]);
  assert.deepEqual(m.stats.winners,[0,6]);
  assert.ok(shots.smash.time<shots.volley.time);
});

test('manual movement is camera relative, bounded, and independent of the aiming stick',()=>{
  const pad={axes:[1,0,0,-1],buttons:[]};
  assert.deepEqual(stick(pad),[1,0]);
  assert.deepEqual(stick(pad,2),[0,-1]);
  const p={x:11.4,y:1.6,vx:0,vy:0,moved:0};
  function run(right:number,down:number,side=0,baseline=true,sprint=false){
    for(let i=0;i<120;i++)movePlayer(p,right,down,baseline,sprint,side,1/120);
  }
  run(0,0);
  assert.equal(p.x,11.4);
  run(1,-1,1);
  assert.equal(p.x,11.4,'stay behind baseline until the toss');
  assert.equal(p.y,.5,'respect serving half');
  run(1,-1);
  assert.ok(Math.abs(p.moved-7.3)<.001,'diagonal input cannot accelerate the player');
  assert.ok(p.y<0&&p.x<8);
  run(1,-1,0,true,true);
  assert.equal(p.x,1.1);
  assert.equal(p.y,-6.1);
  run(0,0);
  assert.equal(p.moved,0);
  run(0,1,0,false,true);
  assert.ok(p.moved>9&&p.y>0&&p.x>7,'screen down follows the diagonal map camera');
});

test('manual runs follow the screen at both ends of an angled court without changing pace',()=>{
  for(const camera of [{x:1.104,y:.837,elevation:Math.PI/6},{x:1,y:1,elevation:Math.PI/6},{x:1.2,y:.78,elevation:1.2}]){
    for(const end of [-1,1])for(const sprint of [true,false])for(const [right,down] of [[0,-1],[1,0],[-.3,.4],[1,-1]]){
      const p={x:end*7,y:0,vx:0,vy:0,moved:0};
      for(let tick=0;tick<60;tick++)movePlayer(p,right,down,false,sprint,0,1/150,end,camera);
      const dx=(p.x-end*7)*camera.x,dy=p.y*camera.y;
      const screenX=dx-dy,screenY=(dx+dy)*Math.sin(camera.elevation);
      assert.ok(screenX*right+screenY*down>0 && Math.abs(screenX*down-screenY*right)<1e-10);
      assert.ok(Math.abs(p.moved-(sprint?9.8:7.3)*Math.min(1,Math.hypot(right,down)))<1e-10);
    }
  }
});

test('the angled court correction leaves baseline views and pre-serve steps alone',()=>{
  const camera={x:1.104,y:.837,elevation:Math.PI/6};
  for(const end of [-1,1])for(const baseline of [true,false])for(const side of baseline?[0,end]:[end]){
    const original={x:end*11.4,y:end*1.6,vx:0,vy:0,moved:0},projected={...original};
    for(let tick=0;tick<30;tick++){
      movePlayer(original,.3,.4,baseline,false,side,1/150,end);
      movePlayer(projected,.3,.4,baseline,false,side,1/150,end,camera);
    }
    assert.deepEqual(projected,original);
  }
});

test('manual contact must reach the live ball and respect the service bounce',()=>{
  const player={x:4,y:-.5};
  const ball={x:3,y:0,z:1.3,kind:'serve',landed:false};
  assert.equal(inReach(player,ball),false);
  assert.equal(inReach(player,{...ball,landed:true}),true);
  const volley={...ball,kind:'drive'};
  assert.equal(inReach(player,volley),true);
  for(const missed of [{z:2.8},{y:2},{x:4.6},{x:-1},{z:.22}])
    assert.equal(inReach(player,{...volley,...missed}),false);
  assert.equal(inReach({x:11,y:0},{...volley,x:10.7}),false,'let a long drive pass');
});

test('planted feet hold their court positions through a chase, brake and recovery',()=>{
  for(const fps of [30,60,120])for(const [vx,vz] of [[6,0],[-8.6,0],[0,6],[2,-2],[4,4]]){
    const update=createSteps(),previous=[new Vector3(),new Vector3()];
    const locked=[0,0],lifted=[0,0];
    let x=0,z=0;
    for(let frame=0;frame<=fps*2;frame++){
      const time=frame/fps, step=Math.max(0,Math.min(1,(1.3-time)*5))/(fps*1.565);
      x+=vx*step;z+=vz*step;
      const {feet}=update(time,x,z,0,time>=1.3 && time<1.55);
      for(const [i,foot] of feet.entries()){
        const pos=new Vector3(x+foot.x,foot.lift,z+foot.z);
        if(foot.lift>.025)lifted[i]++;
        if(frame && foot.lift<1e-8 && previous[i].y<1e-8){
          assert.ok(previous[i].distanceTo(pos)<1e-6,'no sliding on the tread');
          if(frame<fps)locked[i]++;
        }
        previous[i].copy(pos);
      }
      if(frame===2*fps)assert.ok(feet.every(f=>f.lift<1e-8 && f.side*f.x>.12));
    }
    assert.ok([...lifted,...locked].every(n=>n>0),'both shoes lift and support the player');
    const frozen=JSON.stringify(update(2,x,z,0,false));
    assert.equal(JSON.stringify(update(2,x,z,0,false)),frozen);
    const reset=update(0,12,-3,.085,false);
    assert.ok(reset.feet.every(f=>!f.lift && f.z===-f.side*.085));
  }
});

test('a sprint reversal redirects the recovering shoe without jumping across the stance',()=>{
  for(const fps of [30,60,120]){
    const update=createSteps();
    let previous=update(0,0,0,0,false).feet.map(f=>({...f})),x=0;
    for(let frame=1;frame<=fps;frame++){
      const t=frame/fps;
      x+=(t<.39||t>=.78?1:-1)*6.25/fps;
      const {feet}=update(t,x,0,0,false);
      for(const [i,f] of feet.entries()){
        const old=previous[i];
        assert.ok(Math.hypot(f.x-old.x,f.z-old.z)*fps<9,'no jump when the target changes ends');
        assert.ok(Math.abs(f.yaw-old.yaw)*fps<18,'turn the toes over several frames');
        assert.ok(Math.hypot(f.x-.07*f.side,f.z)<.4,'stay inside leg reach');
      }
      previous=feet.map(f=>({...f}));
    }
  }
});

test('a change of direction keeps the trailing shoe clear of the push-off foot',()=>{
  for(const fps of [30,60,120])for(const stick of [.2,.45,1])for(const side of [-1,1]){
    // Reverse at different points in the stride, with the actual acceleration
    // through the turn rather than an instant switch from left to right.
    for(const reverse of [38,47,60,71,75,77]){
      const step=createSteps(),player={x:9,y:0,vx:0,vy:0,moved:0};
      let tick=0;
      for(let frame=0;frame<=fps;frame++){
        while(tick<Math.floor(frame*150/fps)){
          movePlayer(player,stick*(tick<reverse?side:-side),0,true,true,0,1/150);
          tick++;
        }
        const {feet:[a,b]}=step(tick/150,player.y/1.565,0,0,false);
        assert.ok(Math.hypot(a.x-b.x,a.z-b.z,a.lift-b.lift)>.095,'keep separate ankle tracks');
        for(const foot of [a,b])assert.ok(Math.hypot(foot.x-.07*foot.side,foot.z)<.4,'release before overextending');
      }
    }
  }
});

test('small weight shifts stay grounded and a moving plant takes short adjustment steps',()=>{
  for(const side of [-1,1])for(const fps of [30,60,120]){
    const update=createSteps();
    let peak=0;
    for(let frame=0;frame<=fps;frame++){
      const t=frame/fps;
      const x=side*(.2*Math.min(t,.2)+.88*Math.max(0,Math.min(.6,t-.2)));
      const {feet}=update(t,x,0,side*.095,t>.2);
      if(t<=.2||t===1)assert.ok(feet.every(f=>f.lift<1e-8));
      assert.ok(feet.some(f=>f.lift<1e-8),'always keep one supporting foot');
      for(const f of feet){
        assert.ok(Math.hypot(f.x-.07*f.side,f.z)<.35,'release before the hips outrun the shoe');
        peak=Math.max(peak,f.lift);
      }
    }
    assert.ok(peak>.015&&peak<.05);
  }
});

test('a short shuffle through contact leads with the outside shoe on either wing',()=>{
  for(const fps of [30,60,120])for(const side of [-1,1])for(const speed of [.88,1.42,1.55]){
    const step=createSteps(), lifted=new Set<number>();
    for(let i=0;i<=fps*.3;i++){
      const time=Math.floor(i*150/fps)/150;
      const {feet}=step(time,side*speed*time,0,side*.095,true);
      assert.ok(feet.some(f=>f.lift<1e-8),'keep a support foot down');
      for(const foot of feet)if(foot.lift>.001)lifted.add(foot.side);
      assert.ok(feet[1].x-feet[0].x>.2,'maintain an open stance');
    }
    assert.deepEqual([...lifted],[side,-side],'lead, then bring the trailing foot across');
  }
});

test('a final adjustment step braces the outside leg before a wide return',()=>{
  for(const side of [-1,1])for(const fps of [30,60,120]){
    const update=createSteps();
    for(let frame=0;frame<=fps;frame++){
      const time=frame/fps, remaining=Math.max(0,1-time-.04);
      const x=-side*3.8*(remaining>.25?remaining-.125:2*remaining**2)/1.565;
      const {feet}=update(time,x,0,.095*side,time>=.88);
      if(frame===fps){
        const loaded=feet.find(foot=>foot.side===side)!;
        assert.ok(loaded.x*side>.11,'foot braced outside the hip');
        assert.ok(loaded.lift<1e-8,'complete the last step by impact');
      }
    }
  }
});

test('the Blender tread stays on the ground from heel strike to toe push-off',()=>{
  const kit=createRallyKit(true), vertices=kit.shoe.getAttribute('position');
  try{
    for(let i=-12;i<=35;i++){
      const a=i/50;
      let lowest=Infinity;
      for(let j=0;j<vertices.count;j++)
        lowest=Math.min(lowest,soleHeight(a)+vertices.getY(j)*Math.cos(a)-vertices.getZ(j)*Math.sin(a));
      assert.ok(Math.abs(lowest)<1e-6,'tread contact at pitch '+a);
    }
  }finally{Object.values(kit).forEach(g=>g.dispose())}
});

test('contact shade follows the last part of each shoe touching the court',()=>{
  const flat=soleContact(0)
  assert.equal(flat.offset,.034)
  for(const pitch of [-.58,.58]){
    const {offset,length}=soleContact(pitch)
    const end=pitch<0?-.052:.12
    assert.ok(Math.abs(offset-(end*Math.cos(pitch)-.04*Math.sin(pitch)))<1e-9)
    assert.ok(length>0&&length<flat.length)
  }
})

test('the outside shoe pivots around its toe as the heel comes up on either wing',()=>{
  for(const side of [-1,1])for(const fps of [30,60,120]){
    const yaw=.435*side;
    const toe=new Vector3(.12*Math.sin(yaw),0,.12*Math.cos(yaw));
    for(let frame=0;frame<=fps;frame++){
      const u=frame/fps,push=.32*Math.sin(Math.PI*u),turn=-side*.52*u;
      const {x,z,heading}=pivotShoe(yaw,push,turn);
      const foot=new Object3D();
      foot.position.set(x,soleHeight(push),z);
      foot.rotation.set(push,heading,0,'YXZ');
      assert.ok(foot.localToWorld(new Vector3(0,-.04,.12)).distanceTo(toe)<1e-8);
      assert.ok(Math.abs(heading-yaw-turn)<1e-8);
    }
  }
});

test('the rear heel rolls up on a fixed toe before the trailing leg leaves the court',()=>{
  for(const side of [-1,1]){
    const heading=.23*side,pitch=.12;
    const ankle=new Vector3(side*.2,soleHeight(pitch),-.09);
    const toe=(a:Vector3,angle:number)=>new Vector3(0,-.04,.12)
      .applyAxisAngle(new Vector3(1,0,0),angle).applyAxisAngle(new Vector3(0,1,0),heading).add(a);
    const mark=toe(ankle,pitch),hip=new Vector3(side*.2,.47,.03);
    assert.equal(rollOff(hip,ankle,heading,pitch),pitch);
    hip.y=.55;
    const placed=ankle.clone(),roll=rollOff(hip,placed,heading,pitch);
    assert.ok(roll>pitch && mark.distanceTo(toe(placed,roll))<1e-7);
    hip.set(-.04*side,.48,.21);
    const free=ankle.clone(),release=rollOff(hip,free,heading,pitch);
    assert.ok(release>roll && toe(free,release).y>0);
    assert.ok(hip.distanceTo(free)<=.520001,'do not stretch the leg through recovery');
  }
});

test('the topspin loop clears low balls and squares up before impact',()=>{
  assert.equal(topspinDip(.5,.19),0);
  assert.ok(topspinDip(.5,.4)<topspinDip(.5,.8));
  assert.equal(topspinDip(.5,.8),.2);
  for(const t of [0,1]){
    assert.equal(topspinDip(t,.8),0);
    assert.ok(topspinDip(t===0?.01:.99,.8)<.0004);
  }
});

test('the guide palm opens across the handle before withdrawing on a cut or backhand',()=>{
  for(const cut of [false,true])for(const wing of [-1,1]){
    const frame=new Object3D();
    frame.rotation.set(.5,.28,wing*.85);
    const palm=new Vector3(.085,0,0).applyQuaternion(frame.quaternion);
    for(const weight of [0,.9,1])assert.deepEqual(releaseGuide(palm.clone(),frame.quaternion,weight,cut),palm);
    const open=releaseGuide(palm.clone(),frame.quaternion,.72,cut).applyQuaternion(frame.quaternion.clone().invert());
    assert.ok(Math.abs(open.x-.085)<1e-7 && open.y>.045);
    assert.ok(cut?open.z<0:open.z>0);
  }
});

test('the returning guide hand clears the lower fist before closing on the throat',()=>{
  // Relative palm positions on the way back from a forehand block.
  for(const [weight,x,y,z] of [[.52,-.058,.028,-.043],[.61,-.04,.042,-.01],[.68,-.023,.054,.018],[.76,-.008,.063,.04]]){
    const palm=recoverGuide(new Vector3(x,y,z),weight);
    assert.ok(palm.length()>.086 && palm.y>y);
  }
  const grip=new Vector3(.021,.078,.071);
  for(const weight of [0,.9,1])assert.deepEqual(recoverGuide(grip.clone(),weight),grip);
});

test('both drive stances plant before impact and keep the grip set during the turn',()=>{
  for(const fps of [30,60,120])for(const wing of [-1,1]){
    const step=createSteps();
    for(let tick=0;tick<=fps/2;tick++){
      const time=tick/fps,until=.5-time,prepare=returnPreparation(until,.15,0);
      const meet=prepare*MathUtils.smoothstep(returnDrive(until,.17,true),0,1);
      const {advance,bend}=driveStep(prepare,meet,0);
      const {feet}=step(time,0,0,wing*.095*prepare,prepare>.55,advance);
      if(until<.06){
        assert.ok(feet.every(f=>!f.air));
        assert.ok(feet[wing===1?0:1].z>.11);
        assert.ok(bend>.02 && bend<touchStep(false,prepare,meet,0).bend);
      }
    }
  }
  for(const stroke of ['drive','topspin']){
    const frame=new Object3D(),bevel=new Vector3(0,-1,-1).normalize();
    let last=1;
    for(let i=0;i<=120;i++){
      const {weight}=strokeTiming(.35+i/60,stroke,false);
      assert.ok(weight<=last && (last-weight)*120<7.9);
      if(weight>.6)assert.ok(singleGrip(new Vector3(0,-1,0),frame.quaternion,stroke,weight).distanceTo(bevel)<1e-7);
      last=weight;
    }
    assert.equal(last,0);
  }
});

test('the outside toe turns with the shoulders before the lead foot recovers on both drives',()=>{
  for(const hz of [30,60,75,120])for(const wing of [-1,1]){
    function finish(spin:boolean){
      const shot=spin?'topspin':'drive', step=createSteps();
      let farthest=-Infinity, pivotPeak=0, at=0, released=0;
      for(let frame=-Math.ceil(.5*hz);frame<=Math.ceil(.35*hz);frame++){
        const t=frame/hz, prepare=t<0?returnPreparation(-t,.15,0):0;
        const {weight,through}=strokeTiming(t<0?-1:.35+2*t,shot,false);
        const meet=t<0?prepare*MathUtils.smoothstep(returnDrive(-t,spin?.19:.155,true),0,1):weight*(1-through);
        const {turn,pivot,roll}=driveFollow(wing,spin,weight,through);
        const {advance}=driveStep(prepare,meet,weight*through);
        const {feet}=step(t+1,0,0,wing*.095*Math.max(prepare,meet+.45*turn),meet>.12||prepare>.55,advance);
        if(t<0)continue;
        const swivel=.33*meet+.52*weight*through+pivot;
        if(swivel>pivotPeak){pivotPeak=swivel;at=t;}
        if(!released && feet.find(f=>f.side===-wing)!.lift>1e-6)released=t;
        const square=racquetArc(wing,-.3,shot,false,through);
        const angle=MathUtils.lerp(1.4,square,weight)-roll;
        farthest=Math.max(farthest,wing*(angle-Math.PI/2));
        if(!frame||!weight)assert.ok(!turn&&!pivot&&!roll,'unchanged contact and ready poses');
      }
      assert.ok(at>=.16 && at<=.2 && released>at && released<.28,'hold the lead shoe through the turn');
      return farthest;
    }
    assert.ok(finish(true)>finish(false)+.08,'topspin wraps further than a flat drive');
  }
});

test('slices and drops plant the opposite foot and stay low through contact on either wing',()=>{
  for(const fps of [30,60,120])for(const wing of [-1,1])for(const drop of [false,true]){
    const step=createSteps();
    step(0,0,0,0,false);
    for(let tick=1;tick<=fps/2;tick++){
      const time=tick/fps,prepare=Math.min(1,time/.26);
      const {advance}=touchStep(drop,prepare,0,0);
      const {feet}=step(time,0,0,wing*.095*prepare,prepare>.55,advance);
      if(tick===fps/2){
        const front=feet[wing===1?0:1],rear=feet[wing===1?1:0];
        assert.ok(front.z>.13 && Math.abs(rear.z)<.05);
        assert.ok(!front.air && !rear.air);
      }
    }
    const finish=touchStep(drop,0,0,1);
    assert.ok(touchStep(drop,1,1,0).bend>finish.bend && finish.bend>0);
    assert.deepEqual(touchStep(drop,0,0,0),{advance:0,bend:0,support:0});
  }
});

test('a two-handed drop shortens the racquet setup progressively as the player turns to the backhand',()=>{
  const fore=dropSet(1,1,0),back=dropSet(-1,1,0);
  assert.ok(back.depth>0 && back.depth<fore.depth-.06);
  assert.ok(back.shaft>0 && back.shaft<fore.shaft/2);
  const turning=dropSet(-.5,1,0);
  assert.ok(back.depth<turning.depth && turning.depth<fore.depth);
  assert.ok(back.shaft<turning.shaft && turning.shaft<fore.shaft);
});

test('a drop loads the front knee before the rear heel rolls up on either wing',()=>{
  for(const wing of [-1,1]){
    let load=0,heel=0;
    for(let frame=0;frame<=15;frame++){
      const until=(15-frame)/120;
      const meet=MathUtils.smoothstep(returnDrive(until,.125,true),0,1);
      const set=dropSet(wing,1-meet,meet);
      const flex=set.bend+touchStep(true,1,meet,0).bend;
      assert.ok(flex>load,'keep sinking into contact as the turn unwinds');
      assert.ok(set.heel>=heel && set.heel<=meet);
      if(frame===0)assert.ok(set.bend>0 && set.heel===0);
      if(frame===7)assert.ok(set.heel>0 && set.heel<.3,'stay grounded through the first half');
      if(frame===15)assert.ok(set.bend===0 && set.heel===1,'match the contact pose');
      load=flex;
      heel=set.heel;
    }
  }
});

test('a low touch shot keeps the front foot down until the strings start coming back',()=>{
  for(const drop of [false,true])for(const wing of [-1,1])for(const hz of [30,60,75,120]){
    const step=createSteps();
    let released=false;
    for(let i=-Math.floor(hz/2);i<=hz*.36;i++){
      const t=i/hz,prepare=t<0?returnPreparation(-t,.15,0):0;
      const {weight,through}=strokeTiming(t<0?-1:.35+2*t,drop?'drop':'slice',false);
      const meet=weight*(1-through),finish=weight*through;
      const {advance,support}=touchStep(drop,prepare,meet,finish,.2);
      assert.equal(touchStep(drop,prepare,meet,finish,.8).support,0,'leave a high pickup free');
      const stance=wing*.095*Math.max(prepare,meet+support);
      const front=step(1+t,0,0,stance,meet>.12||prepare>.55,advance).feet.find(f=>f.side===-wing)!;
      if(t>=.12 && t<.15){
        assert.ok(support>.3 && front.lift<1e-8 && front.z>.13,'brace the low finish');
      }
      if(t>.15 && front.lift>.01)released=true;
      if(t>.34)assert.ok(front.z<.06 && front.lift<1e-8);
    }
    assert.ok(released,'step back to ready after the pickup');
  }
});

test('a slice carries the bend through impact and a drop eases back to ready without a snap',()=>{
  // The turn contributes .082 of knee flex, then gives way to the front knee.
  const start=.082;
  const contact=touchStep(false,1,1,0);
  assert.ok(contact.advance>=.07 && contact.bend>=.75*start);
  assert.ok(touchStep(false,0,0,1).bend>=.04);
  for(const fps of [30,60,120]){
    let previous=1;
    for(let frame=1;frame<=fps;frame++){
      const {weight}=strokeTiming(.35+frame*2/fps,'drop',false);
      assert.ok(weight<=previous && (previous-weight)*fps<=7.2);
      previous=weight;
    }
    assert.equal(previous,0);
  }
});

test('a slice extends beside the knee before the frame rolls back to ready on either wing',()=>{
  for(const wing of [-1,1])for(const hz of [30,60,75,120]){
    let previous=0, peak=0, edge=0;
    for(let tick=0;tick<=Math.ceil(.33*hz);tick++){
      const t=tick/hz;
      const {weight,through}=strokeTiming(.35+2*t,'slice',false);
      const cut=sliceFollow(wing,.31,weight,through);
      if(!tick||t>=.325)assert.ok(!cut.roll&&!cut.spread&&!cut.bend&&!cut.reach,'exact contact and ready');
      assert.ok(Math.abs(cut.spread-previous)*hz<2.4,'smooth lateral release');
      previous=cut.spread;
      if(cut.reach>peak){peak=cut.reach;edge=t;}
      if(t>=.1&&t<=.13){
        assert.ok(cut.spread*wing>.06 && cut.roll*wing>.15,'keep the head out and below the wrist');
        assert.ok(cut.bend>sliceFollow(wing,.82,weight,through).bend+.01,'flex further on a low slice');
      }
    }
    assert.ok(edge>=.09 && edge<=.13,'carry the cut through the first recovery step');
    const recovery=sliceFollow(wing,.31,.5,.9);
    assert.ok(recovery.reach===.5 && recovery.roll*wing>.15,'let the elbow recover ahead of the wrist');
  }
});

test('groundstrokes prepare for ball height and a drop has a shorter cut than a slice',()=>{
  for(const height of [.36,.6,.86,1.12]){
    const drop=groundSet('drop',height,1,0),slice=groundSet('slice',height,1,0);
    assert.ok(drop<slice && slice>height);
    const spin=groundSet('topspin',height,1,.5);
    assert.ok(spin>0 && spin<height && spin<groundSet('drive',height,1,.5));
    assert.ok(groundSet('topspin',height,.5,0)>spin);
  }
  for(const style of ['drive','slice','drop','topspin','lob']){
    assert.ok(groundSet(style,1.1,1,0)>groundSet(style,.36,1,0));
  }
});

test('a high backhand keeps the guide hand in reach and releases the constraint before impact',()=>{
  const span=.428;
  for(const distance of [.36,.432,.51,.56]){
    const set=guideRetraction(distance,span,1);
    assert.ok(distance-set<=span+.048,'the guide shoulder can reach the handle');
    assert.ok(set>=0 && (distance>span || set===0));
    let previous=set;
    for(let step=1;step<=30;step++){
      const correction=guideRetraction(distance,span,1-step/30);
      assert.ok(correction<=previous);
      previous=correction;
    }
    assert.equal(guideRetraction(distance,span,.2),0,'contact is independent of the guide arm');
  }
  for(const wing of [-1,1]){
    const rise=(shot:string,u:number)=>Math.sin(racquetArc(wing,.25,shot,false,u));
    assert.equal(rise('slice',0),rise('drop',0));
    assert.ok(rise('slice',1)<0 && rise('slice',1)>-.25);
    assert.ok(rise('drop',1)>.2);
  }
});

test('a late return joins the forward swing while an unplayed ball stays short of contact',()=>{
  for(const duration of [.096,.125,.155,.17]){
    assert.equal(returnDrive(duration,duration,false),0);
    assert.equal(returnDrive(0,duration,true),1);
    assert.ok(returnDrive(-.1,duration,false)<.85);
    let previous=0;
    for(let i=0;i<=30;i++){
      const until=duration*(1-i/30);
      const waiting=returnDrive(until,duration,false);
      const striking=returnDrive(until,duration,true);
      assert.ok(waiting>=previous && waiting<=striking);
      assert.ok(striking-waiting<.05 || until<.04,'same preparation until the last few frames');
      previous=waiting;
    }
  }
});

test('the ready racquet clears the eyes and stays in both hands through small steps',()=>{
  for(const pace of [0,.25,.5,.7])for(const side of [-1,1]){
    const pose=racquetCarry(pace,side*pace,side*pace);
    assert.equal(pose.guide,1);
    const head=new Vector3(pose.x,pose.y,pose.z);
    const axis=new Vector3(Math.cos(pose.angle),Math.sin(pose.angle),1.02-.24*pace).normalize();
    const grip=head.clone().addScaledVector(axis,-.43*.82);
    const support=grip.clone().addScaledVector(axis,.139*.82);
    assert.ok(head.y+.178*.82<1.03 && head.z>.43,'head of the frame below eye line and in front');
    assert.ok(grip.y>.52 && support.y>grip.y && head.y>support.y);
    if(!pace){
      assert.ok(grip.distanceTo(new Vector3(.136,.8,.05))<.428);
      assert.ok(support.distanceTo(new Vector3(-.136,.8,.05))<.428);
    }
  }
  assert.equal(racquetCarry(1,1,1).guide,0);
});

test('the guide hand settles smoothly when braking from a lateral run',()=>{
  for(const fps of [30,60,120])for(const side of [-1,1]){
    const steps=createSteps();
    let x=0,last=0;
    for(let tick=0;tick<=fps;tick++){
      const speed=Math.min(4.2,Math.max(0,4.2-22*(tick/fps-.5)));
      x+=side*speed/fps;
      const {pace,turn,step}=steps(tick/fps,x,0,0,false);
      const pose=racquetCarry(pace,turn,step);
      const axisX=Math.cos(pose.angle)/Math.hypot(1,1.02-.24*pace);
      const hand=pose.x-(.43-.139)*.82*axisX;
      if(tick>fps/2)assert.ok(Math.abs(hand-last)<3/fps,'no sideways snap back to ready');
      last=hand;
    }
  }
});

test('a late running preview eases into the turn without delaying contact',()=>{
  for(const fps of [30,60,120])for(const lead of [.12,.23,.31,.46]){
    let last=0;
    for(let i=0;i/fps<lead;i++){
      const weight=returnPreparation(lead-i/fps,i/fps,0);
      assert.ok(weight>=last && weight-last<=13/fps);
      last=weight;
    }
    assert.equal(returnPreparation(0,lead,0),1);
    assert.equal(returnPreparation(.08,lead,.21),0);
  }
});

test('a manual sprint across the ball changes sides through the ready pose',()=>{
  for(const fps of [30,60,120])for(const side of [-1,1]){
    const start=turnSide(undefined,.09-.25*side,0,.24,0);
    assert.equal(start,-side);
    let wing=start;
    for(let i=0;i<fps/5;i++){
      const dt=1/fps;
      const x=.09+side*(3*i*dt-.25);
      const next=turnSide(wing,x,-3*side,.24-i*dt,dt);
      assert.equal(turnSide(wing,x,-3*side,.24-i*dt,0),wing);
      const angle=(w:number)=>racquetArc(w,.15,'drive',false,0);
      assert.ok(Math.abs(angle(next)-angle(wing))<21*dt,'no racquet flip');
      assert.ok((next-wing)*side>=0);
      wing=next;
    }
    assert.equal(wing,side);
  }
});

test('small adjustments to a body shot hold the chosen wing until the ball moves clear',()=>{
  for(const hz of [30,60,120])for(const side of [-1,1]){
    let wing=turnSide(undefined,.09+side*.15,0,.3,0);
    const dt=1/hz;
    for(let i=0;i<hz/10;i++){
      const stride=side*(i%2?.2:-.2);
      wing=turnSide(wing,.09,stride,.24-i*dt,dt);
      assert.equal(wing,side,'avoid alternating the shoulders and staggered feet');
    }
    for(let i=0;i<hz*.15;i++)wing=turnSide(wing,.09-side*.12,0,.15-i*dt,dt);
    assert.equal(wing,-side,'a real change of side still completes the turn');
  }
});

test('the frame eases out of the take-back before dipping under the ball',()=>{
  for(const shot of ['drive','topspin','lob']){
    const height=(t:number)=>groundSet(shot,.84,1,t);
    assert.ok((height(0)-height(.001))/.001<.01,'start the dip from rest');
    assert.ok(height(.5)<height(.25) && height(.25)<height(0));
    assert.equal(height(0),height(1));
  }
});

test('serve extension meets the timed toss and mirrored strokes wrap or block before recovery',()=>{
  for(const at of [.22,.515,.55,.62]){
    assert.equal(serveRise(0,at),0);
    assert.equal(serveRise(at,at),1);
    for(let t=.005;t<at;t+=.005)assert.ok(serveRise(t,at)>=serveRise(t-.005,at));
  }
  assert.ok(serveRise(.515,.62)>.9);
  for(const stroke of ['drive','topspin','slice','drop','volley','lob']){
    const hit=strokeTiming(.35,stroke,false);
    assert.equal(hit.through,0);
    assert.equal(hit.weight,1);
    assert.equal(strokeTiming(-1,stroke,false).weight,0);
    for(const u of [0,.25,.5,.75,1]){
      const arc=(wing:number)=>racquetArc(wing,.48,stroke,false,u);
      assert.ok(Math.abs(arc(-1)+arc(1)-Math.PI)<1e-8);
    }
  }
  assert.ok(strokeTiming(.72,'volley',false).weight<strokeTiming(.72,'drive',false).weight);
  const finish=(shot:string)=>racquetArc(1,.2,shot,false,1);
  assert.ok(finish('topspin')>finish('drive') && finish('drive')>Math.PI/2);
  assert.ok(finish('slice')<0 && finish('volley')<Math.PI/4);
});

test('crosscourt follow-through eases in and out without a sideways kick at contact',()=>{
  for(const stroke of ['drive','topspin','slice','drop','volley','lob','smash']){
    const {duration}=strokeTiming(.35,stroke,false);
    const turn=(u:number)=>strokeTiming(.35+u*duration,stroke,false).steer;
    const dt=.00001;
    assert.ok(turn(dt)/dt<.001 && turn(1-dt)/dt<.001,'match the sideways velocity at both ends');
    assert.equal(turn(0),0);
    assert.ok(turn(1)<1e-12);
    const compact=stroke==='volley'||stroke==='drop';
    assert.ok(compact ? turn(.5)>.5 && turn(.5)<=.6 : turn(.5)>.8,'shorten the block and keep the full swing');
  }
});

test('the serve travels through the ball in one swing, even when waiting past the apex',()=>{
  for(const at of [.515,.55,.62])for(const fps of [30,60,120]){
    // From the end of the drop to contact, in the server's frame.
    let previous=-Infinity;
    for(let i=Math.floor((at-.39)*fps);i>=0;i--){
      const remaining=i/fps, rise=serveRise(at-remaining,at);
      const z=-.4*(1-rise)+.45/1.565*rise+9*serveOffset(rise,remaining);
      assert.ok(z>=previous,'the head must not pull back again');
      previous=z;
    }
    assert.equal(previous,.45/1.565);
  }
  const dt=1e-6;
  assert.ok(Math.abs(-serveOffset(1,dt)/dt-strokeOffset(dt/.2,.2,true)/dt)<.001);
  const finish=(style:string)=>racquetArc(1,0,style,true,1);
  assert.ok(finish('topspin')<0 && finish('slice')>Math.PI && finish('slice')<finish('drive'));
});

test('a descending toss keeps the racquet moving as the server balances over the landing foot',()=>{
  const at=.62;
  assert.ok(serveRise(.46,at)>.8,'the optional early hit stays within reach');
  assert.ok(serveRise(.59,at)-serveRise(.515,at)>.06,'keep extending after the apex');
  for(const fps of [30,60,120]){
    for(let i=-Math.ceil(fps*.24);i<=fps*.32;i++){
      const t=i/fps, pose=serveStep(2.93,t);
      assert.equal(serveStep(2.31,t).counter,0);
      assert.ok(Math.abs(serveStep(2.93,t+1/fps).counter-pose.counter)*fps<10.5);
      if(t<-.12 || t>=.295)assert.equal(pose.counter,0);
      if(t>=.07 && t<=.15)assert.equal(pose.counter,1);
    }
  }
  assert.ok(serveStep(2.93,.19).counter>.7);
});

test('both feet and the serving hand are already rising for the optional power tap',()=>{
  const at=.62, contact=serveStep(2.98,0);
  for(const fps of [30,60,75,120]){
    const t=.46-1/fps;
    const step=serveStep(2.98,t-at,t);
    assert.ok(step.lift>contact.lift*.9 && step.toe===1);
    assert.ok(step.counter>.25 && step.counter<contact.counter);
    assert.ok(serveRise(t,at)>.82 && serveRise(t,at)<1);
  }
  // Short recorded tosses already know when to drive off the court.
  for(const t of [.15,.26,.38,.45]){
    assert.deepEqual(serveStep(2.98,t-.46,t),serveStep(2.98,t-.46));
  }
  for(const t of [0,.05,.19,.24,.31]){
    assert.deepEqual(serveStep(2.98,t,t+at),serveStep(2.98,t));
  }
  const kick=strokeTiming(.59,'topspin',true);
  for(const style of ['drive','slice']){
    const flat=strokeTiming(.59,style,true);
    assert.equal(flat.through,kick.through);
    assert.ok(flat.weight>.8 && flat.weight<kick.weight,'start folding down before the kick');
  }
});

test('assisted recovery waits for a jump serve to land without delaying a grounded shot',()=>{
  const server={serving:true,contact:{z:2.91},swing:.35};
  for(let tick=0;tick<50;tick++){
    const elapsed=tick/150;
    server.swing=.35+elapsed*2;
    const speed=recoveryPace(server);
    if(serveStep(server.contact.z,elapsed).lift>0)assert.equal(speed,0);
    if(elapsed>.2)assert.ok(speed>0 && speed<=1);
  }
  assert.equal(recoveryPace({...server,swing:.66}),0);
  assert.equal(recoveryPace({...server,swing:.66,contact:{z:2.3}}),1);
  assert.equal(recoveryPace({...server,swing:.66,serving:false}),1);
  assert.equal(recoveryPace({...server,swing:-1}),1);
});

test('a high serve drives off the toe and lands once before recovery',()=>{
  assert.ok(serveStep(2.93,-.26).toe>0 && serveStep(2.93,-.26).lift===0);
  assert.ok(serveStep(2.93,0).lift>.18);
  assert.ok(serveStep(2.93,.22).land>.9 && serveStep(2.93,.22).lift===0);
  for(const fps of [30,60,120]){
    let landed=false;
    for(let i=-fps/2;i<=fps/2;i++){
      const t=i/fps, pose=serveStep(2.93,t);
      assert.equal(serveStep(2.31,t).lift,0,'low tap stays grounded');
      if(t>0 && !pose.lift)landed=true;
      if(landed)assert.equal(pose.lift,0);
      assert.ok(Math.abs(pose.lift-serveStep(2.93,t+1/fps).lift)*fps<2.1);
    }
    assert.ok(landed);
  }
  assert.deepEqual(serveStep(2.93,.31),{lift:0,toe:0,land:0,counter:0,shift:0});
});

test('the server moves over the front leg after impact and centres again by the end of the swing',()=>{
  assert.equal(serveStep(2.93,0).shift,0);
  assert.equal(serveStep(2.31,.19).shift,0,'keep a low tap grounded');
  assert.ok(serveStep(2.93,.19).shift>.07,'take weight at touchdown');
  for(const hz of [30,60,120]){
    let previous=0;
    for(let i=1;i<=Math.ceil(hz*.325);i++){
      const {shift}=serveStep(2.93,i/hz);
      assert.ok(Math.abs(shift-previous)*hz<1.1);
      if(i/hz>.2)assert.ok(shift<=previous);
      previous=shift;
    }
    assert.equal(previous,0);
  }
});

test('the receiver loads before contact, then lands ready to push sideways',()=>{
  const load=splitStep(-.14,0), push=splitStep(-.09,0), strike=splitStep(0,0), land=splitStep(.11,0);
  assert.ok(load.bend>0 && !load.lift && !push.lift && push.toe>0);
  assert.ok(strike.lift>.02 && strike.lift<.035 && !strike.bend);
  assert.ok(!land.lift && land.bend>load.bend);
  for(let i=-30;i<=30;i++){
    const t=i/120;
    assert.deepEqual(splitStep(t,1),{lift:0,toe:0,bend:0},'no second hop over a sprint');
    assert.equal(splitStep(t,.5).lift,splitStep(t,0).lift*.5);
  }
});

test('an early serve or late manual volley cannot teleport the receiver into a second hop',()=>{
  function height(t:number){
    const {toe,bend,lift}=splitStep(t,0);
    return (soleHeight(.18*toe)-.04-bend)*1.565+lift;
  }
  for(const hz of [30,60,75,120])for(const start of [-.5,-.16,-.065,.085,.13,.26]){
    let previous=start;
    for(let frame=0;frame<=hz*.4;frame++){
      const t=incomingSplit(frame/hz,previous,1/hz);
      assert.ok(Math.abs(height(t)-height(previous))*hz<3.5,'bounded vertical speed');
      if(start<-.22||start>.072)assert.equal(splitStep(t,0).lift,0,'stay grounded');
      assert.equal(incomingSplit(frame/hz,t,0),t,'held frame');
      previous=t;
    }
    assert.equal(height(previous),0);
  }
  assert.equal(incomingSplit(0,-1/60,1/60),0,'on-time contact');
  assert.equal(incomingSplit(.06,undefined,0),.06,'first frame after replay rewind');
});

test('a receiver turns the ready grip towards either wing without interrupting a sprint',()=>{
  const rest=racquetCarry(0,0,0);
  assert.equal(receiveTurn(.16,0,0),0);
  for(const side of [-1,1]){
    const turn=receiveTurn(.16,0,side*3);
    const set=racquetCarry(0,turn,0);
    assert.ok((set.x-rest.x)*side>.04);
    assert.equal(set.guide,1);
    assert.equal(receiveTurn(.16,.5,side*3),turn*.5);
    assert.equal(receiveTurn(.16,0,side*1.2),turn*.5);
    for(const t of [0,.16,.4])assert.ok(receiveTurn(t,1,side*3)===0);
    for(const t of [0,.4])assert.ok(receiveTurn(t,0,side*3)===0);
  }
});

test('the racquet drives through impact without stopping or jumping at the ball',()=>{
  const dt=.00001;
  for(const before of [.096,.155,.19])for(const after of [.12,.2]){
    assert.ok(strokeOffset(1,before,false)===0 && strokeOffset(0,after,true)===0);
    const approach=-strokeOffset(1-dt/before,before,false)/dt;
    const finish=strokeOffset(dt/after,after,true)/dt;
    assert.ok(approach>.999 && Math.abs(approach-finish)<.001);
  }
});

test('a sprint stop keeps the loaded foot planted until the recovering shoe lands',()=>{
  for(const side of [-1,1])for(const fps of [30,60,120]){
    const step=createSteps(), stop=fps*8/15;
    for(let i=0;i<stop;i++)step(i/fps,side*6.25*i/fps,0,0,false);
    const x=side*6.25*stop/fps;
    const {feet}=step(stop/fps,x,0,0,false);
    const support=feet.find(f=>f.side===side)!;
    const other=feet.find(f=>f.side!==side)!;
    assert.ok(support.lift<1e-8 && other.lift>.08);
    const anchor={...support};
    for(let i=1;i<=fps/5;i++){
      step((stop+i)/fps,x,0,side*.095,true);
      assert.ok(feet.some(f=>f.lift<1e-8),'no second hop when braking');
      if(other.lift>1e-8)assert.ok(Math.hypot(support.x-anchor.x,support.z-anchor.z)<1e-8);
    }
    assert.ok(feet.every(f=>f.lift<1e-8 && f.side*f.x>.12),'complete the adjustment before impact');
  }
});

test('braking mid-stride grounds one shoe promptly and settles the other without a second hop',()=>{
  for(const fps of [30,60,120])for(const side of [-1,1]){
    // Release at different points in the running cycle on the 150 Hz game clock.
    for(let release=30;release<=84;release++){
      const step=createSteps(),player={x:10,y:0,vx:0,vy:0,moved:0};
      let tick=0,stopped=-1,grounded=false;
      for(let frame=0;frame<=fps;frame++){
        while(tick<Math.floor(frame*150/fps)){
          movePlayer(player,tick<release?side:0,0,true,true,0,1/150);
          tick++;
          if(!player.moved && stopped<0)stopped=tick;
        }
        const {feet}=step(tick/150,player.y/1.565,0,0,false);
        if(stopped<0)continue;
        const down=feet.some(f=>f.lift<1e-8);
        if(grounded || tick-stopped>=8)assert.ok(down,'support the player from the first frame at or after 53 ms');
        grounded=down;
        for(const foot of feet){
          assert.ok(Math.hypot(foot.x-.07*foot.side,foot.z)<.38,'stay within leg reach');
          if(tick-stopped>=45)assert.ok(foot.lift<1e-8 && foot.x*foot.side>.1,'recover a balanced stance');
        }
      }
    }
  }
});

test('after a diagonal sprint the last adjustment squares both shoes to the net',()=>{
  for(const fps of [30,60,120])for(const side of [-1,1])for(const release of [18,27,39,51,63]){
    const step=createSteps(),player={x:7,y:0,vx:0,vy:0,moved:0};
    let tick=0;
    for(let frame=0;frame<=fps;frame++){
      while(tick<Math.floor(frame*150/fps)){
        movePlayer(player,tick<release?side:0,tick<release?-1:0,true,true,0,1/150);
        tick++;
      }
      const {feet}=step(tick/150,player.y/1.565,-player.x/1.565,0,false);
      if(tick>=release+68)for(const foot of feet){
        assert.ok(foot.lift<1e-8);
        assert.ok(Math.abs(foot.yaw-foot.side*.15)<.36,'release the running pivot');
      }
    }
  }
});

test('a volley steps towards the net with the opposite shoe on either wing',()=>{
  for(const fps of [30,60,120])for(const side of [-1,1]){
    const update=createSteps();
    for(let i=0;i<=fps;i++){
      const t=i/fps;
      const step=.095*Math.min(1,t/.24);
      const {feet}=update(t,0,0,side*step,t>.28,step);
      const front=feet.find(f=>f.side===-side)!;
      const back=feet.find(f=>f.side===side)!;
      assert.ok(Math.abs(back.z)<1e-6 && back.lift===0,'push from a stable back foot');
      if(t>=.32)assert.ok(front.z>.16 && front.lift<1e-8,'arrive before impact');
    }
  }
});

test('a volley holds the last foothold through impact and releases it on recovery',()=>{
  for(const fps of [30,60,120])for(const wing of [-1,1]){
    const update=createSteps()
    const front=update(0,0,0,wing*.034,true,.034).feet.find(f=>f.side===-wing)!
    for(let i=1;i<=Math.floor(.14*fps);i++){
      const t=i/fps
      update(t,0,.15*t,wing*.095,true,.095,true)
      assert.equal(front.lift,0)
      assert.ok(Math.abs(front.z+.15*t-.068)<1e-8,'the shoe stays on the same court mark')
    }
    update(.16,0,.024,wing*.095,true,.095)
    assert.ok(front.lift>0,'the next step is free after impact')
  }
})

test('the lead foot bears the volley through the punch and stays down longer on a low pickup',()=>{
  for(const hz of [30,60,75,120])for(const wing of [-1,1]){
    function release(height:number){
      const update=createSteps();
      let mark=0;
      for(let frame=-Math.ceil(hz*.5);frame<=Math.ceil(hz*.35);frame++){
        const t=frame/hz;
        const {weight,through}=strokeTiming(t<0?-1:.35+2*t,'volley',false);
        const prepare=t<0?returnPreparation(-t,.15,0):0;
        const meet=t<0?prepare*MathUtils.smoothstep(returnDrive(-t,.096,true),0,1):weight*(1-through);
        const {advance}=volleySet(height,prepare,meet,weight*through);
        const {feet}=update(1+t,0,0,wing*advance,meet>.12||prepare>.55,advance,t>-.105&&t<.036);
        const lead=feet.find(foot=>foot.side===-wing)!;
        if(frame<0)continue;
        if(frame===0){
          mark=lead.z;
          assert.ok(mark>.15,'step towards the net before contact');
        }
        if(lead.lift>1e-6)return t;
        assert.equal(lead.z,mark,'hold the actual court mark through the punch');
      }
      assert.fail('the lead shoe must recover');
    }
    const high=release(.8), low=release(.24);
    assert.ok(high>=.13 && low>high && low<.24);
  }
});

test('the block eases back to ready without a sudden last wrist turn',()=>{
  const weight=(t:number)=>strokeTiming(.35+t*2,'volley',false).weight
  assert.equal(weight(.075),1)
  assert.ok(weight(.275)>0 && weight(.275)<.15)
  assert.equal(weight(.325),0)
  for(const fps of [30,60,120]){
    for(let i=1;i<=Math.ceil(.33*fps);i++){
      const change=weight((i-1)/fps)-weight(i/fps)
      assert.ok(change>=0 && change<6.2/fps)
    }
  }
})

test('the volley grip unwinds progressively around the handle after the block',()=>{
  const frame=new Object3D();
  for(const fps of [30,60,75,120]){
    const forearm=new Vector3(.3,-.7,-.5).normalize();
    const previous=new Vector3(0,0,-1);
    for(let i=0;i<=Math.ceil(.325*fps);i++){
      const {weight}=strokeTiming(.35+i*2/fps,'volley',false);
      const palm=singleGrip(forearm.clone(),frame.quaternion,'volley',weight).setX(0).normalize();
      assert.ok(previous.angleTo(palm)*fps<8,'avoid a sudden roll around the shaft');
      previous.copy(palm);
    }
    assert.ok(previous.distanceTo(forearm.setX(0).normalize())<1e-7);
  }
});

test('a low volley loads before contact and finishes below a waist-high block',()=>{
  const early=volleySet(.33,1,0,0), at=volleySet(.33,0,1,0), finish=volleySet(.33,0,0,1)
  assert.ok(early.bend>.6 && at.bend>early.bend && finish.bend>.5 && finish.bend<at.bend)
  assert.ok(early.start<.6 && finish.end>.33 && finish.end<.46)
  assert.equal(at.press,0,'leave the impact pose unchanged')
  assert.ok(finish.press>volleySet(.8,0,0,1).press,'carry more weight forward on a low block')
  assert.equal(volleySet(.33,0,0,0).press,0,'release the rear heel on recovery')
  assert.equal(volleySet(.8,1,0,0).bend,0)
  assert.equal(volleySet(.33,0,0,0).bend,0)
})

test('a low volley keeps the head above the grip on both wings',()=>{
  for(const side of [-1,1])for(const through of [0,.25,.5,.75,1]){
    assert.ok(Math.sin(racquetArc(side,-.72,'volley',false,through))>.15);
  }
  assert.ok(Math.sin(racquetArc(1,-.72,'slice',false,0))<0);
});

test('a high smash rises off the toes and absorbs the landing, a low putaway stays grounded',()=>{
  const high=2.38;
  for(const fps of [30,60,120]){
    const peak=smashStep(high,0);
    assert.ok(peak.lift>.055 && peak.lift<.07);
    for(let i=-Math.floor(.32*fps);i<.32*fps;i++){
      const t=i/fps, pose=smashStep(high,t);
      assert.deepEqual(pose,smashStep(high,t),'same pose in a paused replay');
      assert.equal(smashStep(1.76,t).lift,0);
      assert.ok(pose.lift>=0 && pose.lift<=peak.lift);
      assert.ok(Math.abs(pose.lift-smashStep(high,t+1/fps).lift)*fps<1.1);
    }
    assert.ok(smashStep(high,-.205).bend>0 && smashStep(high,.157).bend>0);
    assert.deepEqual(smashStep(high,.3),{drive:0,lift:0,bend:0});
  }
});

test('a wide backhand keeps the head near level at chest height and still drops for low feeds',()=>{
  for(const style of ['drive','topspin','lob']){
    const arc=(x:number,u=0)=>racquetArc(-1,0,style,false,u,x);
    assert.equal(arc(-.54),arc(0));
    // Running lob from the close camera. The racquet used to point down
    // by almost 20 degrees even with the ball just below the shoulder.
    const angle=(slope:number)=>racquetArc(-1,slope,style,false,0,-.87);
    assert.ok(Math.abs(Math.sin(angle(-.08)))<.1);
    assert.ok(Math.sin(angle(-.72))<-.35);
    assert.ok(Math.sin(angle(.35))>.2);
    assert.equal(arc(-.84),arc(-1.5));
    assert.equal(arc(-.84,1),arc(0,1));
    assert.equal(racquetArc(1,0,style,false,0,.84),racquetArc(1,0,style,false,0));
  }
  for(const style of ['volley','slice','drop','smash']){
    assert.equal(racquetArc(-1,0,style,false,0,-.84),racquetArc(-1,0,style,false,0));
  }
});

test('a lob lifts outside the shoulder and stays clear of the eyes through the finish',()=>{
  for(const wing of [-1,1]){
    const start=racquetArc(wing,-.2,'lob',false,0);
    assert.equal(start,racquetArc(wing,-.2,'drive',false,0));
    let rise=Math.sin(start);
    for(let i=1;i<=30;i++){
      const angle=racquetArc(wing,-.2,'lob',false,i/30);
      assert.ok(Math.sin(angle)>rise);
      rise=Math.sin(angle);
      // A .353-unit grip to sweet spot leaves the head outside the hand.
      assert.ok(wing*Math.cos(angle)*.353>.16);
    }
    assert.ok(rise>.8);
  }
});

test('a running lob brings the head below the face on the backhand and eases the grip on the forehand',()=>{
  for(const fps of [30,60,120]){
    const high=new Vector3(-.52,1.28,.5);
    const run=racquetCarry(1,1,0);
    const ready=new Vector3(run.x,run.y,run.z);
    const frame=new Object3D(), wrist=new Vector3(0,-1,0);
    let previous=0;
    for(let tick=0;tick<=fps/2;tick++){
      const {weight,through}=strokeTiming(.35+2*tick/fps,'lob',false);
      const straight=ready.clone().lerp(high,weight);
      const strings=straight.clone();
      recoverLob(strings,0,weight);
      assert.deepEqual(strings,straight,'no pull across the body on a forehand');
      recoverLob(strings,1,weight);
      if(weight===1 || weight===0)assert.deepEqual(strings,straight);
      if(Math.abs(strings.x)<.2)assert.ok(strings.y<.9);
      // Leave room below the 24 rad/s wrist limit for elbow movement.
      const hold=weight*(1-through)+.72*weight*through;
      const hand=singleGrip(wrist.clone(),frame.quaternion,'lob',hold);
      const roll=Math.atan2(-hand.y,-hand.z);
      assert.ok(roll>=previous && (roll-previous)*fps<18);
      previous=roll;
    }
    assert.equal(previous,Math.PI/2);
  }
});

test('steering after a thumb wobble reaches the same inset target regardless of intermediate events',()=>{
  for(const side of [-1,1])for(const touchHeight of [72,113,225])for(const style of ['serve','drop','lob']){
    const start={x:4,y:0,inset:true,touchHeight},unit=29/touchHeight
    const target={x:style==='lob'?-9:-4.5,y:-2*side,serve:style==='serve',style}
    const steer=(path:number[])=>{
      const drag={start,target,still:true,x:0,y:0}
      return path.map(across=>moveDrag(drag,{...start,x:4+8*unit,y:-across*unit*side},side,
        {clientX:across*side,clientY:8,pointerType:'touch',type:'pointermove'}))
    }
    const direct=steer([6,0]),sampled=steer([2,6,0])
    assert.ok(Math.abs(sampled[1].y-direct[0].y)<1e-6)
    assert.ok(Math.abs(sampled[2].y-target.y)<1e-6)
    assert.ok(Math.abs(sampled[2].x-target.x-.4)<1e-6)
    const edge=steer([2,50,49])
    assert.ok(Math.abs(edge[2].y-edge[1].y-.5*unit*side)<1e-6)
  }
})

test('diagonal recovery from a volley keeps the shoes apart when the runner brakes',()=>{
  for(const fps of [30,60,75,120])for(const side of [-1,1]){
    const update=createSteps();
    let x=0,z=0;
    for(let i=0;i<fps;i++){
      const t=i/fps;
      const step=4.15*Math.max(0,Math.min(1,t/.14,(.38-t)/.14))/fps;
      x+=side*step;
      z-=.25*step;
      const advance=.095*Math.max(0,1-7*t);
      const {feet:[a,b]}=update(t,x,z,side*advance,t<.12,advance);
      assert.ok(Math.hypot(a.x-b.x,a.z-b.z,a.lift-b.lift)>.095,'shoe clearance through the turn');
    }
  }
});

test('inset groundstrokes soften incidental travel on either axis without slowing a deliberate turn',()=>{
  for(const style of ['drive','topspin','slice'])for(const touchHeight of [72,113,225])for(const sign of [-1,1]){
    const unit=29/touchHeight,start={x:5,y:0,inset:true,touchHeight}
    const target={x:-7.2,y:0,style,serve:false}
    for(const down of [true,false]){
      const drag={start,target,still:true,x:0,y:0}
      for(const offset of [2,6,1,0]){
        const dx=sign*(down?8:offset),dy=sign*(down?offset:8)
        const spot=moveDrag(drag,{...start,x:start.x+dx*unit,y:dy*unit},1,
          {clientX:-dy,clientY:dx,pointerType:'touch',type:'pointermove'})
        const depth=spot.x-target.x,across=spot.y-target.y
        assert.ok(Math.abs((down?depth:across)-sign*4*unit)<1e-6)
        assert.ok(Math.abs((down?across:depth)-sign*offset*(offset===2?.05:unit/2))<1e-6)
      }
    }
  }
})

test('braking near touchdown keeps the last stride on its landing mark on either side',()=>{
  for(const fps of [30,60,75,120]){
    let landings=0, slide=0;
    for(const side of [-1,1])for(const speed of [3.3,4.2])for(let stop=57;stop<=99;stop+=3){
      const step=createSteps();
      let tick=0, x=0;
      let previous:{air:number;x:number;z:number}[]=[];
      for(let frame=0;frame<=fps;frame++){
        for(;tick<Math.floor(frame*150/fps);tick++){
          x+=side*speed*Math.max(0,Math.min(1,tick/21,(stop-tick)/15))/150;
        }
        const {feet}=step(tick/150,x,0,0,false);
        feet.forEach((foot,i)=>{
          const last=previous[i];
          if(tick>=stop-15 && tick<=stop && last?.air>.92 && !foot.air){
            const travel=Math.hypot(x+foot.x-last.x,foot.z-last.z);
            assert.ok(travel<.07,'land without a sideways jump');
            slide+=travel;
            landings++;
          }
        });
        previous=feet.map(f=>({air:f.air,x:x+f.x,z:f.z}));
      }
    }
    assert.ok(landings>10 && slide/landings<.015);
  }
});

test('braking into a wide return keeps a descending shoe on its mark',()=>{
  for(const fps of [30,60,75,120])for(const side of [-1,1]){
    let landings=0;
    for(const angle of [.45,.7,.95,1.25])for(let stop=58;stop<=100;stop+=2){
      const step=createSteps(),feet=step(0,0,0,0,false).feet;
      let x=0,z=0,tick=0;
      for(let frame=1;frame<=fps;frame++){
        const marks=feet.map(f=>({x:x+f.x,z:z+f.z,air:f.air,lift:f.lift}));
        for(;tick<Math.floor(frame*150/fps);tick++){
          const d=2.42*Math.max(0,Math.min(1,tick/23,(stop-tick)/13))/150;
          x+=side*Math.sin(angle)*d;
          z-=Math.cos(angle)*d;
        }
        const plant=tick>stop-31;
        step(tick/150,x,z,plant?side*.095:0,plant,plant?.043:0);
        feet.forEach((foot,i)=>{
          const last=marks[i];
          const skimming=last.air>.8 && last.lift<.006;
          if(tick>stop-8 && (last.air>.92 || skimming) && !foot.air){
            assert.ok(Math.hypot(x+foot.x-last.x,z+foot.z-last.z)<.01,'land before adjusting');
            landings++;
          }
        });
      }
      assert.ok(feet.every(f=>!f.air && f.x*f.side>.12));
    }
    assert.ok(landings>10);
  }
});

test('the shoe holds its mark through landing and push-off during a diagonal retreat',()=>{
  for(const [fps,limit] of [[30,.045],[60,.015],[75,.006],[120,.003]])for(const side of [-1,1]){
    let distance=0, landings=0, drift=0, starts=0;
    for(const angle of [.4,.6,.8,1,1.2])for(const speed of [2.6,3.3,4.2]){
      const step=createSteps();
      let tick=0, x=0, z=0;
      const last=[{x:0,z:0,air:0},{x:0,z:0,air:0}];
      for(let frame=0;frame<fps;frame++){
        for(;tick<Math.floor(frame*150/fps);tick++){
          const d=speed*Math.min(1,tick/21)/150;
          x+=side*d*Math.sin(angle);
          z-=d*Math.cos(angle);
        }
        const {feet}=step(tick/150,x,z,0,false);
        feet.forEach((foot,i)=>{
          const old=last[i];
          if(frame>fps*.16 && old.air>.9 && !foot.air){
            distance+=Math.hypot(x+foot.x-old.x,z+foot.z-old.z);
            landings++;
          }
          if(frame>fps*.16 && !old.air && foot.air>0 && foot.air<.1 && foot.lift<.02){
            drift+=Math.hypot(x+foot.x-old.x,z+foot.z-old.z);
            starts++;
          }
          last[i]={x:x+foot.x,z:z+foot.z,air:foot.air};
        });
      }
    }
    assert.ok(landings>25 && distance/landings<.021,'reduce drag on the last frame in the air');
    assert.ok(starts>40 && drift/starts<limit,`limit first-frame drift at ${fps} fps`);
  }
});

test('the last few millimetres of a recovery stride settle vertically even at full stretch',()=>{
  for(const fps of [30,60,75,120])for(const side of [-1,1]){
    let count=0
    for(const angle of [.8,1.2,1.32])for(const speed of [3.3,4.2]){
      const step=createSteps(),feet=step(0,0,0,0,false).feet
      let tick=0,x=0,z=0
      for(let frame=1;frame<=fps;frame++){
        const marks=feet.map(f=>({x:x+f.x,z:z+f.z,air:f.air,lift:f.lift}))
        for(;tick<Math.floor(frame*150/fps);tick++){
          const d=speed*Math.min(1,tick/45)/150
          x+=side*d*Math.sin(angle)
          z-=d*Math.cos(angle)
        }
        step(tick/150,x,z,0,false)
        feet.forEach((foot,i)=>{
          const last=marks[i]
          if(last.air>.95 && last.lift<.003 && !foot.air){
            assert.ok(Math.hypot(x+foot.x-last.x,z+foot.z-last.z)<.004,'avoid sliding to a new mark at touchdown')
            count++
          }
        })
      }
    }
    assert.ok(count>0)
  }
})

test('the lead shoe slows relative to the court before a lateral plant on either side',()=>{
  for(const hz of [30,60,75,120])for(const side of [-1,1])for(const speed of [3.3,3.8,4.2]){
    const step=createSteps(),foot=step(0,0,0,0,false).feet.find(f=>f.side===side)!;
    let previous=foot.x,samples=0;
    for(let i=1;i<hz*1.5;i++){
      const x=side*speed*i/hz,descending=foot.air>.89;
      step(i/hz,x,0,0,false);
      if(i>hz*.2 && descending){
        assert.ok(hz*Math.abs(x+foot.x-previous)<.8*speed,'brake the shoe while the hips keep moving');
        samples++;
      }
      previous=x+foot.x;
    }
    assert.ok(samples>0);
  }
});

test('the descending foot brakes before landing on a diagonal run to the net',()=>{
  for(const hz of [30,60,75,120])for(const side of [-1,1]){
    let samples=0,totalSpeed=0;
    for(const angle of [.4,.8,1.2])for(const speed of [2.6,3.3,4.2,5.5]){
      const step=createSteps(),feet=step(0,0,0,0,false).feet;
      let x=0,z=0,tick=0;
      for(let frame=1;frame<hz*2;frame++){
        const old=feet.map(f=>({x:x+f.x,z:z+f.z,air:f.air}));
        const elapsed=(Math.floor(frame*150/hz)-tick)/150;
        for(;tick<Math.floor(frame*150/hz);tick++){
          const d=speed*Math.min(1,tick/24)/150;
          x+=side*d*Math.sin(angle);
          z+=d*Math.cos(angle);
        }
        step(tick/150,x,z,0,false);
        feet.forEach((f,i)=>{
          const mark=old[i];
          if(mark.air>.86 && f.air){
            totalSpeed+=Math.hypot(x+f.x-mark.x,z+f.z-mark.z)/elapsed;
            samples++;
          }
        });
      }
    }
    assert.ok(samples>15 && totalSpeed/samples<2.5,'ease onto the next mark while the sole is still clear');
  }
});

test('a retreat into a short ball leaves the outside foot behind the hips as it lands',()=>{
  for(const hz of [60,75,90,120])for(const side of [-1,1]){
    const step=createSteps(),brake=Math.round(1.23*hz)
    let x=0,z=0,last=0
    for(let j=0;j<=brake+10;j++){
      const rate=Math.max(0,Math.min(1,(brake+4-j)/4))
      x+=side*1.44*rate/hz
      z-=.94*rate/hz
      const foot=step(j/hz,x,z,side*.095,j>=brake-6,.08).feet[side>0?1:0]
      if(j>brake && j<=brake+6)assert.ok(z+foot.z<=last+.001,'avoid a forward kick before landing')
      if(j===brake+10)assert.equal(foot.lift,0)
      last=z+foot.z
    }
  }
})

test('the guiding hand closes progressively as the backhand volley comes up',()=>{
  const frame=new Object3D().quaternion,wrist=new Vector3(0,0,-1)
  const palm=(weight:number)=>backhandGrip(wrist.clone(),frame,-1,weight,'volley')
  assert.deepEqual(palm(0),wrist)
  assert.deepEqual(palm(.85),palm(1))
  assert.ok(palm(.1).distanceTo(wrist)>.16*palm(1).distanceTo(wrist))
  assert.ok(palm(.5).distanceTo(wrist)<.82*palm(1).distanceTo(wrist))
})

test('an airborne adjustment step carries through the start of a chase on either side',()=>{
  for(const side of [-1,1]){
    const step=createSteps()
    step(0,0,0,0,false)
    const trail=side>0?0:1
    const depth=(i:number,x=0,z=0)=>z+step(i/60,x,z,.115*side,i<=4,.115).feet[trail].z
    depth(1)
    depth(2)
    const third=depth(3),fourth=depth(4)
    const fifth=depth(5,.035*side,.008),sixth=depth(6,.07*side,.016)
    assert.ok(fifth-fourth>(fourth-third)*.5,'avoid stopping in midair')
    assert.ok(sixth>fifth && sixth-fifth<fifth-fourth,'ease into the new direction')
  }
})

test('the first diagonal recovery step slows before the shoe reaches the court',()=>{
  for(const hz of [60,75,90,120])for(const side of [-1,1]){
    const step=createSteps()
    let x=0,z=0,prevX=side*.194,prevZ=.175,speed=0,peak=0
    for(let j=0;j<=.29*hz;j++){
      const t=j/hz,rate=Math.min(1,Math.max(0,(t-.015)*6))
      x+=side*2.69*rate/hz
      z-=1.48*rate/hz
      const stride=step(t,x,z,-side*.095*Math.max(0,1-t*7),t<.12,.08*Math.max(0,1-t*3.3))
      const foot=stride.feet[side>0?1:0]
      const next=hz*Math.hypot(x+foot.x-prevX,z+foot.z-prevZ)
      if(t>.18)peak=Math.max(peak,hz*Math.abs(next-speed))
      prevX=x+foot.x
      prevZ=z+foot.z
      speed=next
    }
    assert.ok(peak<195,'spread the final slowdown over the descent')
    assert.ok(speed<.001,'the shoe takes weight on landing')
  }
})

test('the leading shoe settles gradually on a shallow diagonal back from a wide volley',()=>{
  for(const hz of [30,60,75,90,120])for(const side of [-1,1]){
    const step=createSteps()
    let x=0,z=0,lastX=-side*.194,lastZ=.19,speed=0,peak=0
    for(let j=0;j<=.26*hz;j++){
      const t=j/hz,run=Math.min(1,Math.max(0,(t-.012)/.135))
      x-=side*3.6*run/hz
      z-=1.31*run/hz
      const advance=.095*Math.min(1,Math.max(0,(.125-t)/.07))
      const {feet}=step(t,x,z,side*advance,t<.1,advance,t<.036)
      const foot=feet[side>0?0:1]
      const next=hz*Math.hypot(x+foot.x-lastX,z+foot.z-lastZ)
      if(t>.14)assert.ok((speed-next)*hz<210,'spread braking over the descent')
      peak=Math.max(peak,next)
      lastX=x+foot.x
      lastZ=z+foot.z
      speed=next
    }
    assert.ok(peak>6 && speed<.001,'complete the full push-off and hold the new foothold')
  }
})

test('the first step back after a slice slows progressively on the way down',()=>{
  for(const hz of [60,75,120])for(const side of [-1,1]){
    const step=createSteps()
    let x=0,z=0,lastX=0,lastZ=0,previous=0,peak=0
    let lastLift=0,landingSpeed=Infinity
    for(let frame=0;frame<=.3*hz;frame++){
      const time=frame/hz,ramp=Math.min(1,time/.145)
      x-=side*ramp*.72/hz
      z-=ramp*3.76/hz
      const {feet}=step(time,x,z,-side*.095*(1-ramp),ramp<1,.075*(1-ramp*.5))
      const foot=feet[side===1?1:0]
      const speed=frame?Math.hypot(x+foot.x-lastX,z+foot.z-lastZ)*hz:0
      assert.ok((previous-speed)*hz<300,'spread deceleration across the landing')
      if(lastLift>0 && !foot.air && !Number.isFinite(landingSpeed))landingSpeed=(lastLift-foot.lift)*hz
      lastLift=foot.lift
      peak=Math.max(peak,speed)
      lastX=x+foot.x
      lastZ=z+foot.z
      previous=speed
    }
    assert.ok(peak>6,'the player still pushes off into a full stride')
    assert.ok(landingSpeed>=0 && landingSpeed<.12,'the heel settles softly onto the court')
  }
})

test('the upper hand unwinds with the forearm on a backhand drop',()=>{
  const wrist=new Vector3(0,0,-1),frame=new Object3D().quaternion
  const hand=(support:number)=>backhandGrip(wrist.clone(),frame,-1,support,'drop')
  assert.deepEqual(hand(.8),hand(1))
  assert.deepEqual(hand(0),wrist)
  const seated=hand(.25).distanceTo(wrist)/hand(1).distanceTo(wrist)
  assert.ok(seated>.6 && seated<.7)
  assert.ok(hand(.005).distanceTo(wrist)>0)
})

test('topspin eases off the shoulder with the upper hand still guiding the handle',()=>{
  const arc=strokeTiming(.55,'topspin',false)
  assert.ok(arc.through>.32 && arc.through<.35,'extend the shot before folding the elbows')
  const mid=strokeTiming(.62,'topspin',false)
  assert.ok(mid.weight>.91 && mid.weight<.95,'keep the loop high and start the return before the elbow folds')
  const frame=new Object3D(),wrist=new Vector3(0,0,-1)
  const palm=(support:number)=>backhandGrip(wrist.clone(),frame.quaternion,-1,support,'topspin')
  const lower=(support:number)=>backhandGrip(wrist.clone(),frame.quaternion,1,support,'topspin')
  const guide=palm(.3).distanceTo(wrist)/palm(1).distanceTo(wrist)
  const hold=lower(.3).distanceTo(wrist)/lower(1).distanceTo(wrist)
  assert.ok(guide>.71 && guide<.76 && hold>.4 && hold<.5,'let the lower hand unwind first')
  assert.deepEqual(palm(.8),palm(1))
  assert.ok(palm(.75).distanceTo(palm(1))>0)
  assert.ok(palm(.005).distanceTo(wrist)>0)
  assert.deepEqual(palm(0),wrist)
})

test('drops soften before volleys and topspin unwinds into the ready grip',()=>{
  assert.equal(strokeTiming(.45,'drop',false).weight,1);
  assert.ok(strokeTiming(.5,'drop',false).weight<strokeTiming(.5,'volley',false).weight);
  const drop=strokeTiming(.55,'drop',false).through;
  assert.ok(drop>.78 && drop<.82 && drop<strokeTiming(.55,'volley',false).through);
  assert.ok(strokeTiming(.58,'topspin',false).through<.5);
  const frame=new Object3D().quaternion, wrist=new Vector3(0,-1,0);
  const roll=(weight:number)=>singleGrip(wrist.clone(),frame,'topspin',weight).angleTo(wrist);
  assert.equal(roll(0),0);
  assert.ok(roll(.016)>0 && roll(.016)<roll(.04),'keep rotating through the end of recovery');
  assert.equal(roll(1),roll(.65),'stay on the bevel through contact');
});

test('drives extend through contact before wrapping and a slice releases the bevel gradually',()=>{
  const finish=(stroke:string)=>strokeTiming(.35+.2,stroke,false);
  assert.ok(finish('drive').through<.48 && finish('topspin').through<finish('drive').through);
  assert.ok(finish('slice').through>finish('drive').through && finish('slice').through<.5);
  for(const shot of ['drive','topspin']){
    assert.equal(finish(shot).weight,1);
    assert.equal(strokeTiming(1,shot,false).weight,0);
    assert.deepEqual(strokeTiming(.55,shot,true),strokeTiming(.55,'slice',true));
  }
  const frame=new Object3D();
  const wrist=new Vector3(0,-1,0);
  const pressure=-singleGrip(wrist.clone(),frame.quaternion,'slice',.425).z;
  assert.ok(pressure>.73 && pressure<.76,'support the open face as the elbow folds');
  let last=0;
  for(let i=0;i<=120;i++){
    const {weight}=strokeTiming(.35+i/60,'slice',false);
    const grip=singleGrip(wrist.clone(),frame.quaternion,'slice',weight);
    const roll=Math.atan2(-grip.y,-grip.z);
    assert.ok(roll>=last && (roll-last)*120<12,'no sudden wrist turn as the slicing arm relaxes');
    last=roll;
  }
  assert.equal(last,Math.PI/2);
});

test('a late stop with both feet airborne lands under the hip before reopening the stance',()=>{
  for(const fps of [30,60,75,120])for(const side of [-1,1]){
    let landings=0;
    for(let stop=34;stop<100;stop++){
      const step=createSteps();
      let tick=0,x=0;
      const feet=step(0,0,0,0,false).feet;
      for(let frame=1;frame<=fps;frame++){
        const time=tick/150, start=x;
        const shoe=feet[0].air>feet[1].air?feet[0]:feet[1];
        const check=feet.every(f=>f.air>0) && shoe.air>.9;
        const mark=x+shoe.x,depth=shoe.z;
        for(;tick<Math.floor(frame*150/fps);tick++){
          x+=side*4.2*Math.max(0,Math.min(1,tick/21,(stop-tick)/18))/150;
        }
        step(tick/150,x,0,0,false);
        if(check && Math.abs(x-start)<.55*(tick/150-time)){
          assert.equal(shoe.air,0);
          assert.ok(Math.hypot(x+shoe.x-mark,shoe.z-depth)<.01,'hold the descending shoe on its mark');
          landings++;
        }
      }
      assert.ok(feet.every(f=>f.side*f.x>.12 && f.lift<1e-6));
    }
    assert.ok(landings>0);
  }
});

test('the guiding hand keeps its bevel longer than the lower hand during backhand recovery',()=>{
  const frame=new Object3D();
  frame.rotation.set(.2,.4,2.5);
  const wrist=new Vector3(0,0,-1).applyQuaternion(frame.quaternion);
  for(const side of [-1,1]){
    const at=(weight:number)=>backhandGrip(wrist.clone(),frame.quaternion,side,weight);
    assert.deepEqual(at(0),wrist);
    assert.equal(at(.75).distanceTo(at(1))<1e-6,side<0);
    assert.ok(at(.24).distanceTo(at(1))>at(.5).distanceTo(at(1)));
  }
});

test('the lower hand unwinds gradually during a two-handed follow-through',()=>{
  const frame=new Object3D(),wrist=new Vector3(0,0,-1);
  for(const shot of ['drive','topspin','lob']){
    const palm=(weight:number)=>backhandGrip(wrist.clone(),frame.quaternion,1,weight,shot);
    assert.deepEqual(palm(1),palm(.97),'hold the bevel through contact');
    assert.ok(palm(.9).distanceTo(palm(1))>0,'ease out before the elbow folds');
    assert.ok(palm(.06).distanceTo(wrist)>0,'finish the turn as the shaft comes back up');
    assert.deepEqual(palm(0),wrist);
  }
});

test('the shoulder starts extending before the arm straightens and preserves full reach',()=>{
  const span=.428;
  assert.equal(shoulderReach(.3,span),0);
  assert.equal(shoulderReach(.61,span),.61-span);
  let previous=0;
  for(let i=0;i<=200;i++){
    const distance=.328+i/1000;
    const reach=shoulderReach(distance,span);
    assert.ok(reach>=previous && reach-previous<=.001001);
    assert.ok(distance-reach<=span+1e-8);
    previous=reach;
  }
  const centred=shoulderReach(span,span);
  assert.ok(centred>0 && centred<.02);
  assert.ok(Math.abs(2*centred-shoulderReach(span-.001,span)-shoulderReach(span+.001,span))<.00001);
});

test('the upper shoe crosses clear while the lower shoe pushes off in a diagonal turn',()=>{
  for(const fps of [30,60,75,120])for(const side of [-1,1]){
    const step=createSteps(),feet=step(0,0,0,0,false).feet;
    let x=0,z=0,tick=0;
    for(let frame=1;frame<=fps*1.2;frame++){
      const marks=feet.map(f=>({x:x+f.x,z:z+f.z,lift:f.lift}));
      // Reverse lateral speed while still travelling towards the baseline.
      for(;tick<Math.floor(frame*150/fps);tick++){
        x+=side*4.2*Math.max(-1,Math.min(1,tick/21,(97-tick)/18))/150;
        z-=2.52/150;
      }
      step(tick/150,x,z,0,false);
      for(const [i,foot] of feet.entries()){
        const prev=marks[i];
        if(foot.lift<.02 && prev.lift<.02){
          assert.ok(Math.hypot(x+foot.x-prev.x,z+foot.z-prev.z)<.11,'keep the low foot close to its mark');
        }
      }
    }
  }
});

test('a slice comes back to ready with the same grip roll at different elbow angles',()=>{
  const frame=new Object3D(),hand=new Object3D();
  for(const wing of [-1,1]){
    frame.rotation.set(.22,wing*.3,wing*.8);
    const axis=new Vector3(1,0,0).applyQuaternion(frame.quaternion);
    const roll=(angle:number,weight:number)=>{
      const arm=new Vector3(Math.cos(angle),-Math.sin(angle),0).applyQuaternion(frame.quaternion);
      orientRallyGrip(hand,axis,singleGrip(arm,frame.quaternion,'slice',weight));
      return hand.quaternion.clone();
    };
    const early=strokeTiming(.51,'slice',false);
    assert.equal(strokeTiming(.44,'slice',false).weight,1,'hold the face just after contact');
    assert.ok(early.weight>.95 && early.weight<.97,'begin lifting while the arm is still extended');
    for(const weight of [.12,.38,.64,.85]){
      assert.ok(roll(.44,weight).angleTo(roll(1.3,weight))<1e-6);
    }
  }
});

test('a braking step carries the trailing shoe clear before loading it on either side',()=>{
  for(const fps of [30,60,120])for(const side of [-1,1]){
    const step=createSteps();
    const foot=step(0,0,0,0,false).feet.find(f=>f.side===-side)!;
    let previous=0;
    for(let i=1;i<=fps*.3;i++){
      const t=i/fps;
      step(t,side*Math.min(.2,t)*2.4,0,0,t>.2);
      if(t>.2)assert.ok(foot.lift<=previous,'finish the step without bouncing');
      if(i===fps*.2+fps/15)assert.ok(foot.lift>.02,'clear the court on the way across');
      previous=foot.lift;
    }
    assert.equal(foot.lift,0,'still down in time for contact');
  }
});

test('a lob lifts through the turn and lets the upper hand unwind before the elbow drops',()=>{
  const mid=strokeTiming(.55,'lob',false);
  assert.ok(mid.through>.4 && mid.through<.5 && mid.weight<1);
  const frame=new Object3D();
  frame.rotation.set(.2,.4,2.5);
  const wrist=new Vector3(0,0,-1).applyQuaternion(frame.quaternion);
  for(const side of [-1,1]){
    const hand=(weight:number,stroke='lob')=>backhandGrip(wrist.clone(),frame.quaternion,side,weight,stroke);
    assert.deepEqual(hand(1),hand(1,'drive'));
    assert.deepEqual(hand(0),wrist);
    if(side<0){
      const firstTurn=hand(.85).angleTo(hand(1))
      assert.ok(firstTurn>0 && firstTurn<.04,'start easing the palm off the bevel as the lob comes down')
    }
    assert.equal(hand(.25).distanceTo(wrist)<hand(.25,'drive').distanceTo(wrist),side<0);
  }
});
