import * as THREE from 'three'
import type { GeoFeature } from './boroughGeometry.ts'
import type { createCanalDetails } from './mapFurniture.ts'

type Piece = keyof ReturnType<typeof createCanalDetails>
type Boat = 'navy' | 'green' | 'claret'

/** Fittings belong to the same streamed cell as the water. Edge indices follow
 * the stored OSM rings. Berths and boats are illustrative, in metres from
 * each bank, leaving a clear channel for the original moving hull. */
export function canalSites(water: GeoFeature[]) {
  const sites = new Map<Piece, THREE.Matrix4[]>()
  for (const {id, points} of water) {
    function bank(first: number, last: number) {
      const [x,z] = points[first], [endX,endZ] = points[last]
      const angle = Math.atan2(endX-x, endZ-z)
      const dx = Math.sin(angle)*.1, dz = Math.cos(angle)*.1
      function place(piece: Piece, along: number, inward: number, turn=0, length=1) {
        const matrix = new THREE.Matrix4().makeRotationY(angle+turn)
          .scale(new THREE.Vector3(.1,.1,.1*length))
          .setPosition(x+along*dx-inward*dz, 0, z+along*dz+inward*dx)
        const list = sites.get(piece) ?? []
        list.push(matrix)
        sites.set(piece,list)
      }
      function run(piece: 'deck'|'coping'|'reeds', from: number, to: number, inward=piece==='coping' ? .27 : .72) {
        const count = Math.max(1,Math.round((to-from)/4)), pitch = (to-from)/count
        for(let i=0;i<count;i++) place(piece,from+(i+.5)*pitch,inward,0,pitch/4)
      }
      function berth(boat: Boat, along: number, length=18, reverse=false) {
        place(boat,along,2.65,reverse ? Math.PI : 0,length/18)
      }
      // Finger pontoons leave the walkway at right angles. The first
      // board meets the outer stringer, with a hull on either side.
      function finger(along: number, left: Boat, length: number, right?: Boat) {
        for(let i=0;i<4;i++) place('deck',along,3.41+4*i,-Math.PI/2)
        place(left,along-1.93,1.81+length/2,-Math.PI/2,length/18)
        if(right) place(right,along+1.93,9.54,Math.PI/2,.86)
      }
      return {place,run,berth,finger}
    }

    if(id===190850081 && points.length===18) {
      // Battlebridge Basin. Ice Wharf fingers to the north, a visitor
      // landing beneath the museum hoist, then the south-side moorings.
      const ice = bank(6,9), south = bank(10,11), west = bank(14,15)
      ice.run('deck',1,110)
      ice.finger(6,'navy',18,'green')
      ice.finger(15,'claret',15)
      ice.finger(26,'green',13,'navy')
      ice.finger(38,'claret',18,'green')
      ice.finger(49,'navy',16)
      ice.run('reeds',54,66,2.12)
      ice.berth('claret',81,17,true)
      for(const d of [20,69,94]) ice.place('ring',d,1.04)
      south.run('deck',.65,26)
      south.finger(5,'navy',14,'green')
      south.finger(14,'claret',17)
      south.finger(22,'green',18,'navy')
      west.run('coping',1,21)
      west.run('deck',21.2,63)
      west.berth('green',32)
      west.berth('navy',52,14,true)
      west.place('ring',43,1)
      west.run('coping',63.2,115)
      west.run('reeds',71,84,1.28)
      west.run('reeds',99,109,1.28)
    }
    if(id===4958493 && points.length===21) {
      // City Road Basin. Leave most of the water open. The paddling
      // pontoon sits on the Graham Street bank beside the boat club.
      const east = bank(2,3), lower = bank(3,5), club = bank(11,12), landing = bank(13,14)
      east.run('deck',8,36)
      east.berth('green',23,16)
      east.place('ring',11,1)
      east.run('coping',37,155)
      east.run('reeds',48,61,1.28)
      east.run('reeds',96,124,1.28)
      lower.run('coping',1,132)
      lower.run('reeds',14,35,1.28)
      lower.run('reeds',78,93,1.28)
      lower.run('reeds',100,121,1.28)
      club.run('coping',2,49)
      club.run('deck',50,83)
      club.berth('navy',62,14)
      club.place('ring',77,1)
      landing.run('deck',1,34)
      landing.place('ring',3,1)
      for(const d of [7,12,22,27]) landing.place('kayaks',d,2.83)
      const park = bank(14,15)
      park.run('coping',1,73)
      park.run('reeds',6,24,1.28)
      park.run('reeds',35,47,1.28)
    }
    if(id===243916280 && points.length===40) {
      // Wenlock Basin narrows sharply at its southern end.
      const east = bank(4,5), bend = bank(5,6), tail = bank(7,8)
      east.run('deck',8,99)
      east.berth('claret',20,16,true)
      east.berth('navy',41)
      east.berth('green',63,15)
      east.berth('claret',87,17,true)
      east.place('ring',52,1)
      bend.run('deck',1,40)
      bend.berth('navy',12,17,true)
      bend.berth('green',31,15)
      tail.run('reeds',2,18)
      tail.run('deck',19,49)
      tail.berth('claret',34,14)
      tail.place('ring',24,1)
    }
    if(id===295138067 && points.length===7) {
      // City Road Lock. Both balance beams point away from the mitre.
      const chamber = bank(4,1)
      for(const d of [1.7,25.5]) chamber.place('gate',d,0)
      bank(5,0).run('coping',2.4,23.7)
      bank(2,3).run('coping',2.4,23.7)
    }
    if(id===373395041 && points.length===264) {
      // Regent's Canal below Rosemary Gardens. Stop on either side of
      // the bridge and keep the opposite towpath open.
      const west = bank(124,125), east = bank(120,121)
      west.run('deck',2,47)
      west.berth('green',13,17,true)
      west.berth('claret',36,15)
      west.place('ring',24,1)
      east.run('deck',.4,16)
      east.berth('navy',8,13)
      bank(123,124).run('reeds',3,18)
    }
  }
  return sites
}
