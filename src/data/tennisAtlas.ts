/** Curated event records, with official sources for each event.
 * Dates are local event dates, not live match schedules. Keep unconfirmed editions undated.
 */
export const ATLAS_CHECKED = '19–22 December 2026';
export const LTA_CALENDAR = 'https://www.lta.org.uk/fan-zone/event-calendar/';

export type IconicClubId = 'wimbledon' | 'queens';
export const iconicClubs = [
  {
    id: 'wimbledon' as const, name: 'Wimbledon', fullName: 'All England Lawn Tennis Club',
    area: 'Wimbledon · SW19', lat: 51.4344, lng: -0.214,
    description: 'Centre Court, summer grass and the home of The Championships. Explore the history of the game at Wimbledon Lawn Tennis Museum and on a tour of the grounds.',
    access: 'A private members’ club. Museum visits and guided tours are open to visitors; court access is restricted.',
    url: 'https://www.wimbledon.com/en_GB/museum_and_tours', linkLabel: 'Explore the museum & tours',
    source: 'https://www.wimbledon.com/en_GB/visit/getting_here.html',
    station: {name:'Southfields',lines:'District line',walk:'About 15 minutes’ walk',note:'Closest Tube station. Wimbledon is the nearest National Rail station.',source:'https://www.wimbledon.com/en_GB/museum_and_tours/Museum_and_Tours_FAQs'},
    eventId: 'wimbledon-2027',
  },
  {
    id: 'queens' as const, name: 'The Queen’s Club', fullName: 'The Queen’s Club',
    area: 'West Kensington · W14', lat: 51.4875, lng: -0.2115,
    description: 'A red-brick clubhouse overlooking grass courts. The Queen’s Club brings the summer tour to west London for the women’s and men’s HSBC Championships.',
    access: 'A private members’ club. Follow the Championships for spectator information; the club shop welcomes visitors.',
    url: 'https://www.queensclub.co.uk/About_the_Club', linkLabel: 'Discover The Queen’s Club',
    source: 'https://www.queensclub.co.uk/about_the_club/location',
    station: {name:'Barons Court',lines:'District & Piccadilly lines',walk:'About 100 metres from the club',note:'Use the Palliser Road entrance.',source:'https://queensclub.clubhouseonline-e3.com/About_the_Club/Location'},
    eventId: 'queens-2027',
  },
];

export type Tournament = {
  id: string; name: string; city: string; country: string; venue: string;
  lat: number; lng: number; category: 'Grand Slam' | 'Tour finals' | 'Team tennis' | 'Grass season' | 'ATP & WTA 500' | 'ATP & WTA 1000' | 'ATP Masters 1000' | 'ATP 250' | 'ATP 500' | 'WTA 1000' | 'WTA 500' | 'WTA 250' | 'WTA 125' | 'ATP & WTA 250' | 'WTA 500 & ATP 250' | 'Challenger & WTA 125';
  surface: 'Hard' | 'Clay' | 'Grass'; indoor?: boolean; year: number;
  start?: string; end?: string; status: 'published' | 'provisional' | 'unconfirmed';
  /** Selected session starts from the event's official page, in local time. */
  sessions?: Record<string,string[]>;
  sessionCourt?: string;
  /** Selected names from the edition's official singles entry announcement. */
  entries?: string[];
  teams?: ReturnType<typeof cupTeam>[];
  /** The tournament's own directory can still be showing the previous edition. */
  directory?: { players:string; playersYear?:number; draws?:string; drawsYear?:number; order?:string };
  dateNote: string; source: string; url: string; clubId?: IconicClubId; wta?: string;
};

const atpCalendarFile = 'https://www.atptour.com/-/media/files/calendar-pdfs/2026/2027-atp-tour-calendar-14-january-2026-updated.pdf';
const atpCalendar = atpCalendarFile+'#page=2';
const dubaiDates = 'https://dubaidutyfreetennischampionships.com/tickets/available-tickets/ticketing-info/';
const dubaiSchedule = 'https://dubaidutyfreetennischampionships.com/tournament/schedule/';
const summerCalendar = 'https://www.tennis.com.au/fan-zone/features-and-media/media-releases/2026/12/03/australian-2027-summer-of-tennis-calendar-locked-in-and-the-countdown-is-on';
// United Cup group rosters from each country's official team page, 21 December 2026.
const cupDirectory = {
  players:'https://www.unitedcup.com/en/scores/teams',
  order:'https://www.unitedcup.com/en/scores/2027-schedule',
};
function cupTeam(group:string,country:string,players:string) {
  return {group,country,players,url:cupDirectory.players+'/'+country.toLowerCase().replaceAll(' ','-')};
}
const bastad = {
  city:'Båstad', country:'Sweden', venue:'Båstad Tennis Stadium', lat:56.435, lng:12.838,
  surface:'Clay', year:2027, status:'published',
  directory:{
    players:'https://nordeaopen.se/this-is-bastad/tournament/players/',
    draws:'https://nordeaopen.se/this-is-bastad/tournament/tournament-draw/',
    order:'https://nordeaopen.se/this-is-bastad/tournament/order-of-play/',
  },
  source:'https://nordeaopen.se/this-is-bastad/', url:'https://nordeaopen.se/this-is-bastad/tickets/',
} as const;
const kitzDraws = 'https://www.generaliopen.com/de/Turnierraster/';
const kitzbuhel = {
  city:'Kitzbühel', country:'Austria', venue:'Tennis Stadium Kitzbühel', lat:47.4414, lng:12.4006,
  surface:'Clay', year:2027, status:'published',
  source:'https://www.generaliopen.com/de/programmuebersicht/', url:'https://www.generaliopen.com/de/',
} as const;

// In both entry lists published on 9 December. These are entries, not a draw or a ranking.
const summerEntries=['Aryna Sabalenka','Alexander Zverev','Elena Rybakina','Alex de Minaur','Mirra Andreeva','Daniil Medvedev',
  'Iga Świątek','Naomi Osaka','Taylor Fritz','Jessica Pegula','João Fonseca','Kimberly Birrell'];

// Selected names checked against the tournament fields and Melbourne singles lists.
const aucklandEntries=['Elina Svitolina','Iva Jovic','Alexandra Eala','Xinyu Wang','Magda Linette','Sonay Kartal',
  'Janice Tjen','Caty McNally','Camila Osorio','Tommy Paul','Jakub Menšík','Brandon Nakashima','Luciano Darderi',
  'Alejandro Tabilo','Cameron Norrie','Sebastián Báez'];
// Rotterdam's published singles field also appears on the Melbourne entry list.
const rotterdamEntries=['Carlos Alcaraz','Daniil Medvedev','Arthur Fils','Alex de Minaur',
  'Félix Auger-Aliassime','Alexander Bublik','Tallon Griekspoor'];
const southEntries=['Lorenzo Musetti','Casper Ruud','Flavio Cobolli'];
const buenosAiresEntries=[...southEntries,'Ignacio Buse','Francisco Cerúndolo'];
const canberraMelbourne=['Marin Čilić','Mananchaya Sawangkaew','Viktorija Golubic'];
const hobartEntries=['Paula Badosa','Clara Tauson','Elisabetta Cocciaretto','Peyton Stearns','Xinyu Wang','Sonay Kartal',
  'Magda Linette','Alycia Parks','Maya Joint','Taylah Preston','Daria Snigur','Camila Osorio'];
const adelaideEntries=['Mirra Andreeva','Novak Djokovic','Arthur Fery','Belinda Bencic','Victoria Mboko','Elise Mertens',
  'Tomas Martin Etcheverry','Alejandro Davidovich Fokina','Diana Shnaider','Leylah Fernandez','Maria Sakkari','Zizou Bergs'];

