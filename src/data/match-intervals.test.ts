import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { walkingRacquet } from '../scene/miniTennisMotion.ts';

const {intervals,rollPath,changeEnds}=await import(new URL('../../public/games/tie-break/intervals.js',import.meta.url).href);
const {newMatch,award,server:serving}=await import(new URL('../../public/games/tie-break/match.js',import.meta.url).href);

// Use the actual scoring transition. The first point in a set keeps the
// server and swaps service boxes. Let either player wait for a human input.
function fixture(server=0,seed=7){
  const sign=server?-1:1;
  const g={
    match:newMatch('set',server),venue:'local',level:'social',twoPlayer:true,
    time:0,timer:0,phase:'serve-wait',server,score:[0,0],rally:3,
    who:[{x:11.6,y:1.6,moved:0},{x:-11.3,y:-3,moved:0}],
    ball:{x:-11.2*sign,y:-2.2,z:.22,vx:-20*sign,vy:2,vz:-5,by:server,held:false}
  };
  const life=intervals(seed);
  life.reset(g);
  life.skip();
  function end(){
    g.score[1-server]++;
    life.finish(g,'out',award(g.match,1-server,'out',0));
    g.phase='point-end';
  }
  function frame(time:number,still=false){
    const waiting=time>=1.7;
    if(!waiting)return life.sample({...g,time,timer:time},still);
    const who=g.who.map((p,i)=>({...p,x:(i?-1:1)*(i===server?11.4:11.8),y:(i===server?-1.6:3)*sign}));
    const ball={x:10.95*sign,y:-1.6*sign-.42,z:1.15,held:true,by:server,vx:0,vy:0,vz:0};
    return life.sample({...g,who,ball,time,timer:time-1.7,phase:'serve-wait'},still);
  }
  return {g,life,end,frame};
}

test('court details leave the scored point and the next live ball untouched',t=>{
  const {g,life,frame}=fixture();
  g.score[1]++;
  const result=award(g.match,1,'out',0);
  const snapshot=structuredClone(g);
  t.mock.method(Math,'random',()=>assert.fail('presentation consumed gameplay randomness'));
  life.bounce(g,g.ball);
  life.finish(g,'out',result);
  const held=frame(.55);
  assert.deepEqual(frame(.55),held,'a paused redraw repeats exactly');
  assert.ok(held.wear>0);
  assert.ok(held.poses);
  assert.ok(!frame(.55,true).poses,'no walking under reduced motion');
  assert.deepEqual(g,snapshot);
  life.skip();
  const quiet=frame(2);
  assert.ok(!quiet.poses && !quiet.ball && !quiet.press && !quiet.hidden);
  assert.ok(!quiet.rest.some((p:{strings:number})=>p.strings));
  const live=life.sample({...g,phase:'rally'},false);
  assert.ok(!live.poses && !live.ball && !live.rest);
  assert.deepEqual(g,snapshot);
});

test('an out ball reaches the first fence, a net ball falls back on the hitting side',()=>{
  for(const by of [0,1]){
    const {life,g}=fixture(by),sign=by?-1:1;
    const {stop}=rollPath(g.ball,false);
    assert.ok(Math.abs(stop.x+sign*13.08)<1e-6 && Math.abs(stop.y)<8.4);
    const wide=rollPath({...g.ball,y:5,vy:21,vx:-4*sign},false).stop;
    assert.ok(Math.abs(wide.y-8.28)<1e-6 && Math.abs(wide.x)<13.2);
    Object.assign(g.ball,{x:sign*.02,z:.82,vx:sign*1.25});
    life.finish(g,'net');
    g.phase='fault-wait';
    const hit=life.sample(g,false);
    assert.deepEqual(hit.netHit,{at:0,y:g.ball.y,z:.82,by});
    const rest=life.sample({...g,time:.9,timer:.9},false);
    assert.ok(rest.ball.x*sign>0 && rest.ball.x*sign<1.5 && rest.ball.z<.1);
    assert.ok(!rest.poses,'a first fault does not start a collection walk');
  }
});

test('the scuff records a hard landing in match time and survives a soft bounce, then resets',()=>{
  const {g,life}=fixture();
  const soft={...g.ball,vx:-7};
  life.bounce(g,soft);
  assert.ok(!life.sample(g,false).mark);
  g.time=3;
  life.bounce(g,g.ball);
  g.time=4;
  life.bounce(g,soft);
  const {x,y,vx,vy}=g.ball;
  assert.deepEqual(life.sample(g,false).mark,{x,y,at:3,angle:Math.atan2(vy,vx)});
  life.finish(g,'net');
  g.match=newMatch('set',1);
  const fresh=life.sample(g,false);
  assert.equal(fresh.wear,0);
  assert.ok(!fresh.mark && !fresh.netHit && !fresh.spare);
});

