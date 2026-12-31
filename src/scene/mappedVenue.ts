import * as THREE from 'three'
import { connectAccessPaths, connectedWalkRoutes, crossingSegments } from './accessPaths.ts'
import { streetEdgePieces, type StreetSegment } from './streetNetwork.ts'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import geography from '../data/iconic-geography.json' with { type: 'json' }
import { cloneArchitecturalFinish } from './miniatureMaterials.ts'
import type { createMiniatureMaterials } from './miniatureMaterials'
import { createFootprintRoof, createFootprintGables, setFlatRoofUVs } from './footprintRoof.ts'
import { mappedRailwayParts, RAIL_SLEEPER_LENGTH } from './mappedRailway.ts'
import { clubCourtSurface, type ClubCourtSurface } from './clubSurfaces.ts'
import { createWaterFinish } from './waterFinish.ts'
import { flowerBorderSites } from './boroughFurniture.ts'

// Horizontal scales of the show-court shade around a bistro table and its clearance in metres.
export const TERRACE_SHADE = { width:1.26, depth:1.1, radius:2.45 } as const

type Point = number[]
type Feature = { id: number; tags: Record<string, string>; points: Point[]; outlines?: Point[][] }
type Venue = 'wimbledon' | 'queens'
type Box = (x:number,y:number,z:number,w:number,h:number,d:number,colour:string,shadow?:boolean)=>void
export type VenuePrimitives = {
  scene: THREE.Scene; finishes: ReturnType<typeof createMiniatureMaterials>; box: Box
  pathJoin: (x:number,z:number,width:number,colour?:string)=>void
  place: (x:number,z:number,angle:number,scale:number,draw:()=>void)=>void
  tree: (x:number,z:number,size:number,shade:string)=>void
  windowBox: (sill:number)=>void
  parkBenchPair: (x:number,z:number,angle:number)=>void
  parkedCar: (colour:string,variation:number)=>void
  court: (x:number,z:number,width?:number,depth?:number,apron?:number,surface?:ClubCourtSurface)=>void
  extractor: (x:number,y:number,z:number)=>void
  rooflight: (x:number,y:number,z:number,scale:number)=>void
  dormer: (x:number,y:number,z:number,angle:number,detailed:boolean)=>void
  border: (x:number,z:number,angle:number)=>void
  terraceTable: (x:number,y:number,z:number,angle:number)=>void
  sash: (y:number,width:number,height:number,hood?:boolean)=>void
  doorway: (colour:string)=>void
  balcony: (x:number,side:number)=>void
  clock: (y:number,radius:number)=>void
  bowl: (x:number,z:number,tiers:number)=>void
  centreStand: (x:number,z:number,tiers:number)=>void
  smallerStand: (x:number,z:number,tiers:number)=>void
  queensStand: ()=>void
}
export const venueGeography = geography
const closed = (p:Point[])=>p.length>3 && p[0][0]===p[p.length-1][0] && p[0][1]===p[p.length-1][1]
export function inside(p:Point, polygon:Point[]) {
  let hit=false
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++) {
    const a=polygon[i],b=polygon[j]
    if((a[1]>p[1])!==(b[1]>p[1]) && p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit
  }
  return hit
}
/** Roof furniture must fit completely, including its clearance. Corner tests
 * alone miss a concave notch cutting through the middle of a rectangle. */
export function roofDetailFits(points:Point[],roof:{x:number;z:number;angle:number},x:number,z:number,width:number,depth:number,clearance=.3) {
  const c=Math.cos(roof.angle),s=Math.sin(roof.angle),w=width/2+clearance,d=depth/2+clearance
  const corners=[[-w,-d],[w,-d],[w,d],[-w,d]].map(([dx,dz])=>[roof.x+(x+dx)*c+(z+dz)*s,roof.z-(x+dx)*s+(z+dz)*c])
  if(!corners.every(p=>inside(p,points)))return false
  return !corners.some((a,i)=>points.some((b,j)=>j>0&&crossingSegments(a,corners[(i+1)%4],points[j-1],b)))
}
export function footprint(points:Point[]) {
  const p=closed(points)?points.slice(0,-1):points
  let best={x:0,z:0,width:Infinity,depth:Infinity,angle:0,area:Infinity}
  for(let i=0;i<p.length;i++) {
    const next=p[(i+1)%p.length], angle=-Math.atan2(next[1]-p[i][1],next[0]-p[i][0]),c=Math.cos(angle),s=Math.sin(angle)
    const xs=p.map(([x,z])=>x*c-z*s),zs=p.map(([x,z])=>x*s+z*c)
    const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...zs),b=Math.max(...zs),area=(r-l)*(b-t)
    if(area<best.area)best={x:(l+r)/2*c+(t+b)/2*s,z:-(l+r)/2*s+(t+b)/2*c,width:r-l,depth:b-t,angle,area}
  }
  if(best.width>best.depth) [best.width,best.depth,best.angle]=[best.depth,best.width,best.angle+Math.PI/2]
  return best
}
// Half-spans in world metres, rounded outwards to clear stand roofs and decks.
const standBounds:Record<number,[number,number]>={
  1370859960:[53,64],1370859959:[50,59],1370859961:[24,30],1370859962:[26,33],225547287:[25,31],
}

/** Keep planting off the illustrated stands and the full fenced aprons,
 * including the extra run-off beyond the corners of each mapped pitch. */
export function courtPlantingClearance(id:number,b:ReturnType<typeof footprint>){
  const [hx,hz]=standBounds[id]??[b.width/1.76+2.5,b.depth/1.76+2.5]
  const c=Math.cos(b.angle),s=Math.sin(b.angle)
  return ([px,pz]:Point,r:number)=>{
    const x=px-b.x,z=pz-b.z
    return Math.abs(x*c-z*s)>=hx+r||Math.abs(x*s+z*c)>=hz+r
  }
}
/** Return along the other side of the same straight path. The visitor
 * animation closes each walk, so both turns must also fit on the paving. */
