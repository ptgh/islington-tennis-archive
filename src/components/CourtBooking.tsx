import { localWindow, type CourtPlan } from './useCourtPlan';
import { timetableForDay } from '../data/courtInvites';
import type { CourtForecast } from '../data/weather';
import type { CourtAvailability } from './useCourtAvailability';
import { useEffect, useRef } from 'react';
import { accessLabels, type Venue } from '../data/venues';
import { Icon } from './Icon';
import { LiveCourtTimes } from './LiveCourtTimes';

/** Hours, prices and the official booking link for one court, in the court panel style. */
export function CourtBooking({venue,availability,forecast,plan,onBack}:{venue:Venue;forecast?:CourtForecast;availability:CourtAvailability;plan:CourtPlan;onBack:()=>void}) {
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{heading.current?.focus({preventScroll:true});},[venue.id]);
  const sameVenue=plan.venueId===venue.id;
  const chosen=sameVenue?plan.chosen:undefined;
  const tomorrow=sameVenue&&!plan.startId&&plan.period==='tomorrow';
  const day=chosen?.start??(tomorrow?localWindow('tomorrow',availability.now).start:undefined);
  const timetable=(link:string)=>day===undefined?link:timetableForDay(link,day);
  const booking=venue.bookingUrl??venue.actionUrl;
  const url=chosen?.url??(venue.timetables?booking:timetable(booking));
  return <div className="court-detail">
    <button className="back-button" onClick={onBack}><Icon name="back" size={17}/> {venue.name}</button>
    <div className="detail-scroll">
      <div className={`access-label ${venue.access!=='public'?'restricted':''}`}><span/>{accessLabels[venue.access]}</div>
      <h1 ref={heading} tabIndex={-1}>{venue.action==='book'?'Book ':''}{venue.name}</h1>
      <p className="detail-area">{venue.area}</p>
      {venue.timetables && <nav className="court-approach" aria-label="Better tennis timetables">
        <span className="court-approach__eyebrow">BETTER TIMETABLES</span>
        <div className="court-timetables">{venue.timetables.map(({label,url})=>
          <a key={url} href={timetable(url)} target="_blank" rel="noreferrer">{label}<Icon name="external" size={13}/></a>
        )}</div>
      </nav>}
      <LiveCourtTimes forecast={forecast} venue={venue} plan={plan} availability={availability}/>
      <section className="court-approach" aria-label="Opening hours">
        <span className="court-approach__eyebrow">OPENING HOURS</span>
        <p>{venue.hours??'Opening hours are not published. Check the official site.'}</p>
      </section>
      <section className="court-approach" aria-label="Prices">
        <span className="court-approach__eyebrow">PRICES</span>
        <p>{venue.fees??'Prices are not published. Check the official site.'}</p>
        {venue.pricesUrl&&<a className="court-approach__source" href={venue.pricesUrl} target="_blank" rel="noreferrer">{venue.action==='visit'?'Park opening times':'Official prices'}{venue.pricesChecked?` · checked ${venue.pricesChecked}`:''} <Icon name="external" size={12}/></a>}
      </section>
      <p className="access-note">{venue.accessNote}</p>
    </div>
    <div className="detail-actions"><a className="primary-button" href={url} target="_blank" rel="noreferrer">{venue.bookingLabel??venue.actionLabel}<Icon name="external" size={17}/></a>{venue.action==='book'&&<span>Bookings and live availability are handled on the official site</span>}</div>
  </div>;
}
