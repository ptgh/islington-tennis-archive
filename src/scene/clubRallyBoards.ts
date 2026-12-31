import * as THREE from 'three'

// Both cabinets face into the court, so the centre of the backboard is
// always to local +X. The panel sits 10 cm in from the end padding axis.
export function clubNameplate(centre:number) {
  return new THREE.PlaneGeometry(8.2,1.08).translate(centre,.905,0)
}

/** Share one texture between the rally counts and the end lettering.
 * Only the UVs change on contact, so the canvas never redraws during play. */
export function createClubRallyBoards(club:'wimbledon'|'queens', frames:{placement:THREE.Matrix4; centre:number}[]) {
  const canvas=document.createElement('canvas')
  const names=6*120,strip=42
  canvas.width=320;canvas.height=names+2*strip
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
  // A narrow line of club paint between the baseline attendants. The
  // second version dims with the counter on courts without night lighting.
  for(const dark of [false,true]){
    const y=names+(dark?1.5:.5)*strip
    ctx.globalAlpha=dark?.23:1
    ctx.fillStyle=club==='wimbledon'?'#174934':'#203d69'
    ctx.fillRect(0,y-strip/2,320,strip)
    ctx.fillStyle='#fff4d9';ctx.textAlign='center'
    ctx.font=club==='wimbledon'?'bold 32px Georgia, serif':'bold 27px Georgia, serif'
    ctx.fillText(club==='wimbledon'?'WIMBLEDON':'THE QUEEN’S CLUB',160,y+2,246)
    for(const x of [17,303]){
      ctx.strokeStyle=club==='wimbledon'?'#dfc3f2':'#f5dea5'
      ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2)
      ctx.moveTo(x-6,y-8);ctx.quadraticCurveTo(x+5,y-5,x+6,y+8)
      ctx.moveTo(x-6,y-8);ctx.quadraticCurveTo(x-5,y+5,x+6,y+8)
      ctx.stroke()
    }
  }
  const map=new THREE.CanvasTexture(canvas)
  map.colorSpace=THREE.SRGBColorSpace
  const geometry=new THREE.BufferGeometry()
  const positions:number[]=[],indices:number[]=[]
  const uv=new THREE.BufferAttribute(new Float32Array(16*frames.length),2)
  const panel=(face:THREE.PlaneGeometry,frame:THREE.Matrix4)=>{
    const start=positions.length/3
    face.applyMatrix4(frame)
    positions.push(...face.getAttribute('position').array)
    for(const index of face.index!.array)indices.push(start+index)
    face.dispose()
  }
  frames.forEach(({placement,centre})=>{
    panel(new THREE.PlaneGeometry(2.88,1.06).rotateX(-Math.atan(.4)).translate(0,.185+.765,.50),placement)
    panel(clubNameplate(centre),placement)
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
      for(let i=0;i<16;i++){
        const bottom=i%4<2?0:1
        const y=i%8<4 ? (shots+bottom)*120 : names+((shots?0:1)+bottom)*strip
        uv.setXY(16*court+i,i%2,1-y/canvas.height)
      }
      uv.needsUpdate=true
    }
  })
  return {mesh,counters,dispose:()=>map.dispose()}
}
