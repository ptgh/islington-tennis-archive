import * as THREE from 'three'
import furniture from './map-furniture.json' with {type:'json'}

/** Layer seen only by the shadow pass in the town and club renderers. */
export const SHADOW_PROXY_LAYER = 1

// Small, repeatable surface maps keep the miniature crisp close up without
// shipping a photograph, creating a canvas, or adding a network dependency.
function noise(x: number, y: number, seed = 0) {
  let n = Math.imul(x + seed * 97, 374761393) + Math.imul(y + seed * 131, 668265263)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295
}

function field(x: number, y: number, size: number, seed: number) {
  const ix = Math.floor(x / size), iy = Math.floor(y / size)
  const fx = x / size - ix, fy = y / size - iy
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy)
  const top = THREE.MathUtils.lerp(noise(ix, iy, seed), noise(ix + 1, iy, seed), sx)
  const bottom = THREE.MathUtils.lerp(noise(ix, iy + 1, seed), noise(ix + 1, iy + 1, seed), sx)
  return THREE.MathUtils.lerp(top, bottom, sy)
}

type Pixel = [number, number, number]

/** Clones retain the world-scale UV treatment; Three's material.clone does not
 * copy onBeforeCompile. Shared texture ownership remains with the finish set. */
export function cloneArchitecturalFinish(base: THREE.MeshStandardMaterial, color: string) {
  const copy = base.clone()
  copy.color.set(color)
  copy.onBeforeCompile = base.onBeforeCompile
  copy.customProgramCacheKey = base.customProgramCacheKey
  return copy
}

/** Landmark dimensions vary widely; keep masonry and roof courses in metres. */
export function cloneWorldArchitecturalFinish(base:THREE.MeshStandardMaterial,color:string,roof=false,worldScale=1) {
  const copy=cloneArchitecturalFinish(base,color)
  const weathered=base.userData.architecturalWeathering===true
  architecturalUV(copy,roof,(roof?(weathered?3:6):4)*worldScale,weathered,worldScale)
  return copy
}

/** Only the ordinary borough roofs carry ridge-relative coordinates. Keep
 * the slate texture slope-projected, with a narrow rounded cap above it. */
export function boroughSlate(base:THREE.MeshStandardMaterial){
  const material=cloneWorldArchitecturalFinish(base,'#ffffff',true,.1)
  material.vertexColors=true
  const prepare=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.onBeforeCompile=(shader,renderer)=>{
    prepare.call(material,shader,renderer)
    // createFootprintRoof packs (along, across) / 3. One map unit is 10 m.
    shader.vertexShader='varying vec2 ridgeMetres;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      ridgeMetres=uv*30.0;
      #include <project_vertex>`)
    shader.fragmentShader='varying vec2 ridgeMetres;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 pixel=max(fwidth(ridgeMetres),vec2(.001));
      float across=abs(ridgeMetres.y);
      float cap=1.0-smoothstep(.11,.18+pixel.y*.5,across);
      float seam=abs(fract(ridgeMetres.x/.46+.5)-.5);
      float joint=1.0-smoothstep(.025,.05+pixel.x,seam);
      float ridgeLight=mix(1.65,.68,smoothstep(.02,.17,across))-.38*joint*min(1.0,.12/pixel.x);
      // On warm-toned roofs, pick out individual clay ridge tiles. The
      // vertex tint is constant in hue along both sides of the same roof.
      float clay=step(vColor.b,vColor.r);
      float tile=fract(floor(ridgeMetres.x/.46+.5)*.618);
      vec3 fired=mix(vec3(1.32,.72,.52),vec3(1.69,.92,.63),tile);
      vec3 finish=mix(vec3(1.),fired,clay);
      diffuseColor.rgb*=mix(vec3(1.),ridgeLight*finish,cap*min(1.0,.21/pixel.y));`)
  }
  material.customProgramCacheKey=()=>key+'-ridge-caps-v2'
  return material
}

function architecturalUV(material: THREE.MeshStandardMaterial, roof: boolean, span = roof ? 6 : 4, weathered = false, worldScale = 1, footprintUV = false) {
  material.userData.architecturalWeathering = weathered
  material.onBeforeCompile = shader => {
    if(weathered)shader.vertexShader='varying vec3 masonryWorld;\n'+shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      mat4 architectureModel = modelMatrix;
      #ifdef USE_INSTANCING
        architectureModel *= instanceMatrix;
      #endif
      vec3 architectureWorld = (architectureModel * vec4(transformed, 1.0)).xyz;
      ${weathered?`masonryWorld = architectureWorld / ${worldScale.toFixed(3)};`:''}
      vec3 architectureNormal = mat3(architectureModel) * normal;
      ${footprintUV ? 'vec2 architectureUv = uv;' : weathered&&roof?`
        // Inverse-scale each orthogonal model axis before transforming normals.
        // Slate courses follow the pitched plane, including merged mapped roofs;
        // camera movement never changes the basis or the weathering field.
        mat3 slateNormalBasis=mat3(
          architectureModel[0].xyz/max(dot(architectureModel[0].xyz,architectureModel[0].xyz),.000001),
          architectureModel[1].xyz/max(dot(architectureModel[1].xyz,architectureModel[1].xyz),.000001),
          architectureModel[2].xyz/max(dot(architectureModel[2].xyz,architectureModel[2].xyz),.000001));
        vec3 slateNormal=normalize(slateNormalBasis*normal);
        vec3 slateAlong=abs(slateNormal.y)>.999?vec3(1,0,0):normalize(cross(vec3(0,1,0),slateNormal));
        vec3 slateAcross=normalize(cross(slateNormal,slateAlong));
        vec2 architectureUv=vec2(dot(architectureWorld,slateAlong),dot(architectureWorld,slateAcross))/${span.toFixed(1)};
      `:weathered?`
        // Project along the actual wall so bricks keep their length on
        // diagonal terraces. Horizontal caps have no horizontal normal.
        vec2 alongWall = vec2(architectureNormal.z, -architectureNormal.x);
        vec2 architectureUv = (dot(alongWall,alongWall) > .000001
          ? vec2(dot(architectureWorld.xz,normalize(alongWall)),architectureWorld.y)
          : architectureWorld.xz) / ${span.toFixed(1)};
      `:`vec2 architectureUv = ${roof ? 'architectureWorld.xz' : 'vec2(abs(architectureNormal.x) > abs(architectureNormal.z) ? architectureWorld.z : architectureWorld.x, architectureWorld.y)'} / ${span.toFixed(1)};`}
      #ifdef USE_MAP
        vMapUv = architectureUv;
      #endif
      #ifdef USE_BUMPMAP
        vBumpMapUv = architectureUv;
      #endif
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv = architectureUv;
      #endif
    `)
    if(weathered)shader.fragmentShader=`varying vec3 masonryWorld;
      float masonryHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float masonryNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(masonryHash(i),masonryHash(i+vec2(1,0)),f.x),mix(masonryHash(i+vec2(0,1)),masonryHash(i+vec2(1,1)),f.x),f.y);}
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        ${roof?`
          float slateWeather=masonryNoise(masonryWorld.xz/11.0)*.7+masonryNoise(masonryWorld.xz/2.7)*.3;
          diffuseColor.rgb*=mix(.88,1.045,slateWeather);
          diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.035,1.025,.96),smoothstep(.66,.88,slateWeather)*.35);
        `:`
          float brickWeather=masonryNoise(masonryWorld.xz/4.0 + masonryWorld.y/9.0);
          // Long, faint variations in the fired clay and damp at street level.
          // World coordinates keep the colour continuous across instanced bays.
          float runoff=masonryNoise(masonryWorld.xz/1.35 + masonryWorld.y/13.0);
          float brickBase=(1.0-smoothstep(.12,1.65,masonryWorld.y))*mix(.48,1.0,runoff);
          // Uneven firing leaves warmer bands across the wall and cooler,
          // smoky patches. Avoid a colour jump at the edge of each bay.
          float clay=masonryNoise(masonryWorld.xz/6.5+vec2(0.,masonryWorld.y/1.9));
          diffuseColor.rgb*=mix(vec3(.80,.83,.88),vec3(1.14,1.10,1.03),brickWeather);
          diffuseColor.rgb*=mix(vec3(.94,.91,.88),vec3(1.02,1.055,1.12),clay);
          diffuseColor.rgb*=mix(.93,1.035,runoff)*(1.0-brickBase*.21);
        `}
      `)
  }
  material.customProgramCacheKey = () => `architecture-uv-${roof ? 'roof' : 'wall'}-${span}-${weathered?'weathered':'plain'}-${worldScale}-${footprintUV}-v6`
}

