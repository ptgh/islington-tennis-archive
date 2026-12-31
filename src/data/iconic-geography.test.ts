import {
  createBalconyBracket, createChangeoverShade, createClubSash, createClubTrunk, createCourtPad,
  createCourtClockCase, createRoofLantern,
  createDormer, createFlowerBorder, createGardenTable, createLandmarkClock, createStandAisle, createStandSeat,
  createQueensGallery, createUmpireChair, createWallIvy, createWimbledonRoof, SASH_GLASS_DEPTH,
} from '../scene/mapFurniture.ts'
import { curvedRow, ovalStands, parkedRoofs, queensEnd, queensGalleryBays, straightRow } from '../scene/standRows.ts'
import { createClubPennants } from '../scene/clubPennants.ts'
import { clubNameplate } from '../scene/clubRallyBoards.ts'
import { Vector3 } from 'three'
import test from 'node:test'
import assert from 'node:assert/strict'
import { adjacentCourtStop, courtPlantingClearance, footprint, inside, roofDetailFits, mappedCourtPosition, TERRACE_SHADE, venueGeography, visitorCircuit } from '../scene/mappedVenue.ts'

// A court rotated in world space must keep its real dimensions and orientation.
test('mapped court rectangles preserve metres, rotation and centre', () => {
  for (const angle of [0, .37, 1.4, 2.8]) {
    const local = [[-5.485,-11.885],[5.485,-11.885],[5.485,11.885],[-5.485,11.885],[-5.485,-11.885]]
    const points = local.map(([x,z])=>[27+x*Math.cos(angle)+z*Math.sin(angle),-46-x*Math.sin(angle)+z*Math.cos(angle)])
    const box = footprint(points)
    assert.ok(Math.abs(box.width-10.97)<1e-6)
    assert.ok(Math.abs(box.depth-23.77)<1e-6)
    assert.ok(Math.abs(box.x-27)<1e-6 && Math.abs(box.z+46)<1e-6)
    assert.ok(Math.abs(Math.sin(box.angle-angle))<1e-6)
    assert.ok(inside([box.x,box.z],points))
    assert.equal(inside([box.x+40,box.z],points),false)
  }
})

test('club planting clears rotated court aprons and the larger illustrated stands',()=>{
  for(const [club,id] of [['wimbledon',1370859960],['queens',225547287]] as const){
    const court=footprint(venueGeography[club].features.find(f=>f.id===id)!.points)
    const c=Math.cos(court.angle),s=Math.sin(court.angle)
    const local=(x:number,z:number)=>[court.x+x*c+z*s,court.z-x*s+z*c]
    const regular=courtPlantingClearance(0,court),show=courtPlantingClearance(id,court)
    const edge=court.width/1.76+2.5,baseline=court.depth/1.76+2.5
    for(const side of [-1,1]){
      assert.equal(regular(local(side*(edge+2),0),3),false)
      assert.equal(regular(local(0,side*(baseline+2)),3),false)
      assert.equal(regular(local(side*(edge+4),0),3),true)
      assert.equal(show(local(side*(edge+4),0),3),false)
      assert.equal(show(local(0,side*70),3),true)
    }
  }
})

const stops = { wimbledon:['centre','number-one','number-two','number-three','outer'], queens:['arena','court-one','outer','practice'] } as const

test('court arrows enter at either end of the club menu and wrap in both directions', () => {
  for (const ids of Object.values(stops)) {
    const courts=ids.map(id=>({id}))
    for (const direction of [-1,1] as const) {
      const order=direction===1?ids:[...ids].reverse()
      let current:string|undefined
      for (const expected of [...order,order[0]]) {
        current=adjacentCourtStop(courts,current,direction).id
        assert.equal(current,expected)
      }
      assert.equal(adjacentCourtStop(courts,'another-club',direction).id,order[0])
    }
  }
})

