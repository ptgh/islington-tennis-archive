import type {Material} from 'three'
import type {stationEntrances} from '../data/stationEntrances.ts'
import type {GeoFeature} from './boroughGeometry.ts'
import type {LandmarkParts} from './londonArchitecture.ts'
import type {LandmarkModel} from './mapFurniture.ts'

type Entrance = (typeof stationEntrances)[number]

/** The checked entrance is the local origin. Dimensions are illustrative metres
 * along the street and out from the wall. Keep the actual shell, including the
 * stepped returns at Angel and the long, narrow extension at Farringdon. */
export function addStationHall(f:GeoFeature, height:number, entry:Entrance, x:number, z:number,
  width:number, api:LandmarkParts){
  const {brick,stationBrick,concrete,glass,roof,metal,terracotta,trim}=api
  const {facing:angle,name}=entry, c=Math.cos(angle), s=Math.sin(angle)
  const at=(u:number,d:number)=>[x+.1*(u*c+d*s),z+.1*(d*c-u*s)]
  function box(m:Material,u:number,y:number,d:number,w:number,h:number,depth:number){
    const [px,pz]=at(u,d)
    api.part(m,px,y*.1,pz,w*.1,h*.1,depth*.1,angle)
  }
  function add(key:LandmarkModel,u:number,y:number,d:number,sx=1,sy=1,sz=1){
    const [px,pz]=at(u,d)
    api.insert(key,px,y*.1,pz,angle,sx,sy,sz)
  }
  function row(key:LandmarkModel,from:number,to:number,count:number,unit:number,y:number,d:number,sy=1){
    const span=(to-from)/count
    for(let i=0;i<count;i++)add(key,from+span*(i+.5),y,d,span/unit,sy)
  }
  const lights=(u:number,d:number,w:number,length:number,rise:number,count:number)=>{
    const profile=name==='Farringdon'||name==='Dalston Kingsland'?'hallRoof':'lanternRoof'
    const section=length/count
    for(let i=0;i<count;i++)add(profile,u,height*10+.15,d-(i+.5)*section,w/4.16,rise,section/4)
  }
  const pale=name==='Farringdon'||name==='Arsenal'
  const wall=pale?concrete:name==='Highbury & Islington'||name==='Dalston Kingsland'?stationBrick:brick
  api.polygon(f,wall,.012,height)
  api.polygon(f,roof,height+.015)
  // Return the parapet around the source ring, with a low plinth below.
  for(let i=1;i<f.points.length;i++){
    const [a,b]=f.points[i-1],[ex,ez]=f.points[i],len=Math.hypot(ex-a,ez-b)
    if(len<.025)continue
    const heading=Math.atan2(b-ez,ex-a),mx=(a+ex)/2,mz=(b+ez)/2
    api.part(pale?trim:metal,mx,height+.025,mz,len,.029,.029,heading)
    api.part(metal,mx,.038,mz,len,.056,.024,heading)
    // High-level lights on long side walls, away from the street elevation.
    if(len>.75 && (mx-x)*s+(mz-z)*c<-.35){
      const bays=Math.min(12,Math.floor(len/.29)),span=len/bays
      for(let j=0;j<bays;j++){
        const t=(j+.5)/bays,px=a+t*(ex-a),pz=b+t*(ez-b)
        api.part(glass,px,height*.72,pz,span*.72,height*.21,.02,heading)
        api.part(trim,px,height*.615,pz,span*.76,.014,.034,heading)
      }
    }
  }

  const half=width/2+.56
  // Back the name panel and carry the sign down to the lobby roof, even on
  // single-storey hosts. Leave the lettering on the original separate planes.
  box(metal,0,3.91,-.14,width+1.24,1.49,.63)
  if(entry.network!=='rail'){
    const arsenal=name==='Arsenal'
    add('signCase',0,5.9,0,arsenal?1.32:1,arsenal?1.32:1)
    if(arsenal)add('arsenalRing',0,5.9,0)
    for(const side of [-1,1])box(metal,side*.52,4.47,.39,.11,.55,.17)
  }
  if(!('canopy' in entry))row('awning',-half,half,Math.ceil(half*1.4),1.5,3.29,0)

  switch(name){
    case 'Holloway Road':
      // Historic England 1195635. Six segmental arches in claret faience.
      row('oxbloodArch',-15.78,11.04,6,4.45,4.99,.11)
      row('bookingHall',-15.46,-half,3,3,.21,.11)
      row('bookingHall',half,10.78,2,3,.21,.11)
      for(const i of [-15.63,-11.27,-6.84,-half,half,6.53,10.91]){
        box(terracotta,i,1.96,.23,.33,3.83,.44)
        box(trim,i,.47,.26,.43,.65,.46)
      }
      box(terracotta,-2.37,4.03,.14,26.82,1.32,.45)
      for(const y of [3.42,4.7,9.56])box(terracotta,-2.37,y,.2,26.96,.18,.6)
      for(const u of [-6.2,.6])lights(u,-4,3.8,7.5,1.08,2)
      break
    case 'Farringdon':
      // Historic England 1298047. Cowcross Street shop wings and stepped centre.
      row('faienceBay',-17.06,16.44,9,3.38,5.11,.17,1.1)
      row('bookingHall',-16.77,-half,3,3,.18,.19)
      row('bookingHall',half,16.22,3,3,.18,.19)
      box(trim,-.31,4.14,.15,33.74,1.44,.48)
      for(const y of [3.53,4.7])box(trim,-.31,y,.39,33.75,.13,.25)
      for(const i of [-16.99,-12.89,-8.8,-half,half,8.65,12.52,16.42])
        box(trim,i,1.97,.25,.41,3.56,.54)
      for(const [w,y] of [[33.86,9.43],[12.05,9.80],[10.92,10.17]])
        box(trim,-.31,y,.1,w,.39,.85)
      for(const side of [-1,1])lights(-.48+side*6.94,-3.04,13.28,18.9,1.58,6)
      break
    case 'Arsenal':
      // The tiled roundel sits in a broad rendered surround on Gillespie Road.
      box(trim,0,6.61,.08,12.88,5.91,.3)
      for(const side of [-1,1]){
        box(concrete,side*5.97,6.59,.25,.75,6.18,.41)
        for(const y of [4.13,5.89,7.65])box(trim,side*5.97,y,.41,.9,.18,.21)
        for(let i=0;i<4;i++)box(metal,side*(2.43+.78*i),8.18,.24,.52,.77,.11)
        add('bookingHall',side*4.89,.15,.09,.81,.99)
      }
      lights(0,-3.31,7.1,9.3,.88,3)
      for(const y of [3.81,8.92,9.63])box(trim,0,y,.21,12.97,.25,.72)
      break
    case 'Highbury & Islington':
      row('bookingHall',half,18.38,5,3,.15,.06,.93)
      row('awning',half,18.38,9,1.5,3.29,.02)
      box(metal,11.57,3.65,-.13,13.81,1.15,.5)
      for(let i=0;i<10;i++)box(glass,5.43+1.36*i,3.79,.16,1.27,.72,.11)
      box(trim,11.58,4.22,.14,13.81,.17,.44)
      lights(.31,-4.82,6.25,14.7,1.1,4)
      for(const u of [7.84,15.37])lights(u,-6.8,5.82,7.3,.92,2)
      break
    case 'Angel':
      // The entrance wraps a chamfer. Keep the short wing within that return.
      add('bookingHall',-4.4,.13,.06,.86,.93)
      box(brick,-4.39,3.63,-.19,2.85,1.33,.57)
      box(trim,-4.39,4.32,.05,2.92,.19,.69)
      lights(-2.28,-4.03,3.65,5.92,.82,2)
      break
    case 'Canonbury':
      box(stationBrick,-3.78,1.91,-.13,1.42,3.53,.52)
      for(const y of [1.12,1.45,1.78,2.11,2.44])box(metal,-3.79,y,.17,1.13,.2,.2)
      lights(-1.08,-1.07,4.21,3.64,.71,1)
      break
    case 'Dalston Kingsland':
      row('bookingHall',-10.02,-half,2,3,.14,.1)
      row('bookingHall',half,9.56,2,3,.14,.1)
      for(let i=0;i<13;i++)box(glass,-9.43+i*1.52,5.09,.12,1.34,1.29,.16)
      for(const y of [4.36,5.87])box(trim,-.31,y,.16,20.01,.23,.44)
      lights(-.38,-3.52,7.68,8.29,1.02,3)
      break
    case 'Essex Road':
      // The brick frontage to the left recedes along the curved building line.
      for(const u of [-9.17,-5.22,5.7]){
        const d=Math.min(0,u*.11)
        add('bookingHall',u,.19,d+.25,1.22)
        add('faienceBay',u,4.91,d+.25,1.13)
      }
      box(brick,.08,6.41,-.04,6.29,5.88,.43)
      for(const y of [4.36,8.78])box(trim,.08,y,.16,6.48,.22,.44)
      lights(-1.44,-3.08,6.7,7.85,.9,2)
      for(const u of [-9.1,6.2]){
        box(brick,u,10.16,-8.7,1.35,1.1,2.44)
        box(trim,u,10.76,-8.7,1.57,.2,2.65)
        for(const d of [-9.3,-8.1])box(metal,u,10.92,d,.94,.21,.82)
      }
      break
  }
}
