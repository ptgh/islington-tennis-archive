import fs from 'node:fs'
import { terraceLawn, hedgeBlocked, type Lawn } from '../src/scene/terraceLawn.ts'
import { boroughCourts, boroughGeography, containsPoint, footprintArea, type BoroughCell } from '../src/scene/boroughGeometry.ts'
import { boroughRoadProfile } from '../src/scene/boroughStreetEdges.ts'

// Run after a geography import with node --experimental-strip-types scripts/build-borough-gardens.ts.
// Illustrative planting only. Check all source cells together so long roads and
// polygons that extend into other cells are respected without extra tile loads.
type Site=[number,number]
type Obstacle={points:number[][];radius:number;area:boolean;lawnMargin:number}
const grid=new Map<string,Obstacle[]>()
const bucket=(v:number)=>Math.floor(v/4)
function reserve(points:number[][],radius:number,area=false,lawnMargin=radius){
 const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]),obstacle={points,radius,area,lawnMargin}
 const maxX=bucket(Math.max(...xs)+radius),maxZ=bucket(Math.max(...zs)+radius)
 for(let i=bucket(Math.min(...xs)-radius);i<=maxX;i++)for(let j=bucket(Math.min(...zs)-radius);j<=maxZ;j++){
  const key=i+','+j
  if(!grid.has(key))grid.set(key,[])
  grid.get(key)!.push(obstacle)
 }
}
function clear([x,z]:Site){
 for(const {points,radius,area} of grid.get(bucket(x)+','+bucket(z))??[]){
  if(!radius)continue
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
 for(const f of data.buildings)reserve(f.points,.45,true,.045)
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

// Check the full plot against each source segment in the lawn's local axes.
// A segment misses if separated on either box axis or its own normal.
function fits({x,z,nx,nz,width,depth}:Lawn){
 const nearby=new Set<Obstacle>()
 for(let i=bucket(x-1.2);i<=bucket(x+1.2);i++)for(let j=bucket(z-1.2);j<=bucket(z+1.2);j++)
  for(const o of grid.get(i+','+j)??[])nearby.add(o)
 for(const {points,area,lawnMargin:m} of nearby){
  if(!m)continue
  if(area&&containsPoint(x,z,points))return false
  const w=width/2+m,h=depth/2+m
  let u=0,v=0
  for(let i=0;i<points.length;i++){
   const [px,pz]=points[i]
   const a=(px-x)*nz-(pz-z)*nx,b=(px-x)*nx+(pz-z)*nz
   if(Math.abs(a)<=w&&Math.abs(b)<=h)return false
   if(i>0){
    if(Math.min(a,u)<=w&&Math.max(a,u)>=-w&&Math.min(b,v)<=h&&Math.max(b,v)>=-h&&
       Math.abs(a*v-b*u)<=w*Math.abs(b-v)+h*Math.abs(a-u))return false
   }
   u=a;v=b
  }
 }
 return true
}
const lawns:Record<string,number[][]>={}
const planned:{lawn:Lawn;record:number[]}[]=[]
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
  if(f.points.length===5&&(lawns[id]?.length??0)<64){
   // One strip per footprint, shortened where opposing terraces are close.
   plot:for(const depth of [1.6,1.25,.9]){
    for(let edge=1;edge<f.points.length;edge++){
     const lawn=terraceLawn(f,edge,depth)
     if(!lawn||!fits(lawn))continue
     const {x,z,width,nx,nz,depth:run}=lawn
     const corners=[[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([a,b])=>[
      x+(a*nz*width+b*nx*run)/2,z+(-a*nx*width+b*nz*run)/2])
     reserve(corners,0,true,.008)
     const record=[Number(f.id),edge,depth]
     lawns[id]??=[]
     lawns[id].push(record)
     planned.push({lawn,record})
     break plot
    }
   }
  }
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
  reserve([site],1.05,false,0)
  if(sites.length===48)break
 }
 if(sites.length)gardens[id]=sites
}
// Records hold footprint id, wall number and available depth. A fourth
// value skips hedges where they would meet an illustrative tree.
const trees=Object.values(gardens).flat()
for(const {lawn,record} of planned)if(hedgeBlocked(lawn,trees))record.push(1)
const lines=Object.entries(gardens).map(([id,sites])=>JSON.stringify(id)+':'+JSON.stringify(sites))
fs.writeFileSync('src/scene/borough-gardens.json','{\n'+lines.join(',\n')+'\n}\n')
const strips=Object.entries(lawns).map(([id,sites])=>JSON.stringify(id)+':'+JSON.stringify(sites))
fs.writeFileSync('src/scene/borough-lawns.json','{\n'+strips.join(',\n')+'\n}\n')
