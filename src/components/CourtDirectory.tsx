import { useLayoutEffect, useRef } from 'react';
import { DirectorySearch } from './DirectorySearch';
import { Icon } from './Icon';
import type { Filter, Venue } from '../data/venues';
import { CourtPlanner, CourtComparison, listedTimeLabel } from './CourtPlanner';
import type { CourtAvailability } from './useCourtAvailability';
import type { PlannerPreferences } from '../data/courtPlanner';
import { DEFAULT_PLANNER } from '../data/courtPlanner';

interface Props {
  planner:PlannerPreferences;onPlanner:(value:PlannerPreferences)=>void;plannerError:boolean;availability:CourtAvailability;compareIds:string[];onCompare:(id:string)=>void;onClearCompare:()=>void;
  facility:string;onFacility:(value:string)=>void;
  favourites:string[];onFavourite:(id:string)=>void;savedOnly:boolean;onSavedOnly:(value:boolean)=>void;saveError:boolean;
  results: Venue[]; allVenues: Venue[]; query:string; onQuery:(value:string)=>void;
  filter:Filter; onFilter:(value:Filter)=>void;
  onAvailability:(id:string)=>void;onSelect:(id:string)=>void; onAbout:()=>void;
}
export function CourtDirectory({facility,onFacility,results,allVenues,query,onQuery,filter,onFilter,onSelect,onAbout,favourites,onFavourite,savedOnly,onSavedOnly,saveError,planner,onPlanner,plannerError,availability,compareIds,onCompare,onClearCompare,onAvailability}:Props) {
  // The comparison grows above the list. Keep the tapped control in place
  // on browsers that don't anchor the scroll position automatically.
  const anchor=useRef<{button:HTMLButtonElement;top:number}|null>(null);
  function toggleComparison(id:string,button:HTMLButtonElement){
    anchor.current={button,top:button.getBoundingClientRect().top};
    onCompare(id);
  }
  useLayoutEffect(()=>{
    if(!anchor.current)return;
    const {button,top}=anchor.current;
    anchor.current=null;
    const shift=button.getBoundingClientRect().top-top;
    if(shift)button.closest('.directory-panel')?.scrollBy({top:shift});
  },[compareIds]);

  const refinements=[facility==='indoor'?'Indoor':facility==='floodlit'?'Floodlit':'',planner.period==='tonight'?'This evening':planner.period==='tomorrow'?'Tomorrow':'',planner.after?`After ${planner.after}`:'',planner.listedOnly?'Listed times only':'',savedOnly?'Favourites only':''].filter(Boolean);
  const hasFilters=filter!=='all'||refinements.length>0;
  const count=`${results.length} ${results.length===1?'place':'places'}`;
  const list=useRef<HTMLDivElement>(null);
  function clearFilters(){onFilter('all');onFacility('all');onSavedOnly(false);onPlanner({...DEFAULT_PLANNER});}
  return <>
    <div className="directory-heading court-heading">
      <h1 tabIndex={-1}>Find a court</h1>
    </div>
    <div className="directory-tools">
      <div className="court-search-line">
        <DirectorySearch id="court-search" label="Search courts or neighbourhoods" placeholder="Court or area" value={query} onChange={onQuery}/>
        <button className="jump-to-courts" disabled={!results.length} aria-label={`Show ${count} to play`} onClick={()=>{
          const first=list.current?.querySelector<HTMLButtonElement>('.court-row');
          first?.focus({preventScroll:true});
          first?.scrollIntoView({block:'start'});
        }}>{count} <Icon name="arrow" size={15} style={{rotate:'90deg'}}/></button>
      </div>
      <div className="filters" role="group" aria-label="Court access filters">
        {([['all','All courts'],['public','Public'],['restricted','Other access']] as const).map(([id,label])=><button key={id} aria-pressed={filter===id} onClick={()=>onFilter(id)}>{label}</button>)}
      </div>

      <details className="directory-refinements" onToggle={({ target }) => {
        // Reveal either set of choices inside the sheet, below the sticky tabs.
        if (!(target instanceof HTMLDetailsElement) || !target.open) return;
        target.scrollIntoView({ block: 'nearest' });
        // On very short screens only the heading may fit. Prioritise the first control.
        target.querySelector('input, button')?.scrollIntoView({ block: 'nearest' });
      }}><summary>More filters<small>{refinements.length?refinements.join(' · '):'Facilities, time & favourites'}</small></summary>
      <fieldset className="facility-options"><legend>Facilities</legend><div>{[['all','Any'],['indoor','Indoor'],['floodlit','Floodlit']].map(([value,label])=><label key={value}><input type="radio" name="court-facility" value={value} checked={facility===value} onChange={()=>onFacility(value)}/><span>{label}</span></label>)}</div></fieldset>
      {facility!=='all'&&<small className="saved-note">Facilities describe the venue. Listed times may include other court types; confirm your chosen court with the operator.</small>}
      <CourtPlanner preferences={planner} onChange={onPlanner} storageError={plannerError} availability={availability} savedCount={favourites.length} savedWithTimes={favourites.filter(id=>availability.next[id]).length}/>
      <label className="saved-filter"><input type="checkbox" checked={savedOnly} onChange={e=>onSavedOnly(e.target.checked)}/> Favourite courts only</label><small className="saved-note">{saveError?'Browser storage unavailable — saved for this visit only.':'Favourites saved on this browser.'}</small>
      </details>
    </div>
    <CourtComparison venues={allVenues.filter(venue=>compareIds.includes(venue.id))} availability={availability} onClear={onClearCompare} onDetails={onSelect} onAvailability={onAvailability}/>
    <div className="results-heading"><span role="status">{count} to play</span><span>{hasFilters&&<button className="text-button" onClick={clearFilters}>Clear filters</button>}{compareIds.length>0?<button className="text-button" onClick={()=>document.querySelector('.court-comparison')?.scrollIntoView({block:'start'})}>View comparison ({compareIds.length})</button>:null}</span></div>
    <div ref={list} className="court-list" aria-label="Tennis court results" aria-live="polite">
      {results.map(venue=><div className="saved-court-row" key={venue.id}><button className="court-row" key={venue.id} data-venue-id={venue.id} onClick={()=>onSelect(venue.id)}>
        <span className={`court-icon ${venue.access!=='public'?'restricted':''}`}><Icon name="court" size={27}/></span>
        <span className="court-row-copy"><span className="court-name">{venue.name}</span><span className="court-summary">{venue.summary}</span>{venue.action!=='visit'&&<span className="court-row-time">{listedTimeLabel(venue,availability)}</span>}{venue.nearby&&<span className="outside-label">{venue.area}</span>}</span>
        <span className="court-row-number">{String(allVenues.indexOf(venue)+1).padStart(2,'0')}</span>
        <Icon name="arrow" size={18}/>
      </button>
      <div className="court-row-tools">
        <button className="save-court" aria-pressed={favourites.includes(venue.id)} aria-label={`${favourites.includes(venue.id)?'Unsave':'Save'} ${venue.name}`} onClick={()=>onFavourite(venue.id)}>{favourites.includes(venue.id)?'★':'☆'}</button>
        <button className="compare-court" aria-pressed={compareIds.includes(venue.id)} aria-label={`${compareIds.includes(venue.id)?'Remove':'Compare'} ${venue.name}`}
          disabled={compareIds.length>=3&&!compareIds.includes(venue.id)} onClick={event=>toggleComparison(venue.id,event.currentTarget)}>
          {compareIds.includes(venue.id)?<><Icon name="check" size={14}/>Added</>:'Compare'}
        </button>
      </div>
      </div>)}
      {!results.length&&<div className="empty-state"><Icon name="search" size={26}/><h2>{planner.listedOnly?availability.loading?'Checking listed times…':'No listed times matched':'No courts found'}</h2><p>{planner.listedOnly?'This does not confirm that courts are full. Try a different window or check the operator.':'Try another place or reset your filters.'}</p><button className="text-button" onClick={()=>{onQuery('');clearFilters();}}>Reset search <Icon name="arrow" size={16}/></button></div>}
    </div>
    <div className="directory-footer"><span>Good places. More play.</span><button onClick={onAbout} aria-label="About directory coverage"><Icon name="info" size={16}/></button></div>
  </>;
}