export function visitorCircuit(road:StreetSegment,side:-1|0|1,streets:StreetSegment[],boundaries:StreetSegment[]){
  const offset=(road.width/2+1)*side
  const {a,b}=road,length=Math.hypot(b[0]-a[0],b[1]-a[1])
  if(length<26)return
  const dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length
  const at=(d:number,r=0)=>[a[0]+d*dx-(offset+r)*dz,a[1]+d*dz+(offset+r)*dx]
  const from=Math.max(5,length/2-24),to=length-from
  const p=at(from),q=at(to)
  // A single unbroken strip must clear side streets and protected edges.
  const clear=(edges:StreetSegment[])=>streetEdgePieces(p,q,edges,.95)
    .some(([u,v])=>Math.hypot(u[0]-v[0],u[1]-v[1])>=to-from-.01)
  if(!clear(streets.filter(s=>s!==road))||!clear(boundaries))return
  return {p,q,dx,dz,points:[at(from,.36),at(to,.36),at(to,-.36),at(from,-.36)]}
}

const random=(n:number)=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v)}
const paint=['#b39a79','#c7b090','#b0876e','#d1bba0','#ad8269','#c4ad90','#9e775f']
const roofs=['#7c8983','#6b7a74','#87918a','#74807b']
// A soft palette for the mapped flat roofs and surrounding blocks.
const flatRoofs=['#b3b8b2','#a8aea8','#bcbfb7']
const foliage=['#64814a','#769354','#8da260','#a0ad6e','#6d8b4d']