test('both collectors stay on their side and send the ball over the net with one bounce',()=>{
  for(const server of [0,1]){
    const {end,frame}=fixture(server);
    end();
    let picked=false,crossed=false,bounces=0,low=false;
    for(let i=0;i<=1200;i++){
      const view=frame(i/120);
      if(!view.poses)break;
      assert.ok(view.poses[0].x>0 && view.poses[1].x<0);
      if(view.inHand!=null){
        assert.equal(view.inHand,1-server);
        picked=true;
      }else if(picked && view.ball){
        const {x,z}=view.ball;
        if(Math.abs(x)<.1){assert.ok(z>1.1);crossed=true;}
        if(z<.12 && !low){assert.ok(crossed);bounces++;}
        low=z<.12;
      }
    }
    assert.equal(bounces,1);
  }
});

test('a short reversal turns before striding, then the free hand comes up into the pass',()=>{
  for(const server of [0,1]){
    const {g,end,frame}=fixture(server);
    const sign=server?1:-1, i=1-server;
    Object.assign(g.who[i],{x:sign*11.3,y:0,swing:.5});
    Object.assign(g.ball,{x:sign*12.8,y:0,vy:0});
    end();
    assert.equal(frame(.24).poses[i].settled,0,'let the stroke unwind first');
    let stride=false, picked=false, passed=false;
    for(let k=0;k<360;k++){
      const view=frame(k/120),p=view.poses[i];
      if(p.walking===1){
        assert.ok(Math.cos(p.yaw-p.heading)>.999);
        stride=true;
      }
      if(view.inHand===i){
        assert.equal(p.lower,1);
        assert.ok(stride);
        if(!picked)assert.ok(p.bend>.99);
        picked=true;
      }else if(picked){
        assert.ok(p.throw>.99 && p.lower===1);
        assert.ok(Math.hypot(view.ball.x-p.release.x,view.ball.y-p.release.y)<.12);
        assert.ok(Math.sin(p.yaw)*sign<-.99);
        passed=true;
        break;
      }
    }
    assert.ok(passed);
  }
});

test('the racquet sweeps clear of the body before a pickup with either carry',()=>{
  for(const seed of [7,17]){
    const {end,frame}=fixture(0,seed);
    end();
    const ready=new Vector3(.17,.98,1.02).normalize();
    let previous=ready, low=false, resumed=false;
    for(let k=0;k<300;k++){
      const p=frame(k/60).poses?.[1];
      if(!p)break;
      const axis=walkingRacquet(ready.clone(),p.carry,1-p.lower,p.settled);
      assert.ok(axis.angleTo(previous)<.16,'no instant change of grip');
      assert.ok(Math.abs(axis.length()-1)<1e-8);
      if(p.bend>.5){assert.ok(axis.y<-.5);low=true;}
      if(low && axis.y>.6)resumed=true;
      previous=axis;
    }
    assert.ok(resumed);
  }
});

test('a ball left by the fence stays clear of play for one or two points',()=>{
  let left=0;
  for(let seed=1;seed<=40;seed++){
    const {g,life,end,frame}=fixture(0,seed);
    g.rally=19;
    Object.assign(g.ball,{x:-8,y:5,vy:21,vx:-4});
    end();
    const {duration}=rollPath(g.ball,false);
    const view=frame(duration+.01);
    if(!view.hidden)continue;
    left++;
    assert.ok(view.spare && Math.abs(view.spare.y)>7.85,'the spare remains visible during the lean');
    life.skip();
    const next=frame(2);
    assert.notEqual(next.number,view.spare.index);
    assert.equal(next.wear,0);
    assert.deepEqual(next.spare,view.spare);
    Object.assign(g.ball,{x:-11.2,y:-2,vy:0,vx:-20});
    for(let i=1;i<=2;i++){
      g.time+=6;
      end();
      life.skip();
    }
    assert.ok(!life.sample(g,false).spare);
  }
  assert.ok(left>0 && left<20);
});

