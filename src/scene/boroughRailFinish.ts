import type * as THREE from 'three'
import { RAIL_SLEEPER_LENGTH, RAIL_SLEEPER_SPACING } from './mappedRailway.ts'

/** One instanced ballast surface carries the stone texture and sleeper pattern.
 * Sample the track in metres so detail does not stretch with source segments. */
export function createBoroughRailFinish(ballast: THREE.MeshStandardMaterial) {
  const material = ballast.clone()
  material.name = 'Borough railway ballast'
  material.bumpScale *= .1
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec2 trackMetres; varying float trackTop;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 axis = normalize(instanceMatrix[0].xyz);
      // Canonical direction keeps the phase stable on collinear pieces drawn in reverse.
      axis *= axis.x < 0.0 || (axis.x == 0.0 && axis.z < 0.0) ? -1.0 : 1.0;
      vec3 trackPoint = (instanceMatrix * vec4(position, 1.0)).xyz;
      trackMetres = 10.0 * vec2(dot(axis, trackPoint), position.z * length(instanceMatrix[2].xyz));
      trackTop = max(normal.y, 0.0);
      #ifdef USE_MAP
        vMapUv = trackPoint.xz * 8.0;
      #endif
      #ifdef USE_BUMPMAP
        vBumpMapUv = trackPoint.xz * 8.0;
      #endif
    `)
    shader.fragmentShader = 'varying vec2 trackMetres; varying float trackTop;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      const float sleeperSpacing = ${RAIL_SLEEPER_SPACING};
      const float halfSleeper = ${RAIL_SLEEPER_LENGTH / 2};
      float distanceAlong = abs(fract(trackMetres.x / sleeperSpacing + .5) - .5) * sleeperSpacing;
      float pixel = max(fwidth(trackMetres.x), .001);
      float sleeper = 1.0 - smoothstep(halfSleeper - pixel * .5, halfSleeper + pixel * .5, distanceAlong);
      sleeper *= 1.0 - smoothstep(1.23, 1.32, abs(trackMetres.y));
      sleeper *= 1.0 - smoothstep(.24, .55, pixel);
      // Warm the timber between the rails. Darker stone at the shoulders
      // and paired steel chairs break up the flat strips at close zoom.
      float across = abs(trackMetres.y);
      float crossPixel = max(.001, fwidth(trackMetres.y));
      float shoulder = smoothstep(1.14, 1.49, across);
      float seat = 1.0 - smoothstep(.12-crossPixel*.45, .16+crossPixel*.45, abs(across-.70));
      seat *= sleeper * (1.0 - smoothstep(.14, .42, crossPixel));
      diffuseColor.rgb *= 1.0 - trackTop * (.18*shoulder + .14*exp(-8.0*abs(across-.70)));
      diffuseColor.rgb *= mix(vec3(1.0),vec3(.68,.53,.42),trackTop*sleeper);
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.29,.30,.26),seat*trackTop*.76);
    `)
  }
  material.customProgramCacheKey = () => 'borough-rail-sleepers-v2'
  return material
}
