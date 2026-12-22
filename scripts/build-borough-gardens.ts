import fs from 'node:fs'
import { terraceLawn, frontGarden, courtyard, hedgeBlocked, type Lawn } from '../src/scene/terraceLawn.ts'
import { boroughCourts, boroughGeography, buildingHeight, containsPoint, footprintArea, type BoroughCell, type GeoFeature } from '../src/scene/boroughGeometry.ts'
import { avenueTreeSites, benchSites, busStopSites, flowerBorderSites } from '../src/scene/boroughFurniture.ts'
import pilot from '../src/scene/highbury-pilot.json' with {type:'json'}
import { boroughRoadProfile } from '../src/scene/boroughStreetEdges.ts'

// Run after a geography import with node --experimental-strip-types scripts/build-borough-gardens.ts.
// Illustrative planting only. Check all source cells together so long roads and
// polygons that extend into other cells are respected without extra tile loads.
type Site=[number,number]
type Obstacle={points:number[][];radius:number;area:boolean;lawnMargin:number;frontMargin:number;street:boolean}
const grid=new Map<string,Obstacle[]>()
const bucket=(v:number)=>Math.floor(v/4)
function reserve(points:number[][],radius:number,area=false,lawnMargin=radius,frontMargin=lawnMargin,street=false){
 const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]),obstacle={points,radius,area,lawnMargin,frontMargin,street}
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
const cells=boroughGeography.cells.map(({id,url,bounds})=>({id,bounds,data:JSON.parse(fs.readFileSync('public/'+url,'utf8')) as BoroughCell}))
const buildings=new Map<number[][],GeoFeature>()
const streets=new Set(['residential','living_street','service','unclassified','primary','secondary','tertiary'])
for(const {data} of cells){
 for(const f of data.buildings){
  buildings.set(f.points,f)
  reserve(f.points,.45,true,.045)
 }
 for(const f of data.parks)reserve(f.points,.95,true)
 for(const f of data.water)reserve(f.points,.5,true)
 for(const f of data.railways)reserve(f.points,.75)
 for(const f of data.trees)reserve(f.points,1.1)
 for(const f of data.roads){
  const {walking,width}=boroughRoadProfile(f.kind)
  // The street plot may extend to the pavement. Leave 20 cm beyond its outer edge.
  reserve(f.points,width/2+(walking?.55:.72),false,undefined,width/2+(walking?.035:.16),streets.has(f.kind??''))
 }
}
for(const c of boroughCourts)reserve([[c.x,c.z]],Math.max(c.width,c.depth)+.5)

// Resolve conflicting source points across tile edges once, without moving
// trunks or dropping trees from the open holes of courtyard buildings.
const treeOverlaps:number[]=[]
for(const {data} of cells)for(const tree of data.trees){
 const [[x,z]]=tree.points
 for(const {points} of grid.get(bucket(x)+','+bucket(z))??[]){
  const building=buildings.get(points)
  if(!building||!containsPoint(x,z,points)||building.holes?.some(h=>containsPoint(x,z,h)))continue
  treeOverlaps.push(Number(tree.id))
  break
 }
}
fs.writeFileSync('src/scene/borough-tree-overlaps.json',JSON.stringify(treeOverlaps)+'\n')

