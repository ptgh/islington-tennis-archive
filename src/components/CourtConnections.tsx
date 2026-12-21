import { bookingShortcuts, origins, rankBookings } from '../data/nearbyBookings';
import type { LocalActions } from './AtlasLocal';
import { Icon } from './Icon';
import './CourtConnections.css';

/** The nearest lesson, partner directory and racquet loan may be at different
 * venues. Keep the provider and actual destination together on each link. */
export function CourtConnections({originId,onHub,onPlan}:{
  originId:string;onHub:LocalActions['onHub'];onPlan?:(id:string)=>void;
}){
  const from=origins.find(o=>o.id===originId);
  if(!from)return null;
  const nearest=rankBookings(from,'all')[0];
  if(!nearest)return null;
  return <details className="court-connections">
    <summary>Players, coaching &amp; kit</summary>
    <small>Nearest options from {from.name} by straight-line distance</small>
    {(['all','lessons','hire'] as const).map(choice=>{
      const venue=choice==='all'?nearest:rankBookings(from,choice)[0];
      if(!venue)return null;
      const service=bookingShortcuts(venue.id,choice)?.service;
      if(!service)return null;
      const label=<span>{service.label}<small>{venue.name}</small></span>;
      const hub=service.hub;
      return service.url
        ? <a key={choice} href={service.url} target="_blank" rel="noreferrer">{label}<Icon name="external" size={14}/></a>
        : hub&&<button key={choice} onClick={()=>onHub(hub,venue.id)}>{label}<Icon name="arrow" size={15}/></button>;
    })}
    <button disabled={!onPlan} onClick={()=>onPlan?.(nearest.id)}><span>Times &amp; booking<small>{nearest.name}</small></span><Icon name="arrow" size={15}/></button>
  </details>;
}