test('every menu destination resolves to a mapped full-sized tennis court within its venue', () => {
  for (const id of ['wimbledon','queens'] as const) {
    const data = venueGeography[id]
    const boundary = data.features.find(f=>f.id===(id==='wimbledon'?-4268203:55149713))!
    assert.ok(boundary,`${id}: missing grounds boundary`)
    const positions = stops[id].map(stop=>mappedCourtPosition(id,stop))
    for (const p of positions) {
      assert.ok('width' in p,`${id}: destination fell back to the map origin`)
      if (!('width' in p)) continue
      assert.ok(Math.abs(p.width-10.97)<1 && Math.abs(p.depth-23.77)<1)
      assert.ok(inside([p.x,p.z],boundary.points),`${id}: court outside grounds`)
    }
    assert.equal(new Set(positions.map(p=>`${p.x},${p.z}`)).size,stops[id].length)
  }
  // North maps to negative z; the two main Wimbledon show courts must not swap places.
  assert.ok(mappedCourtPosition('wimbledon','number-one').z < mappedCourtPosition('wimbledon','centre').z)
})

test('bundled geography contains finite map coordinates, unique features and attribution', () => {
  for (const data of Object.values(venueGeography)) {
    assert.equal(new Set(data.features.map(f=>f.id)).size,data.features.length)
    assert.equal(data.license,'https://www.openstreetmap.org/copyright')
    assert.ok(data.features.filter(f=>'building' in f.tags).length>100)
    assert.ok(data.features.filter(f=>'highway' in f.tags).length>100)
    for (const f of data.features) {
      assert.ok(f.points.length>=2)
      assert.ok(f.points.every(p=>p.length===2 && p.every(Number.isFinite)))
      assert.ok(!Object.keys(f.tags).some(k=>k.startsWith('addr:')||['user','uid','changeset'].includes(k)))
    }
  }
})

test('roof furniture keeps its complete footprint and clearance inside rotated roofs',()=>{
 for(const angle of [0,.37,1.4,2.8]){
  const roof={x:27,z:-46,angle},c=Math.cos(angle),s=Math.sin(angle)
  const points=[[-5,-10],[5,-10],[5,10],[-5,10],[-5,-10]].map(([x,z])=>[roof.x+x*c+z*s,roof.z-x*s+z*c])
  assert.equal(roofDetailFits(points,roof,0,0,1.65,2.65),true)
  assert.equal(roofDetailFits(points,roof,4,0,2,2),false,'centre is inside but the frame overhangs')
  assert.equal(roofDetailFits(points,roof,3.8,0,2,2),false,'a frame needs edge clearance too')
  assert.equal(roofDetailFits(points,roof,3.6,0,2,2),true)
 }
})

test('roof furniture cannot bridge a concave cutout even when all four corners fit',()=>{
 const points=[[-6,-6],[6,-6],[6,6],[.4,6],[.4,0],[-.4,0],[-.4,6],[-6,6],[-6,-6]]
 const roof={x:0,z:0,angle:0}
 assert.ok([[-2,1],[2,1],[2,3],[-2,3]].every(p=>inside(p,points)))
 assert.equal(roofDetailFits(points,roof,0,2,4,2,0),false)
 assert.equal(roofDetailFits(points,roof,-3,2,2,2),true)
})

for(const club of ['wimbledon','queens'] as const) test(`the ${club} chair sits clear of the fence and doubles alley`, () => {
  const chair = createUmpireChair(club)
  try {
    chair.computeBoundingBox()
    const {min,max} = chair.boundingBox!
    assert.equal(min.y,0)
    assert.ok(max.y>2 && max.y<2.6)
    assert.ok(min.z>=-.456 && max.z<=.456, "stay within the original 91 cm writing shelf")
    assert.ok(max.x<1.14 && 1.14-min.x<2.5-.2)
    assert.equal(chair.getAttribute('position').count,chair.getAttribute('color').count)
    assert.ok(chair.getAttribute('position').count/3<550)
  } finally { chair.dispose() }
})

