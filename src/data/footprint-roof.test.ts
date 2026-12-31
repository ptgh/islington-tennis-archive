import test from 'node:test'
import assert from 'node:assert/strict'
import { createFootprintRoof, createFootprintGables } from '../scene/footprintRoof.ts'
import { roofBounds, containsPoint } from '../scene/boroughGeometry.ts'
import { pitchedSolarSite, ridgeStackSites, rooflightSite } from '../scene/boroughRoofDetails.ts'

test('solar frames face south and all four corners meet the rotated slate slope in either winding',()=>{
 for(const angle of [-.61,.73]){
  const c=Math.cos(angle),s=Math.sin(angle)
  const ring=[[-.5,-1],[.5,-1],[.5,1],[-.5,1],[-.5,-1]].map(([x,z])=>[3+x*c+z*s,5-x*s+z*c])
  for(const points of [ring,[...ring].reverse()]){
   const bounds=roofBounds(points),rise=.3
   const site=pitchedSolarSite({id:1,points},bounds,rise,[])
   assert.ok(site&&site.z>5,'the south side has positive map Z')
   assert.equal(site.lift,rise/2)
   const cos=Math.cos(bounds.angle),sin=Math.sin(bounds.angle)
   for(const u of [-.11,.11])for(const v of [-.175,.175]){
    const dx=u*Math.cos(site.tilt),x=site.x+dx*cos+v*sin,z=site.z-dx*sin+v*cos
    const across=(x-3)*c-(z-5)*s
    assert.ok(containsPoint(x,z,points)&&across*s<0)
    assert.ok(Math.abs(site.lift+u*Math.sin(site.tilt)-rise*(1-Math.abs(across)/.5))<1e-8)
   }
  }
 }
})

test('solar frames move along the ridge to clear chimney caps and skip a fully occupied slope',()=>{
 const points=[[-.5,-1],[.5,-1],[.5,1],[-.5,1],[-.5,-1]]
 const bounds=roofBounds(points),f={id:1,points},stacks:{x:number;z:number}[]=[]
 for(const offset of [0,.44,.44]){
  const site=pitchedSolarSite(f,bounds,.3,stacks)
  assert.ok(site&&Math.abs(Math.abs(site.z)-offset)<1e-8)
  assert.ok(stacks.every(p=>Math.hypot(site.x-p.x,site.z-p.z)>=.31))
  stacks.push({x:0,z:site.z})
 }
 assert.equal(pitchedSolarSite(f,bounds,.3,stacks),undefined)
})

test('solar frames avoid courtyard roofs and cutouts that clip only the edge of the frame',()=>{
 const points=[[-.5,-1],[.5,-1],[.5,1],[-.5,1],[-.5,-1]]
 const hole=[[-.4,-.9],[-.2,-.9],[-.2,-.7],[-.4,-.7],[-.4,-.9]]
 assert.equal(pitchedSolarSite({id:1,points,holes:[hole]},roofBounds(points),.3,[]),undefined)
 const notch=[[-1,-.5],[1,-.5],[1,.5],[.04,.5],[.04,.32],[-.04,.32],[-.04,.5],[-1,.5],[-1,-.5]]
 assert.ok(containsPoint(0,.25,notch)&&!containsPoint(0,.34,notch),'only the outer frame crosses the notch')
 const bounds=roofBounds(notch),f={id:2,points:notch}
 const site=pitchedSolarSite(f,bounds,.3,[])
 assert.ok(site&&Math.abs(site.x)>.4)
 assert.equal(pitchedSolarSite(f,bounds,.3,[{x:-.44,z:0},{x:.44,z:0}]),undefined)
})

test('rooflights sit flush on either rotated slope and clear stacks, cutouts and courtyard holes',()=>{
 const angle=.63,c=Math.cos(angle),s=Math.sin(angle)
 const rotate=([x,z]:number[])=>[x*c+z*s,-x*s+z*c]
 const points=[[-.5,-1],[.5,-1],[.5,1],[-.5,1],[-.5,-1]].map(rotate)
 const f={id:1,points},bounds=roofBounds(points),rise=.3
 for(const seed of [0,1,2,3]){
  const site=rooflightSite(f,bounds,rise,[],seed)!
  assert.ok(site)
  const across=site.x*Math.cos(bounds.angle)-site.z*Math.sin(bounds.angle)
  for(const offset of [-.06,.06]){
   const x=across+offset*Math.cos(site.tilt)
   assert.ok(Math.abs(site.lift+offset*Math.sin(site.tilt)-rise*(1-2*Math.abs(x)/bounds.width))<1e-6)
  }
  assert.equal(rooflightSite(f,bounds,rise,[site],seed),undefined)
  assert.equal(rooflightSite({...f,holes:[points]},bounds,rise,[],seed),undefined)
 }
 const notch=[[-.5,-1],[.5,-1],[.5,.36],[.29,.36],[.29,.48],[.5,.48],[.5,1],[-.5,1],[-.5,-1]]
 assert.ok(containsPoint(.25,.42,notch),'centre is clear but the flashing crosses the notch')
 assert.equal(rooflightSite({id:2,points:notch},{...bounds,angle:0},rise,[],3),undefined)
})

