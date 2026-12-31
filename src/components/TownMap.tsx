import { miniCamera, miniCourtCorners, rallyCorners, rallyOffset, type MiniView } from '../scene/miniCourt'
import { parkGuide } from '../data/parkGuides'
import { bookableVenues } from '../data/venues'
import { StationSymbol } from './StationSymbol';
import {stationEntrances} from '../data/stationEntrances';
import {canonburyRail} from '../scene/stationRail'
import { attachMapOrbitGesture, courtLabelLayout, coversTime, dotTouchInsets, flightPlan, flightZoom, landscapeMarker, orbitBorough, orbitMapCamera, overviewDotPosition, overviewPinShift, stationLabelLayout, type MapLabelBox, wheelBelongsToMap, zoomToBorough } from '../scene/mapNavigation';
import { CloseButton } from './CloseButton';
import { destinationLabelHeight } from '../scene/destinationHighlight';
import type { ViewSettings } from '../data/viewQuality'
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import {boroughAmenities} from '../data/boroughAmenities'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { createAntialiasedBeauty } from '../scene/antialiasedBeauty'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js'
import { geoPosition } from '../scene/createTown'
import type { MapVenue } from '../scene/types'
import { mappedServices } from '../data/hub'
import { createWeather, mapViewHeight, type WeatherSceneKind } from '../scene/createWeather'
import { highburyCourts } from '../scene/courtGeometry'
import { mapStations,stationNetwork } from '../data/transit'
import { Icon } from './Icon'
import { updateSceneLight, weatherWind } from '../scene/sceneAtmosphere'
import { SHADOW_PROXY_LAYER } from '../scene/miniatureMaterials'
import { createViewShadowFitter } from '../scene/viewShadows'
import { freeLabel, type NextFree } from '../data/freeCourts'
import { cameraAvailability, type TrafficCamera } from '../data/trafficCameras'
import { addSkyEnvironment, scenePixelRatio, createAdaptiveResolution, createLensFinish, resizeLensFinish, applyViewFocus, applySceneGrade, fitBoroughHaze, SCENE_TONE_MAPPING, createOcclusionExclusionTracker } from '../scene/renderQuality'
import { createIslington, type StreetLife, type IslingtonWorld, type BusRideStatus } from '../scene/createIslington'
import { boroughBounds, westernLimit, boroughCourts, boroughGeography, courtPicker, courtsNearVenue, highburyNorthCourts, otherCourtPins } from '../scene/boroughGeometry'
import { BOROUGH_NEIGHBOURS, NEIGHBOUR_LABEL_MAX_ZOOM } from '../scene/createBoroughBoundary'
import '../scene/TownMap.css'
import {places} from '../data/places'

export interface TownMapHandle {
  centre: () => {x:number; z:number} | undefined
  miniView: (view: MiniView | null) => void
  zoomIn: () => void
  zoomOut: () => void
  reset: () => void
  orbit: (yaw: number | 'north', pitch: number) => void
  visitHighburyNorth: () => void
  visitCourt: (id: string) => void
  locate: (lat: number, lng: number, zoom?: number) => void
  lifeLocation: (kind:StreetLife) => {lat:number;lng:number}|null
  visitVan: () => void
  visitTrain: () => void
  followRoute: (id: string) => boolean
}

interface TownMapProps {
  hubOpen: boolean
  viewSettings: ViewSettings
  suspended?: boolean
  venues: MapVenue[]
  selectedId: string | null
  favourites?: readonly string[]
  coachingPins?: boolean
  playCounts?: Record<string, number>
  /** Next free start per venue from Better's live feed; pins show it as a chip. */
  nextFree?: Record<string, NextFree>
  pinWeather?: Record<string, string | undefined>
  proposal?: { id: string; start: number }
  onSelect: (id: string) => void
  visibleIds: string[]
  night: boolean
  lightingTime: number | null
  naturalTime?: boolean
  weather: WeatherSceneKind
  windMph?: number
  onClearPlace?: () => void
  locatedPlace?: {lat:number;lng:number;name:string;wildlife?:boolean}|null
  showTransit: boolean
  trainRunning: boolean
  activityRunning: boolean
  showTrains: boolean
  showBuses: boolean
  busRouteId: string | null
  showShops: boolean
  selectedServiceId: string | null
  followVan?: boolean
  activeVisitId: string | null
  activeCourtId?: number
  visitViews?: {id:number;x:number;z:number}[]
  onSelectService: (id: string) => void
  onReset?: () => void
  onReady?: (hasMap:boolean) => void
  cameras?: readonly TrafficCamera[]
  showCameras?: boolean
  showOtherCourts?: boolean
  selectedCameraId?: string
  onSelectCamera?: (camera: TrafficCamera) => void
  onVisitSite?: (id: string, courtId?: number) => void
}

interface SceneHandle {
  miniView: (view: MiniView | null) => void
  camera: THREE.OrthographicCamera
  controls: OrbitControls
  scene: THREE.Scene
  world: IslingtonWorld
  sunlight: THREE.DirectionalLight
  ambient: THREE.HemisphereLight
  renderer: THREE.WebGLRenderer
  reset: () => void
  resize: () => void
  fitHomeToHub: () => void
  frame: () => void
  focus: (point: THREE.Vector3) => void
  travel: (point: THREE.Vector3, zoom: number, immediate?:boolean, offset?:THREE.Vector3, aim?:{x:number;y:number}) => void
  cancelTravel: () => void
  followRoute: (id: string) => boolean
  visitCourt: (id: string) => void
}


const majorStation = (name:string) => name === 'Highbury & Islington' || name === 'Angel'
const STATIONS = mapStations.map(s=>({...s,network:stationNetwork(s.lines)}))
const CAMERA_OFFSET = new THREE.Vector3(275, 480, 475)
// Clear the near fence and foreground foliage when following a single rally.
const MAP_MIN_POLAR = Math.PI / 7
const landmarkViews=new Map([
  ['union-chapel',{offset:new THREE.Vector3(-800,530,445),height:2.34,desktop:42,phone:28}],
  ['clock-tower',{offset:new THREE.Vector3(130,480,835),height:2.53,desktop:51,phone:37}],
  ['bt-tower',{offset:new THREE.Vector3(425,470,735),height:5.13,desktop:27,phone:20}],
  ['estorick',{offset:new THREE.Vector3(-99,470,824),height:.56,desktop:58,phone:48}],
  ['sadlers-wells',{offset:new THREE.Vector3(763,525,555),height:.9,desktop:41,phone:17}],
  ['kings-place',{offset:new THREE.Vector3(-776,495,435),height:1.23,desktop:34,phone:17}],
  ['canal-museum',{offset:new THREE.Vector3(-812,498,171),height:.62,desktop:60,phone:49}],
  ['town-hall',{offset:new THREE.Vector3(-765,430,292),height:.93,desktop:42,phone:23}],
  ['barbican-centre',{offset:new THREE.Vector3(465,595,769),height:1,desktop:32,phone:19}],
])
const DAY_BACKGROUND = '#b8bca8'
/** Only miniature traffic moves on a still map: 30 frames a second is plenty, and drawing flat out just heats the machine. */
const IDLE_FRAME_MS = 31
/** Site visits retain the neighbourhood around a court. A specific rally can come closer. */
const SITE_MAX_ZOOM = 44
/** Quiet map labels hide before they reach the header and the bottom row of buttons. */
const LABEL_CLEAR_TOP = 110, LABEL_CLEAR_BOTTOM = 90

