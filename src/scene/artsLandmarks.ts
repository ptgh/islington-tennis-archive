import {addBarbicanArchitecture} from './barbicanArchitecture.ts'
import type {Material} from 'three'
import type {GeoFeature} from './boroughGeometry.ts'
import type {LandmarkParts} from './londonArchitecture.ts'
import type {LandmarkModel} from './mapFurniture.ts'
import {createFootprintGables,createFootprintRoof} from './footprintRoof.ts'

// The fitted elevations below use the checked perimeter vertices. In local
// coordinates u runs along the wall, d points out towards the street or basin.
function elevation(api:LandmarkParts,[x,z]:number[],end:number[]){
 const angle=Math.atan2(z-end[1],end[0]-x),length=Math.hypot(end[0]-x,end[1]-z)
 const c=Math.cos(angle),s=Math.sin(angle)
 const at=(u:number,d:number)=>[x+c*u+s*d,z-s*u+c*d]
 function box(m:Material,u:number,y:number,d:number,w:number,h:number,depth:number,tilt=0){
  const [px,pz]=at(u,d)
  api.part(m,px,y,pz,w,h,depth,angle,tilt)
 }
 function add(name:LandmarkModel,u:number,y:number,d:number,sx=1,sy=sx,sz=sx){
  const [px,pz]=at(u,d)
  api.insert(name,px,y,pz,angle,sx,sy,sz)
 }
 function curtain(count:number,floors:number,base:number,top:number,out=.016){
  const width=length/count,h=(top-base)/floors
  for(let i=0;i<count;i++)for(let j=0;j<floors;j++){
   add('curtainBay',(i+.5)*width,base+j*h,out,width/.35,h/.30,1)
  }
 }
 // Pitched glass lights with a continuous ridge and seated glazing bars.
 function skylight(u:number,y:number,d:number,width:number,depth:number,rise:number,bars:number){
  const slope=Math.atan2(rise,width/2),span=Math.hypot(rise,width/2)
  box(api.metal,u,y+.022,d,width+.024,.044,depth+.022)
  box(api.trim,u,y+rise+.045,d,.023,.024,depth+.023)
  const [cx,cz]=at(u,d),left=u-width/2,right=u+width/2,back=d-depth/2,front=d+depth/2
  api.collect(api.glass,createFootprintGables([at(left,back),at(right,back),at(right,front),at(left,front),at(left,back)],
   {x:cx,z:cz,width,angle},y+.04,rise))
  for(const side of [-1,1]){
   const x=u+side*width/4,h=y+.04+rise/2
   box(api.glass,x,h,d,span,.016,depth,-side*slope)
   for(let i=0;i<=bars;i++)box(api.trim,x,h+.012,d+(i/bars-.5)*depth,span+.02,.014,.014,-side*slope)
  }
 }
 return {at,box,add,curtain,skylight,length,angle}
}

