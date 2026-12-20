import { hubServices } from './hub.ts';
import { civilInstant, londonDate } from './tennisAtlas.ts';

/** Operator handoffs for existing mapped parks. Keep these out of Better's slot feed. */
const camden='https://camdenactive.camden.gov.uk/';
const regents='https://sportsandleisure.royalparks.org.uk/';
const royalBookings='https://sportsandleisureroyalparks.bookings.flow.onl/';
const yorkBridge='location/the-regents-park-courts';
const clubspark='https://clubspark.lta.org.uk/';
const hill=clubspark+'ParliamentHillFieldsTennisCourts/';
const city='https://www.cityoflondon.gov.uk/services/health-and-wellbeing/golden-lane-sport-fitness';
const hackney='https://www.hackneytennis.co.uk/';
const spin='https://www.spintennisapp.com/court/';
const hackneyRelease={time:'22:00',source:hackney+'booking/court-booking-terms-and-conditions/'};
const doubles={label:'Social doubles at Clissold Park',detail:'Seasonal groups and weekly drop-ins in Clissold Park',url:hackney+'adults/social-doubles-bookings-2/'};
const singles={label:'Hackney Spin singles league',detail:'Find an opponent at your level and arrange a match in Hackney',url:hackney+'adult-competition/'};
const adultSessions={label:'Adult session calendar',detail:'Meet other players at Tennis for All group sessions. Choose your park and level.',url:clubspark+'TennisforAll1/Coaching/Adult?PageView=Calendar'};
const northLondonGear={shopId:'north-london-stringing',shopTitle:'North London Stringing',shopDetail:'Off-site restringing in N14 · Ask about collection'};
const haringeyLeague={label:'Haringey Tennis League',detail:'Find local opponents and check the next round on Spin',url:'https://www.spintennisapp.com/leagues/haringey'};
const finsburyBooking=clubspark+'FinsburyPark/Booking/BookByDate';

