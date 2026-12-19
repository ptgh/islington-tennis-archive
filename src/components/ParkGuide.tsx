import { parkGuides, type ParkGuide } from '../data/parkGuides';
import type { LocalActions } from './AtlasLocal';
import { MessageDraft } from './CourtMessage';
import { Icon } from './Icon';

export function NearbyParks({park,choose,onHub}:{park:ParkGuide;choose:(id:string)=>void;onHub:LocalActions['onHub']}) {
  return <div className="atlas-local atlas-parks">
    <section aria-labelledby="park-heading">
      <span className="atlas-eyebrow">NEAR ISLINGTON · {park.borough.toUpperCase()}</span>
      <h3 id="park-heading">Court booking</h3>
      <select className="tennis-choice" aria-label="Choose a nearby park" value={park.id} onChange={e=>choose(e.target.value)}>
        {parkGuides.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
      <div className="park-scene">
        <img src="/tour-parks.webp" alt="" width="480" height="320"/>
        <button className="text-button" onClick={()=>onHub('map',park.id)}><Icon name="play" size={16}/>Watch a rally here<Icon name="arrow" size={14}/></button>
      </div>
      <div className="park-access" aria-live="polite">
        <strong>{park.operator}</strong>
        <p>{park.note}</p>
      </div>
      <a className="primary-button" href={park.booking} target="_blank" rel="noreferrer">
        Check courts on ClubSpark <Icon name="external" size={16}/>
      </a>
      <a className="text-button" target="_blank" rel="noreferrer" href={park.info}>
        {park.id==='parliament-hill'?'Register for Pay & Play':'Venue information'} <Icon name="external" size={14}/>
      </a>
    </section>
    <section aria-labelledby="park-people">
      <span className="atlas-eyebrow">{park.name.toUpperCase()}</span>
      <h3 id="park-people">People & services</h3>
      {[park.players,park.lessons].map(link=><a key={link.url} className="atlas-local-row" href={link.url} target="_blank" rel="noreferrer">
        <Icon name={link===park.players?'people':'person'} size={20}/>
        <span><strong>{link.label}</strong><small>{link.detail}</small></span><Icon name="external" size={15}/>
      </a>)}
      <button className="atlas-local-row" onClick={()=>park.shopId?onHub('park-shop',park.id):onHub('gear')}>
        <Icon name="bag" size={20}/>
        <span><strong>{park.shopId?'Clissold Park pavilion':'Gear & stringing'}</strong>
          <small>{park.shopId?'Racquet and ball hire, shop & restringing':'Browse nearby tennis shops and services'}</small></span>
        <Icon name="arrow" size={15}/>
      </button>
      <MessageDraft key={park.id} kind="play" venue={park}
        initial={`Fancy a hit at ${park.name}? What day and time would suit you? We still need to book.\n\n${park.booking}`}/>
      <p>Check times and prices with {park.operator}. These courts use a separate booking system from Islington’s Better venues.</p>
    </section>
  </div>;
}