export const tournaments: Tournament[] = [
  { id:'wta-finals-2026', name:'WTA Finals', city:'Indian Wells', country:'USA', venue:'Indian Wells Tennis Garden', lat:33.724, lng:-116.305,
    category:'Tour finals', surface:'Hard', year:2026, start:'2026-11-08', end:'2026-11-15', status:'published',
    dateNote:'Dates and venue from the WTA’s current event FAQ.', source:'https://www.wtatennis.com/news/4525612/wtatenniscomwtafinals-faq', url:'https://www.wtatennis.com/tournaments/wta-finals/match-schedule' },
  { id:'atp-finals-2026', name:'Nitto ATP Finals', city:'Turin', country:'Italy', venue:'Inalpi Arena', lat:45.041, lng:7.652,
    category:'Tour finals', surface:'Hard', indoor:true, year:2026, start:'2026-11-15', end:'2026-11-22', status:'published',
    dateNote:'Tournament dates; check the organiser for session times.', source:'https://www.nittoatpfinals.com/en/', url:'https://www.nittoatpfinals.com/en/' },
  { id:'davis-cup-2026', name:'Davis Cup Final 8', city:'Bologna', country:'Italy', venue:'SuperTennis Arena', lat:44.507, lng:11.367,
    category:'Team tennis', surface:'Hard', indoor:true, year:2026, start:'2026-11-24', end:'2026-11-29', status:'published',
    dateNote:'Final 8 dates listed in the LTA tournament calendar.', source:LTA_CALENDAR, url:'https://www.lta.org.uk/fan-zone/davis-cup/' },
  { id:'united-cup-perth-2027', name:'United Cup · Perth', city:'Perth', country:'Australia', venue:'RAC Arena', lat:-31.949, lng:115.852,
    category:'Team tennis', surface:'Hard', year:2027, start:'2027-01-01', end:'2027-01-06', status:'published',
    directory:cupDirectory,
    sessions:{
      '2027-01-01':['10:00','17:00'],'2027-01-02':['10:00','17:00'],'2027-01-03':['10:00','17:00'],
      '2027-01-04':['10:00','17:00'],'2027-01-05':['10:00'],'2027-01-06':['10:00','17:00'],
    },
    teams:[
      cupTeam('A','USA','Ben Shelton, Keegan Smith, Christian Harrison, Coco Gauff, Varvara Lepchenko, Nicole Melichar-Martinez'),
      cupTeam('A','Croatia','Dino Prizmic, Matej Dodig, Mate Pavic, Donna Vekic, Lucija Ciric Bagaric'),
      cupTeam('A','Kazakhstan','Aleksandr Shevchenko, Dmitry Popko, Yulia Putintseva, Zhibek Kulambayeva'),
      cupTeam('C','Canada','Felix Auger-Aliassime, Alexis Galarneau, Cleeve Harper, Victoria Mboko, Kayla Cross, Gabriela Dabrowski'),
      cupTeam('C','Denmark','Holger Rune, Elmer Moller, Johannes Ingildsen, Clara Tauson, Emma Kamper'),
      cupTeam('C','Italy','Flavio Cobolli, Andrea Pellegrino, Filippo Romano, Elisabetta Cocciaretto, Nuria Brancaccio, Angelica Moratelli'),
      cupTeam('E','Germany','Yannick Hanfmann, Florian Broska, Kevin Krawietz, Tamara Korpatsch, Mona Barthel, Mina Hodzic'),
      cupTeam('E','Poland','Hubert Hurkacz, Maks Kasnikowski, Jan Zielinski, Maja Chwalinska, Martyna Kubka, Katarzyna Piter'),
      cupTeam('E','Switzerland','Jerome Kym, Leandro Riedi, Jakub Paul, Belinda Bencic, Susan Bandecchi, Naima Karamoko'),
    ],
    dateNote:'The mixed teams open in Perth on New Year’s Day. The local quarter-finals are on 6 January, before the competition moves to Sydney for the semi-finals.', source:'https://www.unitedcup.com/en/perth/gate-opening-times', url:'https://www.unitedcup.com/en/perth/faqs' },
  { id:'united-cup-sydney-2027', name:'United Cup · Sydney', city:'Sydney', country:'Australia', venue:'Ken Rosewall Arena', lat:-33.855, lng:151.072,
    category:'Team tennis', surface:'Hard', year:2027, start:'2027-01-02', end:'2027-01-10', status:'published',
    directory:cupDirectory,
    sessions:{
      '2027-01-02':['10:30','17:30'],'2027-01-03':['10:30','17:30'],'2027-01-04':['10:30','17:30'],
      '2027-01-05':['10:30','17:30'],'2027-01-06':['10:30'],'2027-01-07':['17:30'],
      '2027-01-08':['17:30'],'2027-01-09':['10:30','17:30'],'2027-01-10':['17:30'],
    },
    teams:[
      cupTeam('B','Czechia','Jiri Lehecka, Dalibor Svrcina, Petr Nouza, Linda Noskova, Laura Samson, Jesika Maleckova'),
      cupTeam('B','Greece','Stefanos Tsitsipas, Ioannis Xilas, Maria Sakkari, Despina Papamichail, Sapfo Sakellaridi'),
      cupTeam('B','Hungary','Fabian Marozsan, Zsombor Piros, Anna Bondar, Panna Udvardy, Fanny Stollar'),
      cupTeam('D','Australia','Rinky Hijikata, Alex Bolt, Marc Polmans, Talia Gibson, Ellen Perez, Daria Saville'),
      cupTeam('D','France','Arthur Fils, Geoffrey Blancaneaux, Manuel Guinard, Diane Parry, Leolia Jeanjean, Fiona Ferro'),
      cupTeam('D','Great Britain','Arthur Fery, Jan Choinski, Neal Skupski, Emma Raducanu, Francesca Jones, Olivia Nicholls'),
      cupTeam('F','Argentina','Tomas Martin Etcheverry, Mariano Kestelboim, Guido Andreozzi, Solana Sierra'),
      cupTeam('F','Belgium','Alexander Blockx, Gauthier Onclin, Sander Gille, Elise Mertens, Polina Bakhmutkina, Magali Kempen'),
      cupTeam('F','Spain','Rafael Jodar, Nikolas Sanchez Izquierdo, Benjamin Winter Lopez, Paula Badosa'),
    ],
    dateNote:'Sydney hosts its own group matches and quarter-finals, then both semi-finals on 9 January and the final on 10 January.', source:'https://www.unitedcup.com/en/sydney/gate-opening-times', url:'https://www.unitedcup.com/en/sydney/faqs' },
  { id:'hong-kong-atp-2027', name:'Bank of China Hong Kong Tennis Open', city:'Hong Kong', country:'Hong Kong SAR', venue:'Victoria Park Tennis Centre', lat:22.282, lng:114.19,
    category:'ATP 250', surface:'Hard', year:2027, start:'2027-01-03', end:'2027-01-10', status:'published',
    dateNote:'Qualifying opens on Sunday at Victoria Park. The singles main draw starts on 4 January, eight hours ahead of London.',
    sessionCourt:'Victoria Park', sessions:{
      '2027-01-03':['12:00'],'2027-01-04':['11:00'],'2027-01-05':['13:30'],'2027-01-06':['13:30'],
      '2027-01-07':['13:30'],'2027-01-08':['13:30'],'2027-01-09':['13:30'],'2027-01-10':['13:00'],
    },
    source:'https://www.hkmenstennisopen.com/en/schedules/tournament-schedule/', url:'https://www.hkmenstennisopen.com/en/',
    directory:{players:'https://www.hkmenstennisopen.com/en/players/',draws:'https://www.hkmenstennisopen.com/en/main-draw-singles/',order:'https://www.hkmenstennisopen.com/en/schedules/order-play-today/'} },
  { id:'brisbane-2027', name:'Brisbane International', city:'Brisbane', country:'Australia', venue:'Queensland Tennis Centre', lat:-27.525, lng:153.008,
    category:'WTA 500 & ATP 250', surface:'Hard', year:2027, start:'2027-01-03', end:'2027-01-10', status:'published',
    directory:{players:'https://www.tennis.com.au/brisbane-international/news/2026/12/brisbane-international-2027-full-field-announced',playersYear:2027,
      order:'https://www.tennis.com.au/brisbane-international/tournament/orders-of-play'},
    entries:summerEntries,
    sessionCourt:'Pat Rafter Arena',
    sessions:{
      '2027-01-03':['11:00'],'2027-01-04':['11:00','18:30'],'2027-01-05':['11:00','18:30'],
      '2027-01-06':['11:00','18:30'],'2027-01-07':['11:00','18:30'],'2027-01-08':['11:00','18:30'],
      '2027-01-09':['11:00','18:30'],'2027-01-10':['14:00'],
    },
    dateNote:'Both tours play in Brisbane. In January, play here starts an hour later in London than the same local start in Sydney.', source:summerCalendar, url:'https://www.tennis.com.au/brisbane-international' },
  { id:'auckland-2027', name:'ASB Classic', city:'Auckland', country:'New Zealand', venue:'Manuka Doctor Arena', lat:-36.854, lng:174.773,
    category:'ATP & WTA 250', surface:'Hard', year:2027, start:'2027-01-04', end:'2027-01-16', status:'published',
    entries:aucklandEntries,
    directory:{players:'https://www.asbclassic.co.nz/en/media/news/full-field-2027',playersYear:2027},
    dateNote:'The women play from 4 to 10 January and the men from 11 to 16 January. Morning matches fall on the previous evening in London.', source:'https://www.asbclassic.co.nz/en/information/frequently-asked-questions', url:'https://www.asbclassic.co.nz/en/media/news/full-field-2027' },
  { id:'canberra-2027', name:'Canberra International', city:'Canberra', country:'Australia', venue:'Canberra Tennis Centre', lat:-35.246, lng:149.135,
    category:'Challenger & WTA 125', surface:'Hard', year:2027, start:'2027-01-03', end:'2027-01-09', status:'published',
    directory:{players:'https://www.tennis.com.au/canberra-international/news/2026/12/grand-slam-champion-leads-workday-canberra-international-draw',playersYear:2027},
    entries:[...canberraMelbourne,'Federico Cinà','Jan Kumstát','Tristan Schoolkate','Corentin Moutet',
      'Jéssica Bouzas Maneiro','Renata Zarazúa','Himeno Sakatsume','Simona Waltert'],
    sessionCourt:'Centre Court',
    sessions:{
      '2027-01-03':['10:30'],'2027-01-04':['10:30'],'2027-01-05':['10:30'],'2027-01-06':['10:30'],
      '2027-01-07':['10:30'],'2027-01-08':['10:30'],'2027-01-09':['11:00'],
    },
    dateNote:'Qualifying begins on Sunday 3 January. The main draw opens on Tuesday 5 January, with finals scheduled for Saturday.', source:'https://www.tennis.com.au/canberra-international/tournament', url:'https://www.tennis.com.au/canberra-international' },
  { id:'hobart-2027', name:'Hobart International', city:'Hobart', country:'Australia', venue:'Domain Tennis Centre', lat:-42.874, lng:147.328,
    category:'WTA 250', surface:'Hard', year:2027, start:'2027-01-09', end:'2027-01-16', status:'published',
    directory:{players:'https://www.tennis.com.au/hobart-international/news/2026/12/full-field-revealed-for-hobart-international-2027',playersYear:2027,
      order:'https://www.tennis.com.au/hobart-international/tournament/orders-of-play'},
    entries:hobartEntries,
    sessionCourt:'Centre Court',
    sessions:{
      '2027-01-09':['11:00'],'2027-01-10':['11:00'],'2027-01-11':['12:00','18:30'],'2027-01-12':['12:00','18:30'],
      '2027-01-13':['12:00','18:30'],'2027-01-14':['13:00','18:30'],'2027-01-15':['13:00'],'2027-01-16':['13:00'],
    },
    dateNote:'The women play above the Hobart waterfront in Tasmania. The final falls the day before the Australian Open main draw begins.', source:'https://www.tennis.com.au/hobart-international/visit', url:'https://www.tennis.com.au/hobart-international' },
  { id:'adelaide-2027', name:'Adelaide International', city:'Adelaide', country:'Australia', venue:'The Drive', lat:-34.921, lng:138.594,
    category:'WTA 500 & ATP 250', surface:'Hard', year:2027, start:'2027-01-11', end:'2027-01-16', status:'published',
    directory:{players:'https://www.tennis.com.au/sa/news/2026/12/16/novak-djokovic-returns-to-adelaide-international-2027',playersYear:2027,
      order:'https://www.tennis.com.au/adelaide-international/tournament/orders-of-play'},
    entries:adelaideEntries,
    dateNote:'The two tours meet at The Drive in the last week before Melbourne. Adelaide runs half an hour behind Melbourne.', source:summerCalendar, url:'https://www.tennis.com.au/adelaide-international' },
  { id:'australian-open-2027', directory:{players:'https://ausopen.com/articles/news/australian-open-2027-entry-lists-revealed',playersYear:2027,
      draws:'https://ausopen.com/draws',order:'https://ausopen.com/schedule'},
    entries:[...new Set([...summerEntries,...hobartEntries,...adelaideEntries,...aucklandEntries,...canberraMelbourne,...buenosAiresEntries,...rotterdamEntries,'Emma Raducanu','Talia Gibson',
      'Holger Rune','Loïs Boisson','Thanasi Kokkinakis'])].sort((a,b)=>a.localeCompare(b,'en')),
    name:'Australian Open', city:'Melbourne', country:'Australia', venue:'Melbourne Park', lat:-37.822, lng:144.978,
    category:'Grand Slam', surface:'Hard', year:2027, start:'2027-01-17', end:'2027-01-31', status:'published',
    dateNote:'Opening Week starts on 10 January. The main draw runs from 17 January, with singles finals on 30 and 31 January.', source:summerCalendar, url:'https://ausopen.com/' },
  { id:'abu-dhabi-2027', name:'Mubadala Abu Dhabi Open', city:'Abu Dhabi', country:'UAE', venue:'Zayed Sports City', lat:24.411, lng:54.458,
    category:'WTA 500', surface:'Hard', year:2027, start:'2027-01-30', end:'2027-02-06', status:'published',
    dateNote:'The Gulf swing starts at the International Tennis Centre. The opening weekend overlaps with the singles finals in Melbourne.',
    source:'https://www.mubadalaabudhabiopen.com/faqs/', url:'https://www.mubadalaabudhabiopen.com/' },
  { id:'montpellier-2027', name:'Open Occitanie', city:'Montpellier', country:'France', venue:'Sud de France Arena', lat:43.5733, lng:3.9517,
    category:'ATP 250', surface:'Hard', indoor:true, year:2027, start:'2027-01-31', end:'2027-02-07', status:'published',
    sessions:{
      '2027-01-31':['10:30'],'2027-02-01':['12:00'],'2027-02-02':['12:30'],'2027-02-03':['12:30'],
      '2027-02-04':['12:30'],'2027-02-05':['12:30'],'2027-02-06':['12:30'],'2027-02-07':['12:30','15:00'],
    },
    dateNote:'Qualifying begins on Sunday 31 January. On finals day, doubles starts at 12.30pm and singles at 3pm local time.',
    source:'https://www.openoccitanie.com/programme/', url:'https://www.openoccitanie.com/' },
  { id:'buenos-aires-2027', name:'Argentina Open', city:'Buenos Aires', country:'Argentina', venue:'Buenos Aires Lawn Tennis Club', lat:-34.569, lng:-58.425,
    category:'ATP 250', surface:'Clay', year:2027, start:'2027-02-06', end:'2027-02-14', status:'published',
    entries:buenosAiresEntries,
    directory:{players:'https://iebmasargentinaopen.com/se-presento-oficialmente-el-ieb-argentina-open-2027/',playersYear:2027},
    dateNote:'The South American clay swing opens at the Lawn Tennis Club in Palermo. Dates include the opening weekend.',
    source:'https://iebmasargentinaopen.com/about/', url:'https://iebmasargentinaopen.com/' },
  { id:'rio-2027', name:'Rio Open', city:'Rio de Janeiro', country:'Brazil', venue:'Jockey Club Brasileiro', lat:-22.973, lng:-43.224,
    category:'ATP 500', surface:'Clay', year:2027, start:'2027-02-13', end:'2027-02-21', status:'published',
    entries:[...southEntries,'João Fonseca'],
    directory:{players:'https://www.rioopen.com/en/noticias/news/rio-open-confirma-musetti-para-a-edicao-2027',playersYear:2027},
    dateNote:'Qualifying opens on 13 February. The main draw begins on Monday, with the singles final on Sunday 21 February.',
    source:'https://www.rioopen.com/pt-br/informacoes/faq', url:'https://www.rioopen.com/pt-br/informacoes/faq',
    sessions:{
      '2027-02-13':['16:00'],'2027-02-14':['16:00'],
      '2027-02-15':['16:30','19:00'],'2027-02-16':['16:30','19:00'],
      '2027-02-17':['16:30','19:00'],'2027-02-18':['16:30','19:00'],
      '2027-02-19':['16:00','17:00'],'2027-02-20':['17:00'],'2027-02-21':['17:30'],
    } },
  { id:'santiago-2027', name:'Chile Open', city:'Santiago', country:'Chile', venue:'San Carlos de Apoquindo', lat:-33.397, lng:-70.502,
    category:'ATP 250', surface:'Clay', year:2027, start:'2027-02-20', end:'2027-02-28', status:'published',
    dateNote:'The final stop of the clay swing is on the eastern side of Santiago, in the foothills of the Andes.',
    source:'https://www.chileopen.cl/torneo', url:'https://www.chileopen.cl/' },
  { id:'doha-wta-2027', name:'Qatar Doha Bank Open', city:'Doha', country:'Qatar', venue:'Khalifa International Tennis & Squash Complex', lat:25.312, lng:51.515,
    category:'WTA 1000', surface:'Hard', year:2027, start:'2027-02-07', end:'2027-02-13', status:'published',
    dateNote:'The women move from Abu Dhabi to Doha for a week on outdoor hard courts. Qatar is one hour behind the UAE.',
    source:'https://www.wtatennis.com/tournaments/doha', url:'https://www.wtatennis.com/tournaments/doha' },
  { id:'doha-atp-2027', name:'Qatar ExxonMobil Open', city:'Doha', country:'Qatar', venue:'Khalifa International Tennis & Squash Complex', lat:25.312, lng:51.515,
    category:'ATP 500', surface:'Hard', year:2027, start:'2027-02-15', end:'2027-02-20', status:'published',
    dateNote:'The ATP main draw starts on Monday after the women’s final. Qualifying takes place on 13 and 14 February. The organiser posts the order of play the evening before each day.',
    source:'https://www.atpqataropen.com/schedule', url:'https://www.atpqataropen.com/',
    directory:{players:'https://www.atpqataropen.com/players',draws:'https://www.atpqataropen.com/draws',order:'https://www.atpqataropen.com/order-of-play'},
    sessions:{
      '2027-02-15':['14:30','19:00'],'2027-02-16':['14:30','19:00'],'2027-02-17':['14:30','19:00'],
      '2027-02-18':['15:00','19:30'],'2027-02-19':['16:30'],'2027-02-20':['18:00'],
    } },
  { id:'dubai-wta-2027', name:'Dubai Duty Free Tennis Championships · WTA', city:'Dubai', country:'UAE', venue:'Dubai Duty Free Tennis Stadium', lat:25.243, lng:55.342,
    category:'WTA 1000', surface:'Hard', year:2027, start:'2027-02-14', end:'2027-02-20', status:'published',
    dateNote:'The women open the fortnight in Garhoud. Qualifying takes place on 12 and 13 February before the main draw starts on Sunday.',
    source:dubaiDates, url:dubaiSchedule, sessions:{
      '2027-02-14':['11:00','19:00'],'2027-02-15':['11:00','19:00'],
      '2027-02-16':['11:00','19:00'],'2027-02-17':['11:00','19:00'],
      '2027-02-18':['14:00','19:00'],'2027-02-19':['13:30','19:00'],'2027-02-20':['16:30','19:00'],
    } },
  { id:'dubai-atp-2027', name:'Dubai Duty Free Tennis Championships · ATP', city:'Dubai', country:'UAE', venue:'Dubai Duty Free Tennis Stadium', lat:25.243, lng:55.342,
    category:'ATP 500', surface:'Hard', year:2027, start:'2027-02-22', end:'2027-02-27', status:'published',
    dateNote:'The men play the second week in Dubai. Qualifying starts on 20 February, the same day as the women’s final.',
    source:dubaiDates, url:dubaiSchedule, sessions:{
      '2027-02-22':['14:00','19:00'],'2027-02-23':['14:00','19:00'],'2027-02-24':['14:00','19:00'],
      '2027-02-25':['14:00','19:00'],'2027-02-26':['13:30','19:00'],'2027-02-27':['16:30','19:00'],
    } },
  { id:'acapulco-2027', name:'Abierto Mexicano Telcel', city:'Acapulco', country:'Mexico', venue:'Arena GNP Seguros', lat:16.799, lng:-99.823,
    category:'ATP 500', surface:'Hard', year:2027, start:'2027-02-20', end:'2027-02-27', status:'published',
    dateNote:'Qualifying runs over the first weekend. Check the daily order of play for matches on the main stadium and the outer courts.',
    source:'https://abiertomexicanodetenis.com/en/fact-sheet/', url:'https://abiertomexicanodetenis.com/preguntas-frecuentes/' },
  { id:'merida-2027', name:'Mérida Open', city:'Mérida', country:'Mexico', venue:'Yucatán Country Club', lat:21.12, lng:-89.61,
    category:'WTA 500', surface:'Hard', year:2027, start:'2027-02-22', end:'2027-02-28', status:'published',
    dateNote:'The women play on the Yucatán Peninsula while the men are in Acapulco. A 7pm start in Mérida falls at 1am the next day in London.',
    source:'https://www.wtatennis.com/tournaments/2085/merida/2027/', url:'https://www.wtameridaopen.com/' },
  { id:'rotterdam-2027', name:'ABN AMRO Open', city:'Rotterdam', country:'Netherlands', venue:'Rotterdam Ahoy', lat:51.883, lng:4.485,
    category:'ATP 500', surface:'Hard', indoor:true, year:2027, start:'2027-02-06', end:'2027-02-14', status:'published',
    dateNote:'Qualifying opens the first weekend at Ahoy. The indoor tournament also hosts wheelchair tennis. Times below are session starts, and individual matches can start later.',
    source:'https://www.abnamro-open.nl/en/tickets', url:'https://www.abnamro-open.nl/en/',
    entries:rotterdamEntries,
    directory:{players:'https://www.abnamro-open.nl/en/tennis/players/2027',playersYear:2027},
    sessions:{
      '2027-02-06':['10:00'],'2027-02-07':['10:00'],'2027-02-08':['11:00','19:30'],
      '2027-02-09':['11:00','19:30'],'2027-02-10':['11:00','19:30'],'2027-02-11':['11:00','19:30'],
      '2027-02-12':['11:00','19:30'],'2027-02-13':['13:00','19:30'],
    } },
  { id:'dallas-2027', name:'Nexo Dallas Open', city:'Frisco', country:'USA', venue:'Ford Center at The Star', lat:33.11, lng:-96.828,
    category:'ATP 500', surface:'Hard', indoor:true, year:2027, start:'2027-02-06', end:'2027-02-14', status:'published',
    sessions:{
      '2027-02-06':['10:00'],'2027-02-07':['12:00'],'2027-02-08':['12:00','19:00'],
      '2027-02-09':['12:00','19:00'],'2027-02-10':['12:00','19:00'],'2027-02-11':['12:00','19:00'],
      '2027-02-12':['12:00','19:00'],'2027-02-13':['11:00','17:00'],'2027-02-14':['13:00'],
    },
    dateNote:'Qualifying starts on 6 February. From Monday to Friday, the evening sessions begin at 1am the following day in London.', source:'https://www.dallasopen.com/en/tickets/single-session-tickets', url:'https://www.dallasopen.com/en/' },
  { id:'delray-2027', name:'Delray Beach Open', city:'Delray Beach', country:'USA', venue:'Delray Beach Tennis Center', lat:26.462, lng:-80.076,
    category:'ATP 250', surface:'Hard', year:2027, start:'2027-02-12', end:'2027-02-21', status:'published',
    sessions:{
      '2027-02-12':['18:00'], '2027-02-13':['10:00','18:00'], '2027-02-14':['10:00'],
      '2027-02-15':['11:00','18:00'], '2027-02-16':['11:00','18:00'], '2027-02-17':['11:00','18:00'],
      '2027-02-18':['11:00','18:00'], '2027-02-19':['11:00','18:00'], '2027-02-20':['12:30','18:00'], '2027-02-21':['13:00','16:00'],
    },
    dateNote:'The opening weekend includes the Legends event and qualifying. The ATP main draw begins on Monday. Sunday’s doubles and singles finals start at 1pm and 4pm local time.',
    source:'https://www.delraybeachopen.com/en/tickets/single-sessions', url:'https://www.delraybeachopen.com/en/' },
  { id:'indian-wells-2027', name:'BNP Paribas Open', city:'Indian Wells', country:'USA', venue:'Indian Wells Tennis Garden', lat:33.724, lng:-116.305,
    category:'ATP & WTA 1000', surface:'Hard', year:2027, start:'2027-02-28', end:'2027-03-14', status:'published',
    directory:{players:'https://bnpparibasopen.com/players'},
    sessions:{
      '2027-02-28':['10:00'], '2027-03-01':['10:00'], '2027-03-02':['10:00'],
      '2027-03-03':['11:00','18:00'], '2027-03-04':['11:00','18:00'], '2027-03-05':['11:00','18:00'],
      '2027-03-06':['11:00','18:00'], '2027-03-07':['11:00','18:00'], '2027-03-08':['11:00','18:00'],
      '2027-03-09':['11:00','18:00'], '2027-03-10':['11:00','18:00'], '2027-03-11':['11:00','18:00'],
      '2027-03-12':['11:00','18:00'], '2027-03-13':['11:00'], '2027-03-14':['11:00'],
    },
    dateNote:'Evening sessions start at 2am the next day in London. California’s clocks go forward on finals Sunday, so play starts an hour earlier for UK viewers.',
    source:'https://bnpparibasopen.com/schedule/competition', url:'https://bnpparibasopen.com/' },
  { id:'miami-2027', name:'Miami Open', city:'Miami Gardens', country:'USA', venue:'Hard Rock Stadium', lat:25.958, lng:-80.239,
    category:'ATP & WTA 1000', surface:'Hard', year:2027, start:'2027-03-14', end:'2027-03-28', status:'published',
    dateNote:'Finals weekend runs from 26 to 28 March. Check the official schedule for start times. UK clocks go forward on the last Sunday.', source:'https://www.miamiopen.com/multi-session-packages/', url:'https://www.miamiopen.com/tournament/schedule/' },
  { id:'charleston-2027', name:'Credit One Charleston Open', city:'Charleston', country:'USA', venue:'Credit One Stadium', lat:32.862, lng:-79.902,
    category:'WTA 500', surface:'Clay', year:2027, start:'2027-03-27', end:'2027-04-04', status:'published',
    directory:{players:'https://www.creditonecharlestonopen.com/player-field/',playersYear:2027},
    entries:['Jessica Pegula','Iva Jovic','Emma Navarro'],
    sessions:{
      '2027-03-27':['11:00'], '2027-03-28':['11:00'], '2027-03-29':['11:00','18:00'],
      '2027-03-30':['11:00','18:00'], '2027-03-31':['11:00','18:00'], '2027-04-01':['11:00','18:00'],
      '2027-04-02':['11:00','18:00'], '2027-04-03':['11:00'], '2027-04-04':['11:00'],
    },
    dateNote:'Qualifying opens on green clay on Daniel Island. On finals Sunday, doubles starts at 11am local time and singles follows no earlier than 1pm.',
    source:'https://www.creditonecharlestonopen.com/tournament/tournament-schedule/', url:'https://www.creditonecharlestonopen.com/' },
  { id:'houston-2027', name:'U.S. Men’s Clay Court Championship', city:'Houston', country:'USA', venue:'River Oaks Country Club', lat:29.758, lng:-95.436,
    category:'ATP 250', surface:'Clay', year:2027, start:'2027-03-27', end:'2027-04-04', status:'published',
    directory:{players:'https://mensclaycourt.com/learner-tien-2027/',playersYear:2027},
    entries:['Tommy Paul','Frances Tiafoe','Learner Tien'],
    sessions:{
      '2027-03-27':['11:00'], '2027-03-28':['11:00'], '2027-03-29':['13:00'],
      '2027-03-30':['11:00','18:00'], '2027-03-31':['11:00','18:00'], '2027-04-01':['11:00','18:00'],
      '2027-04-02':['11:00','18:00'], '2027-04-03':['12:00','14:00'], '2027-04-04':['12:00','14:30'],
    },
    dateNote:'Houston and Charleston share a week on clay. The 6pm sessions at River Oaks start at midnight the next day in London.',
    source:'https://mensclaycourt.com/schedule/', url:'https://mensclaycourt.com/' },
  { id:'marrakech-2027', name:'Grand Prix Hassan II', city:'Marrakech', country:'Morocco', venue:'Royal Tennis Club de Marrakech', lat:31.629, lng:-8.009,
    category:'ATP 250', surface:'Clay', year:2027, start:'2027-03-29', end:'2027-04-04', status:'published',
    dateNote:'The ATP clay week in Marrakech runs alongside Houston and Charleston. Check the tournament site for qualifying and daily play.',
    directory:{players:'https://grandprixhassan2.com/joueurs/'},
    source:atpCalendarFile+'#page=1', url:'https://grandprixhassan2.com/' },
  { id:'monte-carlo-2027', name:'Rolex Monte-Carlo Masters', city:'Roquebrune-Cap-Martin', country:'France', venue:'Monte-Carlo Country Club', lat:43.751, lng:7.441,
    category:'ATP Masters 1000', surface:'Clay', year:2027, start:'2027-04-03', end:'2027-04-11', status:'published',
    dateNote:'Qualifying opens on Saturday. The first round begins on Sunday 4 April.', source:'https://montecarlotennismasters.com/en/tournament/weeks-schedule/', url:'https://montecarlotennismasters.com/en/' },
  { id:'barcelona-2027', name:'Barcelona Open Banc Sabadell', city:'Barcelona', country:'Spain', venue:'Real Club de Tenis Barcelona', lat:41.393, lng:2.12,
    category:'ATP 500', surface:'Clay', year:2027, start:'2027-04-10', end:'2027-04-18', status:'published',
    sessions:{
      '2027-04-10':['10:30'], '2027-04-11':['12:15'], '2027-04-12':['11:00'], '2027-04-13':['11:00'],
      '2027-04-14':['11:00'], '2027-04-15':['11:00','19:30'], '2027-04-16':['11:00'],
      '2027-04-17':['13:30'], '2027-04-18':['13:00'],
    },
    dateNote:'Qualifying opens the first weekend. Thursday has separate day and evening sessions. The Sunday finals session opens at 1pm.',
    source:'https://www.barcelonaopenbancsabadell.com/en/tickets-info', url:'https://www.barcelonaopenbancsabadell.com/en/' },
  { id:'munich-2027', name:'BMW Open by Bitpanda', city:'Munich', country:'Germany', venue:'MTTC Iphitos', lat:48.182, lng:11.613,
    category:'ATP 500', surface:'Clay', year:2027, start:'2027-04-10', end:'2027-04-18', status:'published',
    sessions:{'2027-04-18':['13:30']},
    dateNote:'Two clay events share the week before Madrid. In Munich the singles final starts at 1.30pm on Sunday, with doubles to follow.',
    source:'https://www.bmwopen.de/en/', url:'https://www.bmwopen.de/en/tickets/' },
  { id:'rouen-2027', name:'Open Capfinances Rouen Métropole', city:'Rouen', country:'France', venue:'Kindarena', lat:49.448, lng:1.063,
    category:'WTA 250', surface:'Clay', indoor:true, year:2027, start:'2027-04-12', end:'2027-04-18', status:'published',
    dateNote:'The Kindarena brings the clay season indoors. The organiser lists the opening weekend from 10 April, ahead of the WTA week.',
    source:'https://www.wtatennis.com/tournaments/2066/rouen/2027/', url:'https://www.openrouen.fr/ledition-2027-aura-lieu-du-10-au-18-avril.html' },
  { id:'madrid-2027', wta:'https://www.wtatennis.com/tournaments/1038/madrid/2027/', name:'Mutua Madrid Open', city:'Madrid', country:'Spain', venue:'Caja Mágica', lat:40.369, lng:-3.684,
    category:'ATP & WTA 1000', surface:'Clay', year:2027, start:'2027-04-19', end:'2027-05-02', status:'published',
    dateNote:'The full event at Caja Mágica. Check individual sessions for courts and start times.', source:'https://mutuamadridopen.com/en/', url:'https://mutuamadridopen.com/en/' },
  { id:'rome-2027', wta:'https://www.wtatennis.com/tournaments/709/rome/2027/', name:'Internazionali BNL d’Italia', city:'Rome', country:'Italy', venue:'Foro Italico', lat:41.928, lng:12.456,
    category:'ATP & WTA 1000', surface:'Clay', year:2027, start:'2027-04-27', end:'2027-05-16', status:'published',
    dateNote:'The full festival overlaps Madrid. Central Court sessions start on 4 May.', source:'https://internazionalibnlditalia.com/en/practice-schedule', url:'https://ticketing.internazionalibnlditalia.com/en/schedule/' },
  { id:'rabat-2027', name:'Grand Prix Lalla Meryem', city:'Rabat', country:'Morocco', venue:'Club des Cheminots', lat:34.005, lng:-6.854,
    category:'WTA 250', surface:'Clay', year:2027, start:'2027-04-27', end:'2027-05-02', status:'published',
    dateNote:'The WTA returns to the outdoor clay at Club des Cheminots in the Moroccan capital during the final week of Madrid.',
    source:'https://www.wtatennis.com/tournaments/1005/rabat/2027/', url:'https://www.wtatennis.com/tournaments/1005/rabat/2027/' },
  { id:'geneva-2027', name:'Gonet Geneva Open', city:'Geneva', country:'Switzerland', venue:'Tennis Club de Genève, Parc des Eaux-Vives', lat:46.21, lng:6.169,
    category:'ATP 250', surface:'Clay', year:2027, start:'2027-05-15', end:'2027-05-22', status:'published',
    sessions:{
      '2027-05-15':['11:00'], '2027-05-16':['11:00'], '2027-05-17':['10:30','18:00'],
      '2027-05-18':['10:30','18:00'], '2027-05-19':['10:30','18:00'], '2027-05-20':['11:30','18:00'],
      '2027-05-21':['12:00'], '2027-05-22':['12:30','15:00'],
    },
    dateNote:'Evening sessions run from Monday to Thursday beside Lake Geneva. Saturday’s finals begin with doubles at 12.30pm and singles at 3pm.',
    source:'https://www.gonetgenevaopen.com/en/tournament/schedule', url:'https://www.gonetgenevaopen.com/en/' },
  { id:'hamburg-2027', name:'Hamburg Open', city:'Hamburg', country:'Germany', venue:'Tennisstadion am Rothenbaum', lat:53.574, lng:9.991,
    category:'ATP 500', surface:'Clay', year:2027, start:'2027-05-15', end:'2027-05-22', status:'published',
    dateNote:'The Rothenbaum clay tournament finishes on Saturday, the day before the main draw opens in Paris. Check the 2027 order of play for starts.',
    source:'https://hamburgopenatp500.com/', url:'https://hamburgopenatp500.com/en/' },
  { id:'strasbourg-2027', name:'Internationaux de Strasbourg', city:'Strasbourg', country:'France', venue:'Tennis Club de Strasbourg', lat:48.601, lng:7.7704,
    category:'WTA 500', surface:'Clay', year:2027, start:'2027-05-16', end:'2027-05-22', status:'published',
    dateNote:'The grounds open on 15 May. The WTA final falls on Saturday, a day before the main draw begins at Roland-Garros.',
    source:'https://www.wtatennis.com/tournaments/406/strasbourg/2027/', url:'https://internationaux-strasbourg.fr/fr/' },
  { id:'roland-garros-2027', directory:{players:'https://www.rolandgarros.com/en-us/players',draws:'https://www.rolandgarros.com/en-us/results/SM'},
    wta:'https://www.wtatennis.com/tournaments/903/roland-garros/2027/', name:'Roland-Garros', city:'Paris', country:'France', venue:'Stade Roland-Garros', lat:48.847, lng:2.25,
    category:'Grand Slam', surface:'Clay', year:2027, start:'2027-05-23', end:'2027-06-06', status:'published',
    dateNote:'Main draw. Qualifying: 17–21 May.', source:'https://www.lta.org.uk/fan-zone/grand-slam/roland-garros/', url:'https://www.rolandgarros.com/' },
  { id:'birmingham-2027', name:'Lexus Birmingham Open', city:'Birmingham', country:'UK', venue:'Edgbaston Priory Club', lat:52.459, lng:-1.913,
    category:'Grass season', surface:'Grass', year:2027, start:'2027-05-29', end:'2027-06-06', status:'provisional',
    dateNote:'The British grass season opens in Birmingham while Roland-Garros is still on clay. The LTA has yet to confirm the schedule.', source:LTA_CALENDAR, url:'https://www.lta.org.uk/fan-zone/international/lexus-birmingham-open/' },
  { id:'queens-2027', wta:'https://www.wtatennis.com/tournaments/1111/london/2027/', name:'HSBC Championships', city:'London', country:'UK', venue:'The Queen’s Club', lat:51.4875, lng:-0.2115,
    category:'Grass season', surface:'Grass', year:2027, start:'2027-06-05', end:'2027-06-20', status:'provisional', clubId:'queens',
    dateNote:'The LTA calendar marks the full window provisional. Qualifying begins 5 June; women’s week is 7–13 June and men’s week 14–20 June.', source:'https://www.lta.org.uk/fan-zone/international/hsbc-championships/residents-information/', url:'https://www.lta.org.uk/fan-zone/international/hsbc-championships/' },
  { id:'libema-2027', wta:'https://www.wtatennis.com/tournaments/822/s-hertogenbosch/2027/', name:'Libéma Open', city:'Rosmalen', country:'Netherlands', venue:'Autotron, ’s-Hertogenbosch', lat:51.713, lng:5.406,
    category:'ATP & WTA 250', surface:'Grass', year:2027, start:'2027-06-05', end:'2027-06-13', status:'published',
    sessions:{'2027-06-12':['11:00'],'2027-06-13':['12:00']},
    dateNote:'Qualifying opens on 5 June. The first doubles final starts at 11am on Saturday 12 June. On Sunday the women’s final starts at noon, followed by the men’s final from 2.30pm at the earliest.',
    source:'https://libema-open.nl/en/starting-times-%E2%94%82-game-set-match/', url:'https://libema-open.nl/en/' },
  { id:'stuttgart-2027', name:'BOSS Open', city:'Stuttgart', country:'Germany', venue:'TC Weissenhof', lat:48.802, lng:9.171,
    category:'ATP 250', surface:'Grass', year:2027, start:'2027-06-05', end:'2027-06-13', status:'published',
    dateNote:'The opening weekend at the Weissenhof overlaps the finals in Paris. ATP main draw from 7 June.',
    source:'https://bossopen.com/en/turnier/geschichte', url:'https://bossopen.com/' },
  { id:'ilkley-2027', name:'Lexus Ilkley Open', city:'Ilkley', country:'UK', venue:'Ilkley Lawn Tennis and Squash Club', lat:53.925, lng:-1.822,
    category:'Grass season', surface:'Grass', year:2027, start:'2027-06-06', end:'2027-06-13', status:'published',
    dateNote:'A week on grass in West Yorkshire. The event page lists 6–13 June. Qualifying and main draw times are still to come.', source:'https://www.lta.org.uk/fan-zone/international/lexus-ilkley-open/', url:'https://www.lta.org.uk/fan-zone/international/lexus-ilkley-open/' },
  { id:'nottingham-2027', wta:'https://www.wtatennis.com/tournaments/1080/nottingham/2027/', name:'Lexus Nottingham Open', city:'Nottingham', country:'UK', venue:'Nottingham Tennis Centre', lat:52.935, lng:-1.19,
    category:'Grass season', surface:'Grass', year:2027, start:'2027-06-12', end:'2027-06-20', status:'provisional',
    dateNote:'The women’s tour and the men’s Challenger circuit share the grass courts in Nottingham. Check the LTA for the final schedule.', source:'https://www.lta.org.uk/fan-zone/international/lexus-nottingham-open/visitor-information', url:'https://www.lta.org.uk/fan-zone/international/lexus-nottingham-open/' },
  { id:'halle-2027', name:'Terra Wortmann Open', city:'Halle', country:'Germany', venue:'heristo arena, Halle (Westfalen)', lat:52.064, lng:8.349,
    category:'ATP 500', surface:'Grass', year:2027, start:'2027-06-12', end:'2027-06-20', status:'published',
    dateNote:'The tournament opens on Saturday 12 June. The ATP main draw begins on Monday, during the second week at Queen’s.',
    source:'https://www.terrawortmann-open.de/en/', url:'https://www.terrawortmann-open.de/en/' },
  { id:'berlin-2027', name:'Berlin Tennis Open', city:'Berlin', country:'Germany', venue:'Steffi-Graf-Stadion', lat:52.487, lng:13.276,
    category:'WTA 500', surface:'Grass', year:2027, start:'2027-06-14', end:'2027-06-20', status:'published',
    dateNote:'The WTA week runs alongside the men’s week at Queen’s. The organiser lists 12 June as the start of the wider tournament.',
    source:'https://www.wtatennis.com/tournaments/2012/berlin/2027/', url:'https://www.berlintennisopen.com/en/turnier' },
  { id:'eastbourne-2027', wta:'https://www.wtatennis.com/tournaments/710/eastbourne/2027/', name:'Lexus Eastbourne Open', city:'Eastbourne', country:'UK', venue:'Devonshire Park', lat:50.764, lng:.283,
    category:'Grass season', surface:'Grass', year:2027, start:'2027-06-19', end:'2027-06-26', status:'provisional',
    dateNote:'A final stop by the sea before Wimbledon. Check the visitor guide for qualifying and main draw dates.', source:'https://www.lta.org.uk/fan-zone/international/lexus-eastbourne-open/visitor-information', url:'https://www.lta.org.uk/fan-zone/international/lexus-eastbourne-open/' },
  { id:'mallorca-2027', name:'Mallorca Championships', city:'Santa Ponça', country:'Spain', venue:'Mallorca Country Club', lat:39.515, lng:2.493,
    category:'ATP 250', surface:'Grass', year:2027, start:'2027-06-20', end:'2027-06-26', status:'published',
    dateNote:'Main draw on the island’s grass courts. The Saturday final leaves one day before Wimbledon begins.',
    source:'https://www.mallorcachampionships.com/en/noticias/news/fokina-back-2027', url:'https://www.mallorcachampionships.com/en/home' },
  { id:'bad-homburg-2027', name:'Bad Homburg Open', city:'Bad Homburg', country:'Germany', venue:'TC Bad Homburg, Kurpark', lat:50.23, lng:8.624,
    category:'WTA 500', surface:'Grass', year:2027, start:'2027-06-20', end:'2027-06-26', status:'published',
    dateNote:'The organiser lists tickets from 19 June. The WTA week ends on Saturday in the Kurpark, two days before Wimbledon begins.',
    source:'https://www.wtatennis.com/tournaments/2017/bad-homburg/2027/', url:'https://www.badhomburg-open.de/en/tickets' },
  { id:'wimbledon-2027', directory:{players:'https://www.wimbledon.com/en_GB/players',draws:'https://www.wimbledon.com/en_GB/draws/index.html'},
    wta:'https://www.wtatennis.com/tournaments/904/wimbledon/2027/', name:'The Championships, Wimbledon', city:'London', country:'UK', venue:'All England Lawn Tennis Club', lat:51.4344, lng:-0.214,
    category:'Grand Slam', surface:'Grass', year:2027, start:'2027-06-28', end:'2027-07-11', status:'published', clubId:'wimbledon',
    dateNote:'The Championships fortnight; qualifying takes place separately.', source:LTA_CALENDAR, url:'https://www.wimbledon.com/' },
  { id:'bastad-wta-2027', name:'Nordea Open · Women', ...bastad,
    category:'WTA 125', start:'2027-07-05', end:'2027-07-10',
    dateNote:'The women open the fortnight on red clay in Båstad. Their final falls on the Saturday of Wimbledon finals weekend.' },
  { id:'umag-2027', name:'Plava Laguna Croatia Open Umag', city:'Umag', country:'Croatia', venue:'ATP Stadium Goran Ivanišević, Stella Maris', lat:45.448, lng:13.5192,
    category:'ATP 250', surface:'Clay', year:2027, start:'2027-07-09', end:'2027-07-18', status:'published',
    dateNote:'The full event runs from 9 July at Stella Maris on the Adriatic coast. Main draw matches take place on the stadium court and at Studenac Arena.',
    source:'https://www.croatiaopen.hr/en/tickets/ulaznice', url:'https://www.croatiaopen.hr/en/',
    directory:{players:'https://www.croatiaopen.hr/en/players',playersYear:2026,draws:'https://www.croatiaopen.hr/en/tournament/draw',drawsYear:2026} },
  { id:'gstaad-2027', name:'EFG Swiss Open Gstaad', city:'Gstaad', country:'Switzerland', venue:'Roy Emerson Arena', lat:46.4761, lng:7.2849,
    category:'ATP 250', surface:'Clay', year:2027, start:'2027-07-10', end:'2027-07-18', status:'published',
    dateNote:'Summer clay in the Swiss Alps. The arena in the village centre takes its name from five-time champion Roy Emerson.',
    directory:{players:'https://swissopengstaad.ch/tournament/joueurs-2026/?lang=en',playersYear:2026,draws:'https://swissopengstaad.ch/tournament/draws/?lang=en'},
    source:'https://swissopengstaad.ch/tournament/about-the-tournament/?lang=en', url:'https://swissopengstaad.ch/tournament/programme/?lang=en' },
  { id:'bastad-atp-2027', name:'Nordea Open · Men', ...bastad,
    category:'ATP 250', start:'2027-07-11', end:'2027-07-18',
    dateNote:'The men take over on Sunday. Check the order of play the evening before each visit for start times and court assignments.' },
  { id:'kitzbuhel-wta-2027', name:'Generali Open Ladies', ...kitzbuhel,
    category:'WTA 125', start:'2027-07-11', end:'2027-07-18',
    dateNote:'The women’s singles final overlaps with men’s qualifying. The organiser’s provisional times include the qualifying rounds.',
    directory:{players:'https://www.generaliopen.com/de/Spielerinnen/',draws:kitzDraws},
    sessions:{
      '2027-07-11':['11:00'],'2027-07-12':['11:00'],'2027-07-13':['11:00'],'2027-07-14':['11:00'],
      '2027-07-15':['11:00'],'2027-07-16':['11:00'],'2027-07-17':['11:30'],'2027-07-18':['11:30'],
    } },
  { id:'kitzbuhel-atp-2027', name:'Generali Open Kitzbühel', ...kitzbuhel,
    category:'ATP 250', start:'2027-07-17', end:'2027-07-24',
    dateNote:'Men’s qualifying opens on Saturday. Times are provisional. The final Saturday starts with doubles before the singles final.',
    directory:{players:'https://www.generaliopen.com/de/Spieler/',draws:kitzDraws},
    sessions:{
      '2027-07-17':['11:30'],'2027-07-18':['11:30'],'2027-07-19':['11:00'],'2027-07-20':['11:00'],
      '2027-07-21':['11:00'],'2027-07-22':['11:00'],'2027-07-23':['10:30'],'2027-07-24':['10:30','13:00'],
    } },
  { id:'los-cabos-2027', name:'Mifel Tennis Open', city:'Los Cabos', country:'Mexico', venue:'Cabo Sports Complex', lat:22.975, lng:-109.784,
    category:'ATP 250', surface:'Hard', year:2027, start:'2027-07-24', end:'2027-07-31', status:'published',
    dateNote:'The summer hard-court swing reaches Baja California Sur. The final Saturday coincides with the start of play in Canada.',
    source:'https://www.mextenis.com/mifel-tennis-open-by-telcel-oppo/', url:'https://www.mextenis.com/mifel-tennis-open-by-telcel-oppo/' },
  { id:'washington-2027', name:'Mubadala Citi DC Open', city:'Washington', country:'USA', venue:'Rock Creek Park Tennis Center', lat:38.954, lng:-77.046,
    category:'ATP & WTA 500', surface:'Hard', year:2027, start:'2027-07-26', end:'2027-08-01', status:'published',
    dateNote:'Main draw dates for the combined hard-court event in Rock Creek Park. Check the event schedule for qualifying.',
    source:'https://www.wtatennis.com/tournaments/1045/washington/2027/', url:'https://www.mubadaladcopen.com/en/' },
  { id:'montreal-2027', name:'National Bank Open · Montréal', city:'Montréal', country:'Canada', venue:'IGA Stadium', lat:45.533, lng:-73.628,
    category:'WTA 1000', surface:'Hard', year:2027, start:'2027-07-31', end:'2027-08-12', status:'published',
    dateNote:'The women play in Montréal this year. Qualifying opens on Saturday 31 July, with the singles final on Thursday 12 August.',
    source:'https://nationalbankopen.com/montreal/tickets-packages/montreal-single-session-tickets', url:'https://nationalbankopen.com/montreal/tickets-packages/montreal-single-session-tickets' },
  { id:'toronto-2027', name:'National Bank Open · Toronto', city:'Toronto', country:'Canada', venue:'Sobeys Stadium', lat:43.772, lng:-79.512,
    category:'ATP Masters 1000', surface:'Hard', year:2027, start:'2027-07-31', end:'2027-08-12', status:'published',
    dateNote:'Toronto hosts the men’s draw at Sobeys Stadium. The women play on the same dates in Montréal, in the same time zone.',
    source:'https://nationalbankopen.com/toronto/tickets-packages/toronto-single-session-tickets', url:'https://nationalbankopen.com/' },
  { id:'cincinnati-2027', name:'Cincinnati Open', city:'Mason', country:'USA', venue:'Lindner Family Tennis Center', lat:39.349, lng:-84.277,
    category:'ATP & WTA 1000', surface:'Hard', year:2027, start:'2027-08-10', end:'2027-08-22', status:'published',
    dateNote:'Qualifying opens on 10 August in Ohio. Both singles finals take place on 22 August, one week before the US Open main draw.', source:'https://cincinnatiopen.com/visit/faqs/', url:'https://cincinnatiopen.com/' },
  { id:'winston-salem-2027', name:'Winston-Salem Open', city:'Winston-Salem', country:'USA', venue:'Wake Forest Tennis Complex', lat:36.091, lng:-80.253,
    category:'ATP 250', surface:'Hard', year:2027, start:'2027-08-21', end:'2027-08-28', status:'published',
    dateNote:'A week on the outdoor hard courts at Wake Forest in North Carolina before the US Open.',
    source:'https://www.wstennis.com/wsopen', url:'https://www.winstonsalemopen.com/en/' },
  { id:'monterrey-2027', name:'Abierto GNP Seguros', city:'Monterrey', country:'Mexico', venue:'Club Sonoma', lat:25.62, lng:-100.3,
    category:'WTA 500', surface:'Hard', year:2027, start:'2027-08-22', end:'2027-08-28', status:'published',
    dateNote:'The Monterrey Open finishes on Saturday, one day before the US Open singles draw begins in New York.',
    source:'https://www.wtatennis.com/tournaments/1039/monterrey/2027/', url:'https://www.wtatennis.com/tournaments/1039/monterrey/2027/' },
  { id:'us-open-2027', directory:{players:'https://www.usopen.org/en_US/players/index.html',draws:'https://www.usopen.org/en_US/draws/index.html'},
    name:'US Open', city:'New York', country:'USA', venue:'USTA Billie Jean King National Tennis Center', lat:40.75, lng:-73.847,
    category:'Grand Slam', surface:'Hard', year:2027, start:'2027-08-29', end:'2027-09-12', status:'published',
    dateNote:'Singles main draw. Fan Week runs from 22 to 28 August.', source:'https://www.usopen.org/en_US/news/articles/2026-12-10/2027_us_open_tournament_dates_main_draw_fan_week_and_more.html', url:'https://www.usopen.org/' },
  { id:'guadalajara-2027', name:'Guadalajara Open', city:'Guadalajara', country:'Mexico', venue:'Centro Panamericano de Tenis, Zapopan', lat:20.694, lng:-103.447,
    category:'WTA 500', surface:'Hard', year:2027, start:'2027-09-12', end:'2027-09-18', status:'published',
    dateNote:'The tour returns to Mexico on the final Sunday of the US Open. Evening matches in Zapopan fall after midnight in London.',
    source:'https://www.wtatennis.com/tournaments/2075/guadalajara-500/2027/', url:'https://guadalajaraopen.com/' },
  { id:'seoul-2027', name:'Korea Open', city:'Seoul', country:'South Korea', venue:'Olympic Park Tennis Center', lat:37.521, lng:127.13,
    category:'WTA 250', surface:'Hard', year:2027, start:'2027-09-20', end:'2027-09-26', status:'published',
    dateNote:'The women’s East Asian swing starts on the hard courts at Olympic Park. An evening session at 7pm in Seoul would start at 11am in London.',
    source:'https://www.wtatennis.com/tournaments/1024/seoul/2027/', url:'https://wtakoreaopen.com/' },
  { id:'chengdu-2027', name:'Chengdu Open', city:'Chengdu', country:'China', venue:'Sichuan International Tennis Center', lat:30.58, lng:103.95,
    category:'ATP 250', surface:'Hard', year:2027, start:'2027-09-22', end:'2027-09-28', status:'published',
    dateNote:'The first week in China splits the men’s tour between Chengdu and Hangzhou. Both finals fall on Tuesday.', source:atpCalendar, url:'https://chengduopentennis.com/' },
  { id:'hangzhou-2027', name:'Hangzhou Open', city:'Hangzhou', country:'China', venue:'Olympic Sports Expo Center Tennis Stadium', lat:30.23, lng:120.23,
    category:'ATP 250', surface:'Hard', year:2027, start:'2027-09-22', end:'2027-09-28', status:'published',
    dateNote:'Hangzhou opens the eastern leg of the Chinese swing. Look for the petal-shaped stadium by the Qiantang River.', source:atpCalendar, url:'https://www.hangzhouopen.com/en/tournament/venue' },
  { id:'laver-cup-2027', name:'Laver Cup', city:'Inglewood', country:'USA', venue:'Intuit Dome', lat:33.944, lng:-118.344,
    category:'Team tennis', surface:'Hard', indoor:true, year:2027, start:'2027-09-24', end:'2027-09-26', status:'published',
    dateNote:'Team Europe and Team World meet in Los Angeles for the tenth edition. The weekend includes singles and doubles.', source:'https://lavercup.com/news/2026/06/17/los-angeles-named-host-city-for-10th-edition-of-laver-cup-in-2027', url:'https://lavercup.com/' },
  { id:'beijing-2027', name:'China Open · ATP', city:'Beijing', country:'China', venue:'National Tennis Center', lat:40.02, lng:116.37,
    category:'ATP 500', surface:'Hard', year:2027, start:'2027-09-29', end:'2027-10-05', status:'published',
    dateNote:'The ATP final falls on Tuesday. The women’s draw continues at the same venue until Sunday.', source:atpCalendar, url:'https://www.chinaopen.com/en/' },
  { id:'beijing-wta-2027', name:'China Open · WTA', city:'Beijing', country:'China', venue:'National Tennis Center', lat:40.02, lng:116.37,
    category:'WTA 1000', surface:'Hard', year:2027, start:'2027-09-29', end:'2027-10-10', status:'published',
    dateNote:'Both Beijing draws open on the same day. The women’s final closes the first of two consecutive WTA 1000 events in China.',
    source:'https://www.wtatennis.com/tournaments/1020/beijing/2027/', url:'https://www.chinaopen.com/en/' },
  { id:'tokyo-2027', name:'Japan Open', city:'Tokyo', country:'Japan', venue:'Ariake Tennis Park', lat:35.636, lng:139.79,
    category:'ATP 500', surface:'Hard', year:2027, start:'2027-09-29', end:'2027-10-05', status:'published',
    dateNote:'Tokyo and Beijing share the same week. A 7pm start in Tokyo is 11am in London and 6pm in Beijing.', source:atpCalendar, url:'https://www.japanopentennis.com/atp/en/' },
  { id:'shanghai-2027', name:'Rolex Shanghai Masters', city:'Shanghai', country:'China', venue:'Qizhong Tennis Center', lat:31.04, lng:121.356,
    category:'ATP Masters 1000', surface:'Hard', year:2027, start:'2027-10-06', end:'2027-10-17', status:'published',
    dateNote:'The men’s draws come together in Shanghai for a twelve-day Masters. Check the order of play before setting a reminder.', source:atpCalendar, url:'https://en.rolexshanghaimasters.com/en/tournament/general-information' },
  { id:'wuhan-2027', name:'Wuhan Open', city:'Wuhan', country:'China', venue:'Optics Valley International Tennis Center', lat:30.47, lng:114.47,
    category:'WTA 1000', surface:'Hard', year:2027, start:'2027-10-11', end:'2027-10-17', status:'published',
    dateNote:'The tour moves from Beijing to Optics Valley. The Wuhan and Shanghai finals fall on the same Sunday.',
    source:'https://www.wtatennis.com/tournaments/1075/wuhan/2027/', url:'https://www.wuhanopentennis.com/' },
  { id:'osaka-2027', name:'Japan Women’s Open', city:'Osaka', country:'Japan', venue:'Morita Tennis Center Utsubo', lat:34.684, lng:135.49,
    category:'WTA 250', surface:'Hard', year:2027, start:'2027-10-18', end:'2027-10-24', status:'published',
    dateNote:'The first of two weeks in Japan starts in Utsubo Park. The players head east to Tokyo after the final.',
    source:'https://www.wtatennis.com/tournaments/405/osaka/2027/', url:'https://japanopentennis.com/wta/en/' },
  { id:'stockholm-2027', name:'Stockholm Open', city:'Stockholm', country:'Sweden', venue:'Kungliga Tennishallen', lat:59.35, lng:18.1,
    category:'ATP 250', surface:'Hard', indoor:true, year:2027, start:'2027-10-18', end:'2027-10-24', status:'published',
    dateNote:'The week after Shanghai, the tour moves indoors. Take the metro to Gärdet for the walk to the Royal Tennis Hall.', source:atpCalendar, url:'https://www.stockholmopen.se/en' },
  { id:'tokyo-wta-2027', name:'Toray Pan Pacific Open', city:'Tokyo', country:'Japan', venue:'Ariake Tennis Park', lat:35.636, lng:139.79,
    category:'WTA 500', surface:'Hard', year:2027, start:'2027-10-25', end:'2027-10-31', status:'published',
    dateNote:'The women return to Ariake after Osaka. London clocks go back on finals Sunday, when Tokyo moves from eight to nine hours ahead.',
    source:'https://www.wtatennis.com/tournaments/1056/tokyo/2027/', url:'https://www.wtatennis.com/tournaments/1056/tokyo/2027/' },
  { id:'basel-2027', name:'Swiss Indoors Basel', city:'Basel', country:'Switzerland', venue:'St. Jakobshalle', lat:47.54, lng:7.62,
    category:'ATP 500', surface:'Hard', indoor:true, year:2027, start:'2027-10-25', end:'2027-10-31', status:'published',
    dateNote:'The ATP main draw shares a week with Vienna. The full event at St. Jakobshalle opens on Saturday 23 October.', source:atpCalendar, url:'https://www.swissindoorsbasel.ch/en/' },
  { id:'vienna-2027', name:'Erste Bank Open', city:'Vienna', country:'Austria', venue:'Wiener Stadthalle', lat:48.202, lng:16.332,
    category:'ATP 500', surface:'Hard', indoor:true, year:2027, start:'2027-10-25', end:'2027-10-31', status:'published',
    dateNote:'The full event opens on 23 October. The main draw runs through the Sunday clock change, when Vienna and London both move back an hour.', source:atpCalendar, url:'https://www.erstebank-open.com/en/' },
  { id:'hong-kong-2027', name:'Hong Kong Tennis Open', city:'Hong Kong', country:'Hong Kong SAR', venue:'Victoria Park Tennis Centre', lat:22.282, lng:114.19,
    category:'WTA 250', surface:'Hard', year:2027, start:'2027-11-01', end:'2027-11-07', status:'published',
    dateNote:'Outdoor tennis in Victoria Park, beside Causeway Bay. The tournament shares its week with the indoor Paris Masters.',
    source:'https://www.wtatennis.com/tournaments/1074/hong-kong/2027/', url:'https://www.hktennisopen.hk/en/' },
  { id:'paris-masters-2027', name:'Rolex Paris Masters', city:'Paris', country:'France', venue:'Plenitude Arena, La Défense', lat:48.895, lng:2.23,
    category:'ATP Masters 1000', surface:'Hard', indoor:true, year:2027, start:'2027-11-01', end:'2027-11-07', status:'published',
    dateNote:'The tour returns to Paris for indoor hard courts at La Défense. The singles final falls on Sunday 7 November.', source:atpCalendar, url:'https://www.rolexparismasters.com/en/' },
];

