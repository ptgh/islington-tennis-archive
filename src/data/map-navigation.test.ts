import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { clubCourtEye,clubOverviewEye,courtLabelLayout,dotTouchInsets,landscapeMarker,overviewDotPosition,overviewPinShift,orbitBorough,orbitMapCamera,flightPlan,flightZoom,stationLabelLayout,wheelBelongsToMap,zoomClubOverview,zoomToBorough } from '../scene/mapNavigation.ts';
import { supportsBusTour } from './busRoutes.ts';

test('the borough overview eases away from Highbury and leaves a manual pan or orbit alone',()=>{
 const camera=new THREE.OrthographicCamera(),target=new THREE.Vector3(107,0,-28);
 const home={target:target.clone(),eye:target.clone().add(new THREE.Vector3(275,480,475))};
 const borough=new THREE.Vector3(51,0,-4);
 camera.position.copy(home.eye);
 const zoom=(value:number)=>{
   const previous=camera.zoom;
   camera.zoom=value;
   zoomToBorough(camera,target,previous,.4,home,borough);
 };
 zoom(.65);
 assert.ok(target.x>51&&target.x<107);
 zoom(.4);
 assert.ok(target.distanceTo(borough)<1e-8);
 zoom(1);
 assert.ok(target.distanceTo(home.target)<1e-8);
 assert.ok(camera.position.distanceTo(home.eye)<1e-8);
 camera.position.z+=2;
 zoom(.4);
 assert.ok(target.distanceTo(home.target)<1e-8);
 zoom(1);
 camera.position.copy(home.eye);
 target.x+=1;camera.position.x+=1;
 const panned=target.clone();
 zoom(.4);
 assert.deepEqual(target,panned);
});

test('a full phone orbit keeps the fitted borough below the top row without drifting',()=>{
  const camera=new THREE.OrthographicCamera(-160,160,284,-284,1,2000)
  const target=new THREE.Vector3()
  camera.position.set(0,480,548)
  camera.lookAt(target)
  camera.updateMatrixWorld()
  const pivot=new THREE.Vector3(0,0,48*camera.position.length()/480)
  const initial=pivot.clone().project(camera)
  const step=Math.PI/32
  for(let i=0;i<64;i++){
    orbitMapCamera(camera,target,.2,1.4,step,0)
    orbitBorough(camera,target,i*step,(i+1)*step,pivot.z)
    camera.updateMatrixWorld()
    assert.ok(pivot.clone().project(camera).distanceTo(initial)<1e-8)
  }
  assert.ok(target.length()<1e-8)
  // Turn back at a different tilt, then restore the original tilt.
  orbitMapCamera(camera,target,.2,1.4,Math.PI,.24)
  orbitBorough(camera,target,0,Math.PI,pivot.z)
  orbitMapCamera(camera,target,.2,1.4,-Math.PI,-.24)
  orbitBorough(camera,target,Math.PI,0,pivot.z)
  assert.ok(target.length()<1e-8)
  assert.ok(camera.position.distanceTo(new THREE.Vector3(0,480,548))<1e-8)
})

test('landscape court markers clear both control rows when the nearest gap is full',()=>{
  const bars=[
    {left:12,right:556,top:8,bottom:60},
    {left:143,right:454,top:70,bottom:118},
    {left:310,right:551,top:196,bottom:240},
    {left:309,right:549,top:250,bottom:300},
  ]
  const dots=[{x:400,y:114},{x:391,y:132},{x:421,y:212}]
  for(const [i,p] of dots.entries())dots[i]=landscapeMarker(p,568,320,bars,dots)
  assert.deepEqual(dots[1],{x:391,y:132})
  assert.ok(dots.every(p=>p.y>=130 && p.y<=184))
  const placed=[{x:262,y:150},{x:335,y:140},{x:211,y:140},{x:366,y:176},{x:294,y:176}]
  const anchor={x:310,y:91}
  const pin=landscapeMarker(anchor,568,320,bars,dots,placed)
  assert.equal(anchor.y,91)
  assert.ok(pin.y>=139 && (pin.x<=289 || pin.y<=175))
  assert.ok(placed.every(p=>Math.hypot(p.x-pin.x,p.y-pin.y)>=35))
  assert.ok(dots.every(p=>Math.max(Math.abs(p.x-pin.x),Math.abs(p.y-pin.y))>=24))
})