// Northampton Lodge, Historic England 1298096. The short wings enclose
// the entry court at ground level only. Keep the centre open to the road.
function estorick(f:GeoFeature,api:LandmarkParts){
 const {stationBrick,trim,roof,brick,concrete}=api,p=f.points
 const {box,add,skylight,length}=elevation(api,p[4],p[3]),mid=length/2
 api.polygon(f,stationBrick,.012,.38)
 api.polygon(f,roof,.394)
 box(stationBrick,.672,.727,-.45,2.434,.674,.9)
 box(roof,.672,1.069,-.45,2.422,.016,.876)
 for(const d of [-.884,-.012]){
  box(stationBrick,.672,1.092,d,2.435,.084,.043)
  box(trim,.672,1.14,d,2.46,.019,.061)
  box(trim,.672,1.033,d,2.465,.027,.072)
 }
 for(const [u,depth] of [[-.273,.507],[1.603,.607]]){
  box(trim,u,.41,depth/2,.59,.035,depth+.042)
  box(roof,u,.43,depth/2,.493,.012,depth-.072)
  add('lodgeArch',u,.262,depth+.012)
  box(trim,u,.257,depth+.013,.484,.018,.038)
  box(trim,u,.062,depth+.02,.45,.025,.045)
  for(const side of [-1,1]){
   box(stationBrick,u+.199*side,.159,depth+.012,.023,.19,.024)
   box(trim,u+.231*side,.198,depth+.012,.043,.356,.05)
  }
 }
 for(const u of [-.519,1.857]){
  box(trim,u,1.14,-.45,.066,.019,.869)
  for(const d of [-.694,-.215]){
   box(stationBrick,u,1.142,d,.145,.235,.228)
   box(trim,u,1.257,d,.167,.03,.253)
   for(const t of [-.076,0,.076])box(brick,u,1.304,d+t,.049,.085,.052)
  }
 }
 for(const u of [-.05,1.383])skylight(u,1.077,-.454,.317,.471,.074,4)
 box(trim,mid,.102,.004,length,.073,.041)
 box(trim,mid,.371,.004,length,.024,.026)
 add('fanlight',mid,.114,.014)
 for(let i=0;i<6;i++)box(concrete,mid,.024+i*.016,.207-i*.035,.364-i*.009,.028,.051)
 for(const u of [mid-.421,mid,mid+.421]){
  if(u!==mid){
   add('lodgeArch',u,.38,.008,.79,.63,1)
   add('lodgeWindow',u,.162,.024,1.08,1.018,1)
  }
  add('lodgeWindow',u,.472,.012,1.08,1.18,1)
  add('balcony',u,.46,.029,1.18,1.23,1)
  add('lodgeWindow',u,.81,.012,1,.84,1)
 }
 const garden=elevation(api,p[0],p[7])
 for(let i=0;i<7;i++){
  const u=(i+.5)*garden.length/7
  if(i===3)garden.add('fanlight',u,.025,.018)
  else if(i<4)garden.add('lodgeWindow',u,.17,.013)
  for(const base of [.486,.81])garden.add('lodgeWindow',u,base,.013,1,base>.8?.84:1,1)
 }
 // Garden café glazing and a low glass canopy over the visitor entrance.
 garden.box(api.glass,1.879,.179,.046,1.044,.332,.105)
 garden.box(api.metal,1.706,.354,.087,1.381,.028,.208)
 for(let i=0;i<=6;i++)garden.box(trim,1.36+i*.172,.179,.102,.018,.331,.024)
 garden.box(trim,1.879,.247,.106,1.057,.015,.023)
 for(const side of [-1,1]){
  for(let i=0;i<2;i++)add('lodgeGate',mid+side*(.278+i*.246),.016,.509,1.23,1.09,1)
  const u=mid+side*.168
  box(stationBrick,u,.107,.51,.064,.19,.073)
  box(trim,u,.209,.51,.088,.029,.093)
 }
}

// New Wharf Road, Islington Society Local List p.145. A narrow ice warehouse
// between taller neighbours, with its loading beam facing Battlebridge Basin.
function canalMuseum(f:GeoFeature,height:number,api:LandmarkParts){
 const p=f.points,{stationBrick,brick,trim,slate,metal,glass}=api
 const street=elevation(api,p[2],p[3]),water=elevation(api,p[0],p[1])
 const width=street.length,mid=width/2,depth=Math.hypot(p[1][0]-p[2][0],p[1][1]-p[2][1])
 const [x,z]=street.at(mid,-depth/2),bounds={x,z,width,angle:street.angle}
 const eaves=height+.012,rise=.312
 api.polygon(f,stationBrick,.012,height)
 api.collect(slate,createFootprintRoof(p,bounds,eaves,rise))
 api.collect(stationBrick,createFootprintGables(p,bounds,eaves,rise))
 street.box(metal,mid,eaves+rise,-depth/2,.053,.044,depth+.042)
 for(const side of [-1,1]){
  street.box(metal,mid+side*mid,eaves,-depth/2,.052,.06,depth+.055)
  for(const d of [-.53,-1.083,-1.635,-2.18]){
   const tilt=-side*Math.atan2(rise,mid)
   street.box(metal,mid+side*.25,eaves+.168,d,.295,.023,.342,tilt)
   street.box(glass,mid+side*.25,eaves+.184,d,.265,.018,.31,tilt)
   for(const t of [-.053,.053])street.box(trim,mid+side*.25,eaves+.199,d+t,.262,.01,.012,tilt)
  }
 }
 for(const face of [street,water]){
  const {box,add}=face
  box(slate,mid,.078,.009,width,.131,.029)
  box(trim,mid,.294,.015,width+.015,.025,.019)
  for(const y of [.451,.704,.942])box(brick,mid,y,.011,width+.019,.03,.032)
  add('loadingDoor',mid,.019,.033)
  for(const side of [-1,1]){
   const u=mid+side*.35
   for(const y of [.164,.487,.743])add('wharfWindow',u,y,.028,1,.887,1)
   box(brick,mid+side*.477,.55,.013,.062,.837,.035)
   box(brick,mid+side*mid/2,eaves+rise/2,.013,Math.hypot(mid,rise)+.035,.047,.054,-side*Math.atan2(rise,mid))
  }
  if(face===street){
   for(const y of [.487,.743])add('wharfWindow',mid,y,.024,1.41,.887,1)
   add('wharfWindow',mid,1.006,.013,.776,.6,.85)
  }else{
   for(const y of [.467,.718]){
    box(metal,mid,y+.106,.015,.285,.223,.035)
    add('wharfWindow',mid,y+.028,.042,1.45,.79,1)
    add('balcony',mid,y+.009,.069,1.56,1.23,1)
   }
   add('hoist',mid,1.045,.176)
   box(metal,mid,.987,.038,.23,.026,.104)
  }
 }
}

