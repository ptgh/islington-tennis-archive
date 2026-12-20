import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {fitBoroughHaze} from '../scene/renderQuality.ts';
import {CLUB_UNITS_PER_MAP_UNIT,createClubStreetlights} from '../scene/streetLighting.ts';
import {createWeather,weatherZoom} from '../scene/createWeather.ts';
import {weatherWind,lightCycle} from '../scene/sceneAtmosphere.ts';
import {DEFAULT_VIEW_SETTINGS} from './viewQuality.ts';

test('Balanced is the default and forecast wind controls bounded tree sway',()=>{
 assert.equal(DEFAULT_VIEW_SETTINGS.preset,'balanced');
 assert.ok(weatherWind('rain',18)>weatherWind('rain',3));
 assert.ok(weatherWind('cloud',100)<=.34);
 assert.ok(weatherWind('rain',0)<weatherWind('clear'));
 const date=new Date('2026-06-21T12:00:00Z');
 assert.ok(lightCycle(date,false,'rain').direct<lightCycle(date,false,'clear').direct*.2,'rain lighting is predominantly diffuse');
});

test('clouds use owned soft density maps with shaded cores and transparent edges',()=>{
 const weather=createWeather(),clouds=weather.root.children[0];
 const sprite=clouds.children[0].children[0] as THREE.Sprite;
 assert.ok(sprite.isSprite);
 const map=(sprite.material as THREE.SpriteMaterial).map!;
 const data=map.image.data as Uint8Array,alpha=Array.from(data).filter((_,i)=>i%4===3);
 assert.ok(alpha.includes(0)&&alpha.some(a=>a>100)&&alpha.some(a=>a>0&&a<80));
 assert.ok(Math.max(...alpha)<180,'overlapping cloud cards retain a translucent core');
 for(let i=0;i<256;i++)for(const [x,y] of [[i,0],[i,255],[0,i],[255,i]])assert.equal(data[(y*256+x)*4+3],0,'all card borders fade to transparency');
 let disposed=0;map.addEventListener('dispose',()=>disposed++);weather.dispose();assert.equal(disposed,1);
});
test('cloud footprints stay fixed while rain animates and pausing freezes drops',()=>{
 const weather=createWeather();
 try{
  const clouds=weather.root.children[0];
  const footprints=clouds.children.map(c=>c.position.toArray());
  const rain=weather.root.children.find(c=>c instanceof THREE.LineSegments) as THREE.LineSegments;
  const before=Array.from(rain.geometry.attributes.position.array);
  weather.animate(1,true);
  const after=Array.from(rain.geometry.attributes.position.array);
  assert.notDeepEqual(after,before);
  assert.deepEqual(clouds.children.map(c=>c.position.toArray()),footprints);
  weather.animate(2,false);assert.deepEqual(Array.from(rain.geometry.attributes.position.array),after);
  weather.setKind('cloud');assert.equal(rain.visible,false);assert.equal(weather.root.visible,true);
  weather.setKind('clear');assert.equal(weather.root.visible,false);
 }finally{weather.dispose();}
});

test('wind steepens rain trajectories without moving their ground anchors',()=>{
 const weather=createWeather();
 try{
  const rain=weather.root.children.find(c=>c instanceof THREE.LineSegments) as THREE.LineSegments;
  const ripples=weather.root.children.find(c=>c instanceof THREE.InstancedMesh) as THREE.InstancedMesh;
  weather.animate(1,false,.02);
  const calm=Array.from(rain.geometry.attributes.position.array),anchors=Array.from(ripples.instanceMatrix.array);
  weather.animate(2,false,.3);
  const windy=Array.from(rain.geometry.attributes.position.array);
  assert.ok(Math.abs(windy[3]-windy[0])>Math.abs(calm[3]-calm[0])*3,'strong wind visibly slants each streak');
  assert.equal(windy[1],calm[1],'changing wind while paused does not advance falling drops');
  assert.deepEqual(Array.from(ripples.instanceMatrix.array),anchors,'ripples retain their ground contact points');
  assert.ok(windy.every(Number.isFinite));
  weather.animate(3,false,NaN);
  assert.ok(Array.from(rain.geometry.attributes.position.array).every(Number.isFinite));
 }finally{weather.dispose();}
});


test('soft cloud banks retain court clearance and close-up fading without moving their anchors',()=>{
 const weather=createWeather(),banks=weather.root.children[0],bank=banks.children[0]
 try{
  weather.setKind('cloud')
  const camera=new THREE.OrthographicCamera(-500,500,500,-500,.1,2000);camera.position.set(0,600,700);camera.lookAt(0,0,0);camera.updateMatrixWorld()
  const top=(bank.children[1] as THREE.Sprite).material as THREE.SpriteMaterial
  const before=bank.position.toArray()
  weather.setView(camera,1,[]);const open=top.opacity
  assert.ok(open>0&&open<=.38)
  weather.setView(camera,6,[]);assert.ok(top.opacity<open*.3,'nearby surfaces stay visible')
  const direction=new THREE.Vector3(0,0,-1).transformDirection(camera.matrixWorld),ground=bank.position.clone().addScaledVector(direction,-bank.position.y/direction.y)
  weather.setView(camera,1,[ground]);assert.ok(top.opacity<open*.2,'a court behind a bank clears the veil')
  assert.deepEqual(bank.position.toArray(),before)
 }finally{weather.dispose()}
})

