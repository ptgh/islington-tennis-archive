/** Operator handoffs for existing mapped parks. Keep these out of Better's slot feed. */
const clubspark='https://clubspark.lta.org.uk/';
const hill=clubspark+'ParliamentHillFieldsTennisCourts/';
const hackney='https://www.hackneytennis.co.uk/';
export const parkGuides=[
  {
    id:'clissold-park', name:'Clissold Park', borough:'Hackney', operator:'Hackney Tennis',
    booking:clubspark+'ClissoldParkHackney/Booking/BookByDate',
    note:'Book through Hackney Tennis. For a junior booking, contact the pavilion. Only authorised coaches may teach here.',
    info:hackney+'booking/clissold-park-courts/',
    players:{label:'Social doubles',detail:'Seasonal groups and weekly drop-ins at Clissold Park',url:hackney+'adults/social-doubles-bookings-2/'},
    lessons:{label:'Adult courses',detail:'Compare levels and find a Hackney Tennis course',url:hackney+'adults/adult-courses/'},
    shopId:'hackney-tennis-shop',
  },
  {
    id:'finsbury-park', name:'Finsbury Park', borough:'Haringey', operator:'Finsbury Park Tennis',
    booking:clubspark+'FinsburyPark/Booking/BookByDate',
    note:'Pay and play up to seven days ahead. Check whether your booking needs floodlights and allow for the extra charge.',
    info:clubspark+'FinsburyPark/',
    players:{label:'North London Lob-sters',detail:'Monday for advanced players and Sunday for all levels. Join through Spond.',url:clubspark+'TennisforAll1/Lobsters'},
    lessons:{label:'Group coaching',detail:'Junior and adult programmes in Finsbury Park',url:clubspark+'FinsburyPark/Coaching'},
  },
  {
    id:'parliament-hill', name:'Parliament Hill', borough:'Camden', operator:'Parliament Hill Fields',
    booking:hill+'Booking/bookbycourt',
    note:'Choose a free Pay & Play package before booking. It gives you one day’s advance access. Court fees apply.',
    info:hill+'Membership/Join',
    players:{label:'Singles league',detail:'Find opponents and arrange your own matches',url:hill+'TennisLeague'},
    lessons:{label:'Lessons & courses',detail:'Private coaching and group sessions for adults and juniors',url:hill+'Coaching'},
  },
];
export type ParkGuide = typeof parkGuides[number];
export const parkGuide=(id?:string)=>parkGuides.find(p=>p.id===id);