test('a landscape time stays level with its court and clears adjacent dots and pins',()=>{
  const row={left:143,right:454,top:70,bottom:118}
  const anchor={x:314,y:139},dot={x:379,y:137},neighbour={x:277,y:139}
  const spot=landscapeMarker(anchor,568,320,[row],[dot],[neighbour],true)
  assert.ok(spot.chip && spot.chip.left>spot.x)
  assert.equal((spot.chip.top+spot.chip.bottom)/2,spot.y)
  assert.ok(spot.chip.top>dot.y+8)
  const crowded=landscapeMarker(anchor,568,320,[row,{left:344,right:568,top:64,bottom:320}],[dot],[neighbour],true)
  assert.equal(crowded.chip,undefined)
  assert.equal(crowded.x,anchor.x)
  const gap=[{left:0,right:568,top:0,bottom:115},{left:0,right:568,top:164,bottom:320},
    {left:0,right:310,top:0,bottom:320},{left:362,right:568,top:0,bottom:320}]
  const placed={x:290,y:139,chip:{left:314,right:410,top:128,bottom:150}}
  const next=landscapeMarker({x:318,y:133},568,320,gap,[],[placed])
  assert.ok(next.x>=331 && next.x<=341,'keep a pin operable even in the only remaining gap')
})

test('overview numbers clear the zoom controls, court dots and square button corners',()=>{
  const tools={left:328,right:372,top:455,bottom:699}
  const dot={x:338,y:556}
  const {shift,lift}=overviewPinShift(390,349,583,[dot],[],tools)
  assert.ok(349+shift+22<=tools.left)
  assert.ok(Math.max(Math.abs(349+shift-dot.x),Math.abs(561-lift-dot.y))>22)
  assert.deepEqual(overviewPinShift(390,349,430,[],[],tools),{shift:0,lift:0})
  const next=overviewPinShift(390,150,400,[],[{x:171,y:400}],tools)
  assert.ok(Math.max(Math.abs(21-next.shift),Math.abs(22+next.lift))>=24)
})

test('the Barbican overview pin clears the Golden Lane dot without pushing the number off screen',()=>{
  for(const [width,x,y,dx,dy] of [[390,114,597,15,-17],[320,116,430,8,-8],[1296,528,670,22,-26]]){
    for(const side of [1,-1]){
      const dot={x:x+side*dx,y:y+dy}
      const {shift}=overviewPinShift(width,x,y,[dot])
      assert.ok(Math.abs(x+shift-dot.x)>=30)
      assert.ok(Math.abs(shift)<=24)
      assert.deepEqual(overviewPinShift(width,x,y,[]),{shift:0,lift:0})
      assert.deepEqual(overviewPinShift(width,x,y,[{...dot,y:y+27}]),{shift:0,lift:0})
      assert.deepEqual(overviewPinShift(width,x,y,[{...dot,x:x+38}]),{shift:0,lift:0})
    }
  }
  assert.ok(overviewPinShift(390,24,500,[{x:38,y:484}]).shift>=-2)
  assert.ok(overviewPinShift(390,366,500,[{x:353,y:484}]).shift<=2)
})

test('the Barbican number arcs over Golden Lane instead of flipping sides at alignment',()=>{
  let previous=0
  for(let dx=-32;dx<=32;dx++){
    const {shift,lift}=overviewPinShift(390,180,600,[{x:180-dx,y:580}])
    assert.ok(Math.abs(shift-previous)<=3)
    assert.ok(Math.max(Math.abs(dx+shift),Math.abs(2+lift))>22)
    previous=shift
  }
})

test('a blocked escape at the edge or in a cluster keeps the other centres tappable',()=>{
  for(const [width,x,y,dots,placed] of [
    [390,368,314,[{x:348,y:293}],[]],
    [320,228,405,[{x:227,y:417},{x:268,y:399}],[{x:192,y:383}]],
    [320,136,237,[{x:135,y:224},{x:138,y:228},{x:123,y:226},{x:182,y:226}],[]],
  ] as const){
    const {shift,lift}=overviewPinShift(width,x,y+22,dots,placed)
    assert.ok(x+shift>=22 && x+shift<=width-22)
    for(const other of [...dots,...placed])
      assert.ok(Math.max(Math.abs(x+shift-other.x),Math.abs(y-lift-other.y))>22)
  }
})

