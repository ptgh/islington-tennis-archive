import test from 'node:test';
import assert from 'node:assert/strict';
const {serverForPoint,matchWinner,targetIsIn,pointerTarget,canQueueReturn}=await import(new URL('../../public/games/tie-break/rules.js',import.meta.url).href);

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