test('shared chimney stacks follow a rotated residential ridge and respect both budgets',()=>{
 const angle=.72,c=Math.cos(angle),s=Math.sin(angle)
 const points=[[-.6,-8],[.6,-8],[.6,8],[-.6,8],[-.6,-8]].map(([x,z])=>[3+x*c+z*s,5-x*s+z*c])
 const f={id:1,points,tags:{building:'terrace'}},bounds=roofBounds(points)
 const sites=ridgeStackSites(f,bounds,64)
 assert.equal(sites.length,10)
 for(const {x,z} of sites){
  assert.ok(Math.abs((x-3)*c-(z-5)*s)<1e-8)
  assert.ok(containsPoint(x,z,points))
 }
 assert.equal(ridgeStackSites(f,bounds,2).length,3)
 assert.equal(ridgeStackSites(f,bounds,0).length,1)
 assert.equal(ridgeStackSites({...f,tags:{building:'office'}},bounds,64).length,1)
})

test('a narrow notch beside the ridge cannot cut through a chimney cap',()=>{
 const points=[[-.5,-2],[.5,-2],[.5,-.2],[.04,-.2],[.04,.2],[.5,.2],[.5,2],[-.5,2],[-.5,-2]]
 const f={id:2,points,tags:{building:'terrace'}}
 assert.ok(containsPoint(0,0,points),'the centre alone would fit')
 const sites=ridgeStackSites(f,roofBounds(points),64)
 assert.equal(sites.length,2)
 for(const site of sites)assert.ok(Math.abs(site.z)>1)
})

test('long mapped terraces retain their footprint and gain a raised continuous ridge', () => {
  const roof = createFootprintRoof([[-6,-60],[6,-60],[6,60],[-6,60],[-6,-60]], {x:0,z:0,width:12,angle:0}, 8, 3)
  const p = roof.getAttribute('position'), n = roof.getAttribute('normal')
  const heights = []
  for (let i=0;i<p.count;i++) {
    assert.ok(Math.abs(p.getX(i))<=6 && Math.abs(p.getZ(i))<=60)
    assert.ok(n.getY(i)>0)
    heights.push(p.getY(i))
  }
  assert.equal(Math.max(...heights),11)
  assert.equal(Math.min(...heights),8)
  roof.dispose()
})

test('mapped gables close both roof ends, match the ridge and face outwards in either ring winding',()=>{
 const ring=[[-6,-60],[6,-60],[6,60],[-6,60],[-6,-60]]
 for(const points of [ring,[...ring].reverse()]){
  const g=createFootprintGables(points,{x:0,z:0,width:12,angle:0},8,3),p=g.getAttribute('position'),n=g.getAttribute('normal')
  try{
   const ends=new Set<number>(),heights=[]
   for(let i=0;i<p.count;i++){
    assert.ok(Math.abs(Math.abs(p.getZ(i))-60)<.00001,'gable stays on a mapped end wall')
    assert.ok(p.getY(i)>=8&&p.getY(i)<=11)
    assert.ok(p.getX(i)*n.getX(i)+p.getZ(i)*n.getZ(i)>0,'wall faces outward')
    ends.add(p.getZ(i));heights.push(p.getY(i))
    if(p.getY(i)>8)assert.ok(Math.abs(p.getY(i)-(8+3*(1-Math.abs(p.getX(i))/6)))<.00001,'upper edge meets the same slate slope')
   }
   assert.deepEqual([...ends].sort((a,b)=>a-b),[-60,60]);assert.equal(Math.max(...heights),11)
  }finally{g.dispose()}
 }
})

test('concave mapped gables stay on source wall edges without bridging a cut-out',()=>{
 const ring=[[-6,-10],[6,-10],[6,-2],[1,-2],[1,3],[6,3],[6,10],[-6,10],[-6,-10]],g=createFootprintGables(ring,{x:0,z:0,width:12,angle:0},8,3),p=g.getAttribute('position')
 try{for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i)
  assert.ok(Number.isFinite(x+p.getY(i)+z))
  assert.ok(ring.slice(1).some((b,j)=>{const a=ring[j],dx=b[0]-a[0],dz=b[1]-a[1],t=((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz);return t>=-.00001&&t<=1.00001&&Math.hypot(x-a[0]-t*dx,z-a[1]-t*dz)<.00001}),'every gable vertex lies on an original wall')
 }}finally{g.dispose()}
})
