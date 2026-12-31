import { MapViewControl } from './components/MapViewControl';
import { MapLayers } from './components/MapLayers';
import { MapStations } from './components/MapStations';
import {stationArrival} from './data/stationEntrances';
import { parkGuide } from './data/parkGuides';
import { drillProposal, isPracticeDrill, localWeek, plannedDay, type PracticeDrill } from './data/localWeek';
import type { BookingComparison, BookingProposal } from './data/nearbyBookings';
import { MapCourts } from './components/MapCourts';
import { chooseMiniCourt, type MiniCourt } from './scene/miniCourt';
import { courtViews, courtsNearVenue, otherCourtPins, watchableCourts } from './scene/boroughGeometry';
import { startWithMapDetails, useVisibleViewport } from './components/useVisibleViewport';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TownMap, type TownMapHandle } from './components/TownMap';
import { CourtDirectory } from './components/CourtDirectory';
import { CourtDetail } from './components/CourtDetail';
import { AboutDialog } from './components/AboutDialog';
import { HubDirectory, HubNavigation, ServiceDetail, BusRouteDetail } from './components/HubDirectory';
import { MapCredit } from './components/MapCredit';
import { Icon } from './components/Icon';
import { bookableVenues, filterVenues, type Filter } from './data/venues';
import { hubServices, matchingServices, servicesForVenue, type HubSection } from './data/hub';
import { busRoutes } from './data/busRoutes';
import { PlayDirectory, PlayDetail } from './components/PlayTogether';
import { playOpportunities, filterPlayOpportunities, playVenueCounts, type PlayFilter } from './data/play';
import './hub.css';
import './play.css';
import './living-map.css';
import type { WeatherSceneKind } from './scene/createWeather';
import { borough } from './data/borough';
import { parseFavourites } from './data/favourites';
const venues=borough.venues;
const courtList=watchableCourts(venues);
import { MapPlaces } from './components/MapPlaces';
import { forecastAtStart, type CourtForecast } from './data/weather';
import type { CourtStart } from './data/courtInvites';
import { freeLabel } from './data/freeCourts';
import { Weather } from './components/Weather';
import type { LocalDestination } from './components/AtlasLocal';
import { TennisAtlas } from './components/TennisAtlas';
import { RacquetStudio } from './components/RacquetStudio';
import { MiniTennis } from './components/MiniTennis';
import { CourtPractice } from './components/CourtPractice';
import { LightingControl } from './components/LightingControl';
import { skyPosition } from './scene/sceneAtmosphere';
import { AskIslington } from './components/AskIslington';
import { threadIdFromHash } from './data/askThreads';
import { LoadingScreen } from './components/LoadingScreen';
import { QualityControl } from './components/QualityControl';
import { DEFAULT_VIEW_SETTINGS } from './data/viewQuality';
import { AccountCircle } from './components/AccountCircle';
import { CourtMessage } from './components/CourtMessage';
import { useCourtPlan } from './components/useCourtPlan';
import { useCourtAvailability } from './components/useCourtAvailability';
import { playWindow, parsePlannerPreferences } from './data/courtPlanner';
import { TrafficCameras } from './components/TrafficCameras';
import { cameraInMap, type TrafficCamera } from './data/trafficCameras';
import { useTrafficCameras } from './components/useTrafficCameras';

/** North-up inset of the mapped footprints. The select remains the whole tap target. */
function CourtInset({views,selected}:{views:ReturnType<typeof courtViews>;selected?:number}){
  const active=views.find(c=>c.id===selected);
  // Show the neighbouring courts at close range, even at sites with widely separated banks.
  const cluster=active?views.filter(c=>Math.hypot(c.x-active.x,c.z-active.z)<5.5):views;
  const points=cluster.flatMap(c=>c.points);
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
  const left=Math.min(...xs),top=Math.min(...zs);
  const width=Math.max(...xs)-left,height=Math.max(...zs)-top;
  const margin=Math.max(width,height)*.06;
  return <svg aria-hidden="true" viewBox={`${left-margin} ${top-margin} ${width+2*margin} ${height+2*margin}`}>
    {cluster.map(c=><g key={c.id} transform={`translate(${c.x} ${c.z}) rotate(${-c.rotation*180/Math.PI})`}>
      <rect x={-c.width/2} y={-c.depth/2} width={c.width} height={c.depth}
        fill={active===c?'#b85632':active?'#528372':'#225e53'} stroke="#eef2e7" strokeWidth=".65" vectorEffect="non-scaling-stroke"/>
      {active&&<path d={`M ${-c.width/2} 0 h ${c.width}`} stroke="#eef2e7" strokeWidth=".75" vectorEffect="non-scaling-stroke"/>}
    </g>)}
  </svg>;
}

function activeMapTrigger(){
  return document.querySelector<HTMLButtonElement>('.app :is(.pill,.icon-button)[aria-expanded="true"][aria-controls]');
}
type MapCard='places'|'forecast'|'time'|'quality'|'cameras'|'view'|'layers'|'courts'|'stations'|'mini-tennis';

