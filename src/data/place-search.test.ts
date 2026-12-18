import {test} from 'node:test';
import assert from 'node:assert/strict';
import {searchPlaces} from '../components/placeSearch.ts';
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