// Nicholas Hare Architects, Sadler’s Wells. Retain the irregular brick shell,
// pulling the glazed wedge over the doors and the fly tower above the stage.
function sadlersWells(f:GeoFeature,height:number,api:LandmarkParts){
 const {brick,metal,trim,roof,glass,slate,concrete}=api,p=f.points
 const top=height*.76,front=elevation(api,p[2],p[1])
 const {box,add,skylight,length}=front
 api.polygon(f,brick,.012,top)
 api.polygon(f,roof,top+.015)
 // Sparse backstage ribbons, broken by vertical masonry piers.
 for(let i=4;i<23;i++){
  const side=elevation(api,p[i+1],p[i]),w=side.length
  if(w<.17)continue
  side.box(metal,w/2,top+.04,0,w+.024,.04,.06)
  if(w<.56)continue
  const count=Math.round(w/.51),step=w/count
  for(let j=0;j<count;j++){
   const u=(j+.5)*step
   for(const y of [.227,.773])side.box(glass,u,y,.009,step*.8,.16,.021)
   side.box(metal,u,.865,.017,step*.84,.026,.044)
  }
 }
 // A setback above the foyer ceiling keeps the side passages open.
 const wedge={id:f.id,points:[p[4],p[3],p[2],p[1],p[0],p[23],front.at(.15,-1.237),p[4]]}
 api.polygon(wedge,metal,top+.012,.19)
 api.polygon(wedge,roof,top+.204)
 for(const i of [4,3,2,1]){
  const side=elevation(api,p[i],p[i-1]),w=side.length
  side.curtain(Math.round(w/.295),3,.366,top+.188,.033)
  side.box(metal,w/2,top+.207,.035,w+.046,.044,.194)
  side.box(trim,w/2,top+.222,.116,w+.044,.014,.043)
  if(i!==2)side.curtain(Math.round(w/.35),1,.019,.37)
 }
 for(let i=0;i<8;i++)add('theatreDoors',(i+.5)*length/8,.015,.032,1.05,.982,1)
 box(glass,length/2,.422,.181,length+.24,.024,.277)
 box(metal,length/2,.42,.32,length+.258,.029,.029)
 for(let i=0;i<=8;i++)add('canopyArm',i*length/8,.391,.054)
 for(const u of [.491,3.013])add('banner',u,.529,.081,1.62,1.122,1)
 // Projection screen and the fly house with dark louvres and service vents.
 box(slate,1.746,.915,.061,1.097,.619,.077)
 box(metal,1.746,.919,.108,1.01,.536,.021)
 add('projection',1.746,.917,.129,1.082,.971,1)
 box(brick,4.387,top+.256,-2.137,1.85,.494,1.917)
 box(metal,4.387,top+.532,-2.137,1.927,.077,1.968)
 box(roof,4.387,top+.573,-2.137,1.81,.02,1.85)
 for(const side of [-1,1]){
  for(let i=0;i<5;i++)box(metal,4.387,top+.18+.055*i,-2.137+.967*side,1.46,.026,.044)
  for(let i=0;i<3;i++)box(concrete,3.742+.631*i,top+.626,-2.137+.727*side,.269,.119,.169)
 }
 skylight(1.748,top+.206,-.738,.736,.732,.114,6)
 for(const u of [-.624,.338,1.3,2.262]){
  box(metal,u,top+.057,-1.664,.816,.087,.275)
  for(let j=0;j<4;j++)box(concrete,u,top+.108,-1.76+j*.062,.778,.012,.019)
 }
}

