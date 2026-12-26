import { Vector3 } from 'three'
import { venues } from '../data/venues.ts'
import { boroughCourtDimensions, boroughCourts, courtRunOffLength, courtSites } from './boroughGeometry.ts'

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
  width = Math.max(w*1.14,width)
  const length = courtRunOffLength(d,width,(d + od) / 2)
  return {width:width/10, length:length/10}
}

// Preview the same inset the pixel court will occupy, including on shared run-off.
export function miniCourtCorners(court: typeof boroughCourts[number]) {
  const {width,length}=miniSize(court)
  return courtCorners(court,width,length)
}

/** Source polygons can describe either the lines or the enclosure. Fit a
 * watched rally to the same fence dimensions that createBoroughCourts draws. */
export function rallyCorners(court: typeof boroughCourts[number]) {
  const {ow,od}=boroughCourtDimensions(court)
  return courtCorners(court,ow/10,od/10)
}

function courtCorners(court: typeof boroughCourts[number], width:number, length:number) {
  const cos=Math.cos(court.rotation),sin=Math.sin(court.rotation)
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>({
    x:court.x+(x*width*cos+z*length*sin)/2,
    z:court.z+(z*length*cos-x*width*sin)/2,
  }))
}

export type MiniCourt = NonNullable<ReturnType<typeof chooseMiniCourt>>

// The clearance test projects walls in the local map cells across each
// inset, including its grass edge. Store only obstructed views so entering
// a match never needs to fetch cells. Ends follow the mapped long axis.
type Clearance = {end?:1|-1; degrees?:number; baselineEnd?:1|-1; baselineDegrees?:number}
const clearance: Partial<Record<number,Clearance>> = {
  394437997:{end:-1}, 394437995:{end:1}, 394440761:{end:1,baselineEnd:1}, // Highbury Fields
  161419463:{end:-1}, 161419464:{degrees:46,baselineEnd:1}, // Islington Tennis Centre
  138566168:{degrees:41}, // Spa Fields
  1369136513:{end:-1,baselineEnd:-1}, 1369136512:{end:1}, // Elizabeth Garrett Anderson
  822319978:{end:-1,baselineEnd:-1}, 822319979:{end:-1,baselineEnd:-1}, // Coolhurst
  822319980:{end:1,baselineEnd:1}, 822319981:{end:1,baselineEnd:1}, 822319983:{end:-1},
  1181489933:{end:-1,degrees:72,baselineEnd:-1,baselineDegrees:78}, // Barbican
  1181489932:{end:1,degrees:72,baselineEnd:1,baselineDegrees:78},
  369759645:{end:-1}, 369759649:{end:-1}, // Parliament Hill
  375395538:{end:1}, // Waterlow Park
  803099055:{end:-1}, 1024496320:{end:-1,degrees:41}, 803099056:{end:1}, // Cartwright Gardens
  1392165422:{end:1}, 1392165421:{end:1}, 1392165419:{end:-1}, // Camden Street
  191261853:{end:1,degrees:50,baselineEnd:1}, 1182277530:{end:1,baselineEnd:1}, // Golden Lane
  1417528881:{end:-1}, 1417528882:{end:1,degrees:41}, 371353113:{end:-1,degrees:46}, // Parliament Hill School
  1377238738:{end:1}, // Stationers Park
  26980315:{end:1,baselineEnd:1}, // Aske Gardens
  416095810:{end:-1,degrees:78,baselineEnd:-1,baselineDegrees:84}, // Lewis Street
  1423690318:{degrees:41}, // Maria Fidelis
}
export function miniElevation(pitch: MiniCourt, baseline=false) {
  const view=clearance[pitch.court.id]
  const degrees=baseline ? view?.baselineDegrees ?? 45 : view?.degrees ?? 30
  return degrees*Math.PI/180
}

/** Watched rallies use a wider choice of bearings than the playable inset.
 * Keep the same approach across a site when buildings block the usual view. */
export function rallyOffset(site:string, single:boolean) {
  if (['coolhurst','parliament-hill-school','camden-street'].includes(site)) return new Vector3(-182,618,343)
  if (['golden-lane','stationers-park','lewis-street'].includes(site)) return new Vector3(-12,618,-388)
  if (single || ['barbican','islington-tennis-centre','highbury-fields'].includes(site)) return new Vector3(343,618,182)
  return new Vector3(275,480,475)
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

/** Match the game's elevation in radians and projected court width in CSS
 * pixels. Approach from the nearer end whenever both views are clear. */
export function miniCamera(pitch: MiniCourt, from: Point, span: number, unitsPerPixel: number, baseline=false, elevation=miniElevation(pitch,baseline)) {
  const yaw = pitch.court.rotation - (baseline ? 0 : Math.PI/4)
  const polar = Math.PI/2 - elevation
  const offset = new Vector3().setFromSphericalCoords(700, polar, yaw)
  const view=clearance[pitch.court.id]
  const end=baseline ? view?.baselineEnd : view?.end
  if (end ? end<0 : offset.x*from.x + offset.z*from.z < 0) {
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
  const distance=(paired?39:37)+portrait*5, rise=(paired?15.5:14.7)+portrait*28
  const near=Math.atan2(rise,distance-13.3), far=Math.atan2(rise-3.5,distance+12.2)
  const angle=(near+far)/2
  const nearest=(distance-12.65)*Math.cos(angle)+(rise-2.2)*Math.sin(angle)
  const half=Math.max((near-far)/2*(1.15-.15*portrait),Math.atan2(6.6,nearest*ratio))
  return {distance,rise,angle,half}
}

/** Give the ball a small visibility allowance at a distance. Cap the
 * allowance in court units too, especially in short landscape windows. */
export function matchBallRadius(pixelsPerUnit:number,immersive:boolean) {
  const preferred=immersive?.047:.089
  return Math.min(.155,Math.max(2.5/pixelsPerUnit,Math.min(preferred,(immersive?4.8:3.5)/pixelsPerUnit)))
}
