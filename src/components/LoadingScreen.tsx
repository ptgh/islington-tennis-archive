import { useEffect, useRef, useState } from 'react';
import ballLogo from '../assets/loading-ball.jpg.asset.json';
import ballOutline from '../assets/loading-ball.svg?inline';
import './LoadingScreen.css';

export function LoadingScreen({ ready }: { ready: boolean }) {
  const mountedAt = useRef(performance.now());
  const [visible, setVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!ready) return;
    let finish: ReturnType<typeof setTimeout> | undefined;
    const start = setTimeout(() => {
      setLeaving(true);
      finish = setTimeout(() => setVisible(false), 350);
    }, Math.max(0, 900 - (performance.now() - mountedAt.current)));
    return () => {
      clearTimeout(start);
      if (finish !== undefined) clearTimeout(finish);
    };
  }, [ready]);

  if (!visible) return null;
  return <div className={`loading-screen${leaving ? ' is-leaving' : ''}`} role="status" aria-live="polite" aria-label="Loading Islington Tennis">
    {/* Vite can return the app HTML for a Lovable asset. The inline outline
        paints immediately and stays in place if the original cannot decode. */}
    <div className="loading-screen-art" aria-hidden="true"
      style={{backgroundImage: `url("${ballLogo.url}"), url("${ballOutline}")`}} />
    <p className="loading-screen-name">Islington Tennis</p>
    <p className="loading-screen-caption">London, at play.</p>
  </div>;
}