export type TournamentFilter = 'all' | 'slams' | 'wta' | 'london' | 'sunshine' | 'clay' | 'grass' | 'usa' | 'north' | 'oceania' | 'gulf' | 'asia' | 'south' | 'africa' | 'indoor' | 'sessions' | 'players';

// Match each word independently, including unaccented city names such as Montreal.
/** A tournament spanning two months belongs to both diary pages. */
export function tourMonths(events:Tournament[]) {
  const months=new Set<string>();
  for (const event of events) {
    if (!event.start || !event.end) continue;
    const month = new Date(event.start.slice(0,7)+'-01T00:00:00Z');
    while (month.getTime()<=Date.parse(event.end)) {
      months.add(month.toISOString().slice(0,7));
      month.setUTCMonth(month.getUTCMonth()+1);
    }
  }
  return [...months].sort();
}

export const sunshineStop=(t:Tournament)=>t.category==='ATP & WTA 1000'&&(t.city==='Indian Wells'||t.city==='Miami Gardens');
export const tourPair=(t:Tournament)=>t.clubId?'London grass':sunshineStop(t)?'Sunshine Double':
  t.id==='charleston-2027'||t.id==='houston-2027'?'US clay week':undefined;
export const alpineStop=(t:Tournament)=>t.city==='Gstaad'||t.city==='Kitzbühel';