test('oval tiers clear the mapped aprons and add seats without crowding the bends or steps',()=>{
  for(const [id,scale,layout,rows] of [
    ['number-one',1.32,ovalStands.numberOne,15],
    ['number-two',1.02,ovalStands.smaller,3],
    ['number-three',1.12,ovalStands.smaller,3],
  ] as const){
    const court=mappedCourtPosition('wimbledon',id)
    assert.ok('width' in court)
    const {x,z,run,sides}=layout
    const corner=Math.hypot((court.width/1.76+5)/(x*scale),(court.depth/1.76+5)/(z*scale))
    assert.ok(corner<Math.cos(Math.PI/sides),'apron corner crosses the front riser')
    let previous=0
    for(let row=0;row<rows;row++){
      const rx=x+(row+.5)*run,rz=z+(row+.5)*run
      const positions:{x:number,z:number,aisle:boolean}[]=[]
      curvedRow(rx,rz,(x,z,angle,aisle)=>{
        positions.push({x,z,aisle})
        if(!aisle)assert.ok(Math.abs(x/(rx*rx)*Math.cos(angle)-z/(rz*rz)*Math.sin(angle))<1e-8)
      })
      assert.equal(positions.filter(p=>p.aisle).length,8)
      assert.ok(positions.length>previous)
      previous=positions.length
      positions.forEach((p,i)=>{
        const q=positions[(i+1)%positions.length]
        assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>(p.aisle||q.aisle?1:.80))
      })
    }
  }
})

test('straight stairs line up across the stands and the west ends clear the Queen’s clubhouse',()=>{
  for(const angle of [0,Math.PI/2,Math.PI,-Math.PI/2]){
    for(let row=0;row<20;row++){
      const radius=12+row*1.08,span=20+row*1.08
      straightRow(radius,span,angle,10,(x,z,a,aisle)=>{
        const offset=x*Math.cos(a)-z*Math.sin(a)
        assert.ok(Math.abs(radius-x*Math.sin(a)-z*Math.cos(a))<1e-8)
        assert.ok(Math.abs(offset)<span-.85)
        assert.equal(aisle,Math.round(offset)%10===0)
      })
    }
  }
  const court=mappedCourtPosition('queens','arena')
  assert.ok('angle' in court)
  const neighbours=venueGeography.queens.features.filter(f=>[698577941,225547269].includes(f.id))
  assert.equal(neighbours.length,2)
  for(let row=0;row<7;row++){
    const {left,right}=queensEnd(row)
    assert.ok(left<right)
    for(const sign of [-1,1])for(const edge of [-.95,.95]){
      const z=sign*(25+row*1.7+edge),c=Math.cos(court.angle),s=Math.sin(court.angle)
      for(let x=left;x<right;x+=.25){
        const point=[court.x+.78*(x*c+z*s),court.z+.78*(z*c-x*s)]
        assert.ok(neighbours.every(f=>!inside(point,f.points)))
      }
    }
  }
})

test('club pennants hold the hoist and cloth length through gusts and freeze on pause',()=>{
  const poles=[new Vector3(-29,25,40),new Vector3(61,9,-20)]
  for(const club of ['wimbledon','queens'] as const){
    const flags=createClubPennants(club,poles)
    const {geometry,material}=flags.mesh
    try {
      const points=geometry.getAttribute('position')
      const point=(i:number)=>new Vector3().fromBufferAttribute(points,i)
      const calm=points.array.slice()
      flags.animate(2,.34)
      assert.notDeepEqual(points.array,calm)
      const gust=points.array.slice()
      flags.animate(2,.012)
      assert.deepEqual(points.array,gust)
      for(const [i,pole] of poles.entries()){
        const start=i*points.count/poles.length
        assert.ok(point(start).equals(pole))
        let length=0
        for(let j=start+6;j<start+points.count/poles.length;j+=6){
          length+=point(j).distanceTo(point(j-6))
          assert.ok(point(j+5).y>pole.y-3.5)
        }
        assert.ok(Math.abs(length-3.45)<.00001)
      }
      assert.ok(geometry.index!.count/3<=50*poles.length)
    } finally {geometry.dispose();material.dispose()}
  }
})

