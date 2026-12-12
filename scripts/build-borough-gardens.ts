import fs from 'node:fs'
import { boroughCourts, boroughGeography, containsPoint, footprintArea, type BoroughCell } from '../src/scene/boroughGeometry.ts'
import { boroughRoadProfile } from '../src/scene/boroughStreetEdges.ts'

// Run after a geography import with node --experimental-strip-types scripts/build-borough-gardens.ts.
// Illustrative planting only. Check all source cells together so long roads and
// polygons that extend into other cells are respected without extra tile loads.
type Site=[number,number]
type Obstacle={points:number[][];radius:number;area:boolean}
const grid=new Map<string,Obstacle[]>()
const bucket=(v:number)=>Math.floor(v/4)
function reserve(points:number[][],radius:number,area=false){
 const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]),obstacle={points,radius,area}
 const maxX=bucket(Math.max(...xs)+radius),maxZ=bucket(Math.max(...zs)+radius)
 for(let i=bucket(Math.min(...xs)-radius);i<=maxX;i++)for(let j=bucket(Math.min(...zs)-radius);j<=maxZ;j++){
  const key=i+','+j
  if(!grid.has(key))grid.set(key,[])
  grid.get(key)!.push(obstacle)
 }
}
function clear([x,z]:Site){
 for(const {points,radius,area} of grid.get(bucket(x)+','+bucket(z))??[]){
  if(area&&containsPoint(x,z,points))return false
  if(points.length===1&&Math.hypot(x-points[0][0],z-points[0][1])<radius)return false
  for(let i=1;i<points.length;i++){
   const [ax,az]=points[i-1],dx=points[i][0]-ax,dz=points[i][1]-az
   const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)))
   if(Math.hypot(x-ax-t*dx,z-az-t*dz)<radius)return false
  }
 }
 return true
}
const cells=boroughGeography.cells.map(({id,url})=>({id,data:JSON.parse(fs.readFileSync('public/'+url,'utf8')) as BoroughCell}))
for(const {data} of cells){
 for(const f of data.buildings)reserve(f.points,.45,true)
 for(const f of data.parks)reserve(f.points,.95,true)
 for(const f of data.water)reserve(f.points,.5,true)
 for(const f of data.railways)reserve(f.points,.75)
 for(const f of data.trees)reserve(f.points,1.1)
 for(const f of data.roads){
  const {walking,width}=boroughRoadProfile(f.kind)
  reserve(f.points,width/2+(walking?.55:.72))
 }
}
for(const c of boroughCourts)reserve([[c.x,c.z]],Math.max(c.width,c.depth)+.5)

const gardens:Record<string,Site[]>={}
for(const {id,data} of cells){
 const candidates:{site:Site;rank:number}[]=[]
 // Some rows have only generic building tags. Include small rectangles
 // sharing a whole wall, without assigning them a use in the source map.
 const edges=(points:number[][])=>points.slice(1).map((b,i)=>[points[i].join(','),b.join(',')].sort().join('/'))
 const shared=new Map<string,number>()
 const rows=data.buildings.filter(f=>f.tags?.building==='yes'&&f.points.length===5&&footprintArea(f.points)>=.45&&footprintArea(f.points)<=1.5)
 for(const f of rows)for(const edge of edges(f.points))shared.set(edge,(shared.get(edge)??0)+1)
 const walls=rows.filter(f=>edges(f.points).some(edge=>shared.get(edge)!>1))
 for(const f of [...walls,...data.buildings.filter(f=>['house','terrace','residential'].includes(f.tags?.building??''))]){
  // The winding determines which side of each wall faces outwards.
  const p=f.points,side=Math.sign(p.slice(1).reduce((sum,b,i)=>sum+p[i][0]*b[1]-b[0]*p[i][1],0))
  for(let i=1;i<p.length;i++){
   const a=p[i-1],b=p[i],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz)
   if(length<.45)continue
   const count=Math.max(1,Math.floor(length/1.4))
   for(let j=0;j<count;j++){
    const seed=Number(f.id)*.71+i*17+j*43
    const offset=side*(.55+Math.abs(Math.sin(seed))*.6)/length,t=(j+.5)/count
    const x=a[0]+dx*t+dz*offset,z=a[1]+dz*t-dx*offset
    candidates.push({site:[+x.toFixed(2),+z.toFixed(2)],rank:Math.cos(seed*3.71)})
   }
  }
 }
 // Spread a fixed budget across streets independently of the source file order.
 const sites:Site[]=[]
 for(const {site} of candidates.sort((a,b)=>a.rank-b.rank)){
  if(!clear(site))continue
  sites.push(site)
  reserve([site],1.05)
  if(sites.length===48)break
 }
 if(sites.length)gardens[id]=sites
}
const lines=Object.entries(gardens).map(([id,sites])=>JSON.stringify(id)+':'+JSON.stringify(sites))
fs.writeFileSync('src/scene/borough-gardens.json','{\n'+lines.join(',\n')+'\n}\n')
