import test from 'node:test';
import assert from 'node:assert/strict';
const {serverForPoint,matchWinner,targetIsIn,PACES,comfortableTarget,canQueueReturn}=await import(new URL('../../public/games/tie-break/rules.js',import.meta.url).href);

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
test('mini tennis pace levels progress without changing court dimensions or scoring',()=>{
 assert.deepEqual(Object.keys(PACES),['relaxed','club','quick']);
 assert.ok(PACES.relaxed.speed<PACES.club.speed&&PACES.club.speed<PACES.quick.speed);
 assert.ok(PACES.relaxed.botSpeed<PACES.club.botSpeed&&PACES.club.botSpeed<PACES.quick.botSpeed);
});

test('relaxed returns stay inside the lines while other paces retain the timing challenge',()=>{
 for(const y of [-6.4,-4.6,0,4.6,6.4])assert.ok(targetIsIn({y:comfortableTarget(y,'relaxed'),serve:false},1));
 assert.equal(comfortableTarget(6.4,'club'),6.4);
 assert.equal(comfortableTarget(-6.4,'quick'),-6.4);
});
test('only a slightly early incoming return can queue a swing',()=>{
 const ball={by:1,hit:false,t:1,wS:1.15};
 assert.ok(canQueueReturn('rally',ball));
 assert.equal(canQueueReturn('rally',{...ball,wS:1.3}),false);
 assert.equal(canQueueReturn('rally',{...ball,by:0}),false);
 assert.equal(canQueueReturn('rally',{...ball,hit:true}),false);
 assert.equal(canQueueReturn('rally',{...ball,t:1.2}),false);
 assert.equal(canQueueReturn('point-end',ball),false);
 assert.equal(canQueueReturn('rally',null),false);
});
