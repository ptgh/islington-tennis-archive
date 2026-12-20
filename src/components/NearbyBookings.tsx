import { useState } from 'react';
import type { CourtAvailability } from './useCourtAvailability';
import type { CourtStart } from '../data/courtInvites';
import { LIVE_TIME_VENUES } from '../data/freeCourts';
import { nextParkRelease, parkGuide } from '../data/parkGuides';
import { parkReleaseCalendar } from '../data/tournamentCalendar';
import { forecastAtStart, type CourtForecast } from '../data/weather';
import { bookingChoices, nextListedStart, origins, rankBookings, type BookingChoice } from '../data/nearbyBookings';
import { boroughBounds, boroughGeography } from '../scene/boroughGeometry';
import { Icon } from './Icon';

const {minX,minZ,maxX,maxZ}=boroughBounds;
const boundary=boroughGeography.boundary.map(([x,z])=>x+','+z).join(' ');
function position({x,z}:{x:number;z:number}){
  return {left:100*(x-minX)/(maxX-minX)+'%',top:100*(z-minZ)/(maxZ-minZ)+'%'};
}
function distance(metres:number){
  return metres===0?'Here':metres<1000?Math.round(metres/10)*10+' m':(metres/1000).toFixed(1)+' km';
}

type PickVenue=(id:string,start?:CourtStart)=>void;

function BookingTiming({id,times,forecast,onPick}:{id:string;times:CourtAvailability;forecast?:CourtForecast;onPick:PickVenue}){
  const park=parkGuide(id);
  if(park){
    const release=nextParkRelease(park,times.now);
    if(!release)return null;
    return <div className="atlas-booking-time">
      <small>Opens {release.day} at {release.time} for {release.playDay}</small>
      <a download={id+'-release.ics'} aria-label={'Save booking reminder for '+park.name}
        href={'data:text/calendar;charset=utf-8,'+encodeURIComponent(parkReleaseCalendar(park,release,times.now))}>
        <Icon name="calendar" size={14}/> Reminder
      </a>
    </div>;
  }
  if(!LIVE_TIME_VENUES.includes(id))return null;
  const start=nextListedStart(id,times);
  if(!start)return <small className="atlas-booking-time">{times.loading?'Checking Better…':
    !times.fresh?'Live times unavailable · Check Better':times.complete?'No starts listed in the next 48 hours · Check Better':'Partial listing · Check Better'}</small>;
  const outlook=start.setting!=='Indoor'&&forecastAtStart(forecast,start.start,times.now);
  return <div className="atlas-booking-time">
    <small>Listed {start.day} · {start.time}{start.setting&&' · '+start.setting}
      {outlook&&<><br/>{outlook}</>}
    </small>
    <button onClick={()=>onPick(id,start)}><Icon name="clock" size={14}/> Use time</button>
  </div>;
}

export function NearbyBookings({originId,choice,onOrigin,onChoice,onPick,times,forecast}:{
  times:CourtAvailability;forecast?:CourtForecast;
  originId:string;choice:BookingChoice;onOrigin:(id:string)=>void;onChoice:(choice:BookingChoice)=>void;onPick:PickVenue;
}){
  const [highlight,setHighlight]=useState('');
  const from=origins.find(o=>o.id===originId)??origins[0];
  const results=rankBookings(from,choice);
  const active=results.find(r=>r.id===highlight)??results[0];
  const start=position(from),end=position(active);
  const actions=(id:string)=>({
    onClick:()=>onPick(id),onFocus:()=>setHighlight(id),onMouseEnter:()=>setHighlight(id),
    'data-active':active.id===id,
  });
  return <div className="atlas-local atlas-distance">
    <section>
      <span className="atlas-eyebrow">LONDON · PUBLIC BOOKINGS</span>
      <h3>Starting court</h3>
      <select className="tennis-choice" aria-label="Measure from a court" value={from.id}
        onChange={e=>{onOrigin(e.target.value);setHighlight('');}}>
        {origins.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
      <div className="atlas-filters" role="group" aria-label="Find a court with">
        {(Object.keys(bookingChoices) as BookingChoice[]).map(key=><button key={key} aria-pressed={choice===key}
          onClick={()=>{onChoice(key);setHighlight('');}}>{bookingChoices[key]}</button>)}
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
          {results.map((r,i)=><button key={r.id} style={position(r)} {...actions(r.id)}
            aria-label={`Open ${r.name}, ${distance(r.metres)}`}><b>{i+1}</b></button>)}
        </div>
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
      </div>
      <p>{active.name} · {active.metres?distance(active.metres):'Starting court'}</p>
    </section>
    <section>
      <span className="atlas-eyebrow" role="status">{results.length} VENUES · {bookingChoices[choice].toUpperCase()}</span>
      <h3>Closest bookings</h3>
      <p>Approximate straight-line distances from {from.name}. Times are local to London. Confirm availability with the operator.</p>
      {results.map((r,i)=><div key={r.id} role="group" aria-label={r.name} className="atlas-booking-result">
        <button className="atlas-local-row" {...actions(r.id)}>
          <b>{i+1}</b>
          <span><strong>{r.name}</strong><small>{distance(r.metres)} · {r.operator}</small>
            {choice==='all'&&r.services&&<small>{r.services}</small>}
          </span>
          <Icon name="arrow" size={16}/>
        </button>
        <BookingTiming id={r.id} times={times} forecast={forecast} onPick={onPick}/>
      </div>)}
      <p>Listed starts cover the next 48 hours from Better open data (CC BY 4.0). Park reminders mark when booking opens.
        {forecast&&<> Area forecast by <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>.</>}
      </p>
    </section>
  </div>;
}
