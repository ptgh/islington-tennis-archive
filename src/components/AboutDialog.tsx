import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { VERIFIED_DATE } from '../data/venues';
import { CloseButton } from './CloseButton';
import { Icon, type IconName } from './Icon';
import './AboutDialog.css';

function Topic({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return <details>
    <summary><Icon name={icon} size={18}/>{title}<Icon name="plus" size={17}/></summary>
    {children}
  </details>;
}

export function AboutDialog({onClose}:{onClose:()=>void}) {
  const ref=useRef<HTMLDialogElement>(null);
  useLayoutEffect(()=>{
    const dialog=ref.current;
    dialog?.showModal();
    // Close while the dialog is still mounted so focus returns to its opener.
    return()=>dialog?.close();
  },[]);
  return <dialog ref={ref} className="about-dialog map-guide" aria-labelledby="about-heading" onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
    <header>
      <Icon name="ball" size={26}/><h2 id="about-heading">About Islington Tennis</h2>
      <CloseButton label="Close about the map" onClick={onClose}/>
    </header>
    <div className="map-guide-body">
      <p className="map-guide-title">A small world.<br/>A lot of tennis.</p>
      <p>Find your next court in the Tennis hub, or pick a court on the map to watch a miniature rally.</p>
      <Topic icon="rotate" title="Moving around the map">
        <p>Drag to move around. Scroll or pinch to zoom. To change the angle, drag with the right mouse button or drag with two fingers on a touchscreen.</p>
        <p>Open <strong>Map view &amp; gestures</strong> beside the zoom buttons. <strong>Face north</strong> keeps your place. <strong>Reset view</strong> takes you back to the starting view.</p>
        <p>With the map focused, use the arrow keys to move, + and − to zoom and Home to reset.</p>
      </Topic>
      <Topic icon="court" title="Courts and bookings">
        <p>We cover six venues in Islington, including four public bookable venues, a shared free-play court at Spa Fields and the school courts at Elizabeth Garrett Anderson. Coolhurst and Barbican are outside the borough.</p>
        <p>Some courts have restricted access. The directory includes publicly documented sites and may miss private or residential courts. Clubs sharing a venue count once.</p>
        <p>Booking links take you to the operator’s website. Check times, prices and eligibility there before you book and pay.</p>
      </Topic>
      <Topic icon="layers" title="How the map is made">
        <p>The cream line marks the Islington boundary. The borough overview and close-up streets use the same OpenStreetMap geography, retrieved on 30 October 2026, including boundary relation 51821.</p>
        <p>Streets, parks, building outlines and outdoor courts share one scale. Indoor courts sit inside their mapped halls. Some named courts belong to schools or private clubs. Check access before travelling.</p>
        <p>We use recorded heights and levels where available. Other heights, façades, roofs, planting and street furniture are illustrated. Traffic, boats, trains, people, wildlife and rallies are animations. Sun and moon times are estimates for Islington.</p>
      </Topic>
      <Topic icon="bus" title="Coaching, gear and travel">
        <p>Independent providers list current sessions, stock and prices on their websites. The bus tours use a simplified TfL route snapshot checked on 21 September 2026. Use official directions and check TfL for live travel information.</p>
      </Topic>
      <Topic icon="atlas" title="Tennis atlas and tournaments">
        <p>Open the Atlas to explore Wimbledon and The Queen’s Club. Each tournament has a source and review date. Visit the <a href="https://www.lta.org.uk/play/" target="_blank" rel="noreferrer">LTA</a> for ways to play and improve or browse the <a href="https://www.lta.org.uk/fan-zone/event-calendar/" target="_blank" rel="noreferrer">official tournament calendar</a>.</p>
      </Topic>
      <footer>
        <p>Venue sources are linked in each listing. Research checked {VERIFIED_DATE}.</p>
        <p>Islington, Wimbledon and Queen’s Club geometry © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>, available under the Open Database Licence.</p>
        <p>Powered by <a href="https://tfl.gov.uk/info-for/open-data-users/" target="_blank" rel="noreferrer">TfL Open Data</a>. Contains OS data © Crown copyright and database rights 2016. Geomni UK Map data © and database rights [2019].</p>
        <p>Inspired by <a href="https://avon.town/" target="_blank" rel="noreferrer">Avon’s miniature world</a>. Built as an independent local guide, with no affiliation to venues, the LTA or TfL.</p>
        <p>An iPhone game is in early development. <a href="https://www.pixelprismdesign.com/work/mini-tennis" target="_blank" rel="noopener">See Mini Tennis</a>.</p>
        <p>Designed and built by <a href="https://www.pixelprismdesign.com/work/islington-tennis" target="_blank" rel="noopener">Pixel Prism Design</a>.</p>
      </footer>
    </div>
  </dialog>;
}