test('overview dots clear either phone toolbar without stacking on a neighbouring court',()=>{
  const row={left:70,right:308,top:446,bottom:490}
  const regents={x:159,y:452}
  const above=overviewDotPosition(regents,[regents],row)
  assert.equal(above.x,regents.x)
  assert.ok(above.y<=row.top-12)
  const column={left:328,right:372,top:455,bottom:699}
  const dots=[{x:312,y:574},{x:347,y:589},{x:334,y:587}]
  const anchors=dots.map(p=>({...p}))
  for(const [i,dot] of dots.entries())dots[i]=overviewDotPosition(dot,dots,column)
  assert.deepEqual(dots[0],anchors[0])
  for(const [i,dot] of dots.entries()){
    assert.equal(dot.y,anchors[i].y)
    assert.ok(dot.x<=column.left-12)
    for(const other of dots)if(other!==dot)assert.ok(Math.hypot(dot.x-other.x,dot.y-other.y)>=14)
  }
  assert.deepEqual(overviewDotPosition({x:350,y:260},dots,column),{x:350,y:260})
})

test('crowded overview dots share the gap and retain the outer side of each touch target',()=>{
  const waterlow={x:106,y:236},channing={x:113,y:238},far={x:200,y:345};
  const sites=[waterlow,channing,far];
  assert.equal(dotTouchInsets(waterlow,sites),'-12px 2.5px -12px -12px');
  assert.equal(dotTouchInsets(channing,sites),'-12px -12px -12px 2.5px');
  assert.equal(dotTouchInsets(far,sites),'');
})

test('close court names clear the other dot and stagger when the edge blocks a side',()=>{
 const waterlow={x:296,y:365,labelWidth:116},channing={x:346,y:380,labelWidth:178}
 const pair=courtLabelLayout(1376,0,[],[waterlow,channing])
 assert.deepEqual(pair.map(p=>[p.left,p.shift]),[[true,0],[false,0]])
 assert.ok(pair.every(p=>p.box))
 const [hill,school]=courtLabelLayout(390,0,[],[{x:39,y:547,labelWidth:122},{x:95,y:556,labelWidth:209}])
 assert.ok(hill.box&&school.box&&hill.box.bottom<=school.box.top)
 assert.equal(hill.left,false)
})

test('a crowded court keeps its dot and restores the name once clear of the directory and pins',()=>{
 const site={x:545,y:200,labelWidth:160}
 const pin={left:617,right:723,top:164,bottom:242}
 assert.equal(courtLabelLayout(900,420,[pin],[site])[0].box,null)
 assert.equal(courtLabelLayout(900,0,[pin],[site])[0].left,true)
 const clear=courtLabelLayout(900,420,[],[site])[0]
 assert.ok(clear.box&&clear.box.left>site.x)
 assert.equal(clear.shift,0)
})

test('station names yield to court pins, neighbouring signs and the viewport edge',()=>{
 const stop=(x:number,y=80)=>({x,y,labelWidth:72})
 const pin={left:144,right:240,top:60,bottom:100}
 assert.deepEqual(stationLabelLayout(390,[pin],[stop(120),stop(206),stop(278)]),['left','hidden','right'])
 assert.deepEqual(stationLabelLayout(390,[],[stop(50),stop(110),stop(115)]),['symbol','right','hidden'])
 assert.deepEqual(stationLabelLayout(390,[],[stop(346),stop(346,150)]),['left','left'])
 assert.deepEqual(stationLabelLayout(390,[],[stop(50),stop(205),stop(350)]),['right','right','symbol'])
 assert.deepEqual(stationLabelLayout(390,[],[stop(110)]),['right'],'zooming in leaves room to restore a name')
})