// kingsplace.co.uk/about-us/the-building/design/ — the York Way screen
// undulates in plan. The water-facing drum follows the surveyed chords.
function kingsPlace(f:GeoFeature,height:number,api:LandmarkParts){
 const {metal,trim,glass,concrete,stationBrick,roof}=api,p=f.points
 const low=height*.625
 api.polygon(f,concrete,.012,low)
 api.polygon(f,roof,low+.015)
 const west={id:f.id,points:[...p.slice(0,8),p[35],...p.slice(36)]}
 api.polygon(west,stationBrick,low+.012,height-low)
 api.polygon(west,roof,height+.016)
 // Run the screen above the recessed entry, leaving a real opening below.
 const street=elevation(api,p[0],p[38])
 const mid=p[41][1]-p[0][1]
 const sample=(i:number)=>street.at(i*street.length/32,.172+.126*Math.sin(i*Math.PI/8-.78))
 for(let i=0;i<32;i++){
  const bay=elevation(api,sample(i),sample(i+1))
  const half=bay.length/2
  bay.curtain(1,6,.409,height+.012,0)
  bay.box(metal,half,.408,0,bay.length+.009,.053,.074)
  bay.box(trim,half,height+.035,0,bay.length+.009,.041,.074)
  if(i%4===0)bay.box(metal,half,1.393,0,.023,2.029,.062)
  if(i%2===0){
   const [x,z]=sample(i)
   const depth=street.at(i*street.length/32,0)[0]-x
   api.part(metal,x+depth/2,height+.008,z,depth+.017,.027,.034)
  }
 }
 for(const [a,b] of [[0,mid-.48],[mid+.48,street.length]]){
  const segment=elevation(api,street.at(a,.012),street.at(b,.012))
  segment.curtain(11,1,.018,.397)
  for(let j=0;j<6;j++)segment.box(concrete,(j+.5)*segment.length/6,.211,.069,.093,.389,.143)
 }
 street.box(glass,mid,.216,-.062,1,.396,.164)
 for(const u of [mid-.434,mid,mid+.434])street.box(trim,u,.213,.034,.038,.392,.059)
 street.box(metal,mid,.389,.194,1.388,.058,.514)
 for(const u of [mid-.611,mid+.611])street.add('canopyArm',u,.365,.047,1.52,1,1)
 for(let i=8;i<25;i++){
  const drum=elevation(api,p[i+1],p[i]),w=drum.length
  drum.curtain(w>.48?2:1,5,.016,low+.009,.019)
  for(const y of [.35,low+.051])drum.box(trim,w/2,y,.018,w+.034,.042,.142)
  drum.box(metal,0,low/2,.071,.03,low,.087)
 }
 // Stepped cap and glazed central lantern over the round basin wing.
 const circle=(radius:number)=>({id:f.id,points:Array.from({length:33},(_,i)=>{
  const theta=i*Math.PI/16
  return [-44.345+radius*Math.cos(theta),154.072+radius*Math.sin(theta)]
 })})
 api.polygon(circle(1.354),metal,low+.016,.081)
 api.polygon(circle(1.308),roof,low+.1)
 api.polygon(circle(.726),glass,low+.101,.114)
 api.polygon(circle(.744),metal,low+.216,.029)
 api.polygon(circle(.662),glass,low+.249)
 for(let i=0;i<8;i++)api.part(trim,-44.345,low+.262,154.072,1.429,.014,.016,i*Math.PI/8)
 // Recessed window strips and pale ribs down the two rectilinear wings.
 const upper=elevation(api,p[35],p[7])
 upper.curtain(17,3,low+.031,height)
 upper.box(trim,upper.length/2,height+.032,0,upper.length,.041,.074)
 for(let i=0;i<=17;i++)upper.box(concrete,i*upper.length/17,1.966,.031,.045,.912,.066)
 for(const [i,j,floors] of [[0,4,7],[4,5,7],[5,7,7],[26,30,5],[30,31,5],[31,35,5],[35,38,7]]){
  const side=elevation(api,p[j],p[i]),w=side.length,h=floors===7?height:low
  const count=Math.max(1,Math.round(w/.418))
  side.curtain(count,floors,.016,h,.035)
  for(let n=0;n<count;n++)side.box(concrete,n*w/count,h/2,.064,.069,h,.079)
  side.box(trim,w/2,h+.035,0,w+.036,.043,.121)
 }
 // Stop behind the entrance reveal rather than at the line of the glass screen.
 street.skylight(mid,height+.017,-1.694,.759,2.38,.12,13)
 for(const u of [1.876,6.143]){
  street.box(metal,u,height+.084,-1.56,1.782,.143,1.594)
  street.box(roof,u,height+.16,-1.56,1.611,.032,1.44)
  for(let i=0;i<6;i++)street.box(concrete,u,height+.197,-2.174+.24*i,1.41,.05,.094)
 }
 for(const u of [5.21,6.31,7.41])street.skylight(u,low+.015,-4.833,.588,2.247,.124,8)
}