test('parked Wimbledon trusses clear the openings and fold onto both sets of tracks',()=>{
  const {truss,fold,rib}=createWimbledonRoof()
  try{
    truss.computeBoundingBox();fold.computeBoundingBox();rib.computeBoundingBox()
    const frame=truss.boundingBox!,cloth=fold.boundingBox!,beam=rib.boundingBox!
    assert.equal(frame.min.y,0)
    assert.ok(14.32+cloth.min.y>13.82,'the valleys must clear the radial ribs')
    assert.ok(Math.abs(cloth.max.z-cloth.min.z-parkedRoofs.centre.pitch)<1e-6)
    assert.ok(beam.min.y===0 && Math.abs(parkedRoofs.centre.halfSpan+.31+beam.max.x-37)<1e-6)
    const p=truss.getAttribute('position')
    for(const [name,{halfSpan,opening,pitch,ribs}] of Object.entries(parkedRoofs)){
      const scale=halfSpan/parkedRoofs.centre.halfSpan
      const feet=new Set<number>()
      for(let i=0;i<p.count;i++)if(p.getY(i)===0)feet.add(p.getX(i)*scale)
      for(const side of [-1,1]){
        const foot=[...feet].filter(x=>x*side>0)
        assert.ok(Math.min(...foot)<side*halfSpan && Math.max(...foot)>side*halfSpan)
      }
      assert.ok(Math.max(-frame.min.z,frame.max.z)<pitch/2)
      const x=frame.max.x*scale,z=opening+ribs*pitch
      if(name==='centre')assert.ok(opening>=29 && z<=34.8)
      else assert.ok(opening>=30 && Math.hypot(x/37.25,z/44)<1)
    }
  }finally{truss.dispose();fold.dispose();rib.dispose()}
})

test('Queen’s gallery spans the three rear edges and clears the seats and neighbouring buildings',()=>{
  const court=mappedCourtPosition('queens','arena')
  assert.ok('angle' in court)
  const neighbours=venueGeography.queens.features.filter(f=>[698577941,225547269].includes(f.id))
  const {frame,guard}=createQueensGallery(),seat=createStandSeat('queens')
  try{
    for(const g of [frame,guard,seat])g.computeBoundingBox()
    const c=Math.cos(court.angle),s=Math.sin(court.angle)
    let east=0,ends=0,returns=0
    queensGalleryBays((x,z,angle,width,deck,under)=>{
      assert.ok(width>0 && width<=4)
      if(!under)returns+=width
      else if(angle){
        east+=width
        assert.ok(x+guard.boundingBox!.min.z>29.2+seat.boundingBox!.max.z)
        assert.ok(Math.abs(under-frame.boundingBox!.max.y)<1e-6 && deck===4.85)
      }else{
        ends+=width
        assert.ok(Math.abs(z)+guard.boundingBox!.min.z>35.2+seat.boundingBox!.max.z)
        assert.ok(Math.abs(deck-under-.35)<1e-6)
      }
      for(const dx of [-width/2,width/2])for(const dz of [frame.boundingBox!.min.z,frame.boundingBox!.max.z]){
        const u=x+(angle?dz:dx),v=z+(angle?-dx:dz)
        const point=[court.x+.78*(u*c+v*s),court.z+.78*(v*c-u*s)]
        assert.ok(neighbours.every(f=>!inside(point,f.points)))
      }
    })
    assert.ok(Math.abs(east-71.6)<1e-6 && Math.abs(ends-108.6)<1e-6 && Math.abs(returns-8.8)<1e-6)
  }finally{frame.dispose();guard.dispose();seat.dispose()}
})

