import { isPracticeDrill, type PracticeDrill } from '../data/localWeek';
import { miniElevation, type MiniCourt } from '../scene/miniCourt';
import type { WeatherSceneKind } from '../scene/createWeather';
import type { TownMapHandle } from './TownMap';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { CloseButton } from './CloseButton';
import { Icon } from './Icon';
import './MiniTennis.css';

type Props = {onClose:()=>void;weather:WeatherSceneKind;windMph?:number;night?:boolean} & (
  {pitch:MiniCourt;map:RefObject<TownMapHandle|null>;drill?:PracticeDrill;onPlan:(drill:PracticeDrill,focus:unknown)=>void;clubCourt?:never}
  | {clubCourt:string;pitch?:never;map?:never;drill?:never;onPlan?:never}
);

/** Town matches belong to App's map card. The Atlas can also launch a
 * show court directly without moving the map behind its own dialog. */
export function MiniTennis({onClose,onPlan,pitch,map,drill,clubCourt,weather,windMph,night}:Props) {
  const root=useRef<HTMLDialogElement>(null),frame=useRef<HTMLIFrameElement>(null);
  const [expanded,setExpanded]=useState(false);
  const ownsScreen=useRef(false);
  const toggleView=useCallback(()=>{
    const page=document.documentElement;
    if(expanded){
      if(ownsScreen.current&&document.fullscreenElement===page)void document.exitFullscreen().catch(()=>{});
      ownsScreen.current=false;
    }else if(!document.fullscreenElement&&document.fullscreenEnabled&&navigator.userActivation?.isActive!==false){
      // Full view also works in browsers that decline native fullscreen.
      ownsScreen.current=true;
      void page.requestFullscreen().then(()=>{
        if(!ownsScreen.current&&document.fullscreenElement===page)void document.exitFullscreen().catch(()=>{});
      }).catch(()=>{ownsScreen.current=false;});
    }
    setExpanded(!expanded);
    frame.current?.contentDocument?.querySelector<HTMLCanvasElement>('#c')?.focus({preventScroll:true});
  },[expanded]);
  useEffect(()=>{
    const restore=()=>{
      if(ownsScreen.current&&!document.fullscreenElement){
        ownsScreen.current=false;
        setExpanded(false);
      }
    };
    document.addEventListener('fullscreenchange',restore);
    return()=>{
      document.removeEventListener('fullscreenchange',restore);
      if(ownsScreen.current&&document.fullscreenElement===document.documentElement)void document.exitFullscreen().catch(()=>{});
      ownsScreen.current=false;
    };
  },[]);
  const [loaded,setLoaded]=useState(false);
  const [court,setCourt]=useState<'loading'|'ready'|'failed'>('loading');
  const [change,setChange]=useState(false);
  const [venue,setVenue]=useState('');
  const surface=pitch?.court.surface;
  const elevation=pitch?miniElevation(pitch):Math.PI/6;
  const portraitElevation=pitch?miniElevation(pitch,true):Math.PI/4;
  // Snapshot the map when play opens. A forecast refresh or sunset must
  // never reload the iframe and lose the current match.
  const [conditions]=useState(()=>{
    if(night&&pitch?.court.lit)return 'lights';
    if(weather==='rain')return 'rain';
    if((windMph??0)>=12)return 'breeze';
    return weather==='clear'?'clear':'cloud';
  });
  useEffect(()=>{
    const iframe=frame.current;
    if(!loaded||!iframe)return;
    let disposed=false,detach:(()=>void)|undefined;
    import('../scene/miniTennisRenderer').then(({attachMiniCourt})=>{
      if(disposed)return;
      detach=attachMiniCourt(iframe,surface,setVenue,elevation,portraitElevation,setChange);
      setCourt(detach?'ready':'failed');
    }).catch(()=>{if(!disposed)setCourt('failed');});
    return ()=>{disposed=true;detach?.();};
  },[loaded,surface,elevation,portraitElevation]);
  useEffect(()=>{
    const game=frame.current?.contentDocument;
    game?.documentElement.classList.toggle('expanded',expanded);
    game?.dispatchEvent(new Event('courtviewchange'));
  },[expanded,loaded]);
  useEffect(()=>{
    const iframe=frame.current,canvas=iframe?.contentDocument?.querySelector<HTMLCanvasElement>('#c');
    // The document can finish loading before the 3D court has drawn.
    if(court!=='ready'||!iframe||!canvas)return;
    const town=map?.current;
    const reveal=()=>{
      if(!iframe.isConnected||iframe.classList.contains('ready'))return;
      iframe.classList.add('ready');
      canvas.classList.add('landed');
      canvas.focus({preventScroll:true});
    };
    const place=()=>{
      const rect=canvas.getBoundingClientRect(),offset=iframe.getBoundingClientRect();
      if(!rect.width||!rect.height)return;
      if(!town||!pitch||venue||canvas.dataset.immersive==='true'||!canvas.dataset.span){reveal();return;}
      town.miniView({pitch,x:offset.left+rect.left+rect.width/2,
        y:offset.top+rect.top+rect.height*Number(canvas.dataset.netY),
        span:rect.width*Number(canvas.dataset.span),baseline:canvas.dataset.baseline==='true',
        elevation:Number(canvas.dataset.elevation),reveal});
    };
    const observer=new ResizeObserver(place);
    observer.observe(canvas);
    observer.observe(iframe);
    // Loading the 3D court or returning to the archive can change the
    // angle without a size change, so also follow its projection.
    const syncCamera=()=>{
      root.current?.toggleAttribute('data-broadcast',canvas.dataset.broadcast==='true');
      place();
    };
    syncCamera();
    const angleObserver=new MutationObserver(syncCamera);
    angleObserver.observe(canvas,{attributes:true,attributeFilter:['data-elevation','data-broadcast']});
    return ()=>{observer.disconnect();angleObserver.disconnect();town?.miniView(null);};
  },[court,map,pitch,venue,expanded]);
  useEffect(()=>{
    const gameAction=(event:MessageEvent)=>{
      if(event.origin!==window.location.origin||event.source!==frame.current?.contentWindow)return;
      if(event.data?.type==='islington-tennis:close-game')onClose();
      if(event.data?.type==='islington-tennis:resize-game')toggleView();
      if(event.data?.type==='islington-tennis:plan-practice'&&isPracticeDrill(event.data.drill)){
        onPlan?.(event.data.drill,event.data.focus);
      }
    };
    window.addEventListener('message',gameAction);
    return()=>window.removeEventListener('message',gameAction);
  },[onClose,onPlan,toggleView]);
  useEffect(()=>{
    const dialog=root.current!,returnFocus=document.activeElement;
    dialog.showModal();
    return()=>{
      dialog.close();
      // A direct pitch tap focuses the map canvas. Return to Play so the same
      // court can be replayed with the keyboard without picking it again.
      const previous=returnFocus instanceof HTMLElement && returnFocus.isConnected
        && !returnFocus.matches('body, .town-map__canvas') && !returnFocus.closest('[inert]') ? returnFocus : null;
      const target=previous??document.querySelector<HTMLButtonElement>('.visit-bar .mini-tennis-launch')
        ??document.querySelector<HTMLButtonElement>('.mini-tennis-footer')
        ??document.querySelector<HTMLButtonElement>('.map-courts__trigger');
      target?.focus({preventScroll:true});
    };
  },[]);
  const sizeLabel=expanded?'Restore court view':'Full view';
  const pitchLabel=pitch ? pitch.name+(pitch.view?' · View '+pitch.view:'') : '';
  const source=pitch ? 'aspect='+pitch.length/pitch.width+'&court='+encodeURIComponent(pitchLabel)+(surface==='grass'?'&surface=grass':'') : 'aspect=1.57&venue='+clubCourt;
  return <dialog ref={root} className={`mini-tennis ${expanded?'is-expanded':''}${venue?' is-stadium':''}${clubCourt?' from-atlas':''}`} aria-label="Mini tennis"
    onCancel={event=>{event.preventDefault();event.stopPropagation();if(expanded)toggleView();else onClose();}}>
    <header className="mini-tennis__heading">
      <div><Icon name="ball" size={24}/><div><strong>Mini tennis</strong><span>{change?'Change ends':venue||pitchLabel||'Tennis atlas'}</span></div></div>
      <button className="mini-tennis__size" onClick={toggleView} aria-pressed={expanded} aria-keyshortcuts="F" aria-label={sizeLabel} title={sizeLabel}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={expanded?'M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6':'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6'}/>
        </svg>
        <span>{expanded?'Restore':'Full view'}</span>
      </button>
      <CloseButton label={clubCourt?'Back to the atlas':'Back to the map'} onClick={onClose}/>
    </header>
    {court==='failed' ? <div className="mini-tennis__error" role="alert">
      The 3D court couldn’t load.
      <button type="button" className="pill" onClick={()=>{setLoaded(false);setCourt('loading');}}>Try again</button>
    </div> : <iframe ref={frame} allow="gamepad" src={`/games/tie-break/index.html?${source}&play=match&conditions=${conditions}${pitch?.court.lit?'&lit=1':''}${drill?'&drill='+drill:''}`} title="Play mini tennis" onLoad={()=>setLoaded(true)}/>}
  </dialog>;
}
