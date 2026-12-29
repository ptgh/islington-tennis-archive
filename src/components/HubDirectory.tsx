import { parkGuides } from '../data/parkGuides';
import { DirectorySearch, focusFirstResult } from './DirectorySearch';
import { SelectField } from './SelectField';
import { COACHES_CHECKED, coachTel } from '../data/centre';
import { CentreProgramme } from './CentreProgramme';
import { useEffect, useRef, type CSSProperties } from 'react';
import { coachingOptions, matchingServices, HUB_VERIFIED_DATE, type HubSection, type HubService } from '../data/hub';
import { busRoutes, supportsBusTour, BUS_ROUTES_VERIFIED_DATE, type BusRoute } from '../data/busRoutes';
import { venues } from '../data/venues';
import { Icon } from './Icon';

const sections = [
  ['courts','court','Courts'], ['play','people','Play together'], ['coaching','ball','Coaching'],
  ['gear','bag','Gear'], ['buses','bus','Bus routes'],
] as const;

export function HubNavigation({section,onChange}:{section:HubSection;onChange:(value:HubSection)=>void}) {
  return <nav className="hub-navigation" aria-label="Explore the tennis hub" onKeyDown={event=>{
    if(event.altKey||event.metaKey||event.ctrlKey)return;
    const items=Array.from(event.currentTarget.querySelectorAll('button'));
    const at=items.indexOf(event.target as HTMLButtonElement);
    if(at<0)return;
    const next=event.key==='ArrowRight'?at+1:event.key==='ArrowLeft'?at-1:
      event.key==='Home'?0:event.key==='End'?items.length-1:null;
    if(next===null)return;
    event.preventDefault();
    items[(next+items.length)%items.length].focus({preventScroll:true});
  }}>
    {sections.map(([id,icon,label])=><button key={id} data-section={id} aria-label={label}
      aria-current={section===id?'page':undefined} onClick={()=>onChange(id)}>
      <Icon name={icon} size={18}/>
      <span>{label}</span>
      {(id==='play'||id==='buses')&&<span className="hub-short">{id==='play'?'Play':'Buses'}</span>}
    </button>)}
  </nav>;
}

export function HubDirectory({section,onService,onRoute,onRacquets,venueId,onClearVenue,filters,onFilters}:{
  venueId?:string|null; onClearVenue:()=>void; section:Exclude<HubSection,'courts'|'play'>;
  onService:(id:string)=>void; onRoute:(id:string)=>void; onRacquets:()=>void;
  filters:{search:string;level:string}; onFilters:(filters:{search:string;level:string})=>void;
}) {
  const list=useRef<HTMLDivElement>(null);
  if(section==='buses')return <BusDirectory onRoute={onRoute}/>;
  const coaching=section==='coaching';
  const matches=matchingServices(section,filters,venueId);
  const inputId=coaching?'coach-search':'gear-search';
  const count=`${matches.length} ${coaching?(matches.length===1?'coaching option':'coaching options'):(matches.length===1?'shop or service':'shops & services')}`;
  return <>
    <div className="directory-heading court-heading"><h1 tabIndex={-1}>{coaching?'Find coaching':'Tennis gear'}</h1></div>
    <div className="directory-tools service-tools">
      <DirectorySearch id={inputId} label={coaching?'Search coaches, courts or skills':'Search shops, services or areas'}
        placeholder={coaching?'Coach or skill':'Shop or service'}
        jump={{count:matches.length,text:`${matches.length} ${matches.length===1?'result':'results'}`,label:`Show ${count}`}}
        value={filters.search} onChange={search=>onFilters({...filters,search})} onSearch={()=>focusFirstResult(list.current,'.court-row')}/>
      {coaching&&<SelectField label="Coaching focus" value={filters.level} onChange={level=>onFilters({...filters,level})}
        options={coachingOptions}/>}
      {coaching&&venueId&&<button className="text-button" onClick={onClearVenue}>{venues.find(v=>v.id===venueId)?.name} · Show all coaching <Icon name="arrow" size={14}/></button>}
      {!coaching&&<button className="gear-racquet-entry" onClick={onRacquets} aria-haspopup="dialog">
        <Icon name="ball" size={23}/><span><strong>The racquet room</strong><small>Explore Wilson frames and save your setup</small></span><Icon name="arrow" size={16}/>
      </button>}
    </div>
    <div className="results-heading">
      <span role="status">{count}</span>
      {(filters.search.trim()||filters.level||venueId)&&<button className="text-button" onClick={()=>{
        onFilters({search:'',level:''});
        onClearVenue();
        document.getElementById(inputId)?.focus();
      }}>Clear filters</button>}
    </div>
    <div ref={list} className="court-list hub-list" aria-label={coaching?'Coaching providers':'Tennis shops and services'}>
      {matches.map(service=><button className="court-row" data-service-id={service.id} key={service.id} onClick={()=>onService(service.id)}>
        <span className="court-icon"><Icon name={coaching?'ball':'bag'} size={24}/></span>
        <span className="court-row-copy"><span className="court-name">{service.name}</span><span className="court-summary">{service.summary}</span><span className="outside-label">{service.area}</span></span>
        <Icon name="arrow" size={16}/>
      </button>)}
      {!matches.length&&<p className="hub-intro">{coaching?'No matching coaches. Try another name, court or level.':'No matching shops or services. Try another area or service.'}</p>}
    </div>
    <div className="hub-footnote">{coaching?`Centre coaches · Checked ${COACHES_CHECKED}`:`Independent local guide · Checked ${HUB_VERIFIED_DATE}`}</div>
  </>;
}

