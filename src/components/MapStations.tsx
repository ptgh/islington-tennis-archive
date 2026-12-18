import { useEffect, useId, useRef, useState } from 'react';
import { stationNetwork } from '../data/transit';
import { stationEntrances } from '../data/stationEntrances';
import { boroughGeography } from '../scene/boroughGeometry';
import { CloseButton } from './CloseButton';
import { DirectorySearch, mapResultKeys } from './DirectorySearch';
import { Icon } from './Icon';
import { StationSymbol } from './StationSymbol';
import { searchPlaces } from './placeSearch';
import './MapStations.css';

const [west,south,east,north]=boroughGeography.bbox;
const entrances = new Set<string>(stationEntrances.map(entry => entry.name));
export function MapStations({open,onOpenChange,labels,onLabels,onLocate}:{open:boolean;onOpenChange:(open:boolean)=>void;labels:boolean;onLabels:()=>void;onLocate:(lat:number,lng:number,name:string)=>void}){
 const id=useId(),root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const list=useRef<HTMLDivElement>(null);
 const [query,setQuery]=useState('');
 const [entrancesOnly,setEntrancesOnly]=useState(false);
 const stops=open ? searchPlaces(query,'stations').filter(s=>s.lng>=west&&s.lng<=east&&s.lat>=south&&s.lat<=north) : [];
 const detailed=stops.filter(stop=>entrances.has(stop.name));
 const results=entrancesOnly?detailed:stops;
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))onOpenChange(false);};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside);},[open,onOpenChange]);
 const close=()=>{onOpenChange(false);trigger.current?.focus({preventScroll:true});};
 function scope(only3D:boolean){setEntrancesOnly(only3D);list.current?.scrollTo(0,0);}
 return <div ref={root} className="map-stations" onKeyDown={e=>{if(open&&e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}}}>
  <button ref={trigger} className="pill" aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>{if(!open){setQuery('');scope(false);}onOpenChange(!open);}}><span className="roundel tiny"/> Find stations</button>
  {open&&<section className="map-stations__panel" id={id} aria-labelledby={`${id}-title`} onKeyDown={mapResultKeys}>
   <div className="map-stations__header">
    <div className="map-stations__heading"><h2 id={`${id}-title`}>Find a station</h2><CloseButton label="Close stations" onClick={close}/></div>
    <DirectorySearch id={`${id}-search`} className="map-stations__search" label="Search stations or lines" placeholder="Station or line"
      value={query} onChange={value=>{setQuery(value);list.current?.scrollTo(0,0);}}/>
    <div className="map-stations__scope" role="group" aria-label="Station views">
     <button aria-pressed={!entrancesOnly} onClick={()=>scope(false)}>All stations <span>{stops.length}</span></button>
     <button aria-label="3D entrances" title="Show only stations with 3D entrances" aria-pressed={entrancesOnly} onClick={()=>scope(!entrancesOnly)}>
      <span>3D<span> entrances</span></span> <span>{detailed.length}</span>
     </button>
    </div>
   </div>
   <div ref={list} className="map-stations__results">
    <ul>{results.map(stop=>{
     const network=stationNetwork(stop.detail);
     return <li key={stop.name}><button onClick={()=>{trigger.current?.focus({preventScroll:true});onLocate(stop.lat,stop.lng,stop.name);}}>
       <span className={`map-stations__symbol town-station--${network}`}><StationSymbol network={network}/></span>
       <span><strong>{stop.name}{!entrancesOnly&&entrances.has(stop.name)&&<em>3D</em>}</strong><small>{stop.detail}</small></span>
       <Icon name="arrow" size={16}/>
     </button></li>;
    })}</ul>
    {!results.length&&<p className="map-stations__empty" role="status">{stops.length?'No matching entrances. Turn off 3D to see all matches.':'No matches. Try a station name or line.'}</p>}
   </div>
   <button className="map-stations__labels" aria-pressed={labels} onClick={onLabels}>Station labels <span>{labels?'On':'Off'}</span></button>
   <a className="map-stations__journey" href="https://tfl.gov.uk/plan-a-journey/" target="_blank" rel="noreferrer">Plan with TfL <Icon name="external" size={13}/></a>
  </section>}
 </div>;
}
