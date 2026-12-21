import { Vector3 } from 'three'
import { venues } from '../data/venues.ts'
import { boroughCourtDimensions, courtsNearVenue, otherCourtPins } from './boroughGeometry.ts'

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
  const {ow,od} = boroughCourtDimensions(match.court)
  return {...match, width:ow/10, length:od/10}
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