// Islington Town Hall, Historic England 1297950. The entrance and great
// windows face Upper Street on two different building lines.
function townHall(f:GeoFeature,height:number,api:LandmarkParts){
 const {brick,roof,slate,metal,trim,concrete}=api,p=f.points
 api.polygon(f,brick,.012,height)
 api.polygon(f,roof,height+.013)
 const front=elevation(api,p[3],p[5]),porch=elevation(api,p[1],p[2])
 for(const face of [front,porch]){
  const {length,box}=face,c=length/2
  box(concrete,c,height/2+.018,.012,length,height,.063)
  box(slate,c,.079,.042,length,.135,.044)
  for(const y of [.159,.801,.895,.987])box(trim,c,y,.049,length+.037,.035,.097)
  box(concrete,c,.944,.029,length,.068,.083)
  for(let j=0;j<24;j++)box(trim,(j+.5)*length/24,.863,.077,.045,.061,.044)
 }
 for(let i=0;i<4;i++)front.add('pilaster',.066+.506*i,.18,.069,1.35,1.045,1)
 for(let i=0;i<3;i++){
  const u=.319+.506*i
  front.add('lodgeWindow',u,.245,.065,1.766,2.344,1.44)
  front.box(trim,u,.185,.067,.345,.048,.085)
 }
 front.add('pediment',.825,.899,.074,3.07,1.81,1.42)
 front.add('fanlight',1.887,.036,.107,1.14,1.017,1.22)
 front.add('lodgeWindow',1.887,.451,.067,1.32,1.257,1)
 const c=porch.length/2
 for(const side of [-1,1]){
  for(const dx of [.542,.896])for(const y of [.247,.544]){
   porch.add('lodgeWindow',c+side*dx,y,.068,1.226,1.044,1)
  }
  porch.add('pilaster',c+side*.263,.197,.113,1.265,1.01,1.325)
  porch.box(metal,c+side*.371,.226,.361,.033,.327,.033)
  porch.box(trim,c+side*.371,.414,.361,.085,.118,.085)
 }
 porch.add('pediment',c,.774,.116,1.321,1.084,1.322)
 porch.add('fanlight',c,.191,.084,1.545,1.16,1.1)
 porch.add('lodgeWindow',c,.612,.067,1.633,.672,1)
 for(let i=0;i<9;i++)porch.box(concrete,c,.025+i*.019,.45-i*.044,.825-i*.017,.041,.078)
 for(const [a,b] of [[0,1],[5,6],[6,0]]){
  const side=elevation(api,p[a],p[b]),w=side.length,count=Math.round(w/.414)
  side.box(trim,w/2,.938,0,w,.042,.056)
  side.box(concrete,w/2,.139,0,w,.046,.043)
  for(let i=0;i<count;i++)for(const y of [.211,.578]){
   side.add('lodgeWindow',(i+.5)*w/count,y,.015,1.16,1.258,1)
  }
 }
 for(const u of [-.979,1.1]){
  front.box(slate,u,1.005,-3.38,1.635,.069,5.145)
  for(const d of [-1.64,-3.38,-5.12])front.skylight(u,1.038,d,.872,1.347,.168,6)
 }
}

// The Barbican's existing concrete grid remains beneath the conservatory.
// Recess this roof within the original envelope, retaining the fly tower crest.
function conservatory(f:GeoFeature,height:number,api:LandmarkParts){
 const deck=height-.4
 addBarbicanArchitecture(f,deck,api)
 const {box,skylight}=elevation(api,f.points[10],f.points[11])
 box(api.concrete,2.667,deck+.241,-1.718,1.318,.443,1.912)
 for(const d of [-2.629,-.807])box(api.metal,2.667,deck+.406,d,1.368,.046,.102)
 for(const u of [.702,1.56,3.814,4.672]){
  box(api.glass,u,deck+.091,-1.718,.816,.152,2.323)
  skylight(u,deck+.161,-1.718,.817,2.328,.172,13)
 }
}

/** Only the surveyed ways with matching rings are fitted. If a new source
 * splits a building, fall through to the regular footprint renderer. */
export function addArtsLandmark(f:GeoFeature,height:number,api:LandmarkParts){
 const id=Number(f.id),n=f.points.length
 if(f.holes?.length)return false
 if(id===230253685&&n===9)estorick(f,api)
 else if(id===190831613&&n===5)canalMuseum(f,height,api)
 else if(id===98992534&&n===25)sadlersWells(f,height,api)
 else if(id===27511817&&n===47)kingsPlace(f,height,api)
 else if(id===27822406&&n===8)townHall(f,height,api)
 else if(id===34038687&&n===86)conservatory(f,height,api)
 else return false
 return true
}
