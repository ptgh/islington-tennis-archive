import { bookingDistance, bookingShortcuts, nearestStringer, origins, rankBookings } from '../data/nearbyBookings';
import { bookableVenues } from '../data/venues';
import type { LocalActions } from './AtlasLocal';
import { Icon } from './Icon';
import './CourtConnections.css';

const icons={all:'people',social:'ball',lessons:'person',hire:'bag'} as const;

/** Each service can have a different nearest venue. Always plan at the
 * destination shown, even when the starting court has no public booking. */
export function CourtConnections({originId,onHub,onPlan}:{
  originId:string;onHub:LocalActions['onHub'];onPlan?:(id:string)=>void;
}){
  const from=origins.find(o=>o.id===originId);
  if(!from)return null;
  const nearest=rankBookings(from,'all')[0];
  if(!nearest)return null;
  const shop=nearestStringer(from);
  const playerCourt=bookableVenues.find(v=>v.id===from.id);
  return <details className="court-connections">
    <summary>Players, coaching &amp; kit</summary>
    <small>Nearest options from {from.name} by straight-line distance</small>
    <button className="court-connections__plan" disabled={!onPlan} onClick={()=>onPlan?.(nearest.id)}>
      <Icon name="calendar" size={17}/>
      <span>Times &amp; booking<small>{nearest.name} · {bookingDistance(nearest.metres)}</small></span>
      <Icon name="arrow" size={15}/>
    </button>
    {(['all','social','lessons','hire'] as const).map(choice=>{
      const venue=choice==='all'?nearest:rankBookings(from,choice)[0];
      if(!venue)return null;
      const service=bookingShortcuts(venue.id,choice)?.service;
      if(!service)return null;
      const label=<><Icon name={icons[choice]} size={17}/>
        <span>{service.label}<small>{venue.name} · {bookingDistance(venue.metres)}</small></span></>;
      const hub=service.hub;
      return <div key={choice} className="court-connections__row">
        {service.url
          ? <a href={service.url} target="_blank" rel="noreferrer">{label}<Icon name="external" size={14}/></a>
          : hub&&<button onClick={()=>onHub(hub,venue.id)}>{label}<Icon name="arrow" size={15}/></button>}
        {venue.id!==nearest.id&&<button className="court-connections__times" disabled={!onPlan}
          aria-label={`Court times at ${venue.name} for ${service.label.toLowerCase()}`}
          onClick={()=>onPlan?.(venue.id)}>Court times</button>}
      </div>;
    })}
    {shop&&<div className="court-connections__row">
      <button onClick={()=>onHub('shop',shop.id)}>
        <Icon name="bag" size={17}/>
        <span>Nearest mapped stringer<small>{shop.name} · {bookingDistance(shop.metres)}</small></span>
        <Icon name="arrow" size={15}/>
      </button>
    </div>}
    <div className="court-connections__links">
      <button onClick={()=>onHub('partners',playerCourt?.id)}>Player directory</button>
      <button onClick={()=>onHub('frame')}>My frame</button>
      <button onClick={()=>onHub('stringing')}>Stringers</button>
    </div>
  </details>;
}
