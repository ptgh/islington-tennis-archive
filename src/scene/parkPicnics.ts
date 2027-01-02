// Illustrative spots on open grass, keyed to the source park, so a lawn and
// its visitors stream together. The clearance test also checks adjacent cells.
export const picnicSites:Record<string,number[][]>={
 '99426480':[[-131.11,-196.87],[-133.64,-198.85]], // Archway Park
 '27815140':[[36.17,47.11],[33.75,44.68]], // Arundel Square
 '-191171300':[[18.24,130.19],[20.73,127.88],[25.01,127.02]], // Barnard Park
 '27929742':[[28.17,80.56]], // Barnsbury Square
 '30197903':[[-38.86,101.39],[-36.14,102.82]], // Bingfield Park
 '17999028':[[-57.65,24.8],[-61.39,23.68],[-56.94,22.12]], // Caledonian Park
 '4481793':[[180.45,-135.92],[174.69,-134.93],[193.03,-128.39]], // Clissold Park
 '34115411':[[-64.82,-173.52],[-61.97,-168.7]], // Cornwallis Square
 '452334990':[[-53.73,-275.97],[-52.3,-266.36]], // Crouch Hill Park
 '23023338':[[-165.07,-145.91],[-168.45,-136.24]], // Dartmouth Park
 '40009374':[[-82.73,-165.62]], // Davenant Road Park
 '43312362':[[-17.81,141.57]], // Edward Square
 '5260188':[[-72.41,-235.93],[-74.23,-239.89],[-76.89,-240.96]], // Elthorne Park
 '4097476':[[85.95,-250.01],[91.28,-252.1],[87.86,-246.97]], // Finsbury Park
 '1424374769':[[196.37,314.38],[198.6,308.85]], // Finsbury Square
 '34022680':[[-110.29,-121.84]], // Foxham Gardens
 '27548053':[[64.93,119.3]], // Gibson Square
 '23023376':[[-158.81,-177.81],[-161.48,-176.42]], // Girdlestone Park
 '67384696':[[115.75,189.63]], // Graham Street Park
 '-187941210':[[98.83,-30.36]], // Highbury Fields, north
 '-187941211':[[77.57,2.68],[88.73,-4.06],[80.49,-5.91]], // Highbury Fields
 '42999282':[[-106.2,-228.89],[-110.64,-225.23]], // Hillside Park
 '56131942':[[40.02,-122.99]], // Isledon Gardens
 '4969113':[[81.72,139.99]], // Islington Green
 '6008841':[[212.93,227.79]], // Joe White Gardens
 '34083497':[[109.39,241.09],[108.31,237.17]], // King Square Gardens
 '25654294':[[12.48,-116.17]], // Kinloch Gardens
 '27815149':[[67.32,44.76],[63.2,45.43]], // Laycock Green
 '260459643':[[-37.84,29.4]], // Market Road Garden
 '1370933174':[[207.18,47.56]], // Mitchison Baxter Park
 '40253205':[[150.38,99.17]], // Morton Road Park
 '51166448':[[205.34,-24.07]], // Newington Green
 '163810590':[[160.59,43.62]], // Nightingale Park
 '16648893':[[17.69,5.75],[21.01,6.47],[24.65,1.33]], // Paradise Park
 '34182313':[[150.56,254.55]], // Radnor Street Open Space
 '5122303':[[188.36,114.53],[187.61,118.95],[182.35,120.01]], // Rosemary Gardens
 '30049289':[[-41.97,-134.87]], // Royal Northern Gardens
 '-21911750':[[43.98,259.62],[47,258.66]], // Spa Fields
 '228005551':[[178.59,36.67],[180.4,31.47]], // St Paul's Park
 '30073418':[[30.25,111.57]], // Thornhill Road Gardens
 '16320738':[[-0.16,100.22],[-0.23,97.46]], // Thornhill Square
 '329742885':[[-88.03,-144.37],[-91.2,-140.55],[-92.78,-132.59]], // Whittington Park
 '30901942':[[-19.34,-191.68],[-25.18,-196.28],[-16.82,-196.31]], // Wray Crescent
}

type PaintBox=(colour:string,x:number,y:number,z:number,w:number,h:number,d:number,angle:number,pitch?:number)=>void
const blankets=['#ad5252','#4f8295','#d49243','#668d78']
const tops=['#e5b651','#587ca6','#408682','#cb6c56','#ece2cd']
const faces=['#b67b53','#dfb186','#8d5c45','#edbf99']

