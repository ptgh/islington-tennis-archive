import * as THREE from 'three'

// Match play uses two sloping tape sections, with the collision height
// measured at the top edge. Keep the bottom cord level all the way across.
export const matchTape = { halfWidth: 6.12, centre: .96, slope: .022, depth: .081 }

export function createMatchNet(columns=2,rows=1) {
  const {halfWidth,centre,slope,depth}=matchTape
  const net=new THREE.PlaneGeometry(2*halfWidth,1,columns,rows)
  const position=net.getAttribute('position'),uv=net.getAttribute('uv')
  for(let i=0;i<position.count;i++){
    const top=centre+slope*Math.abs(position.getX(i))-depth/2
    const y=.012+(position.getY(i)+.5)*(top-.012)
    position.setY(i,y)
    uv.setY(i,y)
  }
  return net
}

/** Normalised meshes share one centre sag at the existing miniature heights.
 * Callers keep their original width, post positions, tape thickness and UVs. */
export function createCourtNetGeometries(netHeight: number, tapeHeight: number) {
  const sag = netHeight * .16
  const net = new THREE.PlaneGeometry(1, 1, 16, 1)
  const tape = new THREE.BoxGeometry(1, 1, 1, 16, 1, 1)
  for (const geometry of [net, tape]) {
    const positions = geometry.getAttribute('position')
    for (let i=0;i<positions.count;i++) {
      const x=positions.getX(i),y=positions.getY(i),curve=1-4*x*x
      positions.setY(i,geometry===net ? y-(y+.5)*.16*curve : y-sag/tapeHeight*curve)
    }
    geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere()
  }
  return { net, tape, sag }
}
