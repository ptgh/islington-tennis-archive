import type { CourtPlan } from './useCourtPlan';
import type { CourtForecast } from '../data/weather';
import type { CourtAvailability } from './useCourtAvailability';
import { CentreProgramme } from './CentreProgramme';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CourtBooking } from './CourtBooking';
import { accessLabels, VERIFIED_DATE, type Venue } from '../data/venues';
import { courtApproaches, walkingDirections } from '../data/courtApproaches';
import { Icon } from './Icon';
import './CourtApproach.css';

export function CourtDetail({venue,forecast,saved,saveError,onSave,availability,plan,onPlan,onBack,onVisit,onMiniTennis,coaching,onCoaching,onPlay,onMappedHighbury,initialBooking=false,onBookingClose}:{saved:boolean;saveError:boolean;onSave:()=>void;availability:CourtAvailability;forecast?:CourtForecast;plan:CourtPlan;onPlan:()=>void;initialBooking?:boolean;onBookingClose?:()=>void;onMappedHighbury?:(view:'north'|'all')=>void;venue:Venue;onBack:()=>void;onVisit:()=>void;onMiniTennis:()=>void;coaching:{id:string;name:string;registeredCoach?:boolean;phone?:string}[];onCoaching:(id:string)=>void;onPlay?:()=>void}) {
  const heading=useRef<HTMLHeadingElement>(null);
  const [booking,setBooking]=useState(initialBooking);
  useLayoutEffect(()=>{document.getElementById('court-browser')?.scrollTo({top:0});},[venue.id,booking]);
  useEffect(()=>{setBooking(initialBooking);},[venue.id,initialBooking]);
  useEffect(()=>{if(!booking)heading.current?.focus({preventScroll:true});},[venue.id,booking]);
  const directions=`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(venue.name+' '+venue.address)}&travelmode=transit`;
  const approach=courtApproaches[venue.id];
  if(booking) return <CourtBooking forecast={forecast} venue={venue} plan={plan} availability={availability} onBack={()=>{setBooking(false);onBookingClose?.();}}/>;
  const watch=venue.access==='public'||venue.id==='barbican';
  const bookingLabel=venue.action==='book'?'Hours, prices & booking':venue.action==='visit'?'Hours & free play':'Hours & access';
  const isCentre=venue.id==='islington-tennis-centre';
  return <div className="court-detail venue-detail">
    <div className="detail-scroll">
      <div className="venue-top">
        <button className="back-button" onClick={onBack}><Icon name="back" size={16}/> All courts</button>
        <div className={`access-label ${venue.access!=='public'?'restricted':''}`}><span/>{venue.action==='visit'?'Free play':accessLabels[venue.access]}</div>
      </div>
      <div className="venue-name-line">
        <h1 ref={heading} tabIndex={-1}>{venue.name}</h1>
        <button className="save-court" aria-pressed={saved} aria-label={`${saved?'Unsave':'Save'} ${venue.name}`} onClick={onSave}>{saved?'★':'☆'}</button>
      </div>
      {saveError&&<small role="status">Favourite changes apply to this visit only.</small>}
      <p className="detail-area">{venue.area}{venue.nearby?' · Outside Islington':''}</p>
      <div className="venue-actions">
        <button className="primary-button" onClick={()=>setBooking(true)}>{bookingLabel}<Icon name="arrow" size={16}/></button>
        <a href={directions} target="_blank" rel="noreferrer">Directions <Icon name="external" size={14}/></a>
      </div>
      {onMappedHighbury&&<button className="mapped-highbury-open" onClick={()=>onMappedHighbury('north')}><Icon name="rotate" size={17}/> Explore north courts in 3D <Icon name="arrow" size={16}/></button>}
      <dl className="court-facts">
        <div><dt>Courts</dt><dd>{venue.summary.split(' · ')[0]}</dd></div>
        <div><dt>Surface</dt><dd>{venue.surface}</dd></div>
        <div><dt>Lighting</dt><dd>{venue.lighting}</dd></div>
      </dl>
      <p className="detail-description">{venue.description}</p>
      <div className="venue-play">
        <button className="court-visit-button" onClick={onVisit} aria-label={`${watch?'Watch a miniature rally':'Explore the miniature'} at ${venue.name}`}><Icon name="play" size={16}/>{watch?'Watch a rally':'Explore the map'}</button>
        <button className="mini-tennis-launch" aria-haspopup="dialog" onClick={onMiniTennis}><Icon name="ball" size={17}/>Play mini tennis</button>
      </div>
      {onMappedHighbury&&<button className="mapped-highbury-open" onClick={()=>onMappedHighbury('all')}><Icon name="pin" size={16}/> Focus court groups on map <Icon name="arrow" size={15}/></button>}
      {venue.action==='book'&&venue.access==='public'&&<button className="venue-partners" aria-haspopup="dialog" onClick={event=>{event.currentTarget.focus({preventScroll:true});onPlan();}}><Icon name="atlas" size={17}/> Plan a hit here <Icon name="arrow" size={16}/></button>}
      {onPlay&&<button className="venue-partners" onClick={onPlay}><Icon name="people" size={17}/> Find people to play with <Icon name="arrow" size={16}/></button>}
      <details className="venue-section">
        <summary>Getting there</summary>
        <p className="address-line"><Icon name="pin" size={16}/>{venue.address}</p>
        <div className="station-detail"><span className="roundel" aria-hidden="true"/><div><strong>{venue.station}</strong><span>{venue.stationLines}</span></div></div>
        {approach&&<section className="court-approach" aria-label="Arriving on foot">
          <span className="court-approach__eyebrow">FROM THE STATION</span>
          <div className="court-approach__route"><strong>{approach.station}</strong><span aria-hidden="true">→</span><strong>{approach.arrival}</strong></div>
          {approach.guidance.map(item=><p key={item}>{item}</p>)}
          <a className="court-approach__directions" href={walkingDirections(approach)} target="_blank" rel="noreferrer">Open walking directions <Icon name="external" size={13}/></a>
          <a className="court-approach__source" href={approach.source.url} target="_blank" rel="noreferrer">{approach.source.label} <Icon name="external" size={12}/></a>
          <small>Directions open in Google Maps. {venue.action==='book'?'Check your booked court number and the current entrance before travelling.':'Check the entrance before travelling.'}</small>
        </section>}
      </details>
      {(coaching.length>0||isCentre)&&<details className="venue-section">
        <summary>Coaching & sessions</summary>
        {isCentre&&<CentreProgramme profiles={coaching.filter(provider=>provider.registeredCoach)} onCoaching={onCoaching}/>}
        {coaching.filter(provider=>!isCentre||!provider.registeredCoach).map(provider=><button key={provider.id} className="coaching-link" onClick={()=>onCoaching(provider.id)}><Icon name="ball" size={16}/> {provider.name} <Icon name="arrow" size={15}/></button>)}
      </details>}
      {isCentre&&<details className="venue-section"><summary>When to play · off-peak guide</summary><p>Adult tennis off-peak hours are weekdays 09:00–12:00 and 14:00–16:00, plus Friday–Sunday 19:00–22:00.</p><p>Junior tennis off-peak hours are weekdays 07:00–18:00 and all weekend. Outside these hours, adult prices apply.</p><p>These are the operator’s pricing bands, not measured busy times or a guarantee of free courts. Live availability remains with Better.</p><a href="https://www.better.org.uk/leisure-centre/london/islington/islingtontc/prices" target="_blank" rel="noreferrer">Better’s published times · checked 25 September 2026 <Icon name="external" size={12}/></a></details>}
      <details className="venue-section"><summary>Sources & details</summary><p>Checked {VERIFIED_DATE}. Map positions are approximate. Confirm access and facilities with the venue before travelling.</p>{venue.sources.map(source=><a key={source.url} href={source.url} target="_blank" rel="noreferrer">{source.label}<Icon name="external" size={12}/></a>)}</details>
    </div>
  </div>;
}