/** Draw mapped ground geometry; architectural decoration deliberately remains a miniature. */
export function createMappedVenue(id:Venue, api:VenuePrimitives) {
  const {scene,finishes,box,place,tree,court,pathJoin}=api
  const data=geography[id], features=data.features as unknown as Feature[]
  const venue=features.find(f=>id==='queens'?f.id===55149713:f.id===-4268203)!
  const buildings=features.filter(f=>f.tags.building && closed(f.points) && f.tags.building!=='roof')
  const roads=features.filter(f=>f.tags.highway && !['steps','platform','corridor'].includes(f.tags.highway))
  const pitches=features.filter(f=>f.tags.leisure==='pitch' && (f.tags.sport==='tennis'||/^Court No/.test(f.tags.name||'')) && closed(f.points))
  const otherPitches=features.filter(f=>f.tags.leisure==='pitch'&&closed(f.points)&&!pitches.includes(f))
  const grounds=venue?.points||[]
  const outlines=venue?.outlines||[grounds]
  const withinVenue=(p:Point)=>outlines.some(outline=>inside(p,outline))
  const geometryBatches=new Map<THREE.Material,THREE.BufferGeometry[]>()
  const waterAreas=features.filter(f=>f.tags.natural==='water'&&closed(f.points))
  const water=waterAreas.length?createWaterFinish('#7d9e9a'):undefined
  const mats=new Map<string,THREE.MeshStandardMaterial>()
  const mat=(colour:string,kind:'brick'|'roof'|'paving'|'grass'|'ground'|'plain'|'stucco'|'membrane'='plain')=>{
    const key=kind+colour
    if(!mats.has(key)){
      const m=kind==='plain'||kind==='ground'?new THREE.MeshStandardMaterial({roughness:.9}):cloneArchitecturalFinish(finishes[kind==='roof'?'slate':kind==='grass'?'parkGrass':kind==='membrane'?'mappedMembrane':kind],colour)
      if(kind==='ground'||kind==='paving')finishes.applyGroundGrain(m)
      m.color.set(colour); m.userData.castsShadow = kind === 'brick' || kind === 'roof' || kind === 'stucco'; mats.set(key,m)
    }
    return mats.get(key)!
  }
  function collect(g:THREE.BufferGeometry,m:THREE.Material) {
    const flat=g.index?g.toNonIndexed():g
    if(flat!==g)g.dispose()
    if(!geometryBatches.has(m))geometryBatches.set(m,[])
    geometryBatches.get(m)!.push(flat)
  }
  function shape(points:Point[],y:number,material:THREE.Material,roof?:ReturnType<typeof footprint>) {
    if(!closed(points))return
    const g=new THREE.ShapeGeometry(new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,-z))))
    g.rotateX(-Math.PI/2);g.translate(0,y,0)
    if(roof)setFlatRoofUVs(g,roof)
    collect(g,material)
  }
  function segment(a:Point,b:Point,width:number,y:number,colour:string,height=.06) {
    const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz)
    if(length<.05)return
    place((a[0]+b[0])/2,(a[1]+b[1])/2,-Math.atan2(dz,dx),1,()=>box(0,y,0,length,height,width,colour,false))
  }
  const allGround=[[-1100,-1100],[1100,-1100],[1100,1100],[-1100,1100],[-1100,-1100]]
  shape(allGround,-.24,mat('#8fa777','grass'))
  // Area geometry supplies the real park/garden/venue outlines, rather than a rectangular island.
  for(const f of features) {
    if(!closed(f.points)||f.tags.building||f.tags.leisure==='pitch'||f.tags.leisure==='stadium')continue
    if(f.tags.landuse==='residential')shape(f.points,-.18,mat('#a3ab90','ground'))
    else if(['park','garden','recreation_ground'].includes(f.tags.leisure)||['grass','forest','cemetery','meadow'].includes(f.tags.landuse)||['wood','scrub','grassland'].includes(f.tags.natural))shape(f.points,-.12,mat(f.tags.natural==='wood'?'#788e60':'#91a774','grass'))
    else if(f.tags.natural==='water'&&water)shape(f.points,-.10,water.material)
  }
  for(const outline of outlines)if(outline.length)shape(outline,-.14,id==='wimbledon'?mat('#e2d9c3','paving'):mat('#a1b180','grass'))
  // The cricket outfield by the lake and the croquet lawns have their own
  // surveyed edges. Keep the markings and orientation of play unspecified.
  for(const pitch of otherPitches)if(pitch.tags.surface==='grass')shape(pitch.points,-.11,mat('#a8bf81','grass'))
  // Sourced surface tracks only; the stored extract omits tunnels. Rail height
  // remains illustrative at ground level, as documented by the geography.
  const railway=mappedRailwayParts(data.railways)
  for(const part of railway.ballast)place(part.x,part.z,part.angle,1,()=>box(0,-.035,0,part.length,.28,3.4,'#a4a191',false))
  for(const part of railway.sleepers)place(part.x,part.z,part.angle,1,()=>box(0,.135,0,RAIL_SLEEPER_LENGTH,.12,2.6,'#746b51',false))
  for(const part of railway.rails)place(part.x,part.z,part.angle,1,()=>box(0,.255,0,part.length,.13,.075,'#3f5b49',false))
  const roadSegments:{a:Point;b:Point;width:number;path:boolean}[]=[]
  const visitorStreets:typeof roadSegments=[]
  for(const f of roads) {
    if(f.tags.area==='yes') { shape(f.points,.01,mat('#c7c5b0','paving')); continue }
    const path=['footway','path','pedestrian','cycleway'].includes(f.tags.highway)
    const pathColour=f.tags.surface==='asphalt'?'#a4a598':['paved','paving_stones','concrete'].includes(f.tags.surface)?'#ccc5b0':'#c9c2ad'
    const width=path?2.4:f.tags.highway==='service'?4.2:['primary','secondary','tertiary'].includes(f.tags.highway)?8:5.5
    for(let i=1;i<f.points.length;i++) {
      const a=f.points[i-1],b=f.points[i]
      segment(a,b,width+(path?.3:3.6),.01,path?pathColour:'#ccc5b0')
      if(!path)segment(a,b,width,.065,'#85897e')
      const road={a,b,width,path}
      roadSegments.push(road)
      if(['footway','path','pedestrian','residential','tertiary','secondary'].includes(f.tags.highway)&&Math.hypot(b[0]-a[0],b[1]-a[1])>=26)visitorStreets.push(road)
    }
    if(path)for(let i=1;i<f.points.length-1;i++){
      const a=f.points[i-1],p=f.points[i],b=f.points[i+1],first=Math.hypot(p[0]-a[0],p[1]-a[1]),last=Math.hypot(b[0]-p[0],b[1]-p[1])
      if(first>.05&&last>.05&&Math.abs((p[0]-a[0])*(b[1]-p[1])-(p[1]-a[1])*(b[0]-p[0]))/(first*last)>.08)pathJoin(p[0],p[1],width+.3,pathColour)
    }
  }
  const carriageways=roadSegments.filter(s=>!s.path)
  for(const road of carriageways){
    const {a,b,width}=road,length=Math.hypot(b[0]-a[0],b[1]-a[1])
    if(length<.05)continue
    const ux=(b[0]-a[0])/length,uz=(b[1]-a[1])/length,others=carriageways.filter(s=>s!==road)
    for(const side of [-1,1]){
      const offset=side*(width/2+.09)
      for(const [from,to] of streetEdgePieces([a[0]-uz*offset,a[1]+ux*offset],[b[0]-uz*offset,b[1]+ux*offset],others))segment(from,to,.18,.13,'#c2baa6',.12)
    }
    if(width>=8)for(let d=4;d<length-4;d+=9){
      const point=(distance:number)=>[a[0]+ux*distance,a[1]+uz*distance]
      for(const [from,to] of streetEdgePieces(point(d),point(d+2.7),others))segment(from,to,.14,.11,'#e4dfcb',.015)
    }
  }
  const accessSource=roads.filter(f=>f.tags.area!=='yes').map(f=>({
    id:f.id,points:f.points,
    width:['footway','path','pedestrian','cycleway'].includes(f.tags.highway)?2.4:f.tags.highway==='service'?4.2:['primary','secondary','tertiary'].includes(f.tags.highway)?8:5.5,
    walkable:['footway','path','pedestrian'].includes(f.tags.highway)&&f.points.every(withinVenue),
  }))
  const solids=[...buildings,...pitches,...features.filter(f=>f.tags.leisure==='stadium'&&closed(f.points))]
  const barriers=features.filter(f=>['wall','retaining_wall','fence','hedge'].includes(f.tags.barrier))
  const access=connectAccessPaths(accessSource,(a,b)=>{
    const steps=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.4))
    for(let i=0;i<=steps;i++){
      const p=[a[0]+(b[0]-a[0])*i/steps,a[1]+(b[1]-a[1])*i/steps]
      if(!withinVenue(p)||solids.some(f=>inside(p,f.points)||f.points.some((q,j)=>j>0&&distance(p,f.points[j-1],q)<.4)))return false
    }
    return !barriers.some(f=>f.points.some((p,i)=>i>0&&crossingSegments(a,b,f.points[i-1],p)))
  })
  for(const link of access.links){
    segment(link.points[0],link.points[1],link.width,.04,'#c9c2ad')
    for(const [x,z] of link.points)pathJoin(x,z,link.width)
    roadSegments.push({a:link.points[0],b:link.points[1],width:link.width,path:true})
  }
  // Mapped garden walls and fences tie the blocks to their actual plots.
  for (const f of features.filter(f=>f.tags.barrier)) {
    const kind=f.tags.barrier
    if(!['wall','retaining_wall','fence','hedge'].includes(kind))continue
    for(let i=1;i<f.points.length;i++) {
      const a=f.points[i-1],b=f.points[i]
      if(kind==='fence') {
        segment(a,b,.07,.8,'#536653',.07)
        segment(a,b,.07,1.5,'#536653',.07)
        const length=Math.hypot(b[0]-a[0],b[1]-a[1]),steps=Math.max(1,Math.ceil(length/3))
        for(let n=0;n<=steps;n++)box(a[0]+(b[0]-a[0])*n/steps,.8,a[1]+(b[1]-a[1])*n/steps,.09,1.6,.09,'#536653',false)
      } else {
        segment(a,b,kind==='hedge'?.8:.28,.4,kind==='hedge'?'#64814a':'#b39a79',.8)
        if(kind!=='hedge')segment(a,b,.34,.83,'#d1c8b4',.08)
      }
    }
  }
  const windows:{x:number;z:number;angle:number;sill:number}[]=[]
  // Real building footprints, individually detailed with the same sash windows,
  // stone cornices, dormers and chimney pots as the Highbury miniature.
  for(const f of buildings) {
    if([698577938,698577939,225547271].includes(f.id))continue // Tournament stand models below.
    const b=footprint(f.points)
    if(b.area<9 || b.area>26000)continue
    const inVenue=withinVenue([b.x,b.z])
    const floors=Math.min(6,Math.max(1,Number(f.tags['building:levels'])||(f.tags.building==='apartments'?4:inVenue?2:id==='queens'?3:2)))
    const height=Math.min(24,Number.parseFloat(f.tags.height)||floors*2.8)
    const residential=!inVenue&&['house','apartments','terrace','residential','semidetached_house'].includes(f.tags.building)
    const clubhouse=id==='queens' && f.id===698577941
    // Clubhouse colours and balcony detail reference the club's own About photograph:
    // https://www.queensclub.co.uk/About_the_Club.aspx
    const colour=clubhouse?'#ad7759':paint[Math.floor(random(f.id)*paint.length)], roofTone=clubhouse?'#796c59':roofs[Math.abs(f.id)%roofs.length]
    const sh=new THREE.Shape(f.points.slice(0,-1).map(([x,z])=>new THREE.Vector2(x,-z)))
    const g=new THREE.ExtrudeGeometry(sh,{depth:height,bevelEnabled:false,steps:1})
    g.rotateX(-Math.PI/2)
    const uv=g.getAttribute('uv');for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/6,uv.getY(i)/6)
    const modern = inVenue && !clubhouse && b.area > 500
    collect(g,mat(colour,modern?'stucco':'brick'))
    let polygonArea=0
    for(let i=1;i<f.points.length;i++)polygonArea+=f.points[i-1][0]*f.points[i][1]-f.points[i][0]*f.points[i-1][1]
    const coverage=Math.abs(polygonArea)/2/b.area
    const pitched=coverage>.60 && b.width<32 && f.tags['roof:shape']!=='flat' && (!inVenue || clubhouse)
    shape(f.points,height+.035,pitched?mat(roofTone,'roof'):mat(flatRoofs[Math.abs(f.id)%flatRoofs.length],'membrane'),pitched?undefined:b)
    for(let i=1;i<f.points.length;i++) {
      const a=f.points[i-1],c=f.points[i],dx=c[0]-a[0],dz=c[1]-a[1],len=Math.hypot(dx,dz)
      if(len<2)continue
      const sign=polygonArea>0?1:-1, nx=dz/len*sign,nz=-dx/len*sign
      const outward=Math.atan2(nx,nz)
      segment(a,c,.26,height-.15,'#ded6c4',.28)
      segment(a,c,.22,.23,'#c2baa6',.46)
      for(let level=1;level<floors;level++)segment(a,c,.12,level*height/floors-.15,'#c2baa6',.12)
      // The long east-facing elevation overlooks the arena. Keep additions tied
      // to this mapped facade, rather than decorating neighbouring homes.
      if(clubhouse && len>20 && nx>.5) {
        place((a[0]+c[0])/2+nx*.65,(a[1]+c[1])/2+nz*.65,-Math.atan2(dz,dx),1,()=>{
          box(0,2.7,0,len,.18,1.5,'#d7d0ba')
          box(0,3.65,-sign*.7,len,.08,.08,'#344740',false)
          box(0,3.06,-sign*.7,len,.043,.06,'#344740',false)
          for(let rail=-len/2+.3;rail<len/2;rail+=.7)box(rail,3.2,-sign*.7,.045,.9,.045,'#344740',false)
          const count=Math.floor(len/3.8)
          for(let j=0;j<count;j++) {
            const bay=len*((j+.5)/count-.5)
            box(bay,1.35,0,.15,2.7,.15,'#344740')
            api.balcony(bay,-sign)
          }
        })
        // A small clock gable faces the arena, between the balcony and ridge.
        place((a[0]+c[0])/2+nx*.14,(a[1]+c[1])/2+nz*.14,outward,1,()=>{
          box(0,height+.5,0,2.16,1.38,.45,'#ad7759')
          box(0,height-.08,.12,2.54,.21,.62,'#ded6c4')
          for(let tier=0;tier<4;tier++)box(0,height+1.2+tier*.14,0,2.55-tier*.61,.16,.56,'#ded6c4')
          place(0,.25,0,1,()=>api.clock(height+.62,.62))
        })
      }
      if(modern && len>=6) {
        // Drainage hardware gives the tall wall a familiar human scale. It is
        // illustrative and follows the existing facade, without changing access.
        place(a[0]+dx/len*.42+nx*.24,a[1]+dz/len*.42+nz*.24,-Math.atan2(dz,dx),1,()=>{
          box(0,height/2,0,.10,height-.55,.14,'#66736c',false)
          for(const y of [1.0,height-.9])box(0,y,0,.22,.09,.22,'#66736c',false)
        })
        // Restrained glazed bays and piers, rather than domestic sash windows
        // on large venue halls. All elevations remain on the mapped outline.
        const bays=Math.max(2,Math.floor(len/4)),angle=-Math.atan2(dz,dx)
        const museum=f.id===121750021&&nx>.8&&len>22
        for(let j=0;j<bays;j++) {
          const x=a[0]+dx*(j+.5)/bays+nx*.12,z=a[1]+dz*(j+.5)/bays+nz*.12
          place(x,z,angle,1,()=>{
            const bay=len/bays
            // Continuous piers frame the glazing; the dark surround sits
            // behind the projecting stone lintel and sill.
            for(const side of (j===0?[-1,1]:[1]))box(side*(bay/2-.14),height/2,0,.18,height-.4,.4,'#c2baa6',false)
            for(let level=0;level<floors;level++){
              // The museum's recessed east bay has its own glazed canopy.
              if(museum&&level===0&&j===Math.floor(bays/2)){
                place(0,0,sign>0?Math.PI:0,1,()=>{
                  box(0,1.24,.05,bay-.26,2.48,.18,'#244b3d')
                  for(const side of [-1,1]){
                    box(side*.61,1.27,.15,1.1,2.19,.08,'#456b63',false)
                    box(side*.13,1.14,.23,.045,.68,.08,'#ded6c4',false)
                    box(side*(bay/2-.19),1.31,1.74,.12,2.62,.12,'#244b3d')
                  }
                  box(0,2.64,1,bay+.32,.12,2.04,'#456b63')
                  for(let rib=-2;rib<=2;rib++)box(rib*bay/4,2.71,1,.09,.13,2.04,'#244b3d')
                  box(0,2.62,2,bay+.44,.36,.13,'#244b3d')
                  box(0,2.56,2.08,bay+.44,.09,.045,'#ab92bf',false)
                })
                continue
              }
              const y=(level+.55)*height/floors,windowHeight=Math.min(1.75,height/floors*.55)
              box(0,y,0,bay-.25,windowHeight+.16,.12,'#344c44',false)
              box(0,y,0,bay-.4,windowHeight,.16,'#456b63',false)
              box(0,y-windowHeight/2-.08,0,bay-.2,.12,.3,'#ded6c4',false)
              box(0,y+windowHeight/2+.09,0,bay-.2,.14,.38,'#ded6c4',false)
              box(0,y,0,.06,windowHeight,.23,'#c2baa6',false)
            }
          })
        }
        continue
      }
      if(len<3.2)continue
      const columns=Math.max(1,Math.floor(len/3.0)),storey=height/floors
      for(let j=0;j<columns;j++) {
        const x=a[0]+dx*(j+.5)/columns,z=a[1]+dz*(j+.5)/columns
        place(x,z,outward,1,()=>{
          // A doorway takes the place of the whole lower opening, including
          // its sill. The original front door positions remain unchanged.
          const door=j%3===0&&storey>=2.5
          if(door)api.doorway(clubhouse?'#25395b':['#344c44','#3b504f','#724740'][Math.abs(f.id+Math.floor(j/3))%3])
          for(let level=door?1:0;level<floors;level++){
            const hood=clubhouse||(level===0&&f.id%3===0)
            const y=(level+.535)*storey,h=Math.min(1.35,storey*.46)
            api.sash(y,1.02,h,hood)
            if(residential&&level===1&&j%3===1&&storey>=2.5)windows.push({x,z,angle:outward,sill:y-h*.52})
          }
        })
      }
    }
    if(pitched) {
      const roofRise=Math.min(3.3,b.width*.30)
      collect(createFootprintRoof(f.points,b,height+.04,roofRise),mat(roofTone,'roof'))
      collect(createFootprintGables(f.points,b,height+.04,roofRise),mat(colour,'brick'))
      for(let edge=1;edge<f.points.length;edge++)segment(f.points[edge-1],f.points[edge],.18,height+.03,'#4d5e56',.14)
      // Furniture fits the mapped outline and sits on the same roof slope.
      // Retain the gabled silhouette on distant terraces without modelling
      // every sash bar beyond the streets immediately adjoining the club.
      const detailed=inVenue||outlines.some(ring=>ring.some((p,i)=>i>0&&distance([b.x,b.z],ring[i-1],p)<65))
      place(b.x,b.z,b.angle+Math.PI/2,1,()=>{
        const width=b.depth,depth=b.width
        const chimneys=Math.max(1,Math.floor(width/9)),spacing=width/chimneys
        for(const side of [-1,1]) {
          for(let d=-width/2+3;d<width/2-2;d+=6) {
            const stackDistance=Math.abs((d+width/2)%spacing-spacing/2)
            if(side<0&&depth*.11<1.4&&stackDistance<1.3)continue
            if(!roofDetailFits(f.points,b,side*depth*.26,-d,1.65,1.42))continue
            api.dormer(d,height+.04+roofRise*.48,side*depth*.26,side<0?Math.PI:0,detailed)
          }
        }
        for(let j=0;j<chimneys;j++) {
          const x=-width/2+(j+.5)*spacing
          if(!roofDetailFits(f.points,b,-depth*.15,-x,1.2,1.05))continue
          const y=height+.04+roofRise*.7+.6
          box(x,y,-depth*.15,.85,2.1,1.0,colour)
          box(x,y+1.08,-depth*.15,1.05,.16,1.2,'#d6d0bf')
          for(const dx of [-.23,.23])box(x+dx,y+1.43,-depth*.15,.18,.56,.18,'#aa7355')
        }
      })
    } else {
      // Complex mansion blocks retain their exact outline and get a restrained roof/parapet.
      for(let i=1;i<f.points.length;i++)segment(f.points[i-1],f.points[i],.35,height+.3,roofTone,.65)
      if(modern)for(let i=1;i<f.points.length;i++)segment(f.points[i-1],f.points[i],.5,height+.66,'#ded6c4',.1)
      // Flat-roofed blocks get chimney stacks and lift housings so no roof reads as a bare slab.
      if(!inVenue&&b.width>6&&b.depth>6)place(b.x,b.z,b.angle,1,()=>{
        const r=random(f.id+7)
        box((r-.5)*b.width*.4,height+.9,(r*3%1-.5)*b.depth*.4,1.8,1.5,1.4,'#c9c2b2')
        for(const sx of [-1,1]){box(sx*b.width*.3,height+1.1,b.depth*.28,.8,1.9,.9,colour);for(const dx of [-.2,.2])box(sx*b.width*.3+dx,height+2.25,b.depth*.28,.16,.5,.16,'#aa7355')}
      })
      if(inVenue)place(b.x,b.z,b.angle,1,()=>{
        const occupiedRoof:{x:number;z:number;width:number;depth:number}[]=[]
        const clear=(x:number,z:number,width:number,depth:number)=>roofDetailFits(f.points,b,x,z,width,depth)&&!occupiedRoof.some(item=>Math.abs(x-item.x)<(width+item.width)/2+.5&&Math.abs(z-item.z)<(depth+item.depth)/2+.5)
        // Broader halls carry larger roof lanterns, using the same model
        // and checking its full scaled outline against the parapet.
        const scale=modern?Math.min(2.1,Math.max(1,b.width/16)):1
        const width=1.65*scale,depth=2.65*scale
        for(let z=-b.depth/2+5;z<b.depth/2-3;z+=9)for(const x of [-b.width*.18,b.width*.18]) {
          if(!clear(x,z,width,depth))continue
          occupiedRoof.push({x,z,width,depth})
          api.rooflight(x,height+.035,z,scale)
        }
        if(modern)for(let unit=0;unit<Math.min(4,Math.floor(b.area/1000));unit++){
          const x=(random(f.id+unit*13)-.5)*b.width*.55,z=(random(f.id+unit*29+9)-.5)*b.depth*.55
          if(!clear(x,z,3,2.2))continue
          occupiedRoof.push({x,z,width:3,depth:2.2})
          // Illustrative servicing detail, kept within the original roof outline.
          box(x,height+.16,z,3,.18,2.2,'#53645d')
          if(unit%2===0){
            api.extractor(x,height+.25,z)
            continue
          }
          box(x,height+.72,z,2.7,.95,1.9,'#b3b8b0')
          box(x,height+1.23,z,2.95,.12,2.1,'#d8ddd7')
          for(let fin=-.65;fin<=.65;fin+=.26)box(x,height+.72,z+fin,2.76,.08,.07,'#66736c',false)
        }
      })
    }
  }
  // Pick first-floor sashes facing a street, nearest the centre of the view.
  const streets=carriageways.filter(s=>s.width>=5.5)
  let boxes=0
  for(const {x,z,angle,sill} of windows.sort((a,b)=>Math.hypot(a.x,a.z)-Math.hypot(b.x,b.z))){
    const nx=Math.sin(angle),nz=Math.cos(angle),front=[x+10*nx,z+10*nz]
    if(!streets.some(s=>distance(front,s.a,s.b)<6))continue
    if(buildings.some(f=>inside([x+nx*.6,z+nz*.6],f.points)))continue
    place(x,z,angle,1,()=>api.windowBox(sill))
    if(++boxes===32)break
  }
  // Courts use mapped playing rectangles, including their actual orientation.
  const courtById=new Map<number,ReturnType<typeof footprint>>()
  for(const f of pitches) {
    const b=footprint(f.points)
    if(b.width>15||b.depth>29||b.width<8||b.depth<18)continue
    courtById.set(f.id,b)
    const featured=f.id in standBounds
    place(b.x,b.z,b.angle,1,()=>{
      // The oval stands supply their own elliptical grass apron.
      if(featured&&f.id===1370859960)box(0,.065,0,38,.08,60,'#3b6e4b',false)
      if(featured&&id==='queens')box(0,.065,0,28.4,.08,38.1,'#3b6e4b',false)
      court(0,0,b.width/.88,b.depth/.88,featured?5:2.5,clubCourtSurface(f.tags.surface))
    })
  }
  const show=(pitchId:number,scale:number,draw:()=>void)=>{
    const b=courtById.get(pitchId);if(b)place(b.x,b.z,b.angle,scale,draw)
  }
  if(id==='wimbledon') {
    show(1370859960,1.45,()=>api.centreStand(0,0,5))
    show(1370859959,1.32,()=>api.bowl(0,0,5))
    show(1370859961,1.02,()=>api.smallerStand(0,0,3))
    show(1370859962,1.12,()=>api.smallerStand(0,0,3))
  } else show(225547287,.78,api.queensStand)
  function distance(p:Point,a:Point,b:Point){
    const dx=b[0]-a[0],dz=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dz)/(dx*dx+dz*dz||1)))
    return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dz)
  }
  const stadiums=features.filter(f=>f.tags.leisure==='stadium' && closed(f.points))
  const near=(p:Point,points:Point[],r:number)=>points.some((a,i)=>i>0&&distance(p,points[i-1],a)<r)
  const courtChecks=Array.from(courtById,([pitch,b])=>courtPlantingClearance(pitch,b))
  const obstacles=[...otherPitches,...pitches.filter(f=>!courtById.has(f.id)),...waterAreas,...stadiums,...roads.filter(f=>f.tags.area==='yes')]
  const gardenClear=(p:Point,r:number,crown=r)=>courtChecks.every(check=>check(p,crown))&&
    !obstacles.some(f=>inside(p,f.points)||near(p,f.points,r))&&
    !barriers.some(f=>near(p,f.points,r))&&
    !roadSegments.some(s=>distance(p,s.a,s.b)<s.width/2+r)&&
    !data.railways.some(way=>near(p,way.points,1.7+r))&&
    !buildings.some(f=>inside(p,f.points)||near(p,f.points,r))
  const trees:Point[]=[]
  // The widest club tree has a .62 offset and tilted outer lobes up to
  // .59 wide, with leaves extending 1.18 times their unit scale.
  const crownRadius=(size:number)=>size*1.33
  const plant=(p:Point,size:number,seed:number)=>{
    if(trees.some(t=>Math.hypot(p[0]-t[0],p[1]-t[1])<4.2))return
    trees.push(p);tree(p[0],p[1],size,foliage[seed%foliage.length])
  }
  for(const t of data.trees)plant(t.point,3.2+random(t.id)*1.7,t.id)
  // Reserve part of the same tree budget for formal planting along the
  // club walks, street trees and loose groups on the lake bank.
  const edges=(points:Point[])=>points.slice(1).map((b,i)=>({a:points[i],b,width:0,path:false}))
  const byCentre=({a,b}:{a:Point;b:Point})=>Math.hypot(a[0]+b[0],a[1]+b[1])
  const avenue=[...roadSegments,...outlines.flatMap(edges),...otherPitches.flatMap(f=>edges(f.points))].sort((a,b)=>byCentre(a)-byCentre(b))
  function plantEdges(lines:typeof roadSegments,kind:'club'|'street'|'bank',limit:number){
    const lake=kind==='bank'
    const cap=Math.min(650,trees.length+limit)
    for(const [index,{a,b,width,path}] of lines.entries()){
      const dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz)
      const count=Math.floor(length/(lake?8:11))
      for(let i=0;i<count;i++)for(const side of [-1,1]){
        if(trees.length>=cap)return
        const seed=index*31+i*7+side+1,size=lake?3.2+random(seed)*1.6:2.7+random(seed)*1.4
        const offset=side*(width/2+(lake?6+random(seed+11)*7:path?4.8:7)),t=(i+.5)/count
        const p=[a[0]+dx*t-dz*offset/length,a[1]+dz*t+dx*offset/length]
        if(!lake&&(withinVenue(p)!==(kind==='club')||outlines.some(ring=>near(p,ring,3))))continue
        if(trees.some(tree=>Math.hypot(tree[0]-p[0],tree[1]-p[1])<7)||!gardenClear(p,crownRadius(size)))continue
        plant(p,size,seed)
        if(kind==='club'&&id==='wimbledon')place(p[0],p[1],-Math.atan2(dz,dx),1,()=>{
          box(0,-.02,0,4.5,.32,2.6,'#ded6c4',false)
          box(0,.19,0,4.1,.36,2.24,'#3b6e4b',false)
        })
      }
    }
  }
  plantEdges(avenue,'club',92)
  plantEdges(avenue.filter(s=>s.width>0&&!s.path),'street',52)
  const lake=waterAreas.find(f=>f.id===4313893)
  if(lake)plantEdges(edges(lake.points).sort((a,b)=>byCentre(a)-byCentre(b)),'bank',46)
  // Supplementary garden/park planting is decorative; mapped buildings/roads/courts stay clear.
  const green=features.filter(f=>closed(f.points)&&(['park','garden'].includes(f.tags.leisure)||['wood','scrub'].includes(f.tags.natural)||['grass','forest','cemetery'].includes(f.tags.landuse)))
  for(let i=0;i<8000;i++) {
    const p=[(random(i+401)*2-1)*data.extent[0],(random(i+19001)*2-1)*data.extent[1]]
    const inGrounds=withinVenue(p),inGreen=green.some(g=>inside(p,g.points))
    if(inGrounds&&!inGreen)continue
    if(!inGreen && random(i+57)>.20)continue
    const size=2.6+random(i+94)*2.0
    // The outer lobes can overhang a park path, never the fenced courts.
    if(!gardenClear(p,1.8,crownRadius(size)))continue
    plant(p,size,i)
    if(trees.length>=650)break
  }
  const furnitureBlocked=(x:number,z:number,r:number)=>{
    const p=[x,z]
    return trees.some(t=>Math.hypot(t[0]-x,t[1]-z)<r+2.65)||
      carriageways.some(s=>distance(p,s.a,s.b)<s.width/2+1.8+r)||!gardenClear(p,r+.15)
  }
  const borders=flowerBorderSites(avenue.filter(s=>s.path),outlines.map(points=>({id:venue.id,points})),1,32,furnitureBlocked)
  const parkBorders=flowerBorderSites(roadSegments.filter(s=>s.path),green,1,64-borders.length,
    (x,z,r)=>borders.some(b=>Math.hypot(b.x-x,b.z-z)<2*r)||furnitureBlocked(x,z,r))
  borders.push(...parkBorders)
  for(const {x,z,angle} of borders)api.border(x,z,angle)
  // Illustrative refreshment terraces, in metres from each principal court.
  // Recheck the whole parasol and its two planters as the survey changes.
  const main=courtById.get(id==='wimbledon'?1370859960:225547287)
  if(main){
    const c=Math.cos(main.angle),s=Math.sin(main.angle)
    const rows:[x:number,z:number,count:number,across?:boolean][]=id==='wimbledon'
      ?[[-45,-82,5],[117,100,4],[18,110,2,true],[39,201,3,true]]
      :[[31,0,5],[38,0,3],[25,-44,4],[33,-44,3],[43,30,4,true]]
    for(const [u,v,count,across] of rows)for(let i=0;i<count;i++){
      const offset=(i-(count-1)/2)*5.8
      const x=u+(across?offset:0),z=v+(across?0:offset)
      const p=[main.x+c*x+s*z,main.z-s*x+c*z]
      const r=TERRACE_SHADE.radius
      if(!withinVenue(p)||outlines.some(ring=>near(p,ring,r))||furnitureBlocked(p[0],p[1],r)||
         borders.some(b=>Math.hypot(p[0]-b.x,p[1]-b.z)<2*r))continue
      api.terraceTable(p[0],green.some(f=>inside(p,f.points))?-.12:-.14,p[1],main.angle+(across?Math.PI/2:0))
    }
  }
  const lampSites: {x:number;z:number;heading:number}[]=[]
  // Benches, street lamps and parked cars give the mapped streets a lived-in scale.
  for(const [index,s] of roadSegments.entries()) {
    const length=Math.hypot(s.b[0]-s.a[0],s.b[1]-s.a[1]);if(s.path||length<18)continue
    const dx=(s.b[0]-s.a[0])/length,dz=(s.b[1]-s.a[1])/length
    for(let d=9;d<length-6;d+=24) {
      const side=index%2?1:-1,x=s.a[0]+d*dx-dz*(s.width/2+1)*side,z=s.a[1]+d*dz+dx*(s.width/2+1)*side
      lampSites.push({x,z,heading:Math.atan2(dz*side,-dx*side)})
      if(length>32)place(s.a[0]+(d+3)*dx-dz*(s.width/2-1)*side,s.a[1]+(d+3)*dz+dx*(s.width/2-1)*side,-Math.atan2(dz,dx),1,()=>{
        api.parkedCar(['#767b70','#b5ad96','#4b686c','#92614f'][index%4],index+Math.floor(d/24))
      })
    }
  }
  // Keep the original walks inside the grounds. Add at most eight short
  // neighbourhood walks to the same visitor batch and motion clock.
  const walks=connectedWalkRoutes([...access.paths,...access.links])
  const boundaries=[...barriers,...buildings,...obstacles].flatMap(f=>edges(f.points))
  for(const ring of outlines)boundaries.push(...edges(ring))
  for(const way of data.railways)for(const edge of edges(way.points))boundaries.push({...edge,width:3.4})
  const stops:Point[]=[]
  const candidates=visitorStreets.map(road=>{
    const {a,b}=road,mid=[(a[0]+b[0])/2,(a[1]+b[1])/2]
    const park=road.path&&green.some(f=>inside(mid,f.points))
    return {road,priority:Math.hypot(...mid)-(park?130:0)}
  }).sort((a,b)=>a.priority-b.priority)
  for(const path of [true,false]){
    let count=0
    for(const {road} of candidates.filter(c=>c.road.path===path).slice(0,52)){
      if(count===4)break
      // Use the pavement opposite the lamp posts and parked cars.
      const pavement=path?0:roadSegments.indexOf(road)%2?-1:1
      const walk=visitorCircuit(road,pavement,roadSegments,boundaries)
      if(!walk)continue
      const {p,q,dx,dz,points}=walk,mid=[(p[0]+q[0])/2,(p[1]+q[1])/2]
      if(withinVenue(mid)||stops.some(s=>Math.hypot(s[0]-mid[0],s[1]-mid[1])<56)||
        trees.some(t=>distance(t,p,q)<1.25)||lampSites.some(l=>distance([l.x,l.z],p,q)<1.1)||
        buildings.some(f=>inside(mid,f.points))||obstacles.some(f=>inside(mid,f.points))||
        !courtChecks.every(check=>check(mid,Math.hypot(q[0]-p[0],q[1]-p[1])/2+1)))continue
      stops.push(mid);walks.push(points);count++
      if(!path)continue
      // Check the two benches and the raised bed between them independently.
      for(const side of [-1,1]){
        const x=mid[0]-dz*side*3.1,z=mid[1]+dx*side*3.1
        if([-3,0,3].some(d=>{
          const u=x+dx*d,v=z+dz*d
          return withinVenue([u,v])||furnitureBlocked(u,v,1.4)||borders.some(b=>Math.hypot(b.x-u,b.z-v)<3.8)
        }))continue
        api.parkBenchPair(x,z,Math.atan2(-dx*side,-dz*side))
        break
      }
    }
  }
  // Merge irregular ground/building meshes by material; facade details remain instanced.
  for(const [m,geometries] of geometryBatches) {
    const merged=mergeGeometries(geometries,false)
    geometries.forEach(g=>g.dispose())
    if(merged){const mesh=new THREE.Mesh(merged,m);mesh.castShadow=Boolean(m.userData.castsShadow);mesh.receiveShadow=true;scene.add(mesh)}
  }
  const paths=walks.map(route=>route.map(([x,z])=>new THREE.Vector3(x,0,z)))

  return {paths,lampSites,accessLinkCount:access.links.length,animateWater:water?.animate}
}

/** From the overview, enter the court list at either end. A club change
 * can also leave the previous stop absent from the new list. */
export function adjacentCourtStop<T extends {id:string}>(stops:readonly T[], current:string|undefined, direction:-1|1) {
  const index=stops.findIndex(stop=>stop.id===current)
  if(index<0)return stops[direction===1?0:stops.length-1]
  return stops[(index+direction+stops.length)%stops.length]
}

export function mappedCourtPosition(id:Venue,stop:string) {
  const ids:Record<Venue,Record<string,number>>={wimbledon:{centre:1370859960,'number-one':1370859959,'number-two':1370859962,'number-three':1370859961,outer:118182282},queens:{arena:225547287,'court-one':698577932,outer:698577930,practice:698577935}}
  const f=(geography[id].features as unknown as Feature[]).find(f=>f.id===ids[id][stop])
  return f?footprint(f.points):{x:0,z:0}
}
