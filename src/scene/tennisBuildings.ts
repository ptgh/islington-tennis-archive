import type {Material} from 'three'
import type {GeoFeature} from './boroughGeometry.ts'
import type {LandmarkParts} from './londonArchitecture.ts'
import type {LandmarkModel} from './mapFurniture.ts'

type TennisParts=LandmarkParts & {doorcase:Material;surround:Material}

/** Local metres along the wall and out towards the street. The Tennis Office
 * ring runs the opposite way to the kiosk and the Market Road hall. */
function elevations({points}:GeoFeature,api:LandmarkParts){
  const reverse=points.slice(1).reduce((sum,b,i)=>sum+points[i][0]*b[1]-points[i][1]*b[0],0)>0
  return points.slice(1).map((end,i)=>{
    const [a,b]=reverse?[end,points[i]]:[points[i],end]
    const width=10*Math.hypot(b[0]-a[0],b[1]-a[1])
    const angle=Math.atan2(a[1]-b[1],b[0]-a[0]),c=Math.cos(angle),s=Math.sin(angle)
    const at=(u:number,d:number)=>[a[0]+.1*(u*c+d*s),a[1]+.1*(d*c-u*s)]
    function box(m:Material,u:number,y:number,d:number,w:number,h:number,depth:number){
      const [x,z]=at(u,d)
      api.part(m,x,y*.1,z,w*.1,h*.1,depth*.1,angle)
    }
    function add(key:LandmarkModel,u:number,y:number,d:number,sx=1,sy=1,sz=1){
      const [x,z]=at(u,d)
      api.insert(key,x,y*.1,z,angle,sx,sy,sz)
    }
    return {width,box,add,at,angle}
  })
}

// The broad gables, rolled caps and green fascia take their cues from
// geograph.org.uk/photo/7318465. The bay spacing and roof lights are illustrative.
export function addTennisCentre(f:GeoFeature,height:number,api:LandmarkParts){
  if(Number(f.id)!==30198196||f.points.length!==7||f.holes?.length)return false
  const walls=elevations(f,api),front=walls[5],eaves=height*10+.15
  api.polygon(f,api.brick,.012,height)
  api.polygon(f,api.roof,height+.015)
  for(const {width,add,box} of walls){
    const bays=Math.round(width/5.5),step=width/bays
    for(let i=0;i<bays;i++)add('gymBay',(i+.5)*step,.12,.04,step/5.5,height*10/9.5)
    box(api.metal,width/2,.23,.07,width,.32,.22)
    box(api.metal,width/2,eaves-.08,.18,width+.32,.22,.43)
    for(let i=0;i<bays;i+=4)box(api.metal,i*step+.12,eaves/2,.31,.16,eaves,.18)
  }
  // Set back from both ends of the main hall. Leave the stepped side wing
  // outside the three pitches and give it its own low run of roof lights.
  const span=front.width/3,section=(walls[0].width-.24)/8
  for(let i=0;i<3;i++)for(let j=0;j<8;j++){
    const roof=j===0||j===7?'tennisEnd':'tennisRoof'
    front.add(roof,(i+.5)*span,eaves,-.12-(j+.5)*section,(span-.12)/22,1,section/8)
  }
  for(let i=0;i<3;i++){
    // A louvred opening below each rolled ridge.
    front.box(api.metal,(i+.5)*span,eaves+1.35,-.05,3.2,1.4,.28)
    for(let l=0;l<4;l++)front.box(api.trim,(i+.5)*span,eaves+.88+.31*l,.14,3.22,.10,.18)
  }
  for(let j=0;j<9;j++)front.add('lanternRoof',-walls[3].width/2,eaves,-walls[4].width-9-4*j,1.32,.89)
  front.add('bookingHall',span/2,.12,.29,1.55)
  front.add('awning',span/2,3.5,.29,4.2,1,1.5)
  front.box(api.concrete,span/2,.09,1.27,6.4,.17,2.55)
  for(const side of [-1,1])front.box(api.metal,span/2+side*2.89,1.73,2.25,.17,3.46,.17)
  front.add('tennisSign',span/2,7.15,.29)
  walls[0].add('tennisSign',walls[0].width/2,6.82,.29)
  return true
}

/** Replace just the openings on the two mapped pavilions. Keep the original
 * brick, slate, ridge and chimney from the ordinary footprint pass. */
export function addHighburyCounters(f:GeoFeature,height:number,api:TennisParts){
  const office=Number(f.id)===394446745&&f.points.length===5
  const kiosk=Number(f.id)===394446743&&f.points.length===6
  if(!office&&!kiosk)return false
  const walls=elevations(f,api),base=height+.012
  for(const {width,box} of walls){
    box(api.trim,width/2,base*10-.08,.04,width+.13,.19,.22)
    box(api.metal,.05,base*5,.05,.17,base*10,.19)
  }
  function windowBay(edge:number,u:number,counter=false){
    const {add,at,angle,box}=walls[edge],[x,z]=at(u,.03)
    // Keep the existing stone reveal. Its depth already uses borough units.
    api.part(api.surround,x,.185,z,counter?.224:.15,counter?.139:.11,1,angle)
    if(counter)add('hutWindow',u,.12,.05)
    else{
      box(api.glass,u,1.85,.09,1.51,1.11,.105)
      box(api.trim,u,1.85,.16,.065,1.11,.08)
      box(api.dark,u,2.57,.18,1.99,.14,.54)
    }
  }
  const entry=office?walls[3]:walls[2],door=office?entry.width/2:entry.width-1.65
  entry.box(api.doorcase,door,0,0,1,1,1)
  entry.box(api.dark,door,1.05,.25,.85,2.1,.21)
  if(office){
    windowBay(2,walls[2].width/2,true)
    windowBay(0,walls[0].width/2)
    windowBay(1,walls[1].width/2)
  }else{
    for(const u of [.25,.75])windowBay(1,walls[1].width*u,true)
    windowBay(2,2.1,true)
    windowBay(2,5.32)
    windowBay(3,walls[3].width/2)
    windowBay(4,walls[4].width/2)
  }
  return true
}