export function ServiceDetail({service,onBack,onCourt,onPark,onLocate,followingVan=false,onFollowVan}:{followingVan?:boolean;onFollowVan?:()=>void;service:HubService;onBack:()=>void;onCourt:(id:string)=>void;onPark:(id:string)=>void;onLocate:()=>void}) {
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    heading.current?.closest('.directory-panel')?.scrollTo({top:0});
    heading.current?.focus({preventScroll:true});
  },[service.id]);
  const hire=service.id==='centre-racquet-hire';
  const parks=parkGuides.filter(p=>p.shopId===service.id);
  const courtId=hire?'islington-tennis-centre':service.venueId;
  const restring=service.sources.find(s=>s.url==='https://www.hackneytennis.co.uk/racket-stringing/');
  return <div className="court-detail service-detail">
    <button className="back-button" onClick={onBack}><Icon name="back" size={17}/> {service.kind==='coaching'?'Back to coaching':'Back to gear'}</button>
    <div className="detail-scroll">
    <h1 ref={heading} tabIndex={-1}>{service.name}</h1><p className="detail-area">{service.area}</p>
    <div className="service-summary"><Icon name={service.kind==='coaching'?'ball':'bag'} size={20}/>{service.summary}</div>
    <p className="detail-description">{service.description}</p>
    {service.registeredCoach&&service.phone&&<a className="coach-call" href={coachTel(service.phone)} aria-label={`Call ${service.name} on ${service.phone}`}>
      <Icon name="phone" size={17}/> Call {service.phone}
    </a>}
    {service.id==='wigmore-sports'&&<p className="access-note">Nearby rail: Bond Street · Central, Jubilee and Elizabeth lines. Bus 139 serves Selfridges, followed by a walk to Wigmore Street. <a href="https://tfl.gov.uk/bus/route/139/" target="_blank" rel="noreferrer">View route 139</a></p>}
    {restring&&<a className="coach-call" href={restring.url} target="_blank" rel="noreferrer">
      Stringing prices & turnaround <Icon name="external" size={15}/>
    </a>}
    {service.id==='hackney-tennis-shop'&&<p className="access-note">Manor House · Piccadilly line, followed by a walk or onward bus. Route 393 serves Clissold Road on the south side of the park; walk through the park to the pavilion. <a href="https://tfl.gov.uk/bus/route/393/" target="_blank" rel="noreferrer">View route 393</a></p>}{service.id==='better-courses'&&<CentreProgramme/>}
    {parks.map(park=><button key={park.id} className="service-map-link" aria-haspopup="dialog" onClick={()=>onPark(park.id)}>
      <Icon name="court" size={19}/><span>{park.name}<small>Court booking, social tennis & coaching</small></span><Icon name="arrow" size={15}/>
    </button>)}
    {courtId&&<button className="service-map-link" onClick={()=>onCourt(courtId)}><Icon name="court" size={19}/><span>{hire?'Islington Tennis Centre':'Explore the court'}<small>{hire?'Court times, prices and booking':'Take a closer look at this venue'}</small></span><Icon name="arrow" size={17}/></button>}
    {service.id==='sweet-spot-stringer'?<button className="service-map-link" onClick={onFollowVan??onLocate}>
      <Icon name="van" size={20}/>
      <span>{followingVan?'Stop following the van':'Follow the miniature van'}
        <small>{followingVan?'Pan and zoom freely':'Keep the van in view as it moves'}</small>
      </span><Icon name="arrow" size={17}/>
    </button>:service.lat!==undefined&&<button className="service-map-link" onClick={onLocate}><Icon name="pin" size={19}/><span>{hire?'Find the centre on the map':service.kind==='gear'?'Visit the shop on the map':'Find on the map'}<small>{service.kind==='gear'&&!hire?'Fly to the shop’s approximate position':service.area}</small></span><Icon name="arrow" size={17}/></button>}
    {service.address&&<p className="address-line"><Icon name="pin" size={16}/>{service.address}</p>}
    <p className="access-note">{service.note}</p><details className="sources"><summary>Sources & details</summary><p>Checked {service.checked??(service.registeredCoach?COACHES_CHECKED:service.id==='better-courses'?'22 September 2026':HUB_VERIFIED_DATE)}. Confirm current services and arrangements with the provider.</p>{service.sources.map(source=><a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.label}<Icon name="external" size={12}/></a>)}</details>
  </div><div className="detail-actions"><a className="primary-button" href={service.url} target="_blank" rel="noreferrer">{service.actionLabel}<Icon name="external" size={17}/></a>{service.address&&<a className="directions-button" href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(service.address)}&travelmode=transit`} target="_blank" rel="noreferrer"><Icon name="pin" size={16}/> Get directions <Icon name="external" size={13}/></a>}<span>Opens the provider’s website</span></div></div>;
}

function routeStyle(route:BusRoute) {
  return {'--route-colour':route.color} as CSSProperties;
}

function BusDirectory({onRoute}:{onRoute:(id:string)=>void}) {
  return <div className="bus-directory">
    <div className="directory-heading">
      <h1 tabIndex={-1}>Bus routes</h1>
      <p>Follow a miniature bus to a tennis court.</p>
    </div>
    {[true, false].map(tour => {
      const routes = busRoutes.filter(r => supportsBusTour(r.id) === tour);
      if (!routes.length) return null;
      return <section key={String(tour)}>
        <h2>{tour ? 'Court tours' : 'Outside the map'}
          <span>{tour ? <><Icon name="clock" size={14}/>45 seconds</> : 'TfL information only'}</span>
        </h2>
        {routes.map(route => {
          const [start, end] = route.name.split(' → ');
          return <button key={route.id} className="bus-row" style={routeStyle(route)} data-route-id={route.id}
            onClick={() => onRoute(route.id)}>
            <span className="route-number">{route.id}</span>
            <span><strong>To {end}</strong><small>From {start}</small></span>
            <Icon name="arrow" size={17}/>
          </button>;
        })}
      </section>;
    })}
    <p className="bus-note">Tours cover local sections. Each route links to TfL for live travel information.</p>
  </div>;
}

export function BusRouteDetail({route,onBack,onView,rideUnavailable=false}:{rideUnavailable?:boolean;route:BusRoute;onBack:()=>void;onView:()=>void}) {
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    // The list and route share a scroll surface, including in short landscape.
    heading.current?.closest('.directory-panel')?.scrollTo({top:0});
    heading.current?.focus({preventScroll:true});
  }, [route.id]);
  const tour = supportsBusTour(route.id);
  return <div className="court-detail bus-detail" style={routeStyle(route)}>
    <button className="back-button" aria-label="All bus routes" onClick={onBack}><Icon name="back" size={17}/><span>All bus routes</span></button>
    <div className="detail-scroll">
      <div className="route-banner">
        <span className="route-number">{route.id}</span>
        <h1 ref={heading} tabIndex={-1}>{route.name}</h1>
      </div>
      {tour ? <>
        <button className="primary-button" onClick={onView}><Icon name="play" size={17}/>Start bus tour <small>45 sec</small></button>
        {rideUnavailable && <p className="access-note" role="status">The tour couldn’t start just now. Try Start bus tour again, or use TfL below for travel information.</p>}
      </> : <p className="access-note">This route is outside the miniature map. Use TfL for stops and live travel information.</p>}
      <p className="detail-description">{route.description}</p>
      <h2 className="small-heading">Selected stops</h2>
      <ol className="route-stops">{route.stops.map(stop => <li key={stop}>{stop}</li>)}</ol>
      {tour && <p className="access-note">The miniature ride follows a local section. For live arrivals and diversions, check TfL.</p>}
    </div>
    <div className="detail-actions">
      <a className={tour ? 'directions-button' : 'primary-button'} href={route.url} target="_blank" rel="noreferrer">Live travel information on TfL<Icon name="external" size={16}/></a>
      <span>Route snapshot checked {BUS_ROUTES_VERIFIED_DATE}</span>
    </div>
  </div>;
}