/** The bench faces local -X. Keep the shoes and book inside its checked footprint. */
export function addBenchReader({x,z,heading,park}:{x:number;z:number;heading:number;park:boolean},paint:PaintBox){
 const angle=heading+Math.PI/2,c=Math.cos(angle),s=Math.sin(angle)
 const seed=Math.abs(Math.round(x*1231+z*1979)),offset=seed%2?.032:-.032
 const coat=tops[seed%tops.length],skin=faces[(seed>>>4)%faces.length]
 function box(colour:string,u:number,y:number,v:number,w:number,h:number,d:number,pitch=0){
  paint(colour,x+c*u+s*(v+offset),y,z-s*u+c*(v+offset),w,h,d,angle,pitch)
 }
 box('#364555',-.011,.056,0,.044,.016,.035)
 for(const side of [-1,1]){
  box('#364555',-.03,.03,side*.011,.014,.044,.014)
  box('#eee2c9',-.034,.006,side*.011,.021,.011,.015)
  box(coat,-.016,.084,side*.022,.037,.013,.012,.52)
 }
 box(coat,.001,.085,0,.027,.048,.037,.15)
 box(skin,-.007,.119,0,.021,.023,.022,.25)
 box(seed%3?'#49342d':'#bca088',-.004,.129,0,.024,.013,.024,.25)
 box('#ae5042',-.033,.08,0,.024,.005,.044,-.59)
 for(const side of [-1,1])box('#fcf4dc',-.031,.083,side*.01,.022,.003,.019,-.59)
 if(park&&seed%3===1){
  // A small dog sitting on the free side of the seat, facing the path.
  const v=-offset*2.4,fur=seed&4?'#b77842':'#644837',cream='#f0dfba'
  box(fur,.002,.059,v,.034,.023,.026)
  box(fur,-.01,.071,v,.021,.036,.022,.22)
  box('#bb4838',-.013,.083,v,.022,.006,.025)
  box(fur,-.016,.095,v,.025,.022,.025)
  box(cream,-.03,.091,v,.013,.01,.014)
  box('#2a2827',-.037,.094,v,.005,.006,.007)
  for(const side of [-1,1]){
   box('#422f25',-.012,.095,v+side*.013,.014,.022,.006,-.18)
   box(cream,-.019,.058,v+side*.008,.011,.023,.008)
  }
 }
}

/** Shared painted boxes, with no extra scene objects or animation clock. */
export function addParkPicnics(parkId:number|string,paint:PaintBox){
 for(const [x,z] of picnicSites[parkId]??[]){
  const seed=Math.abs(Math.round(x*1231+z*1979)),angle=seed*2.39996
  const c=Math.cos(angle),s=Math.sin(angle)
  function box(colour:string,u:number,y:number,v:number,w:number,h:number,d:number,pitch=0){
   paint(colour,x+c*u+s*v,y,z-s*u+c*v,w,h,d,angle,pitch)
  }
  // Trade the hamper and rug trim for a striped sunshade on some lawns.
  // The pole sits between the seats, beyond the visitors' outstretched feet.
  const cream='#f2e5c8'
  box(blankets[seed%4],0,-.001,0,.25,.006,.186)
  if(seed%3===0){
   box('#83512d',0,.094,.069,.006,.188,.006)
   const stripe=['#c55644','#368481','#df9d3a'][(seed>>>5)%3]
   for(const side of [-1,1])for(const row of [-1,1])
    box(row===side?stripe:cream,side*.038,.172,.069+row*.032,.082,.005,.064,-side*.34)
  }else{
   for(const side of [-1,1])box(cream,side*.104,.003,0,.011,.002,.186)
   box('#b37b44',.026,.016,-.066,.047,.028,.035)
   box('#dab279',.026,.031,-.066,.05,.005,.038)
   box('#426e75',-.017,.018,-.064,.013,.032,.013)
  }

  // Two offset seats, knees lifted and forearms resting on the legs.
  for(const side of [-1,1]){
   const u=side*.082,v=side*.029,choice=seed+side
   const top=tops[choice%tops.length],trousers=choice%3?'#354b5b':'#957b62'
   box(top,u,.04,v,.036,.06,.046,-side*.09)
   box(faces[(choice>>>1)%4],u,.081,v,.028,.028,.029)
   box(choice%3?'#45332e':'#83523a',u+side*.003,.094,v,.03,.014,.032)
   for(const limb of [-1,1]){
    const leg=v+limb*.012
    box(trousers,u-side*.019,.02,leg,.044,.018,.019,-side*.42)
    box(trousers,u-side*.051,.021,leg,.036,.014,.016,side*.5)
    box(cream,u-side*.072,.01,leg,.021,.015,.017)
    box(top,u-side*.017,.047,v+limb*.025,.046,.015,.014,side*.59)
   }
  }
 }
}
