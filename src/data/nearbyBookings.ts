import { courtStarts } from './courtInvites.ts';
import { LIVE_TIME_VENUES, type FreeSlot } from './freeCourts.ts';
import { courtLocations } from '../scene/boroughGeometry.ts';
import { venues, bookableVenues } from './venues.ts';
import { parkCoach, parkGuide } from './parkGuides.ts';
import { servicesForVenue } from './hub.ts';
import { playOpportunities } from './play.ts';

export const origins=courtLocations(venues);
export const bookingChoices={all:'All courts',social:'Group play',lessons:'Coaching',hire:'Racquet hire'};
export type BookingChoice=keyof typeof bookingChoices;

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

export function bookingTerms(id:string){
  const site=destinations.find(d=>d.id===id);
  return site?site.services+(site.hire?' racket hire':'')+(site.social?' social players':''):'';
}

export function matchesBooking(id:string,choice:BookingChoice) {
  return destinations.some(d=>d.id===id&&(choice==='all'||d[choice]));
}

// The distance view compares the next two days, independent of the planner's current window.
export function nextListedStart(id:string,{fresh,slots,now}:{fresh:boolean;slots:FreeSlot[];now:number}){
  if(!fresh||!LIVE_TIME_VENUES.includes(id))return;
  const venue=bookableVenues.find(v=>v.id===id);
  return venue&&courtStarts(venue,slots,now,now+48*3600000)[0];
}

export function rankBookings(from:{x:number;z:number},choice:BookingChoice) {
  // The shared borough projection uses ten metres per world unit.
  return destinations.filter(d=>choice==='all'||d[choice])
    .map(d=>({...d,metres:Math.round(Math.hypot(d.x-from.x,d.z-from.z)*10)}))
    .sort((a,b)=>a.metres-b.metres||a.name.localeCompare(b.name));
}
