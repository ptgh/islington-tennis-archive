import { CourtConnections } from './CourtConnections';
import { useState } from 'react';
import type { CourtPlan } from './useCourtPlan';
import type { CourtAvailability } from './useCourtAvailability';
import type { CourtStart } from '../data/courtInvites';
import { LIVE_TIME_VENUES } from '../data/freeCourts';
import { nextParkRelease, parkGuide } from '../data/parkGuides';
import { parkReleaseCalendar } from '../data/tournamentCalendar';
import { forecastAtStart, type CourtForecast } from '../data/weather';
import { londonPreviewTime } from '../data/lightingTime';
import { localHour, localWeek, weeklyLinks } from '../data/localWeek';
import { bookableVenues } from '../data/venues';
import type { LocalActions } from './AtlasLocal';
import { bookingDistance as distance, bookingChoices, bookingShortcuts, byListedStart, nearestStringer, listedStarts, origins, rankBookings, type BookingChoice, type BookingProposal, type BookingComparison } from '../data/nearbyBookings';
import { boroughGeography, overviewBounds } from '../scene/boroughGeometry';
import { Icon } from './Icon';

const {minX,minZ,maxX,maxZ}=overviewBounds;
const boundary=boroughGeography.boundary.map(([x,z])=>x+','+z).join(' ');
function position({x,z}:{x:number;z:number}){
  return {left:100*(x-minX)/(maxX-minX)+'%',top:100*(z-minZ)/(maxZ-minZ)+'%'};
}

type PickVenue=(id:string,start?:CourtStart,proposal?:BookingProposal)=>void;

function BookingLinks({id,choice,stamp,onHub,onPreview,returnHere,showStringer}:{
  showStringer:boolean;
  id:string;choice:BookingChoice;stamp?:number;onHub:LocalActions['onHub'];onPreview:()=>void;returnHere:boolean;
}){
  const links=bookingShortcuts(id,choice,stamp);
  if(!links)return null;
  const {courts}=links;
  const venue=showStringer&&origins.find(site=>site.id===id);
  const shop=venue&&nearestStringer(venue);
  const services=[links.service];
  if(choice==='all')for(const key of ['social','lessons','hire'] as const){
    const service=bookingShortcuts(id,key)?.service;
    if(service)services.push(service);
  }
  return <div className="atlas-booking-links">
    {services.map(({label,url,hub})=>url
      ? <a key={label} href={url} target="_blank" rel="noreferrer">{label} <Icon name="external" size={12}/></a>
      : hub&&<button key={label} onClick={()=>onHub(hub,id)}>{label} <Icon name="arrow" size={13}/></button>)}
    {shop&&<button onClick={()=>onHub('shop',shop.id)} title={shop.name}>
      <Icon name="bag" size={14}/> {shop.name} · {distance(shop.metres)} <Icon name="arrow" size={13}/>
    </button>}
    {courts.map(({label,url})=><a key={url} href={url} target="_blank" rel="noreferrer">{label} <Icon name="external" size={12}/></a>)}
    <button className="atlas-booking-map" data-return={returnHere||undefined} onClick={onPreview}><Icon name="pin" size={14}/> 3D map</button>
  </div>;
}

function BookingTiming({id,times,forecast,onPick,stamp,requested,starts}:{id:string;stamp?:number;requested?:number;starts:CourtStart[];times:CourtAvailability;forecast?:CourtForecast;onPick:PickVenue}){
  const park=parkGuide(id);
  if(park){
    const release=nextParkRelease(park,times.now);
    if(!release||(stamp!==undefined&&release.playStamp!==stamp))return null;
    return <div className="atlas-booking-time">
      <small>Opens {release.day} at {release.time} for {release.playDay}</small>
      <a download={id+'-release.ics'} aria-label={'Save booking reminder for '+park.name}
        href={'data:text/calendar;charset=utf-8,'+encodeURIComponent(parkReleaseCalendar(park,release,times.now))}>
        <Icon name="calendar" size={14}/> Reminder
      </a>
    </div>;
  }
  if(!LIVE_TIME_VENUES.includes(id))return null;
  const [start,...others]=starts;
  // Do not imply availability (or lack of it) for a time beyond the feed.
  if(!start&&stamp!==undefined&&(requested??londonPreviewTime(new Date(stamp),0))>=times.now+48*3600000)return null;
  const empty=stamp===undefined?'No starts listed in the next 48 hours':
    requested?'No matching or later start in the 48-hour preview':'No start for this day in the 48-hour preview';
  if(!start)return <small className="atlas-booking-time">{times.loading?'Checking Better…':
    !times.fresh?'Live times unavailable · Check Better':times.complete?empty+' · Check Better':'Partial listing · Check Better'}</small>;
  const row=(slot:CourtStart)=>{
    const outlook=slot.setting!=='Indoor'&&forecastAtStart(forecast,slot.start,times.now);
    const when=[slot.day,slot.time,slot.setting].filter(Boolean).join(' · ');
    return <div key={slot.id} className="atlas-booking-time">
      <small>{requested===slot.start?'Matches your time':requested?'Later start':'Listed'} · {slot.day} · <span className="atlas-slot-time">{slot.time}</span>{slot.setting&&' · '+slot.setting}
        {outlook&&<><br/>{outlook}</>}
      </small>
      <button onClick={()=>onPick(id,slot)} aria-label={'Use time '+when}><Icon name="clock" size={14}/> Use time</button>
    </div>;
  };
  return <>
    {row(start)}
    {others.length>0&&<details className="atlas-other-starts">
      <summary>{others.length} more listed {others.length===1?'option':'options'}</summary>
      {others.map(row)}
    </details>}
  </>;
}