const normalise=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
function tourEntry(t:Tournament){
  return normalise([t.name,t.city,t.country,t.venue,t.category,t.surface,alpineStop(t)?'Alps Alpine':'',tourPair(t),wtaLinks(t)?'WTA':'',t.indoor?'indoor':''].join(' '));
}

// Keep a multi-word search on the same team. The matched roster also opens in the event panel.
export function matchedTeam(t:Tournament,query:string){
  if(!t.teams||!query.trim())return;
  const entry=tourEntry(t);
  const search=normalise(query);
  const group=search.match(/\bgroup ([a-z])\b/);
  const terms=search.replace(group?.[0]??'','').split(' ').filter(term=>term&&!entry.includes(term));
  if(!terms.length&&!group)return t.teams.find(team=>normalise(team.country)===search);
  return t.teams.find(team=>{
    if(group&&team.group.toLowerCase()!==group[1])return false;
    const country=normalise(team.country+(team.country==='USA'?' United States':''));
    const names=terms.filter(term=>!country.includes(term));
    return team.players.split(', ').some(player=>names.every(term=>normalise(player).includes(term)));
  });
}

export function matchedEntry(t:Tournament,query:string){
  if(!t.entries)return;
  const entry=tourEntry(t);
  const terms=normalise(query).split(' ').filter(term=>term&&!entry.includes(term));
  if(terms.length)return t.entries.find(player=>terms.every(term=>normalise(player).includes(term)));
}

