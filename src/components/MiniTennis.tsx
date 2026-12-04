import { useEffect, useRef, useState } from 'react';
import { CloseButton } from './CloseButton';
import { Icon } from './Icon';
import './MiniTennis.css';

/** A court nestled in the map. App's shared card state owns its lifetime. */
export function MiniTennis({onClose,venueName}:{onClose:()=>void;venueName?:string}) {
  const root=useRef<HTMLElement>(null),frame=useRef<HTMLIFrameElement>(null);
  const [expanded,setExpanded]=useState(false);
  const [tight,setTight]=useState(()=>{const v=window.visualViewport;return (v?.width??innerWidth)<340||(v?.height??innerHeight)<500;});
  useEffect(()=>{
    const v=window.visualViewport,measure=()=>setTight((v?.width??innerWidth)<340||(v?.height??innerHeight)<500);
    v?.addEventListener('resize',measure);window.addEventListener('resize',measure);
    return()=>{v?.removeEventListener('resize',measure);window.removeEventListener('resize',measure);};
  },[]);
  useEffect(()=>{
    const returnFocus=document.activeElement;
    const closeFromGame=(event:MessageEvent)=>{
      if(event.origin===window.location.origin&&event.source===frame.current?.contentWindow&&event.data?.type==='islington-tennis:close-game')onClose();
    };
    const outside=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node)&&!(event.target instanceof Element&&event.target.closest('.mini-tennis-footer')))onClose();};
    const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();onClose();}};
    window.addEventListener('message',closeFromGame);
    document.addEventListener('pointerdown',outside);
    root.current?.addEventListener('keydown',escape);
    const element=root.current;
    return()=>{
      window.removeEventListener('message',closeFromGame);document.removeEventListener('pointerdown',outside);element?.removeEventListener('keydown',escape);
      const target=returnFocus instanceof HTMLElement&&returnFocus!==document.body&&returnFocus.isConnected&&!returnFocus.closest('[inert]')?returnFocus:document.querySelector<HTMLButtonElement>('.visit-bar .mini-tennis-launch,.mini-tennis-footer,.map-courts__trigger');
      target?.focus({preventScroll:true});
    };
  },[onClose]);
  return <section ref={root} className={`mini-tennis ${expanded?'is-expanded':''} ${tight?'is-tight':''}`} aria-label="Mini tennis">
    <header className="mini-tennis__heading"><div><strong>Mini tennis</strong>{venueName&&<span>{venueName}</span>}</div><nav aria-label="Court view"><button className="mini-tennis__size" onClick={()=>setExpanded(value=>!value)} aria-label={expanded?'Nestle court':'Enlarge court'} title={expanded?'Nestle court':'Enlarge court'}><Icon name={expanded?'minus':'plus'} size={17}/></button><CloseButton label="Back to the map" onClick={onClose}/></nav></header>
    <iframe ref={frame} src="/games/tie-break/index.html" title="Play mini tennis" allow="fullscreen" allowFullScreen onLoad={()=>frame.current?.contentDocument?.querySelector<HTMLCanvasElement>('canvas')?.focus({preventScroll:true})}/>
  </section>;
}