test('club and borough cameras give equal weather density and haze over equal ground',()=>{
  const units=CLUB_UNITS_PER_MAP_UNIT;
  const club=new THREE.OrthographicCamera(-350,350,175,-175);
  const town=new THREE.OrthographicCamera(-420,420,210,-210);
  town.zoom=12;
  town.position.set(42,51,68);
  club.position.copy(town.position).multiplyScalar(units);
  assert.equal(weatherZoom(club,1440,units),town.zoom);
  const weather=createWeather(units);
  assert.equal(weather.root.scale.x,units);
  weather.dispose();
  const haze=new THREE.Fog(0), reference=new THREE.Fog(0);
  fitBoroughHaze(haze,club,new THREE.Vector3(),units);
  fitBoroughHaze(reference,town,new THREE.Vector3());
  assert.ok(Math.abs(haze.near-reference.near*units)<1e-6);
  assert.ok(Math.abs(haze.far-reference.far*units)<1e-6);
});

test('club lamps place the bulb and soft pool one metre along the swan neck',()=>{
  const lamps=createClubStreetlights([{x:4,z:3,heading:Math.PI/2}]);
  try {
    const matrix=new THREE.Matrix4();
    for(const mesh of [lamps.bulbs,lamps.pools]){
      mesh.getMatrixAt(0,matrix);
      const {x,y,z}=new THREE.Vector3().setFromMatrixPosition(matrix);
      assert.equal(x,5);assert.equal(z,3);
      assert.ok(Math.abs(y-(mesh===lamps.bulbs?4.9:.11))<1e-5);
    }
  } finally {
    for(const mesh of Object.values(lamps)){mesh.geometry.dispose();mesh.material.dispose();mesh.dispose()}
  }
});

test('rain reaches the frame at the numbered courts and Centre Court, including portrait',()=>{
  const units=CLUB_UNITS_PER_MAP_UNIT;
  const weather=createWeather(units);
  try {
    for(const [span,aspect,width] of [[158,1.6,1480],[48,1.6,1480],[303,.47,366],[92,.47,366]]){
      const half=span*aspect/2;
      const view=new THREE.OrthographicCamera(-half,half,span/2,-span/2,1,2500);
      view.position.set(345,775,425);
      view.lookAt(0,0,0);
      weather.setKind('rain');
      weather.setView(view,weatherZoom(view,width,units),[]);
      const p=new THREE.Vector3();
      let inFrame=0;
      for(const rain of weather.root.children){
        if(!(rain instanceof THREE.LineSegments)||!rain.visible||rain.material.opacity<.5)continue;
        const pos=rain.geometry.attributes.position;
        for(let i=0;i<pos.count;i+=2){
          p.fromBufferAttribute(pos,i).applyMatrix4(rain.matrixWorld).project(view);
          if(Math.abs(p.x)<1&&Math.abs(p.y)<1&&Math.abs(p.z)<1)inFrame++;
        }
      }
      assert.ok(inFrame>90,`Only ${inFrame} distinct streaks for a ${span} m view`);
    }
  } finally {weather.dispose()}
});

test('close weather is fixed to the same ground at both scales and survives pause, pan and mode changes',()=>{
 const town=createWeather(),club=createWeather(CLUB_UNITS_PER_MAP_UNIT);
 const camera=new THREE.OrthographicCamera(-42,42,21,-21);
 const units=CLUB_UNITS_PER_MAP_UNIT;
 const streaks=(root:THREE.Group)=>root.children.filter(o=>o instanceof THREE.LineSegments&&o.visible) as THREE.LineSegments[];
 try {
  const x=42,z=-32;
  for(const layer of [town,club])layer.animate(1,false,.3);
  town.setView(camera,65,[],{x,z});
  club.setView(camera,65,[],{x:x*units,z:z*units});
  assert.equal(streaks(town.root).length,1);
  const rain=streaks(town.root)[0];
  const positions=rain.geometry.attributes.position;
  const before=Array.from(positions.array);
  assert.deepEqual(Array.from(streaks(club.root)[0].geometry.attributes.position.array),before);
  assert.ok(positions.getY(1)-positions.getY(0)<.1,'court streaks stay below one metre');
  town.animate(2,false,.3);
  town.setView(camera,65,[],{x:x+.5,z});
  for(let i=0;i<positions.count;i+=2){
   assert.equal(positions.getY(i),before[3*i+1]);
   assert.ok(Math.abs(positions.getX(i)-(x+.5))<=6.01);
   assert.ok(positions.getX(i)===before[3*i]||Math.abs(Math.abs(positions.getX(i)-before[3*i])-12)<.001);
  }
  town.setKind('snow');
  town.setView(camera,65,[],{x,z});
  assert.equal(streaks(town.root).length,0);
  const flakes=town.root.children.filter(o=>o instanceof THREE.Points&&o.visible);
  assert.equal(flakes.length,1);
  town.setKind('cloud');
  town.setView(camera,65,[],{x,z});
  assert.equal(flakes[0].visible,false);
  town.setKind('rain');
  town.setView(camera,1,[],{x,z});
  assert.equal(streaks(town.root).length,1);
  assert.equal(rain.visible,false);
 } finally {town.dispose();club.dispose()}
});