export default function App() {
  useVisibleViewport();
  const [viewSettings,setViewSettings]=useState(DEFAULT_VIEW_SETTINGS);
  const [forecast,setForecast]=useState<CourtForecast>();
  const [weather,setWeather]=useState<WeatherSceneKind>('clear');
  const [windMph,setWindMph]=useState<number>();
  const changeWeather=useCallback((kind:WeatherSceneKind,wind?:number)=>{setWeather(kind);setWindMph(wind);},[]);
  const map=useRef<TownMapHandle>(null);
  const [favourites,setFavourites]=useState<string[]>(()=>{try{return parseFavourites(localStorage.getItem('islington-tennis:favourites'),venues.map(v=>v.id));}catch{return [];}});
  const [savedOnly,setSavedOnly]=useState(false);
  const [saveError,setSaveError]=useState(false);
  const [todayClock,setTodayClock]=useState(()=>new Date());
  useEffect(()=>{const timer=setInterval(()=>setTodayClock(new Date()),60000);return()=>clearInterval(timer);},[]);
  function toggleFavourite(id:string){const next=favourites.includes(id)?favourites.filter(x=>x!==id):[...favourites,id];setFavourites(next);try{localStorage.setItem('islington-tennis:favourites',JSON.stringify(next));setSaveError(false);}catch{setSaveError(true);}}
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState<Filter>('all');
  const nearby=true;
  const [facility,setFacility]=useState('all');
  const [bookingId,setBookingId]=useState<string|null>(null);
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [section,setSection]=useState<HubSection>('courts');
  const [serviceId,setServiceId]=useState<string|null>(null);
  const [followVan,setFollowVan]=useState(true);
  const [routeId,setRouteId]=useState<string|null>(null);
  const [rideRequest,setRideRequest]=useState<{id:string}|null>(null);
  // Keep a filtered list intact when returning from a provider's details.
  const [serviceFilters,setServiceFilters]=useState({search:'',level:''});
  const [coachVenue,setCoachVenue]=useState<string|null>(null);
  const coachCounts=useMemo(()=>{
    const counts:Record<string,number>={};
    for(const {venueId} of matchingServices('coaching',serviceFilters)) {
      if(venueId) counts[venueId]=(counts[venueId]??0)+1;
    }
    return counts;
  },[serviceFilters]);
  const [playId,setPlayId]=useState<string|null>(null);
  const [playFilter,setPlayFilter]=useState<PlayFilter>('all');
  const [playVenueId,setPlayVenueId]=useState<string|null>(null);
  const [playFocusId,setPlayFocusId]=useState<string|null>(null);
  const [visitId,setVisitId]=useState<string|null>(null);
  const [visitPitch,setVisitPitch]=useState<number>();
  const [locatedPlace,setLocatedPlace]=useState<{lat:number;lng:number;name:string;wildlife?:boolean}|null>(null);
  const [locationTarget,setLocationTarget]=useState<{lat:number;lng:number;zoom?:number}|null>(null);
  function locateMap(lat:number,lng:number,zoom?:number){setLocatedPlace(null);setLocationTarget({lat,lng,zoom});}
  useEffect(()=>{if(locationTarget){map.current?.locate(locationTarget.lat,locationTarget.lng,locationTarget.zoom);setLocationTarget(null);}},[locationTarget]);
  function openMappedHighbury(view:'north'|'all'){
    setVisitId(null);setPracticeOpen(false);setCard(null);restoreSheet.current=false;setPanelOpen(false);
    // Frame the courts after the hub closes so the camera uses the full map.
    requestAnimationFrame(()=>view==='north'?map.current?.visitHighburyNorth():map.current?.visitCourt('highbury-fields'));
  }
  const [practiceOpen,setPracticeOpen]=useState(false);
  const [manualNight,setNight]=useState<boolean|null>(null);
  const [lightingTime,setLightingTime]=useState<number|null>(null);
  const night=lightingTime===null?(manualNight??skyPosition(todayClock).sun.y<=Math.sin(-Math.PI/30)):skyPosition(new Date(lightingTime)).sun.y<=Math.sin(-Math.PI/30);
  const changeLightingTime=(time:number|null)=>{setLightingTime(time);if(time===null)setNight(null);};
  const toggleNight=()=>{setLightingTime(null);setNight(!night);};
  const [stations,setStations]=useState(false);
  const [showBuses,setShowBuses]=useState(true);
  const [showTrains,setShowTrains]=useState(true);
  const [motionRunning,setMotionRunning]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [about,setAbout]=useState(false);
  const [atlas,setAtlas]=useState(false);
  const [atlasVenue,setAtlasVenue]=useState<string>();
  const [atlasComparison,setAtlasComparison]=useState<BookingComparison>();
  const [visitComparison,setVisitComparison]=useState<BookingComparison>();
  const [racquetRoom,setRacquetRoom]=useState(false);
  const [accountRequest,setAccountRequest]=useState(0);
  const [racquetView,setRacquetView]=useState<'collection'|'my-frame'>('collection');
  const [partnersOpen,setPartnersOpen]=useState(false);
  function openMyFrame(){clearForDialog();setRacquetView('my-frame');setRacquetRoom(true);}
  const [askHash,setAskHash]=useState(()=>threadIdFromHash(window.location.hash));
  const [askMinimized,setAskMinimized]=useState(false);
  useEffect(()=>{const sync=()=>setAskHash(threadIdFromHash(window.location.hash));window.addEventListener('hashchange',sync);return()=>window.removeEventListener('hashchange',sync);},[]);
  const closeAsk=useCallback(()=>{history.pushState(null,'',window.location.pathname+window.location.search);setAskHash(undefined);setAskMinimized(false);if(restoreSheet.current){restoreSheet.current=false;setPanelOpen(true);}document.querySelector<HTMLButtonElement>('.ask-launch')?.focus({preventScroll:true});},[]);
  const [startExpanded]=useState(startWithMapDetails);
  const [tallHub,setTallHub]=useState(false);
  const [panelOpen,setPanelOpen]=useState(startExpanded&&askHash===undefined);
  const [isMobile,setIsMobile]=useState(()=>window.matchMedia('(max-width:760px)').matches);
  // One thing open at a time, on every screen: the hub, a floating map card or the
  // guide. Opening one drops the others; closing a card or the guide brings the hub
  // back unless it moved the map on purpose.
  const [planner,setPlanner]=useState(()=>{try{return parsePlannerPreferences(localStorage.getItem('islington-tennis:planner'));}catch{return parsePlannerPreferences(null);}});
  const [plannerError,setPlannerError]=useState(false);
  const [compareIds,setCompareIds]=useState<string[]>([]);
  const toggleCompare=(id:string)=>setCompareIds(ids=>ids.includes(id)?ids.filter(item=>item!==id):ids.length<3?[...ids,id]:ids);
  useEffect(()=>{try{localStorage.setItem('islington-tennis:planner',JSON.stringify(planner));setPlannerError(false);}catch{setPlannerError(true);}},[planner]);
  const windowRange=playWindow(planner,todayClock.getTime());
  const availability=useCourtAvailability(!atlas,windowRange.start,windowRange.end,todayClock.getTime());
  const nextFree=availability.next;
  const courtPlan=useCourtPlan(availability);
  const {venue:plannedVenue,chosen:plannedStart}=courtPlan;
  const pinWeather:Record<string,string|undefined>={};
  if(section==='courts'&&!visitId&&forecast){
    for(const [id,entry] of Object.entries(nextFree))pinWeather[id]=forecastAtStart(forecast,entry.start,availability.now);
    if(plannedVenue&&plannedStart)pinWeather[plannedVenue.id]=forecastAtStart(forecast,plannedStart.start,availability.now);
  }
  const [card,setCard]=useState<MapCard|null>(null);
  const [gamePitch,setGamePitch]=useState<(MiniCourt & {drill?:PracticeDrill;proposal?:BookingProposal})|null>(null);
  const miniTennisOpen=card==='mini-tennis';
  const closeMiniTennis=useCallback(()=>setCard(current=>current==='mini-tennis'?null:current),[]);
  function openMiniTennis(id?:string,courtId?:number,drill?:PracticeDrill,proposal?:BookingProposal){
    const site=id??visitId??selectedId??undefined;
    // A site-wide visit can start on any court. Keep the last direct pick
    // for Play again without restricting taps on the other courts.
    const replay=site===visitId ? visitPitch??gamePitch?.court.id : undefined;
    const pitch=chooseMiniCourt(map.current?.centre()??{x:0,z:0},site,courtId??replay);
    if(!pitch)return;
    if(id&&id!==visitId)visitCourt(id,courtId);
    setGamePitch({...pitch,drill,proposal});
    clearForDialog();restoreSheet.current=false;setPanelOpen(false);setCard('mini-tennis');
  }
  const [cameraId,setCameraId]=useState('JamCams_00001.09705');
  const cameraDirectory=useTrafficCameras(card==='cameras'&&!atlas);
  const cameraPins=useMemo(()=>cameraDirectory.cameras.filter(cameraInMap),[cameraDirectory.cameras]);
  const restoreSheet=useRef(startExpanded&&askHash!==undefined);
  const askOpen=askHash!==undefined&&!askMinimized;
  const restoreTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const selectCamera=(camera:TrafficCamera)=>{setCameraId(camera.id);if(!cameraInMap(camera))return;restoreSheet.current=false;setPanelOpen(false);locateMap(camera.lat,camera.lng);};
  const cardProps=(name:MapCard)=>({open:card===name,onOpenChange:(open:boolean)=>{
    if(open){
      clearTimeout(restoreTimer.current);
      if(card===null&&panelOpen)restoreSheet.current=true;
      setPanelOpen(false);
      setPracticeOpen(false);
      if(askOpen)setAskMinimized(true);
      setCard(name);
    }else if(card===name){
      setCard(null);
      // Moving from one card to another closes the first on pointer-down; the wait
      // stops the hub flashing back in between the two.
      restoreTimer.current=setTimeout(()=>{if(restoreSheet.current){restoreSheet.current=false;setPanelOpen(true);}},180);
      // Wait for the sheet to release the phone controls. On desktop both
      // launchers live in Layers. Don't steal focus when switching cards.
      if(name==='cameras'||name==='quality')requestAnimationFrame(()=>{
        if(document.activeElement!==document.body||activeMapTrigger())return;
        const selector=!isMobile?'.map-layers__trigger':name==='cameras'?'.traffic-cameras > .pill':'.map-toolbar .quality-trigger';
        document.querySelector<HTMLButtonElement>(selector)?.focus({preventScroll:true});
      });
    }
  }});
  // WebKit can leave focus on the page after a tap. Keep Escape and the
  // next Tab within the opened control without summoning the phone keyboard.
  useEffect(()=>{
    if(!card||card==='mini-tennis')return;
    if(card==='cameras'){
      document.querySelector<HTMLButtonElement>('.traffic-cameras-panel .close-button')?.focus({preventScroll:true});
    }else if(document.activeElement===document.body){
      activeMapTrigger()?.focus({preventScroll:true});
    }
  },[card,isMobile]);
  useEffect(()=>{if(panelOpen){setCard(null);restoreSheet.current=false;setAskMinimized(minimized=>askHash!==undefined||minimized);}},[panelOpen]);// eslint-disable-line react-hooks/exhaustive-deps
  useEffect(()=>{if(!askOpen)return;clearTimeout(restoreTimer.current);setCard(null);setPracticeOpen(false);if(panelOpen){restoreSheet.current=true;setPanelOpen(false);}},[askOpen]);// eslint-disable-line react-hooks/exhaustive-deps
  function clearForDialog() {
    clearTimeout(restoreTimer.current);
    setCard(null);
    setPracticeOpen(false);
    setAskMinimized(askHash!==undefined);
  }
  function openAbout() { clearForDialog(); setAbout(true); }
  const changeAskMinimized=(minimized:boolean)=>{setAskMinimized(minimized);if(minimized&&restoreSheet.current){restoreSheet.current=false;setPanelOpen(true);}};
  const [ready,setReady]=useState(false);
  const previousDetail=useRef<string|null>(null);
  const previousVisit=useRef<string|null>(null);
  const leaveVisitButton=useRef<HTMLButtonElement>(null);
  const practiceButton=useRef<HTMLButtonElement>(null);
  const results=useMemo(()=>filterVenues(venues,query,filter,nearby).filter(v=>(facility==='all'||(facility==='indoor'?v.setting.toLowerCase().includes('indoors'):v.lighting.toLowerCase().includes('flood')))&&(!savedOnly||favourites.includes(v.id))&&(!planner.listedOnly||!!availability.next[v.id])),[query,filter,nearby,savedOnly,favourites,facility,planner.listedOnly,availability.next]);
  const playResults=useMemo(()=>filterPlayOpportunities(playOpportunities,playFilter,playVenueId,todayClock),[playFilter,playVenueId,todayClock]);
  const playCounts=useMemo(()=>playVenueCounts(filterPlayOpportunities(playOpportunities,playFilter,null,todayClock)),[playFilter,todayClock]);
  const opportunity=playOpportunities.find(item=>item.id===playId);
  const visibleIds=useMemo(()=>section==='play'?Object.keys(playCounts):section==='gear'?matchingServices('gear',serviceFilters).map(s=>s.id)
    :section==='coaching'?Object.keys(coachCounts):results.map(v=>v.id),[results,section,playCounts,coachCounts,serviceFilters]);
  const selected=venues.find(v=>v.id===selectedId);
  const service=hubServices.find(s=>s.id===serviceId);
  const canEnquire=service
    ? service.kind==='gear'?service.restringing:service.venueId===plannedVenue?.id
    : !opportunity||!!plannedVenue&&opportunity.venueIds.includes(plannedVenue.id);
  const route=busRoutes.find(r=>r.id===routeId);
  const visited=venues.find(v=>v.id===visitId)??otherCourtPins.find(site=>site.id===visitId);
  const visitedPark=parkGuide(visited?.id);
  const visitTime=plannedVenue?.id===visited?.id&&plannedStart?freeLabel(plannedStart.start,availability.now):undefined;
  // These are map views, independent of the operator's booking numbers.
  const views=useMemo(()=>{
    if(!visited)return [];
    return courtViews('lat' in visited?courtsNearVenue(visited.lat,visited.lng):visited.courts);
  },[visited]);
  function stepView(step:number){
    if(!visited)return;
    // Keep the overview in the loop. Index zero is "All views".
    const current=views.findIndex(v=>v.id===visitPitch)+1;
    const next=(current+step+views.length+1)%(views.length+1);
    visitCourt(visited.id,views[next-1]?.id,visitComparison);
  }
  const hasDetail=!!(selected||service||route||opportunity||(section==='play'&&partnersOpen));
  function toggleHub(){
    if(panelOpen)setTallHub(false);
    setPanelOpen(!panelOpen);
    // The hub precedes its launcher in tab order. Wait for inert to change
    // before focusing its sticky tabs without moving the saved list position.
    const target=panelOpen?'.mobile-panel-toggle [aria-controls="court-browser"]':'#court-browser .hub-navigation [aria-current="page"]';
    requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>(target)?.focus({preventScroll:true}));
  }
  function changeSection(next:HubSection){setLocatedPlace(null);document.getElementById('court-browser')?.scrollTo({top:0});setPartnersOpen(false);setCoachVenue(null);setServiceFilters({search:'',level:''});if(visitId||next==='play')map.current?.reset();setPlayId(null);setPlayVenueId(null);setPlayFocusId(null);setPlayFilter('all');setSection(next);setSelectedId(null);setServiceId(null);setRouteId(null);setVisitId(null);setPracticeOpen(false);setPanelOpen(true);if(next==='buses')setShowBuses(true);}
  function select(id:string){setBookingId(null);setLocatedPlace(null);setPlayId(null);setSelectedId(id);setServiceId(null);setRouteId(null);setVisitId(null);setSection('courts');setPanelOpen(true);}
  function openBooking(id:string){
    setAtlas(false);
    setPracticeOpen(false);
    select(id);
    setBookingId(id);
  }
  function planListedTime(id:string,start:CourtStart) {
    openAtlas(id);
    courtPlan.choose(id,start,availability.now);
  }
  function openAtlas(venueId?:string,comparison?:BookingComparison){
    clearForDialog();
    if(!comparison&&venueId&&bookableVenues.some(v=>v.id===venueId))courtPlan.visit(venueId);
    setAtlasComparison(comparison);
    setAtlasVenue(venueId);
    setAtlas(true);
  }
  function previewCourt(id:string,comparison:BookingComparison){
    setAtlas(false);
    if(!parkGuide(id))select(id);
    visitCourt(id,undefined,{...comparison,previewId:id});
  }
  function fromAtlas(destination:LocalDestination,venueId?:string,courtId?:number,proposal?:BookingProposal){
    setAtlas(false);
    if(destination==='frame'){openMyFrame();return;}
    if((destination==='mini'||isPracticeDrill(destination))&&venueId){
      openMiniTennis(venueId,courtId,destination==='mini'?undefined:destination,proposal);
      return;
    }
    if(destination==='map'&&venueId){
      if(!parkGuide(venueId))select(venueId);
      visitCourt(venueId,courtId);
      return;
    }
    if(destination==='park-shop'||destination==='shop'){
      const shop=destination==='shop'?venueId:parkGuide(venueId)?.shopId;
      if(shop){changeSection('gear');selectService(shop);}
      return;
    }
    if(destination==='courts')home();
    else if(destination==='partners'||destination==='play'||destination==='leagues'){
      changeSection('play');
      if(venueId){setPlayVenueId(venueId);setPlayFocusId(venueId);}
      if(destination==='partners')setPartnersOpen(true);
      else setPlayFilter(destination==='leagues'?'partners':'social');
    }else if(destination==='coaching'){
      changeSection('coaching');
      setCoachVenue(venueId??null);
    }else if(destination==='gear'||destination==='stringing'||destination==='hire'){
      changeSection('gear');
      if(destination==='hire')selectService('centre-racquet-hire');
      if(destination==='stringing')setServiceFilters({search:'stringing',level:''});
    }
    requestAnimationFrame(()=>document.querySelector<HTMLElement>('#court-browser h1')?.focus({preventScroll:true}));
  }
  function selectService(id:string){const item=hubServices.find(s=>s.id===id);if(!item)return;if(section!==item.kind)setServiceFilters({search:'',level:''});if(id==='sweet-spot-stringer')setFollowVan(true);setPlayId(null);setSection(item.kind);setServiceId(id);setSelectedId(null);setRouteId(null);setVisitId(null);setPanelOpen(true);}
  function showGuideShop(id:string){
    changeSection('gear');
    selectService(id);
    // A pinned shop may already be selected underneath the guide.
    if(service?.id===id&&service.lat!==undefined&&service.lng!==undefined)locateMap(service.lat,service.lng);
  }
  const [rideUnavailable,setRideUnavailable]=useState(false);
  function rideRoute(id:string){setShowBuses(true);setMotionRunning(true);setCard(null);setPanelOpen(false);setRideUnavailable(false);setRideRequest({id});}
  function selectRoute(id:string){setRideRequest(null);setRideUnavailable(false);setSelectedId(null);setServiceId(null);setPlayId(null);setRouteId(id);setShowBuses(true);setVisitId(null);setPanelOpen(true);}
  function browsePlayAtVenue(id:string|null){
    if(section!=='play')setPlayFilter('all');
    setSection('play');setPlayVenueId(id);setPlayFocusId(id);setPlayId(null);
    setSelectedId(null);setServiceId(null);setRouteId(null);setVisitId(null);setPanelOpen(true);
    if(!id)map.current?.reset();
  }
  function selectPlay(id:string){
    const item=playOpportunities.find(option=>option.id===id);if(!item)return;
    setPlayId(id);setPlayFocusId(playVenueId&&item.venueIds.includes(playVenueId)?playVenueId:item.venueIds[0]??null);setPanelOpen(true);
  }
  function locatePlayCourt(id:string){
    setPlayFocusId(id);const venue=venues.find(v=>v.id===id);if(venue)locateMap(venue.lat,venue.lng);
  }
  function visitCourt(id:string,courtId?:number,comparison?:BookingComparison){setGamePitch(null);setVisitComparison(comparison);setVisitPitch(courtId);clearTimeout(restoreTimer.current);restoreSheet.current=false;setCard(null);setLocatedPlace(null);setVisitId(id);setPracticeOpen(false);setMotionRunning(true);setPanelOpen(false);}
  function leaveVisit(){setVisitComparison(undefined);setLocatedPlace(null);setVisitId(null);setPracticeOpen(false);setPanelOpen(true);map.current?.reset();}
  function resetMapView(){if(visitId)leaveVisit();else{setLocatedPlace(null);map.current?.reset();}}
  function home(){changeSection('courts');setQuery('');setFilter('all');setSavedOnly(false);map.current?.reset();}
  useEffect(()=>{
    const media=window.matchMedia('(max-width:760px)');
    const update=()=>setIsMobile(media.matches);
    media.addEventListener('change',update);return()=>media.removeEventListener('change',update);
  },[]);
  useEffect(()=>{
    const detail=selectedId||serviceId||routeId||playId;
    if(!detail&&previousDetail.current){
      const origin=document.querySelector<HTMLButtonElement>(`[data-venue-id="${previousDetail.current}"],[data-service-id="${previousDetail.current}"],[data-route-id="${previousDetail.current}"],[data-play-id="${previousDetail.current}"]`);
      (origin??document.querySelector<HTMLHeadingElement>('.directory-heading h1'))?.focus({preventScroll:true});
      origin?.scrollIntoView({block:'nearest'});
    }
    previousDetail.current=detail;
  },[selectedId,serviceId,routeId,playId]);
  useEffect(()=>{
    if(visitId){
      map.current?.visitCourt(visitId);
      if(!document.activeElement?.closest('.visit-picker'))leaveVisitButton.current?.focus({preventScroll:true});
    }
    else if(previousVisit.current)document.querySelector<HTMLButtonElement>('.court-visit-button')?.focus({preventScroll:true});
    previousVisit.current=visitId;
  },[visitId,visitPitch,isMobile,visitComparison]);
  useEffect(()=>{if(service?.id==='sweet-spot-stringer')map.current?.visitVan();if(service?.lat!==undefined&&service.lng!==undefined)locateMap(service.lat,service.lng);},[service]);
  useEffect(()=>{if(section==='play'&&playFocusId){const venue=venues.find(v=>v.id===playFocusId);if(venue)locateMap(venue.lat,venue.lng);}},[playFocusId,playId,section]);
  useEffect(()=>{
    if(!rideRequest||!ready||rideRequest.id!==routeId)return;
    // Launch after the sheet and motion state have committed, including on Safari.
    const frame=requestAnimationFrame(()=>{const started=map.current?.followRoute(rideRequest.id)??false;setRideUnavailable(!started);setPanelOpen(!started);setRideRequest(null);});
    return()=>cancelAnimationFrame(frame);
  },[rideRequest,ready,routeId]);
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(e.key!=='Escape'||e.defaultPrevented||about||atlas||racquetRoom||miniTennisOpen)return;
      // A tap or a disabled Reset button can leave focus outside the open card.
      // Close the topmost control before handling the venue behind it.
      if(card){
        const trigger=activeMapTrigger();
        cardProps(card).onOpenChange(false);
        trigger?.focus({preventScroll:true});
      }else if(practiceOpen){
        setPracticeOpen(false);
        practiceButton.current?.focus({preventScroll:true});
      }else if(visitId)leaveVisit();
      else{setSelectedId(null);setServiceId(null);setRouteId(null);setPlayId(null);}
    }
    window.addEventListener('keydown',key);
    return()=>window.removeEventListener('keydown',key);
  },[about,atlas,racquetRoom,miniTennisOpen,visitId,practiceOpen,card,isMobile]);
  return <main className={`app ${night?'night':''} ${panelOpen?'panel-open':'panel-closed'} ${panelOpen&&tallHub&&!hasDetail?'hub-tall':''} ${visitId?'court-visit':''} ${card?'card-open':''} ${miniTennisOpen?'mini-tennis-open':''} hub-section-${section}`}>
    <a className="skip-link" href="#court-browser" onClick={()=>setPanelOpen(true)}>Skip to tennis hub</a>
    <TownMap hubOpen={panelOpen} favourites={section==='courts'?favourites:undefined} locatedPlace={locatedPlace} onClearPlace={()=>setLocatedPlace(null)} naturalTime={manualNight===null} cameras={cameraPins} showCameras={card==='cameras'} showOtherCourts={section==='courts'||!!visitId} onVisitSite={(id,courtId)=>{if(visitId===id&&(visitPitch===undefined||visitPitch===courtId))openMiniTennis(id,courtId);else visitCourt(id,courtId,id===visitId?visitComparison:undefined);}} selectedCameraId={cameraId} onSelectCamera={selectCamera} viewSettings={viewSettings} ref={map} suspended={atlas} venues={venues} selectedId={section==='play'?playFocusId:section==='coaching'?service?.venueId??coachVenue:selectedId??service?.venueId??null} playCounts={section==='play'?playCounts:section==='coaching'?coachCounts:undefined} nextFree={section==='courts'&&!visitId?nextFree:undefined}
      pinWeather={pinWeather} proposal={section==='courts'&&!visitId&&plannedVenue&&plannedStart?{id:plannedVenue.id,start:plannedStart.start}:undefined} coachingPins={section==='coaching'} visibleIds={visibleIds} onSelect={id=>{if(section==='coaching'){setCoachVenue(id);setServiceId(null);setPanelOpen(true);}else if(section==='play')browsePlayAtVenue(id);else select(id);}} night={night} lightingTime={lightingTime} weather={weather} windMph={windMph} showTransit={stations} trainRunning={motionRunning&&!atlas&&!miniTennisOpen} activityRunning={motionRunning&&!atlas&&!miniTennisOpen} showBuses={showBuses} showTrains={showTrains} busRouteId={routeId} showShops={section==='gear'} selectedServiceId={serviceId} followVan={followVan} activeVisitId={visitId} activeCourtId={visitPitch} visitViews={!miniTennisOpen&&visitPitch===undefined&&views.length>1?views:undefined} onSelectService={selectService} onReset={leaveVisit} onReady={hasMap=>{
        setReady(true);
        if(!hasMap&&askHash===undefined)setPanelOpen(true);
      }}/>
    <div className="map-vignette"/>
    <TrafficCameras directory={cameraDirectory} {...cardProps('cameras')} selectedId={cameraId} onSelect={selectCamera}/>
    <header className="app-header">
      <button className="brand" onClick={home} aria-label="Islington Tennis home"><Icon name="ball" size={35}/><span>Islington Tennis</span></button>
      <div className="map-header-tools" onKeyDown={event=>{
        if(event.key!=='Escape'||(card!=='places'&&card!=='forecast'))return;
        event.preventDefault();event.stopPropagation();
        cardProps(card).onOpenChange(false);
        event.currentTarget.querySelector<HTMLButtonElement>('.pill[aria-expanded="true"]')?.focus({preventScroll:true});
      }}>
        <nav className="map-header-group" aria-label="Explore Islington">
          <MapPlaces {...cardProps('places')} selected={locatedPlace} onFindLife={(kind,label)=>{
            if(!map.current?.centre())return false;
            const point=kind==='train'?null:map.current.lifeLocation(kind);
            if(kind!=='train'&&!point)return false;
            setVisitId(null);setPracticeOpen(false);setServiceId(null);setRouteId(null);
            restoreSheet.current=false;setPanelOpen(false);setCard(null);
            if(!point){
              setLocatedPlace(null);setShowTrains(true);
              // Frame the whole route after Places closes, even while paused.
              requestAnimationFrame(()=>map.current?.visitTrain());
              return true;
            }
            setLightingTime(null);setNight(kind==='fox');
            if(kind!=='picnic'&&kind!=='reader')setMotionRunning(true);
            locateMap(point.lat,point.lng,60);
            setLocatedPlace({...point,name:kind==='fox'?'Fox habitat':label,wildlife:true});
            return true;
          }} onLocate={(lat,lng,zoom,name)=>{setVisitId(null);setPracticeOpen(false);setServiceId(null);setRouteId(null);restoreSheet.current=false;setPanelOpen(false);if(isMobile)setCard(null);setStations(true);const arrival=stationArrival(name,lat,lng,zoom);locateMap(arrival.lat,arrival.lng,arrival.zoom);if(name)setLocatedPlace({...arrival,name});}}/>
          <button className="pill atlas-launch" onClick={event=>{event.currentTarget.focus({preventScroll:true});openAtlas();}} aria-haspopup="dialog"><Icon name="atlas" size={16}/>Atlas</button>
          <button className="pill ask-launch" onClick={()=>{if(askHash===undefined)window.location.hash='#/ask';setAskMinimized(false);}} aria-haspopup="dialog" aria-expanded={askHash!==undefined&&!askMinimized} aria-controls={askHash!==undefined?'ask-guide':undefined}><Icon name="chat" size={17}/>Ask</button>
        </nav>
        <div className="map-header-group" role="group" aria-label="Map lighting and weather">
          <LightingControl night={night} time={lightingTime} onTime={changeLightingTime} onNight={toggleNight} {...cardProps('time')}/>
          <Weather onForecast={setForecast} onWeather={changeWeather} {...cardProps('forecast')}/>
        </div>
      </div>
      <div className="map-header-account">
        <button className="pill about-button" onClick={openAbout} aria-label="About" title="About"><Icon name="info" size={18}/></button>
        <AccountCircle onOpen={clearForDialog} openRequest={accountRequest} venues={venues} onRacquets={openMyFrame} onPartners={()=>{changeSection('play');setPartnersOpen(true);}}/>
      </div>
    </header>
    <aside id="court-browser" className={`directory-panel ${hasDetail?'has-detail':''}`} aria-label="Explore the tennis hub" inert={!panelOpen} aria-hidden={!panelOpen?true:undefined}>
      <button className="mobile-handle" onClick={toggleHub} aria-controls="court-browser" aria-expanded={panelOpen} aria-label={panelOpen?'Minimise tennis hub':'Open tennis hub'}><span/></button>
      <HubNavigation section={section} onChange={changeSection}/>
      {plannedVenue&&(section==='coaching'||section==='play'||section==='gear'||(section==='courts'&&!selected))&&
        <>
          <div className="court-plan-return">
            <button onClick={()=>openAtlas(plannedVenue.id)} aria-haspopup="dialog">
              <Icon name="calendar" size={18}/><span>Return to {plannedVenue.name}
                <small>{plannedStart?`Proposed · ${plannedStart.day} · ${plannedStart.time}`:availability.loading?'Checking your time…':'Review court times'}</small>
              </span>
            </button>
            {plannedStart&&<button className="court-plan-book" aria-label={`Book at ${plannedVenue.name}`} onClick={()=>openBooking(plannedVenue.id)}>Book</button>}
            <button aria-label="Clear proposed time" onClick={()=>{courtPlan.clearTime();document.querySelector<HTMLElement>('#court-browser h1')?.focus({preventScroll:true});}}><Icon name="close" size={15}/></button>
          </div>
          {section!=='courts'&&plannedStart&&canEnquire&&
            <CourtMessage key={`${section}-${plannedVenue.id}-${plannedStart.id}-${courtPlan.practice}`} practice={courtPlan.practice} kind={section} service={service} venue={plannedVenue} choice={plannedStart}/>}
        </>}

      {selected?<CourtDetail forecast={forecast} saved={favourites.includes(selected.id)} saveError={saveError} onSave={()=>toggleFavourite(selected.id)} plan={courtPlan} key={selected.id} availability={availability} onPlan={()=>openAtlas(selected.id)} initialBooking={bookingId===selected.id} onBookingClose={()=>setBookingId(null)} onMappedHighbury={selected.id==='highbury-fields'?openMappedHighbury:undefined} venue={selected} onBack={()=>setSelectedId(null)} onMiniTennis={()=>openMiniTennis(selected.id)} onVisit={()=>visitCourt(selected.id)} coaching={servicesForVenue(selected.id)} onCoaching={selectService} onPlay={playOpportunities.some(item=>item.venueIds.includes(selected.id))?()=>browsePlayAtVenue(selected.id):undefined}/>:service?<ServiceDetail onPark={openAtlas} followingVan={followVan} onFollowVan={()=>{if(!followVan)map.current?.visitVan();setFollowVan(!followVan);}} service={service} onBack={()=>setServiceId(null)} onCourt={select} onLocate={()=>{if(service.id==='sweet-spot-stringer')map.current?.visitVan();if(service.lat!==undefined&&service.lng!==undefined){if(service.kind==='gear'&&service.id!=='centre-racquet-hire')setPanelOpen(false);locateMap(service.lat,service.lng);}}}/>:route?<BusRouteDetail rideUnavailable={rideUnavailable} route={route} onBack={()=>setRouteId(null)} onView={()=>rideRoute(route.id)}/>:opportunity?<PlayDetail venueId={playVenueId} opportunity={opportunity} onBack={()=>setPlayId(null)} onCourt={select} onLocate={locatePlayCourt} venues={venues}/>:section==='play'?<PlayDirectory results={playResults} filter={playFilter} onFilter={setPlayFilter} venueId={playVenueId} onVenue={browsePlayAtVenue} venues={venues} onSelect={selectPlay} onRacquets={openMyFrame} partners={partnersOpen} onPartners={setPartnersOpen}/>:section==='courts'?<CourtDirectory onAvailability={openBooking} planner={planner} onPlanner={setPlanner} plannerError={plannerError} availability={availability} compareIds={compareIds} onCompare={toggleCompare} onClearCompare={()=>setCompareIds([])} facility={facility} onFacility={setFacility} favourites={favourites} onFavourite={toggleFavourite} savedOnly={savedOnly} onSavedOnly={setSavedOnly} saveError={saveError} results={results} allVenues={venues} query={query} onQuery={setQuery} filter={filter} onFilter={setFilter} onSelect={select} onAbout={openAbout}/>:<HubDirectory filters={serviceFilters} onFilters={setServiceFilters} venueId={coachVenue} onClearVenue={()=>setCoachVenue(null)} section={section} onService={selectService} onRoute={selectRoute} onRacquets={()=>{clearForDialog();setRacquetView('collection');setRacquetRoom(true);}}/>}
    </aside>
    {!visitId&&<div className="mobile-panel-toggle map-bottom-actions"><button className="pill" onClick={toggleHub} aria-controls="court-browser" aria-expanded={panelOpen}><Icon name={panelOpen?'layers':'court'} size={18}/>{panelOpen?'Explore map':'Tennis hub'}</button><MapStations {...cardProps('stations')} labels={stations} onLabels={()=>setStations(!stations)} onLocate={(lat,lng,name)=>{clearTimeout(restoreTimer.current);restoreSheet.current=false;setCard(null);setPanelOpen(false);setServiceId(null);setRouteId(null);setStations(true);const arrival=stationArrival(name,lat,lng,30);locateMap(arrival.lat,arrival.lng,arrival.zoom);setLocatedPlace({...arrival,name});}}/>
      {panelOpen&&isMobile&&!hasDetail&&<button className="pill hub-resize" aria-label="Taller tennis hub"
        title={tallHub?'Restore tennis hub height':'Expand tennis hub'} aria-controls="court-browser"
        aria-pressed={tallHub} onClick={()=>setTallHub(v=>!v)}><Icon name="resize" size={21}/></button>}
    </div>}
    {visited&&<div className="visit-bar"><div className={views.length>1?'with-views':undefined}>
        <strong>{visited.name}</strong>
        {views.length>1&&<div className="visit-picker" role="group" aria-label="Browse court views">
          <button className="visit-step" aria-label="Previous court view" title="Previous court view"
            onClick={e=>{e.currentTarget.focus({preventScroll:true});stepView(-1);}}><Icon name="back" size={16}/></button>
          <label>
            <CourtInset views={views} selected={visitPitch}/>
            <select className="visit-views" aria-label={`Court view at ${visited.name}`}
              title="Choose a map view, independent of booking numbers" value={visitPitch??''}
              onChange={event=>visitCourt(visited.id,event.target.value?Number(event.target.value):undefined,visitComparison)}>
              <option value="">All views</option>
              {views.map((court,i)=><option key={court.id} value={court.id}>View {i+1} of {views.length}</option>)}
            </select>
          </label>
          <button className="visit-step" aria-label="Next court view" title="Next court view"
            onClick={e=>{e.currentTarget.focus({preventScroll:true});stepView(1);}}><Icon name="arrow" size={16}/></button>
        </div>}
        {'action' in visited && visited.action==='book'
      ? <button className="visit-booking" onClick={()=>openBooking(visited.id)}
          aria-label={visitTime?`Proposed ${visitTime} · Review booking at ${visited.name}`:undefined}>
          {visitTime?`Proposed ${visitTime}`:nextFree[visited.id]?`Listed ${freeLabel(nextFree[visited.id].start)} · Booking`:'Times & booking'} <Icon name="arrow" size={13}/>
        </button>
      : <button className="visit-booking" aria-haspopup="dialog" onClick={event=>{event.currentTarget.focus({preventScroll:true});openAtlas(visited.id);}}>{visitedPark?.release?`Booking · ${visitedPark.release.time} release`:visitedPark?'Booking & play':'Nearby bookings'} <Icon name="arrow" size={13}/></button>}</div><button className="mini-tennis-launch" aria-haspopup="dialog" onClick={()=>openMiniTennis(visited.id)}><Icon name="play" size={15}/> Play mini tennis</button><button ref={practiceButton} className="practice-launch" aria-expanded={practiceOpen} onClick={()=>{if(!practiceOpen)clearForDialog();setPracticeOpen(!practiceOpen);}}><Icon name="ball" size={15}/> Practice</button><button ref={leaveVisitButton}
        aria-haspopup={visitComparison?'dialog':undefined}
        onClick={()=>visitComparison?openAtlas(visitComparison.originId,visitComparison):leaveVisit()}>
        <Icon name="back" size={16}/> {visitComparison?'Back to results':'Back to map'}
      </button></div>}
    {visited&&practiceOpen&&<CourtPractice onHub={fromAtlas} venueId={visited.id} venueName={visited.name}
      proposedTime={visitComparison?.proposal?undefined:visitTime}
      onClose={()=>{setPracticeOpen(false);practiceButton.current?.focus({preventScroll:true});}}
      onPlan={id=>{practiceButton.current?.focus({preventScroll:true});openAtlas(id);}}
      onDraft={(draft,practice)=>{
        const week=localWeek(availability.now);
        const previous=visitComparison?.proposal;
        const when=previous&&week.some(d=>d.stamp===previous.stamp)?previous:plannedDay(visited.id,courtPlan)??{stamp:week[1].stamp};
        practiceButton.current?.focus({preventScroll:true});
        openAtlas(visited.id,{originId:visited.id,choice:draft==='coaching'?'lessons':'all',proposal:{...when,draft,practice}});
      }}/>}
    <div className="place-title"><h2>Islington</h2><p>London, at play.</p><span className="title-rule"/></div>
    <div className="map-toolbar" aria-label="Map controls"><QualityControl settings={viewSettings} onChange={setViewSettings} {...cardProps('quality')}/><div className="zoom-buttons"><button aria-label="Zoom in" title="Zoom in" onClick={()=>map.current?.zoomIn()}><Icon name="plus"/></button><button aria-label="Zoom out" title="Zoom out" onClick={()=>map.current?.zoomOut()}><Icon name="minus"/></button></div><MapViewControl {...cardProps('view')} onOrbit={(yaw,pitch)=>map.current?.orbit(yaw,pitch)} onReset={resetMapView}/><button className="icon-button" aria-label="Reset map view" title="Reset map view" onClick={resetMapView}><Icon name="reset"/></button></div>
    <footer className="map-footer"><div className="map-footer__left"><MapLayers {...cardProps('layers')} onCameras={()=>setCard('cameras')} onQuality={()=>setCard('quality')}><div className="layer-controls"><button className="pill" aria-label="Station labels" aria-pressed={stations} onClick={()=>setStations(!stations)}><span className="roundel tiny"/> Stations</button><button className="pill" aria-pressed={showBuses} onClick={()=>setShowBuses(!showBuses)}><Icon name="bus" size={14}/> Buses</button><button className="pill" aria-pressed={showTrains} onClick={()=>setShowTrains(!showTrains)} title="Miniature trains on mapped surface railways"><Icon name="train" size={14}/> Trains</button><button className="pill" aria-pressed={motionRunning} onClick={()=>setMotionRunning(!motionRunning)}><Icon name={motionRunning?'pause':'play'} size={13}/><span>{motionRunning?'Pause world':'Play world'}</span></button></div></MapLayers><div className="map-play-launchers"><MapCourts {...cardProps('courts')} groups={courtList} favourites={favourites} courtPlan={courtPlan} activeVenueId={visited?.id??selected?.id??plannedVenue?.id} forecast={forecast} availability={availability} onListed={planListedTime} onWatch={visitCourt} onPlan={openAtlas} onHub={fromAtlas} onListing={(kind,id,venueId)=>{
        changeSection(kind);
        if(kind==='play'){
          selectPlay(id);
          if(venueId){setPlayVenueId(venueId);setPlayFocusId(venueId);}
        }else{
          selectService(id);
          if(kind==='coaching'&&venueId)setCoachVenue(venueId);
        }
      }} onCompare={(choice,venueId,draft)=>{
        const originId=venueId??visited?.id??selected?.id??(courtPlan.venueId||'highbury-fields');
        const proposal=draft?{stamp:localWeek(availability.now)[1].stamp,draft}:undefined;
        openAtlas(originId,{originId,choice,proposal});
      }}/><button className="pill mini-tennis-footer" aria-haspopup="dialog" onClick={()=>openMiniTennis()}><Icon name="ball" size={15}/> Mini tennis</button></div></div></footer>
    <LoadingScreen ready={ready}/>
    {ready && <MapCredit className="map-attribution"/>}
    {atlas&&<TennisAtlas forecast={forecast} plan={courtPlan} initialVenueId={atlasVenue} initialComparison={atlasComparison} onPreview={previewCourt} onHub={fromAtlas} onBooking={openBooking} now={todayClock.getTime()} naturalTime={manualNight===null} viewSettings={viewSettings} onViewSettings={setViewSettings} lightingTime={lightingTime} onLightingTime={changeLightingTime} night={night} motionRunning={motionRunning} weather={weather} windMph={windMph} onNight={toggleNight} onMotion={()=>setMotionRunning(!motionRunning)} onClose={()=>setAtlas(false)} onHome={()=>{setAtlas(false);home();}}/>}
    {racquetRoom&&<RacquetStudio onAccount={()=>{setRacquetRoom(false);setAccountRequest(n=>n+1);}} initialView={racquetView} onPartners={()=>{setRacquetRoom(false);changeSection('play');setPartnersOpen(true);}} onClose={()=>setRacquetRoom(false)}/>}
    {askHash!==undefined&&<AskIslington onShop={showGuideShop} threadId={askHash} minimized={askMinimized} showDock={!visitId&&!card&&!panelOpen&&!about&&!atlas&&!racquetRoom&&!practiceOpen&&!miniTennisOpen} onMinimizedChange={changeAskMinimized} onNavigate={id=>{window.location.hash=`#/ask/${id}`;}} onClose={closeAsk}/>}
    {miniTennisOpen&&gamePitch&&<MiniTennis drill={gamePitch.drill} pitch={gamePitch} map={map} onClose={closeMiniTennis} weather={weather} windMph={windMph} night={night}
      onPlan={(drill,focus)=>{
        const proposal=drillProposal(drill,focus,Date.now(),gamePitch.proposal??visitComparison?.proposal??plannedDay(gamePitch.id,courtPlan));
        openAtlas(gamePitch.id,{originId:gamePitch.id,choice:proposal.draft==='coaching'?'lessons':'all',proposal});
      }}/>}
    {about&&<AboutDialog onClose={()=>setAbout(false)}/>}
  </main>;
}