test('Blender details retain their paint, clearance and tier attachment points',()=>{
  const seat=createStandSeat('wimbledon'),red=createStandSeat('queens'),steps=createStandAisle('queens')
  const tree=createClubTrunk(),sash=createClubSash(true),clock=createLandmarkClock()
  const lantern=createRoofLantern(),green=createCourtClockCase('wimbledon'),blue=createCourtClockCase('queens')
  const meshes=[seat,red,steps,tree,sash,clock,createBalconyBracket(),createWallIvy(),
    lantern,green,blue,
    ...Object.values(createWimbledonRoof()),...Object.values(createQueensGallery())]
  try{
    for(const g of meshes){
      const p=g.getAttribute('position'),n=g.getAttribute('normal')
      assert.equal(p.count,g.getAttribute('color').count)
      assert.ok(p.array.every(Number.isFinite))
      for(let i=0;i<n.count;i+=3)assert.ok(Math.hypot(n.getX(i),n.getY(i),n.getZ(i))>.99,g.name)
      g.computeBoundingBox()
    }
    assert.equal(tree.boundingBox!.min.y,0)
    assert.equal(seat.boundingBox!.min.y,0)
    assert.ok(seat.boundingBox!.max.x<=.32 && seat.getAttribute('position').count/3<=48)
    assert.notDeepEqual(seat.getAttribute('color').array,red.getAttribute('color').array)
    assert.ok(sash.boundingBox!.min.z<SASH_GLASS_DEPTH && sash.boundingBox!.max.z>SASH_GLASS_DEPTH)
    assert.equal(clock.boundingBox!.max.x,1)
    const light=lantern.boundingBox!
    assert.equal(light.min.y,0)
    assert.ok(light.min.x>=-.825 && light.max.x<=.825 && light.min.z>=-1.3251 && light.max.z<=1.3251)
    assert.ok(light.max.y<.6 && lantern.getAttribute('position').count/3<=140)
    assert.notDeepEqual(green.getAttribute('color').array,blue.getAttribute('color').array)
    for(const cabinet of [green,blue]){
      const {min,max}=cabinet.boundingBox!
      assert.equal(min.y,0)
      assert.ok(min.z>=0 && max.z<=.7,'case fits between end padding and grass')
      assert.ok(max.y<1.46 && Math.max(-min.x,max.x)<2.35-.082,'clear of both padded runs')
      assert.ok(cabinet.getAttribute('position').count/3<=210)
    }
    const p=steps.getAttribute('position')
    const rail=(z:number)=>Math.max(...Array.from({length:p.count},(_,i)=>p.getZ(i)===z?p.getY(i):0))
    assert.ok(Math.abs(rail(.5)-rail(-.5)-1)<1e-6,'handrails must join across each riser')
  }finally{for(const g of meshes)g.dispose()}
})

test('club details stay within the model clearances on both courts and roofs',()=>{
 const far=createDormer(false),near=createDormer()
 try{
  assert.ok(far.getAttribute('position').count<near.getAttribute('position').count/2)
  for(const g of [far,near]){
   const p=g.getAttribute('position')
   for(let i=0;i<p.count;i++)assert.ok(Math.hypot(p.getX(i),p.getZ(i))<1.1)
  }
 }finally{far.dispose();near.dispose()}
 for(const club of ['wimbledon','queens'] as const){
  const pad=createCourtPad(club),box=createFlowerBorder(club)
  try{
   pad.computeBoundingBox();box.computeBoundingBox()
   const p=pad.boundingBox!,b=box.boundingBox!
   assert.equal(p.max.z-p.min.z,2)
   assert.ok(p.max.x<.082&&p.max.y<1.5)
   assert.ok(1.24-b.max.z>p.max.x,'planter behind the padded side')
   assert.ok(5.3-b.max.x>1.1&&b.max.x-b.min.x<9.45-5.3,'entrances and adjacent boxes stay clear')
  }finally{pad.dispose();box.dispose()}
 }
})

