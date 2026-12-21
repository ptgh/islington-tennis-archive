import type { MessageKind } from './courtMessages.ts';
import { courtStarts, timetableForDay } from './courtInvites.ts';
import { LIVE_TIME_VENUES, type FreeSlot } from './freeCourts.ts';
import { courtLocations } from '../scene/boroughGeometry.ts';
import { venues, bookableVenues } from './venues.ts';
import { parkBookingLink, parkCoach, parkGuide } from './parkGuides.ts';
import { hubServices, mappedServices, servicesForVenue } from './hub.ts';
import { projectPoint } from '../scene/courtGeometry.ts';
import { playOpportunities, spinCourt } from './play.ts';
import { londonPreviewTime } from './lightingTime.ts';

export const origins=courtLocations(venues);
export const bookingChoices={all:'All courts',social:'Group play',lessons:'Coaching',hire:'Racquet hire'};
export type BookingChoice=keyof typeof bookingChoices;
export type BookingProposal={stamp:number;time?:string;draft?:MessageKind;practice?:string};
export type BookingComparison={
  originId:string;choice:BookingChoice;proposal?:BookingProposal;previewId?:string;earliestFirst?:boolean;
};

// A rally can be a starting point even when the site has no public booking.
// Only count activities at this site, excluding off-site shops and directories.
const destinations=origins.flatMap(pin=>{
  const park=parkGuide(pin.id);
  if(!park&&!bookableVenues.some(v=>v.id===pin.id))return [];
  const social=park
    ? ['clissold-park','finsbury-park','stationers-park','regents-park','waterlow-park','parliament-hill'].includes(pin.id)
    : playOpportunities.some(p=>p.kind==='social'&&p.venueIds.includes(pin.id));
  const lessons=park
    ? !!parkCoach(pin.id)||pin.id==='regents-park'
    : servicesForVenue(pin.id).some(s=>s.kind==='coaching');
  const hire=['islington-tennis-centre','clissold-park','regents-park'].includes(pin.id);
  const services=[social&&bookingChoices.social,lessons&&bookingChoices.lessons,hire&&bookingChoices.hire].filter(Boolean).join(' · ');
  return [{...pin,operator:park?.operator??'Better',social,lessons,hire,services}];
});

// The borough projection uses one unit per ten metres. Only compare shops
// that have their own mapped address, never a mobile service's coverage area.
const stringers=mappedServices.filter(s=>s.kind==='gear'&&s.restringing).map(s=>{
  const [x,z]=projectPoint(s.lng,s.lat);
  return {id:s.id,name:s.name,x,z};
});
export function rankedStringers(from:{x:number;z:number}){
  return stringers.map(({id,name,x,z})=>({id,name,metres:Math.round(Math.hypot(x-from.x,z-from.z)*10)}))
    .sort((a,b)=>a.metres-b.metres);
}

export function nearestStringer(from:{x:number;z:number}){
  return rankedStringers(from)[0];
}

export function bookingTerms(id:string){
  const site=destinations.find(d=>d.id===id);
  if(!site)return '';
  const groups=playOpportunities.filter(o=>o.venueIds.includes(id)).map(o=>o.name);
  const coaches=servicesForVenue(id).filter(s=>s.kind==='coaching').map(s=>s.name);
  return [site.services,...groups,...coaches,parkCoach(id)?.name,'Spin partners players',site.hire?'racket hire gear kit':'',
    site.social?'social':'',site.lessons?'lessons coaches':''].join(' ');
}

export function bookingDistance(metres:number){
  return metres===0?'Here':metres<1000?Math.round(metres/10)*10+' m':(metres/1000).toFixed(1)+' km';
}

export function matchesBooking(id:string,choice:BookingChoice) {
  return destinations.some(d=>d.id===id&&(choice==='all'||d[choice]));
}

// Reuse provider records and their date rules. Only Better and York Bridge take a day in the URL.
export function bookingShortcuts(id:string, choice:BookingChoice, stamp?:number) {
  if(!matchesBooking(id,choice))return;
  const park=parkGuide(id);
  const venue=bookableVenues.find(v=>v.id===id);
  const playerUrl=park?.spin??spinCourt(id);
  const group=park?.id==='stationers-park'?park.sessions:park?.id==='parliament-hill'?park.lessons:park?.players;
  const service=choice==='all'?{label:'Players on Spin',url:playerUrl}:
    choice==='lessons'?{label:'Coaching',url:park?.lessons.url,hub:'coaching' as const}:
    choice==='social'?{label:'Group play',url:group?.url,hub:'play' as const}:
    {label:'Racquet hire',url:park?.id==='regents-park'?park.release?.source:park?.info,hub:'hire' as const};
  if(park)return {service, courts:[{label:id==='golden-lane'?'Booking guide':'Check courts',url:parkBookingLink(park,stamp)}]};
  if(!venue)return;
  const activities=venue.timetables?.filter(t=>t.label.endsWith('courts'))??[{label:'Check courts',url:venue.bookingUrl??venue.actionUrl}];
  return {service,courts:activities.map(({label,url})=>({label,url:stamp===undefined?url:timetableForDay(url,stamp)}))};
}

// Calendar files can be forwarded. Only carry the drill and public directory
// URLs, never the user's message, contact details or saved racquet card.
export function courtPlanNotes(id:string,practice?:string) {
  const site=destinations.find(d=>d.id===id);
  if(!site)return '';
  const park=parkGuide(id);
  const players=park?.spin??spinCourt(id);
  const coach=servicesForVenue(id).find(s=>s.kind==='coaching');
  const shopId=park?.shopId??(id==='islington-tennis-centre'?'centre-racquet-hire':nearestStringer(site)?.id);
  const gear=hubServices.find(s=>s.id===shopId);
  const links=[
    players&&{label:'Players on Spin',url:players},
    park?.lessons??(coach&&{label:coach.name,url:coach.url}),
    gear&&{label:gear.name,url:gear.url},
  ];
  const notes=practice?[practice]:[];
  for(const link of links)if(link&&link.url.startsWith('https://'))notes.push(link.label+' · '+link.url);
  return notes.join('\n');
}

// A selected day is a London civil day, intersected with the same 48-hour snapshot.
export function nextListedStart(id:string,{fresh,slots,now}:{fresh:boolean;slots:FreeSlot[];now:number},stamp?:number,atOrAfter?:number){
  if(!fresh||!LIVE_TIME_VENUES.includes(id))return;
  const venue=bookableVenues.find(v=>v.id===id);
  let from=Math.max(now,atOrAfter??now),until=now+48*3600000;
  if(stamp!==undefined){
    from=Math.max(from,londonPreviewTime(new Date(stamp),0));
    until=Math.min(until,londonPreviewTime(new Date(stamp+86400000),0));
  }
  if(venue&&from<until)return courtStarts(venue,slots,from,until)[0];
}

// Stable sort keeps distance order for equal starts and for unlisted venues.
export function byListedStart(a:{listed?:{start:number}},b:{listed?:{start:number}}) {
  return (a.listed?.start??Number.MAX_SAFE_INTEGER)-(b.listed?.start??Number.MAX_SAFE_INTEGER);
}

export function rankBookings(from:{x:number;z:number},choice:BookingChoice) {
  // The shared borough projection uses ten metres per world unit.
  return destinations.filter(d=>choice==='all'||d[choice])
    .map(d=>({...d,metres:Math.round(Math.hypot(d.x-from.x,d.z-from.z)*10)}))
    .sort((a,b)=>a.metres-b.metres||a.name.localeCompare(b.name));
}