/** Varied panes and selective warm rooms use the existing lighting and PBR
 * environment. No interior geometry, extra pass, or per-frame uniforms. */
function architecturalGlass(material: THREE.MeshStandardMaterial, worldScale = 1) {
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 glassWorld; varying vec3 glassOrigin; varying vec2 glassPanel; varying vec2 glassSpan; varying float glassVertical;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      mat4 glassModel = modelMatrix;
      #ifdef USE_INSTANCING
        glassModel *= instanceMatrix;
      #endif
      // Pane spacing, reflection height and room variation use metres in both
      // the scaled borough and the metre-based club worlds.
      glassWorld = (glassModel * vec4(transformed, 1.0)).xyz / ${worldScale.toFixed(3)};
      glassOrigin = glassModel[3].xyz / ${worldScale.toFixed(3)};
      vec3 glassSize = vec3(length(glassModel[0].xyz), length(glassModel[1].xyz), length(glassModel[2].xyz)) / ${worldScale.toFixed(3)};
      // Project onto the actual face: upright windows use their height, while
      // horizontal rooflights retain a clear sky-facing surface.
      if (abs(normal.y) > .5) glassSpan = glassSize.xz;
      else if (abs(normal.x) > .5) glassSpan = glassSize.zy;
      else glassSpan = glassSize.xy;
      glassPanel = uv - .5;
      glassVertical = 1.0 - step(.5, abs(normal.y));
    `)
    shader.fragmentShader = `varying vec3 glassWorld; varying vec3 glassOrigin; varying vec2 glassPanel; varying vec2 glassSpan; varying float glassVertical;
      float paneHash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      ` + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        vec2 paneCount = max(vec2(1.0), floor(glassSpan / 2.4 + .5));
        vec2 paneCoordinates = (glassPanel + .5) * paneCount;
        // Sample the unwrapped coordinates so edges and room lights fade to their
        // average once a pixel covers most of a pane, even at a grazing angle.
        vec2 paneFootprint = fwidth(paneCoordinates);
        float paneDetail = 1.0 - smoothstep(.24, .8, max(paneFootprint.x, paneFootprint.y));
        vec2 paneIndex = clamp(floor(paneCoordinates), vec2(0.0), paneCount - 1.0);
        vec2 paneLocal = clamp(paneCoordinates - paneIndex, 0.0, 1.0);
        float pane = paneHash(floor(glassOrigin.xz * 1.7) + floor(glassOrigin.y) * 7.0 + paneIndex);
        float reflection = smoothstep(0.0, 12.0, glassWorld.y);
        diffuseColor.rgb *= mix(.82, 1.09, mix(.5, pane, paneDetail));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.91,1.025,1.12), reflection * .32);
        vec2 edgeDistance = min(paneLocal, 1.0 - paneLocal);
        vec2 edgeSoftness = max(paneFootprint * .5, vec2(.001));
        vec2 glassInterior = smoothstep(vec2(.035) - edgeSoftness, vec2(.035) + edgeSoftness, edgeDistance);
        float edgeShade = 1.0 - glassInterior.x * glassInterior.y;
        diffuseColor.rgb *= 1.0 - mix(.043, edgeShade * .32, paneDetail) * glassVertical;
        float skyReflection = smoothstep(.12, .94, paneLocal.y) - .5;
        diffuseColor.rgb *= 1.0 + skyReflection * .38 * paneDetail * glassVertical;
        // Upper panes see more sky above neighbouring roofs. Keep this in
        // reflected light so unlit rooms still go dark at night.
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.27,.37,.44),reflection * (.22 + .20 * skyReflection * paneDetail) * glassVertical);
        float curtainX = mix(paneLocal.x, 1.0-paneLocal.x, step(.5, fract(pane * 7.13)));
        float curtainEdge = .14 + pane * .16;
        float curtainSoftness = max(.02, edgeSoftness.x);
        float curtain = (1.0 - smoothstep(curtainEdge - curtainSoftness, curtainEdge + curtainSoftness, curtainX)) * step(.48, pane) * glassVertical;
        curtain = mix(.13 * glassVertical, curtain, paneDetail);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46, .43, .34), curtain * .42);
        // A partly drawn linen blind on some single sashes. Use the same
        // room seed by day and night, and leave skylights and shop strips clear.
        float drop = .22 + .46 * fract(pane * 13.71);
        float blind = smoothstep(1.-drop-edgeSoftness.y, 1.-drop+edgeSoftness.y, paneLocal.y);
        blind *= glassVertical * paneDetail * step(.77,pane) * step(glassSpan.x,1.6) * step(1.,glassSpan.y);
        vec3 linen = mix(vec3(.52,.44,.30),vec3(.30,.42,.38),fract(pane * 21.23));
        diffuseColor.rgb = mix(diffuseColor.rgb, linen, blind * .68);
        // The masonry shades the outside of the opening, not each pane.
        // Measure in metres and soften the head shadow at oblique angles.
        vec2 revealGap = (.5 - vec2(abs(glassPanel.x),glassPanel.y)) * glassSpan;
        vec2 pixel = paneFootprint * glassSpan / paneCount;
        vec2 shade = 1.0 - smoothstep(-.5*pixel,vec2(.14,.24)+.5*pixel,revealGap);
        float reveal = glassVertical * paneDetail * (.32*shade.x + .42*shade.y);
        diffuseColor.rgb *= 1.0 - reveal;
      `).replace('#include <normal_fragment_begin>', `
        #include <normal_fragment_begin>
        // Orthographic orbit changes the viewing angle uniformly across
        // a terrace. Tint the clear area of each pane, leaving room lights alone.
        vec3 eye=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
        vec3 skyRay=inverseTransformDirection(reflect(-eye,normal),viewMatrix);
        float glancing=1.-abs(dot(eye,normal));
        float glint=smoothstep(.32,.93,glancing+.12*pane);
        float skyline=smoothstep(-.9,-.18,skyRay.y+.32*paneLocal.y+.14*skyRay.x);
        float clearGlass=glassVertical*paneDetail*(1.-edgeShade)*(1.-curtain)*(1.-reveal);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.43,.59,.68),clearGlass*(1.-blind)*(.045+.16*glint)*skyline);
      `).replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        float occupied = step(.60, pane);
        float roomGlow = mix(.055, 1.0, occupied) * (1.0 - curtain * .65) * (1.0 - blind * .76);
        totalEmissiveRadiance *= mix(.36, roomGlow, paneDetail);
        // Stable room temperatures. Resolve the brighter ceiling only up close.
        vec3 lampTone = mix(vec3(1.17,.89,.74), vec3(.90,1.09,1.64), fract(pane * 17.31));
        float ceiling = 1. + paneDetail * .32 * skyReflection;
        totalEmissiveRadiance *= mix(vec3(1.), lampTone * ceiling, occupied * glassVertical * paneDetail);
        // A warm pool of lamplight on one side of a small room. Keep the
        // existing occupancy and hide the shade behind curtains and blinds.
        float lamp = occupied * clearGlass * (1.-blind) * step(glassSpan.x,1.65)
          * step(1.,glassSpan.y) * step(.43,fract(31.27*pane));
        vec2 localLamp = vec2(curtainX-.68,paneLocal.y-.37);
        vec2 pool = localLamp*vec2(2.4,1.9);
        float glow = max(0.,1.-dot(pool,pool));
        float lampEdge = max(abs(localLamp.x)-.15+.38*localLamp.y,abs(localLamp.y)-.105);
        float softness = max(.025,max(edgeSoftness.x,edgeSoftness.y));
        float shadeLight = 1.-smoothstep(-softness,softness,lampEdge);
        totalEmissiveRadiance *= mix(vec3(1.),vec3(.54)+vec3(1.25,.92,.57)*(glow*glow+shadeLight),lamp);
      `)
  }
  material.customProgramCacheKey = () => `architecture-glass-v10-${worldScale}`
}

function surface(size: number, pixel: (x: number, y: number) => Pixel, color = true) {
  const bytes = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sample = pixel(x, y), offset = (y * size + x) * 4
      bytes[offset] = Math.round(THREE.MathUtils.clamp(sample[0], 0, 255))
      bytes[offset + 1] = Math.round(THREE.MathUtils.clamp(sample[1], 0, 255))
      bytes[offset + 2] = Math.round(THREE.MathUtils.clamp(sample[2], 0, 255))
      bytes[offset + 3] = 255
    }
  }
  const texture = new THREE.DataTexture(bytes, size, size, THREE.RGBAFormat)
  texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 16
  texture.needsUpdate = true
  return texture
}

function brickPixel(x: number, y: number, relief: boolean): Pixel {
  // Flemish bond. Each repeat has one long face and one short end, with
  // the headers centred over stretchers in the next course. Wrap the seed
  // with the four-metre tile so a brick spanning its seam stays one colour.
  const v=(y+.5)*52/512,row=Math.floor(v),u=(x+.5)*12/512+(row%2)*.5
  const start=Math.floor(u),bx=u-start,by=v-row,header=bx>=2/3
  const index=(start%12)*2+Number(header)
  const edge=Math.min(Math.min(bx,1-bx,Math.abs(bx-2/3))*512/12,Math.min(by,1-by)*512/52)
  // Slightly chipped arrises in the same places on the colour and bump maps.
  const face=THREE.MathUtils.smoothstep(edge+(noise(x,y,97)-.5)*.57,.24,1.57)
  const grain = noise(x, y, 12) - .5
  const kiln=noise(index,row,3)-.5
  if (relief) {
    const height=93+face*(94+kiln*26)+grain*16
    return [height, height, height]
  }
  const warmth=noise(index,row,7)-.5
  const fired=header&&noise(index,row,61)>.69
  const value=THREE.MathUtils.lerp(185,239+kiln*56-(fired?48:header?7:0),face)+grain*17
  return [value+warmth*22*face,value-1,value+(1-face)*19-face*(6+warmth*42)]
}

function slatePixel(x: number, y: number, relief: boolean, roughness = false): Pixel {
  const row=Math.floor(y/16),u=(x+.5)*10/256+(row%2)*.5,bx=u%1,by=y%16
  const variation=noise(Math.floor(u)%10,row,25)
  const joint=Math.min(bx,1-bx)<.046
  const grain = noise(x, y, 37) - .5
  const weather=field(x,y,53,41)-.5
  // V runs uphill. The exposed lower lip catches light, with the next
  // course casting a narrow contact shadow on the top of this one.
  const overlap=THREE.MathUtils.smoothstep(by,10.5,15)
  const lip=by===0?1:by===1?.48:0
  if(roughness){
    const value=joint?252:194+variation*43+weather*17+grain*5+overlap*14
    return [value,value,value]
  }
  if (relief) {
    const height=joint?82:197-by*3.8+variation*12+grain*6+lip*22-overlap*28
    return [height, height, height]
  }
  const value=joint?110:205+variation*49+grain*9+weather*16+lip*33-overlap*97
  const wear=!joint&&variation>.84?(1-THREE.MathUtils.smoothstep(by,0,6))*.3:0
  return [value * (.965+wear*.10), value * (.989+wear*.06), value*(1-wear*.14)]
}

function grassPixel(x: number, y: number): Pixel {
  const broad = field(x, y, 14, 43) - .5
  const fine = field(x, y, 3, 55) - .5
  const blade = noise(x, y, 63) - .5
  const dry = Math.max(0, field(x, y, 24, 67) - .63)
  const value = 225 + broad * 12 + fine * 14 + blade * 20
  return [value * (.961 + dry * .18), value, value * (.93 - dry * .15)]
}

/** One staggered slab layout for colour and relief. The bevel wraps through
 * the tile boundary so its highlight stays aligned with the mortar seam. */
function pavingPixel(x: number, y: number, relief = false): Pixel {
  const row = Math.floor(y / 32)
  const offsetX = (x + (row % 2) * 16) % 256
  const col = Math.floor(offsetX / 32)
  const u = offsetX % 32, v = y % 32
  const distance = Math.min(u, 32 - u, v, 32 - v)
  const grain = noise(x, y, 71) - .5
  const slab = noise(col, row, 73) - .5
  const edge = 1 - THREE.MathUtils.smoothstep(distance, 1, 6)
  // Stone, pitting and the dark material lodged along each bevel share
  // the same relief. Local coordinates keep the two half slabs at the wrap aligned.
  const fleck = field(u, v, 4, 79) - .5
  const pit = grain < -.44 ? 1 : 0
  const chip = Math.max(0,fleck + grain*.35) * 2.5
  const slabFace = THREE.MathUtils.smoothstep(distance - chip, .32, 2.2)
  // A few fractured corners. Tie both ends to this slab's joints so the
  // fissure never runs through the next stone or shifts at the texture seam.
  const fault = noise(col,row,103)
  const corner = (fault>.94?32-u:u) + v + fleck*3 + grain*.9
  const crack = fault>.88?1-THREE.MathUtils.smoothstep(Math.abs(corner-13),.1,1.6):0
  const wear = edge * (.4 + noise(col, row, 83) * .6 + fleck * .6)
  const moss = edge * THREE.MathUtils.smoothstep(fleck + slab*.42,-.04,.40)
  if (relief) {
    const height = THREE.MathUtils.lerp(96, 155 + slab * 14 + grain * 9 + fleck * 8 - pit * 13 - wear * 10 - crack*36, slabFace)
    return [height, height, height]
  }
  const value = THREE.MathUtils.lerp(154, 238 + slab * 39 + grain * 14 + fleck * 24 - pit * 16 - wear * 19 - crack*64, slabFace)
  const cool = noise(col, row, 89) - .5
  return [value * (.985 - cool * .05) - moss*27, value * .98 - moss*14, value * (.952 + cool * .09) - moss*36]
}

/** Twenty-four-metre asphalt tile: small repairs and occasional hairline cracks
 * share one baked colour/relief/roughness field, without extra street meshes. */
function asphaltSample(x:number,y:number) {
  const col=Math.floor(x/128),row=Math.floor(y/128),u=x%128,v=y%128
  const repair=noise(col,row,281)>.90
  const halfWidth=16+noise(col,row,283)*16,halfDepth=22+noise(col,row,293)*24
  const centreX=44+noise(col,row,337)*40,centreY=50+noise(col,row,347)*28
  const edge=Math.min(halfWidth-Math.abs(u-centreX),halfDepth-Math.abs(v-centreY))+(field(x,y,7,307)-.5)*2
  const patch=repair?THREE.MathUtils.smoothstep(edge,-1,1):0
  const crackX=33+field(0,y,17,311)*42
  const crack=noise(col,row,313)>.90&&v>12&&v<112&&Math.abs(u-crackX)<.45?1:0
  const grain=noise(x,y,317)-.5,broad=field(x,y,87,331)-.5
  return {
    tone:228+grain*25+broad*24-patch*16-crack*22,
    height:145+grain*42-patch*3-crack*28,
    roughness:242+broad*13-patch*19+grain*7,
  }
}

/** Keep Blender's connected corners until the normals are smoothed. */
function createBough(piece:typeof furniture.bough) {
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(piece.positions,3))
  geometry.setIndex(piece.indices)
  return geometry.scale(.001,.001,.001)
}

export function createFoliageGeometry(shadow = false) {
  // Five overlapping branch masses leave deep silhouette breaks instead of a
  // single solid ball. The total stays below the former 336 triangles per crown.
  const clusters = [
    { x: 0, y: .38, z: 0, sx: .58, sy: .64, sz: .56 },
    { x: .46, y: -.10, z: .12, sx: .59, sy: .57, sz: .53 },
    { x: -.32, y: -.20, z: .38, sx: .57, sy: .51, sz: .58 },
    { x: -.42, y: .02, z: -.30, sx: .55, sy: .59, sz: .54 },
    { x: .20, y: -.13, z: -.46, sx: .56, sy: .54, sz: .57 },
  ]
  const positions:number[]=[],normals:number[]=[],uvs:number[]=[],tints:number[]=[],leafKinds:number[]=[]
  const crownSurfaces:THREE.Triangle[][]=[]
  const unit = shadow?new THREE.IcosahedronGeometry(1,0):createBough(furniture.bough)
  const lateral = shadow?unit:createBough(furniture.sideBough)
  const point = (direction:THREE.Vector3, cluster:typeof clusters[number], index:number, lift=0) => {
    const angle=Math.atan2(direction.z,direction.x)
    const relief=1+Math.sin(angle*3+direction.y*4+index)*.055
    return new THREE.Vector3(
      cluster.x+direction.x*(cluster.sx*relief+lift),
      cluster.y+direction.y*(cluster.sy*relief+lift),
      cluster.z+direction.z*(cluster.sz*relief+lift),
    )
  }
  for(const [index,cluster] of clusters.entries()){
    const geometry=(index%2?lateral:unit).clone(),attribute=geometry.getAttribute('position')
    if(!shadow)geometry.rotateY(index*2.39996)
    const colors=new Float32Array(attribute.count*3)
    for(let i=0;i<attribute.count;i++){
      const direction=new THREE.Vector3().fromBufferAttribute(attribute,i),p=point(direction,cluster,index)
      attribute.setXYZ(i,p.x,p.y,p.z)
      // Shade each branch mass, with lighter new growth on its upper surface.
      const sky=THREE.MathUtils.smoothstep(direction.y*.6+p.y*.4,-.64,.87)
      // Occlusion where boughs overlap. Upper, outward-facing tips have
      // more open sky than leaves tucked in at the centre of the crown.
      const exposed=THREE.MathUtils.smoothstep(p.lengthSq(),.16,1.05)
      const light=(.53+sky*.67)*(.68+.39*exposed)
      colors.set([light*(.90+sky*.17),light,light*(1.04-sky*.22)],i*3)
    }
    geometry.setAttribute('color',new THREE.BufferAttribute(colors,3))
    geometry.computeVertexNormals()
    const core=geometry.index?geometry.toNonIndexed():geometry
    const p=core.getAttribute('position'),n=core.getAttribute('normal'),color=core.getAttribute('color')
    const surface:THREE.Triangle[]=[]
    const faceNormal=new THREE.Vector3()
    for(let face=0;face<p.count;face+=3){
      const triangle=new THREE.Triangle(...[0,1,2].map(offset=>new THREE.Vector3().fromBufferAttribute(p,face+offset)) as [THREE.Vector3,THREE.Vector3,THREE.Vector3])
      if(!shadow)surface.push(triangle)
      // Entirely buried faces contribute nothing to the silhouette or lighting.
      // Keep a conservative inset so cluster joins remain closed as they sway.
      const buried=clusters.some((other,j)=>j!==index&&[0,1,2].every(offset=>{
        const i=face+offset
        return ((p.getX(i)-other.x)/other.sx)**2+((p.getY(i)-other.y)/other.sy)**2+((p.getZ(i)-other.z)/other.sz)**2<.81
      }))
      if(buried)continue
      // Project the leaf mask onto the closest face plane, including the top.
      triangle.getNormal(faceNormal)
      const top=Math.abs(faceNormal.y)>.6,side=!top&&Math.abs(faceNormal.x)>Math.abs(faceNormal.z)
      for(let i=face;i<face+3;i++){
        positions.push(p.getX(i),p.getY(i),p.getZ(i));normals.push(n.getX(i),n.getY(i),n.getZ(i))
        uvs.push((side?p.getZ(i):p.getX(i))*.55+index*.37,(top?p.getZ(i):p.getY(i))*.75+index*.61)
        tints.push(color.getX(i),color.getY(i),color.getZ(i));leafKinds.push(0)
      }
    }
    crownSurfaces.push(surface)
    geometry.dispose();if(core!==geometry)core.dispose()
  }
  unit.dispose()
  if(lateral!==unit)lateral.dispose()
  const normal=new THREE.Vector3(),edge=new THREE.Vector3(),up=new THREE.Vector3(0,1,0)
  // Folded leaves follow the individual masses, including the recesses between
  // them. No floating outer shell or extra transparent rendering pass.
  const leafCount=120
  for(let i=0;i<(shadow?0:leafCount);i++){
    const index=i%clusters.length,j=Math.floor(i/clusters.length),count=Math.ceil((leafCount-index)/clusters.length)
    const y=1-(j+.5)*2/count,angle=j*2.399963229728653+index*.7,radius=Math.sqrt(1-y*y)
    const direction=new THREE.Vector3(Math.cos(angle)*radius,y,Math.sin(angle)*radius)
    // Attach to the actual faceted crown, rather than the ideal ellipsoid above
    // it. Otherwise leaf cards hover over the lower-resolution branch masses.
    const cluster=clusters[index],origin=new THREE.Vector3(cluster.x,cluster.y,cluster.z)
    const outward=point(direction,cluster,index).sub(origin).normalize()
    const ray=new THREE.Ray(origin.clone().addScaledVector(outward,2),outward.clone().negate())
    const center=new THREE.Vector3(),hit=new THREE.Vector3(),leafNormal=new THREE.Vector3()
    let nearest=Infinity
    for(const triangle of crownSurfaces[index])if(ray.intersectTriangle(triangle.a,triangle.b,triangle.c,false,hit)){
      const distance=ray.origin.distanceToSquared(hit)
      if(distance<nearest){nearest=distance;center.copy(hit);triangle.getNormal(leafNormal)}
    }
    if(!Number.isFinite(nearest))continue
    if(clusters.some((other,j)=>j!==index&&((center.x-other.x)/other.sx)**2+((center.y-other.y)/other.sy)**2+((center.z-other.z)/other.sz)**2<.93))continue
    if(leafNormal.dot(outward)<0)leafNormal.negate()
    center.addScaledVector(leafNormal,.008)
    const across=new THREE.Vector3().crossVectors(leafNormal,up).normalize()
    const along=new THREE.Vector3().crossVectors(across,leafNormal).normalize()
    across.applyAxisAngle(leafNormal,noise(i,8,109)*Math.PI)
    along.applyAxisAngle(leafNormal,noise(i,8,109)*Math.PI)
    const width=.08+noise(i,4,117)*.05,length=.14+noise(i,3,123)*.065
    const points=[
      center.clone().addScaledVector(along,length).addScaledVector(leafNormal,.085),
      center.clone().addScaledVector(across,width).addScaledVector(leafNormal,.018),
      center.clone().addScaledVector(leafNormal,-.026),
      center.clone().addScaledVector(across,-width).addScaledVector(leafNormal,.05),
    ]
    // Each folded spray samples a small patch of the same canopy, rather
    // than shrinking a tree's worth of leaf texture onto a single tip.
    const light=.76+noise(i,2,131)*.30+.15*center.y
    const u=noise(i,1,91),v=noise(i,2,93)
    const coordinates=[[u,v+.13],[u+.075,v],[u,v-.08],[u-.075,v]]
    for(const face of [[0,1,2],[0,2,3]]){
      normal.subVectors(points[face[1]],points[face[0]])
      edge.subVectors(points[face[2]],points[face[0]])
      normal.cross(edge).normalize()
      for(const index of face){
        const p=points[index];positions.push(p.x,p.y,p.z)
        normals.push(normal.x,normal.y,normal.z)
        uvs.push(coordinates[index][0],coordinates[index][1])
        const tip=light*(index===0?1.27:index===2?.76:1)
        tints.push(tip,tip*1.04,tip*.86);leafKinds.push(1)
      }
    }
  }
  const crown=new THREE.BufferGeometry()
  crown.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  crown.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3))
  crown.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2))
  crown.setAttribute('color',new THREE.Float32BufferAttribute(tints,3))
  crown.setAttribute('foliageLeaf',new THREE.Float32BufferAttribute(leafKinds,1))
  crown.computeBoundingSphere()
  return crown
}

function leafPixel(x: number, y: number) {
  const cell = 128/12, cx = Math.floor(x / cell), cy = Math.floor(y / cell)
  let cover = 0, variation = 0
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const ix = (cx + ox + 12)%12, iy = (cy + oy + 12)%12
      const px = (cx + ox + .2 + noise(ix, iy, 141) * .6) * cell
      const py = (cy + oy + .2 + noise(ix, iy, 147) * .6) * cell
      const angle = noise(ix, iy, 151) * Math.PI
      const dx = x - px, dy = y - py
      const u = (dx * Math.cos(angle) + dy * Math.sin(angle)) / 5.8
      const v = (-dx * Math.sin(angle) + dy * Math.cos(angle)) / 2.7
      const shape = Math.max(0, 1 - u * u - v * v)
      if (shape > cover) {
        cover = shape
        variation = noise(ix, iy, 157)
      }
    }
  }
  // Most leaves have another spray behind them. Cluster the openings to
  // avoid individual dark pinholes as the camera passes through mip levels.
  const backing = THREE.MathUtils.smoothstep(field(x, y, 9, 159), .15, .37)
  return { cover, variation, backing }
}

export function createMiniatureMaterials(worldScale=1) {
  const brickMap = surface(512, (x, y) => brickPixel(x, y, false))
  const brickBump = surface(512, (x, y) => brickPixel(x, y, true), false)
  const slateMap = surface(256, (x, y) => slatePixel(x, y, false))
  const slateBump = surface(256, (x, y) => slatePixel(x, y, true), false)
  const slateRoughness = surface(256, (x,y) => slatePixel(x,y,false,true), false)
  const grassMap = surface(256, grassPixel)
  grassMap.repeat.set(72, 72)
  const parkMap = surface(256, grassPixel)
  parkMap.repeat.set(8, 8)
  const asphaltMap = surface(512, (x, y) => {
    const value = asphaltSample(x,y).tone
    return [value, value, value]
  })
  const asphaltBump = surface(512,(x,y)=>{const v=asphaltSample(x,y).height;return [v,v,v]},false)
  const asphaltRoughness = surface(256,(x,y)=>{const v=asphaltSample(x*2,y*2).roughness;return [v,v,v]},false)
  const pavingMap = surface(256, pavingPixel)
  pavingMap.repeat.set(3, 3)
  const pavingBump = surface(256, (x, y) => pavingPixel(x, y, true), false)
  const renderMap = surface(256, (x,y) => {
    const weather = field(x,y,48,211)-.5, grain=noise(x,y,223)-.5
    const streak = field(x, Math.floor(y/6), 13, 227)-.5
    const value=235+weather*10+grain*8+streak*3
    return [value,value*.992,value*.976]
  })
  const renderBump = surface(128,(x,y)=>{const v=145+noise(x,y,229)*65;return [v,v,v]},false)
  const metalRoofMap = surface(256,(x,y)=>{
    const seam=x%32, lap=y%128<2
    const value=seam<2?155:seam<4?252:lap?192:226+(noise(x,y,233)-.5)*13+(field(x,y,31,239)-.5)*19
    return [value*.979,value*.99,value]
  })
  const metalRoofBump = surface(256,(x,y)=>{const v=x%32<3?225:y%128<2?112:145;return [v,v,v]},false)
  const metalRoofRoughness = surface(256,(x,y)=>{
    // Raised folds catch light differently from the weathered sheet between them.
    const v=x%32<4?175:215+field(x,y,41,257)*32
    return [v,v,v]
  },false)
  const membraneMap = surface(256,(x,y)=>{
    // Stagger the end laps between strips and lift the exposed edges.
    const strip=Math.floor(x/64),v=(y+strip*64)%128,grain=noise(x,y,241)-.5
    const edge=x%64<2||v<2?-44:x%64===2||v===2?13:0
    const value=228+edge+grain*18+(field(x,y,37,251)-.5)*26+(noise(strip,0,97)-.5)*17
    return [value,value*.993,value*.974]
  })
  const membraneRoughness = surface(128,(x,y)=>{
    const v=226+field(x,y,23,263)*27+(noise(x,y,269)-.5)*4
    return [v,v,v]
  },false)
  const grassBump = surface(256, (x, y) => {
    const value = 120 + (noise(x, y, 167) - .5) * 65 + field(x, y, 9, 55) * 30
    return [value, value, value]
  }, false)
  grassBump.repeat.copy(grassMap.repeat)
  const parkBump = grassBump.clone()
  parkBump.repeat.copy(parkMap.repeat)
  const aggregateMap = surface(256, (x, y) => {
    const value = 210 + (noise(x, y, 173) - .5) * 45 + (field(x, y, 7, 179) - .5) * 18
    return [value, value, value]
  })
  aggregateMap.repeat.set(4, 6)
  const aggregateBump = surface(256, (x, y) => {
    const value = 100 + noise(x, y, 173) * 100
    return [value, value, value]
  }, false)
  aggregateBump.repeat.copy(aggregateMap.repeat)
  const woodMap = surface(256, (x, y) => {
    const grain = Math.sin(x * .7 + field(x, y, 24, 181) * 9) * 11
    const value = 220 + grain + (noise(x, y, 183) - .5) * 16
    return [value, value * .96, value * .89]
  })
  woodMap.repeat.set(2, 1)
  const netAlpha = surface(128, (x, y) => {
    const value = x % 8 < 1 || y % 8 < 1 ? 255 : 0
    return [value, value, value]
  }, false)
  netAlpha.repeat.set(12, 1)
  const foliageMap = surface(128, (x, y) => {
    const leaf = leafPixel(x, y)
    const value = 140 + leaf.backing * 41 + leaf.cover * (38 + leaf.variation * 64) + field(x, y, 22, 93) * 53
    return [value * (.94+.11*leaf.cover), value + 5, value * (.97-.18*leaf.cover)]
  })
  foliageMap.repeat.set(1.25, 1)
  const foliageBump = surface(128, (x, y) => {
    const leaf = leafPixel(x, y)
    const height = 80 + leaf.cover * 140 + noise(x, y, 101) * 12
    return [height, height, height]
  }, false)
  foliageBump.repeat.copy(foliageMap.repeat)
  const foliageAlpha=surface(128,(x,y)=>{
    const {cover,backing}=leafPixel(x,y)
    const a=(cover*.76+backing*.24)*255
    return [a,a,a]
  },false)
  foliageAlpha.repeat.copy(foliageMap.repeat)

  const brick = new THREE.MeshStandardMaterial({
    color: '#ffffff', map: brickMap, bumpMap: brickBump, bumpScale: .022 * worldScale, roughness: .92,
  })
  const slate = new THREE.MeshStandardMaterial({
    color: '#9ca7a5', map: slateMap, bumpMap: slateBump, bumpScale: .035 * worldScale, roughnessMap:slateRoughness, roughness: .98,
  })
  // Fixed course sizes replace stretched per-box UVs. The same instanced world
  // coordinates anchor weathering during pans, zooms and day/night changes.
  architecturalUV(brick,false,4,true);architecturalUV(slate,true,3,true)
  const stucco = new THREE.MeshStandardMaterial({color:'#d4cebc',map:renderMap,bumpMap:renderBump,bumpScale:.018,roughness:.96})
  const seamRoof = new THREE.MeshStandardMaterial({color:'#87938b',map:metalRoofMap,bumpMap:metalRoofBump,bumpScale:.055,roughnessMap:metalRoofRoughness,roughness:.8,metalness:.22})
  const membrane = new THREE.MeshStandardMaterial({color:'#b3b8b2',map:membraneMap,bumpMap:renderBump,bumpScale:.012 * worldScale,roughnessMap:membraneRoughness,roughness:1})
  const mappedMembrane = membrane.clone()
  architecturalUV(stucco,false);architecturalUV(seamRoof,true);architecturalUV(membrane,true,6 * worldScale,false,worldScale)
  architecturalUV(mappedMembrane,true,6 * worldScale,false,worldScale,true)
  // Broad, world-anchored weathering sits above the fine repeating texture.
  // Roofs retain their mapped outlines; variation adds scale without geometry.
  for (const material of [stucco, seamRoof, membrane, mappedMembrane]) {
    const prepare=material.onBeforeCompile,key=material.customProgramCacheKey()
    material.onBeforeCompile=(shader,renderer)=>{
      prepare.call(material,shader,renderer)
      shader.vertexShader='varying vec3 finishWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        finishWorld=architectureWorld / ${(material===membrane || material===mappedMembrane ? worldScale : 1).toFixed(3)};
        #include <project_vertex>`)
      shader.fragmentShader=`varying vec3 finishWorld;
        float finishHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
        float finishNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(finishHash(i),finishHash(i+vec2(1,0)),f.x),mix(finishHash(i+vec2(0,1)),finishHash(i+vec2(1,1)),f.x),f.y);}
        `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        ${material===stucco?`
          float wallWeather=finishNoise(vec2((finishWorld.x+finishWorld.z)/5.0,finishWorld.y/11.0));
          float wallBase=1.0-smoothstep(.3,2.3,finishWorld.y);
          diffuseColor.rgb*=mix(.91,1.025,wallWeather)*(1.0-wallBase*.13);
        `:`
          float roofWeather=finishNoise(finishWorld.xz/13.0+finishWorld.y*.13)*.7+finishNoise(finishWorld.xz/3.1)*.3;
          diffuseColor.rgb*=mix(.87,1.035,roofWeather);
        `}`)
    }
    material.customProgramCacheKey=()=>`${key}-building-weather-v1`
  }
  const glazing = new THREE.MeshStandardMaterial({color:'#456b63',roughness:.25,metalness:.12,envMapIntensity:1.1,emissive:'#f2bf6d',emissiveIntensity:0})
  architecturalGlass(glazing, worldScale)
  const grass = new THREE.MeshStandardMaterial({ color: '#94ae7e', map: grassMap, bumpMap: grassBump, bumpScale: .035*worldScale, roughness: 1 })
  const parkGrass = new THREE.MeshStandardMaterial({ color: '#98b580', map: parkMap, bumpMap: parkBump, bumpScale: .035*worldScale, roughness: 1 })
  // World-space mottling: broad sunlit and shaded patches plus drier, warmer
  // ground, as in the concept's lawns. Fixed to the world so it never crawls.
  const mottle = (material: THREE.MeshStandardMaterial, key: string) => {
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec2 lawnWorld;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vec4 lawnPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          lawnPosition = instanceMatrix * lawnPosition;
        #endif
        lawnWorld = (modelMatrix * lawnPosition).xz / ${worldScale.toFixed(3)};
        #ifdef USE_MAP
          vMapUv = lawnWorld / 6.0;
        #endif
        #ifdef USE_BUMPMAP
          vBumpMapUv = lawnWorld / 6.0;
        #endif`)
      shader.uniforms.miniatureLawnTime=windTime
      shader.uniforms.miniatureLawnWind=windStrength
      shader.fragmentShader = `varying vec2 lawnWorld;
        uniform float miniatureLawnTime;
        uniform float miniatureLawnWind;
        float lawnHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float lawnNoise(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(lawnHash(i), lawnHash(i + vec2(1, 0)), f.x), mix(lawnHash(i + vec2(0, 1)), lawnHash(i + vec2(1, 1)), f.x), f.y);
        }
        float lawnField(vec2 p) { return lawnNoise(p) * .55 + lawnNoise(p * 2.03 + 17.0) * .3 + lawnNoise(p * 4.1 + 31.0) * .15; }
        ` + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float lawnBroad = lawnField(lawnWorld / 34.0), lawnFine = lawnField(lawnWorld / 7.0 + 9.0);
        float lawnFilter=max(length(dFdx(lawnWorld)),length(dFdy(lawnWorld)));
        float lawnBlade=lawnNoise(lawnWorld*46.0)*2.0-1.0;
        float lawnRun=dot(lawnWorld,vec2(.80,.60));
        float lawnTufts=0.0;
        if(lawnFilter<.12){
          vec2 bladeGrid=lawnWorld*vec2(24.0,7.0),bladeCell=floor(bladeGrid),bladeUv=fract(bladeGrid)-.5;
          float bladeSeed=lawnHash(bladeCell);
          float bladeBend=sin(miniatureLawnTime*1.1+dot(bladeCell,vec2(.07,.11)))*min(.18,miniatureLawnWind/${worldScale.toFixed(3)}*.5);
          float bladeStem=1.0-smoothstep(.02,.10,abs(bladeUv.x+bladeUv.y*(bladeSeed-.5+bladeBend)));
          lawnTufts=bladeStem*smoothstep(-.45,.25,bladeUv.y)*(bladeSeed-.35)*(1.0-smoothstep(.025,.12,lawnFilter));
        }
        diffuseColor.rgb *= mix(.82, 1.12, lawnBroad) * mix(.92, 1.06, lawnFine);
        diffuseColor.rgb *= 1.0+lawnTufts*.18;
        diffuseColor.rgb *= 1.0+lawnBlade*.065*(1.0-smoothstep(.025,.12,lawnFilter));
        // Broader, gently uneven mowing passes on open park lawns.
        ${material===parkGrass
          ? `diffuseColor.rgb *= 1.0+sin(lawnRun*.84+lawnFine*.55)*.045*(1.0-smoothstep(.75,3.0,lawnFilter));
             // Clumps of clover and buttercups on park grass only. Each
             // patch fades with its projected size before it can sparkle.
             float bloomMask = smoothstep(.60,.79,lawnFine) * (1.-smoothstep(.14,.48,lawnFilter));
             if(bloomMask>0.){
               vec2 cell=lawnWorld*1.75+vec2(lawnFine,lawnBroad)*3.;
               float seed=lawnHash(floor(cell));
               vec2 centre=.22+.56*fract(seed*vec2(19.,41.));
               float radius=length(fract(cell)-centre);
               float tuft=1.-smoothstep(.035,.21+.07*fract(seed*11.),radius);
               vec3 blossom=mix(vec3(.93,.74,.24),vec3(.88,.89,.69),step(.74,seed));
               diffuseColor.rgb=mix(diffuseColor.rgb,blossom,.78*bloomMask*tuft*step(.56,seed));
             }`
          : 'diffuseColor.rgb *= 1.0+sin(lawnRun*1.35)*.012*(1.0-smoothstep(2.0,6.0,lawnFilter));'}
        float lawnGust=sin(dot(lawnWorld,vec2(.28,.17))-miniatureLawnTime*.9);
        diffuseColor.rgb *= 1.0+lawnGust*min(.025,miniatureLawnWind/${worldScale.toFixed(3)}*.075)*(1.0-smoothstep(2.0,8.0,lawnFilter));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 1.02, .8), smoothstep(.6, .8, lawnBroad) * .45);`)
    }
    material.customProgramCacheKey = () => key+'-metres-blade-gust-v5-'+worldScale
  }
  mottle(grass, 'miniature-lawn-v1')
  mottle(parkGrass, 'miniature-park-lawn-v3')
  const gravelMap = surface(128, (x, y) => {
    const grain = noise(x, y, 313) - .5
    const patches = field(x, y, 16, 317) - .5
    const value = 224 + grain * 35 + patches * 30
    return [value, value * .987, value * .963]
  })
  // Add quiet ground variation without changing the baked overview or adding
  // polygons. At wide zoom, mipmaps and the pixel footprint soften the grain.
  function applyGroundGrain(material: THREE.MeshStandardMaterial) {
    const prepare = material.onBeforeCompile
    const key = material.customProgramCacheKey()
    // The borough overview is magnified behind the detailed courts. Bring
    // the fine grain into view there and soften the larger cloudy patches.
    const borough = worldScale === .1
    material.onBeforeCompile = (shader, renderer) => {
      prepare.call(material, shader, renderer)
      shader.uniforms.groundGrainMap = { value: gravelMap }
      shader.vertexShader = 'varying vec2 groundMetres;\n' + shader.vertexShader.replace('#include <project_vertex>', `
        groundMetres = (modelMatrix * vec4(transformed, 1.0)).xz / ${worldScale.toFixed(3)};
        #include <project_vertex>`)
      shader.fragmentShader = 'uniform sampler2D groundGrainMap; varying vec2 groundMetres;\n' + shader.fragmentShader.replace('#include <alphamap_fragment>', `
        #include <alphamap_fragment>
        float groundPatch = texture2D(groundGrainMap, groundMetres / 76.0).r - .746;
        float groundGrain = texture2D(groundGrainMap, groundMetres / ${borough ? '16.0' : '7.0'}).r - .746;
        float groundPixel = max(length(dFdx(groundMetres)), length(dFdy(groundMetres)));
        diffuseColor.rgb *= 1.0 + dot(vec2(groundPatch,groundGrain),${borough ? 'vec2(.44,.67)' : 'vec2(.72,.30)'}) * (1.0 - smoothstep(.7, 2.4, groundPixel));
      `)
    }
    material.customProgramCacheKey = () => `${key}-ground-grain-${worldScale}`
  }
  const asphalt = new THREE.MeshStandardMaterial({ color: '#96998f', map: asphaltMap, bumpMap: asphaltBump, bumpScale: .012 * worldScale, roughnessMap:asphaltRoughness, roughness: .97 })
  const paving = new THREE.MeshStandardMaterial({ color: '#d8d0bd', map: pavingMap, bumpMap:pavingBump, bumpScale:.018 * worldScale, roughness: .98 })
  // Horizontal materials keep a fixed grain and slab size across long road
  // strips, short access links and merged ground polygons.
  architecturalUV(asphalt,true,24 * worldScale,false,worldScale);architecturalUV(paving,true,6 * worldScale,false,worldScale)
  // Shared by world-UV clones in both scenes. Rain darkens porous ground and
  // reveals a restrained, uneven sky sheen without adding reflection passes.
  const rainWetness = { value: 0 }
  for (const material of [asphalt, paving]) {
    const prepare = material.onBeforeCompile, cacheKey = material.customProgramCacheKey()
    material.onBeforeCompile = (shader, renderer) => {
      prepare.call(material, shader, renderer)
      shader.uniforms.miniatureRainWetness = rainWetness
      shader.vertexShader = 'varying vec2 wetGroundWorld;\n' + shader.vertexShader.replace('#include <project_vertex>', `
        wetGroundWorld = architectureWorld.xz / ${worldScale.toFixed(3)};
        #include <project_vertex>`)
      shader.fragmentShader = `uniform float miniatureRainWetness;
        varying vec2 wetGroundWorld;
        float groundWetHash(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float groundWetNoise(vec2 p) {
          vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(groundWetHash(i),groundWetHash(i+vec2(1,0)),f.x),mix(groundWetHash(i+vec2(0,1)),groundWetHash(i+vec2(1,1)),f.x),f.y);
        }
        ` + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        // Break up the repeated aggregate and slabs with broad wear fixed to the street.
        float groundVariation = smoothstep(.2,.8,groundWetNoise(wetGroundWorld / 5.0));
        diffuseColor.rgb *= mix(${material === asphalt ? '.93,1.05' : '.955,1.035'}, groundVariation);
        float groundWetAmount = miniatureRainWetness * mix(.55,1.0,groundVariation);
        diffuseColor.rgb *= mix(1.0, ${material === asphalt ? '.72' : '.82'}, groundWetAmount);
        `).replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor,max(.32,roughnessFactor*.48),groundWetAmount);
        `)
    }
    material.customProgramCacheKey = () => `${cacheKey}-rain-ground-v2`
  }
  const parkPath = cloneArchitecturalFinish(paving, '#d0c8b4')
  parkPath.map = gravelMap
  parkPath.bumpMap = aggregateBump
  parkPath.bumpScale = .006 * worldScale
  const preparePath = parkPath.onBeforeCompile, pathKey = parkPath.customProgramCacheKey()
  parkPath.onBeforeCompile = (shader, renderer) => {
    preparePath.call(parkPath, shader, renderer)
    shader.vertexShader = 'varying vec2 pathMargin;\n' + shader.vertexShader.replace('#include <project_vertex>', `
      float pathWidth = length(architectureModel[2].xyz) / ${worldScale.toFixed(3)};
      pathMargin = vec2(position.z * pathWidth, pathWidth * .5);
      #include <project_vertex>`)
    shader.fragmentShader = 'varying vec2 pathMargin;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      float marginNoise = groundWetNoise(wetGroundWorld * 3.0);
      float wornMargin = smoothstep(pathMargin.y - .30, pathMargin.y - .02, abs(pathMargin.x) + (marginNoise-.5)*.13);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.22,.28,.12), wornMargin*.45);
    `)
  }
  parkPath.customProgramCacheKey = () => `${pathKey}-soft-path-margin-v1`
  const hardCourt = new THREE.MeshStandardMaterial({ color: '#4d939b', map: aggregateMap, bumpMap: aggregateBump, bumpScale: .006, roughness: .91 })
  const timber = new THREE.MeshStandardMaterial({ color: '#94795e', map: woodMap, roughness: .87 })
  const ballast = new THREE.MeshStandardMaterial({ color: '#a4a191', map: aggregateMap, bumpMap: aggregateBump, bumpScale: .065, roughness: 1 })
  // Preserve averaged wire coverage when the mesh becomes smaller than a pixel.
  // A high cutout threshold erases it at distance; one blended plane suffices.
  const net = new THREE.MeshStandardMaterial({ color: '#506d61', alphaMap: netAlpha, alphaTest: .02, transparent:true,opacity:.85,depthWrite:false,forceSinglePass:true,side: THREE.DoubleSide, roughness: .95 })
  const foliage = new THREE.MeshStandardMaterial({
    // Bump relief is a physical length: the borough is ten times smaller than
    // the metre-based clubs. Keep leaf grain soft at either scene scale.
    color: '#ffffff', map: foliageMap, alphaMap:foliageAlpha, alphaTest:.18, bumpMap: foliageBump, bumpScale: .028 * worldScale,
    roughness: .92, vertexColors: true, side: THREE.DoubleSide,
  })
  // Animatein the vertex shader so every crown moves without rebuilding
  // thousands of instance matrices. The depth pass uses the same deformation.
  const windTime = { value: 0 }, windStrength = { value: .045 }
  const wind = (material: THREE.Material) => {
    material.onBeforeCompile = shader => {
      shader.uniforms.miniatureWindTime = windTime
      shader.uniforms.miniatureWindStrength = windStrength
      shader.vertexShader = 'uniform float miniatureWindTime;\nuniform float miniatureWindStrength;\n' + shader.vertexShader
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vec3 windOrigin = vec3(0.0);
        #ifdef USE_INSTANCING
          windOrigin = instanceMatrix[3].xyz;
        #endif
        float windPhase = (windOrigin.x * .021 + windOrigin.z * .017) / ${worldScale.toFixed(3)};
        float crownWeight = clamp((position.y + 1.0) * .5, 0.0, 1.0);
        // Stable asymmetric masses add variety without moving trees, consuming
        // random numbers, expanding bounds or adding crown/shadow triangles.
        float crownShape = fract(dot(windOrigin.xz, vec2(.1031,.11369)));
        transformed.x *= mix(.78,1.0,crownShape) * mix(1.0,.83,crownWeight*crownShape);
        transformed.z *= mix(1.0,.81,crownShape);
        transformed.y *= mix(.88,1.0,crownShape);
        // Contract selected branch masses differently per tree. The same field
        // reaches the low-poly shadow proxy and never expands planting bounds.
        float crownLobe = .98 + .02*sin(position.y*5.0+position.x*4.0+position.z*3.0+crownShape*12.0);
        transformed.xz *= crownLobe;
        float gust = .72 + .28 * sin(miniatureWindTime * .19 + windPhase * .35);
        float flutter = sin(miniatureWindTime * 2.4 + windPhase * 1.7) * .12;
        float crownBend = miniatureWindStrength * (1.0 + crownWeight * .6);
        transformed.x += (sin(miniatureWindTime * .85 + windPhase) + flutter) * crownBend * gust * crownWeight;
        transformed.z += cos(miniatureWindTime * .63 + windPhase) * crownBend * .55 * gust * crownWeight;
      `)
    }
    material.customProgramCacheKey = () => `miniature-crown-wind-v6-${worldScale}`
  }
  wind(foliage)
  const prepareFoliage=foliage.onBeforeCompile
  foliage.onBeforeCompile=(shader,renderer)=>{
    prepareFoliage.call(foliage,shader,renderer)
    shader.vertexShader='attribute float foliageLeaf;\nvarying float leafTransmission;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n leafTransmission=foliageLeaf;')
    shader.fragmentShader='varying float leafTransmission;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>', `
      #include <roughnessmap_fragment>
      // Folded outer leaves catch a little more sky than the dense crown.
      roughnessFactor = mix(roughnessFactor, .72, leafTransmission);
    `)
    // Reuse each light's already-shadowed radiance. Thin leaves gain a little
    // transmitted light without another shadow lookup, glow pass or draw call.
    const lighting=THREE.ShaderChunk.lights_fragment_begin.replaceAll(
      'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );',
      `RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
       reflectedLight.directDiffuse += diffuseColor.rgb * directLight.color * (.018 + .102 * leafTransmission) * pow(max(dot(-geometryNormal,directLight.direction),0.0),2.0);`
    )
    shader.fragmentShader=shader.fragmentShader.replace('#include <lights_fragment_begin>',lighting)
  }
  foliage.customProgramCacheKey=()=> `miniature-crown-wind-leaf-light-v7-${worldScale}`
  const foliageDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap:foliageAlpha, alphaTest:.18, side: THREE.DoubleSide })
  wind(foliageDepth)
  const foliageGeometry = createFoliageGeometry()
  // Low planting needs a shaded leaf mass, not the full tree-crown silhouette.
  const shrubGeometry=new THREE.IcosahedronGeometry(1,1)
  const shrubPositions=shrubGeometry.getAttribute('position'),shrubColors=new Float32Array(shrubPositions.count*3)
  for(let i=0;i<shrubPositions.count;i++){
    // Tuck in a few facets on garden trees. Identical corners must move
    // together on this unindexed mesh, always inside the planting radius.
    const x=shrubPositions.getX(i),y=shrubPositions.getY(i),z=shrubPositions.getZ(i)
    const radius=.91+.09*Math.sin(6*x+3*y)*Math.cos(7*z-2*y)
    shrubPositions.setXYZ(i,x*radius,y*radius,z*radius)
    const light=.78+y*.22+(radius-.82)*.78
    shrubColors.set([light,Math.min(1,light+.025),light*.93],i*3)
  }
  shrubGeometry.setAttribute('color',new THREE.BufferAttribute(shrubColors,3))
  shrubGeometry.setAttribute('foliageLeaf',new THREE.Float32BufferAttribute(new Float32Array(shrubPositions.count),1))
  // Crowns cast shadows through 100-triangle single-sided stand-ins: leaf cards are
  // invisible at shadow-map resolution, and full crowns made foliage shadows ~4x
  // the GPU cost of drawing the crowns themselves (measured 14ms vs 3ms).
  const foliageShadowGeometry = createFoliageGeometry(true)
  const foliageShadowDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
  wind(foliageShadowDepth)
  // Taper coverage on the outer boughs only. The existing filtered sun
  // shadow averages these small gaps without softening roofs or railings.
  const prepareShadow=foliageShadowDepth.onBeforeCompile
  foliageShadowDepth.onBeforeCompile=(shader,renderer)=>{
    prepareShadow.call(foliageShadowDepth,shader,renderer)
    shader.vertexShader='varying vec2 crownOffset;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      mat3 lightBasis=mat3(modelViewMatrix);
      #ifdef USE_INSTANCING
        lightBasis*=mat3(instanceMatrix);
      #endif
      // Project into the sun's plane in crown units, even on a narrow tree.
      vec3 right=normalize(vec3(lightBasis[0].x,lightBasis[1].x,lightBasis[2].x));
      vec3 up=vec3(lightBasis[0].y,lightBasis[1].y,lightBasis[2].y);
      up=normalize(up-right*dot(right,up));
      crownOffset=vec2(dot(position,right),dot(position,up));
      #include <project_vertex>`)
    shader.fragmentShader='varying vec2 crownOffset;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      // Anchor the dapple to the tree so panning never re-seeds it.
      float dapple=fract(52.982*fract(dot(floor(crownOffset*38.),vec2(.06711056,.00583715))));
      float fringe=smoothstep(.32,.99,length(crownOffset));
      if(dapple<.085+.83*fringe)discard;`)
  }
  foliageShadowDepth.customProgramCacheKey=()=>`miniature-canopy-penumbra-v1-${worldScale}`
  const foliageShadowProxy = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
  const materials = [brick, slate, grass, parkGrass, asphalt, paving, parkPath, foliage, hardCourt, timber, ballast, net, stucco, seamRoof, membrane, mappedMembrane, glazing]
  const textures = [brickMap, brickBump, slateMap, slateBump, slateRoughness, grassMap, parkMap, asphaltMap, asphaltBump, asphaltRoughness, pavingMap, pavingBump, foliageMap, foliageBump, foliageAlpha, grassBump, parkBump, aggregateMap, aggregateBump, woodMap, netAlpha, renderMap, renderBump, metalRoofMap, metalRoofBump, membraneMap, metalRoofRoughness, membraneRoughness, gravelMap]
  let disposed = false

  return {
    brick, slate, grass, parkGrass, asphalt, paving, parkPath, foliage, foliageGeometry, shrubGeometry, foliageDepth, hardCourt, timber, ballast, net, stucco, seamRoof, membrane, mappedMembrane, glazing,
    foliageShadowGeometry, foliageShadowDepth, foliageShadowProxy,
    applyGroundGrain,
    setWind(time: number, strength: number) { windTime.value = time; windStrength.value = strength },
    setRain(raining: boolean) { rainWetness.value = raining ? 1 : 0 },
    dispose() {
      if (disposed) return
      disposed = true
      materials.forEach(material => material.dispose())
      textures.forEach(texture => texture.dispose())
      foliageGeometry.dispose()
      shrubGeometry.dispose()
      foliageDepth.dispose()
      foliageShadowGeometry.dispose(); foliageShadowDepth.dispose(); foliageShadowProxy.dispose()
    },
  }
}