export function searchTournaments(events:Tournament[],query:string):Tournament[] {
  const terms=normalise(query).split(' ').filter(Boolean);
  if(!terms.length)return events;
  return events.filter(t=>{
    const entry=tourEntry(t);
    return terms.every(term=>entry.includes(term))||!!matchedTeam(t,query)||!!matchedEntry(t,query);
  });
}

// Only edition-specific WTA pages have stable draw and player tabs.
export function wtaLinks(event:Tournament) {
  const prefix='https://www.wtatennis.com/tournaments/';
  const root=event.wta??event.source;
  if(!root.startsWith(prefix)||!root.endsWith('/'+event.year+'/'))return null;
  return {draws:root+'draws/',players:root+'player-list/'};
}

export function readTourFavourites(raw:string|null):string[] {
  try {
    const ids:unknown=JSON.parse(raw??'[]');
    return Array.isArray(ids)?tournaments.filter(t=>ids.includes(t.id)).map(t=>t.id):[];
  } catch { return []; }
}

export function tournamentRegion(event:Tournament): 'world' | 'europe' | 'north' | 'oceania' | 'gulf' | 'asia' | 'south' | 'africa' {
  if(event.country==='Morocco') return 'africa';
  if(['China','Japan','South Korea','Hong Kong SAR'].includes(event.country)) return 'asia';
  if(['Argentina','Brazil','Chile'].includes(event.country)) return 'south';
  if(event.country==='UAE'||event.country==='Qatar') return 'gulf';
  if(event.country==='Australia'||event.country==='New Zealand') return 'oceania';
  if(['Canada','Mexico','USA'].includes(event.country)) return 'north';
  return ['UK','France','Italy','Spain','Croatia','Sweden','Switzerland','Austria','Germany','Netherlands'].includes(event.country)?'europe':'world';
}

