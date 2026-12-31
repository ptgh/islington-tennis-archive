import { parkGuide, parkGuides } from '../data/parkGuides';
import { localWindow } from './useCourtPlan';
import { useCourtAvailability } from './useCourtAvailability';
import type { CourtStart } from '../data/courtInvites';
import { CourtConnections } from './CourtConnections';
import { NearbyBookings } from './NearbyBookings';
import type { MessageKind } from '../data/courtMessages';
import { localHour, localWeek } from '../data/localWeek';
import { origins, rankBookings, bookingChoices, type BookingChoice, type BookingComparison, type BookingProposal } from '../data/nearbyBookings';
import { bookableVenues } from '../data/venues';
import { NearbyParks } from './ParkGuide';
import { AtlasLocal, type LocalActions } from './AtlasLocal';
import { DirectorySearch, focusFirstResult } from './DirectorySearch';
import { CloseButton } from './CloseButton';
import type { ViewSettings } from '../data/viewQuality';
import { Fragment, Suspense, lazy, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Icon } from './Icon';
import { AtlasMiniature } from './AtlasMiniature';
const IconicCourtView = lazy(() => import('./IconicCourtView').then(module => ({ default: module.IconicCourtView })));
import { ATLAS_CHECKED, LTA_CALENDAR, alpineStop, iconicClubs, matchedEntry, matchedTeam, nextTourSession, readTourFavourites, searchTournaments, londonStartLabel, sessionInLondon, tourPair, upcomingTournaments, tournamentRegion, tournamentDates, tournamentStatus, tourClock, tourMonths, wtaLinks, type IconicClubId, type Tournament, type TournamentFilter } from '../data/tennisAtlas';
import type { WeatherSceneKind } from '../scene/createWeather';
import { sessionCalendar, tournamentCalendar } from '../data/tournamentCalendar';
import './TennisAtlas.css';

type AtlasView = 'london' | 'season' | 'court' | 'local';
const position=(x:number,y:number):CSSProperties=>({left:`${x}%`,top:`${y}%`});
const project=(lng:number,lat:number)=>[(lng+180)*2,(90-lat)*2];

function showClubDetails(){
  const heading=document.getElementById('atlas-london-club');
  heading?.focus({preventScroll:true});
  heading?.closest('.atlas-club-detail')?.scrollIntoView({block:'start'});
}

function scrollClubTravel(tools:Element){
  const detail=tools.closest('.atlas-club-detail');
  const content=tools.closest('.atlas-content');
  if(!detail||!content)return;
  // Keep the full map beside the visitor links when both fit. On a
  // stacked or shallow view, start with the club choices and station.
  const bounds=detail.getBoundingClientRect();
  if(bounds.left>content.getBoundingClientRect().left && bounds.bottom-tools.getBoundingClientRect().top<=content.clientHeight){
    detail.scrollIntoView({block:'end'});
  }else tools.scrollIntoView({block:'start'});
}

function LondonMap({clubId,onClub,onExplore,onHome}:{clubId:IconicClubId;onClub:(id:IconicClubId)=>void;onExplore:(id:IconicClubId)=>void;onHome:()=>void}) {
  return <div className="atlas-london" aria-label="London tennis destinations, separate from the local court directory">
    <svg className="atlas-london-ground" viewBox="0 0 660 440" preserveAspectRatio="none" aria-hidden="true">
      <defs><pattern id="atlas-streets" width="58" height="48" patternUnits="userSpaceOnUse" patternTransform="rotate(-15)"><path d="M0 14H58M13 0V48" fill="none" stroke="#fffcef" strokeWidth="2"/></pattern></defs>
      <path d="M-10 0H670V440H-10Z" fill="url(#atlas-streets)"/>
      <path d="M0 261C72 272 50 338 134 308S222 202 273 251 296 326 359 287 353 211 432 245 492 285 535 245 587 219 660 242" fill="none" stroke="#c1d2cc" strokeWidth="19"/>
      <path d="M0 261C72 272 50 338 134 308S222 202 273 251 296 326 359 287 353 211 432 245 492 285 535 245 587 219 660 242" fill="none" stroke="#f7f8eb" strokeWidth="1"/>
      <path className="atlas-journey" d={clubId==='wimbledon'?'M494 100Q305 84 250 331':'M494 100Q358 59 217 172'}/>
      <text x="439" y="306" transform="rotate(-13 439 306)" className="atlas-river-label">River Thames</text>
    </svg>
    <span className="atlas-compass" aria-hidden="true">N<span>↑</span></span>
    <button className="atlas-home-place" style={position(75,21)} onClick={onHome} aria-label="Return to Islington map">
      <AtlasMiniature place="islington"/><strong>Islington</strong><span>Our home court</span>
    </button>
    {iconicClubs.map(club=><button key={club.id} className={`atlas-club-place ${club.id}`} style={position(club.id==='queens'?30:39,club.id==='queens'?39:76)} aria-pressed={club.id===clubId} onClick={()=>club.id===clubId?onExplore(club.id):onClub(club.id)}>
      <AtlasMiniature place={club.id}/><strong>{club.name}</strong><span>{club.id==='queens'?'West Kensington':'SW19'}</span>
    </button>)}
    <div className="atlas-map-tools">
      <button onClick={showClubDetails}>Club details <Icon name="arrow" size={15} style={{rotate:'90deg'}}/></button>
    </div>
    <p className="atlas-map-caption">London, a little further afield.<span>Illustrated positions · not a travel route</span></p>
  </div>;
}

// Group nearby stops that would overlap on the regional map.
// The shared marker follows the selected venue and its choices stay in date order.
const tourStop=(t:Tournament)=>alpineStop(t)?'Alps':t.country==='UK'?'Britain':t.country==='Netherlands'?'Netherlands':
  ['Montpellier','Rouen','Strasbourg','Paris'].includes(t.city)?'France':
  t.country==='Canada'||t.country==='Mexico'||t.country==='Germany'||t.country==='Sweden'?t.country:
  t.city==='Miami Gardens'||t.city==='Delray Beach'?'Florida':
  t.city==='Winston-Salem'||t.city==='Charleston'?'Carolinas':
  t.city==='Inglewood'||t.city==='Indian Wells'?'California':t.city;
const tourNames:Record<string,string>={
  'Roquebrune-Cap-Martin':'Monte-Carlo', 'Santa Ponça':'Mallorca', Inglewood:'Los Angeles', Mason:'Cincinnati', Frisco:'Dallas',
};
const pairedCourts:Record<string,string>={
  'Indian Wells':'indian-wells','Miami Gardens':'miami',Charleston:'charleston',Houston:'houston',
};
const pairedCourt=(event:Tournament)=>event.clubId??pairedCourts[event.city];
const tourKey='islington-tennis:tour-favourites';
const regions:TournamentFilter[]=['london','oceania','gulf','asia','africa','south','north','usa'];
const filters:Record<TournamentFilter|'saved',string>={
  all:'All events',saved:'Saved',sessions:'Session times',players:'Player lists',slams:'Grand Slams',wta:'WTA draws',london:'London',oceania:'Australia & NZ',gulf:'Gulf swing',asia:'East Asia',africa:'North Africa',south:'South America',north:'North America',usa:'USA',sunshine:'Sunshine Double',clay:'Clay season',grass:'Grass season',indoor:'Indoor events',
};

function showDiaryFilters(){
  const heading=document.getElementById('atlas-diary');
  heading?.focus({preventScroll:true});
  heading?.closest('.atlas-calendar')?.scrollIntoView({block:'start'});
}

function spansMonth(t:Tournament,month:string){
  return t.start&&t.end&&t.start.slice(0,7)<=month&&t.end.slice(0,7)>=month;
}

