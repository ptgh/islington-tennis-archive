import * as THREE from 'three'

/** One strip mesh for a club's tournament colours. Hoists are already in
 * world metres, independent of the different scales of the grandstands. */
export function createClubPennants(club: 'wimbledon' | 'queens', hoists: THREE.Vector3[]) {
  const colours = (club === 'wimbledon'
    ? ['#8556a5', '#fff8da', '#398362']
    : ['#2b528f', '#fff8da', '#c84d42']).map(hex => new THREE.Color(hex))
  const hems = [0, .43, .57, 1], sections = 8
  const count = hoists.length * (sections + 1) * 6
  const points = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage)
  const paint = new THREE.BufferAttribute(new Float32Array(count * 3), 3)
  const indices: number[] = []
  for (let i = 0; i < count; i += 2) {
    const colour = colours[(i / 2) % 3]
    for (const j of [i, i + 1]) paint.setXYZ(j, colour.r, colour.g, colour.b)
    if (Math.floor(i / 6) % (sections + 1) < sections) indices.push(i, i+1, i+6, i+6, i+1, i+7)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', points)
  geometry.setAttribute('color', paint)
  geometry.setIndex(indices)
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, side: THREE.DoubleSide, roughness: .92,
  }))
  mesh.name = 'Show court pennants'
  let previous = -1
  function animate(time: number, wind: number) {
    if (time === previous) return
    previous = time
    const breeze = Math.min(1, wind * 4)
    let i = 0
    for (const pole of hoists) {
      // Travelling folds along the fly. Integrate the angle of each short
      // strip to keep its length as the fabric hangs lower in lighter air.
      const phase = time * 4.3 + pole.x * .12 + pole.z * .08
      let x = pole.x, y = pole.y, z = pole.z
      for (let column = 0; column <= sections; column++) {
        const t = column / sections, height = 1.87 - .62 * t
        for (let band = 0; band < 3; band++) {
          points.setXYZ(i++, x, y - height * hems[band], z)
          points.setXYZ(i++, x, y - height * hems[band + 1], z)
        }
        const yaw = .21 + (.22 + .43 * breeze) * Math.sin(phase - t * 9)
        const drop = .08 + .62 * (1 - breeze) * t + .12 * Math.sin(phase - t * 5)
        const span = 3.45 / sections
        x += span * Math.cos(yaw) * Math.cos(drop)
        z += span * Math.sin(yaw) * Math.cos(drop)
        y -= span * Math.sin(drop)
      }
    }
    points.needsUpdate = true
    geometry.computeVertexNormals()
  }
  animate(0, .055)
  geometry.boundingSphere = new THREE.Sphere().setFromPoints(hoists)
  geometry.boundingSphere.radius += 5.4
  return { mesh, animate }
}