function neighbours(x:number,z:number,reach=1.2){
 const nearby=new Set<Obstacle>()
 for(let i=bucket(x-reach);i<=bucket(x+reach);i++)for(let j=bucket(z-reach);j<=bucket(z+reach);j++)
  for(const o of grid.get(i+','+j)??[])nearby.add(o)
 return nearby
}
// Check the full plot against each source segment in the lawn's local axes.
// A segment misses if separated on either box axis or its own normal.
function fits({x,z,nx,nz,width,depth}:Lawn,front=false){
 const reach=width>.92?Math.hypot(width,depth)/2+.55:1.2
 for(const {points,area,lawnMargin,frontMargin} of neighbours(x,z,reach)){
  const m=front?frontMargin:lawnMargin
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
function reservePlot({x,z,width,nx,nz,depth}:Lawn){
 const corners=[[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]].map(([a,b])=>[
  x+(a*nz*width+b*nx*depth)/2,z+(-a*nx*width+b*nz*depth)/2])
 reserve(corners,0,true,.008)
}
const lawns:Record<string,number[][]>={}
const planned:{lawn:Lawn;record:number[]}[]=[]
const gardens:Record<string,Site[]>={}
const houses=new Map<string,GeoFeature[]>()
function addLawn(id:string,f:GeoFeature,depths:number[]){
 if(f.points.length!==5||(lawns[id]?.length??0)>=64)return
 for(const depth of depths){
  for(let edge=1;edge<f.points.length;edge++){
   const lawn=terraceLawn(f,edge,depth)
   if(!lawn||!fits(lawn))continue
   reservePlot(lawn)
   const record=[Number(f.id),edge,depth]
   lawns[id]??=[]
   lawns[id].push(record)
   planned.push({lawn,record})
   return
  }
 }
}
for(const {id,data} of cells){
 const candidates:{site:Site;rank:number}[]=[]
 // Some rows have only generic building tags. Include small rectangles
 // sharing a whole wall, without assigning them a use in the source map.
 const edges=(points:number[][])=>points.slice(1).map((b,i)=>[points[i].join(','),b.join(',')].sort().join('/'))
 const shared=new Map<string,number>()
 const rows=data.buildings.filter(f=>f.tags?.building==='yes'&&f.points.length===5&&footprintArea(f.points)>=.45&&footprintArea(f.points)<=1.5)
 for(const f of rows)for(const edge of edges(f.points))shared.set(edge,(shared.get(edge)??0)+1)
 const walls=rows.filter(f=>edges(f.points).some(edge=>shared.get(edge)!>1))
 const homes=[...walls,...data.buildings.filter(f=>['house','terrace','residential'].includes(f.tags?.building??''))]
 houses.set(id,homes)
 for(const f of homes){
  addLawn(id,f,[1.6,1.25,.9])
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
  reserve([site],1.05,false,0,.4)
  if(sites.length===48)break
 }
 if(sites.length)gardens[id]=sites
}
// Project the wall centre towards a roughly parallel carriageway. Limit
// depth by the nearer corner, including on streets slanting past the house.
function pavementDepth({x,z,nx,nz,width}:Lawn){
 let gap=Infinity
 for(const {street,points,frontMargin} of neighbours(x,z)){
  if(!street)continue
  for(let i=1;i<points.length;i++){
   const [ax,az]=points[i-1],dx=points[i][0]-ax,dz=points[i][1]-az
   const along=dx*nz-dz*nx
   if(!along||Math.abs(along)<.96*Math.hypot(dx,dz))continue
   const t=((x-ax)*nz-(z-az)*nx)/along
   if(t<0||t>1)continue
   const distance=(ax+t*dx-x)*nx+(az+t*dz-z)*nz
   const slope=Math.abs((dx*nx+dz*nz)/along)
   if(distance>0)gap=Math.min(gap,distance-frontMargin-slope*(width/2+frontMargin))
  }
 }
 return Math.floor(gap*100)/100
}
// Reserve all earlier landscaping before fitting a single frontage, including
// objects owned by neighbouring cells. No new collision work at runtime.
const furniture:Site[]=[],avenues:Site[]=[]
for(const {id,data} of cells){
 for(const {x,z} of [...benchSites(data),...busStopSites(data,id)]){
  furniture.push([x,z]);reserve([[x,z]],0,false,.12)
 }
 for(const {x,z} of avenueTreeSites(data)){
  avenues.push([x,z]);reserve([[x,z]],0,false,.32)
 }
}
const fronts:Record<string,number[][]>={}
for(const [id,homes] of houses){
 const records:number[][]=[]
 for(const f of homes){
  if(f.tags?.name||f.holes?.length||pilot.buildingIds.includes(Number(f.id))||footprintArea(f.points)>2||buildingHeight(f.tags,f.points)<.45)continue
  for(let edge=1;edge<f.points.length;edge++){
   const base=frontGarden(f,edge,0)
   if(!base)continue
   const depth=pavementDepth(base)
   if(depth<.16||depth>.82)continue
   const plot=frontGarden(f,edge,depth)!
   if(!fits(plot,true))continue
   reservePlot(plot)
   records.push([Number(f.id),edge,depth])
   break
  }
  if(records.length===64)break
 }
 if(records.length)fronts[id]=records
}
// Fill short back yards last, without displacing any established garden.
for(const [id,homes] of houses){
 const assigned=new Set(lawns[id]?.map(r=>r[0]))
 for(const f of homes){
  if(assigned.has(Number(f.id))||f.tags?.name||f.holes?.length||buildingHeight(f.tags,f.points)<.45)continue
  addLawn(id,f,[.7,.5])
 }
}
// Shared paving and planting beside larger blocks. Give housing priority
// over unnamed footprints. Test whole rectangles after reserving all gardens.
const courtyards:Record<string,number[][]>={}
for(const {id,data} of cells){
 const records:number[][]=[]
 const blocks=data.buildings.filter(f=>!f.tags?.name&&buildingHeight(f.tags,f.points)>=.6&&
  (['apartments','residential','terrace'].includes(f.tags?.building??'')||
   (f.tags?.building==='yes'&&f.points.length>5&&footprintArea(f.points)>=1.6)))
 blocks.sort((a,b)=>Number(a.tags?.building==='yes')-Number(b.tags?.building==='yes'))
 for(const f of blocks){
  const edges=f.points.slice(1).map((b,i)=>({edge:i+1,length:Math.hypot(b[0]-f.points[i][0],b[1]-f.points[i][1])}))
   .filter(e=>e.length>=.86).sort((a,b)=>b.length-a.length)
  place:for(const depth of [.94,.64]){
   for(const {edge,length} of edges){
    for(const limit of length>1.93?[2.8,1.85]:[2.8]){
     const plot=courtyard(f,edge,depth,limit)
     if(!plot||!fits(plot,true)||pavementDepth(plot)<depth/2+.25)continue
     reservePlot(plot)
     records.push([Number(f.id),edge,depth,limit])
     break place
    }
   }
  }
  if(records.length===16)break
 }
 if(records.length)courtyards[id]=records
}
// The fourth courtyard value caps the width. On lawns the optional fourth
// value skips hedges and walls where they would meet a garden tree.
const trees=Object.values(gardens).flat()
for(const {lawn,record} of planned)if(hedgeBlocked(lawn,trees))record.push(1)

// Borders belong inside parks, which were off limits for residential gardens.
// Reuse the spatial index with a two-metre clearance around each full bed.
grid.clear()
for(const {data} of cells){
 for(const f of [...data.buildings,...data.water])reserve(f.points,.21,true)
 for(const f of data.railways)reserve(f.points,.36)
 for(const f of data.trees)reserve(f.points,.27)
 for(const f of data.roads){
  const {walking,width}=boroughRoadProfile(f.kind)
  reserve(f.points,width/2+(walking?.22:.35))
 }
}
for(const p of [...furniture,...avenues,...trees])reserve([p],.33)
for(const c of boroughCourts)reserve([[c.x,c.z]],Math.max(c.width,c.depth)+.2)
const borders:Record<string,number[][]>={}
for(const {id,data,bounds:[left,top,right,bottom]} of cells){
 const parks=cells.filter(({bounds:[l,t,r,b]})=>l<right+1&&t<bottom+1&&r>left-1&&b>top-1).flatMap(c=>c.data.parks)
 const walks=data.roads.flatMap(({points,kind})=>{
  const {walking,width}=boroughRoadProfile(kind)
  return walking&&kind!=='steps'?points.slice(1).map((b,i)=>({a:points[i],b,width})):[]
 })
 const sites=flowerBorderSites(walks,parks,.1,16,(x,z)=>!clear([x,z]))
 if(!sites.length)continue
 borders[id]=sites.map(({x,z,angle})=>{
  reserve([[x,z]],.4)
  return [x,z,angle].map(n=>Math.round(n*10000)/10000)
 })
}
for(const [name,data] of Object.entries({gardens,lawns,frontages:fronts,courtyards,borders})){
 const lines=Object.entries(data).map(([id,sites])=>JSON.stringify(id)+':'+JSON.stringify(sites))
 fs.writeFileSync('src/scene/borough-'+name+'.json','{\n'+lines.join(',\n')+'\n}\n')
}
