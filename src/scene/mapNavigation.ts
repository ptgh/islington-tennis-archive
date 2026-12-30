import * as THREE from 'three';

export type MapLabelBox = { left:number; right:number; top:number; bottom:number };
type StationAnchor = { x:number; y:number; labelWidth:number };

type PinCentre = {x:number;y:number};
type OverviewPin = PinCentre & {chip?:MapLabelBox}

export function coversTime(x:number,y:number,b:MapLabelBox){
  return x>b.left-21 && x<b.right+21 && y>b.top-21 && y<b.bottom+21
}

// In landscape a phone can have two rows of controls at either end.
// Project the centre into the nearest open strip, keeping the real court
// at the other end of its leader. Only spread dots that need to move.
export function landscapeMarker(point:PinCentre,width:number,height:number,tools:MapLabelBox[],dots:PinCentre[],numbers?:OverviewPin[],time=false):OverviewPin{
  const pad=numbers?21:12
  const clear=(x:number,y:number)=>y>=pad && y<=height-pad &&
    !tools.some(b=>x>b.left-pad && x<b.right+pad && y>b.top-pad && y<b.bottom+pad)
  if(!numbers && clear(point.x,point.y))return point
  const rows=numbers?.some(p=>p.chip)?tools.concat(numbers.flatMap(p=>p.chip?[p.chip]:[])):tools
  let best:OverviewPin=point,distance=Infinity
  const tryAt=(x:number,y:number)=>{
    // A time can yield its space to another court. Don't send a button
    // under the toolbar or across the map just to preserve the time.
    const occupied=numbers?.some(p=>p.chip && coversTime(x,y,p.chip))
    const d=(x-point.x)**2+(y-point.y)**2+(occupied?128**2:0)
    if(d>=distance || !clear(x,y))return
    if(dots.some(p=>p!==point && Math.max(Math.abs(x-p.x),Math.abs(y-p.y))<(numbers?24:14)))return
    if(numbers?.some(p=>Math.hypot(x-p.x,y-p.y)<35))return
    // Keep the time level with its own number. It must also clear dots
    // and earlier pins, even when the button itself still fits.
    if(time){
      for(const left of [x+24,x-120]){
        const right=left+96,top=y-11,bottom=y+11
        if(left<4 || right>width-4 || tools.some(b=>left<b.right && right>b.left && top<b.bottom && bottom>b.top))continue
        if(dots.some(p=>p.x>left-9 && p.x<right+9 && Math.abs(y-p.y)<20))continue
        const chip={left,right,top,bottom}
        if(numbers?.some(p=>coversTime(p.x,p.y,chip) || (p.chip && left<p.chip.right && right>p.chip.left && top<p.chip.bottom && bottom>p.chip.top)))continue
        best={x,y,chip}
        distance=d
        return
      }
    }
    // Prefer a nearby spot with the time. In a crowd, keep the pin
    // close to its court and leave the time in the accessible name.
    const cost=d+(time?36**2:0)
    if(cost<distance){
      best={x,y}
      distance=cost
    }
  }
  for(const dx of [0,-18,18,-36,36,-54,54,-72,72,-90,90,-108,108]){
    if(dx*dx>=distance)break
    const x=point.x+dx
    if(x<pad || x>width-pad)continue
    tryAt(x,point.y)
    for(const b of rows){
      if(x<=b.left-pad || x>=b.right+pad)continue
      tryAt(x,b.bottom+pad)
      tryAt(x,b.top-pad)
      // Another number may already occupy the edge of the control row.
      if(numbers){
        tryAt(x,b.bottom+pad+36)
        tryAt(x,b.top-pad-36)
      }
    }
    if(numbers)for(const dy of [-18,18,-36,36,-54,54])tryAt(x,point.y+dy)
  }
  return best
}

// A phone's zoom controls can cover an entire court dot. Bring just that
// dot in from the edge and leave room for the next one in a tight cluster.
export function overviewDotPosition(dot:PinCentre,sites:readonly PinCentre[],tools:MapLabelBox){
  const {left,right,top,bottom}=tools
  if(dot.x<left-12 || dot.x>right+12 || dot.y<top-12 || dot.y>bottom+12)return dot
  const vertical=bottom-top>right-left
  let x=vertical?left-14:dot.x,y=vertical?dot.y:top-14
  while(sites.some(p=>p!==dot && Math.hypot(p.x-x,p.y-y)<14)){
    if(vertical)x-=15
    else y-=15
  }
  return {x,y}
}

// The 44px button is centred 22px above the geographic anchor. When a
// dot passes directly underneath, arc over it instead of jumping 64px.
export function overviewPinShift(width:number,x:number,y:number,sites:readonly PinCentre[],placed:readonly PinCentre[]=[],toolbar?:MapLabelBox){
  const {clamp,smoothstep}=THREE.MathUtils;
  const centre=y-22;
  let left=0,right=0;
  for(const site of sites){
    const dx=x-site.x, dy=Math.abs(centre-site.y);
    const gap=32-Math.abs(dx);
    if(gap<=0 || dy>=32)continue;
    const move=clamp(3*dx,-gap,gap)*(1-smoothstep(dy,22,32));
    left=Math.min(left,move);
    right=Math.max(right,move);
  }
  // Leave a finger's width beside the phone's vertical zoom controls.
  const edge=toolbar && centre>toolbar.top-22 && centre<toolbar.bottom+22
    ? toolbar.left-24-x : Math.max(0,width-22-x);
  const shift=clamp(left+right,Math.min(0,22-x),edge);
  let lift=0;
  for(const site of sites){
    const dx=Math.abs(x+shift-site.x),dy=centre-site.y;
    if(dx>=32 || Math.abs(dy)>=30)continue;
    // Tuck below a higher dot only when the leader still points down.
    const move=(dy>8?dy-30:dy+30)*(1-smoothstep(dx,22,32));
    if(Math.abs(move)>Math.abs(lift))lift=move;
  }
  // At the screen edge the first choice can land on a second court.
  // Try nearby positions without moving any dot or previously placed pin.
  const blocked=(u:number,v:number)=>
    (!!toolbar && x+u>toolbar.left-22 && centre-v>toolbar.top-22 && centre-v<toolbar.bottom+22) ||
    sites.some(p=>Math.abs(x+u-p.x)<23 && Math.abs(centre-v-p.y)<23) ||
    // The numbered button has square corners beyond the painted circle.
    placed.some(p=>Math.max(Math.abs(x+u-p.x),Math.abs(centre-v-p.y))<24 || Math.hypot(x+u-p.x,centre-v-p.y)<28);
  if(blocked(shift,lift)){
    for(const u of [0,16,-16,28,-28,40,-40,56,-56,-72,-88])for(const v of [0,16,-16,32,-32,48]){
      if(x+u>=22 && x+u<=width-22 && centre-v>=22 && !blocked(u,v))return {shift:u,lift:v};
    }
  }
  return {shift,lift};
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

// At full extent on a short phone the open map is below the screen
// centre. Orbit around that patch of ground while the view is still fitted.
export function orbitBorough(camera:THREE.OrthographicCamera,target:THREE.Vector3,from:number,to:number,distance:number) {
  const delta=new THREE.Vector3(Math.sin(from)-Math.sin(to),0,Math.cos(from)-Math.cos(to)).multiplyScalar(distance);
  target.add(delta);
  camera.position.add(delta);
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
