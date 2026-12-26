import { Vector3 } from 'three'
import { venues } from '../data/venues.ts'
import { boroughCourtDimensions, boroughCourts, courtSites } from './boroughGeometry.ts'

type Point = { x: number; z: number }

/** A direct tap always wins. For a site visit choose the enclosure nearest
 * the current view, or the nearest mapped court for the global launcher. */
export function chooseMiniCourt(centre: Point, siteId?: string, pitchId?: number) {
  const candidates = courtSites(venues).filter(site => !siteId || site.id===siteId)
    .flatMap(({id,name,courts}) => courts.map((court,i) => ({id,name,court,view:courts.length>1?i+1:undefined})))
  const distance = ({court}:typeof candidates[number]) => Math.hypot(court.x-centre.x,court.z-centre.z)
  const match = candidates.find(({court}) => court.id===pitchId)
    ?? candidates.sort((a,b) => distance(a)-distance(b))[0]
  if (!match) return null
  return {...match, ...miniSize(match.court)}
}

function miniSize(court: typeof boroughCourts[number]) {
  // Keep half the run-off visible. Adjacent enclosures sometimes share it,
  // so allow room for the grass on our side of the dividing line too.
  const {w,d,ow,od} = boroughCourtDimensions(court)
  const cos = Math.cos(court.rotation), sin = Math.sin(court.rotation)
  let width = (w + ow) / 2
  for (const other of boroughCourts) {
    if (other.id === court.id || Math.abs(Math.cos(other.rotation-court.rotation)) < .98) continue
    const dx = (other.x-court.x)*10, dz = (other.z-court.z)*10
    if (Math.abs(dx*sin + dz*cos) >= (d+boroughCourtDimensions(other).d)/2) continue
    const spacing = Math.abs(dx*cos - dz*sin)
    // The on-map grass in Tie-Break reaches 108% of the clay width.
    width = Math.min(width, spacing / 1.08)
  }
  // The existing net posts sit at ±0.57 of the white-line width.
  const length = (d + od) / 2
  return {width:Math.max(w*1.14,width)/10, length:length/10}
}

// Preview the same inset the pixel court will occupy, including on shared run-off.
export function miniCourtCorners(court: typeof boroughCourts[number]) {
  const {width,length}=miniSize(court)
  const cos=Math.cos(court.rotation),sin=Math.sin(court.rotation)
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>({
    x:court.x+(x*width*cos+z*length*sin)/2,
    z:court.z+(z*length*cos-x*width*sin)/2,
  }))
}

export type MiniCourt = NonNullable<ReturnType<typeof chooseMiniCourt>>

// Projecting the stored building footprints at their drawn heights onto the
// court insets from both ends showed these rooflines crossing the 30° view.
// Key by mapped court so the other pitches at the same venue keep their angle.
const raisedCourts = new Set([
  161419463, 161419464, // Islington Tennis Centre
  822319978, 822319979, 822319980, 822319981, // Coolhurst
  1181489933, 1181489932, // Barbican
  369759645, // Parliament Hill
  803099055, 1024496320, 803099056, // Cartwright Gardens
  1392165422, 1392165419, // Camden Street
  191261853, 1182277530, // Golden Lane
  1417528881, 371353113, // Parliament Hill School
  1377238738, // Stationers Park
  26980315, // Aske Gardens
  416095810, // Lewis Street
  1423690318, // Maria Fidelis
])
export function miniElevation(pitch: MiniCourt) {
  return raisedCourts.has(pitch.court.id) ? 41*Math.PI/180 : Math.PI/6
}

export type MiniView = {
  pitch: MiniCourt
  x: number
  y: number
  span: number
  baseline?: boolean
  elevation?: number
  reveal: () => void
}

/** Match the game's elevation in radians. Keep the 30° diagonal for the
 * original artwork and use its projected court width in CSS pixels. */
export function miniCamera(pitch: MiniCourt, from: Point, span: number, unitsPerPixel: number, baseline=false, elevation=Math.PI/6) {
  const yaw = pitch.court.rotation - (baseline ? 0 : Math.PI/4)
  const polar = baseline ? Math.PI/4 : Math.PI/2 - elevation
  const offset = new Vector3().setFromSphericalCoords(700, polar, yaw)
  if (offset.x*from.x + offset.z*from.z < 0) {
    offset.x *= -1
    offset.z *= -1
  }
  const pixelsPerUnit = baseline ? span / pitch.width : span * Math.SQRT2 / (pitch.length+pitch.width)
  return {offset, zoom:pixelsPerUnit * unitsPerPixel, lift:.016 * Math.sin(polar) * pixelsPerUnit}
}

/** Keep both doubles alleys, the near player's feet and the far toss
 * inside the space between the scoreboard and controls. */
export function fullCourtLens(ratio:number, paired:boolean) {
  const portrait=Math.min(1,Math.max(0,1.5-ratio))
  const distance=(paired?37:34)+portrait*5, rise=(paired?14:13.2)+portrait*28
  const near=Math.atan2(rise,distance-13.3), far=Math.atan2(rise-3.5,distance+12.2)
  const angle=(near+far)/2
  const nearest=(distance-12.65)*Math.cos(angle)+(rise-2.2)*Math.sin(angle)
  const half=Math.max((near-far)/2*(1.075-.075*portrait),Math.atan2(6.6,nearest*ratio))
  return {distance,rise,angle,half}
}

/** Keep a 7–14 CSS pixel ball in perspective where possible. On very
 * small screens never exceed the map ball's radius in court units. */
export function fullBallRadius(pixelsPerUnit:number) {
  return Math.min(.195,Math.max(3.5/pixelsPerUnit,Math.min(.074,7/pixelsPerUnit)))
}
