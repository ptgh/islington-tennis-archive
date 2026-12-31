import {test} from 'node:test';
import assert from 'node:assert/strict';
import {searchPlaces, searchStreetLife} from '../components/placeSearch.ts';
import {boroughAmenities, notedParks} from './boroughAmenities.ts';
import {mapStations} from './transit.ts';
import {places} from './places.ts';

test('Places retains source destinations, scope and per-place camera zoom', () => {
  assert.equal(searchPlaces('').length, places.filter(p => p.kind !== 'park').length +
    boroughAmenities.parks.length + boroughAmenities.busStops.length + mapStations.length);
  assert.equal(searchPlaces('', 'parks', true).length, notedParks.length);
  assert.equal(searchPlaces('Highbury Fields')[0].zoom, 24);
  assert.equal(searchPlaces('Newton After Blake')[0].zoom, 55);
  const park = boroughAmenities.parks.find(p => !notedParks.includes(p))!;
  assert.ok(searchPlaces(park.name, 'parks', true).some(p => p.url === park.url));
});

test('Places prioritises exact names and matches stop letters, lines and common punctuation', () => {
  assert.equal(searchPlaces('angel')[0].group, 'stations');
  assert.equal(searchPlaces('  KINGs   cross station ')[0].name, 'King’s Cross station');
  assert.equal(searchPlaces('Highbury and Islington', 'stations')[0].name, 'Highbury & Islington');
  assert.ok(searchPlaces('Northern', 'stations').some(s => s.name === 'Angel'));
  const stop = boroughAmenities.busStops.find(s => s.letter)!;
  const matches = searchPlaces(stop.letter + ' ' + stop.name, 'stops');
  assert.ok(matches.some(p => p.url === stop.url && p.lat === stop.lat && p.lng === stop.lng && p.zoom === 40));
  assert.deepEqual(searchPlaces('no such street xyz'), []);
});

test('both names of Joe White Gardens resolve to the same park', () => {
  const matches=searchPlaces('Aske Gardens','parks');
  assert.equal(matches.length,1);
  assert.equal(matches[0].name,'Joe White Gardens');
  assert.deepEqual(matches,searchPlaces('Joe White Gardens','parks'));
});

test('station search recognises station suffixes and matches named lines to entire services', () => {
  assert.equal(searchPlaces('Highbury and Islington station','stations')[0].name,'Highbury & Islington');
  const northern = searchPlaces('Northern line','stations');
  assert.ok(northern.some(s => s.name === 'Angel'));
  assert.ok(!northern.some(s => s.name === 'Highbury & Islington'));
  assert.ok(searchPlaces('Elizabeth line','stations').some(s => s.name === 'Farringdon'));
  assert.ok(searchPlaces('Windrush line','stations').some(s => s.name === 'Canonbury'));
});

test('Street life is searchable without mixing miniatures into real place records', () => {
  assert.equal(searchStreetLife('Street life').length,12);
  assert.deepEqual(searchStreetLife('pushchair').map(row=>row[0]),['pram']);
  assert.deepEqual(searchStreetLife('kick scooter').map(row=>row[0]),['scooter']);
  assert.deepEqual(searchStreetLife('reading books').map(row=>row[0]),['reader']);
  assert.deepEqual(searchStreetLife('delivery riders').map(row=>row[0]),['courier']);
  for (const [query,kind] of [['running','jogger'],['dogs','dog'],['dog walkers','dog'],['picnics','picnic'],['BIKES','cycle'],['narrow-boat','boat'],['fire engine','emergency'],['fox','fox'],['train','train']]) {
    assert.deepEqual(searchStreetLife(query).map(row=>row[0]),[kind]);
  }
  assert.deepEqual(searchStreetLife('Highbury Fields'),[]);
  assert.deepEqual(searchStreetLife(''),[]);
});
