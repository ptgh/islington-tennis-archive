import {boroughAmenities, notedParks} from '../data/boroughAmenities.ts';
import {places} from '../data/places.ts';
import {mapStations} from '../data/transit.ts';

export type PlaceGroup = 'landmarks' | 'parks' | 'stops' | 'stations';
type Destination = {
  group: PlaceGroup;
  name: string;
  label?: string;
  detail: string;
  lat: number;
  lng: number;
  zoom: number;
  url?: string;
};

export function normalisePlace(text: string) {
  return text.toLowerCase().replace(/[’']/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
}

// Keep illustrated scenes separate from the index of real destinations.
export const streetScenes = [
  ['jogger', 'Joggers', 'Footpaths', 'person', 'runners running'],
  ['dog', 'Dog walkers', 'Park paths', 'paw', 'dogs walking puppy puppies'],
  ['pram', 'Pram walks', 'Park paths', 'pram', 'prams buggies pushchairs strollers'],
  ['scooter', 'Scooters', 'On footpaths', 'scooter', 'kick scooter children kids'],
  ['picnic', 'Picnic blankets', 'Open lawns', 'tree', 'picnics'],
  ['reader', 'Readers', 'On benches', 'bookmark', 'reading books benches'],
  ['cycle', 'Cyclists', 'Local streets', 'cycle', 'bikes bicycles cycling'],
  ['courier', 'Couriers', 'Delivery riders', 'bag', 'deliveries parcels delivery riders'],
  ['boat', 'Narrowboats', 'On the water', 'boat', 'canal narrow boats'],
  ['emergency', 'Emergency vehicles', 'Miniature fleet', 'van', 'ambulance fire engine police'],
  ['fox', 'Foxes', 'After dark', 'moon', 'night'],
  ['train', 'Overground', 'Near Canonbury', 'train', 'trains'],
] as const;
export type SceneKind = typeof streetScenes[number][0];

export function searchStreetLife(query:string) {
  const text = normalisePlace(query);
  if (text.length < 3) return [];
  const words = text.split(' ');
  return streetScenes.filter(([kind,label,,,aliases]) => {
    const terms = normalisePlace([kind,label,aliases,'street life'].join(' '));
    return words.every(word => terms.includes(word));
  });
}

function indexPlace({name, label = name, lat, lng, detail, group, zoom, url}: Destination) {
  const title = normalisePlace(name);
  return {name, label, lat, lng, detail, group, zoom, url, title, terms: title + ' ' + normalisePlace(detail)};
}

// Prepare the text index on first opening Places, outside the map startup path.
function makeIndex() {
  const landmarks = places.filter(p => p.kind !== 'park').map(p =>
    indexPlace({...p, group:'landmarks', detail:'Landmark', zoom:p.zoom ?? 30, url:p.sourceUrl}));
  const park = (p: typeof boroughAmenities.parks[number]) =>
    indexPlace({...p, group:'parks', detail:'formerName' in p ? `Formerly ${p.formerName} · Nearby` :
      p.area === 'Nearby' ? 'Green space · Nearby' : 'Green space', zoom:24});
  const parks = boroughAmenities.parks.map(park);
  const stations = mapStations.map(s => indexPlace({...s, group:'stations', detail:s.lines, zoom:18}));
  const stops = boroughAmenities.busStops.map(s => indexPlace({
    ...s, group:'stops', label:s.name, name:s.letter ? s.name + ' · Stop ' + s.letter : s.name,
    detail:['Bus stop', s.letter, s.area === 'Nearby' ? '· Nearby' : ''].filter(Boolean).join(' '), zoom:40,
  }));
  return {landmarks, parks, stations, stops, featured:notedParks.map(park), all:[...landmarks, ...parks, ...stations, ...stops]};
}

let index: ReturnType<typeof makeIndex> | undefined;
export function searchPlaces(query: string, group?: PlaceGroup, featured = false) {
  index ??= makeIndex();
  const records = index[group ?? 'all'];
  const text = normalisePlace(query);
  const term = group === 'stations' ? text.replace(/ (?:tube |underground )?station$/, '') : text;
  if (!term) return group === 'parks' && featured ? index.featured : records;
  if (group === 'stations' && term.endsWith(' line')) {
    // A named line is a service, so "Northern line" excludes Great Northern.
    const line = term.slice(0, -5);
    return records.filter(p => p.detail.split('·').some(service =>
      normalisePlace(service).replace(/ (line|overground)$/, '') === line));
  }
  const words = term.split(' ');
  // Keep source order within each rank, with exact names ahead of adjacent stops.
  const rank = (title: string) => title === term ? 0 : title.startsWith(term) ? 1 : title.includes(term) ? 2 : 3;
  return records.filter(p => words.every(word => p.terms.includes(word)))
    .sort((a,b) => rank(a.title) - rank(b.title));
}
