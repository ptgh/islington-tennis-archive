import { createChangeoverShade, createCourtPad, createDormer, createFlowerBorder, createUmpireChair } from '../scene/mapFurniture.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { footprint, inside, roofDetailFits, mappedCourtPosition, venueGeography } from '../scene/mappedVenue.ts'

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

test('every menu destination resolves to a mapped full-sized tennis court within its venue', () => {
  const stops = { wimbledon:['centre','number-one','number-two','number-three','outer'], queens:['arena','court-one','outer','practice'] } as const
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
