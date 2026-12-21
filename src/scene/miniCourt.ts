import { Vector3 } from 'three'
import { venues } from '../data/venues.ts'
import { boroughCourtDimensions, boroughCourts, courtsNearVenue, otherCourtPins } from './boroughGeometry.ts'

type Point = { x: number; z: number }

/** A direct tap always wins. For a site visit choose the enclosure nearest
 * the current view, or the nearest mapped court for the global launcher. */
export function chooseMiniCourt(centre: Point, siteId?: string, pitchId?: number) {
  const sites = [
    ...venues.map(({id,name,lat,lng}) => ({id,name,courts:courtsNearVenue(lat,lng)})),
    ...otherCourtPins,
  ]
  const candidates = sites.filter(site => !siteId || site.id===siteId)
    .flatMap(({id,name,courts}) => courts.map(court => ({id,name,court})))
  const distance = ({court}:typeof candidates[number]) => Math.hypot(court.x-centre.x,court.z-centre.z)
  const match = candidates.find(({court}) => court.id===pitchId)
    ?? candidates.sort((a,b) => distance(a)-distance(b))[0]
  if (!match) return null
  // Keep half the run-off visible. Adjacent enclosures sometimes share it,
  // so allow room for the grass on our side of the dividing line too.
  const {court} = match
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
  return {...match, width:Math.max(w*1.14,width)/10, length:length/10}
}

export type MiniCourt = NonNullable<ReturnType<typeof chooseMiniCourt>>
export type MiniView = {
  pitch: MiniCourt
  x: number
  y: number
  span: number
  reveal: () => void
}

/** Tie-Break looks diagonally down at 30 degrees. Both ends are equivalent,
 * so take the shorter orbit. The artwork reports the clay's projected width
 * (excluding the transparent margin), in CSS pixels. */
export function miniCamera(pitch: MiniCourt, from: Point, span: number, unitsPerPixel: number) {
  const yaw = pitch.court.rotation - Math.PI/4
  const offset = new Vector3().setFromSphericalCoords(700, Math.PI/3, yaw)
  if (offset.x*from.x + offset.z*from.z < 0) {
    offset.x *= -1
    offset.z *= -1
  }
  const pixelsPerUnit = span * Math.SQRT2 / (pitch.length+pitch.width)
  return {offset, zoom:pixelsPerUnit * unitsPerPixel, lift:.016 * Math.cos(Math.PI/6) * pixelsPerUnit}
}
