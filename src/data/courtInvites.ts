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
  id:string; start:number; end?:number; day:string; time:string;
  setting:Setting; courts:number; url:string;
};

/** Better accepts the London date and activity. Selection and payment stay on its website. */
export function timetableForDay(url:string, start:number) {
  if (!/^https:\/\/bookings\.better\.org\.uk\/location\/islington-tennis-centre\/[a-z-]+$/.test(url)) return url;
  return `${url}/${londonDate(new Date(start))}/by-time`;
}

export function courtStarts(venue:Venue, slots:FreeSlot[], from:number, until:number): CourtStart[] {
  const groups=new Map<string,{start:number;end?:number;setting:Setting; courts:Set<string>}>();
  for (const slot of slots) {
    if (slot.venue_id!==venue.id || !(slot.remaining_uses>0)) continue;
    const start=Date.parse(slot.start_at);
    if (!(start>=from && start<until)) continue;
    const setting=slot.court_name.startsWith('Indoor Court ')?'Indoor':slot.court_name.startsWith('Outdoor Court ')?'Outdoor':'';
    const untilTime=Date.parse(slot.end_at??'');
    const end=untilTime>start ? untilTime : undefined;
    const id=`${start}-${setting}-${end??''}`;
    if (!groups.has(id)) groups.set(id,{start,end,setting,courts:new Set()});
    groups.get(id)!.courts.add(slot.court_name);
  }
  return [...groups].map(([id,{start,end,setting,courts}])=>{
    const activity=venue.timetables?.find(t=>t.label===setting+' courts');
    const url=activity?.url??venue.bookingUrl??venue.actionUrl;
    return {id,start,end,setting,courts:courts.size,day:dayFormat.format(start),time:end?timeFormat.format(start)+'–'+timeFormat.format(end):timeFormat.format(start),
      url:venue.timetables&&!activity?url:timetableForDay(url,start)};
  }).sort((a,b)=>a.start-b.start||a.setting.localeCompare(b.setting)||(a.end??0)-(b.end??0));
}

/** Compare simultaneous starts without mixing settings or counting a court twice. */
export function startsByTime(venues:Venue[], slots:FreeSlot[], from:number, until:number, setting:Setting) {
  const grouped=new Map<number,{venue:Venue;choice:CourtStart}[]>();
  for(const venue of venues) {
    if(venue.access!=='public'||venue.action!=='book')continue;
    for(const choice of courtStarts(venue,slots,from,until)){
      const surface=choice.setting||(venue.setting==='Outdoors'?'Outdoor':'');
      if(setting&&surface!==setting)continue;
      const group=grouped.get(choice.start)??[];
      group.push({venue,choice});
      grouped.set(choice.start,group);
    }
  }
  return [...grouped.entries()].sort(([a],[b])=>a-b).map(([start,options])=>({
    start, options, day:options[0].choice.day, time:timeFormat.format(start),
  }));
}

export function courtInvitation(venue:Venue, choice:CourtStart) {
  const where=choice.setting?`${venue.name} (${choice.setting.toLowerCase()})`:venue.name;
  const when=choice.end?`from ${timeFormat.format(choice.start)} to ${timeFormat.format(choice.end)}`:`at ${choice.time}`;
  return `Fancy a hit at ${where} on ${choice.day} ${when} London time? We still need to book.\n${choice.url}`;
}

/** Other public courts on the same London date. Only link known court activities. */
export function otherTimetables(venues:Venue[], current:string, choice:CourtStart, slots:FreeSlot[]=[], from=0, until=Infinity) {
  return venues.filter(v=>v.id!==current && v.access==='public' && v.action==='book').flatMap(v=>{
    const activities=v.timetables?.filter(t=>t.label.endsWith(' courts')) ?? [{url:v.bookingUrl??v.actionUrl,label:''}];
    // Match the dated activity URL as well as the venue. An indoor start must
    // never appear on the outdoor timetable or spill into another London day.
    const distance=(s:CourtStart)=>Math.abs(s.start-choice.start);
    const starts=courtStarts(v,slots,from,until)
      .filter(s=>distance(s)<=90*60_000)
      .sort((a,b)=>distance(a)-distance(b)||a.start-b.start);
    return activities.map(t=>{
      const url=timetableForDay(t.url,choice.start);
      const listed=starts.find(s=>s.url===url && s.day===choice.day);
      return {id:v.id, name:v.name, activity:t.label, url, listed};
    });
  });
}