const tourZones: Record<string,string> = {
  // Morocco has kept GMT since 20 Sep 2026. Older Casablanca data still adds an hour for these 2027 events.
  // https://siamaroc.onda.ma/eaip/GEN/GEN2.1.pdf
  Marrakech:'UTC', Rabat:'UTC',
  Gstaad:'Europe/Zurich', 'Kitzbühel':'Europe/Vienna',
  Berlin:'Europe/Berlin','Bad Homburg':'Europe/Berlin',
  Seoul:'Asia/Seoul', Wuhan:'Asia/Shanghai', Osaka:'Asia/Tokyo', 'Hong Kong':'Asia/Hong_Kong',
  Chengdu:'Asia/Shanghai', Hangzhou:'Asia/Shanghai', Beijing:'Asia/Shanghai', Shanghai:'Asia/Shanghai', Tokyo:'Asia/Tokyo',
  'Mérida':'America/Merida', Monterrey:'America/Monterrey', Guadalajara:'America/Mexico_City',
  Acapulco:'America/Mexico_City', 'Los Cabos':'America/Mazatlan',
  Toronto:'America/Toronto', 'Montréal':'America/Toronto',
  'Buenos Aires':'America/Argentina/Buenos_Aires','Rio de Janeiro':'America/Sao_Paulo',Santiago:'America/Santiago',
  'Abu Dhabi':'Asia/Dubai', Doha:'Asia/Qatar', Dubai:'Asia/Dubai',
  Perth:'Australia/Perth', Sydney:'Australia/Sydney', Brisbane:'Australia/Brisbane', Auckland:'Pacific/Auckland',
  Canberra:'Australia/Sydney', Hobart:'Australia/Hobart', Adelaide:'Australia/Adelaide',
  Birmingham:'Europe/London', Ilkley:'Europe/London', Nottingham:'Europe/London', Eastbourne:'Europe/London',
  London:'Europe/London', Melbourne:'Australia/Melbourne', 'Indian Wells':'America/Los_Angeles',
  'Delray Beach':'America/New_York', Houston:'America/Chicago', Washington:'America/New_York', 'Winston-Salem':'America/New_York',
  Frisco:'America/Chicago', Inglewood:'America/Los_Angeles', Charleston:'America/New_York', Mason:'America/New_York',
  'New York':'America/New_York', 'Miami Gardens':'America/New_York', Madrid:'Europe/Madrid',
  Barcelona:'Europe/Madrid', Munich:'Europe/Berlin', Geneva:'Europe/Zurich', Hamburg:'Europe/Berlin',
  Rosmalen:'Europe/Amsterdam', Rotterdam:'Europe/Amsterdam', Stuttgart:'Europe/Berlin', Halle:'Europe/Berlin', 'Santa Ponça':'Europe/Madrid',
  Umag:'Europe/Zagreb', 'Båstad':'Europe/Stockholm', Stockholm:'Europe/Stockholm', Basel:'Europe/Zurich', Vienna:'Europe/Vienna',
  Montpellier:'Europe/Paris', Rouen:'Europe/Paris', Strasbourg:'Europe/Paris', Paris:'Europe/Paris', 'Roquebrune-Cap-Martin':'Europe/Paris', Rome:'Europe/Rome',
  Turin:'Europe/Rome', Bologna:'Europe/Rome',
};