function TourMap({events,selected,world,onSelect,onBrowse,onHome}:{events:Tournament[];selected?:Tournament;world:boolean;onSelect:(t:Tournament)=>void;onBrowse:(stop:Tournament|'world')=>void;onHome:()=>void}) {
  const region=selected && !world ? tournamentRegion(selected) : 'world';
  // Regional close-ups separate neighbouring markers while preserving their geographic anchors.
  const bounds={world:[0,0,720,360],europe:[329,52,86,55],asia:[548,80,112,60],north:[92,60,164,100],oceania:[568,208,160,84],gulf:[450,120,29,19],south:[193,198,110,74],africa:[330,104,30,20]}[region];
  const screen=(lng:number,lat:number):[number,number]=>{
    const [x,y]=project(lng,lat);
    return [(x-bounds[0])/bounds[2]*100,(y-bounds[1])/bounds[3]*100];
  };
  const cities=[...new Set(events.filter(t=>tournamentRegion(t)===region).map(tourStop))];
  const labelOffsets:Record<string,[number,number]>={
    Chengdu:[-12,-25], Beijing:[-19,-57], Seoul:[2,-65], Tokyo:[6,-56], Osaka:[31,39],
    Wuhan:[-4,-25], Shanghai:[35,-23], Hangzhou:[13,49], 'Hong Kong':[-37,25],
    Rotterdam:[-61,-132], Rosmalen:[-61,-129], Stockholm:[30,-58], 'Båstad':[54,-89],
    // Keep the British label below the Netherlands and in view across the UK stops.
    Britain:[-62,-62], Ilkley:[-62,-45], Nottingham:[-62,-57], Eastbourne:[-62,-69],
    // Keep the Germany group below the Alps label when its anchor moves north.
    Hamburg:[35,20], Halle:[51,10], Berlin:[-10,6], 'Bad Homburg':[10,-29],
    Basel:[-40,-90], Vienna:[36,-82],
    Montpellier:[-91,-62], Paris:[-83,-17], Rouen:[-74,-9], Strasbourg:[-130,-17], Geneva:[-44,-34], Stuttgart:[15,-16], Munich:[66,-17],
    Madrid:[-40,-10], Barcelona:[-6,-5], 'Roquebrune-Cap-Martin':[42,11],
    'Santa Ponça':[-27,43], Rome:[29,60], Umag:[72,31], Turin:[-17,36], Bologna:[18,-18],
    California:[-26,-13], Frisco:[-27,9], Houston:[1,65], Mason:[-43,-47], Carolinas:[41,51],
    Canada:[-8,-100], Mexico:[-58,56], 'Mérida':[-102,68], 'New York':[27,-51], Washington:[32,6], Florida:[15,107],
    Gstaad:[24,-152], 'Kitzbühel':[-10,-149],
    Rabat:[39,-37], Marrakech:[-40,34],
    Santiago:[-17,4], 'Buenos Aires':[11,42], 'Rio de Janeiro':[7,-14],
    Doha:[-32,-10], 'Abu Dhabi':[-12,49], Dubai:[28,-25],
    Perth:[-4,0], Adelaide:[-25,-19], Brisbane:[35,-47], Sydney:[38,-6],
    Canberra:[-31,-86], Melbourne:[-70,45], Hobart:[-4,66], Auckland:[-5,47],
  };
  const home=project(-0.102,51.546),destination=selected?project(selected.lng,selected.lat):home;
  // A long-haul arc makes neighbouring venues appear to loop over the North Sea.
  const dx=destination[0]-home[0],dy=destination[1]-home[1];
  const bend=selected?.country==='UK'
    ? [(home[0]+destination[0])/2-dy*.25,(home[1]+destination[1])/2+dx*.25]
    : [(home[0]+destination[0])/2,Math.min(home[1],destination[1])-Math.abs(dx)*.24-12];
  return <div className={`atlas-tour-map ${region}${events.length?'':' is-empty'}`}>
    <div className="atlas-map-tools">
      <button onClick={onHome}><span className="atlas-home-dot"/> Islington</button>
      {region!=='world'&&<button onClick={()=>onBrowse('world')}><Icon name="atlas" size={15}/> Whole world</button>}
      <button onClick={showDiaryFilters}>Event diary <Icon name="arrow" size={15}/></button>
    </div>
    <div className="atlas-world-canvas" role="group" aria-label="Tournament destinations">
      <img className="atlas-land" src="/atlas-world.svg" alt="" style={{
        width:72000/bounds[2]+'%',height:36000/bounds[3]+'%',
        left:-bounds[0]*100/bounds[2]+'%',top:-bounds[1]*100/bounds[3]+'%'
      }}/>
      <svg viewBox={bounds.join(' ')} preserveAspectRatio="none" aria-hidden="true">
        {region==='world'&&[60,120,180,240,300].map(y=><path key={y} d={`M0 ${y}H720`} stroke="#b8c7b5" strokeWidth=".4" strokeDasharray="2 6"/>)}
        {selected&&<path className="atlas-world-journey" d={`M${home.join(' ')} Q${bend.join(' ')} ${destination.join(' ')}`} fill="none" vectorEffect="non-scaling-stroke"/>}
      </svg>
      {region==='world'&&(['north','south','europe','africa','gulf','asia','oceania'] as const).map(area=>{
        const stops=events.filter(t=>tournamentRegion(t)===area);
        const current=stops.find(t=>t.id===selected?.id);
        const label={north:'N. America',south:'S. America',europe:'Europe',africa:'Morocco',gulf:'Gulf',asia:'East Asia',oceania:'Oceania'}[area];
        const [x,y]={north:screen(-101,43),south:screen(-61,-26),europe:screen(3,49),africa:screen(-7,33),gulf:screen(53,25),asia:screen(117,38),oceania:screen(132,-26)}[area];
        if(!stops.length)return null;
        // Offset the three central labels around the narrow Atlantic on phones.
        const [dx,dy]=area==='africa'?[0,61]:area==='gulf'?[7,36]:area==='south'?[-27,9]:[0,0];
        return <Fragment key={area}>
          {dy!==0&&<span className="atlas-city-anchor" aria-hidden="true" style={position(x,y)}><i style={{width:Math.hypot(dx,dy),transform:`rotate(${Math.atan2(dy,dx)}rad)`}}/></span>}
          <button className="atlas-city" aria-pressed={!!current}
          style={{...position(x,y),marginLeft:dx,marginTop:dy?dy+12:0}}
          onClick={()=>onBrowse(current??stops[0])}
          aria-label={`Explore ${stops.length} ${stops.length===1?'tournament':'tournaments'} in ${label}`}>
          <span className="atlas-city-dot">{stops.length}</span><strong>{label}</strong>
        </button></Fragment>;
      })}
      {cities.map(city=>{
        const options=events.filter(t=>tourStop(t)===city),event=options.find(t=>t.id===selected?.id)??options[0];
        const [x,y]=screen(event.lng,event.lat);
        const label=options.every(t=>t.city===event.city)?tourNames[event.city]??event.city:city;
        // Mérida lies east of Houston. Keep its group label clear of Houston on phones.
        const [dx,dy]=labelOffsets[event.city]??labelOffsets[city]??[0,0];
        return <Fragment key={city}>
          {(dx!==0||dy!==0)&&<span className="atlas-city-anchor" aria-hidden="true" style={position(x,y)}><i style={{width:Math.hypot(dx,dy),transform:`rotate(${Math.atan2(dy,dx)}rad)`}}/></span>}
          <button className="atlas-city" style={{...position(x,y),marginLeft:dx,marginTop:dy}} aria-label={`Explore ${label} tournaments`} aria-pressed={selected?.id===event.id} onClick={()=>onSelect(event)}><span className="atlas-city-dot">{options.length>1?options.length:<Icon name="ball" size={15}/>}</span><strong>{label}</strong></button>
        </Fragment>;
      })}
    </div>
    <p className="atlas-map-caption">{region==='world'?'The world tour':region==='asia'?'East Asia':region==='north'?'North America':region==='oceania'?'Australia & New Zealand':region==='gulf'?'The Gulf swing':region==='south'?'South America':region==='africa'?'Morocco':'Europe'}<span>Choose a destination or browse the diary.</span></p>
    <a className="atlas-geography-credit" href="https://www.naturalearthdata.com/about/terms-of-use/" target="_blank" rel="noreferrer">Map: Natural Earth</a>
  </div>;
}

