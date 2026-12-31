import {useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import {boroughAmenities} from '../data/boroughAmenities';
import {stationArrival} from '../data/stationEntrances';
import {tubeConnections} from '../data/transit';
import {mapResultKeys} from './DirectorySearch';
import {CloseButton} from './CloseButton';
import {Icon} from './Icon';
import {searchPlaces, searchStreetLife, streetScenes, type SceneKind, type PlaceGroup} from './placeSearch';
import './BoroughDiscovery.css';

const groups = {
  landmarks: {label:'Landmarks', icon:'landmark'},
  parks: {label:'Parks & gardens', icon:'tree'},
  stations: {label:'Stations', icon:'train'},
  stops: {label:'Bus stops', icon:'bus'},
} as const;
const pageSize = 30;
export type LocatedPlace = {name:string; lat:number; lng:number};
type Page = PlaceGroup | 'life';
type Props = {
  selected:LocatedPlace | null;
  onLocate:(lat:number, lng:number, zoom:number, name:string) => void;
  onClose:() => void;
  children:ReactNode;
  touring:boolean;
  onFindLife:(kind:SceneKind, label:string) => boolean;
};

export function BoroughDiscovery({selected, onLocate, onClose, children, touring, onFindLife}: Props) {
  const [lifeError, setLifeError] = useState(false);
  const [group, setGroup] = useState<Page>();
  const [query, setQuery] = useState('');
  const [featured, setFeatured] = useState(true);
  const [limit, setLimit] = useState(pageSize);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const searching = !!query.trim();
  const results = group === 'life' ? [] : searchPlaces(query, group, !searching && featured);
  const scenes = group === 'life' ? streetScenes : !group && searching ? searchStreetLife(query) : [];
  const count = results.length + scenes.length;
  const title = group === 'life' ? 'Street life' : group ? groups[group].label : 'Explore Islington';

  function resetList() {
    setLifeError(false);
    setLimit(pageSize);
    if (list.current) {
      list.current.scrollTop = 0;
      list.current.parentElement?.scrollTo({top:0});
    }
  }
  function browse(next?: Page) {
    setGroup(next);
    setQuery('');
    resetList();
  }

  // Move focus as the category mounts. A deferred frame can steal the first
  // keystrokes from someone already typing into the persistent search field.
  const previousGroup = useRef(group);
  useLayoutEffect(() => {
    if (group === previousGroup.current) return;
    const previous = list.current?.querySelector<HTMLButtonElement>('[data-group="' + previousGroup.current + '"]');
    previousGroup.current = group;
    (previous ?? heading.current)?.focus();
  }, [group]);

  function search(value:string) {
    setQuery(value);
    resetList();
  }

  const sceneRows = <>
    {lifeError && <p role="status">This scene needs the 3D map. Try again when it has loaded.</p>}
    {scenes.map(([kind,label,detail,icon]) => <button key={kind} className="places-group places-scene"
      data-scene={kind} onClick={() => { if (!onFindLife(kind,label)) { resetList(); setLifeError(true); } }}>
      <span><Icon name={icon} size={19}/></span>
      {label}<small>{group ? detail : 'Street life'}</small><Icon name="arrow" size={17}/>
    </button>)}
  </>;

  return <section id="places-panel" className="places-panel" aria-labelledby="places-title" onKeyDown={event => {
    if (event.key !== 'Escape') {
      if (searching || event.key !== 'Enter') mapResultKeys(event,'.places-group, .places-result > button, .places-more');
      return;
    }
    if (!query && !group) return;
    event.preventDefault();
    event.stopPropagation();
    if (query) { search(''); input.current?.focus(); }
    else browse();
  }}>
    <div className="places-head">
      {group && <button aria-label="All places" onClick={() => browse()}><Icon name="back" size={20}/></button>}
      <h2 id="places-title" ref={heading} tabIndex={-1}>{title}</h2>
      <CloseButton label="Close places" onClick={onClose}/>
    </div>
    {group !== 'life' && <div className="places-search">
      <Icon name="search" size={18}/>
      <input ref={input} type="search" aria-label={group ? 'Search ' + title : 'Search all places'}
        placeholder={group ? 'Search ' + title.toLowerCase() : 'Search all places'}
        value={query} onChange={e => search(e.target.value)}/>
      {query && <button aria-label="Clear search" onClick={() => { search(''); input.current?.focus(); }}><Icon name="close" size={17}/></button>}
    </div>}
    <div className="places-content" ref={list}>
      {group === 'life' ? <>
        <p>Follow the miniatures through Islington. Choosing foxes switches the map to night.</p>
        <div className="places-scenes">{sceneRows}</div>
      </> : !group && !searching ? <>
        {touring && children}
        {(Object.keys(groups) as PlaceGroup[]).map(id => <button className="places-group" key={id} data-group={id} onClick={() => browse(id)}>
          <span><Icon name={groups[id].icon} size={19}/></span>
          {groups[id].label}<small>{searchPlaces('', id).length}</small><Icon name="arrow" size={17}/>
        </button>)}
        <button className="places-group" data-group="life" onClick={()=>browse('life')}>
          <span><Icon name="people" size={19}/></span>
          Street life<small>{streetScenes.length} scenes</small><Icon name="arrow" size={17}/>
        </button>
        {!touring && children}
        <details className="places-note">
          <summary>About the map <Icon name="plus" size={16}/></summary>
          <p>OpenStreetMap snapshot · {boroughAmenities.checked}. Street furniture and emergency miniatures are illustrative.</p>
        </details>
      </> : <>
        {group === 'parks' && !searching && <div className="places-filter">
          {[true, false].map(value => <button key={String(value)} aria-pressed={featured === value}
            onClick={() => { setFeatured(value); resetList(); }}>{value ? 'Featured' : 'All green spaces'}</button>)}
        </div>}
        {group === 'stations' && <details className="places-note">
          <summary>Tube connections <Icon name="plus" size={16}/></summary>
          {tubeConnections.map(route => <div className="connection" key={route.name}>
            <strong style={{borderLeftColor:route.color}}>{route.name}</strong><p>{route.stops.join(' → ')}</p>
          </div>)}
          <p>For orientation. <a href="https://tfl.gov.uk/plan-a-journey/" target="_blank" rel="noreferrer">Plan a journey with TfL ↗</a></p>
        </details>}
        {group === 'parks' && <p>Points are approximate. Entrances and hours vary. <a href="https://www.islington.gov.uk/physical-activity-parks-and-trees/parks-and-green-space/your-local-parks" target="_blank" rel="noreferrer">Council park information ↗</a></p>}
        {group === 'stops' && <p>Recorded stops. For live travel, use the <a href="https://tfl.gov.uk/maps/bus" target="_blank" rel="noreferrer">TfL bus map ↗</a></p>}
        <p role="status">{count ? count + (count === 1 ? ' result' : ' results') : 'No matches. Try a shorter name or another street.'}</p>
        {results.slice(0, limit).map(item => {
          const id = [item.group, item.lat, item.lng, item.name].join('/');
          // A station pin can be at its entrance. Repeated stop names still need coordinates.
          const arrival = selected?.name === item.name && stationArrival(item.name, item.lat, item.lng);
          const current = arrival && arrival.lat === selected.lat && arrival.lng === selected.lng;
          const showDetail = !(group === 'landmarks' || (group === 'parks' && item.detail === 'Green space'));
          const source = item.url?.includes('tfl.gov.uk') ? 'TfL routes and arrivals' : 'Source';
          return <div className="places-result" key={id} aria-current={current ? 'location' : undefined}>
            <button onClick={() => onLocate(item.lat, item.lng, item.zoom, item.name)}>
              <Icon name={current ? 'check' : groups[item.group].icon} size={17}/>
              <span>{item.label}{showDetail && <small>{item.detail}</small>}</span>
            </button>
            {item.url && <a href={item.url} target="_blank" rel="noreferrer" title={source}
              aria-label={source + ' for ' + item.name}><Icon name="external" size={15}/></a>}
          </div>;
        })}
        {sceneRows}
        {limit < results.length && <button className="places-more" onClick={() => {
          setLimit(limit + pageSize);
          requestAnimationFrame(() => list.current?.querySelectorAll<HTMLButtonElement>('.places-result button')[limit]?.focus());
        }}>Show more <Icon name="plus" size={16}/></button>}
      </>}
    </div>
  </section>;
}