export const TownMap = forwardRef<TownMapHandle, TownMapProps>(function TownMap({ hubOpen, viewSettings, suspended = false, venues, selectedId, favourites, playCounts, nextFree, pinWeather, proposal, coachingPins, onSelect, visibleIds, night, lightingTime, naturalTime = false, locatedPlace, onClearPlace, weather, windMph, showTransit, trainRunning, activityRunning, showBuses, showTrains, busRouteId, showShops, selectedServiceId, followVan = true, activeVisitId, activeCourtId, visitViews, onSelectService, onReset, onReady, cameras = [], showCameras = false, showOtherCourts = false, selectedCameraId, onSelectCamera, onVisitSite }, forwardedRef) {
  const hostRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<SceneHandle | null>(null)
  const markerRefs = useRef(new Map<string, HTMLButtonElement>())
  const placeRef=useRef<HTMLDivElement>(null)
  const stationRefs = useRef(new Map<string, HTMLDivElement>())
  const vanRef=useRef<HTMLButtonElement>(null)
  const busPinRef=useRef<HTMLDivElement>(null)
  const shopRefs = useRef(new Map<string, HTMLButtonElement>())
  const cameraRefs = useRef(new Map<string, HTMLButtonElement>())
  const neighbourRefs = useRef(new Map<string, HTMLDivElement>())
  const siteRefs = useRef(new Map<string, HTMLButtonElement>())
  const viewRefs = useRef(new Map<number,{position:THREE.Vector3;label:HTMLSpanElement}>())
  const courtOutlineRef = useRef<SVGPolygonElement>(null)
  const courtHoverRef = useRef<HTMLDivElement>(null)
  const courtHoverNameRef = useRef<HTMLElement>(null)
  const courtHoverAction = useRef<HTMLElement>(null)
  const courtHoverOperator = useRef<HTMLSpanElement>(null)
  const runtimeRef = useRef({ viewSettings, locatedPlace, suspended, selectedServiceId, followVan, night, lightingTime, naturalTime, weather, windMph, showTransit, trainRunning, activityRunning, showBuses, showShops, showCameras, showOtherCourts, cameras, selectedId, activeVisitId, activeCourtId, visibleIds, onReset, onReady, onVisitSite })
  // Dev builds only: window.__townOverride pins weather/time for render comparisons.
  runtimeRef.current = { viewSettings, locatedPlace, suspended, selectedServiceId, followVan, night, lightingTime, naturalTime, weather, windMph, showTransit, trainRunning, activityRunning, showBuses, showShops, showCameras, showOtherCourts, cameras, selectedId, activeVisitId, activeCourtId, visibleIds, onReset, onReady, onVisitSite,
    ...(import.meta.env.DEV ? (window as { __townOverride?: object }).__townOverride : undefined) }
  const [failed, setFailed] = useState(false)
  const [retryingMap, setRetryingMap] = useState(false)
  const [mapStatus,setMapStatus]=useState('')
  const [ready, setReady] = useState(false)
  const [moving, setMoving] = useState(false)
  const [busRide,setBusRide]=useState<BusRideStatus|null>(null)

  useImperativeHandle(forwardedRef, () => ({
    centre: () => engineRef.current?.controls.target,
    miniView(view) {
      const engine = engineRef.current
      if (engine) engine.miniView(view)
      else view?.reveal()
    },
    lifeLocation(kind){const e=engineRef.current;if(!e)return null;const point=e.world.lifeLocation(kind,e.controls.target);return point?{lat:51.549-point.z/11100,lng:point.x/6900-.115}:null},
    visitVan(){const e=engineRef.current;if(e)e.travel(e.world.vanPosition.clone(),55);},
    visitTrain() {
      const engine=engineRef.current,host=hostRef.current
      if(!engine||!host)return
      // Look along the line on tall phones. Fit the full sweep between
      // the left margin and zoom controls, including both stopping points.
      const {clientWidth:w,clientHeight:h}=host
      const portrait=w<=760&&w<h
      const offset=portrait?new THREE.Vector3(626,315,253):new THREE.Vector3(416,374,532)
      const unitsPerPixel=mapViewHeight(w)/h
      const span=(w-(w<=760?100:160))*unitsPerPixel
      const zoom=Math.min(60,span/(portrait?3.8:6.4))
      // The phone's transport row sits below the header, above the rails.
      const aim=portrait?{x:w/2-20,y:h/2+50}:undefined
      engine.travel(new THREE.Vector3(canonburyRail.x,0,canonburyRail.z),zoom,false,offset,aim)
    },
    zoomIn() {
      const engine = engineRef.current
      if (!engine) return
      engine.cancelTravel()
      engine.camera.zoom = Math.min(engine.controls.maxZoom, engine.camera.zoom * 1.3)
      engine.camera.updateProjectionMatrix()
      engine.frame()
    },
    zoomOut() {
      const engine = engineRef.current
      if (!engine) return
      engine.cancelTravel()
      engine.camera.zoom = Math.max(engine.controls.minZoom, engine.camera.zoom / 1.3)
      engine.camera.updateProjectionMatrix()
      engine.frame()
    },
    reset() { engineRef.current?.reset() },
    visitCourt(id) { engineRef.current?.visitCourt(id) },
    visitHighburyNorth() {
      const engine=engineRef.current
      if (!engine) return
      if (!highburyNorthCourts.length) return engine.visitCourt('highbury-fields')
      // Frame the three north courts together. Leave room for the fences on
      // narrow screens and keep the usual orbit, zoom and reduced-motion limits.
      const center=new THREE.Vector3()
      for (const {x,z} of highburyNorthCourts) center.add(new THREE.Vector3(x,0,z))
      center.divideScalar(highburyNorthCourts.length)
      const zoom=Math.min(engine.controls.maxZoom,(engine.camera.right-engine.camera.left)/6.3)
      engine.travel(center,zoom,false,new THREE.Vector3(620,395,60))
    },
    locate(lat,lng,zoom=18) {
      const centre=geoPosition(lat,lng)
      // Look over the front row of roofs and trees at street-level miniatures.
      if(runtimeRef.current.locatedPlace?.wildlife){
        engineRef.current?.travel(centre,zoom,false,new THREE.Vector3(160,680,295))
        return
      }
      const entry=stationEntrances.find(e=>Math.abs(e.lat-lat)<1e-7&&Math.abs(e.lng-lng)<1e-7)
      const place=places.find(p=>p.lat===lat&&p.lng===lng)?.id
      const landmark=place&&landmarkViews.get(place)
      const shop=mappedServices.find(s=>s.lat===lat&&s.lng===lng)?.id
      const phone=(hostRef.current?.clientWidth??0)<=760
      let offset=entry?new THREE.Vector3(Math.sin(entry.facing)*700,650,Math.cos(entry.facing)*700):undefined
      // Compose each arrival around its public elevation. The pin stays on the source point.
      if(shop==='wigmore-sports'||shop==='all-things-tennis-regents'){
        const park=shop==='all-things-tennis-regents'
        offset=park?new THREE.Vector3(720,540,10):new THREE.Vector3(200,680,-670)
        zoom=phone?(park?43:40):(park?54:60)
      }else if(place==='st-pancras-station'){
        centre.x+=2.8;centre.z+=5.7
        if(phone)zoom=Math.min(zoom,12)
      }else if(place==='british-library'){
        centre.x+=.75;centre.z+=3.72
        offset=new THREE.Vector3(440,540,690)
        zoom=Math.min(zoom,phone?11:20)
      }else if(landmark){
        offset=landmark.offset
        if(place==='union-chapel')centre.x-=.48
        if(place==='sadlers-wells'){centre.x-=.86;centre.z+=1.92}
        if(place==='barbican-centre')centre.z+=1.5
        // Project the architectural focal point onto the ground-plane target.
        centre.addScaledVector(offset,-landmark.height/offset.y).setY(0)
        zoom=phone?landmark.phone:landmark.desktop
      }
      engineRef.current?.travel(centre,zoom,false,offset)
    },
    followRoute(id) { return engineRef.current?.followRoute(id) ?? false },
    orbit(yaw,pitch) {
      const engine=engineRef.current;
      if(!engine)return;
      engine.cancelTravel();
      orbitMapCamera(engine.camera,engine.controls.target,engine.controls.minPolarAngle,engine.controls.maxPolarAngle,yaw,pitch);
      engine.controls.update();engine.frame();
    },
  }), [])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const canvas = document.createElement('canvas')
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
    } catch {
      // WebKit can lose the context before Three finishes construction.
      // The abandoned renderer has no state to restore. Retry once on a
      // fresh canvas before opening the directory without a map.
      canvas.addEventListener('webglcontextrestored', event => event.stopImmediatePropagation(), { capture: true, once: true })
      if (!retryingMap) {
        const timer = window.setTimeout(() => setRetryingMap(true), 250)
        return () => window.clearTimeout(timer)
      }
      setFailed(true)
      runtimeRef.current.onReady?.(false)
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.autoUpdate = false
    // Three's PCF filter follows the changing sun radius. PCFSoft fixes it at one texel.
    renderer.shadowMap.type = THREE.PCFShadowMap
    // The render list is built before shadows, so proxies on this layer reach
    // the shadow map without ever being drawn (or written into the AO buffers).
    const renderShadows = renderer.shadowMap.render.bind(renderer.shadowMap)
    renderer.shadowMap.render = (lights, scene, camera) => {
      camera.layers.enable(SHADOW_PROXY_LAYER)
      try { renderShadows(lights, scene, camera) } finally { camera.layers.disable(SHADOW_PROXY_LAYER) }
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = SCENE_TONE_MAPPING
    renderer.domElement.className = 'town-map__canvas'
    renderer.domElement.setAttribute('aria-label', 'Continuous geographic map of Islington. Drag to pan, scroll or pinch to zoom, right-drag or Shift + two-finger scroll to tilt and rotate. Select court markers to discover venues.')
    renderer.domElement.setAttribute('role', 'img')
    renderer.domElement.tabIndex = 0
    host.prepend(renderer.domElement)

    const scene = new THREE.Scene()
    const disposeEnvironment=addSkyEnvironment(renderer,scene)
    scene.environmentIntensity=runtimeRef.current.night?.07:.28
    scene.background = new THREE.Color(runtimeRef.current.night ? '#253940' : DAY_BACKGROUND)
    const haze = new THREE.Fog(runtimeRef.current.night ? '#324e60' : '#bacdd2')
    scene.fog = haze
    const camera = new THREE.OrthographicCamera(-300, 300, 200, -200, 1, 3400)
    const ambient = new THREE.HemisphereLight(runtimeRef.current.night ? '#a9bfda' : '#f7f2e9', runtimeRef.current.night ? '#263d44' : '#59634f', runtimeRef.current.night ? .95 : .88)
    scene.add(ambient)
    const sunlight = new THREE.DirectionalLight(runtimeRef.current.night ? '#b7cde4' : '#fff0dc', runtimeRef.current.night ? .8 : 2.8)
    sunlight.position.set(-240, 300, 185)
    sunlight.castShadow = true
    sunlight.shadow.mapSize.set(4096, 4096)
    sunlight.shadow.camera.left = -500
    sunlight.shadow.camera.right = 500
    sunlight.shadow.camera.top = 600
    sunlight.shadow.camera.bottom = -600
    sunlight.shadow.camera.far = 1200
    // About 14 cm of depth offset over the 1,200-unit shadow range. A larger
    // offset separates the trunk and roof shadows from their sources at low sun.
    sunlight.shadow.normalBias = .0055
    sunlight.shadow.bias = -.000012
    scene.add(sunlight, sunlight.target)
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    controls.dampingFactor = .1
    controls.screenSpacePanning = false
    controls.minPolarAngle = MAP_MIN_POLAR
    controls.maxPolarAngle = Math.PI / 2.65
    controls.minZoom = .1
    // Allow a closer manual view during rallies. Leave 25 metres of court
    // width on portrait screens so the far player doesn't disappear off-edge.
    const mapMaxZoom = () => runtimeRef.current.activeVisitId
      ? THREE.MathUtils.clamp((camera.right - camera.left) / 2.5, 60, 132)
      : 60
    controls.maxZoom = mapMaxZoom()
    controls.panSpeed = 1
    controls.rotateSpeed = .5
    controls.zoomSpeed = .65
    controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }
    controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }

    let needsFrame = true
    const world = createIslington(venues, () => { needsFrame = true })
    scene.add(world.root)
    world.setNight(runtimeRef.current.night)
    const weatherWorld=createWeather();scene.add(weatherWorld.root)
    const weatherClearance=venues.map(venue=>geoPosition(venue.lat,venue.lng))
    // Ground the miniature with subtle contact occlusion. Colour stays at display
    // resolution, while the more expensive depth/AO buffers have a separate cap.
    const composer=new EffectComposer(renderer)
    const beauty=createAntialiasedBeauty(renderer,scene,camera)
    const occlusion=new GTAOPass(scene,camera,1,1)
    occlusion.updateGtaoMaterial({radius:1.6,distanceExponent:1.5,thickness:1.2,distanceFallOff:1,scale:1,samples:host.clientWidth>760?16:8,screenSpaceRadius:false})
    occlusion.updatePdMaterial({lumaPhi:5,depthPhi:1,normalPhi:3,radius:4,samples:8})
    const sizeOcclusion=occlusion.setSize.bind(occlusion)
    occlusion.setSize=(w:number,h:number)=>{
      // Rotation can cross the phone breakpoint without rebuilding the pass.
      occlusion.updateGtaoMaterial({samples:host.clientWidth>760?16:8})
      const ratio=Math.min(host.clientWidth>760?.8:.55,Math.sqrt(1800000/(w*h)))
      sizeOcclusion(Math.max(1,Math.ceil(w*ratio)),Math.max(1,Math.ceil(h*ratio)))
    }
    const transparentObjects=createOcclusionExclusionTracker(world.root)
    const drawOcclusion=occlusion.render.bind(occlusion)
    occlusion.render=(renderer,writeBuffer,readBuffer)=>{
      const weatherVisible=weatherWorld.root.visible
      const visible=transparentObjects().filter(object=>object.visible)
      weatherWorld.root.visible=false;visible.forEach(object=>{object.visible=false})
      try{drawOcclusion(renderer,writeBuffer,readBuffer,0,false)}
      finally{weatherWorld.root.visible=weatherVisible;visible.forEach(object=>{object.visible=true})}
    }
    const output=new OutputPass()
    const antialias=new ShaderPass(FXAAShader)
    const lens=new ShaderPass(createLensFinish())
    composer.addPass(beauty);composer.addPass(occlusion);composer.addPass(output);composer.addPass(antialias);composer.addPass(lens)
    let width = host.clientWidth, height = host.clientHeight
    let directoryRight = 0
    const stationOrder=[...world.stations].sort((a,b)=>Number(majorStation(b.name))-Number(majorStation(a.name)))
    const stationLabelWidths=new Map<string,number>()
    const siteLabelWidths=new Map<string,number>()
    const phoneLayout=window.matchMedia('(max-width:760px)')
    const pinSpace:MapLabelBox[]=[]
    const overviewCentres:{x:number;y:number;chip?:MapLabelBox;pin:HTMLElement}[]=[]
    const sitePoints:{x:number;y:number;labelWidth:number;pin:HTMLButtonElement}[]=[]
    const viewSpace:{x:number;y:number}[]=[]
    const stationPoints:{x:number;y:number;labelWidth:number;element:HTMLDivElement}[]=[]
    let animation = 0
    let lastDraw = 0
    let destroyed = false
    let onScreen = true
    const projection = new THREE.Vector3(), marker = new THREE.Vector3()
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
    const fitShadows=createViewShadowFitter()
    const raycaster = new THREE.Raycaster()
    let journey: {start:number;fromPosition:THREE.Vector3;toPosition:THREE.Vector3;fromTarget:THREE.Vector3;toTarget:THREE.Vector3;fromZoom:number;toZoom:number;duration:number;cruise:number|null}|null=null
    let followedRoute: string | null = null
    let homeView: {target:THREE.Vector3;eye:THREE.Vector3;zoom:number}|null = null
    const atHome=()=>!homeView||(
      controls.target.distanceTo(homeView.target)<.5 && camera.position.distanceTo(homeView.eye)<.5 &&
      Math.abs(camera.zoom/homeView.zoom-1)<.01
    )
    let lastRideUpdate=0
    const followedPosition = new THREE.Vector3(), followedPrevious = new THREE.Vector3(), followedDelta = new THREE.Vector3()
    let game: {view:MiniView; target:THREE.Vector3; offset:THREE.Vector3; zoom:number; width:number; height:number} | null = null
    const restoreMapLimits=()=>{controls.maxZoom=mapMaxZoom();controls.minPolarAngle=MAP_MIN_POLAR}
    const cancelTravel=()=>{if(!game)restoreMapLimits();journey=null;world.endFlight();followedRoute=null;setBusRide(null)}
    const visibleMapFrame=(home=false)=>{
      const mobile=width<=760, bounds=host.getBoundingClientRect()
      const sheet=host.parentElement?.querySelector<HTMLElement>('.directory-panel')
      // Use the resting sheet position even during the phone slide-in.
      if(mobile&&sheet&&host.closest('.panel-open:is(.hub-section-courts,.hub-section-gear)')&&sheet.querySelector('.court-detail')&&height>=560){
        const layers=host.parentElement?.querySelector('.layer-controls')?.getBoundingClientRect()
        const top=layers?.height?layers.bottom-bounds.top+8:156
        return {left:64,right:width-70,top,bottom:Math.max(top+64,sheet.offsetTop-58)}
      }
      // The sheet's transform is still moving when the hub first opens. Its
      // layout edge leaves room for the Explore map button and the pin above it.
      if(home&&mobile&&height>=560&&sheet?.matches('.panel-open .directory-panel:not(.has-detail)')){
        const layers=host.parentElement?.querySelector('.layer-controls')?.getBoundingClientRect()
        const top=(layers?.height?layers.bottom-bounds.top:122)+32
        return {left:24,right:width-24,top,bottom:Math.max(top+12,sheet.offsetTop-68)}
      }
      // Short phones have a horizontal zoom strip. Use the open space
      // beside the visit bar in landscape, or above/below the strip in portrait.
      if(mobile&&runtimeRef.current.activeVisitId){
        const bar=host.parentElement?.querySelector('.visit-bar')?.getBoundingClientRect()
        const tools=host.parentElement?.querySelector('.map-toolbar')?.getBoundingClientRect()
        if(bar&&tools&&tools.width>tools.height){
          const layers=host.parentElement?.querySelector('.layer-controls')?.getBoundingClientRect()
          const top=layers?.height?layers.bottom-bounds.top+5:68
          const bottom=bar.top-bounds.top-5
          const aboveTools=tools.top-bounds.top-5, belowTools=tools.bottom-bounds.top+5
          if(bounds.right-bar.right>180){
            if(bottom-top<135)return {left:bar.right-bounds.left+5,right:width-12,top,bottom:Math.max(top+60,aboveTools)}
            return {left:90,right:width-24,top,bottom}
          }
          const [start,end]=aboveTools-top>bottom-belowTools?[top,aboveTools]:[belowTools,bottom]
          return {left:24,right:width-24,top:start,bottom:Math.max(start+60,end)}
        }
      }
      const panel=sheet?.getBoundingClientRect()
      const panelVisible=!!panel&&!host.parentElement?.classList.contains('panel-closed')&&panel.top<bounds.bottom-5&&!runtimeRef.current.activeVisitId
      const left=!mobile&&panelVisible?panel!.right-bounds.left+28:24
      const places=host.parentElement?.querySelector('.places-panel')?.getBoundingClientRect()
      const right=places&&!mobile?Math.min(width-96,places.left-bounds.left-24):width-(mobile?65:96)
      const top=mobile?156:112
      const bottom=mobile&&panelVisible?panel!.top-bounds.top-28:height-180
      return {left,right,top,bottom:Math.max(top+100,bottom)}
    }
    const frameCentre=({left,right,top,bottom}=visibleMapFrame())=>{
      return {x:(left+right)/2,y:(top+bottom)/2}
    }
    const travel=(point:THREE.Vector3,zoom:number,immediate=false,offset=CAMERA_OFFSET,aim?:{x:number;y:number})=>{
      followedRoute=null
      setBusRide(null)
      const {x,y}=aim??frameCentre()
      const previewCamera=camera.clone()
      previewCamera.position.copy(point).add(offset)
      previewCamera.lookAt(point)
      previewCamera.zoom=zoom
      previewCamera.updateProjectionMatrix();previewCamera.updateMatrixWorld()
      raycaster.setFromCamera(new THREE.Vector2(x/width*2-1,1-y/height*2),previewCamera)
      const underCursor=new THREE.Vector3()
      if(!raycaster.ray.intersectPlane(ground,underCursor))return
      const target=point.clone().add(point.clone().sub(underCursor)).setY(0)
      const position=target.clone().add(offset)
      if(reducedMotion.matches||immediate){
        cancelTravel()
        camera.position.copy(position);controls.target.copy(target);camera.zoom=zoom
        camera.updateProjectionMatrix();controls.update();frame();return
      }
      // Judge both legs by the wider view so leaving a close-up of one
      // court doesn't take a detour over the borough to reach its neighbour.
      const startZoom=aim?Math.min(camera.zoom,zoom):camera.zoom
      const plan=flightPlan(Math.hypot(target.x-controls.target.x,target.z-controls.target.z),startZoom,zoom,camera.right-camera.left,controls.minZoom)
      // Load a little wider than the final view, so 3D can take over before arrival.
      previewCamera.position.copy(position);previewCamera.lookAt(target);previewCamera.zoom=Math.max(Math.min(zoom,6.5),zoom*.8);previewCamera.updateProjectionMatrix()
      world.prepareFlight(previewCamera,target,width,plan.cruise!==null)
      journey={start:performance.now(),fromPosition:camera.position.clone(),toPosition:position,fromTarget:controls.target.clone(),toTarget:target,fromZoom:camera.zoom,toZoom:zoom,duration:aim&&plan.cruise===null?850:plan.duration,cruise:plan.cruise}
      needsFrame=true
    }
    // Use the same world, orbit and streaming flight as a watched rally. The
    // canvas supplies the net centre and clay width after each HUD reflow.
    const miniView=(view:MiniView|null)=>{
      if(!view){
        if(!game)return
        const saved=game
        game=null
        controls.enableDamping=!reducedMotion.matches
        const visit=runtimeRef.current.activeVisitId
        if(visit&&(saved.width!==width||saved.height!==height))visitCourt(visit)
        else travel(saved.target,saved.zoom,false,saved.offset,{x:width/2,y:height/2})
        return
      }
      const first=!game
      if(!game){
        hideCourtHover()
        const target=(journey?.toTarget??controls.target).clone()
        const offset=(journey?.toPosition??camera.position).clone().sub(target)
        game={view,target,offset,zoom:journey?.toZoom??camera.zoom,width,height}
        // Flush residual pan inertia before locking to the court.
        controls.enableDamping=false
        controls.update()
      }
      game.view=view
      const {pitch,x,y,span}=view
      const {offset,zoom,lift}=miniCamera(pitch,game.offset,span,(camera.right-camera.left)/width,view.baseline,view.elevation)
      controls.maxZoom=Math.max(mapMaxZoom(),zoom)
      // The inset can look down between buildings more steeply than manual orbit.
      controls.minPolarAngle=Math.min(MAP_MIN_POLAR,offset.angleTo(camera.up))
      const bounds=host.getBoundingClientRect()
      travel(new THREE.Vector3(pitch.court.x,0,pitch.court.z),zoom,!first,offset,
        {x:x-bounds.left,y:y-bounds.top+lift})
    }
    const insideSource=(p:THREE.Vector3)=>p.x>=boroughBounds.minX&&p.x<=boroughBounds.maxX&&p.z>=boroughBounds.minZ&&p.z<=boroughBounds.maxZ
    const followRoute=(id:string)=>{
      cancelTravel()
      if(!world.startBusRide(id)||!world.busPosition(id,followedPosition)||!insideSource(followedPosition))return false
      travel(followedPosition,45,false,new THREE.Vector3(180,650,180))
      followedPrevious.copy(followedPosition)
      followedRoute=id
      setBusRide(world.busRideStatus())
      return true
    }
    let arrivingCourt:number|undefined
    const visitCourt=(id:string,immediate=false)=>{
      if(game)return
      const venue=venues.find(item=>item.id===id),site=otherCourtPins.find(item=>item.id===id)
      if(!venue&&!site)return
      const points:THREE.Vector3[]=[]
      const sourceCourts=site?site.courts:courtsNearVenue(venue!.lat,venue!.lng)
      // A single-court site has the same enclosure from the list or a tap.
      // Multi-court visits still frame the whole site unless a court was picked.
      const {activeVisitId,activeCourtId}=runtimeRef.current
      arrivingCourt=activeVisitId===id?activeCourtId:undefined
      const focus=sourceCourts.length===1 ? sourceCourts[0] :
        activeVisitId===id ? sourceCourts.find(c=>c.id===activeCourtId) : undefined
      if(focus){
        for(const {x,z} of rallyCorners(focus))for(const y of [0,focus.lit?1.2:.27])points.push(new THREE.Vector3(x,y,z))
      }else{
        for(const court of sourceCourts)for(const [x,z] of court.points)for(const y of [0,1.2])points.push(new THREE.Vector3(x,y,z))
      }
      if(!points.length){const point=geoPosition(venue!.lat,venue!.lng);for(const x of [-5,5])for(const z of [-5,5])points.push(point.clone().add(new THREE.Vector3(x,0,z)))}
      frameCourts(points,immediate,!!focus,rallyOffset(id,!!focus))
    }
    const frameCourts=(points:THREE.Vector3[],immediate:boolean,single:boolean,offset:THREE.Vector3)=>{
      if(!points.length)return
      const center=new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3()).setY(0)
      const preview=camera.clone();preview.position.copy(center).add(offset);preview.lookAt(center);preview.zoom=1
      preview.updateProjectionMatrix();preview.updateMatrixWorld()
      const projected=points.map(point=>point.clone().project(preview))
      const minX=Math.min(...projected.map(p=>p.x)),maxX=Math.max(...projected.map(p=>p.x))
      const minY=Math.min(...projected.map(p=>p.y)),maxY=Math.max(...projected.map(p=>p.y))
      const spanX=(maxX-minX)*width/2,spanY=(maxY-minY)*height/2
      // An irregular group of courts has a different projected centre from its
      // world-axis box. Fit the visible enclosure, including the floodlights.
      const framedCenter=center.clone()
      raycaster.setFromCamera(new THREE.Vector2((minX+maxX)/2,(minY+maxY)/2),preview)
      raycaster.ray.intersectPlane(ground,framedCenter)
      const available=visibleMapFrame()
      const zoom=Math.min((available.right-available.left)*.88/spanX,(available.bottom-available.top)*.82/spanY)
      travel(framedCenter,THREE.MathUtils.clamp(zoom,.7,single?mapMaxZoom():SITE_MAX_ZOOM),immediate,offset)
    }
    const focus = (point: THREE.Vector3) => {
      camera.updateMatrixWorld()
      const mobile = width <= 760
      const panel = host.parentElement?.querySelector<HTMLElement>('.directory-panel')
      const panelBox = panel?.getBoundingClientRect()
      const bounds = host.getBoundingClientRect()
      const panelVisible = !!panelBox && !host.parentElement?.classList.contains('panel-closed') && panelBox.top < bounds.bottom - 5
      let left = mobile ? 35 : panelBox && panelVisible ? panelBox.right - bounds.left + 60 : width * .3
      let right = width - (mobile ? 65 : 105)
      let top = mobile ? 140 : 130
      let bottom = mobile && panelVisible ? Math.max(top + 50, panelBox!.top - bounds.top - 80) : height - 135
      if (window.matchMedia('(max-width:760px)').matches && panel?.closest('.panel-open') && panel.querySelector('.court-detail')) {
        // The sheet slides up. Its layout position already reflects the final resting place.
        const layers = host.parentElement?.querySelector('.layer-controls')?.getBoundingClientRect()
        const actions = host.parentElement?.querySelector<HTMLElement>('.map-bottom-actions')
        left = 82
        right = width - 115
        top = (layers?.height ? layers.bottom - bounds.top : 122) + 49
        bottom = Math.max(top, panel.offsetTop - (actions?.offsetHeight ?? 36) - 24)
      }
      const projected = point.clone().project(camera)
      const currentX = (projected.x * .5 + .5) * width
      const currentY = (-projected.y * .5 + .5) * height
      if (currentX >= left && currentX <= right && currentY >= top && currentY <= bottom) return
      const targetX = (left + right) / 2
      const targetY = (top + bottom) / 2
      raycaster.setFromCamera(new THREE.Vector2(targetX / width * 2 - 1, 1 - targetY / height * 2), camera)
      const visibleGround = new THREE.Vector3()
      if (!raycaster.ray.intersectPlane(ground, visibleGround)) return
      const delta = point.clone().setY(0).sub(visibleGround)
      controls.target.add(delta)
      camera.position.add(delta)
      controls.update()
      frame()
    }
    const reset = () => {
      cancelTravel()
      if(width>760)controls.minZoom=boroughFitZoom()
      {
        const xs=highburyCourts.map(c=>c.x),zs=highburyCourts.map(c=>c.z)
        const bounds={minX:Math.min(...xs)-12,maxX:Math.max(...xs)+12,minZ:Math.min(...zs)-12,maxZ:Math.max(...zs)+12}
        const center=new THREE.Vector3((bounds.minX+bounds.maxX)/2,0,(bounds.minZ+bounds.maxZ)/2),preview=camera.clone()
        preview.position.copy(center).add(CAMERA_OFFSET);preview.lookAt(center);preview.zoom=1;preview.updateProjectionMatrix();preview.updateMatrixWorld()
        const points=[bounds.minX-3,bounds.maxX+3].flatMap(x=>[bounds.minZ-3,bounds.maxZ+3].map(z=>new THREE.Vector3(x,0,z).project(preview)))
        const spanX=(Math.max(...points.map(p=>p.x))-Math.min(...points.map(p=>p.x)))*width/2
        const spanY=(Math.max(...points.map(p=>p.y))-Math.min(...points.map(p=>p.y)))*height/2
        const available=visibleMapFrame(true),zoom=Math.min((available.right-available.left)*.98/spanX,(available.bottom-available.top)*.96/spanY)
        travel(center,THREE.MathUtils.clamp(zoom,4.5,18),true,CAMERA_OFFSET,frameCentre(available))
        homeView={target:controls.target.clone(),eye:camera.position.clone(),zoom:camera.zoom}
      }

    }
    // Highbury is east of the projected borough centre. Measure the centre
    // as well as the span, otherwise the western edge falls off a phone.
    const overviewTarget=new THREE.Vector3()
    let previousZoom=camera.zoom
    const orbitTarget=new THREE.Vector3()
    let orbitBearing:number|undefined,orbitRadius=0
    let overviewTools:MapLabelBox|undefined
    const landscapeTools:MapLabelBox[]=[]
    const measureTools=()=>{
      const tools=host.parentElement?.querySelector('.map-toolbar')?.getBoundingClientRect()
      const bounds=host.getBoundingClientRect()
      landscapeTools.length=0
      if(width>=500 && width>height && height<540){
        const rows='.app-header,.layer-controls,.traffic-cameras,.map-toolbar,.map-bottom-actions,.map-footer__left,.mini-tennis-footer,.map-courts__trigger'
        host.parentElement?.querySelectorAll(rows).forEach(el=>{
          const b=el.getBoundingClientRect()
          if(b.width && b.height)landscapeTools.push({left:b.left-bounds.left,right:b.right-bounds.left,top:b.top-bounds.top,bottom:b.bottom-bounds.top})
        })
      }
      overviewTools=tools&&width<=760&&height>=540&&tools.width
        ? {left:tools.left-bounds.left,right:tools.right-bounds.left,top:tools.top-bounds.top,bottom:tools.bottom-bounds.top}
        : undefined
    }
    const boroughFitZoom=()=>{
      const center=world.anchors.get('highbury-fields')!,preview=camera.clone()
      preview.position.copy(center).add(CAMERA_OFFSET);preview.lookAt(center);preview.zoom=1;preview.updateProjectionMatrix();preview.updateMatrixWorld()
      const points=boroughGeography.boundary.map(([x,z])=>new THREE.Vector3(x,0,z).project(preview))
      const spanX=(Math.max(...points.map(p=>p.x))-Math.min(...points.map(p=>p.x)))*width/2
      const spanY=(Math.max(...points.map(p=>p.y))-Math.min(...points.map(p=>p.y)))*height/2
      const boroughZoom=Math.min(width*.92/spanX,height*.92/spanY)
      const pins=Array.from(world.anchors.values(),point=>point.clone().project(preview))
      const reachX=Math.max(...pins.map(p=>Math.abs(p.x)))*width/2
      const reachY=Math.max(...pins.map(p=>Math.abs(p.y)))*height/2
      // Allow for the pin, header and extra row of controls on phones. On short
      // screens stop before neighbouring targets pile up and leave the rest to pan.
      const pinZoom=Math.min((width/2-28)/reachX,(height/2-(width<=760?232:128))/reachY)
      let zoom=THREE.MathUtils.clamp(pinZoom,boroughZoom*.7,boroughZoom)
      let x=(Math.max(...points.map(p=>p.x))+Math.min(...points.map(p=>p.x)))/2
      let y=(Math.max(...points.map(p=>p.y))+Math.min(...points.map(p=>p.y)))/2
      const north=Math.max(...pins.map(p=>p.y))
      // Leave room for the layers above Coolhurst and the horizontal
      // toolbar below Barbican on short portrait screens.
      if(width<=760 && height>=540 && height<=660){
        const span=(north-Math.min(...pins.map(p=>p.y)))*height/2
        zoom=Math.min(zoom,Math.max(boroughZoom*.56,(height-367)/span))
      }
      // Leave the directory and zoom controls outside the fitted boundary.
      // Convert their asymmetric margins back to the unit-zoom projection.
      const inset=host.parentElement?.classList.contains('panel-open')?directoryRight:0
      if(inset){
        const tools=84
        zoom=Math.min(zoom,Math.max(.1,(width-inset-tools)*.94/spanX))
        x-=(inset-tools)/(width*zoom)
      }
      if(height>=540)y=Math.max(y,north-(1-2*(width<=760?232:128)/height)/zoom)
      // The extra row of phone controls can push the fitted courts below
      // centre. Keep their midpoint as the pivot through a full rotation.
      const middle=(north+Math.min(...pins.map(p=>p.y)))/2
      // Measure on the ground once. Recomputing at each tilt would
      // move the pivot when turning back at a different pitch.
      orbitRadius=width<=760 && height>=540 ? Math.max(0,y-middle)*preview.top*CAMERA_OFFSET.length()/CAMERA_OFFSET.y : 0
      raycaster.setFromCamera(new THREE.Vector2(x,y),preview)
      raycaster.ray.intersectPlane(ground,overviewTarget)
      overviewTarget.y=0
      return zoom
    }
    const quality = createAdaptiveResolution(1000 / 60, runtimeRef.current.viewSettings.preset)
    let resolutionDirty = false
    const applyResolution = () => {
      const ratio = scenePixelRatio(width, height, window.devicePixelRatio || 1, quality.scale)
      renderer.setPixelRatio(ratio)
      renderer.setSize(width, height)
      composer.setPixelRatio(ratio); composer.setSize(width, height)
      const multisampled = beauty.resize(width * ratio, height * ratio, quality.stats.preset !== 'battery')
      antialias.enabled = !multisampled && ratio < 1.75
      antialias.uniforms.resolution.value.set(1 / (width * ratio), 1 / (height * ratio))
      resizeLensFinish(lens.uniforms, width, height, ratio)
      resolutionDirty = false
      quality.pause()
    }
    const fitHomeToHub = () => {
      measureTools()
      if(width>760){
        // Opening the directory at full extent must not cover the western
        // pins. Leave an independently panned or tilted view untouched.
        if(homeView && !journey && !game && !followedRoute && !runtimeRef.current.activeVisitId &&
            camera.zoom===controls.minZoom && controls.target.distanceToSquared(overviewTarget)<1e-8 &&
            camera.position.clone().sub(controls.target).distanceToSquared(homeView.eye.clone().sub(homeView.target))<1e-8){
          const offset=camera.position.clone().sub(controls.target)
          controls.minZoom=boroughFitZoom()
          controls.target.copy(overviewTarget)
          camera.position.copy(overviewTarget).add(offset)
          previousZoom=camera.zoom=controls.minZoom
          camera.updateProjectionMatrix()
          controls.update()
          frame()
        }else if(atHome())controls.minZoom=boroughFitZoom()
        return
      }
      if(height<560 || game || journey || followedRoute || runtimeRef.current.activeVisitId) return
      if(host.parentElement?.querySelector('.directory-panel.has-detail')) return
      if((window.visualViewport?.scale??1)<=1.01 && atHome()) reset()
    }
    const resize = () => {
      const wasMobile = width <= 760
      const changed=width!==host.clientWidth||height!==host.clientHeight
      if(changed){stationLabelWidths.clear();siteLabelWidths.clear()}
      width = host.clientWidth; height = host.clientHeight
      if(changed)orbitBearing=undefined
      measureTools()
      if (!width || !height) return
      // Cache the desktop sheet edge here to avoid reading layout during a pan.
      const directory = host.parentElement?.querySelector<HTMLElement>('.directory-panel')
      directoryRight = directory && window.matchMedia('(min-width:761px)').matches
        ? directory.offsetLeft + directory.offsetWidth : 0
      const aspect = width / height
      const halfHeight = mapViewHeight(width) / 2
      camera.left = -halfHeight * aspect
      camera.right = halfHeight * aspect
      camera.top = halfHeight
      camera.bottom = -halfHeight
      camera.updateProjectionMatrix()
      controls.minZoom=boroughFitZoom()
      previousZoom=camera.zoom
      applyResolution()
      // The app follows the visible area, so a browser pinch-zoom looks like a resize.
      // Neither that nor a window change may take the camera away from where someone is looking.
      const pinched=(window.visualViewport?.scale??1)>1.01
      if(changed&&game){miniView(game.view);return}
      if(changed&&runtimeRef.current.activeVisitId&&!pinched)visitCourt(runtimeRef.current.activeVisitId,true)
      else if(wasMobile!==(width<=760)&&!pinched&&atHome())reset()
      frame()
    }
    const fitPinLabel = (element: HTMLElement, x: number, y: number) => {
      // The label starts 26px from the anchor. Leave another 8px at the edge.
      const inset = host.parentElement?.classList.contains('panel-open') ? directoryRight : 0
      const left = x - inset - 34, right = width - x - 34
      const faceLeft = right < 245 && left > right
      element.toggleAttribute('data-label-left', faceLeft)
      // The keyboard label opens upwards by default. Allow for a second
      // toolbar row above the pin on short phones.
      const underTools=landscapeTools.some(b=>b.bottom<height/2 && y<b.bottom+64)
      element.toggleAttribute('data-label-below', y < LABEL_CLEAR_TOP || underTools)
      element.style.setProperty('--pin-space', `${Math.floor(THREE.MathUtils.clamp(faceLeft ? left : right, 1, 245))}px`)
      // Short free-time chips keep their usual side until they run out of room.
      // On the smallest overview, placing Highbury's time towards
      // the centre can cover the next pin. Use the free outside edge.
      const outside=width<=360 && x>width/2 && right>=70 && camera.zoom<=.48
      element.toggleAttribute('data-tight-left', outside || (left < 110 && right > left))
      element.toggleAttribute('data-tight-right', !outside && right < 110 && left > right)
    }
    const project = (point: THREE.Vector3, element: HTMLElement | undefined | null, enabled = true, lift = 0, top = 32, bottom = 40) => {
      if (!element) return
      projection.copy(point).project(camera)
      const x = (projection.x * .5 + .5) * width
      const y = (-projection.y * .5 + .5) * height - lift
      const visible = enabled && projection.z > -1 && projection.z < 1 && x > 12 && x < width - 12 && y > top && y < height - bottom
      element.style.display = visible ? '' : 'none'
      if (visible) {
        element.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`
        if (element.classList.contains('town-pin--camera') || element.classList.contains('town-pin--shop')) fitPinLabel(element,x,y)
        if(element===placeRef.current){element.style.setProperty('--label-x',`${x}px`);element.style.setProperty('--label-width',`${width}px`)}
        return {x,y}
      }
    }
    let hoverId:number|undefined, outlineId:number|undefined
    let corners:ReturnType<typeof miniCourtCorners>=[]
    const projectOutline=()=>{
      const outline=courtOutlineRef.current
      if(!outline)return
      const {activeVisitId,activeCourtId}=runtimeRef.current
      const id=!game&&!journey&&camera.zoom>=2.2?(hoverId??(activeVisitId?activeCourtId:undefined)):undefined
      if(id!==outlineId){
        outlineId=id
        const court=id===undefined?undefined:boroughCourts.find(c=>c.id===id)
        corners=court?miniCourtCorners(court):[]
        if(!court)outline.removeAttribute('points')
      }
      if(!corners.length)return
      // Start once the flight has landed. The polygon belongs to the picked
      // view, so zoom, hover and pausing the world never restart its fade.
      if(arrivingCourt!==undefined&&id===arrivingCourt&&id===activeCourtId){
        outline.classList.add('court-arrival')
        arrivingCourt=undefined
      }
      const points=corners.map(({x,z})=>{
        projection.set(x,.016,z).project(camera)
        return ((1+projection.x)*width/2).toFixed(1)+','+((1-projection.y)*height/2).toFixed(1)
      }).join(' ')
      if(points!==outline.getAttribute('points'))outline.setAttribute('points',points)
    }
    let lightClock = new Date()
    let previousVan=world.vanPosition.clone()
    const frame = () => {
      if(runtimeRef.current.selectedServiceId==='sweet-spot-stringer'&&runtimeRef.current.followVan&&!journey&&!game){const delta=world.vanPosition.clone().sub(previousVan);camera.position.add(delta);controls.target.add(delta);}
      previousVan.copy(world.vanPosition)
      if (destroyed || !onScreen || runtimeRef.current.suspended) return
      // Resize and data updates can request a frame outside the animation loop.
      if (document.hidden) { needsFrame = true; return }
      if(previousZoom!==camera.zoom){
        if(homeView&&!journey&&!game&&!runtimeRef.current.activeVisitId&&!followedRoute)
          zoomToBorough(camera,controls.target,previousZoom,controls.minZoom,homeView,overviewTarget)
        previousZoom=camera.zoom
      }
      if(orbitRadius && camera.zoom===controls.minZoom && !journey && !game && !runtimeRef.current.activeVisitId && !followedRoute &&
          controls.target.distanceToSquared(orbitBearing===undefined?overviewTarget:orbitTarget)<1e-8){
        const bearing=controls.getAzimuthalAngle()
        if(orbitBearing!==undefined && bearing!==orbitBearing)orbitBorough(camera,controls.target,orbitBearing,bearing,orbitRadius)
        orbitTarget.copy(controls.target)
        orbitBearing=bearing
      }else orbitBearing=undefined
      if (quality.setPreset(runtimeRef.current.viewSettings.preset)) applyResolution()
      applyViewFocus(lens.uniforms, runtimeRef.current.viewSettings.sharp)
      weatherWorld.setKind(runtimeRef.current.weather)
      weatherWorld.setView(camera,camera.zoom,weatherClearance,controls.target)
      world.setRain(runtimeRef.current.weather==='rain')
      fitBoroughHaze(haze,camera,controls.target)
      updateSceneLight(sunlight, ambient, controls.target, 425, runtimeRef.current.lightingTime === null ? lightClock : new Date(runtimeRef.current.lightingTime), runtimeRef.current.night, runtimeRef.current.weather, runtimeRef.current.naturalTime || runtimeRef.current.lightingTime !== null);
      // Keep neighbouring samples close enough to avoid bands on long winter shadows.
      sunlight.shadow.radius=Math.min(2.25,sunlight.shadow.radius)
      if(!fitShadows(sunlight,camera)){
        const span=Math.max(32,520/Math.sqrt(camera.zoom))
        sunlight.shadow.camera.left=-span;sunlight.shadow.camera.right=span;sunlight.shadow.camera.top=span;sunlight.shadow.camera.bottom=-span;sunlight.shadow.camera.updateProjectionMatrix()
      }
      occlusion.blendIntensity=runtimeRef.current.night?.16:.44
      applySceneGrade(renderer,lens.uniforms,runtimeRef.current.night)
      renderer.shadowMap.needsUpdate=true
      world.updateView(camera,camera.zoom,controls.target,width,journey?undefined:game?.view.pitch.court.id)
      const mapMessage=world.status.failed?'Street detail unavailable':''
      setMapStatus(previous=>previous===mapMessage?previous:mapMessage)
      composer.render()
      if(game&&!journey)game.view.reveal()
      const runtime = runtimeRef.current
      projectOutline()
      // Map view numbers follow the picker order and leave court taps to the canvas.
      viewSpace.length=0
      for(const {position,label} of viewRefs.current.values()){
        const point=project(position,label,!journey&&!game&&camera.zoom>=2.2)
        if(!point)continue
        if(viewSpace.some(p=>Math.hypot(point.x-p.x,point.y-p.y)<22))label.style.display='none'
        else viewSpace.push(point)
      }
      pinSpace.length=0
      overviewCentres.length=0
      const showSiteNames=camera.zoom>=1.4
      if(runtime.locatedPlace){
        const place=runtime.locatedPlace
        const moving=place.wildlife&&world.lifeMarker()
        const point=moving?marker.copy(moving):geoPosition(place.lat,place.lng)
        project(point.setY(destinationLabelHeight(place)),placeRef.current,true,8)
      }
      const labelBottom=width<=760&&height>=540&&height<=660?134:LABEL_CLEAR_BOTTOM
      const inset=host.parentElement?.classList.contains('panel-open')?directoryRight:0
      for (const place of BOROUGH_NEIGHBOURS) {
        const label=neighbourRefs.current.get(place.name)
        // Let the long City label clear the southern tip at borough scale.
        // Offset along map south so the spacing follows a rotated view.
        const south=place.name==='City of London' ? 28*(camera.top-camera.bottom)/(height*camera.zoom) : 0
        const point=project(new THREE.Vector3(place.x,0,place.z+south),label,camera.zoom<NEIGHBOUR_LABEL_MAX_ZOOM,0,LABEL_CLEAR_TOP,labelBottom)
        if(label&&point){
          if(point.x<inset-36){label.style.display='none';continue}
          label.style.setProperty('--west',`${inset+8-point.x}px`)
          label.style.setProperty('--east',`${width-point.x-8}px`)
        }
      }
      host.toggleAttribute('data-far',!showSiteNames)
      sitePoints.length=0
      for (const site of otherCourtPins) {
        const pin=siteRefs.current.get(site.id)
        const visible=runtime.showOtherCourts&&site.id!==runtime.activeVisitId&&(site.courts.length>=3||camera.zoom>=2.2||!!parkGuide(site.id))
        const point=project(new THREE.Vector3(site.x,.15,site.z),pin,!!visible,0,LABEL_CLEAR_TOP,LABEL_CLEAR_BOTTOM)
        if(!point||!pin)continue
        const {x,y}=point
        if(!showSiteNames){
          sitePoints.push({x,y,labelWidth:0,pin})
          continue
        }
        let span=siteLabelWidths.get(site.id)
        if(!span){
          span=pin.querySelector<HTMLElement>('.court-site__label')?.offsetWidth??0
          if(span)siteLabelWidths.set(site.id,span)
        }
        sitePoints.push({x,y,labelWidth:span,pin})
      }
      const tools=inset?undefined:overviewTools
      const landscape=!inset && !showSiteNames && landscapeTools.length>0
      host.toggleAttribute('data-compact-overview',landscape)
      for(const site of sitePoints){
        const {pin}=site
        if(!showSiteNames){
          const spot=landscape?landscapeMarker(site,width,height,landscapeTools,sitePoints):
            tools?overviewDotPosition(site,sitePoints,tools):site
          pin.toggleAttribute('data-tether',spot!==site)
          if(spot!==site){
            pin.style.setProperty('--court-dx',`${site.x-spot.x}px`)
            pin.style.setProperty('--court-dy',`${site.y-spot.y}px`)
            pin.style.setProperty('--court-length',`${Math.hypot(site.x-spot.x,site.y-spot.y)}px`)
            pin.style.setProperty('--court-angle',`${Math.atan2(site.y-spot.y,site.x-spot.x)}rad`)
            site.x=spot.x
            site.y=spot.y
          }
          // Measure the label and touch space from the displayed dot.
          pin.toggleAttribute('data-label-left',site.x-inset>width-site.x)
          pin.style.setProperty('--site-room',`${Math.floor(Math.max(width-site.x,site.x-inset)-19)}px`)
        }
        if(runtime.showTransit)pinSpace.push({left:site.x-11,right:site.x+11,top:site.y-14,bottom:site.y+14})
      }
      const sideTools=tools&&tools.bottom-tools.top>tools.right-tools.left?tools:undefined
      for (const venue of venues) {
        const pin=markerRefs.current.get(venue.id)
        const point=project(world.anchors.get(venue.id)!,pin,runtime.visibleIds.includes(venue.id)&&venue.id!==runtime.activeVisitId,3)
        if(!point||!pin)continue
        const time=landscape && !!pin.querySelector('.town-pin__free')
        const spot=landscape && landscapeMarker({x:point.x,y:point.y-22},width,height,landscapeTools,sitePoints,overviewCentres,time)
        const {shift,lift}=spot?{shift:spot.x-point.x,lift:point.y-22-spot.y}:
          showSiteNames?{shift:0,lift:0}:overviewPinShift(width,point.x,point.y,sitePoints,overviewCentres,sideTools)
        const x=point.x+shift,y=point.y-lift
        // The label and next-free time travel with the number, away from the anchor.
        fitPinLabel(pin,x,y)
        if(spot){
          for(const other of overviewCentres)if(other.chip && coversTime(spot.x,spot.y,other.chip)){
            other.pin.toggleAttribute('data-time-crowded',true)
            other.chip=undefined
          }
        }
        if(!showSiteNames)overviewCentres.push({x,y:y-22,pin,chip:spot?spot.chip:undefined})
        pin.toggleAttribute('data-offset',!!(shift||lift))
        if(shift||lift){
          pin.style.setProperty('--pin-shift',shift.toFixed(1))
          pin.style.setProperty('--pin-lift',lift.toFixed(1))
          // From the displaced centre back to the original court, even
          // when the number sits level with its court in landscape.
          pin.style.setProperty('--pin-length',`${Math.hypot(shift,22+lift)}px`)
          pin.style.setProperty('--pin-angle',`${Math.atan2(22+lift,-shift)}rad`)
        }
        if(time && spot){
          pin.toggleAttribute('data-time-crowded',!spot.chip)
          if(spot.chip){
            pin.toggleAttribute('data-tight-left',spot.chip.left>x)
            pin.toggleAttribute('data-tight-right',spot.chip.right<x)
          }
        }
        if (runtime.showTransit||showSiteNames) {
          // Include the next-free chip on whichever side the pin actually uses.
          const chip=pin.querySelector('.town-pin__free') ? 104 : 0
          const left=pin.hasAttribute('data-tight-right') || (phoneLayout.matches && !pin.hasAttribute('data-tight-left'))
          pinSpace.push({left:x-24-(left?chip:0),right:x+29+(left?0:chip),top:y-48,bottom:y+4})
        }
      }
      if(!showSiteNames){
        for(const dot of sitePoints)dot.pin.style.setProperty('--touch-trim',dotTouchInsets(dot,sitePoints))
      }else if(sitePoints.length){
        const layout=courtLabelLayout(width,inset,pinSpace,sitePoints)
        sitePoints.forEach(({pin},i)=>{
          const {left,shift,box}=layout[i]
          pin.toggleAttribute('data-label-left',left)
          pin.toggleAttribute('data-crowded',!box)
          pin.style.setProperty('--site-shift',`${shift}px`)
          if(box&&runtime.showTransit)pinSpace.push(box)
        })
      }
      stationPoints.length=0
      for (const station of stationOrder) {
        const element=stationRefs.current.get(station.name)
        // The selected destination card already names this station.
        const selected=runtime.locatedPlace?.name===station.name&&!runtime.locatedPlace.wildlife
        const point=project(station.position,element,runtime.showTransit&&!selected,0,LABEL_CLEAR_TOP,LABEL_CLEAR_BOTTOM)
        if(!point||!element)continue
        const label=element.lastElementChild as HTMLElement
        let labelWidth=stationLabelWidths.get(station.name)
        if(labelWidth===undefined){
          // Measure once per viewport size, rather than reading layout while panning.
          labelWidth=label.offsetWidth
          if(labelWidth)stationLabelWidths.set(station.name,labelWidth)
        }
        stationPoints.push({...point,labelWidth,element})
      }
      if (stationPoints.length) {
        const layout=stationLabelLayout(width,pinSpace,stationPoints)
        stationPoints.forEach(({element},i)=>{
          element.style.visibility=layout[i]==='hidden'?'hidden':''
          element.classList.toggle('town-station--left',layout[i]==='left')
          element.classList.toggle('town-station--symbol',layout[i]==='symbol')
        })
      }
      for (const camera of runtime.cameras) project(geoPosition(camera.lat,camera.lng).setY(.15),cameraRefs.current.get(camera.id),runtime.showCameras,3)
      project(world.vanPosition.clone().setY(.3),vanRef.current,runtime.showShops&&runtime.visibleIds.includes('sweet-spot-stringer'))
      const ride=world.busRideStatus()
      if(ride&&world.busPosition(ride.id,followedPosition))project(followedPosition.clone().setY(.65),busPinRef.current,!!followedRoute&&runtime.showBuses&&ride.progress<1)
      for(const service of mappedServices){
        const height=service.id==='wigmore-sports' ? (phoneLayout.matches ? .43 : .65)
          : service.id==='all-things-tennis-regents' ? .36 : .3
        project(geoPosition(service.lat,service.lng).setY(height),shopRefs.current.get(service.id),runtime.showShops&&runtime.visibleIds.includes(service.id))
      }

    }
    const engine: SceneHandle = { camera, controls, world, scene, sunlight, ambient, renderer, reset, resize, fitHomeToHub, frame, focus, travel, cancelTravel, followRoute, visitCourt, miniView }
    engineRef.current = engine
    // Reuse the manual retry path. Only the current view needs its missing cells.
    const reconnect = () => {
      if (!world.status.failed) return
      world.retry()
      frame()
    }
    window.addEventListener('online', reconnect)
    // Dev-only handle for pinned-camera render comparisons; stripped from production builds.
    if (import.meta.env.DEV) Object.assign(window, { __town: { engine, runtime: runtimeRef, composer, quality } })
    resize()
    if(runtimeRef.current.activeVisitId)visitCourt(runtimeRef.current.activeVisitId,true)
    else reset()
    const tick = (time: number) => {
      if (destroyed) return
      animation = requestAnimationFrame(tick)
      if (document.hidden || !onScreen || runtimeRef.current.suspended) { quality.pause(); return }
      if(journey){
        const progress=Math.min(1,Math.max(0,time-journey.start)/journey.duration)
        const eased=progress*progress*progress*(progress*(progress*6-15)+10)
        camera.position.lerpVectors(journey.fromPosition,journey.toPosition,eased)
        controls.target.lerpVectors(journey.fromTarget,journey.toTarget,eased)
        camera.zoom=flightZoom(journey.fromZoom,journey.toZoom,journey.cruise,eased)
        camera.updateProjectionMatrix();needsFrame=true
        if(progress===1){journey=null;world.endFlight()}
      }
      // Let a flight finish before restoring the normal cap. An immediate
      // reset can also finish before React clears the visit on the next frame.
      if(!journey&&!game)restoreMapLimits()
      // Panning stops at the surveyed map, so nobody can drift off into empty ground.
      const heldX=THREE.MathUtils.clamp(controls.target.x,westernLimit(controls.target.z),boroughBounds.maxX)-controls.target.x
      const heldZ=THREE.MathUtils.clamp(controls.target.z,boroughBounds.minZ,boroughBounds.maxZ)-controls.target.z
      if(heldX||heldZ){controls.target.x+=heldX;controls.target.z+=heldZ;camera.position.x+=heldX;camera.position.z+=heldZ;needsFrame=true}
      controls.update()
      if(!needsFrame&&!journey&&!followedRoute&&time-lastDraw<IDLE_FRAME_MS){quality.pause();return}
      weatherWorld.setKind(runtimeRef.current.weather)
      weatherWorld.animate(time / 1000, runtimeRef.current.activityRunning, weatherWind(runtimeRef.current.weather,runtimeRef.current.windMph))
      world.setWind(weatherWind(runtimeRef.current.weather,runtimeRef.current.windMph))
      if (runtimeRef.current.activityRunning) lightClock = new Date()
      // The parent defaults to paused for reduced motion; an explicit Run is respected.
      const animateTrain = runtimeRef.current.trainRunning
      world.animate(time / 1000, animateTrain, runtimeRef.current.activityRunning, runtimeRef.current.showBuses&&runtimeRef.current.activityRunning)
      if(followedRoute&&!journey){
        if(!runtimeRef.current.showBuses)cancelTravel()
        else if(world.busPosition(followedRoute,followedPosition)){
          // Follow the same vehicle without rebuilding its camera or drawing twice.
          if(!insideSource(followedPosition)){cancelTravel()}
          else {
            followedDelta.subVectors(followedPosition,followedPrevious)
            camera.position.add(followedDelta);controls.target.add(followedDelta)
            followedPrevious.copy(followedPosition)
            needsFrame=true
            const ride=world.busRideStatus()
            if(ride&&time-lastRideUpdate>250){setBusRide(ride);lastRideUpdate=time}
            if(ride?.progress===1){
              // Finish at the nearest court, while the bus remains on its road.
              visitCourt(ride.destinationId)
              setBusRide(ride)
            }
          }
        }
      }
      // OrbitControls reports damping changes. A still map needs no GPU redraws.
      if (needsFrame || animateTrain || runtimeRef.current.activityRunning) {
        // Resizing clears the canvas: do it immediately before the next draw.
        if (resolutionDirty) applyResolution()
        const started = performance.now(), cameraMoved = needsFrame||!!journey||!!followedRoute
        frame(); needsFrame = false; lastDraw = time
        // Only a moving camera says anything about pace: idle frames are capped on purpose.
        if (!cameraMoved) quality.pause()
        else if (quality.sample(time, performance.now() - started)) { resolutionDirty = true; needsFrame = true }
      } else quality.pause()
    }
    animation = requestAnimationFrame(tick)
    const observer = new ResizeObserver(() => { hideCourtHover();resize() })
    observer.observe(host)
    const visibility = new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; if (onScreen) frame() })
    visibility.observe(host)
    const start = () => {hideCourtHover();cancelTravel();setMoving(true)}
    const end = () => setMoving(false)
    const cameraChanged = () => { hideCourtHover();needsFrame = true }
    const motionChanged = () => { controls.enableDamping = !game && !reducedMotion.matches }
    controls.addEventListener('start', start)
    controls.addEventListener('end', end)
    controls.addEventListener('change', cameraChanged)
    reducedMotion.addEventListener('change', motionChanged)
    const keydown = (event: KeyboardEvent) => {
      if(game)return
      hideCourtHover()
      const step = 18 / camera.zoom
      const direction = new THREE.Vector3()
      camera.getWorldDirection(direction)
      direction.y = 0; direction.normalize()
      const right = new THREE.Vector3().crossVectors(direction, new THREE.Vector3(0, 1, 0))
      let vector: THREE.Vector3 | null = null
      if (event.key === 'ArrowUp') vector = direction.multiplyScalar(step)
      if (event.key === 'ArrowDown') vector = direction.multiplyScalar(-step)
      if (event.key === 'ArrowLeft') vector = right.multiplyScalar(-step)
      if (event.key === 'ArrowRight') vector = right.multiplyScalar(step)
      if (vector) { event.preventDefault(); camera.position.add(vector); controls.target.add(vector); controls.update() }
      if (event.key === '+' || event.key === '=') { event.preventDefault(); camera.zoom = Math.min(controls.maxZoom, camera.zoom * 1.2); camera.updateProjectionMatrix() }
      if (event.key === '-') { event.preventDefault(); camera.zoom = Math.max(controls.minZoom, camera.zoom / 1.2); camera.updateProjectionMatrix() }
      if (event.key === 'Home') { event.preventDefault(); if(runtimeRef.current.activeVisitId&&runtimeRef.current.onReset)runtimeRef.current.onReset();else reset() }
      frame()
    }
    const detachOrbitGesture=attachMapOrbitGesture(renderer.domElement,(yaw,pitch)=>{cancelTravel();orbitMapCamera(camera,controls.target,controls.minPolarAngle,controls.maxPolarAngle,yaw,pitch);controls.update();frame();});
    renderer.domElement.addEventListener('keydown', keydown)
    const app=host.parentElement
    const wheelOverlay=(event:WheelEvent)=>{
      const target=event.target as Element|null
      if(!target)return
      // OrbitControls skips preventDefault mid-gesture, which would let a pinch zoom the page.
      if(target===renderer.domElement){if(event.ctrlKey)event.preventDefault();return}
      if(!wheelBelongsToMap(target,event.ctrlKey))return
      event.preventDefault()
      renderer.domElement.dispatchEvent(new WheelEvent('wheel',event))
    }
    app?.addEventListener('wheel',wheelOverlay,{capture:true,passive:false})
    // Any court you can see can be opened. Only a tap counts: a drag is the map moving.
    const courtAt=courtPicker(venues)
    const courtUnder=(event:MouseEvent)=>{
      const box=renderer.domElement.getBoundingClientRect()
      raycaster.setFromCamera(new THREE.Vector2((event.clientX-box.left)/box.width*2-1,1-(event.clientY-box.top)/box.height*2),camera)
      const point=new THREE.Vector3()
      return raycaster.ray.intersectPlane(ground,point)?courtAt(point.x,point.z):null
    }
    let press:{x:number;y:number;time:number;id:number}|null=null
    const pointerDown=(event:PointerEvent)=>{press=press||event.button!==0?null:{x:event.clientX,y:event.clientY,time:performance.now(),id:event.pointerId}}
    const pointerUp=(event:PointerEvent)=>{
      const start=press;press=null
      if(!start||start.id!==event.pointerId||Math.hypot(event.clientX-start.x,event.clientY-start.y)>6||performance.now()-start.time>500)return
      const court=courtUnder(event)
      if(court)runtimeRef.current.onVisitSite?.(court.id,court.courtId)
    }
    // The tag carries the name while hovering, so the court's own label steps aside.
    let coveredLabel:HTMLElement|null=null
    const coverLabel=(label:HTMLElement|null)=>{if(label===coveredLabel)return;coveredLabel?.classList.remove('court-site--covered');label?.classList.add('court-site--covered');coveredLabel=label}
    const hideCourtHover=()=>{
      if(hoverId!==undefined){hoverId=undefined;projectOutline()}
      host.classList.remove('town-map--over-court')
      coverLabel(null)
      if(courtHoverRef.current)courtHoverRef.current.style.display='none'
    }
    const pointerCancel=()=>{press=null;hideCourtHover()}
    const pointerMove=(event:PointerEvent)=>{
      if(event.pointerType!=='mouse')return
      const court=event.buttons?null:courtUnder(event),tip=courtHoverRef.current,name=courtHoverNameRef.current
      if(!court||!tip||!name){hideCourtHover();return}
      if(hoverId!==court.courtId){hoverId=court.courtId;projectOutline()}
      host.classList.add('town-map--over-court')
      coverLabel(siteRefs.current.get(court.id)??null)
      const {activeVisitId,activeCourtId}=runtimeRef.current
      const playingHere=activeVisitId===court.id&&(activeCourtId===undefined||activeCourtId===court.courtId)
      const action=playingHere?'Play mini tennis':'Watch a rally'
      if(courtHoverAction.current&&courtHoverAction.current.textContent!==action)courtHoverAction.current.textContent=action
      const label=court.view?court.name+' · View '+court.view:court.name
      if(name.textContent!==label){
        name.textContent=label
        const park=parkGuide(court.id)
        const operator=park?.operator??(bookableVenues.some(v=>v.id===court.id)?'Better':null)
        if(courtHoverOperator.current)courtHoverOperator.current.textContent=operator?'Booking via '+operator+(park?.release?' · Daily release at '+park.release.time:''):''
      }
      const box=host.getBoundingClientRect()
      tip.style.display='flex'
      tip.style.maxWidth=''
      let tipBox=tip.getBoundingClientRect()
      // Keep the hint off the players and ball when there is room above the court.
      const pitch=courtOutlineRef.current?.getBoundingClientRect()
      const aboveCourt=pitch&&pitch.width>0&&pitch.top-box.top>LABEL_CLEAR_TOP+tipBox.height+12
      const left=()=>aboveCourt?pitch.left-box.left+(pitch.width-tipBox.width)/2:event.clientX-box.left+14
      const anchorY=(aboveCourt?pitch.top:event.clientY)-box.top
      let x=Math.max(12,Math.min(left(),box.width-tipBox.width-12))
      const placeY=()=>{const above=anchorY-tipBox.height-12;return Math.max(12,Math.min(above>=12?above:anchorY+14,box.height-tipBox.height-12))}
      let y=placeY()
      const toolbar=app?.querySelector('.map-toolbar')?.getBoundingClientRect()
      if(toolbar&&x+tipBox.width>toolbar.left-box.left-12&&x<toolbar.right-box.left&&y+tipBox.height>toolbar.top-box.top&&y<toolbar.bottom-box.top){
        // Leave the quality/zoom controls clear, wrapping the hint when needed.
        tip.style.maxWidth=`${Math.max(1,toolbar.left-box.left-24)}px`
        tipBox=tip.getBoundingClientRect();x=Math.max(12,Math.min(left(),toolbar.left-box.left-tipBox.width-12));y=placeY()
      }
      tip.style.transform=`translate3d(${x}px,${y}px,0)`
    }
    renderer.domElement.addEventListener('pointerdown',pointerDown)
    renderer.domElement.addEventListener('pointerup',pointerUp)
    renderer.domElement.addEventListener('pointercancel',pointerCancel)
    renderer.domElement.addEventListener('pointermove',pointerMove)
    renderer.domElement.addEventListener('pointerleave',hideCourtHover)
    const doubleClick = (event: MouseEvent) => { event.preventDefault(); if(courtUnder(event))return; if(runtimeRef.current.activeVisitId&&runtimeRef.current.onReset)runtimeRef.current.onReset();else reset() }
    renderer.domElement.addEventListener('dblclick', doubleClick)
    const contextLost = (event: Event) => { event.preventDefault(); setFailed(true) }
    renderer.domElement.addEventListener('webglcontextlost', contextLost)
    setReady(true)
    world.ready.then(()=>{if(!destroyed)runtimeRef.current.onReady?.(true)})
    return () => {
      destroyed = true
      cancelAnimationFrame(animation)
      window.removeEventListener('online', reconnect)
      observer.disconnect()
      visibility.disconnect()
      controls.removeEventListener('start', start)
      controls.removeEventListener('end', end)
      controls.removeEventListener('change', cameraChanged)
      reducedMotion.removeEventListener('change', motionChanged)
      detachOrbitGesture()
      app?.removeEventListener('wheel',wheelOverlay,{capture:true})
      controls.dispose()
      renderer.domElement.removeEventListener('keydown', keydown)
      renderer.domElement.removeEventListener('dblclick', doubleClick)
      renderer.domElement.removeEventListener('pointerdown',pointerDown)
      renderer.domElement.removeEventListener('pointerup',pointerUp)
      renderer.domElement.removeEventListener('pointercancel',pointerCancel)
      renderer.domElement.removeEventListener('pointermove',pointerMove)
      renderer.domElement.removeEventListener('pointerleave',hideCourtHover)
      renderer.domElement.removeEventListener('webglcontextlost', contextLost)
      beauty.dispose();occlusion.dispose();output.dispose();antialias.dispose();lens.dispose();composer.dispose()
      // These two shader materials are not released by Three's GTAOPass.dispose().
      occlusion.gtaoMaterial.dispose();occlusion.blendMaterial.dispose()
      weatherWorld.dispose()
      world.dispose()
      disposeEnvironment()
      sunlight.shadow.map?.dispose()
      renderer.dispose()
      renderer.domElement.remove()
      engineRef.current = null
    }
    // The venue dataset is static; changes recreate the scene cleanly.
  }, [venues, retryingMap])

  useEffect(() => { engineRef.current?.frame() }, [viewSettings, suspended])
  useEffect(() => { engineRef.current?.reset() }, [ready])
  useEffect(() => { if(ready) engineRef.current?.fitHomeToHub() }, [hubOpen])

  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    engine.world.setNight(night)
    engine.scene.environmentIntensity=night?.07:.28
    engine.scene.background = new THREE.Color(night ? '#253940' : DAY_BACKGROUND)
    engine.scene.fog?.color.set(night ? '#324e60' : '#bacdd2')
    engine.sunlight.color.set(night ? '#b7cde4' : '#fff0dc')
    engine.sunlight.intensity = night ? .8 : 2.8
    engine.ambient.intensity = night ? .95 : .88
    engine.ambient.color.set(night ? '#a9bfda' : '#f7f2e9')
    engine.ambient.groundColor.set(night ? '#263d44' : '#59634f')
    engine.frame()
  }, [night, lightingTime, naturalTime, ready])

  useEffect(()=>{const matches=(p:{name:string;lat:number;lng:number})=>!!locatedPlace&&!locatedPlace.wildlife&&p.name===locatedPlace.name&&Math.abs(p.lat-locatedPlace.lat)<1e-6&&Math.abs(p.lng-locatedPlace.lng)<1e-6;const park=boroughAmenities.parks.find(matches),place=places.find(matches),target=park??place;engineRef.current?.world.setDestination(target?geoPosition(target.lat,target.lng):null,!!park||place?.kind==='park');},[locatedPlace,ready])

  // End a deselected bus tour once; unrelated layer/feed updates must not
  // cancel a Places camera journey.
  useEffect(() => {if(!busRouteId)engineRef.current?.cancelTravel()},[busRouteId])

  useEffect(() => {
    engineRef.current?.world.setTransit(true)
    engineRef.current?.world.setBuses(showBuses)
    engineRef.current?.world.setTrains(showTrains)
    engineRef.current?.world.setBusRoute(busRouteId)
    engineRef.current?.frame()
  }, [locatedPlace, showTransit, showBuses, showTrains, busRouteId, showShops, showCameras, cameras, visibleIds, weather, windMph, ready])

  useEffect(() => {
    if (!selectedId) return
    const engine = engineRef.current
    const venue = venues.find((item) => item.id === selectedId)
    if (!engine || !venue) return
    // Frame the court group in the open part of the map, even when its pin
    // was already visible at the edge of the directory.
    if (hostRef.current?.closest('.hub-section-courts.panel-open') && (hostRef.current.clientWidth>760 || hostRef.current.clientHeight>=560)) {
      engine.visitCourt(venue.id)
      return
    }
    const point = engine.world.anchors.get(venue.id)??geoPosition(venue.lat, venue.lng)
    engine.focus(point)
    engine.frame()
  }, [selectedId, venues, ready])

  // Court pins describe; they don't promise a link. Once a court is selected its card is
  // already open, so the label is just the name (plus Better's free time when known).
  const pinSubline = (id: string) => {
    if (playCounts) return `${playCounts[id]??0} ${coachingPins?(playCounts[id]===1?'coaching option':'coaches & programmes'):playCounts[id]===1?'way to play together':'ways to play together'}`
    if (proposal?.id===id) return `Proposed ${freeLabel(proposal.start)} · Still to book`
    const free = nextFree?.[id]
    if (free) return `${free.courts} ${free.courts===1?'court':'courts'} listed for ${freeLabel(free.start)} · Better`
    return selectedId === id ? null : 'View court details'
  }

  return (
    <div className={`town-map${night ? ' town-map--night' : ''}${moving ? ' town-map--moving' : ''}`} ref={hostRef}>
      {failed && <div className="town-map__fallback" role="status"><strong>The miniature map couldn’t start.</strong><span>You can still discover every court and open booking links in the directory.</span></div>}
      {busRide&&<section className="bus-tour" aria-label="Bus tour">
        <div className="bus-tour__heading"><Icon name="bus" size={21}/><strong>Route {busRide.id} · {busRide.progress===1?'Courts in view':'On the way'}</strong><CloseButton label="End bus tour" onClick={()=>engineRef.current?.cancelTravel()}/></div>
        <p>{venues.find(v=>v.id===busRide.destinationId)?.name}</p>
        <progress aria-label="Bus tour progress" max={1} value={busRide.progress}/>
        <small>{busRide.progress===1?`The bus stays on the road, about ${busRide.walkMetres} m from the court (straight-line estimate).`:!activityRunning?'Tour paused · use Play world to continue.':'Follow the coloured road line to the courts.'} Illustrative tour.</small>
        <div className="bus-tour__actions"><button onClick={()=>engineRef.current?.followRoute(busRide.id)}>Replay tour</button><button onClick={()=>{engineRef.current?.cancelTravel();onSelect(busRide.destinationId)}}>Court details <Icon name="arrow" size={14}/></button></div>
      </section>}
      {busRide&&<div ref={busPinRef} className="bus-tour-marker" aria-hidden="true" style={{display:'none'}}><span><Icon name="bus" size={14}/> {busRide.id}</span></div>}
      {BOROUGH_NEIGHBOURS.map(place=><div className="borough-neighbour" aria-hidden="true" key={place.name} ref={element=>{if(element)neighbourRefs.current.set(place.name,element);else neighbourRefs.current.delete(place.name)}} style={{display:'none'}}><span>{place.name}</span></div>)}
      <svg className="court-outline" aria-hidden="true"><polygon key={activeVisitId?activeCourtId:undefined} ref={courtOutlineRef}/></svg>
      {visitViews?.map(({id,x,z},i)=><span className="court-view-number" key={id} aria-hidden="true" style={{display:'none'}}
        ref={label=>{
          if(label)viewRefs.current.set(id,{position:new THREE.Vector3(x,.03,z),label})
          else viewRefs.current.delete(id)
        }}>{i+1}</span>)}
      <div className="court-hover" ref={courtHoverRef} aria-hidden="true" style={{display:'none'}}>
        <b ref={courtHoverNameRef}/>
        <small><Icon name="play" size={12}/><strong ref={courtHoverAction}>Watch a rally</strong><span ref={courtHoverOperator}/></small>
      </div>
      <div className="town-map__labels" aria-label="Courts on the map">
        {venues.map((venue, index) => (
          <button
            className={`town-pin${playCounts?' town-pin--play':''}${selectedId === venue.id ? ' town-pin--selected' : ''}`}
            type="button"
            key={venue.id}
            ref={(element) => { if (element) markerRefs.current.set(venue.id, element); else markerRefs.current.delete(venue.id) }}
            style={{ display: 'none' }}
            onClick={() => onSelect(venue.id)}
            aria-label={playCounts?`${venue.name}. ${playCounts[venue.id]??0} ${coachingPins?(playCounts[venue.id]===1?'coaching option':'coaches & programmes'):playCounts[venue.id]===1?'way to play together':'ways to play together'}`:`${index + 1}. ${venue.name}.${favourites?.includes(venue.id)?' Saved court.':''}${proposal?.id===venue.id?` Proposed ${freeLabel(proposal.start)}, still to book.`:nextFree?.[venue.id]?` Next listed start ${freeLabel(nextFree[venue.id].start)}.`:''} ${pinWeather?.[venue.id]?('Area forecast '+pinWeather[venue.id]+'. '):''}View court details`}
            aria-pressed={selectedId === venue.id}
          >
            <span className="town-pin__number">{playCounts?<Icon name={coachingPins?'ball':'people'} size={18}/>:index + 1}</span>{playCounts&&<span className="town-pin__count" aria-hidden="true">{playCounts[venue.id]??0}</span>}
            {favourites?.includes(venue.id)&&<span aria-hidden="true" className="town-pin__saved">★</span>}
            {!playCounts&&(proposal?.id===venue.id
              ? <span className="town-pin__free town-pin__proposal" aria-hidden="true"><Icon name="calendar" size={12}/> {freeLabel(proposal.start)}</span>
              : nextFree?.[venue.id]&&<span className="town-pin__free" aria-hidden="true"><Icon name="clock" size={12}/> {freeLabel(nextFree[venue.id].start)}</span>)}
            <span className="town-pin__label">{venue.name}{pinSubline(venue.id)&&<span>{pinSubline(venue.id)}</span>}
              {pinWeather?.[venue.id]&&<span className="pin-outlook"><Icon name="cloud" size={13}/> {pinWeather[venue.id]} · Open-Meteo</span>}
            </span>
          </button>
        ))}

        {cameras.map(camera => <button className={`town-pin town-pin--camera${camera.available===false?' town-pin--camera-offline':''}${selectedCameraId === camera.id ? ' town-pin--selected' : ''}`} key={camera.id} ref={element => { if (element) cameraRefs.current.set(camera.id,element); else cameraRefs.current.delete(camera.id) }} style={{display:'none'}} aria-label={`${camera.name}. Show TfL traffic camera. ${cameraAvailability(camera)}`} aria-pressed={selectedCameraId === camera.id} onClick={() => onSelectCamera?.(camera)}><span className="town-pin__number"><Icon name="camera" size={17}/></span><span className="town-pin__label">{camera.name}<span>TfL · {cameraAvailability(camera)} · refreshed still</span></span></button>)}
        {otherCourtPins.map(site=>{
          const park=parkGuide(site.id)
          return <button className="court-site" data-park={park?'':undefined} key={site.id} ref={element=>{if(element)siteRefs.current.set(site.id,element);else siteRefs.current.delete(site.id)}} style={{display:'none'}} aria-label={`${site.name}, ${site.courts.length} tennis ${site.courts.length===1?'court':'courts'}${site.note?`. ${site.note}`:''}. Watch a rally${park?' and explore bookings':''}${park?.release?`. Daily release at ${park.release.time} London time`:''}`} onClick={()=>onVisitSite?.(site.id)}><span className="court-site__dot" aria-hidden="true"/><span className="court-site__label" aria-hidden="true">{site.name}<small>{site.courts.length}{park&&<Icon name="calendar" size={12}/>}{site.note?` · ${site.note}`:''}</small>
            {park?.release&&<span className="court-site__time">Daily release · {park.release.time}</span>}
          </span></button>
        })}
        {locatedPlace&&<div className={`map-destination${locatedPlace.wildlife?' map-destination--wildlife':''}`} ref={placeRef} style={{display:'none'}}><span><Icon name="pin" size={13}/><span role="status">{locatedPlace.name}</span><button type="button" className="map-destination__dismiss" onClick={onClearPlace} aria-label="Clear map selection" title="Clear map selection"><Icon name="close" size={14}/></button></span></div>}
        {STATIONS.map(({name,network}) => (
          <div className={`town-station town-station--${network}${majorStation(name) ? ' town-station--major' : ''}`} key={name} ref={(element) => { if (element) stationRefs.current.set(name, element); else stationRefs.current.delete(name) }} style={{ display: 'none' }}>
            <StationSymbol network={network}/><span hidden={!showTransit}>{name}</span>
          </div>
        ))}
        <button className="town-pin town-pin--shop" ref={vanRef} style={{display:'none'}} aria-label="Sweet Spot Stringer van. Follow the miniature" onClick={()=>{onSelectService('sweet-spot-stringer');const e=engineRef.current;if(e)e.travel(e.world.vanPosition.clone(),55);}}><span className="town-pin__number"><Icon name="van" size={19}/></span><span className="town-pin__label">Sweet Spot Stringer<span>Follow the miniature van</span></span></button>
        {mappedServices.map(service=><button className={`town-pin town-pin--shop${selectedServiceId===service.id?' town-pin--selected':''}`} key={service.id} ref={element=>{if(element)shopRefs.current.set(service.id,element);else shopRefs.current.delete(service.id)}} style={{display:'none'}} aria-label={`${service.name}. Show gear details`} onClick={()=>onSelectService(service.id)}><span className="town-pin__number"><Icon name="bag" size={16}/></span><span className="town-pin__label">{service.name}</span></button>)}
      </div>
      {mapStatus&&<div className="map-stream-status" role="status"><span>{mapStatus}<small>Base map still available</small></span><button onClick={()=>{engineRef.current?.world.retry();engineRef.current?.frame()}}>Retry</button></div>}
      <div className="town-map__vignette" aria-hidden="true" />
    </div>
  )
})

export default TownMap