function SessionTime({event,now}:{event:Tournament;now:number}) {
  const next=nextTourSession(event,now);
  const [date,setDate]=useState(()=>next?.date??Object.keys(event.sessions??{})[0]??event.start);
  const [time,setTime]=useState('');
  if(!event.start||!event.end||!date||event.status!=='published') return null;
  const days=[];
  const format=new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',weekday:'short',day:'numeric',month:'short'});
  for(let ms=Date.parse(event.start);ms<=Date.parse(event.end);ms+=86400000){
    const day=new Date(ms).toISOString().slice(0,10);
    days.push(<option key={day} value={day}>{format.format(ms)}{event.sessions?.[day]?' · Starts listed':''}</option>);
  }
  const starts=event.sessions?.[date];
  const london=time?sessionInLondon(event,date,time):null;
  const reminder=london?sessionCalendar(event,date,time,new Date(now)):null;
  return <details className="atlas-session">
    <summary>{event.sessions?'Session times & reminders':event.country==='UK'?'Set a session reminder':'Convert a start to London time'}</summary>
    {next&&<button className="text-button atlas-next-session" onClick={()=>{setDate(next.date);setTime(next.time);}}>
      <Icon name="clock" size={15}/> Next listed · {sessionInLondon(event,next.date,next.time)} London
    </button>}
    <div>
      <label>Match day<select value={date} onChange={e=>{setDate(e.target.value);if(event.sessions)setTime('');}}>{days}</select></label>
      <label>{tourNames[event.city]??event.city} time<input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label>
    </div>
    {starts&&<section className="atlas-starts" aria-label="Scheduled local starts">
      <small>{event.sessionCourt?event.sessionCourt+' · Provisional local starts':'Local starts · Subject to change'}</small>
      <div className="atlas-filters">{starts.map(start=><button key={start} aria-pressed={time===start}
        onClick={()=>setTime(start)}>{start}
        {event.country!=='UK'&&<span>London {londonStartLabel(event,date,start)}</span>}</button>)}</div>
    </section>}
    <output aria-live="polite">{london?'London · '+london:time?'Check the clock change and try another time.':starts?'Choose a start above or enter another local time.':'Enter a local time from the official schedule.'}</output>
    {reminder?<div className="atlas-session-save">
      <a download={`${event.id}-${date}-${time.replace(':','')}.ics`} href={`data:text/calendar;charset=utf-8,${encodeURIComponent(reminder)}`}>
        <Icon name="calendar" size={16}/> Save this start (.ics)
      </a>
      <small>15-minute alert · Check the order of play for changes.</small>
    </div>:london&&<small>This start has passed.</small>}
  </details>;
}

function DrawLinks({event}:{event:Tournament}) {
  const wta=wtaLinks(event);
  const directory=event.directory;
  if(!directory&&!wta)return null;
  return <nav className="atlas-wta" aria-label="Tournament players and draws">
    {directory&&<>
      <a href={directory.players} target="_blank" rel="noreferrer">{event.teams?'All teams':directory.playersYear?directory.playersYear+' players':'Tournament players'} <Icon name="external" size={14}/></a>
      {directory.order&&<a href={directory.order} target="_blank" rel="noreferrer">{event.teams?`${event.year} schedule`:'Order of play'} <Icon name="external" size={14}/></a>}
      {directory.draws&&<a href={directory.draws} target="_blank" rel="noreferrer">{directory.drawsYear?directory.drawsYear+' draws':event.id==='hong-kong-atp-2027'?'Singles draw':'All draws'} <Icon name="external" size={14}/></a>}
    </>}
    {wta&&<>
      <a href={wta.draws} target="_blank" rel="noreferrer">WTA draws <Icon name="external" size={14}/></a>
      <a href={wta.players} target="_blank" rel="noreferrer">{directory?'WTA players':'Player list'} <Icon name="external" size={14}/></a>
    </>}
    <small>{event.teams?'Choose a team below to see its players.':directory?.playersYear===event.year?'Entries can change. Check the latest field before travelling.':directory?.playersYear?'Archive links. Check the year before using a draw.':directory?'Check the year. The tournament may still show the previous edition.':'Entries and draws appear closer to the event.'}</small>
  </nav>;
}

function TeamSheets({event,query,now,follow}:{event:Tournament;query:string;now:number;follow:(player:string,stop:Tournament)=>void}) {
  const match=matchedTeam(event,query);
  const [country,setCountry]=useState(match?.country??event.teams?.[0]?.country);
  const team=event.teams?.find(t=>t.country===country);
  if(!team)return null;
  const singles=upcomingTournaments(now).filter(t=>t.entries);
  const links=team.players.split(', ').flatMap(player=>singles.filter(t=>t.entries?.includes(player)).map(stop=>({player,stop})));
  return <details className="atlas-session atlas-teams" open={!!match}>
    <summary>Team sheets · {event.city}</summary>
    <label>Group stage
      <select aria-label="United Cup team" value={team.country} onChange={e=>setCountry(e.target.value)}>
        {event.teams?.map(t=><option key={t.country} value={t.country}>Group {t.group} · {t.country}</option>)}
      </select>
    </label>
    <p aria-live="polite">{team.players}</p>
    {links.length>0&&<section className="atlas-team-links" aria-label="Singles tournaments for this team">
      <small>Also entered in singles</small>
      {links.map(({player,stop})=><button key={player+stop.id} onClick={()=>follow(player,stop)}>
        <span>{player}</span> <span>{stop.city} <Icon name="arrow" size={13}/></span>
      </button>)}
    </section>}
    <a href={team.url} target="_blank" rel="noreferrer">{team.country} team page <Icon name="external" size={14}/></a>
    <small>Listed on 21 December 2026 · Entries can change.</small>
  </details>;
}

type PlanPractice=(id:string,request?:BookingProposal)=>void;

function PracticePlan({now,originId,surface,onPlan,onCompare,onHub}:{
  onHub:LocalActions['onHub'];
  now:number;originId:string;surface:Tournament['surface'];onPlan:PlanPractice;onCompare:(choice:BookingChoice,proposal?:BookingProposal)=>void;
}){
  const [stamp,setStamp]=useState<number>();
  const [time,setTime]=useState('');
  const [draft,setDraft]=useState<MessageKind>('play');
  const origin=origins.find(o=>o.id===originId);
  const venue=origin&&rankBookings(origin,draft==='coaching'?'lessons':'all')[0];
  if(!venue)return null;
  const week=localWeek(now);
  const day=week.find(d=>d.stamp===stamp)??week[1];
  const practice=surface==='Grass'?'I’d like to practise serving wide and following up with a volley.'
    :surface==='Clay'?'I’d like to work on switching from crosscourt rallies to shots down the line.'
    :'I’d like to practise body serves, wide serves and deep returns.';
  const proposal={stamp:day.stamp,draft,practice,time:time||undefined};
  const invalid=!!time&&!localHour(day.stamp,time,now);
  const prepared=stamp!==undefined||time!==''||draft!=='play'?proposal:undefined;
  return <>
    <div className="atlas-practice-plan">
      <label>London practice date
        <select value={day.stamp} onChange={e=>setStamp(Number(e.target.value))}>
          {week.map(d=><option key={d.stamp} value={d.stamp}>{d.day} {d.number}</option>)}
        </select>
      </label>
      <label>Start in London
        <input type="time" aria-label="Proposed London start" aria-invalid={invalid} value={time} onChange={e=>setTime(e.target.value)}/>
      </label>
      <small>{invalid?'Pick a future hour on this date. Drills will keep the date only.':'Time is optional. Check the proposed hour with the operator.'}</small>
      <label className="atlas-recipient">Write to
        <select value={draft} onChange={e=>setDraft(e.target.value as MessageKind)}>
          <option value="play">Player</option>
          <option value="coaching">Coach</option>
          <option value="gear">Stringer</option>
        </select>
      </label>
      <button className="primary-button" disabled={invalid} onClick={()=>onPlan(venue.id,proposal)}>
        Draft for {venue.name} <Icon name="arrow" size={15}/>
      </button>
      <button className="text-button" disabled={invalid} onClick={()=>onCompare(draft==='coaching'?'lessons':'all',proposal)}>
        Compare courts for this session <Icon name="arrow" size={15}/>
      </button>
      <small>Finish a drill to add a practice goal to your plan.</small>
      <div className="atlas-court-actions">
        {surface==='Clay'&&<button className="text-button" onClick={()=>onHub('change',originId,undefined,proposal)}><Icon name="court" size={16}/> Crosscourt to line</button>}
        {surface==='Grass'&&<button className="text-button" onClick={()=>onHub('volley',originId,undefined,proposal)}><Icon name="court" size={16}/> Serve &amp; volley</button>}
        <button className="text-button" onClick={()=>onHub('mini',originId)}><Icon name="ball" size={16}/> Play mini tennis here</button>
        <button className="text-button" onClick={()=>onHub('serve',originId,undefined,proposal)}><Icon name="court" size={16}/> Six-serve challenge</button>
        <button className="text-button" onClick={()=>onHub('return',originId,undefined,proposal)}><Icon name="court" size={16}/> Six-return challenge</button>
        <button className="text-button" onClick={()=>onHub('plus',originId,undefined,proposal)}><Icon name="ball" size={16}/> Serve + 1</button>
        <button className="text-button" onClick={()=>onHub('receive',originId,undefined,proposal)}><Icon name="ball" size={16}/> Return + 1</button>
      </div>
    </div>
    <CourtConnections originId={originId} onHub={onHub} onPlan={invalid?undefined:id=>onPlan(id,prepared)}/>
    <small>Compare venues by distance</small>
    <div className="atlas-filters" role="group" aria-label="Compare public courts near Islington">
      {(Object.keys(bookingChoices) as BookingChoice[]).map(key=>
        <button key={key} disabled={invalid} onClick={()=>onCompare(key,prepared)}>{key==='all'?'Find a court':bookingChoices[key]} <Icon name="arrow" size={13}/></button>)}
    </div>
  </>;
}

