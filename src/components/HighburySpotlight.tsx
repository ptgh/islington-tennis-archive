import { useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './Icon';

const film='/map/highbury-last-light.mp4';

export function HighburyFilmLink() {
  return <a className="highbury-film-link" href={film} target="_blank" rel="noreferrer"
    aria-label="Watch Highbury Spotlight, 8 second film, in a new tab">
    <span><Icon name="play" size={16}/></span>
    Highbury Spotlight <small>8 sec</small><Icon name="external" size={13}/>
  </a>;
}

export function HighburySpotlight({onExplore}:{onExplore:()=>void}) {
  const [open,setOpen]=useState(false);
  const figure=useRef<HTMLElement>(null);
  useLayoutEffect(()=>{if(open)figure.current?.scrollIntoView({block:'nearest'});},[open]);
  return <section className="venue-spotlight" aria-label="Highbury Spotlight">
    <details onToggle={event=>setOpen(event.currentTarget.open)}>
      <summary><Icon name={open?'close':'play'} size={16}/>Highbury Spotlight <small>Film · 8 sec</small></summary>
      {open?<figure ref={figure}>
        <video controls playsInline muted preload="none" poster="/map/highbury-last-light.jpg"
          src={film} width="1040" height="468"
          aria-label="Last light at Highbury Fields. A silent 3D view glides above the courts, then moves close to a tennis ball beside the service line."/>
        <figcaption>
          <a href={film} target="_blank" rel="noreferrer" aria-label="Open Last Light film in a new tab">Last Light · Open film <Icon name="external" size={12}/></a>
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
        </figcaption>
      </figure>:null}
    </details>
    <button onClick={onExplore}><Icon name="rotate" size={17}/>Explore north courts in 3D<Icon name="arrow" size={16}/></button>
  </section>;
}