export function tourClock(city:string, now:number) {
  return new Intl.DateTimeFormat('en-GB',{timeZone:tourZones[city],weekday:'short',hour:'2-digit',minute:'2-digit'}).format(now);
}

/** Convert a visitor-entered venue time, using offsets on the match date.
 * A skipped or repeated clock time on a DST change has no unique answer. */
export function sessionInstant(event:Tournament, date:string, time:string):number|null {
  if (!event.start || !event.end || date<event.start || date>event.end) return null;
  return civilInstant(tourZones[event.city],date,time);
}

/** Dates belong to the host city, including starts that fall a day earlier in London. */
export function nextTourSession(event:Tournament,now:number) {
  for(const date of Object.keys(event.sessions??{}).sort()){
    for(const time of event.sessions![date]){
      const instant=sessionInstant(event,date,time);
      if(instant!==null&&instant>=now)return {date,time};
    }
  }
}

export function civilInstant(zone:string, date:string, time:string):number|null {
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const wall=Date.parse(date+'T'+time+':00Z');
  if(!zone || !Number.isFinite(wall)) return null;
  const clock=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:zone});
  const local=(ms:number)=>civilDay(ms,zone)+'T'+clock.format(ms);
  const candidates=new Set<number>();
  for (const sample of [wall-86400000,wall+86400000]) {
    const offset=Date.parse(local(sample)+':00Z')-sample;
    const instant=wall-offset;
    if(local(instant)===date+'T'+time) candidates.add(instant);
  }
  return candidates.size===1 ? [...candidates][0] : null;
}

