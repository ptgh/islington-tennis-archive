import { useEffect, useId, useRef } from 'react';
import { Icon } from './Icon';
import { CloseButton } from './CloseButton';
import './MapViewControl.css';

export function MapViewControl({ open, onOpenChange, onOrbit, onReset }: { open: boolean; onOpenChange: (open: boolean) => void; onOrbit: (yaw: number | 'north', pitch: number) => void; onReset: () => void }) {
  const id = useId(), root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), first = useRef<HTMLButtonElement>(null);
  const close = () => { onOpenChange(false); trigger.current?.focus({preventScroll:true}); };
  useEffect(() => { if (open) first.current?.focus({preventScroll:true}); }, [open]);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) onOpenChange(false); };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open, onOpenChange]);
  return <div ref={root} className="map-view-control" onKeyDown={event => { if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close(); } }}>
    <button ref={trigger} className="icon-button" title="Map view & gestures" aria-label="Map view & gestures" aria-expanded={open} aria-controls={id} onClick={() => onOpenChange(!open)}><Icon name="rotate"/></button>
    {open && <section id={id} className="map-view-panel" aria-label="Map view & gestures">
      <div className="map-view-heading"><h2>Map angle</h2><CloseButton label="Close map view" onClick={close}/></div>
      <div className="map-view-actions">
        <button ref={first} onClick={() => onOrbit(0, .12)}><Icon name="arrow" size={16} style={{ rotate: '-90deg' }}/>Tilt lower</button>
        <button onClick={() => onOrbit(0, -.12)}><Icon name="arrow" size={16} style={{ rotate: '90deg' }}/>Look down</button>
        <button onClick={() => onOrbit(-Math.PI / 8, 0)}><Icon name="back" size={16}/>Turn left</button>
        <button onClick={() => onOrbit(Math.PI / 8, 0)}><Icon name="arrow" size={16}/>Turn right</button>
      </div>
      <div className="map-view-actions map-view-orientation">
        <button title="Keep your place and zoom" onClick={() => onOrbit('north', 0)}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1 14 15 8 12 2 15Z" fill="none" stroke="currentColor" strokeLinejoin="round"/><path d="M8 1 14 15 8 12Z" fill="currentColor"/></svg>
          Face north
        </button>
        <button className="map-view-reset" onClick={onReset}><Icon name="reset" size={16}/>Reset view</button>
      </div>
      <p className="map-view-gesture">Hold Shift and scroll to tilt or turn.</p>
      <p className="map-view-gesture map-view-touch">Drag with two fingers to rotate.</p>
    </section>}
  </div>;
}
