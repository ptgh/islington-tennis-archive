import * as THREE from 'three';

export type MapLabelBox = { left:number; right:number; top:number; bottom:number };
type StationAnchor = { x:number; y:number; labelWidth:number };

// A number sits in a 44px square above its geographic anchor. Keep the
// nearest overview dot clear of that hit area, easing out as it leaves.
export function overviewPinShift(width:number,x:number,y:number,sites:{x:number;y:number}[]){
  let shift=0;
  for(const site of sites){
    const dx=x-site.x, dy=Math.abs(y-22-site.y);
    if(Math.abs(dx)>=32 || dy>=42)continue;
    const move=(32-Math.abs(dx))*(1-THREE.MathUtils.smoothstep(dy,30,42));
    if(move>Math.abs(shift))shift=dx<0?-move:move;
  }
  return THREE.MathUtils.clamp(shift,Math.min(0,22-x),Math.max(0,width-22-x));
}

// Bisect the gap on the side facing another dot. The 6px radius plus
// 12px touch padding can cover a neighbour only 7px away at borough scale.
export function dotTouchInsets(dot:{x:number;y:number},sites:{x:number;y:number}[]){
  const edges=[-12,-12,-12,-12];
  for(const site of sites){
    if(site===dot)continue;
    const dx=site.x-dot.x,dy=site.y-dot.y;
    const edge=Math.abs(dx)>Math.abs(dy)?(dx>0?1:3):(dy>0?2:0);
    edges[edge]=Math.max(edges[edge],6-Math.max(Math.abs(dx),Math.abs(dy))/2);
  }
  return edges.some(edge=>edge>-12)?edges.join('px ')+'px':'';
}

/** Keep every court dot in place. Swing its name to the other side, then
 * stagger a close pair vertically. Leave the dot operable if neither fits. */
export function courtLabelLayout(width:number, inset:number, occupied:MapLabelBox[], sites:StationAnchor[]) {
  const boxes=sites.map(({x,y})=>({left:x-10,right:x+10,top:y-10,bottom:y+10}));
  const reserved=[...occupied,...boxes];
  return sites.map(({x,y,labelWidth})=>{
    for(const shift of [0,-21,21]) for(const left of [false,true]){
      const start=left?x-11-labelWidth:x+11;
      const box={left:start,right:start+labelWidth,top:y+shift-14,bottom:y+shift+14};
      if(box.left<inset+8 || box.right>width-8 || reserved.some(other=>
        box.left<other.right && box.right>other.left && box.top<other.bottom && box.bottom>other.top))continue;
      reserved.push(box);
      return {left,shift,box};
    }
    return {left:x-inset>width-x,shift:0,box:null};
  });
}

// Only follow an uninterrupted zoom from the home view. Panning even
// slightly or orbiting takes the camera off this path until the next reset.
export function zoomToBorough(camera:THREE.OrthographicCamera,target:THREE.Vector3,previous:number,
  minimum:number,home:{target:THREE.Vector3;eye:THREE.Vector3},overview:THREE.Vector3) {
  const amount=(zoom:number)=>1-THREE.MathUtils.smoothstep(Math.log(zoom/minimum),0,Math.log(2.5));
  const from=amount(previous),to=amount(camera.zoom);
  if(from===to)return;
  const delta=overview.clone().sub(home.target);
  if(target.distanceToSquared(home.target.clone().addScaledVector(delta,from))>1e-8 ||
    camera.position.distanceToSquared(home.eye.clone().addScaledVector(delta,from))>1e-8)return;
  target.addScaledVector(delta,to-from);
  camera.position.addScaledVector(delta,to-from);
}

/** Keep the geography fixed. Reserve pins first, then roundels, then names.
 * The margins include the overhangs of the larger interchange signs. */
export function stationLabelLayout(width:number, pins:MapLabelBox[], stations:StationAnchor[]) {
  const occupied = [...pins];
  function reserve(box:MapLabelBox) {
    if (box.left < 2 || box.right > width-2 || occupied.some(other =>
      box.left < other.right && box.right > other.left &&
      box.top < other.bottom && box.bottom > other.top)) return false;
    occupied.push(box);
    return true;
  }
  const marks = stations.map(({x,y}) => reserve({left:x-17,right:x+17,top:y-14,bottom:y+14}));
  return stations.map(({x,y,labelWidth},i) => {
    if (!marks[i]) return 'hidden';
    const span = {top:y-13,bottom:y+19};
    if (reserve({...span,left:x+17,right:x+labelWidth+20})) return 'right';
    if (reserve({...span,left:x-labelWidth-20,right:x-17})) return 'left';
    return 'symbol';
  });
}