test('map orbit preserves geographic focus, distance and zoom and clamps tilt',()=>{
 const camera=new THREE.OrthographicCamera(-10,10,10,-10,1,1000),target=new THREE.Vector3(35,0,-62);
 camera.position.copy(target).add(new THREE.Vector3(20,40,50));camera.zoom=3;
 const distance=camera.position.distanceTo(target),original=target.clone();
 orbitMapCamera(camera,target,.2,1.2,.5,10);
 const orbit=new THREE.Spherical().setFromVector3(camera.position.clone().sub(target));
 assert.ok(Math.abs(orbit.phi-1.2)<1e-10);
 assert.ok(Math.abs(camera.position.distanceTo(target)-distance)<1e-10);
 assert.deepEqual(target,original);assert.equal(camera.zoom,3);
 orbitMapCamera(camera,target,.2,1.2,0,-10);
 assert.ok(Math.abs(new THREE.Spherical().setFromVector3(camera.position.clone().sub(target)).phi-.2)<1e-10);
 orbitMapCamera(camera,target,.2,1.2,'north',0);
 const north=new THREE.Spherical().setFromVector3(camera.position.clone().sub(target));
 assert.ok(Math.abs(north.theta)<1e-10&&Math.abs(north.phi-.2)<1e-10);
 assert.ok(Math.abs(north.radius-distance)<1e-10);
 assert.deepEqual(target,original);assert.equal(camera.zoom,3);
});

test('club overview zoom centres the show court above the roof and backs out along the same path',()=>{
 const camera=new THREE.OrthographicCamera(),target=new THREE.Vector3(),court=new THREE.Vector3(18,0,28);
 camera.position.copy(clubOverviewEye);
 const zoom=(scale:number)=>{
   const previous=camera.zoom;camera.zoom=scale;
   zoomClubOverview(camera,target,previous,court);
 };
 zoom(2);
 const halfway=target.clone();
 assert.ok(halfway.x>0&&halfway.x<court.x);
 zoom(1.25**6);
 assert.deepEqual(target,court);
 assert.deepEqual(camera.position.clone().sub(target),clubCourtEye);
 zoom(2);assert.deepEqual(target,halfway);
 zoom(1);assert.deepEqual(target,new THREE.Vector3());assert.deepEqual(camera.position,clubOverviewEye);
 target.x=10;camera.position.x+=10;
 zoom(2);assert.equal(target.x,10,'pan keeps its own pivot');
 target.x=0;camera.position.copy(clubOverviewEye);camera.zoom=1;
 orbitMapCamera(camera,target,0,1.4,'north',0);
 const north=camera.position.clone();
 zoom(4);assert.deepEqual(camera.position,north,'manual orbit retains north');
});
test('tour actions are limited to routes with stored road geometry',()=>{
 for(const id of ['19','30','43','393'])assert.equal(supportsBusTour(id),true);
 for(const id of ['139','unknown','__proto__'])assert.equal(supportsBusTour(id),false);
});

test('short trips stay low, long trips rise to the overview, and the flight ends exactly on target',()=>{
 const near=flightPlan(30,6,8,672,.86),far=flightPlan(350,6,18,672,.86)
 assert.equal(near.cruise,null);assert.ok(far.cruise!==null&&far.cruise<=4.2)
 assert.ok(far.duration>near.duration&&near.duration>=1700&&far.duration<=2600)
 assert.ok(Math.abs(flightZoom(6,18,far.cruise,0)-6)<1e-9);assert.ok(Math.abs(flightZoom(6,18,far.cruise,1)-18)<1e-9)
 assert.ok(Math.abs(flightZoom(6,18,far.cruise,.5)-far.cruise!)<1e-9,'the midpoint is the cruising height')
 assert.ok(Math.abs(flightZoom(6,18,null,.5)-Math.sqrt(6*18))<1e-9,'zoom moves evenly in scale')
})

test('gestures over pins and floating buttons reach the map, while panels keep their own',()=>{
 const inside=(...selectors:string[])=>({closest:(query:string)=>selectors.some(s=>query.split(',').includes(s))||null})
 assert.equal(wheelBelongsToMap(inside('.town-map'),true),true,'a pinch on a court label zooms the map')
 assert.equal(wheelBelongsToMap(inside('.town-map'),false),true,'scrolling across a label keeps zooming')
 assert.equal(wheelBelongsToMap(inside('.pill'),true),true,'a pinch on a floating button zooms the map')
 assert.equal(wheelBelongsToMap(inside('.pill'),false),false,'a plain scroll on a button is left alone')
 assert.equal(wheelBelongsToMap(inside('.directory-panel','.pill'),true),false,'the hub keeps the browser pinch-zoom')
 assert.equal(wheelBelongsToMap(inside('dialog','.pill'),true),false)
})

