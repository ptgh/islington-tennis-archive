import type { FreeSlot } from './freeCourts.ts';
import type { Venue } from './venues.ts';
import { londonDate } from './tennisAtlas.ts';

const dayFormat = new Intl.DateTimeFormat('en-GB', {
  weekday:'short', day:'numeric', month:'short', timeZone:'Europe/London',
});
const timeFormat = new Intl.DateTimeFormat('en-GB', {
  hour:'2-digit', minute:'2-digit', timeZone:'Europe/London',
});

type Setting = 'Indoor' | 'Outdoor' | '';
export type CourtStart = {
  id:string; start:number; day:string; time:string;
  setting:Setting; courts:number; url:string;
};

/** Better accepts the London date and activity. Selection and payment stay on its website. */
export function timetableForDay(url:string, start:number) {
  if (!/^https:\/\/bookings\.better\.org\.uk\/location\/islington-tennis-centre\/[a-z-]+$/.test(url)) return url;
  return `${url}/${londonDate(new Date(start))}/by-time`;
}

export function courtStarts(venue:Venue, slots:FreeSlot[], from:number, until:number): CourtStart[] {
  const groups=new Map<string,{start:number; setting:Setting; courts:Set<string>}>();
  for (const slot of slots) {
    if (slot.venue_id!==venue.id || !(slot.remaining_uses>0)) continue;
    const start=Date.parse(slot.start_at);
    if (!(start>=from && start<until)) continue;
    const setting=slot.court_name.startsWith('Indoor Court ')?'Indoor':slot.court_name.startsWith('Outdoor Court ')?'Outdoor':'';
    const id=`${start}-${setting}`;
    if (!groups.has(id)) groups.set(id,{start,setting,courts:new Set()});
    groups.get(id)!.courts.add(slot.court_name);
  }
  return [...groups].map(([id,{start,setting,courts}])=>{
    const activity=venue.timetables?.find(t=>t.label===setting+' courts');
    const url=activity?.url??venue.bookingUrl??venue.actionUrl;
    return {id,start,setting,courts:courts.size,day:dayFormat.format(start),time:timeFormat.format(start),
      url:venue.timetables&&!activity?url:timetableForDay(url,start)};
  }).sort((a,b)=>a.start-b.start||a.setting.localeCompare(b.setting));
}

export function courtInvitation(venue:Venue, choice:CourtStart) {
  const where=choice.setting?`${venue.name} (${choice.setting.toLowerCase()})`:venue.name;
  return `Fancy a hit at ${where} on ${choice.day} at ${choice.time} London time? We still need to book.\n${choice.url}`;
}
