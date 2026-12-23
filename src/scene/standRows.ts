// Layout in stand-local metres. +Z points up the rake, the seats face -Z.
type Place = (x:number,z:number,angle:number,aisle:boolean)=>void

// The first row clears all four corners of the mapped court apron. The
// final row has to fit inside the brick drum or the outer stand's skirt.
export const ovalStands = {
  numberOne: { x:12.35, z:20.35, run:1.36, rise:.6, first:.63, sides:64 },
  smaller:   { x:18, z:23.65, run:1.46, rise:.48, first:.55, sides:48 },
} as const

// Both parked packs run away from the opening. Each truss sits half a
// pitch inside the fixed roof, including the carriage at either end.
export const parkedRoofs = {
  centre:    { halfSpan:22.3, opening:29, pitch:.72, ribs:8 },
  numberOne: { halfSpan:17, opening:30, pitch:.8, ribs:6 },
} as const

/** The east stand ends at the inner edges of the two raised end decks.
 * Fit complete bays between corners. Short returns only need a guard. */
export function queensGalleryBays(place:(x:number,z:number,angle:number,width:number,deck:number,under:number)=>void){
  const west=-24.36,east=29.94,inner=35.8,outer=38
  const depth=2*inner/18, width=(east-west)/14
  for(let i=0;i<18;i++)place(east,(i+.5)*depth-inner,Math.PI/2,depth,4.85,4.18)
  for(const side of [-1,1]){
    for(let i=0;i<14;i++)place(west+(i+.5)*width,side*outer,0,width,5.2,4.85)
    for(const x of [west,east])place(x,side*(inner+outer)/2,Math.PI/2,outer-inner,5.2,0)
  }
}

/** In the arena frame, the pavilion balcony reaches X=-12.8 and the hall
 * starts at X=-26. Leave the two lowest end rows clear of the balcony. */
export function queensEnd(row:number){
  const left=row<2?-12.5:Math.max(-24.5,-19-row*1.7)
  const right=19+row*1.7-.95
  return {left,right}
}

/** Keep the stair runs aligned across successively wider tiers. Stop short
 * of the mitre so two perpendicular seats cannot meet in the same corner. */
export function straightRow(radius:number,halfSpan:number,angle:number,interval:number,place:Place){
  const sin=Math.sin(angle),cos=Math.cos(angle),end=Math.floor(halfSpan-.88)
  for(let i=-end;i<=end;i++){
    const aisle=i%interval===0
    if(aisle&&halfSpan-Math.abs(i)<1.55)continue
    place(radius*sin+i*cos,radius*cos-i*sin,angle,aisle)
  }
}

/** Eight stair runs follow the same radial lines from tier to tier.
 * Step along the ellipse by local arc length, so the inner bends keep a
 * full chair width and the outer tiers gain seats as the radius grows. */
export function curvedRow(rx:number,rz:number,place:Place){
  const speed=(a:number)=>Math.hypot(rx*Math.cos(a),rz*Math.sin(a))
  const sector=Math.PI/4
  for(let i=0;i<8;i++){
    const a=i*sector,b=a+sector
    place(rx*Math.sin(a),rz*Math.cos(a),a,true)
    const start=a+1.1/speed(a),end=b-1.1/speed(b)
    const arc=(end-start)*(speed(start)+4*speed((start+end)/2)+speed(end))/6
    const gaps=Math.max(1,Math.floor(arc/.81)),pitch=arc/gaps
    let t=start
    for(let j=0;j<=gaps;j++){
      const sin=Math.sin(t),cos=Math.cos(t)
      place(rx*sin,rz*cos,Math.atan2(rz*sin,rx*cos),false)
      t+=pitch/speed(t+.5*pitch/speed(t))
    }
  }
}
