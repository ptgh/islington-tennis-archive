import { useState } from 'react';
import { bookingChoices, origins, rankBookings, type BookingChoice } from '../data/nearbyBookings';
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

export function NearbyBookings({originId,choice,onOrigin,onChoice,onPick}:{
  originId:string;choice:BookingChoice;onOrigin:(id:string)=>void;onChoice:(choice:BookingChoice)=>void;onPick:(id:string)=>void;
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
      <p>Approximate straight-line distances from {from.name}. Select a venue for booking details and check availability with the operator.</p>
      {results.map((r,i)=><button key={r.id} className="atlas-local-row" {...actions(r.id)}>
        <b>{i+1}</b>
        <span><strong>{r.name}</strong><small>{distance(r.metres)} · {r.operator}</small>
          {choice==='all'&&r.services&&<small>{r.services}</small>}
        </span>
        <Icon name="arrow" size={16}/>
      </button>)}
    </section>
  </div>;
}
