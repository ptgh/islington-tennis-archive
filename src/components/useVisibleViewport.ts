import { useEffect } from 'react'

// Sample once on entry. Rotation and browser chrome changes must respect the
// visitor's choice to open or close the hub or club details.
export function startWithMapDetails() {
 return !window.matchMedia('(max-width:760px), (max-height:560px) and (pointer:coarse)').matches
}

/** Keep map controls inside the visible browser area, including pinch zoom and
 * mobile chrome/keyboard changes. The guide retains its own fixed-sheet bounds. */
export function useVisibleViewport() {
 useEffect(()=>{
  const viewport=window.visualViewport,style=document.documentElement.style
  const update=()=>{
   const width=viewport?.width??window.innerWidth
   const height=viewport?.height??window.innerHeight
   style.setProperty('--app-visible-width',`${width}px`)
   if(width<1100)document.documentElement.setAttribute('data-map-controls-stacked',width<761?'tight':'')
   else document.documentElement.removeAttribute('data-map-controls-stacked')
   document.documentElement.toggleAttribute('data-map-short',height<540)
   style.setProperty('--app-visible-height',`${height}px`)
   style.setProperty('--app-visible-left',`${viewport?.offsetLeft??0}px`)
   style.setProperty('--app-visible-top',`${viewport?.offsetTop??0}px`)
  }
  update();viewport?.addEventListener('resize',update);viewport?.addEventListener('scroll',update);window.addEventListener('resize',update)
  return()=>{viewport?.removeEventListener('resize',update);viewport?.removeEventListener('scroll',update);window.removeEventListener('resize',update);document.documentElement.removeAttribute('data-map-controls-stacked');document.documentElement.removeAttribute('data-map-short');for(const key of ['width','height','left','top'])style.removeProperty(`--app-visible-${key}`)}
 },[])
}