test('club lettering centres between both baseline attendants above the pad base',()=>{
  for(const [club,stops] of [['wimbledon',['centre','number-one','number-two','number-three']],['queens',['arena']]] as const){
    const pad=createCourtPad(club)
    pad.computeBoundingBox()
    try {
      for(const stop of stops){
        const court=mappedCourtPosition(club,stop)
        assert.ok('width' in court)
        const centre=court.width/1.76+4.8-2.35
        const panel=clubNameplate(centre)
        try {
          panel.computeBoundingBox()
          const {min,max}=panel.boundingBox!
          assert.ok(Math.abs((min.x+max.x)/2-centre)<1e-5)
          assert.ok(min.x>1.55 && max.x-centre<court.width/2-.38-.45)
          assert.ok(min.y>.18+.147 && max.y<.18+1.268)
          assert.ok(.1+min.z>pad.boundingBox!.max.x)
        } finally {panel.dispose()}
      }
    } finally {pad.dispose()}
  }
})

test('show court parasols and planters fit the apron with a clear path beside the net',()=>{
  for (const club of ['wimbledon','queens'] as const) {
    const shade=createChangeoverShade(club)
    try {
      shade.computeBoundingBox()
      const {min,max}=shade.boundingBox!
      assert.equal(min.y,0)
      assert.ok(max.y>2.5&&max.y<2.8)
      assert.ok(max.x<1.58 && 1.58-min.x<5-.2)
      assert.ok(Math.max(-min.z,max.z)<3.45-1.2)
      assert.equal(shade.getAttribute('position').count,shade.getAttribute('color').count)
      assert.ok(shade.getAttribute('position').count/3<900)
    } finally {shade.dispose()}
  }
})

test('terrace parasols clear both chairs and fit inside the checked footprint',()=>{
  const table=createGardenTable()
  try {
    table.geometry.computeBoundingBox()
    const {min,max}=table.geometry.boundingBox!
    const {width,depth,radius}=TERRACE_SHADE
    assert.ok(Math.hypot(max.x,max.z)<radius)
    for(const club of ['wimbledon','queens'] as const){
      const shade=createChangeoverShade(club)
      try {
        const p=shade.getAttribute('position')
        for(let i=0;i<p.count;i++){
          const x=p.getX(i)*width,z=p.getZ(i)*depth
          assert.ok(Math.hypot(x,z)<radius)
          // The central pole passes through the table. Keep the pots outside both chairs.
          if(p.getY(i)<1.8 && Math.abs(z)>.1 && x>min.x && x<max.x)assert.ok(z<min.z || z>max.z)
        }
      } finally {shade.dispose()}
    }
  } finally {table.dispose()}
})

test('visitors turn on the same walk or pavement and avoid junctions and barriers',()=>{
  for(const pavement of [0,1,-1] as const){
    const street={a:[0,0],b:[48,36],width:pavement?5.5:2.4}
    const offset=pavement*3.75
    const walk=visitorCircuit(street,pavement,[street],[])
    assert.ok(walk)
    for(const [x,z] of walk.points){
      const progress=x*.8+z*.6,side=z*.8-x*.6
      assert.ok(progress>=5 && progress<=55)
      assert.ok(Math.abs(side-offset)<.37)
      if(offset)assert.ok(Math.abs(side)>street.width/2+.5 && Math.abs(side)<street.width/2+1.5)
    }
    const junction={a:[24,0],b:[24,36],width:4.2}
    assert.equal(visitorCircuit(street,pavement,[street,junction],[]),undefined)
    const fence={a:[24,0],b:[24,36],width:0}
    assert.equal(visitorCircuit(street,pavement,[street],[fence]),undefined)
  }
  const short={a:[0,0],b:[17,0],width:2.4}
  assert.equal(visitorCircuit(short,0,[short],[]),undefined)
})