function EventDetails({event,events,tourQuery,onMap,onPlayer,onSelect,now,onClub,onIndoor,comparison,onChange,onHub,onCompare,onPlan,saved,onSave,onSaveStops,saveError}:{tourQuery:string;onMap:()=>void;onPlayer:(player:string)=>void;onPlan:PlanPractice;comparison:BookingComparison;onChange:(c:BookingComparison)=>void;onHub:LocalActions['onHub'];saved:string[];onSave:()=>void;onSaveStops:(ids:string[])=>void;saveError:boolean;event:Tournament;events:Tournament[];onSelect:(event:Tournament,step?:HTMLButtonElement)=>void;now:number;onClub:(id:IconicClubId)=>void;onIndoor:()=>void;onCompare:(choice:BookingChoice,proposal?:BookingProposal)=>void}) {
  const player=matchedEntry(event,tourQuery);
  const stops=player?searchTournaments(events,player):[];
  const allSaved=stops.every(t=>saved.includes(t.id));
  const isSaved=saved.includes(event.id);
  const calendar = tournamentCalendar(event);
  const region=tournamentRegion(event);
  const pair=tourPair(event);
  const partner=pair?upcomingTournaments(now).find(t=>t.id!==event.id&&t.year===event.year&&tourPair(t)===pair):undefined;
  const bothSaved=partner&&isSaved&&saved.includes(partner.id);
  const artwork=pairedCourt(event)??(
    event.city==='Buenos Aires'?'buenos-aires':event.city==='Rio de Janeiro'?'rio':
    event.city==='Hong Kong'?'hong-kong':['Montpellier','Frisco','Umag','Doha','Rotterdam','Perth','Sydney','Brisbane','Melbourne','Hobart','Adelaide','Auckland','Canberra'].includes(event.city)?event.city.toLowerCase():event.city==='Båstad'?'bastad':event.city==='Gstaad'?'gstaad':event.city==='Kitzbühel'?'kitzbuhel':region==='africa'?event.city.toLowerCase():event.city==='Strasbourg'?'alsace':event.city==='Rouen'?'rouen':
    ['Berlin','Bad Homburg'].includes(event.city)?'kurpark':event.city==='Mérida'?'merida':event.country==='Japan'?'japan':tourStop(event)==='Florida'?'florida':region==='europe'&&event.surface==='Clay'?'gallery':event.surface==='Grass'&&event.country!=='UK'?'summer':event.indoor?'indoor':event.country==='Canada'||event.country==='Mexico'?event.country.toLowerCase()
    :region==='asia'||region==='gulf'||region==='south'?region:undefined);
  const surface=event.id==='charleston-2027'?'green-clay':event.surface.toLowerCase();
  const nearby = events.filter(t=>tourStop(t)===tourStop(event));
  const parallel=event.teams?events.find(t=>t.teams&&t.id!==event.id):event.start&&event.end?events.find(t=>t.id!==event.id&&t.start===event.start&&t.end===event.end&&t.surface===event.surface&&tourStop(t)!==tourStop(event)):undefined;
  const directions = 'https://www.google.com/maps/dir/?api=1&travelmode=transit&destination='+
    encodeURIComponent([event.venue,event.city,event.country].join(', '));
  // Follow the visible diary, including month, player and Saved selections.
  const index=events.indexOf(event);
  function diaryStep(direction:-1|1){
    if(events.length<2)return null;
    const stop=events[(index+direction+events.length)%events.length];
    const label=`${direction<0?'Previous':'Next'} tournament, ${stop.name}`;
    return <button className="atlas-event-step" aria-label={label} title={label} onClick={e=>onSelect(stop,e.currentTarget)}>
      <Icon name={direction<0?'back':'arrow'} size={16}/>
    </button>;
  }
  return <article className="atlas-event-detail" aria-label="Selected tournament">
    <div className="atlas-event-tools">
      <div className="atlas-event-browse" role="group" aria-label="Browse tournament diary">
        {diaryStep(-1)}
        <button className="atlas-find-event" aria-label={`Show ${event.name} in the event diary`} onClick={e=>{
          const row=e.currentTarget.closest('dialog')?.querySelector<HTMLButtonElement>('.atlas-event-list button[aria-pressed=true]');
          row?.focus({preventScroll:true});
          row?.scrollIntoView({block:'center'});
        }}>Diary {events.length>1&&<span>{index+1} / {events.length}</span>}</button>
        {diaryStep(1)}
      </div>
      <button className="atlas-star" aria-pressed={isSaved} aria-label={`Save ${event.name} to my diary`} onClick={onSave}>
        <Icon name="bookmark" size={16}/>{isSaved?'Saved':'Save'}
      </button>
    </div>
    {nearby.length>1&&<div className="atlas-filters atlas-stop-options" role="group" aria-label={tourStop(event)+' tournaments'}>
      {nearby.map(t=><button key={t.id} aria-pressed={t.id===event.id} onClick={()=>onSelect(t)}>{t.city==='Kitzbühel'||t.city==='Båstad'?t.city+' · '+t.category:t.city==='Paris'?t.name:['Doha','Dubai','Beijing','Tokyo','Hong Kong'].includes(t.city)?t.category:t.clubId==='wimbledon'?'Wimbledon':t.clubId==='queens'?'Queen’s':tourNames[t.city]??t.city}</button>)}
    </div>}
    {saveError&&<small role="status">Saved choices will only last until you close the atlas.</small>}
    <h3 tabIndex={-1} aria-live="polite">{event.name}</h3>
    <p className="atlas-event-venue">
      <span><span className={`atlas-surface ${event.surface.toLowerCase()}`}><span/>{event.category==='Grass season'?'British grass season':`${event.indoor?'Indoor '+event.surface.toLowerCase():surface==='green-clay'?'Green clay':event.surface} · ${event.category}`}</span><br/>{event.venue}<br/>{event.city}, {event.country}</span>
      <button className="atlas-to-map" onClick={onMap}><Icon name="pin" size={16}/> Tour map</button>
    </p>
    <div className="atlas-tour-clock" aria-label="Current local times">
      <Icon name="clock" size={16}/>
      {(event.country==='UK'?['London']:['London',event.city]).map(city=><span key={city}>{tourNames[city]??city} <strong>{tourClock(city,now)}</strong></span>)}
    </div>
    <div className="atlas-match-date">
      <div>
        <p className="atlas-event-dates">{tournamentDates(event)}</p>
        <span className={`atlas-status ${event.status}`}>{tournamentStatus(event,now)}</span>
      </div>
      <img width="480" height="320" src={`/tour-${artwork??surface}.webp`} alt=""/>
    </div>
    <p>{event.dateNote}</p>
    <a className="primary-button" href={event.url} target="_blank" rel="noreferrer">Official tournament <Icon name="external" size={16}/></a>
    <DrawLinks event={event}/>
    {event.entries&&<details key={'entries-'+event.id} className="atlas-session atlas-entries" open={!!player}>
      <summary>Selected singles entries</summary>
      <label>Show this player in the diary
        <select value={player??''} onChange={e=>onPlayer(e.target.value)}>
          <option value="">All players</option>
          {event.entries.map(name=><option key={name}>{name}</option>)}
        </select>
      </label>
      {player&&<div className="atlas-filters" aria-label="Matching tour stops">
        {stops.map(t=><button key={t.id} aria-pressed={t.id===event.id} onClick={()=>onSelect(t)}>{t.city}</button>)}
      </div>}
      {stops.length>1&&<button className="text-button" disabled={allSaved} onClick={()=>onSaveStops(stops.map(t=>t.id))}>
        <Icon name="bookmark" size={15}/> {allSaved?`All ${stops.length} stops saved`:`Save all ${stops.length} stops to my diary`}
      </button>}
      <small>Selected entries only. Check the tournament site for updates and match times.</small>
    </details>}
    {event.teams&&<TeamSheets key={'teams-'+event.id+tourQuery} event={event} query={tourQuery} now={now}
      follow={(name,stop)=>{onPlayer(name);onSelect(stop);}}/>}
    <SessionTime key={event.id} event={event} now={now}/>
    {partner&&<div className="atlas-double">
      <button onClick={()=>onSelect(partner)}>
        <img width="60" height="40" src={`/tour-${pairedCourt(partner)}.webp`} alt=""/>
        <span><small>{pair}</small>{iconicClubs.find(club=>club.id===partner.clubId)?.name??tourNames[partner.city]??partner.city}</span><Icon name="arrow" size={14}/>
      </button>
      <button className="atlas-star" disabled={bothSaved} onClick={()=>onSaveStops([event.id,partner.id])}>
        <Icon name="bookmark" size={15}/>{bothSaved?'Both saved':'Save both'}
      </button>
    </div>}
    {parallel&&parallel!==partner&&<button className="text-button atlas-parallel" onClick={()=>onSelect(parallel)}>
      {event.teams?'United Cup':'Same dates'} in {tourNames[parallel.city]??parallel.city} <Icon name="arrow" size={15}/>
    </button>}
    {calendar&&<div className="atlas-calendar-download"><a className="text-button" href={`data:text/calendar;charset=utf-8,${encodeURIComponent(calendar)}`} download={`${event.id}.ics`}>Download calendar (.ics) <Icon name="arrow" size={16}/></a><small>All-day tournament dates · saved copy, not a live subscription.</small></div>}
    {event.clubId&&<button className="text-button" onClick={()=>{if(event.clubId)onClub(event.clubId);}}>Explore the club miniature <Icon name="arrow" size={16}/></button>}
    {event.indoor&&<button className="text-button" onClick={onIndoor}><Icon name="court" size={16}/> Play indoors in Islington <Icon name="arrow" size={16}/></button>}
    <details key={'practice-'+event.id} className="atlas-session atlas-practice">
      <summary>Practise locally</summary>
      <p>{event.surface==='Clay'?'Try Crosscourt to line. Return deep across court, then send the next ball down the line from the same side.'
        :event.surface==='Grass'?'Serve wide, follow the ball in and try to finish with a volley.'
        :'Alternate serves to the body and out wide. Have your partner aim each return deep down the middle.'}</p>
      <label>Starting court
        <select className="tennis-choice" value={comparison.originId} onChange={e=>onChange({...comparison,originId:e.target.value,previewId:undefined})}>
          {origins.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
      </label>
      <PracticePlan onHub={onHub} now={now} originId={comparison.originId} surface={event.surface} onPlan={onPlan} onCompare={onCompare}/>
    </details>
    <div className="atlas-event-links">
      <a className="atlas-source" href={directions} target="_blank" rel="noreferrer">Directions <Icon name="external" size={13}/></a>
      {event.source!==event.url&&<a className="atlas-source" href={event.source} target="_blank" rel="noreferrer">Date source <Icon name="external" size={13}/></a>}
    </div>
  </article>;
}

export function TennisAtlas({plan,forecast,initialVenueId,initialComparison,onPreview,onBooking,onHub,now,viewSettings,onViewSettings,onClose,onHome,night,motionRunning,weather,windMph,naturalTime=false,onNight,onMotion,lightingTime,onLightingTime}:LocalActions & {initialComparison?:BookingComparison;onPreview:(id:string,comparison:BookingComparison)=>void;now:number;viewSettings:ViewSettings;onViewSettings:(settings:ViewSettings)=>void;onClose:()=>void;onHome:()=>void;naturalTime?:boolean;lightingTime:number|null;onLightingTime:(time:number|null)=>void;night:boolean;motionRunning:boolean;weather:WeatherSceneKind;windMph?:number;onNight:()=>void;onMotion:()=>void}) {
  const dialogRef=useRef<HTMLDialogElement>(null), contentRef=useRef<HTMLDivElement>(null);
  const [view,setView]=useState<AtlasView>(initialVenueId?'local':'london'),[clubId,setClubId]=useState<IconicClubId>('wimbledon');
  const [courtOpened,setCourtOpened]=useState(false);
  const [parkId,setParkId]=useState(parkGuide(initialVenueId)?.id??parkGuides[0].id);
  const [localView,setLocalView]=useState<'parks'|'courts'|'distance'>(initialComparison?'distance':parkGuide(initialVenueId)?'parks':
    initialVenueId&&!bookableVenues.some(v=>v.id===initialVenueId)?'distance':'courts');
  const [comparison,setComparison]=useState<BookingComparison>(initialComparison??{
    originId:initialVenueId||plan.venueId||'highbury-fields',choice:'all',
  });
  const [proposal,setProposal]=useState<BookingProposal>();
  const park=localView==='parks'?parkGuide(parkId):undefined;
  // Keep one Better snapshot while moving between the comparison and the planner.
  const range=localWindow(plan.period,now);
  const times=useCourtAvailability(view==='local'&&!park,range.start,range.end,now);
  const [world,setWorld]=useState(false);
  const [tourQuery,setTourQuery]=useState('');
  const [month,setMonth]=useState('');
  const [filter,setFilter]=useState<TournamentFilter|'saved'>('all');
  const calendar=useRef<HTMLElement>(null);
  // Each region reserves different amounts of room for the city labels.
  // Let tall maps scroll to their bottom edge before they stick beside the details.
  useEffect(()=>{
    const map=contentRef.current?.querySelector<HTMLElement>('.atlas-london,.atlas-tour-map');
    if(!map)return;
    const resize=new ResizeObserver(([entry])=>map.style.setProperty('--atlas-map-height',entry.contentRect.height+'px'));
    resize.observe(map);
    return()=>resize.disconnect();
  },[view]);
  // Rotation can move the diary, club details or local planner off screen
  // when the columns stack. Court view manages its own scroll sheet.
  // Follow only the focused item the visitor was still looking at.
  useEffect(()=>{
    const content=contentRef.current;
    if(!content||view==='court')return;
    let width=content.offsetWidth,visible:Element|null=null;
    const visibility=new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting?entry.target:null;
    },{root:content});
    function track(event:FocusEvent){
      visibility.disconnect();
      visible=null;
      if(event.target instanceof Element)visibility.observe(event.target);
    }
    const resize=new ResizeObserver(()=>{
      if(width===content.offsetWidth)return;
      width=content.offsetWidth;
      if(!visible||visible!==document.activeElement||(window.visualViewport?.scale??1)!==1)return;
      const travel=visible.closest('.atlas-travel-tools');
      if(visible.closest('.atlas-calendar-heading')){
        // Keep the search and both filter rows together after rotation.
        // If the keyboard leaves less room, favour the focused control.
        calendar.current?.scrollIntoView({block:'start'});
        visible.scrollIntoView({block:'nearest'});
      }else if(travel){
        scrollClubTravel(travel);
      }else if(visible.matches('#atlas-week .local-week>summary,#atlas-week .week-days button')){
        visible.closest('#atlas-week')?.scrollIntoView({block:'start'});
        visible.scrollIntoView({block:'nearest'});
      }else if(visible.matches('#local-people')){
        visible.closest('section')?.scrollIntoView({block:'start'});
      }else if(visible.matches('.atlas-event-detail h3,.atlas-club-detail h3')){
        visible.closest('.atlas-event-detail,.atlas-club-detail')?.scrollIntoView({block:'start'});
        visible.scrollIntoView({block:'nearest'});
      }
      // Centring a visible city can push the map controls and nearby stops off screen.
      else visible.scrollIntoView({block:visible.matches('.atlas-city')?'nearest':'center'});
    });
    content.addEventListener('focusin',track);
    resize.observe(content);
    return()=>{content.removeEventListener('focusin',track);resize.disconnect();visibility.disconnect();};
  },[view]);
  // Filtering replaces the map and event above the diary. Keep the controls
  // at the same height while typing or changing the selection.
  const diaryTop=useRef<number|'start'|undefined>(undefined);
  function filterDiary(change:()=>void){
    diaryTop.current=calendar.current?.getBoundingClientRect().top;
    setWorld(false);
    change();
  }
  useLayoutEffect(()=>{
    if(diaryTop.current==='start')showDiaryFilters();
    else if(diaryTop.current!==undefined&&calendar.current&&contentRef.current){
      contentRef.current.scrollTop+=Math.round(calendar.current.getBoundingClientRect().top-diaryTop.current);
    }
    diaryTop.current=undefined;
  },[tourQuery,month,filter,view]);
  const [saved,setSaved]=useState<string[]>(()=>{
    try{return readTourFavourites(localStorage.getItem(tourKey));}catch{return [];}
  });
  const [saveError,setSaveError]=useState(false);
  // The first listed event is the preview until a visitor picks a destination.
  const [eventId,setEventId]=useState('');
  const upcoming=upcomingTournaments(now);
  const favourites=upcoming.filter(t=>saved.includes(t.id));
  const months=view==='season'?tourMonths(upcoming):[];
  const activeMonth=months.includes(month)?month:'';
  const events=filter==='saved'?favourites:filter==='all'?upcoming:upcomingTournaments(now,filter);
  function saveDiary(ids:string[]){
    setSaved(ids);
    try{localStorage.setItem(tourKey,JSON.stringify(ids));setSaveError(false);}catch{setSaveError(true);}
  }
  function toggleSaved(id:string){
    saveDiary(saved.includes(id)?saved.filter(item=>item!==id):[...saved,id]);
    if(filter!=='saved')return;
    // A month or search can leave just one visible stop in a longer saved diary.
    const visible=view==='season'?listed:favourites;
    if(visible.length===1){setEventId(id);setFilter('all');return;}
    // After removing a stop, read out its neighbour instead of leaving
    // focus on a Saved button that would now remove another tournament.
    if(view==='season'){
      const index=listed.findIndex(t=>t.id===id);
      if(index>=0)revealEvent((listed[index+1]??listed[index-1]).id);
    }
  }
  const inMonth=activeMonth?events.filter(t=>spansMonth(t,activeMonth)):events;
  const listed=view==='season'?searchTournaments(inMonth,tourQuery):[];
  const resultCount=`${listed.length} ${listed.length===1?'event':'events'}`;
  const resetEmpty=listed.length===0&&(!!activeMonth||!!tourQuery.trim()||filter!=='all');
  function showResults(){
    if(!resetEmpty)return focusFirstResult(calendar.current,'.atlas-event-list > button');
    // On short screens the empty message is below the filters. Keep the
    // zero count, Reset and the editable query together after Search.
    calendar.current?.querySelector<HTMLButtonElement>('.atlas-jump-events')?.focus({preventScroll:true});
    calendar.current?.scrollIntoView({block:'start'});
  }
  function resetDiary(){setTourQuery('');setMonth('');setFilter('all');}
  function resetDiaryFilters(){
    // Reset can disappear below the fold. Return to the controls after the diary reflows.
    diaryTop.current='start';
    setWorld(false);
    resetDiary();
  }
  function restoreTour(){resetDiary();browseMap();}
  const diary=listed.length?tournamentCalendar(listed):null;
  const selected=listed.find(t=>t.id===eventId)??listed[0];
  const club=iconicClubs.find(c=>c.id===clubId)??iconicClubs[0];
  const clubEvent=upcoming.find(t=>t.id===club.eventId);
  const clubDiary=clubEvent&&<>
    <button className="atlas-star atlas-club-diary" aria-pressed={saved.includes(clubEvent.id)}
      aria-label={`Save ${clubEvent.name} to my diary`} onClick={()=>toggleSaved(clubEvent.id)}>
      <Icon name="bookmark" size={16}/>{saved.includes(clubEvent.id)?'Saved to my diary':'Save to my diary'}
    </button>
    {saveError&&<small role="status">Saved choices will only last until you close the atlas.</small>}
    <DrawLinks event={clubEvent}/>
  </>;
  useEffect(()=>{
    const dialog=dialogRef.current,returnFocus=document.activeElement;
    dialog?.showModal();
    const preview=dialog?.querySelector<HTMLButtonElement>('.atlas-booking-map[data-return]');
    if(preview){
      preview.focus({preventScroll:true});
      preview.scrollIntoView({block:'center'});
    }else dialog?.querySelector<HTMLButtonElement>('.close-button')?.focus({preventScroll:true});
    return()=>{dialog?.close();if(returnFocus instanceof HTMLElement&&returnFocus.isConnected)returnFocus.focus({preventScroll:true});};
  },[]);
  function switchView(next:AtlasView,linkedEvent?:string){
    // Tapping On tour again returns to the selected destination, which
    // can sit below the fold when the phone is turned sideways.
    if(next==='season'&&view==='season'&&selected){browseMap();return;}
    if(next==='court')setCourtOpened(true);
    setWorld(false);
    setView(next);
    contentRef.current?.scrollTo({top:0});
    dialogRef.current?.querySelector<HTMLButtonElement>(`[data-view="${next}"]`)?.focus({preventScroll:true});
    // Keep the tool row visible on first visit. On return, bring a chosen
    // city into view on short screens without taking focus from the menu.
    if(linkedEvent)revealEvent(linkedEvent);
    else if(next==='season'&&eventId)requestAnimationFrame(()=>{
      contentRef.current?.querySelector('.atlas-city[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
    });
  }
  function showIndoor(){setProposal(undefined);plan.visit('islington-tennis-centre');setLocalView('courts');switchView('local');}
  function pickBooking(id:string,start?:CourtStart,request?:BookingProposal){
    // A listed slot has its own duration and setting. Keep it out of the tentative one-hour planner.
    setProposal(start?undefined:request);
    const destination=parkGuide(id);
    if(destination){setParkId(destination.id);setLocalView('parks');}
    else {
      if(start)plan.choose(id,start,now,request?.practice);
      else plan.visit(id);
      setLocalView('courts');
    }
    contentRef.current?.scrollTo({top:0});
    requestAnimationFrame(()=>{
      const content=contentRef.current;
      if(start&&request?.draft){
        const draft=content?.querySelector<HTMLDetailsElement>(`.live-times .court-message[data-kind="${request.draft}"]`);
        if(draft){
          draft.open=true;
          draft.querySelector('summary')?.focus({preventScroll:true});
          draft.scrollIntoView({block:'center'});
          return;
        }
      }
      if(!start&&request){
        const week=content?.querySelector<HTMLDetailsElement>('.local-week');
        if(week){
          week.open=true;
          // Park drafts follow the planner. Better also has separate drafts for listed times.
          const drafts=destination?content?.querySelector('.atlas-parks'):week;
          const draft=request.draft?drafts?.querySelector<HTMLDetailsElement>(`.court-message[data-kind="${request.draft}"]`):null;
          const target=draft??week;
          target.open=true;
          target.querySelector('summary')?.focus({preventScroll:true});
          target.scrollIntoView({block:'center'});
          return;
        }
      }
      const select=start&&content?.querySelector<HTMLSelectElement>('.live-times select');
      if(select)select.focus();
      else content?.querySelector<HTMLSelectElement>('.atlas-local>section>.tennis-choice')?.focus({preventScroll:true});
    });
  }
  function selectLondonClub(id:IconicClubId){
    setClubId(id);
    // A pinned map stays usable even at the end of the previous club's details.
    const content=contentRef.current;
    const detail=content?.querySelector('.atlas-club-detail');
    if(content&&detail&&detail.getBoundingClientRect().top<content.getBoundingClientRect().top)content.scrollTop=0;
  }
  function showClubTravel(id:IconicClubId){
    setClubId(id);
    // The two tournament summaries have different heights. Wait for the
    // new club to render before lining up its station and access links.
    requestAnimationFrame(()=>{
      const tools=contentRef.current?.querySelector('.atlas-travel-tools');
      if(!tools)return;
      tools.querySelector<HTMLButtonElement>('button[aria-pressed=true]')?.focus({preventScroll:true});
      scrollClubTravel(tools);
    });
  }
  function showClub(id:IconicClubId){setClubId(id);switchView('court');}
  function showEvent(id:string){
    const event=upcoming.find(t=>t.id===id);
    if(!event)return;
    // Coming back from a club, clear only choices that would hide its event.
    if(!events.includes(event))setFilter('all');
    if(month&&!spansMonth(event,month))setMonth('');
    if(tourQuery&&!searchTournaments([event],tourQuery).length)setTourQuery('');
    switchView('season',id);
  }
  function browseMap(stop?:Tournament|'world'){
    // A region opens its map. Only a city or diary entry should take the
    // visitor past the map to the event details on a phone.
    setWorld(stop==='world');
    if(stop&&stop!=='world')setEventId(stop.id);
    requestAnimationFrame(()=>{
      const content=contentRef.current;
      const marker=content?.querySelector<HTMLButtonElement>('.atlas-city[aria-pressed=true]');
      if(!content||!marker)return;
      content.scrollTop=0;
      marker.focus({preventScroll:true});
      marker.scrollIntoView({block:'nearest'});
    });
  }
  function chooseEvent(event:Tournament,step?:HTMLButtonElement){
    // A linked stop may be outside the current player, month or session list.
    const pair=tourPair(event);
    if(!listed.includes(event)&&pair){
      setMonth('');
      setFilter(event.clubId?'london':pair==='Sunshine Double'?'sunshine':'usa');
      setTourQuery(pair==='US clay week'?pair:'');
    }
    // Reopening the same diary entry from Whole world should reveal its city too.
    setWorld(false);
    revealEvent(event.id,step);
  }
  function revealEvent(id:string,step?:HTMLButtonElement){
    setEventId(id);
    // On phones the new details start below the map. Measure after the region changes.
    requestAnimationFrame(()=>{
      const content=contentRef.current;
      const detail=content?.querySelector<HTMLElement>('.atlas-event-detail');
      const heading=detail?.querySelector('h3');
      if(!content||!detail||!heading)return;
      // Preserve the arrow for repeated keyboard steps. Other entries still focus the title.
      (step?.isConnected?step:heading).focus({preventScroll:true});
      // A group of stops can wrap over several lines. Keep as many as
      // possible above the title without clipping the focused heading.
      const bounds=content.getBoundingClientRect();
      const clearance=bounds.height<=230?2:8;
      const top=Math.max(detail.getBoundingClientRect().top-bounds.top,heading.getBoundingClientRect().bottom+clearance-bounds.bottom);
      content.scrollBy({top,
        behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    });
  }
  return <dialog ref={dialogRef} className={`tennis-atlas${view==='court'?' is-court-view':''}`} aria-labelledby="atlas-heading" onCancel={onClose} onKeyDown={e=>e.stopPropagation()} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
    <header className="atlas-header">
      <h2 id="atlas-heading">Tennis atlas</h2>
      <nav className="atlas-view-options" aria-label="Atlas view">
        {([['london','landmark','London icons'],['court','court','Court view'],['season','atlas','On tour'],['local','people','Play locally']] as const).map(([id,icon,name])=>
          <button key={id} data-view={id} aria-pressed={view===id} onClick={()=>switchView(id)}>
            <Icon name={icon} size={16}/>{name}
            {id==='season'&&<span>{upcoming.length}</span>}
          </button>)}
      </nav>
      <button className="atlas-return" onClick={onHome}><Icon name="back" size={16}/> Islington</button>
      <CloseButton label="Close tennis atlas" onClick={onClose} className="icon-button"/>
    </header>
    <div className="atlas-content" ref={contentRef}>
      {courtOpened&&<div className="atlas-court-container" hidden={view!=='court'}><Suspense fallback={<p role="status" className="atlas-court-loading">Opening the courts…</p>}><IconicCourtView onIndoor={showIndoor} naturalTime={naturalTime} viewSettings={viewSettings} onViewSettings={onViewSettings} active={view==='court'} clubId={clubId} onEvent={showEvent} lightingTime={lightingTime} onLightingTime={onLightingTime} event={clubEvent} diaryAction={view==='court'?clubDiary:null} night={night} motionRunning={motionRunning} weather={weather} windMph={windMph} onNight={onNight} onMotion={onMotion} onSwitch={setClubId}/></Suspense></div>}
      {view==='court'?null:view==='local'?<>
        <div className="atlas-local-switch" role="group" aria-label="Where to play">
          <button aria-pressed={localView==='courts'} onClick={()=>{setProposal(undefined);setLocalView('courts');}}>Islington</button>
          <button aria-pressed={localView==='parks'} onClick={()=>{setProposal(undefined);setLocalView('parks');}}>Nearby parks <span>{parkGuides.length}</span></button>
          <button aria-pressed={localView==='distance'} onClick={()=>setLocalView('distance')}>Compare</button>
        </div>
        {localView==='distance'?<NearbyBookings plan={plan} onHub={onHub} onPreview={onPreview} comparison={comparison} onChange={setComparison} times={times} forecast={forecast} onPick={pickBooking}/>
          :park?<NearbyParks proposal={proposal} now={now} park={park} choose={setParkId} onHub={onHub}/>
          :<AtlasLocal proposal={proposal} times={times} forecast={forecast} night={night} plan={plan} now={now} onHub={onHub} onBooking={onBooking}/>}
      </>:view==='london'?<>
        <div className="atlas-feature"><LondonMap clubId={clubId} onClub={selectLondonClub} onExplore={id=>{setClubId(id);switchView('court');}} onHome={onHome}/><article className="atlas-club-detail" key={clubId}>
          <div className="atlas-club-intro">
            <span className="atlas-eyebrow">LONDON ICON / {club.id==='wimbledon'?'01':'02'}</span>
            <button onClick={()=>showClubTravel(clubId)} aria-controls="atlas-club-travel">Travel &amp; access <Icon name="arrow" size={15} style={{rotate:'90deg'}}/></button>
          </div>
          <h3 id="atlas-london-club" tabIndex={-1}>{club.name}</h3><p className="atlas-event-venue">{club.area}</p>
          <button className="atlas-explore-courts" onClick={()=>switchView('court')}><Icon name="court" size={18}/> Explore courts in 3D <Icon name="arrow" size={17}/></button>
          <p>{club.description}</p>
          {clubEvent&&<button className="atlas-next-event" onClick={()=>showEvent(clubEvent.id)}><span>Next on the calendar</span><strong>{tournamentDates(clubEvent)}</strong><span>{clubEvent.status==='provisional'?'Provisional dates':'The Championships'} <Icon name="arrow" size={16}/></span></button>}
          {clubDiary}
          <div className="atlas-travel-tools" id="atlas-club-travel">
            <div role="group" aria-label="Travel and access by club">
              {iconicClubs.map(c=><button key={c.id} aria-pressed={clubId===c.id} onClick={()=>showClubTravel(c.id)}>{c.id==='queens'?'Queen’s':c.name}</button>)}
            </div>
            <button onClick={showClubDetails} aria-controls="atlas-london-club">Details <Icon name="arrow" size={15} style={{rotate:'-90deg'}}/></button>
          </div>
          <a className="atlas-court-station" href={club.station.source} target="_blank" rel="noreferrer"><Icon name="train" size={19}/><span><strong>{club.station.name}</strong><small>{club.station.lines} · {club.station.walk}</small><small>{club.station.note}</small></span><Icon name="external" size={13}/></a>
          <p className="atlas-access">{club.access}</p>
          <a className="primary-button" href={club.url} target="_blank" rel="noreferrer">{club.linkLabel} <Icon name="external" size={16}/></a>
          <a className="atlas-source" href={club.source} target="_blank" rel="noreferrer">Visitor & location information <Icon name="external" size={13}/></a>
        </article></div>
        <div className="atlas-season-invite"><div><span className="atlas-eyebrow">FOLLOW THE SEASON</span><h3>From our courts to the world stage.</h3><p>Follow the tour from the Australian and New Zealand summer to the grass courts of London.</p></div><button className="atlas-round-link" onClick={()=>switchView('season')} aria-label="Explore upcoming tournaments"><Icon name="arrow" size={24}/></button></div>
      </>:<>
        <div className="atlas-feature">
          <TourMap events={listed} selected={selected} world={world} onSelect={chooseEvent} onBrowse={browseMap} onHome={onHome}/>
          {selected
            ? <EventDetails tourQuery={tourQuery} onMap={()=>browseMap()} onPlayer={name=>{setEventId(selected.id);setFilter('all');setMonth('');setTourQuery(name);}} saved={saved}
                onSaveStops={ids=>saveDiary([...new Set([...saved,...ids])])} onSave={()=>toggleSaved(selected.id)} saveError={saveError}
                events={listed} onSelect={chooseEvent} event={selected} now={now} onClub={showClub}
                comparison={comparison} onChange={setComparison} onHub={onHub}
                onPlan={(id,request)=>{switchView('local');pickBooking(id,undefined,request);}}
                onIndoor={showIndoor} onCompare={(choice,proposal=comparison.proposal)=>{setComparison({...comparison,choice,proposal,previewId:undefined});setLocalView('distance');switchView('local');}}/>
            : <div className="atlas-empty">
                {(activeMonth||tourQuery.trim())?<>
                  <h3>No tournaments found</h3>
                  <button className="primary-button" onClick={restoreTour}>Clear filters <Icon name="arrow" size={16}/></button>
                </>:filter==='saved'?<>
                  <h3>Your tennis diary</h3>
                  <p>Save tournaments to build a calendar in this browser.</p>
                  <button className="primary-button" onClick={restoreTour}>Browse all events <Icon name="arrow" size={16}/></button>
                </>:<>
                  <h3>More tennis to come.</h3>
                  <p>No upcoming dates in this selection. Check the LTA calendar for the latest announcements.</p>
                  <a href={LTA_CALENDAR} target="_blank" rel="noreferrer">Explore the LTA calendar <Icon name="external" size={12}/></a>
                </>}
              </div>}
        </div>
        <nav className="atlas-scores" aria-label="Tour schedules and scores">
          <span className="atlas-eyebrow">FOLLOW THE TOUR</span>
          <a href="https://www.tennistv.com/live-schedule" target="_blank" rel="noreferrer">ATP order of play <Icon name="external" size={14}/></a>
          <a href="https://www.wtatennis.com/scores/" target="_blank" rel="noreferrer">WTA scores <Icon name="external" size={14}/></a>
        </nav>
        <section ref={calendar} className="atlas-calendar" aria-label="Upcoming tournament calendar"><div className="atlas-calendar-heading"><div><span className="atlas-eyebrow">THE TENNIS DIARY</span><h3 id="atlas-diary" tabIndex={-1}>Tournament dates</h3></div>
          <button className="atlas-jump-events" disabled={!listed.length&&!resetEmpty} aria-label={resetEmpty?'0 events · Reset filters':`Show ${resultCount}`} onClick={()=>{
            if(resetEmpty){resetDiaryFilters();return;}
            showResults();
          }}>{resultCount} {resetEmpty?'· Reset':<Icon name="arrow" size={15} style={{rotate:'90deg'}}/>}</button>
          <select className="tennis-choice atlas-month" aria-label="Tournament month" value={activeMonth} onChange={e=>filterDiary(()=>setMonth(e.target.value))}>
            <option value="">All months</option>
            {months.map(m=><option key={m} value={m}>{new Date(m+'-01T12:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'})}</option>)}
          </select>
          <DirectorySearch id="atlas-search" className="atlas-search" label="Search tournament dates" placeholder="Event, city or player" value={tourQuery} onChange={q=>filterDiary(()=>setTourQuery(q))} onSearch={showResults}/>
          <div className="atlas-filters" aria-label="Tournament filters">
            <select className="tennis-choice atlas-region" aria-label="Tournament region" value={filter!=='saved'&&regions.includes(filter)?filter:''}
              onChange={e=>filterDiary(()=>setFilter(regions.find(r=>r===e.target.value)??'all'))}>
              <option value="">By region</option>
              {regions.map(r=><option key={r} value={r}>{filters[r]}</option>)}
            </select>
            {(Object.keys(filters) as (keyof typeof filters)[]).filter(f=>f==='saved'||!regions.includes(f)).map(f=><button key={f} aria-pressed={filter===f} onClick={()=>{if(f!==filter)filterDiary(()=>setFilter(f));}}>
              {filters[f]}{f==='saved'&&` (${favourites.length})`}
            </button>)}
          </div></div>
          {(tourQuery.trim()||activeMonth||filter!=='all'&&events.length>0)&&<p role="status" className="atlas-search-count">{listed.length
            ? `${listed.length} of ${events.length} events · ${filters[filter]}`
            : 'No matches. Try another name or clear your filters.'}
            {!resetEmpty&&<button onClick={resetDiaryFilters}>Reset</button>}
          </p>}
          <div className="atlas-event-list">{listed.map((event,i)=>{
            const team=matchedTeam(event,tourQuery);
            const next=filter==='sessions'?nextTourSession(event,now):undefined;
            return <button key={event.id} aria-pressed={selected?.id===event.id} onClick={()=>chooseEvent(event)}><span className={`atlas-event-index ${event.surface.toLowerCase()}`}>{String(i+1).padStart(2,'0')}</span><span className="atlas-event-copy"><strong>{saved.includes(event.id)&&<Icon name="bookmark" size={15}/>}{event.name}</strong><span>{event.city} · {team?team.country+' · Group '+team.group:matchedEntry(event,tourQuery)??event.category}</span></span><span className="atlas-event-when">{tournamentDates(event)}<span>{next?'London time · '+sessionInLondon(event,next.date,next.time):tournamentStatus(event,now)}</span></span><Icon name="arrow" size={17}/></button>;
          })}</div>
          {!events.length&&!activeMonth&&!tourQuery.trim()&&<p role="status">{filter==='saved'?'No upcoming events saved. Choose All events, open a tournament and select Save.':'No upcoming events in this selection.'}</p>}
          {listed.length>0&&<div className="atlas-diary-actions">
            {diary&&<a className="text-button atlas-save-diary" href={`data:text/calendar;charset=utf-8,${encodeURIComponent(diary)}`} download={`tennis-${filter}.ics`}>Save confirmed events in this list (.ics) <Icon name="arrow" size={16}/></a>}
            <button className="atlas-back-to-filters" aria-label="Back to filters" onClick={showDiaryFilters}>Filters <Icon name="arrow" size={15} style={{rotate:'-90deg'}}/></button>
          </div>}
          <p className="atlas-calendar-note">Saved events stay in this browser. Dates checked {ATLAS_CHECKED}. Events stay listed through the final day in the host city. Downloads are saved copies. Check the official sites for changes.</p>
        </section>
      </>}
      {view!=='court'&&<footer className="atlas-lta"><div><span className="atlas-eyebrow">MORE TENNIS WITH THE LTA</span><p>Discover ways to play, improve your game and follow the British tennis season.</p></div><div><a href="https://www.lta.org.uk/play/" target="_blank" rel="noreferrer">Explore the LTA <Icon name="external" size={15}/></a><a href={LTA_CALENDAR} target="_blank" rel="noreferrer">Full tournament calendar <Icon name="external" size={15}/></a><span>Independent guide · not affiliated with the LTA</span></div></footer>}
    </div>
  </dialog>;
}
