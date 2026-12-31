import * as THREE from 'three'

/** One small texture for all five shot counts and the unlit panel. Only
 * the UVs change on contact, so the canvas never redraws during a rally. */
export function createClubRallyBoards(club:'wimbledon'|'queens', frames:THREE.Matrix4[]) {
  const canvas=document.createElement('canvas')
  canvas.width=320;canvas.height=6*120
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  ctx.fillStyle=club==='wimbledon'?'#102d27':'#101f38'
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.textBaseline='middle'
  for(let n=1;n<=5;n++){
    const y=n*120
    ctx.fillStyle='#e0be7b'
    ctx.lineWidth=3;ctx.strokeStyle=ctx.fillStyle
    ctx.strokeRect(6,y+6,308,108)
    ctx.fillStyle='#fff7dc';ctx.font='bold 52px sans-serif'
    ctx.fillText('RALLY',22,y+49,174)
    ctx.fillStyle='#e1ef79';ctx.font='bold 102px sans-serif'
    ctx.fillText(String(n),227,y+67)
    for(let i=0;i<5;i++){
      ctx.fillStyle=i<n?'#e1ef79':'#516863'
      ctx.fillRect(25+35*i,y+81,27,13)
    }
  }
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  const geometry=new THREE.BufferGeometry()
  const positions:number[]=[],indices:number[]=[]
  const uv=new THREE.BufferAttribute(new Float32Array(8*frames.length),2)
  frames.forEach((frame,i)=>{
    const face=new THREE.PlaneGeometry(2.88,1.06)
    face.rotateX(-Math.atan(.4)).translate(0,.185+.765,.50).applyMatrix4(frame)
    positions.push(...face.getAttribute('position').array)
    for(const index of face.index!.array)indices.push(4*i+index)
    face.dispose()
  })
  geometry.setIndex(indices)
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',uv)
  const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({map}))
  mesh.name='Show court rally counts'
  const counters=Array.from({length:frames.length/2},(_,court)=>{
    let current=-1
    return (shots:number)=>{
      if(current===shots)return
      current=shots
      // Each pair of end panels follows one court, including after a long pause.
      for(let i=0;i<8;i++)uv.setXY(8*court+i,i%2,1-(shots+(i%4<2?0:1))/6)
      uv.needsUpdate=true
    }
  })
  return {mesh,counters,dispose:()=>map.dispose()}
}
