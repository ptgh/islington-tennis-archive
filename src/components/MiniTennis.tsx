import { isPracticeDrill, type PracticeDrill } from '../data/localWeek';
import type { MiniCourt } from '../scene/miniCourt';
import type { TownMapHandle } from './TownMap';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { CloseButton } from './CloseButton';
import { Icon } from './Icon';
import './MiniTennis.css';

/** App's shared card state still owns the game. The dialog keeps keyboard
 * navigation on the court until the player returns to the map. */
export function MiniTennis({onClose,onPlan,pitch,map,drill}:{onPlan:(drill:PracticeDrill,focus:unknown)=>void;drill?:PracticeDrill;onClose:()=>void;pitch:MiniCourt;map:RefObject<TownMapHandle|null>}) {
  const root=useRef<HTMLDialogElement>(null),frame=useRef<HTMLIFrameElement>(null);
  const [expanded,setExpanded]=useState(false);
  const [loaded,setLoaded]=useState(false);
  useEffect(()=>{
    const iframe=frame.current;
    if(!loaded||!iframe)return;
    let disposed=false,detach:(()=>void)|undefined;
    import('../scene/miniTennisRenderer').then(({attachMiniCourt})=>{
      if(!disposed)detach=attachMiniCourt(iframe,pitch.court.surface);
    }).catch(()=>{ /* The original game remains playable if 3D cannot load. */ });
    return ()=>{disposed=true;detach?.();};
  },[loaded,pitch.court.surface]);
  useEffect(()=>{
    frame.current?.contentDocument?.documentElement.classList.toggle('expanded',expanded);
  },[expanded,loaded]);
  useEffect(()=>{
    const iframe=frame.current,canvas=iframe?.contentDocument?.querySelector<HTMLCanvasElement>('#c');
    if(!loaded||!iframe||!canvas)return;
    const town=map.current;
    const reveal=()=>{
      if(!iframe.isConnected||iframe.classList.contains('ready'))return;
      iframe.classList.add('ready');
      canvas.classList.add('landed');
      canvas.focus({preventScroll:true});
    };
    const place=()=>{
      const rect=canvas.getBoundingClientRect(),offset=iframe.getBoundingClientRect();
      if(!rect.width||!rect.height)return;
      if(!town||!canvas.dataset.span){reveal();return;}
      town.miniView({pitch,x:offset.left+rect.left+rect.width/2,
        y:offset.top+rect.top+rect.height*Number(canvas.dataset.netY),
        span:rect.width*Number(canvas.dataset.span),baseline:canvas.dataset.baseline==='true',reveal});
    };
    const observer=new ResizeObserver(place);
    observer.observe(canvas);
    observer.observe(iframe);
    return ()=>{observer.disconnect();town?.miniView(null);};
  },[loaded,map,pitch]);
  useEffect(()=>{
    const gameAction=(event:MessageEvent)=>{
      if(event.origin!==window.location.origin||event.source!==frame.current?.contentWindow)return;
      if(event.data?.type==='islington-tennis:close-game')onClose();
      if(event.data?.type==='islington-tennis:resize-game')setExpanded(value=>!value);
      if(event.data?.type==='islington-tennis:plan-practice'&&isPracticeDrill(event.data.drill)){
        onPlan(event.data.drill,event.data.focus);
      }
    };
    window.addEventListener('message',gameAction);
    return()=>window.removeEventListener('message',gameAction);
  },[onClose,onPlan]);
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
  const sizeLabel=expanded?'Restore court size':'Enlarge court';
  return <dialog ref={root} className={`mini-tennis ${expanded?'is-expanded':''}`} aria-label="Mini tennis"
    onCancel={event=>{event.preventDefault();onClose();}}>
    <header className="mini-tennis__heading">
      <div><Icon name="ball" size={24}/><div><strong>Mini tennis</strong><span>{pitch.name}{pitch.view&&' · View '+pitch.view}</span></div></div>
      <button className="mini-tennis__size" onClick={()=>{
        setExpanded(value=>!value);
        frame.current?.contentDocument?.querySelector('canvas')?.focus({preventScroll:true});
      }} aria-label={sizeLabel} title={sizeLabel}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d={expanded?'M9 3v6H3m18 0h-6V3M3 15h6v6m6 0v-6h6':'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6'}/>
        </svg>
        <span>{expanded?'Restore':'Enlarge'}</span>
      </button>
      <CloseButton label="Back to the map" onClick={onClose}/>
    </header>
    <iframe ref={frame} src={`/games/tie-break/index.html?aspect=${pitch.length/pitch.width}&play=match${drill?'&drill='+drill:''}`} title="Play mini tennis" onLoad={()=>setLoaded(true)}/>
  </dialog>;
}