const londonClock=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/London'});
export function londonStartLabel(event:Tournament, date:string, time:string) {
  const instant=sessionInstant(event,date,time);
  if(instant===null)return null;
  const day=civilDay(instant,'Europe/London');
  return londonClock.format(instant)+(day>date?' +1 day':day<date?' −1 day':'');
}

export function sessionInLondon(event:Tournament, date:string, time:string) {
  const instant=sessionInstant(event,date,time);
  if(instant===null)return null;
  return new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',weekday:'short',
    day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(instant);
}

const days = new Map<string,Intl.DateTimeFormat>();
function civilDay(now: number, zone:string) {
  if (!days.has(zone)) days.set(zone,new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}));
  const parts = days.get(zone)!.formatToParts(now);
  const part = (type: string) => parts.find(p=>p.type===type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function londonDate(now = new Date()) {
  return civilDay(now.getTime(),'Europe/London');
}

// Compare the closing day in the host city, even if London is already on Monday.
function eventDay(t:Tournament, now:string|number) {
  return typeof now==='string' ? now : civilDay(now,tourZones[t.city]);
}

export function upcomingTournaments(now: string | number, filter: TournamentFilter = 'all'): Tournament[] {
  return tournaments.filter(t => {
    const today=eventDay(t,now);
    return (t.end ? t.end >= today : t.year >= Number(today.slice(0,4))) &&
    (filter==='all' || (filter==='players' && (t.directory || wtaLinks(t))) || (filter==='wta' && !!wtaLinks(t)) || (filter==='sessions' && t.sessions) || (filter==='indoor' && t.indoor) || (filter==='slams' && t.category==='Grand Slam') ||
      ((filter==='asia'||filter==='oceania'||filter==='gulf'||filter==='south'||filter==='africa'||filter==='north') && tournamentRegion(t)===filter) || (filter==='usa' && t.country==='USA') || (filter==='london' && t.city==='London') || (filter==='grass' && t.surface==='Grass') || (filter==='clay' && t.surface==='Clay') ||
      (filter==='sunshine' && sunshineStop(t)));
  })
    .sort((a,b)=>(a.start??`${a.year}-12-31`).localeCompare(b.start??`${b.year}-12-31`));
}

export function tournamentDates(t: Tournament): string {
  if(!t.start || !t.end) return `${t.year} · dates to be confirmed`;
  const fmt = new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  return fmt.formatRange(new Date(`${t.start}T12:00:00Z`),new Date(`${t.end}T12:00:00Z`));
}

export function tournamentStatus(t: Tournament, now: string | number): string {
  const today=eventDay(t,now);
  if(t.status==='unconfirmed') return 'Dates to come';
  if(t.end! < today) return 'Finished';
  if(t.status==='provisional') return 'Provisional dates';
  if(t.start! <= today) return 'In progress';
  const days=Math.round((Date.parse(t.start!) - Date.parse(today))/86400000);
  return days===1?'Starts tomorrow':`In ${days} days`;
}