export function NearbyBookings({plan,comparison,onChange,onPreview,onPick,times,forecast,onHub}:{
  plan:CourtPlan;
  onHub:LocalActions['onHub'];comparison:BookingComparison;onChange:(value:BookingComparison)=>void;
  onPreview:(id:string,value:BookingComparison)=>void;onPick:PickVenue;
  times:CourtAvailability;forecast?:CourtForecast;
}){
  const {originId,choice,proposal,previewId}=comparison;
  const week=localWeek(times.now);
  const day=week.find(d=>d.stamp===proposal?.stamp);
  const sessions=day&&choice!=='hire'?weeklyLinks(bookableVenues,day).sessions.filter(s=>choice==='all'||s.kind===choice):[];
  const time=day?proposal?.time:'';
  const hour=day&&time?localHour(day.stamp,time,times.now):null;
  const invalid=!!time&&!hour;
  const [highlight,setHighlight]=useState(previewId??'');
  const from=origins.find(o=>o.id===originId)??origins[0];
  const results=rankBookings(from,choice).map(r=>{
    const starts=invalid?[]:listedStarts(r.id,times,day?.stamp,hour?.start);
    return {...r,starts,listed:starts[0]};
  });
  // Use the new comparison's filtered, fresh results. Never replace a missing
  // selection with another court, duration, setting or a later start.
  const kept=day&&proposal?.practice&&plan.venueId===originId&&plan.startId
    ? results.find(r=>r.id===originId)?.starts.find(s=>s.id===plan.startId&&(!hour||s.start===hour.start))
    : undefined;
  const hasTimes=results.some(r=>r.listed);
  const earliestFirst=hasTimes&&!!comparison.earliestFirst;
  if(earliestFirst)results.sort(byListedStart);
  const exact=hour?results.filter(r=>r.listed?.start===hour.start).map(r=>r.id):[];
  const active=results.find(r=>r.id===highlight)??results[0];
  const start=position(from),end=position(active);
  const marker=(id:string,i:number)=><b>{i+1}{exact.includes(id)&&<Icon name="clock" size={15}/>}</b>;
  const highlightOnEntry=(id:string)=>({onFocus:()=>setHighlight(id),onMouseEnter:()=>setHighlight(id)});
  const actions=(id:string)=>({
    onClick:()=>onPick(id,undefined,day?proposal:undefined),
    disabled:invalid,
    'data-active':active.id===id,
  });
  return <div className="atlas-local atlas-distance">
    <section>
      <span className="atlas-eyebrow">LONDON · PUBLIC BOOKINGS</span>
      <h3>Starting court</h3>
      <select className="tennis-choice" aria-label="Measure from a court" value={from.id}
        onChange={e=>{onChange({...comparison,originId:e.target.value,previewId:undefined});setHighlight('');}}>
        {origins.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
      <div className="atlas-filters" role="group" aria-label="Find a court with">
        {(Object.keys(bookingChoices) as BookingChoice[]).map(key=><button key={key} aria-pressed={choice===key}
          onClick={()=>{onChange({...comparison,choice:key,previewId:undefined});setHighlight('');}}>{bookingChoices[key]}</button>)}
      </div>
      <div className="atlas-distance-map">
        <div style={{aspectRatio:(maxX-minX)/(maxZ-minZ)}}>
          <img src={import.meta.env.BASE_URL+'map/islington-overview-phone.webp'} alt=""/>
          <svg viewBox={`${minX} ${minZ} ${maxX-minX} ${maxZ-minZ}`} aria-hidden="true">
            <polygon points={boundary} stroke="#faf8e8" fill="#49674b" fillOpacity=".15" strokeWidth="2.8"/>
          </svg>
          <svg width="100%" height="100%" aria-hidden="true">
            <line x1={start.left} y1={start.top} x2={end.left} y2={end.top} stroke="#254939" strokeWidth="2" strokeDasharray="4 4"/>
          </svg>
          <i style={start} aria-hidden="true"/>
          {results.map((r,i)=><button key={r.id} style={position(r)} {...actions(r.id)} {...highlightOnEntry(r.id)}
            aria-label={`Open ${r.name}, ${distance(r.metres)}${exact.includes(r.id)?', listed at '+time:''}`}>{marker(r.id,i)}</button>)}
        </div>
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
      </div>
      <p>{active.name} · {active.metres?distance(active.metres):'Starting court'}</p>
      {exact.length>0&&<p className="atlas-matching-key"><Icon name="clock" size={15}/> Better starts listed at {time}</p>}
      <CourtConnections originId={from.id} onHub={onHub}
        onPlan={invalid?undefined:id=>onPick(id,undefined,day?proposal:undefined)}/>
    </section>
    <section>
      <span className="atlas-eyebrow" role="status">{results.length} VENUES · {bookingChoices[choice].toUpperCase()}</span>
      {day&&proposal?.practice&&<p className="atlas-practice-note"><Icon name="ball" size={19}/>{proposal.practice}</p>}
      <div className="atlas-booking-day">
        <h3>Compare courts</h3>
        <select className="tennis-choice" aria-label="Day to play in London" value={day?.stamp??''}
          onChange={e=>onChange({...comparison,proposal:e.target.value?{...proposal,stamp:Number(e.target.value)}:undefined})}>
          <option value="">Any day</option>
          {week.map(d=><option key={d.stamp} value={d.stamp}>{d.label}</option>)}
        </select>
      </div>
      {day&&proposal&&<div className="atlas-hour">
        <label>Start in London<input type="time" value={time??''} aria-invalid={invalid}
          onChange={e=>onChange({...comparison,proposal:{...proposal,time:e.target.value}})}/></label>
        <label>Next step<select className="tennis-choice" value={proposal.draft??''}
          onChange={e=>onChange({...comparison,proposal:{...proposal,draft:(e.target.value||undefined) as BookingProposal['draft']}})}>
          <option value="">Plan a hit</option>
          <option value="play">Invite a player</option>
          <option value="coaching">Ask a coach</option>
          <option value="gear">Ask a stringer</option>
        </select></label>
        {time&&<button type="button" className="text-button" onClick={()=>onChange({...comparison,proposal:{...proposal,time:''}})}>Clear time</button>}
        {invalid&&<small role="alert">Choose a future start with a full hour left in the day. Check for a clock change.</small>}
      </div>}
      {kept&&<div className="atlas-booking-time atlas-kept">
        <small><strong>{from.name}</strong><br/>{[kept.day,kept.time,kept.setting].filter(Boolean).join(' · ')}</small>
        <button onClick={()=>onPick(originId,kept,proposal)}><Icon name="clock" size={15}/> Keep my time</button>
      </div>}
      {hasTimes&&<div className="atlas-filters atlas-order" role="group" aria-label="Order courts by">
        <button aria-pressed={!earliestFirst} onClick={()=>onChange({...comparison,earliestFirst:false})}>Nearest first</button>
        <button aria-pressed={earliestFirst} onClick={()=>onChange({...comparison,earliestFirst:true})}>Earliest listed</button>
      </div>}
      <p>{earliestFirst&&'Listed Better starts come first, followed by other venues in distance order. '}Distances are straight lines from {from.name}. {day&&proposal?.draft==='gear'&&'Each shop is the nearest mapped stringer to that venue. '}{day
        ?proposal?.draft?'Choose a venue to draft a message. Check court availability separately.':'Choose a venue to prepare your plan. Confirm availability with the operator.'
        :'Times are local to London. Confirm availability with the operator.'}</p>
      {results.map((r,i)=><div key={r.id} role="group" aria-label={r.name} className="atlas-booking-result"
        {...highlightOnEntry(r.id)}>
        <button className="atlas-local-row" {...actions(r.id)}>
          {marker(r.id,i)}
          <span><strong>{r.name}</strong><small>{distance(r.metres)} · {r.operator}</small>
          </span>
          <Icon name="arrow" size={16}/>
        </button>
        {!invalid&&<BookingTiming id={r.id} times={times} forecast={forecast} onPick={(id,start)=>onPick(id,start,day?proposal:undefined)} stamp={day?.stamp}
          requested={hour?.start} starts={r.starts}/>}
        {sessions.filter(s=>s.venueId===r.id).map(s=><div key={s.url} className="atlas-booking-time atlas-usual-session">
          <small>Usual {day?.day} session · Check with organiser<br/>{s.when}</small>
          <a href={s.url} target="_blank" rel="noreferrer">{s.name} <Icon name="external" size={13}/></a>
        </div>)}
        <BookingLinks id={r.id} choice={choice} showStringer={!!day&&proposal?.draft==='gear'} stamp={day?.stamp} onHub={onHub}
          returnHere={previewId===r.id} onPreview={()=>onPreview(r.id,comparison)}/>
      </div>)}
      <p>Listed starts cover the next 48 hours from Better open data (CC BY 4.0). Park reminders mark when booking opens.
        {forecast&&<> Area forecast by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>.</>}
      </p>
    </section>
  </div>;
}
