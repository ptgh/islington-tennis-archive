import { casualCoaching, centreDoubles } from './centre.ts';
import { timetableForDay } from './courtInvites.ts';
import { filterPlayOpportunities, playOpportunities } from './play.ts';
import { civilInstant, londonDate } from './tennisAtlas.ts';
import type { BookingProposal } from './nearbyBookings.ts';
import type { Venue } from './venues.ts';

const weekday=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',weekday:'short'});
const fullDate=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',weekday:'long',day:'numeric',month:'long'});

export function localWeek(now:number,through?:number) {
  // Anchor at UTC noon so each London date occurs once across both clock changes.
  const today=Date.parse(londonDate(new Date(now))+'T12:00:00Z');
  // At most two more dates for a park opening a week from today or tomorrow.
  const length=through===undefined?7:Math.min(9,Math.max(7,1+Math.floor((through-today)/86400000)));
  return Array.from({length},(_,i)=>{
    const date=new Date(today+i*86400000);
    return {stamp:date.getTime(),day:weekday.format(date),number:date.getUTCDate(),label:fullDate.format(date)};
  });
}

// Carry only the London day into a new drill. The comparison must recheck
// the actual start, duration and setting before offering the listed time.
export function plannedDay(venueId:string,plan:{venueId:string;chosen?:{start:number}}) {
  if(venueId!==plan.venueId||!plan.chosen)return;
  return {stamp:Date.parse(londonDate(new Date(plan.chosen.start))+'T12:00:00Z')};
}

const practiceGoals = {
  serve:'I’d like to practise serving wide, down the T and to the body.',
  plus:'I’d like to practise a serve and the first shot after the return.',
  volley:'I’d like to serve wide, move in and volley the return before it bounces.',
  receive:'I’d like to practise a deep return followed by a change of direction.',
  change:'I’d like to return crosscourt, then play down the line from the same side.',
  return:'I’d like to practise deep returns crosscourt, down the line and through the middle.',
};

export type PracticeDrill=keyof typeof practiceGoals;
export function isPracticeDrill(value:unknown):value is PracticeDrill {
  return typeof value==='string'&&Object.hasOwn(practiceGoals,value);
}

// Only recognised game targets can become part of a calendar or enquiry.
export function drillProposal(drill:PracticeDrill,focus:unknown,now:number,previous?:BookingProposal):BookingProposal {
  const week=localWeek(now);
  const day=week.find(d=>d.stamp===previous?.stamp);
  const time=day&&previous?.time&&localHour(day.stamp,previous.time,now)?previous.time:undefined;
  let shot;
  if(drill==='serve'||drill==='plus'){
    if(focus==='Wide')shot='wide serves';
    if(focus==='Body')shot='body serves';
    if(focus==='Down the T')shot='serves down the T';
  }
  if(drill==='volley'){
    if(focus==='Wide')shot='wide serves';
    if(focus==='Deep volley')shot='punching the first volley deep';
    if(focus==='Angled volley')shot='playing a short angled volley';
    if(focus==='Middle volley')shot='volleying through the middle';
  }
  if(drill==='plus'){
    if(focus==='Deep corner')shot='hitting the first shot deep into the corner';
    if(focus==='Deep middle')shot='hitting the first shot deep through the middle';
  }
  if(drill==='receive'&&focus==='Open lane')shot='moving the next ball into the open lane';
  if(drill==='change'){
    if(focus==='Crosscourt')shot='getting depth on the crosscourt return';
    if(focus==='Down the line')shot='redirecting the second ball down the line';
  }
  if(drill==='return'||drill==='receive'){
    if(focus==='Crosscourt')shot='crosscourt returns';
    if(focus==='Down the line')shot='returns down the line';
    if(focus==='Deep middle')shot='returns deep through the middle';
  }
  const practice=practiceGoals[drill]+(shot?' Could we focus on '+shot+'?':'');
  return {stamp:(day??week[1]).stamp,time,draft:previous?.draft,practice};
}

/** A proposed hour must fit on one London day and have an unambiguous start. */
export function localHour(stamp:number,time:string,now:number) {
  const day=londonDate(new Date(stamp));
  const start=civilInstant('Europe/London',day,time);
  if(start===null||start<=now)return null;
  const end=start+3600000;
  if(londonDate(new Date(end))!==day)return null;
  return {day,start,end};
}

/** An unreserved hour, independent of the live availability feed. */
export function proposedHour(venue:Venue, stamp:number, time:string, setting:'Indoor'|'Outdoor', now:number) {
  if (venue.action!=='book'||venue.access!=='public') return null;
  const hour=localHour(stamp,time,now);
  if(!hour)return null;
  const {day,start,end}=hour;
  const activity=venue.timetables?.find(t=>t.label===setting+' courts');
  if(venue.timetables&&!activity)return null;
  const url=timetableForDay(activity?.url??venue.bookingUrl??venue.actionUrl,start);
  const courtSetting:'Indoor'|'Outdoor'=activity?setting:'Outdoor';
  return {id:day+'-'+time+'-'+courtSetting,start,end,setting:courtSetting,url};
}

type WeekLink={name:string; detail:string; url:string};
export function weeklyLinks(venues:Venue[], date:ReturnType<typeof localWeek>[number]) {
  const hire:WeekLink[]=[];
  const sessions:(WeekLink&{venueId:string;kind:'social'|'lessons';when:string})[]=[];
  const social=filterPlayOpportunities(playOpportunities,'today',null,new Date(date.stamp));
  for(const venue of venues){
    if(venue.access!=='public'||venue.action!=='book') continue;
    const courts=venue.timetables?.filter(t=>t.label.endsWith('courts'));
    for(const t of courts??[{label:'Court hire',url:venue.bookingUrl??venue.actionUrl}]){
      hire.push({name:venue.name,detail:t.label,url:timetableForDay(t.url,date.stamp)});
    }
    for(const group of social.filter(o=>o.kind==='social'&&o.venueIds.includes(venue.id))){
      const page=venue.timetables?.find(t=>t.label==='Social tennis');
      const when=(page&&centreDoubles.find(s=>s.days.includes(date.day))?.time)||group.when;
      sessions.push({venueId:venue.id,kind:'social',when,name:group.name,detail:venue.name+' · '+when,
        url:page?timetableForDay(page.url,date.stamp):group.url});
    }
    const coaching=venue.timetables?.find(t=>t.label==='Drop-in tennis');
    if(coaching&&date.day==='Thu'){
      const when=casualCoaching.map(([level,time])=>time+' · '+level).join('\n');
      sessions.push({venueId:venue.id,kind:'lessons',when,name:'Drop-in coaching',detail:venue.name+'\n'+when,
        url:timetableForDay(coaching.url,date.stamp)});
    }
  }
  return {hire,sessions};
}