test('the server bounces three times then holds, and only the waiting receiver tends the strings',()=>{
  for(const server of [0,1]){
    let fixes=0;
    for(let seed=1;seed<=40;seed++){
      const {end,frame}=fixture(server,seed);
      end();
      let bounces=0,low=false,fixing=false;
      for(let i=0;i<15*30;i++){
        const view=frame(i/30);
        if(!view.rest)continue;
        if(view.ball?.z<.35 && !low)bounces++;
        low=view.ball?.z<.35;
        assert.equal(view.rest[server].strings,0);
        if(view.rest[1-server].strings){
          assert.ok(!view.ball && !view.poses);
          fixing=true;
        }
      }
      if(fixing)fixes++;
      assert.equal(bounces,3);
      assert.ok(!frame(16).ball);
    }
    assert.ok(fixes>6 && fixes<26,'intermittent string checks across seeded matches');
  }
});

test('a long rally adds a brief lean, then stronger breathing which settles over time',()=>{
  const {g,end,frame}=fixture();
  g.rally=19;
  end();
  assert.ok(frame(.65).poses[1].rest>.8);
  assert.equal(frame(2).poses[1].rest,0);
  const peak=(start:number)=>Math.max(...Array.from({length:90},(_,i)=>Math.abs(frame(start+i/30).rest[1].breath)));
  assert.ok(peak(10)>peak(40));
});

test('changes use completed games, the set just finished and the current tie-break score',()=>{
  const set=newMatch('three',0);
  set.points=[3,2];
  assert.equal(changeEnds(set,award(set,1,'winner',0)),false,'ordinary deuce is also six points');
  for(let game=1;game<=7;game++){
    set.points=game===2?[0,3]:[3,0];
    const result=award(set,game===2?1:0,'winner',0);
    assert.equal(changeEnds(set,result),game%2===1);
  }
  assert.deepEqual(set.sets,[[6,1]]);
  assert.deepEqual(set.games,[0,0]);
  set.games=[4,5];
  set.points=[0,3];
  assert.equal(changeEnds(set,award(set,1,'winner',0)),false,'ten-game set');
  set.games=[5,6];
  set.points=[3,0];
  assert.equal(changeEnds(set,award(set,0,'winner',0)),false,'entering the breaker');
  const firstSet=newMatch('three',0);
  firstSet.games=[6,6];
  firstSet.points=[6,1];
  assert.equal(changeEnds(firstSet,award(firstSet,0,'winner',0)),true,'a completed 7–6 set is thirteen games');
  for(const m of [set,newMatch('tie-break',0)]){
    for(let point=1;point<=14;point++){
      const result=award(m,point<=12?point%2:0,'winner',0);
      assert.equal(changeEnds(m,result),point===6||point===12);
    }
    assert.equal(m.winner,0);
  }
});

test('both players round the post, drink standing after game one and sit by the bags after game three',()=>{
  const {g,life}=fixture();
  for(let game=1;game<=3;game++){
    g.match.points=[3,0];
    g.score[0]+=4;
    life.finish(g,'winner',award(g.match,0,'winner',0));
    const next=serving(g.match);
    function at(t:number,still=false){
      if(t<1.7)return life.sample({...g,time:g.time+t,timer:t,phase:'point-end'},still);
      const sign=next?-1:1;
      const ball={x:10.95*sign,y:1.6*sign-.42,z:1.15,held:true,by:next,vx:0,vy:0,vz:0};
      return life.sample({...g,time:g.time+t,timer:t-1.7,phase:'serve-wait',server:next,ball},still);
    }
    if(game!==2){
      const reduced=at(.9,true);
      assert.ok(reduced.change && !reduced.poses);
      assert.equal(at(.9).can.i,next);
      const drank=[false,false],crossed=[false,false],sat=[0,0];
      let bounces=0,low=false;
      for(let step=0;step<18*60;step++){
        const view=at(step/60);
        if(!view.change){
          if(view.ball?.z<.23 && !low)bounces++;
          low=view.ball?.z<.23;
          continue;
        }
        const [a,b]=view.poses;
        assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>.6);
        for(const i of [0,1]){
          const p=view.poses[i];
          if(Math.abs(p.x)<.35)assert.ok(Math.abs(p.y)>6.5,'clear the tape and its post');
          if(p.drink>.8){
            assert.equal(p.walking,0);
            drank[i]=true;
          }
          if(p.sit>.8){
            assert.ok(Math.abs(Math.abs(p.x)-2.65)<.2 && p.y<-7);
            sat[i]++;
          }
          if((i?1:-1)*p.x>10)crossed[i]=true;
        }
      }
      assert.ok(drank.every(Boolean) && crossed.every(Boolean));
      assert.ok(sat.every(n=>game===1?n===0:n>2*60));
      assert.equal(bounces,3,'the server starts bouncing only after the walk is complete');
      assert.ok(!at(18).change && at(18).wear===0);
    }else assert.ok(!at(.9).change);
    life.skip();
    assert.ok(!at(1).change && !at(1).poses);
    g.server=next;
    g.time+=20;
  }
});

