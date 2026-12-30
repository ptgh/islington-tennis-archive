// Run after a map import or route change with
// node --experimental-strip-types scripts/build-borough-parking.ts
// Illustrative parked cars only. Check across cell boundaries at bake time
// so a side street never obstructs a vehicle arriving from a neighbouring cell.
import fs from 'node:fs'
import transport from '../src/data/borough-transport.json' with {type:'json'}
import {boroughAmenities} from '../src/data/boroughAmenities.ts'
import {boroughBounds,boroughCourts,boroughGeography,containsPoint,westernLimit,type BoroughCell} from '../src/scene/boroughGeometry.ts'
import {lifePaths} from '../src/scene/boroughLifePaths.ts'
import {boroughRoadProfile} from '../src/scene/boroughStreetEdges.ts'
import {isHighburyTerrace} from '../src/scene/highburyTerrace.ts'

const cells=boroughGeography.cells.map(({id,url})=>({id,data:JSON.parse(fs.readFileSync('public/'+url,'utf8')) as BoroughCell}))
type Obstacle={points:number[][];radius:number;area:boolean}
const grid=new Map<string,Obstacle[]>()
const bucket=(v:number)=>Math.floor(v/3)
function reserve(points:number[][],radius:number,area=false){
 const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]),item={points,radius,area}
 const xEnd=bucket(Math.max(...xs)+radius),zEnd=bucket(Math.max(...zs)+radius)
 for(let x=bucket(Math.min(...xs)-radius);x<=xEnd;x++)for(let z=bucket(Math.min(...zs)-radius);z<=zEnd;z++){
  const key=x+','+z,nearby=grid.get(key)??[]
  nearby.push(item);grid.set(key,nearby)
 }
}
function clear(x:number,z:number,own:number[][]){
 if(z<boroughBounds.minZ+.3||z>boroughBounds.maxZ-.3||x>boroughBounds.maxX-.3||
    x<Math.max(westernLimit(z-.3),westernLimit(z+.3))+.3)return false
 for(const {points,radius,area} of grid.get(bucket(x)+','+bucket(z))??[]){
  if(points===own)continue
  if(area&&containsPoint(x,z,points))return false
  if(points.length===1&&Math.hypot(x-points[0][0],z-points[0][1])<radius)return false
  for(let i=1;i<points.length;i++){
   const [a,b]=points[i-1],dx=points[i][0]-a,dz=points[i][1]-b
   const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)))
   if(Math.hypot(x-a-t*dx,z-b-t*dz)<radius)return false
  }
 }
 return true
}

// A 2.4 m disc encloses the whole parked body. Leave extra space for
// walking paths, turning traffic, bus overhang, stops and junctions.
for(const line of Object.values(transport))for(let i=1;i<line.length;i++)reserve([line[i-1],line[i]],1)
for(const stop of boroughAmenities.busStops)reserve([[(stop.lng+.115)*6900,-(stop.lat-51.549)*11100]],1.3)
for(const court of boroughCourts)reserve(court.points,.5,true)
for(const {data} of cells){
 for(const f of [...data.buildings,...data.water,...data.parks])reserve(f.points,.3,true)
 for(const f of data.trees)reserve(f.points,.4)
 for(const f of data.railways)reserve(f.points,.6)
 for(const f of data.roads)reserve(f.points,boroughRoadProfile(f.kind).width/2+.28)
 const routes=lifePaths(data)
 for(const r of [...routes.cars,...routes.cycles,...routes.motors])reserve(r.points??[r.a,r.b],.66)
}
const parking:Record<string,number[][]>={}
for(const {id,data} of cells){
 const sites:number[][]=[],used=new Set<string>()
 const limit=data.buildings.some(isHighburyTerrace)?7:18
 // Short groups on one kerb only, aligned with left-hand traffic.
 for(const street of data.roads){
  if(street.kind!=='residential'||street.points.length!==2)continue
  const [[x,z],[u,v]]=street.points,length=Math.hypot(u-x,v-z),way=String(street.id).split(':')[0]
  if(length<1.6||used.has(way))continue
  const dx=(u-x)/length,dz=(v-z)/length,seed=Math.abs(Math.round(x*131+z*173)),side=seed%2?1:-1
  const heading=+Math.atan2(-dz*side,dx*side).toFixed(4)
  let placed=0
  for(let d=.78;d<length-.74;d+=.54){
   const a=+(x+dx*d+dz*side*.143).toFixed(3),b=+(z+dz*d-dx*side*.143).toFixed(3)
   if(!clear(a,b,street.points))continue
   sites.push([a,b,heading]);reserve([[a,b]],.5);used.add(way)
   if(++placed===1+seed%3||sites.length===limit)break
  }
  if(sites.length===limit)break
 }
 if(sites.length)parking[id]=sites
}
const rows=Object.entries(parking).map(([id,sites])=>JSON.stringify(id)+':'+JSON.stringify(sites))
fs.writeFileSync('src/scene/borough-parking.json','{\n'+rows.join(',\n')+'\n}\n')
console.log(Object.values(parking).flat().length,'parked cars in',rows.length,'cells')