export const parkGuides=[
  {
    spin:spin+'clissold-park-hackney',
    id:'clissold-park', name:'Clissold Park', borough:'Hackney', operator:'Hackney Tennis',
    booking:clubspark+'ClissoldParkHackney/Booking/BookByDate',
    note:'Book through Hackney Tennis. For a junior booking, contact the pavilion. Only authorised coaches may teach here.',
    info:hackney+'booking/clissold-park-courts/',infoLabel:'Court facilities & racquet hire',
    players:doubles, morePlayers:singles, release:hackneyRelease,
    lessons:{label:'Adult courses',detail:'Compare levels and find a Hackney Tennis course',url:hackney+'adults/adult-courses/'},
    shopId:'hackney-tennis-shop',shopTitle:'Clissold Park pavilion',shopDetail:'Racquet and ball hire, shop & restringing',
  },
  {
    spin:spin+'finsbury-park-islington',
    id:'finsbury-park', name:'Finsbury Park', borough:'Haringey', operator:'Finsbury Park Tennis',
    sessions:adultSessions,...northLondonGear,
    booking:finsburyBooking, release:{time:'00:00',source:finsburyBooking},
    note:'Pay and play up to seven days ahead. Check whether your booking needs floodlights and allow for the extra charge.',
    info:clubspark+'FinsburyPark/',
    morePlayers:haringeyLeague,
    players:{label:'North London Lob-sters',detail:'Monday for advanced players and Sunday for all levels. Join through Spond.',url:clubspark+'TennisforAll1/Lobsters'},
    lessons:{label:'Group coaching',detail:'Junior and adult programmes in Finsbury Park',url:clubspark+'FinsburyPark/Coaching'},
  },
  {
    spin:spin+'golden-lane-leisure-centre-islington',
    id:'golden-lane', name:'Golden Lane Estate', borough:'City of London', operator:'City of London',
    booking:city, bookingLabel:'Check court hours & booking instructions', info:city,
    note:'The outdoor courts remain open during the centre refurbishment. Choose a time under Plan a hit to draft an email at least 48 hours ahead. Wait for the City to confirm.',
    players:{label:'Find a partner',detail:'Explore the LTA’s player and league options',url:'https://www.lta.org.uk/play/how-to-find-a-tennis-partner/'},
    lessons:{label:'Find a local coach',detail:'Search the LTA directory and agree a venue with your coach',url:'https://www.lta.org.uk/play/find-a-coach/'},
  },
  {
    spin:spin+'joe-white-gardens-hackney',
    id:'aske-gardens',name:'Joe White Gardens',formerName:'Aske Gardens',borough:'Hackney',operator:'Hackney Tennis',
    booking:clubspark+'AskeGardens/Booking/BookByDate',info:hackney+'booking/joe-white-gardens/',
    note:'Formerly Aske Gardens, near Old Street. The single hard court has no floodlights. Only authorised Hackney Tennis coaches can teach here.',
    juniorPhone:'020 8800 0680',
    players:singles, morePlayers:doubles, release:hackneyRelease,
    lessons:{label:'Hackney Tennis coaches',detail:'Check individual lesson availability with the coaching team',url:hackney+'about/coaches/'},
    shopId:'hackney-tennis-shop',shopTitle:'Hackney Tennis Shop',shopDetail:'Racquets, grips and restringing at Clissold Park, off site',
  },
  {
    spin:spin+'parliament-hill-fields-camden',
    id:'parliament-hill', name:'Parliament Hill', borough:'Camden', operator:'Parliament Hill Fields',infoLabel:'Register for Pay & Play',
    booking:hill+'Booking/bookbycourt',
    note:'Choose a free Pay & Play package before booking. It gives you one day’s advance access. Court fees apply.',
    info:hill+'Membership/Join',
    players:{label:'Singles league',detail:'Find opponents and arrange your own matches',url:hill+'TennisLeague'},
    lessons:{label:'Lessons & courses',detail:'Private coaching and group sessions for adults and juniors',url:hill+'Coaching'},
  },
  {
    spin:spin+'regents-park-westminster',
    id:'regents-park', name:"The Regent's Park", borough:'Westminster', operator:'The Royal Parks', release:{time:'07:00',source:regents+'faqs'},
    booking:royalBookings+yorkBridge+'/tennis',bookingLabel:'York Bridge tennis timetable',
    info:regents+'regents-park/sports-activities',
    note:'Book up to seven days ahead. Select a day under Plan a hit to open that date at York Bridge. Racquets are available to hire. Bring or buy balls.',
    morePlayers:{label:'Weekly classes & socials',detail:'Choose match play, coaching or a social session at York Bridge',url:royalBookings+yorkBridge+'/classes'},
    sessions:{label:'Tennis courses',detail:'Compare courses and levels at The Courts',url:royalBookings+'courses/'+yorkBridge},
    players:{label:'Social tennis tournaments',detail:'Browse the adult programme at The Courts',url:regents+'regents-park/sports-activities/adult-tennis'},
    lessons:{label:'Private lessons',detail:'Find a coach and enquire about a session',url:regents+'private-coaching'},
    shopId:'all-things-tennis-regents',shopTitle:'All Things Tennis',shopDetail:'Buy gear here or hire a racquet from The Royal Parks',
  },
  {
    spin:spin+'stationers-park-haringey',
    id:'stationers-park', name:'Stationers Park', borough:'Haringey', operator:'Haringey Tennis',
    sessions:adultSessions,...northLondonGear,
    booking:clubspark+'StationersPark/Booking/BookByDate',info:clubspark+'StationersPark',
    note:'The two courts have no floodlights. Haringey lists free play on weekdays before 4pm. Check the booking sheet for a space.',
    players:{label:'Find a partner',detail:'Explore the LTA’s partner and league options',url:'https://www.lta.org.uk/play/how-to-find-a-tennis-partner/'},
    morePlayers:haringeyLeague,
    lessons:{label:'Tennis for All',detail:'Group lessons, individual coaching and holiday camps',url:clubspark+'StationersPark/Coaching'},
  },
  {
    spin:spin+'waterlow-park-haringey',
    id:'waterlow-park', name:'Waterlow Park', borough:'Camden', operator:'Camden Active',
    booking:camden+'sports/waterlow/',bookingLabel:'All courts & prices',info:camden+'terms/',infoLabel:'Booking terms',
    // Camden uses separate calendar pages. Never infer a physical court from the map order.
    calendars:[187,188,190,191,192,193].map((id,i)=>camden+'courses/detail/'+id+'/waterlow-park-tennis-court-'+(i+1)+'/'),
    note:'Choose one of six court calendars. The courts open at 8am and close an hour before the park. Enter from Swain’s Lane or Highgate Hill.',
    players:{label:'Adult group sessions',detail:'Meet other players through Tennis Xpress and group coaching',url:clubspark+'TennHicksCoaching/Coaching/Adult'},
    lessons:{label:'Lessons with Alex Hicks',detail:'Private coaching at Waterlow Park and Parliament Hill',url:'https://tennhicks.co.uk/'},
  },
];
export function parkCoach(id:string) {
  if(id==='finsbury-park'||id==='stationers-park'){
    const team=hubServices.find(s=>s.id==='tennis-for-all');
    if(team)return {...team,url:clubspark+'TennisforAll1/MeettheTeam'};
  }
  if(id==='clissold-park'||id==='aske-gardens'){
    return {id:'hackney-team',kind:'coaching' as const,venueId:id,name:'Hackney Tennis',email:'headcoach@hackneytennis.co.uk',url:hackney+'about/coaches/'};
  }
  if(id==='waterlow-park'||id==='parliament-hill') {
    return {id:'tennhicks',kind:'coaching' as const,venueId:id,name:'Alex Hicks',email:'alex@tennhicks.co.uk',url:'https://tennhicks.co.uk/'};
  }
}

