import test from 'node:test'
import assert from 'node:assert/strict'

const {moveAim,padAim,pointerTarget}=await import(new URL('../../public/games/tie-break/rules.js',import.meta.url).href)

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