test('the coin reflects the existing server, then the server opens the can and play can cut either short',()=>{
  for(const server of [0,1])for(const still of [false,true]){
    const {g,life}=fixture(server);
    const at=(time:number)=>life.sample({...g,time},still);
    for(const time of [.6,1.35]){
      life.reset(g);
      const view=at(time);
      assert.ok(view.opening && view.hidden);
      assert.ok(view.poses[0].x>0 && view.poses[1].x<0);
      assert.equal(view.poses[0].walking+view.poses[1].walking,0);
      if(time<1){
        assert.equal(view.coin.server,serving(g.match));
        assert.ok(!view.can);
      }else{
        assert.equal(view.can.i,serving(g.match));
        assert.ok(!view.coin);
      }
      life.skip();
      const skip=at(time);
      assert.ok(!skip.opening && !skip.poses && !skip.coin && !skip.can && !skip.hidden);
    }
    life.reset(g);
    assert.equal(!!at(3).opening,!still);
    assert.ok(!at(7).opening);
    assert.equal(serving(g.match),server);
  }
});

test('the winning point is final immediately while the handshake precedes the visible result',()=>{
  for(const still of [true,false]){
    const {g,life}=fixture();
    g.match=newMatch('tie-break',0);
    g.match.points=[6,4];
    g.score=[7,4];
    g.phase='over';
    life.reset(g);
    life.skip();
    const result=award(g.match,0,'winner',0);
    assert.equal(result,'Match');
    const score=structuredClone(g.match);
    life.finish(g,'winner',result);
    let shook=false,shown=false;
    for(let step=0;step<8*60;step++){
      const view=life.sample({...g,time:step/60},still);
      if(!view.closing){
        assert.ok(shook,'the result waits for both hands');
        shown=true;
        break;
      }
      const [a,b]=view.poses;
      assert.ok(!view.change && a.x>0 && b.x<0);
      if(still)assert.ok(!a.walking && !b.walking);
      if(a.shake>.9 && b.shake>.9){
        assert.ok(a.x-b.x<1.2 && Math.abs(a.y-b.y)<.1);
        shook=true;
      }
    }
    assert.ok(shown);
    assert.deepEqual(g.match,score);
    life.skip();
    assert.ok(!life.sample(g,still).closing);
    assert.equal(g.match.winner,0);
  }
});

test('only the two harder solo rivals send the runner, who gives up the ball before play resumes',()=>{
  for(const level of ['social','club','expert'])for(const twoPlayer of [true,false]){
    const {g,life,end,frame}=fixture();
    Object.assign(g,{level,twoPlayer});
    end();
    const staffed=!twoPlayer && level!=='social';
    assert.equal(!!frame(1).runner,staffed);
    assert.ok(!frame(1,true).runner);
    if(!staffed)continue;
    let sent=false,bounces=0,low=false;
    for(let i=0;i<750;i++){
      const view=frame(i/100);
      if(!view.runner)continue;
      if(view.runner.phase>2.66 && view.ball){
        sent=true;
        assert.equal(view.runner.next,0);
        if(view.ball.z<.12 && !low)bounces++;
        low=view.ball.z<.12;
      }
    }
    assert.ok(sent && !frame(8).runner);
    assert.equal(bounces,1);
    life.skip();
    assert.ok(!frame(1).runner);
  }
});

test('a solo rival is ready at the existing toss deadline even after an odd game',()=>{
  const {g,life}=fixture();
  g.twoPlayer=false;
  g.match.points=[3,0];
  life.finish(g,'winner',award(g.match,0,'winner',0));
  const view=life.sample({...g,time:1.1,phase:'point-end'},false);
  assert.ok(view.signal && view.poses.every((p:{drink:number})=>p.drink>.4));
  g.server=serving(g.match);
  assert.equal(g.server,1);
  const at=(timer:number)=>life.sample({...g,time:1.7+timer,timer},false);
  assert.deepEqual([.1,.35,.61].map(t=>at(t).bounces),[1,2,3]);
  assert.ok(!at(.84).poses && !at(.84).ball);
  life.reset(g);
  assert.ok(life.sample({...g,time:.15},false).coin);
  assert.ok(life.sample({...g,time:.56},false).can);
  assert.ok(!life.sample({...g,time:.84},false).poses);
});
