import test from 'node:test'
import assert from 'node:assert/strict'

const {moveAim,moveDrag,padAim,pointerTarget,serveRange,placementLabel,serveTargets}=await import(new URL('../../public/games/tie-break/rules.js',import.meta.url).href)

test('held placement matches the six practice serves and the visible shot after clipping',()=>{
 for(const target of serveTargets){
  const spot=pointerTarget(target,true,-Math.sign(target.y))
  assert.equal(placementLabel(spot),target.label)
 }
 for(const side of [-1,1]){
  const wing=side>0?'left':'right'
  const drop=pointerTarget({x:-9,y:side*4},false,side,'drop')
  const lob=pointerTarget({x:-3,y:side*4},false,side,'lob')
  assert.equal(placementLabel(drop,true),'Short '+wing)
  assert.equal(placementLabel(lob,true),'Deep '+wing)
  assert.equal(placementLabel(lob,false),'Deep')
 }
 assert.equal(placementLabel(pointerTarget({x:-6,y:0},false,1,'drive'),true),'Mid-court centre')
})

test('the held serve highlight fits all four reachable corners on both sides',()=>{
 for(const side of [-1,1])for(const x of [-11,0])for(const y of [-5,5]){
  const spot=pointerTarget({x,y},true,side,'lob')
  assert.equal(spot.x,x<0?serveRange.deep:serveRange.short)
  const edge=-side*serveRange.offset+Math.sign(y)*serveRange.width/2
  assert.ok(Math.abs(spot.y-edge)<1e-6)
  assert.equal(Math.sign(spot.y),-side)
 }
})

test('sideways and clipped key nudges keep the original placement behind a drop or lob preview',()=>{
 for(const [style,previewDepth,blocked] of [['drop',-8.6,'ArrowUp'],['lob',-3.2,'ArrowDown']] as const){
  const visible=pointerTarget({x:previewDepth,y:0},false,1,style)
  const preview={...visible,style,previewDepth}
  assert.equal(moveAim(preview,blocked,1,true).x,previewDepth)
  const across=moveAim(preview,'ArrowLeft',1,true)
  assert.equal(across.x,previewDepth)
  assert.equal(across.y,.2)
  assert.deepEqual(pointerTarget(across,false,1,style),{...visible,y:.2})
  const inward=moveAim(preview,blocked==='ArrowUp'?'ArrowDown':'ArrowUp',1,true)
  assert.equal(inward.x,visible.x+(style==='drop'?.2:-.2))
 }
})

test('either controller can reverse off the visible limit immediately and a queued stroke keeps its own depth',()=>{
 for(const end of [-1,1]){
  const locked={style:'drop',x:-4.6*end,y:1,serve:false}
  const preview={...locked,previewDepth:-9}
  assert.equal(padAim(preview,1,0,.05,1,end).x,-9)
  assert.equal(padAim(preview,0,-end,.05,1,end).x,-9)
  assert.equal(padAim(preview,0,end,.05,1,end).x,-4.6+.45)
  assert.equal(padAim(locked,1,0,.05,1,end).x,-4.6)
  const diagonal=padAim(preview,-end,0,.05,1,end,{elevation:.67,x:1,y:1})
  assert.equal(diagonal.x,-9)
  assert.notEqual(diagonal.y,1)
 }
})

test('changing shot over a direct drag preserves drive depth while adjusting width',()=>{
 for(const [style,depth,inward] of [['drop',-8.6,-4],['lob',-3.2,-9]] as const){
  for(const pointerType of ['touch','mouse'])for(const touchHeight of [undefined,90]){
   const start={x:depth,y:0,touchHeight}
   const target={...pointerTarget(start,false,1,'drive'),style:'drive'}
   const drag={start,target,still:pointerType==='touch',x:0,y:0}
   const move=(x:number,y:number,raw?:number)=>moveDrag(drag,{...start,x,y},1,
     {pointerType,type:'pointermove',clientX:-8*y,clientY:8*(x-depth)},true,raw)
   const first=move(depth,1,depth)
   Object.assign(drag.target,pointerTarget(first,false,1,style),{style})
   const across=move(depth,2,first.x)
   assert.deepEqual(pointerTarget(across,false,1,'drive'),{x:depth,y:2,serve:false})
   assert.equal(pointerTarget(across,false,1,style).x,drag.target.x)
   const adjusted=move(inward,2,across.x)
   assert.equal(adjusted.x,inward,'intentional depth changes still land under the pointer')
   const edge=move(depth,2,adjusted.x)
   assert.equal(edge.x,pointerTarget(start,false,1,style).x,'returning to the limit updates depth')
   assert.equal(move(depth,3).x,edge.x,'a queued return stays inside its selected range')
  }
 }
})
