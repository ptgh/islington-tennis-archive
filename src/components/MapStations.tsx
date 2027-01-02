import { useEffect, useId, useMemo, useRef, useState } from 'react';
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
const onMap=({lat,lng}:{lat:number;lng:number})=>lng>=west&&lng<=east&&lat>=south&&lat<=north;
const services=(detail:string)=>detail.split(' · ');
export function MapStations({open,onOpenChange,labels,onLabels,onLocate}:{open:boolean;onOpenChange:(open:boolean)=>void;labels:boolean;onLabels:()=>void;onLocate:(lat:number,lng:number,name:string)=>void}){
 const id=useId(),root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const list=useRef<HTMLDivElement>(null),labelsButton=useRef<HTMLButtonElement>(null);
 const [query,setQuery]=useState('');
 const [line,setLine]=useState('');
 const [entrancesOnly,setEntrancesOnly]=useState(false);
 const [visited,setVisited]=useState('');
 const stations=useMemo(()=>open?searchPlaces('','stations').filter(onMap):[],[open]);
 const lines=useMemo(()=>[...new Set(stations.flatMap(stop=>services(stop.detail)))].sort((a,b)=>a.localeCompare(b)),[stations]);
 const matches=query&&open?searchPlaces(query,'stations').filter(onMap):stations;
 // Compare whole services so Northern never includes Great Northern.
 const stops=line?matches.filter(stop=>services(stop.detail).includes(line)):matches;
 const detailed=stops.filter(stop=>entrances.has(stop.name));
 const results=entrancesOnly?detailed:stops;
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))onOpenChange(false);};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside);},[open,onOpenChange]);
 const close=()=>{onOpenChange(false);trigger.current?.focus({preventScroll:true});};
 // Keep the last visit in view on return and when rotating a phone.
 useEffect(()=>{
  const rows=list.current,station=rows?.querySelector('[aria-current]');
  if(!open||!rows||!station)return;
  const resize=new ResizeObserver(()=>{
   rows.scrollTop+=station.getBoundingClientRect().top-rows.getBoundingClientRect().top-(rows.clientHeight-station.clientHeight)/2;
  });
  resize.observe(rows);
  return()=>resize.disconnect();
 },[open,visited]);
 function startList(){setVisited('');list.current?.scrollTo(0,0);}
 function scope(only3D:boolean){setEntrancesOnly(only3D);startList();}
 function resetFilters(){setQuery('');setLine('');scope(false);labelsButton.current?.focus({preventScroll:true});}
 return <div ref={root} className="map-stations" onKeyDown={e=>{if(open&&e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}}}>
  <button ref={trigger} className="pill" aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>{if(!open&&!visited)resetFilters();onOpenChange(!open);}}><span className="roundel tiny"/> Find stations</button>
  {open&&<section className="map-stations__panel" id={id} aria-labelledby={`${id}-title`} onKeyDown={mapResultKeys}>
   <div className="map-stations__header">
    <div className="map-stations__heading"><h2 id={`${id}-title`}>Find a station</h2><CloseButton label="Close stations" onClick={close}/></div>
    <DirectorySearch id={`${id}-search`} className="map-stations__search" label="Search stations or lines" placeholder="Station or line"
      value={query} onChange={value=>{setQuery(value);startList();}}/>
    <div className="map-stations__scope" role="group" aria-label="Station views">
     <button aria-pressed={!entrancesOnly} onClick={()=>scope(false)}>All stations <span>{stops.length}</span></button>
     <button aria-label="3D entrances" title="Show only stations with 3D entrances" aria-pressed={entrancesOnly} onClick={()=>scope(!entrancesOnly)}>
      <span>3D<span> entrances</span></span> <span>{detailed.length}</span>
     </button>
     <label className="map-stations__line" data-filtered={!!line}>
      <span aria-hidden="true">{line.replace(' (Overground)','')||'All lines'}</span>
      <select aria-label="Filter stations by line" value={line} onChange={event=>{setLine(event.target.value);startList();}}>
       <option value="">All lines</option>
       {lines.map(name=><option key={name}>{name}</option>)}
      </select>
     </label>
    </div>
   </div>
   <div ref={list} className="map-stations__results">
    <ul>{results.map(stop=>{
     const network=stationNetwork(stop.detail);
     return <li key={stop.name}><button aria-current={visited===stop.name||undefined} onClick={()=>{setVisited(stop.name);trigger.current?.focus({preventScroll:true});onLocate(stop.lat,stop.lng,stop.name);}}>
       <span className={`map-stations__symbol town-station--${network}`}><StationSymbol network={network}/></span>
       <span><strong>{stop.name}{!entrancesOnly&&entrances.has(stop.name)&&<em>3D</em>}</strong><small>{stop.detail}</small></span>
       <Icon name="arrow" size={16}/>
     </button></li>;
    })}</ul>
    {!results.length&&<p className="map-stations__empty" role="status">{stops.length?'No matching entrances. Turn off 3D to see all matches.':line&&matches.length?`No matches on ${line}. Try All lines.`:'No matches. Try a station name or line.'}</p>}
   </div>
   <button ref={labelsButton} className="map-stations__labels" aria-pressed={labels} onClick={onLabels}>Station labels <span>{labels?'On':'Off'}</span></button>
   {(query||line||entrancesOnly)&&<button className="map-stations__reset" aria-label="Reset station filters" onClick={resetFilters}>Reset</button>}
   <a className="map-stations__journey" href="https://tfl.gov.uk/plan-a-journey/" target="_blank" rel="noreferrer">Plan with TfL <Icon name="external" size={13}/></a>
  </section>}
 </div>;
}
