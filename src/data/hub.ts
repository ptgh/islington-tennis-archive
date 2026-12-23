import {centreCoaches, CENTRE_SOURCE, COACHES_CHECKED} from './centre.ts';
export type HubSection = 'courts' | 'play' | 'coaching' | 'gear' | 'buses';
export interface HubService {
  id:string; kind:'coaching'|'gear'; name:string; summary:string; area:string;
  description:string; note:string; url:string; actionLabel:string; venueId?:string;
  checked?:string; phone?:string; email?:string; registeredCoach?:boolean; restringing?:boolean; address?:string; lat?:number; lng?:number; sources:{label:string;url:string}[];
}
export const HUB_VERIFIED_DATE='21 September 2026';
export const hubServices:HubService[]=[
  {id:'karen-highbury',email:'tennis.coaching@hotmail.com',kind:'coaching',name:'Tennis Coaching with Karen',summary:'Adult & junior coaching',area:'Highbury Fields',venueId:'highbury-fields',description:'Supportive coaching for beginners, returning players and improvers at Highbury Fields, with Karen Dawson. Explore private lessons and group coaching.',note:'Enquire with the coach about the right level, current sessions and prices.',url:'https://clubspark.lta.org.uk/KarenDawsonCoaching',actionLabel:'Explore coaching',sources:[{label:'Karen Dawson — coaching',url:'https://clubspark.lta.org.uk/KarenDawsonCoaching'}]},
  {id:'better-courses',kind:'coaching',name:'Better tennis courses',summary:`${centreCoaches.length} coaches · Courses & social sessions`,area:'Islington Tennis Centre',venueId:'islington-tennis-centre',description:'Adult courses for beginner, intermediate and advanced players, plus junior tennis from tots to teens. Find the right level and check spaces with Better.',note:'Course registration is separate from casual court hire. Current timetables and availability are held by Better.',url:'https://www.better.org.uk/leisure-centre/london/islington/islingtontc/tennis',actionLabel:'View lessons & courses',sources:[{label:'Better — tennis courses',url:'https://www.better.org.uk/leisure-centre/london/islington/islingtontc/tennis'}]},
  {id:'james-wells',phone:centreCoaches.find(c=>c.name==='James Wells')?.phone,registeredCoach:true,kind:'coaching',name:'James Wells Tennis',summary:'Private lessons · All levels',area:'Islington Tennis Centre',venueId:'islington-tennis-centre',description:'Private lessons for juniors, adults and seniors on Islington Tennis Centre’s indoor and outdoor courts, from beginner to competitive level.',note:'Arrange lessons directly with the coach. Equipment lending for a first lesson is described on his website.',url:'https://jameswellstennis.com/',actionLabel:'Enquire about lessons',sources:[{label:'James Wells — private coaching',url:'https://jameswellstennis.com/'},{label:'Better — registered coaches',url:'https://www.better.org.uk/leisure-centre/london/islington/islingtontc/tennis'}]},
  {id:'tennis-for-all',email:'hello@tennisforall.org.uk',checked:'19 December 2026',kind:'coaching',name:'Tennis for All',summary:'Community coaching · Equipment provided',area:'Rosemary Gardens',venueId:'rosemary-gardens',description:'Year-round community coaching for adults and juniors at Rosemary Gardens, with equipment provided. Explore beginner-friendly lessons and the current programme.',note:'The programme includes free and low-cost activities, with different eligibility and booking rules. Check each session with the provider.',url:'https://clubspark.lta.org.uk/TennisforAll1',actionLabel:'Explore the programme',sources:[{label:'Tennis for All — official programme',url:'https://clubspark.lta.org.uk/TennisforAll1'}]},
  {id:'centre-racquet-hire',kind:'gear',name:'Racquet hire',area:'Islington Tennis Centre',
    address:'Islington Tennis Centre, Market Road, London N7 9PL',lat:51.5462388,lng:-0.1211113,
    summary:'£3.40 · Ask at reception',checked:'19 December 2026',
    description:'Hire a tennis racket for your court booking at Market Road. If you’re joining social doubles, ask about borrowing one. Balls are provided for those sessions.',
    note:'Check the current price and availability with the centre before travelling.',
    url:'https://www.better.org.uk/leisure-centre/london/islington/islingtontc/prices',actionLabel:'Check Better prices',
    sources:[{label:'Better — racquet hire',url:'https://www.better.org.uk/leisure-centre/london/islington/islingtontc/prices'},{label:'Better — social doubles',url:CENTRE_SOURCE}]},
  // OSM node 6220137924, just inside the north frontage on Wigmore Street.
  {id:'wigmore-sports',email:'sales@wigmoresports.co.uk',checked:'23 December 2026',kind:'gear',restringing:true,name:'Wigmore Sports',summary:'Racket specialists · Restringing & demos',area:'Marylebone · Outside Islington',address:'39 Wigmore Street, London W1U 1PD',lat:51.5162105,lng:-.1489161,description:'A specialist racket-sports shop with adult and junior tennis rackets, footwear, clothing and accessories. In-store services include restringing, regripping and racket customisation; ask the team about demo rackets.',note:'Check opening hours, demo terms and stringing turnaround directly before travelling. Map position is approximate.',url:'https://wigmoresports.co.uk/',actionLabel:'Visit shop website',sources:[{label:'Wigmore Sports — official shop & services',url:'https://wigmoresports.co.uk/'},{label:'Wigmore Sports — enquiries',url:'https://wigmoresports.co.uk/contact/'}]},
  {id:'hackney-tennis-shop',email:'info@hackneytennis.co.uk',kind:'gear',checked:'20 December 2026',restringing:true,name:'Hackney Tennis Shop',summary:'Racquet hire, balls & restringing',area:'Clissold Park · Nearby in Hackney',address:'Clissold Park Tennis Pavilion, 3 Queen Elizabeth’s Walk, London N16 0BF',lat:51.5639721,lng:-0.0866534,description:'A specialist tennis shop at Clissold Park for adult and junior rackets, balls, grips and racket stringing. The pavilion also hires out racquets and balls. Ask about standard or same-day stringing.',note:'Check opening hours, current stock and stringing turnaround with the shop before travelling.',url:'https://www.hackneytennis.co.uk/tennis-shop/',actionLabel:'Visit shop website',sources:[{label:'Clissold Park — equipment hire',url:'https://www.hackneytennis.co.uk/booking/clissold-park-courts/'},{label:'Hackney Tennis — shop',url:'https://www.hackneytennis.co.uk/tennis-shop/'},{label:'Hackney Tennis — stringing',url:'https://www.hackneytennis.co.uk/racket-stringing/'},{label:'LTA — Hackney Tennis enquiries',url:'https://www.lta.org.uk/play/find-a-tennis-court/Venue/?VenueId=0014J000006dp52QAA'}]},
  // The shop shares the courts pavilion (OSM way 26841454). The pin is
  // on the court-facing wing, not a surveyed doorway.
  {id:'all-things-tennis-regents',kind:'gear',name:'All Things Tennis · Regent’s Park',summary:'Shop & nearby racquet hire · York Bridge',area:'Regent’s Park · Outside Islington',address:'The Courts at Regent’s Park, York Bridge, London NW1 4NU',lat:51.52566,lng:-.153805,description:'Visit the All Things Tennis shop at York Bridge. The Royal Parks offers racquet hire separately at The Courts. Bring balls or buy them at the shop.',note:'Check prices and availability before travelling. The map shows only part of the park.',checked:'23 December 2026',url:'https://allthingstennis.co.uk/pages/where-to-find-us',actionLabel:'View shop details',sources:[{label:'The Royal Parks — equipment hire',url:'https://sportsandleisure.royalparks.org.uk/faqs'},{label:'All Things Tennis — store locations',url:'https://allthingstennis.co.uk/pages/where-to-find-us'}]},
  {id:'highbury-coach-finder',kind:'coaching',name:'Find an accredited Highbury coach',summary:'LTA coach finder · Adults & juniors',area:'Highbury Fields',venueId:'highbury-fields',description:'Explore the LTA coach finder for Highbury Fields and check individual coaching profiles, qualifications and accreditation. Rodrigo Fenick-Sanchez’s LTA profile lists both Highbury Fields and Islington Tennis Centre.',note:'Check the coach’s current accreditation, venue permission, fees and availability directly. A directory listing does not confirm a free lesson slot.',checked:'5 November 2026',url:'https://www.lta.org.uk/play/find-a-coach/',actionLabel:'Find a coach with the LTA',sources:[{label:'LTA — Rodrigo Fenick-Sanchez',url:'https://www.lta.org.uk/play/find-a-coach/coach-details/0034J000006LLJcQAO/Rodrigo%20Fenick-Sanchez'}]},
  {id:'ph-tennis',kind:'gear',restringing:true,name:'PH Tennis',summary:'Racquet demos · Restringing',area:'Enfield · North London',email:'info@ph-tennis.co.uk',
    description:'Try a racquet in store or ask the team about a restring and a suitable tension for your frame.',
    address:'Bush Hill Parade, 13 Village Road, Enfield EN1 2HB',note:'Check demo availability and turnaround before travelling.',
    checked:'20 December 2026',url:'https://ph-tennis.co.uk/pages/our-tennis-shop',actionLabel:'Visit the Enfield shop',
    sources:[{label:'PH Tennis — shop and services',url:'https://ph-tennis.co.uk/pages/our-tennis-shop'},{label:'PH Tennis — in-store demos',url:'https://ph-tennis.co.uk/pages/in-store-demo'}]},
  {id:'north-london-stringing',kind:'gear',restringing:true,name:'North London Stringing',email:'Northlondonstringing@gmail.com',
    summary:'Restringing · Grips & accessories',area:'London N14 · Collection by arrangement',checked:'20 December 2026',
    description:'Choose strings, replace a grip or arrange a racquet restring. Ask about collection and delivery for your postcode.',
    note:'This service is based off site. Confirm collection costs and turnaround before you play.',
    url:'https://northlondonstringing.co.uk/',actionLabel:'See services & prices',
    sources:[{label:'North London Stringing — prices and collection',url:'https://northlondonstringing.co.uk/'}]},
  {id:'restring-london',kind:'gear',restringing:true,name:'Restring London',summary:'Restringing · Drop-off, post or collection',area:'London · Collection in zones 1–2',description:'Compare drop-off and postal stringing, or ask about collection and delivery in London zones 1–2.',note:'Check your postcode, turnaround and total cost with Restring London before booking.',checked:'19 December 2026',url:'https://restring.london/book/',actionLabel:'Choose a restring service',sources:[{label:'Restring London — booking options',url:'https://restring.london/book/'}]},
  {id:'sweet-spot-stringer',email:'SweetSpotStringer@gmail.com',kind:'gear',restringing:true,name:'Sweet Spot Stringer',summary:'Restringing · Collection & delivery',area:'Serving Islington',description:'Racket stringing, regripping and setup advice, with collection and delivery serving Islington and neighbouring areas.',note:'A collection service, not a mapped walk-in shop. Arrange collection and confirm turnaround directly.',url:'https://www.sweetspotstringer.co.uk/',actionLabel:'Arrange a restring',sources:[{label:'Sweet Spot Stringer — service area',url:'https://www.sweetspotstringer.co.uk/'}]},
];
hubServices.push(...centreCoaches.filter(coach=>coach.name!=='James Wells').map(coach=>({
  id:`centre-${coach.name.toLowerCase().replace(/[^a-z]+/g,'-')}`,kind:'coaching' as const,name:coach.name,summary:`LTA Level ${coach.level} · Private coach`,area:'Islington Tennis Centre',venueId:'islington-tennis-centre',phone:coach.phone,registeredCoach:true,checked:COACHES_CHECKED,description:coach.specialism+'. Listed by Better for private lessons at Islington Tennis Centre.',note:'Arrange lessons directly with the coach. Qualifications and contact details are as published by Better. Confirm availability, suitability and fees.',url:CENTRE_SOURCE,actionLabel:'View coach on Better',sources:[{label:'Better — registered coaches',url:CENTRE_SOURCE}],
})));
export const mappedServices=hubServices.filter((s):s is HubService & {lat:number;lng:number}=>typeof s.lat==='number'&&typeof s.lng==='number');
export function servicesForVenue(venueId:string){return hubServices.filter(s=>s.venueId===venueId);}

export const coachingOptions=[
  {value:'',label:'All levels'},
  {value:'beginner',label:'Beginner'},
  {value:'intermediate',label:'Improver / intermediate'},
  {value:'advanced',label:'Advanced'},
  {value:'junior',label:'Juniors'},
  {value:'disability',label:'Disability tennis'},
];
const coachingFocus:Record<string,RegExp>={
  beginner:/beginner|all (ages and )?levels|all standards/i,
  intermediate:/intermediate|improver|all (ages and )?levels|all standards/i,
  advanced:/advanced|performance|all (ages and )?levels|all standards/i,
  junior:/junior|all ages/i,
  disability:/disability tennis/i,
};

export const serviceTerms=(value:string)=>value.toLowerCase().replace(/['’]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();

export function matchingServices(section:HubService['kind'], filters:{search:string;level:string}, venueId?:string|null) {
  const coaching=section==='coaching';
  const query=serviceTerms(filters.search);
  const level=coaching&&coachingFocus[filters.level];
  return hubServices.filter(s=>s.kind===section
    && (!coaching||!venueId||s.venueId===venueId)
    && (!level||level.test(s.description+' '+s.summary))
    && serviceTerms([s.name,s.area,s.summary,s.description,s.address].join(' ')).includes(query));
}