/** Long trips rise to a height where the flat map is sharp, then descend onto 3D that
 * has already loaded; flying low would stretch the overview across the whole screen. */
export function flightPlan(distance: number, fromZoom: number, toZoom: number, viewWidth: number, minZoom: number) {
  const duration = Math.round(THREE.MathUtils.clamp(1400 + distance * 3.4, 1700, 2600));
  if (distance < viewWidth / fromZoom * .6) return { duration, cruise: null };
  const cruise = THREE.MathUtils.clamp(viewWidth / (distance * 1.5), Math.max(minZoom, 1.6), 4.2);
  return { duration, cruise: cruise < Math.min(fromZoom, toZoom) ? cruise : null };
}

/** Zoom moves evenly in scale, which is what the eye reads as constant speed. */
export function flightZoom(fromZoom: number, toZoom: number, cruise: number | null, eased: number) {
  const from = Math.log(fromZoom), to = Math.log(toZoom);
  const dip = cruise === null ? 0 : Math.max(0, (from + to) / 2 - Math.log(cruise));
  return Math.exp(from + (to - from) * eased - dip * 4 * eased * (1 - eased));
}

/** Climb above the near roof as the grounds give way to the main show court.
 * Follow the same path back out, leaving a manually panned or rotated view alone. */
export const clubOverviewEye = new THREE.Vector3(420, 510, 680);
export const clubCourtEye = new THREE.Vector3(345, 775, 425);
export function zoomClubOverview(camera: THREE.OrthographicCamera, target: THREE.Vector3, previousZoom: number, court: {x:number; z:number}) {
  const approach = (zoom:number) => THREE.MathUtils.smoothstep(Math.log(zoom), 0, Math.log(3.8));
  const from = approach(previousZoom), to = approach(camera.zoom);
  if (from === to) return;
  const centre = new THREE.Vector3(court.x, 0, court.z);
  const pivot = centre.clone().multiplyScalar(from);
  const eye = clubOverviewEye.clone().lerp(clubCourtEye, from).add(pivot);
  if (target.distanceToSquared(pivot) > 1e-8 || camera.position.distanceToSquared(eye) > 1e-8) return;
  target.copy(centre).multiplyScalar(to);
  camera.position.lerpVectors(clubOverviewEye, clubCourtEye, to).add(target);
  camera.lookAt(target);
}

const OWN_SCROLLING = 'dialog,.tennis-atlas,.directory-panel,.ask-dialog,.map-courts__panel,.places-panel,.weather-panel,.lighting-popover,.map-view-panel';
const FLOATS_OVER_MAP = '.pill,.icon-button,.map-toolbar,.map-footer,.app-header';
/** Pins, labels and floating buttons sit on top of the canvas, so a gesture that starts on
 * one never reaches it, and a pinch then zooms the whole page. Panels keep their own
 * scrolling, and the browser's pinch-zoom stays available over them for anyone who needs it. */
export function wheelBelongsToMap(target: { closest: (selector: string) => unknown }, pinch: boolean) {
  if (target.closest(OWN_SCROLLING)) return false;
  return !!target.closest('.town-map') || (pinch && !!target.closest(FLOATS_OVER_MAP));
}

/** Orbit around the current target, preserving zoom, distance and geographic focus. */
export function orbitMapCamera(camera: THREE.Camera, target: THREE.Vector3, minPolar: number, maxPolar: number, yaw: number | 'north', pitch: number) {
  const orbit = new THREE.Spherical().setFromVector3(camera.position.clone().sub(target));
  // projectPoint maps increasing latitude towards -Z, seen from the south.
  orbit.theta = yaw === 'north' ? 0 : orbit.theta + yaw;
  orbit.phi = THREE.MathUtils.clamp(orbit.phi + pitch, minPolar, maxPolar);
  camera.position.copy(target).add(new THREE.Vector3().setFromSpherical(orbit));
  camera.lookAt(target);
}

/** Shift + trackpad scroll gives desktop users the phone's two-axis orbit gesture. */
export function attachMapOrbitGesture(canvas: HTMLElement, orbit: (yaw: number, pitch: number) => void) {
  const wheel = (event: WheelEvent) => {
    if (!event.shiftKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 160 : 1;
    orbit(THREE.MathUtils.clamp(event.deltaX * scale, -100, 100) * -.004, THREE.MathUtils.clamp(event.deltaY * scale, -100, 100) * -.004);
  };
  canvas.addEventListener('wheel', wheel, { capture: true, passive: false });
  return () => canvas.removeEventListener('wheel', wheel, { capture: true });
}
