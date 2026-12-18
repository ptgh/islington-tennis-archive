import test from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { venues } from './venues.ts'

test('overview-only startup releases the artwork after the overview settles, even if detail was cancelled',async t=>{
 const oldWindow=Object.getOwnPropertyDescriptor(globalThis,'window'),oldDocument=Object.getOwnPropertyDescriptor(globalThis,'document')
 Object.defineProperty(globalThis,'window',{configurable:true,value:{matchMedia:()=>({matches:false})}})
 Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>null})}})
 try{
  // Import with browser-style sliced builds: cancelled fetches cannot mark a tile ready.
  const {createIslington}=await import('../scene/createIslington.ts')
  t.mock.method(globalThis,'fetch',(_input:unknown,init?:RequestInit)=>new Promise((_resolve,reject)=>{
   init?.signal?.addEventListener('abort',()=>reject(new DOMException('Cancelled','AbortError')),{once:true})
  }))
  for(const outcome of ['loaded','failed'] as const)for(const overviewFirst of [false,true])await t.test(`${outcome}, overview ${overviewFirst?'before':'after'} view update`,async()=>{
   let settleOverview:(success?:boolean)=>void=()=>{}
   const loader=t.mock.method(THREE.TextureLoader.prototype,'load',(_url:string,onLoad?:(texture:THREE.Texture)=>void,_progress?:unknown,onError?:(error:unknown)=>void)=>{
    const texture=new THREE.Texture()
    if(_url.includes('islington-overview'))settleOverview=(success=outcome==='loaded')=>success?onLoad?.(texture):onError?.(new Error('Unavailable'))
    return texture
   })
   const world=createIslington(venues)
   let ready=false
   void world.ready.then(()=>{ready=true})
   try{
    const base=world.root.getObjectByName('Whole Islington continuous base')!
    assert.equal(base.visible,false,'a pending image must not cover the shaded ground')
    if(overviewFirst){settleOverview();await Promise.resolve();assert.equal(ready,false,'requested street detail still gates startup')}
    // A wide landscape view needs more detail cells than the budget allows.
    const camera=new THREE.OrthographicCamera(-500,500,500,-500,.1,2000),target=world.anchors.get('highbury-fields')!
    camera.position.copy(target).add(new THREE.Vector3(0,1000,1));camera.lookAt(target);camera.updateProjectionMatrix();camera.updateMatrixWorld()
    world.updateView(camera,1,target,844)
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(world.status.loading,0,'obsolete detail requests were cancelled')
    if(!overviewFirst){assert.equal(ready,false,'wait for the overview');settleOverview()}
    await Promise.resolve()
    assert.equal(ready,true,'the usable overview must not remain behind the loading screen')
    assert.equal(world.status.loaded,0,'no detailed cell was needed')
    assert.equal(world.status.failed,outcome==='failed'?1:0,'retain the existing retry state')
    assert.equal(base.visible,outcome==='loaded')
    if(outcome==='failed'){
     world.retry()
     assert.equal(base.visible,false,'the ground remains visible during a retry')
     settleOverview(true)
     assert.equal(base.visible,true)
     assert.equal(world.status.failed,0)
    }
   }finally{world.dispose();loader.mock.restore()}
  })
 }finally{
  if(oldWindow)Object.defineProperty(globalThis,'window',oldWindow);else Reflect.deleteProperty(globalThis,'window')
  if(oldDocument)Object.defineProperty(globalThis,'document',oldDocument);else Reflect.deleteProperty(globalThis,'document')
 }
})
