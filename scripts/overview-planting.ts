// Feed the overview bake the same checked plots as createBoroughTile. Nothing
// is fetched at runtime and no second set of garden coordinates is stored.
import { readFileSync } from 'node:fs'
import { boroughGeography, type BoroughCell } from '../src/scene/boroughGeometry.ts'
import { avenueTreeSites } from '../src/scene/boroughFurniture.ts'
import { courtyard, frontGarden, terraceLawn, type Lawn } from '../src/scene/terraceLawn.ts'
import lawns from '../src/scene/borough-lawns.json' with {type:'json'}
import fronts from '../src/scene/borough-frontages.json' with {type:'json'}
import yards from '../src/scene/borough-courtyards.json' with {type:'json'}
import parks from '../src/scene/borough-park-details.json' with {type:'json'}
import streetTrees from '../src/scene/borough-street-trees.json' with {type:'json'}

function rectangle({x,z,nx,nz,width,depth}:Lawn, w=width, d=depth, across=0, out=0){
 return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{
  const u=across+a*w/2, v=out+b*d/2
  return [x+nz*u+nx*v,z-nx*u+nz*v]
 })
}
const plots:number[][][]=[], paving:number[][][]=[], trees:number[][]=[]
const parkSites:Record<string,Record<string,number[][]>>=parks
for(const {id,url} of boroughGeography.cells){
 const cell:BoroughCell=JSON.parse(readFileSync('public/'+url,'utf8'))
 const houses=new Map(cell.buildings.map(f=>[f.id,f]))
 const sites=(source:Record<string,number[][]>)=>source[id]??[]
 for(const [key,edge,depth] of sites(lawns)){
  const house=houses.get(key), plot=house&&terraceLawn(house,edge,depth)
  if(plot)plots.push(rectangle(plot))
 }
 for(const [key,edge,depth] of sites(fronts)){
  const house=houses.get(key), plot=house&&frontGarden(house,edge,depth)
  if(!plot)continue
  plots.push(rectangle(plot))
  paving.push(rectangle(plot,plot.path,depth,plot.entry))
 }
 for(const [key,edge,depth,limit] of sites(yards)){
  const house=houses.get(key), plot=house&&courtyard(house,edge,depth,limit)
  if(!plot)continue
  const bed=(plot.width-.32)/2
  for(const side of [-1,1])plots.push(rectangle(plot,bed-.035,depth-.275,side*(plot.width/2-bed/2-.025),.08))
 }
 for(const {x,z} of avenueTreeSites(cell))trees.push([x,z])
 trees.push(...sites(streetTrees))
 for(const habit of ['plane','wood','fruit']){
  for(const [x,z] of parkSites[id]?.[habit]??[])trees.push([x,z])
 }
}
process.stdout.write(JSON.stringify({plots,paving,trees}))