export type ParkGuide = typeof parkGuides[number];
// Flow accepts a London date on the tennis timetable. Other providers own date selection.
export function parkBookingLink(park:ParkGuide,stamp?:number){
  return park.id==='regents-park'&&stamp!==undefined
    ? park.booking+'/'+londonDate(new Date(stamp))+'/by-time'
    : park.booking;
}
export const parkGuide=(id?:string)=>parkGuides.find(p=>p.id===id);

const shortDate=new Intl.DateTimeFormat('en-GB',{timeZone:'UTC',weekday:'short',day:'numeric',month:'short'});

// These operators release one calendar week ahead. Resolve each opening on the
// London clock separately so the hour stays fixed across the BST change.
export function nextParkRelease(park:ParkGuide,now:number) {
  if(!park.release)return null;
  const {time,source}=park.release;
  const today=Date.parse(londonDate(new Date(now)));
  for(const day of [today,today+86400000]){
    const instant=civilInstant('Europe/London',new Date(day).toISOString().slice(0,10),time);
    if(instant!==null&&instant>now){
      // Match localWeek’s UTC noon date keys, including at the BST boundary.
      const playStamp=day+7*86400000+12*3600000;
      return {instant,time,source,day:shortDate.format(day),playDay:shortDate.format(playStamp),playStamp,
        alertMinutes:instant-now>600000?10:0};
    }
  }
  return null;
}

// The City accepts requests manually. Opening hours are not a vacancy check.
export function goldenLaneRequest(start:number, now:number) {
  if(start-now < 48*3600000) return {note:'Choose a start at least 48 hours away to request a court.'};
  const date = new Date(start);
  const london = {timeZone:'Europe/London'};
  const parts = new Intl.DateTimeFormat('en-GB',{...london,weekday:'short',month:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date);
  const part = (key:string) => parts.find(p=>p.type===key)!.value;
  const day=part('weekday'), month=Number(part('month'));
  const summer=month>=4&&month<=9&&day!=='Sat'&&day!=='Sun';
  const open=day==='Sun'?10:summer?8:9, close=summer?20:16;
  const minutes=Number(part('hour'))*60+Number(part('minute'));
  const hours='Bank holiday hours are 10:00–16:00. Check the City’s page before sending.';
  if(minutes<open*60||minutes+60>close*60) {
    return {note:`Choose an hour between ${open}:00 and ${close}:00. ${hours}`};
  }
  const when=date.toLocaleString('en-GB',{...london,dateStyle:'full',timeStyle:'short'});
  const body=`Hello, could I book a tennis court at Golden Lane Estate for one hour on ${when} (London time)? Please let me know whether a court is available. Thank you.`;
  return {note:hours,url:'mailto:gllc@cityoflondon.gov.uk?subject=Tennis%20Booking&body='+encodeURIComponent(body)};
}
