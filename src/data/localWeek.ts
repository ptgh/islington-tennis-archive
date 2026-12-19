import { casualCoaching, centreDoubles } from './centre.ts';
import { timetableForDay } from './courtInvites.ts';
import { filterPlayOpportunities, playOpportunities } from './play.ts';
import { londonDate } from './tennisAtlas.ts';
import type { Venue } from './venues.ts';

const weekday=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',weekday:'short'});
const fullDate=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',weekday:'long',day:'numeric',month:'long'});

export function localWeek(now:number) {
  // Anchor at UTC noon so each London date occurs once across both clock changes.
  const today=Date.parse(londonDate(new Date(now))+'T12:00:00Z');
  return Array.from({length:7},(_,i)=>{
    const date=new Date(today+i*86400000);
    return {stamp:date.getTime(),day:weekday.format(date),number:date.getUTCDate(),label:fullDate.format(date)};
  });
}

type WeekLink={name:string; detail:string; url:string};
export function weeklyLinks(venues:Venue[], date:ReturnType<typeof localWeek>[number]) {
  const hire:WeekLink[]=[];
  const sessions:WeekLink[]=[];
  const social=filterPlayOpportunities(playOpportunities,'today',null,new Date(date.stamp));
  for(const venue of venues){
    if(venue.access!=='public'||venue.action!=='book') continue;
    const courts=venue.timetables?.filter(t=>t.label.endsWith('courts'));
    for(const t of courts??[{label:'Court hire',url:venue.bookingUrl??venue.actionUrl}]){
      hire.push({name:venue.name,detail:t.label,url:timetableForDay(t.url,date.stamp)});
    }
    for(const group of social.filter(o=>o.kind==='social'&&o.venueIds.includes(venue.id))){
      const page=venue.timetables?.find(t=>t.label==='Social tennis');
      const time=page&&centreDoubles.find(s=>s.days.includes(date.day))?.time;
      sessions.push({name:group.name,detail:venue.name+' · '+(time||group.when),
        url:page?timetableForDay(page.url,date.stamp):group.url});
    }
    const coaching=venue.timetables?.find(t=>t.label==='Drop-in tennis');
    if(coaching&&date.day==='Thu'){
      sessions.push({name:'Drop-in coaching',detail:[venue.name,...casualCoaching.map(([level,time])=>time+' · '+level)].join('\n'),
        url:timetableForDay(coaching.url,date.stamp)});
    }
  }
  return {hire,sessions};
}
