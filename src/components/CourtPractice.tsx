import { CourtConnections } from './CourtConnections'
import type { MessageKind } from '../data/courtMessages'
import type { LocalActions } from './AtlasLocal'
import { CloseButton } from './CloseButton';
import { useLayoutEffect, useRef, useState } from 'react'
import { Icon } from './Icon'
import { parseRacquetProfile, RACQUET_PROFILE_KEY, racquets } from '../data/racquets'
import './CourtPractice.css'

type Drill = 'serve' | 'rally'
const patterns = {
  serve: [
    { name:'Wide serve, open court', goal:'I’d like to practise serving wide and volleying into the open court.', detail:'Serve wide, follow the ball in and split step as your partner hits. Volley into the open court before the return bounces.', target:{x:15,y:43,w:20,h:32}, player:{x:68,y:147}, landing:{x:24,y:57}, path:'M68 143 Q58 91 24 57',
      volley:{path:'M51 105 Q61 64 76 21', landing:{x:76,y:21}} },
    { name:'Serve towards the T', goal:'I’d like to practise serving down the T and recovering for the next shot.', detail:'Aim nearer the centre line. Reset your feet after the serve and prepare to meet the return from a balanced position.', target:{x:33,y:43,w:16,h:32}, player:{x:68,y:147}, landing:{x:43,y:51}, path:'M68 143 Q61 98 43 51' },
  ],
  rally: [
    { name:'Deep crosscourt backhand', goal:'I’d like to practise hitting a deep crosscourt backhand and recovering.', detail:'Feed to the backhand, send the ball high and deep across court, then recover before the next feed.', target:{x:15,y:6,w:22,h:30}, player:{x:72,y:145}, landing:{x:24,y:20}, path:'M72 142 Q28 95 24 20' },
    { name:'Change the deep lane', goal:'I’d like to practise changing direction after a deep crosscourt ball.', detail:'Return deep crosscourt first. When the ball comes back to the same side, send it down the line. Try both wings.', target:{x:63,y:6,w:22,h:30}, player:{x:72,y:145}, landing:{x:76,y:20}, path:'M72 142 Q82 95 76 20', change:true },
  ],
} as const
const practiceIdeas = {
  serve: {
    name:'The next ball', inspiration:'HARRY HOPMAN · POINT BUILDING',
    steps:'A serve creates the next shot. Use the court sketch to picture a target, your recovery, and the open space before playing.',
    story:['Harry Hopman led Australia through an extraordinary Davis Cup period and coached generations of players. Accounts of his work describe a demanding focus on movement, depth and the next point, alongside technical practice.','In a 2012 Tennis Australia coach profile, Jay Deacon recalls a teenage hit with Hopman and learning that constructing a point meant moving an opponent, not merely striking the ball. The lesson carried into Deacon’s own coaching.','This is a present-day court sketch inspired by that point-building outlook. It is not presented as one of Hopman’s own drills: serve to a chosen area, recover, and imagine the reply before your next ball.'],
    source:'https://www.tennisfame.com/hall-of-famers/inductees/harry-hopman', sourceLabel:'Hall of Fame profile',
    further:'https://www.tennis.com.au/doc/my-coach-july-2012', furtherLabel:'Tennis Australia · My Coach (July 2012)',
  },
  rally: {
    name:'The backhand lane', inspiration:'KEN ROSEWALL · CONTROL & PLACEMENT',
    steps:'Rosewall’s backhand offers a picture of control. Trace a deep lane, recover, then explore a change of direction.',
    story:['Ken Rosewall’s backhand was celebrated for its control and precise placement. His game also relied on speed and adapting his position rather than simply hitting harder.','The two paths in the sketch turn that idea into a simple visual: find depth crosscourt first, recover, then choose a deep lane on the other side. This is a modern illustration, not a claim about Rosewall’s personal training routine.'],
    source:'https://www.tennisfame.com/hall-of-famers/inductees/ken-rosewall/', sourceLabel:'Hall of Fame profile',
  },
} as const

export function CourtPractice({ venueId, venueName, proposedTime, onClose, onPlan, onHub, onDraft }: {
  proposedTime?:string;
  onDraft:(draft:MessageKind,practice:string)=>void;
  venueId:string; venueName:string; onClose:()=>void; onPlan:(id:string)=>void; onHub:LocalActions['onHub'];
}) {
  const sheet = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)
  // Court names, view choices and the next listed start can wrap independently.
  useLayoutEffect(() => {
    const panel = sheet.current, app = panel?.parentElement
    const bar = app?.querySelector('.visit-bar')
    if (!panel || !app || !bar) return
    const fit = () => {
      const bounds = app.getBoundingClientRect(), top = bar.getBoundingClientRect().top
      panel.style.setProperty('--practice-bottom', bounds.bottom - top + 10 + 'px')
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(bar)
    observer.observe(app)
    return () => observer.disconnect()
  }, [])
  const [drill, setDrill] = useState<Drill>('serve')
  const [patternIndex, setPatternIndex] = useState(0)
  const [showStory, setShowStory] = useState(false)
  const profile = (() => { try { return parseRacquetProfile(localStorage.getItem(RACQUET_PROFILE_KEY)) } catch { return parseRacquetProfile(null) } })()
  const frame = racquets.find(item => item.id === profile.racquetId)?.name || profile.otherRacquet
  const idea = practiceIdeas[drill]
  const pattern = patterns[drill][patternIndex]
  const volley = 'volley' in pattern ? pattern.volley : undefined
  const opener = volley ? pattern : 'change' in pattern ? patterns.rally[0] : null
  const finish = volley ?? pattern

  function changeDrill(next: Drill) {
    setDrill(next)
    setPatternIndex(0)
    setShowStory(false)
    body.current?.scrollTo({ top: 0 })
  }

  return <section ref={sheet} className="court-practice" aria-label={`Practice at ${venueName}`}>
    <header className="court-practice-head">
      <div><h2>Picture the point.</h2><p>{venueName}</p></div>
      <CloseButton label="Close practice" onClick={onClose} className="court-practice-close"/>
      <div className="court-practice-drills" role="group" aria-label="Choose a drill">
        <button aria-pressed={drill === 'serve'} onClick={() => changeDrill('serve')}>Serve placement</button>
        <button aria-pressed={drill === 'rally'} onClick={() => changeDrill('rally')}>Rally depth</button>
      </div>
    </header>
    <div ref={body} className="court-practice-body">
      <div className="court-practice-sketch">
        <div className="court-practice-diagram" role="img" aria-label={volley?'Serve wide, move forward and volley into the open court.':opener?'Two shots from the same side, first crosscourt and then down the line.':`${pattern.name}: illustrated racquet at the baseline and ball path towards the highlighted landing area`}>
          <div className="practice-court" aria-hidden="true"><div className="practice-court-singles"/><div className="practice-court-net"/><div className="practice-court-service"/><div className="practice-court-centre"/></div>
          <svg className="practice-annotation" viewBox="0 0 100 160" preserveAspectRatio="none" aria-hidden="true"><defs><marker id="practice-arrow" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0 0L5 2.5 0 5Z" fill="#f8f0c8"/></marker></defs>
            <rect x={pattern.target.x} y={pattern.target.y} width={pattern.target.w} height={pattern.target.h} rx="3" fill="#e9e7a1" fillOpacity=".48" stroke="#fcf5ce" strokeWidth="1.5"/>
            {volley&&<path d="M68 143 L51 105" stroke="#244b3d" strokeWidth="2" strokeDasharray="2 2" markerEnd="url(#practice-arrow)"/>}
            {opener&&<path d={opener.path} fill="none" stroke="#baffce" strokeWidth="2" strokeDasharray="4 3" markerEnd="url(#practice-arrow)"/>}
            <path d={finish.path} fill="none" stroke="#214c40" strokeOpacity=".55" strokeWidth="4" strokeLinecap="round"/><path d={finish.path} fill="none" stroke="#f8f0c8" strokeWidth="2" strokeDasharray="4 3" markerEnd="url(#practice-arrow)"/>
            {opener?[opener,finish].map(({landing},i)=><g key={i} transform={`translate(${landing.x} ${landing.y})`}>
              <circle r="8" fill={i?'#f2ee94':'#baffce'} stroke="#244b3d" strokeWidth="1.5"/>
              <text textAnchor="middle" y="3.5" fontSize="10" fontWeight="700" fill="#244b3d">{i+1}</text>
            </g>):<circle cx={pattern.landing.x} cy={pattern.landing.y} r="4" fill="#f2ee94" stroke="#fff9df" strokeWidth="1.5"/>}
            <g transform={`translate(${pattern.player.x} ${pattern.player.y-5}) rotate(-18)`}>
              <ellipse cy="-5" rx="4.5" ry="7" fill="#f6f0cf" fillOpacity=".84" stroke="#244b3d" strokeWidth="1.5"/>
              <path d="M-3 -8H3M-3 -5H3M-2.5 -2H2.5M-1.5 -10V0M1.5 -10V0" fill="none" stroke="#759887" strokeWidth=".65"/>
              <path d="M0 2V10" stroke="#244b3d" strokeWidth="2.2" strokeLinecap="round"/>
              <path d="M-1.8 9H1.8V14H-1.8Z" fill="#c79d6e" stroke="#244b3d" strokeWidth=".8"/>
            </g>
          </svg><span className="practice-baseline">YOUR BASELINE</span>
        </div>
        <div className="court-practice-pattern">
          <div aria-live="polite" aria-atomic="true">
            <span>Pattern {patternIndex+1} of {patterns[drill].length}</span>
            <h3>{pattern.name}</h3>
            <p>{pattern.detail}</p>
          </div>
          <button type="button" onClick={() => setPatternIndex(index => (index+1)%patterns[drill].length)} aria-label="Show next pattern">Next pattern <Icon name="arrow" size={14}/></button>
        </div>
      </div>
      <div className="court-practice-actions" role="group" aria-label="Play a drill">
        {opener&&<button className="primary-button" onClick={()=>onHub(volley?'volley':'change',venueId)}>
          <Icon name="play" size={15}/>{volley?'Play Serve & volley':'Play Crosscourt to line'}
        </button>}
        <button className="practice-play" onClick={()=>onHub(drill==='serve'?'serve':'return',venueId)}>
          <Icon name="play" size={15}/>{drill==='serve'?'Six-serve challenge':'Six-return challenge'} <Icon name="arrow" size={15}/>
        </button>
        <button className="practice-play" onClick={()=>onHub(drill==='serve'?'plus':'receive',venueId)}>
          <Icon name="ball" size={15}/>{drill==='serve'?'Serve + 1':'Return + 1'} · Play the next ball <Icon name="arrow" size={15}/>
        </button>
      </div>
      <p className="court-practice-note">Illustrated ball paths and targets. No live tracking.</p>
      <div className="practice-local">
        <strong>Plan this pattern nearby</strong>
        <p>{proposedTime?`Review your proposed time (${proposedTime}) or compare other starts.`:'Compare courts and choose a time for your draft.'}</p>
        <div>
          <button aria-haspopup="dialog" onClick={()=>onDraft('play',pattern.goal)}><Icon name="people" size={16}/>Invite a player</button>
          <button aria-haspopup="dialog" onClick={()=>onDraft('coaching',pattern.goal)}><Icon name="person" size={16}/>Ask a coach</button>
          <button aria-haspopup="dialog" onClick={()=>onDraft('gear',pattern.goal)}><Icon name="bag" size={16}/>Ask a stringer</button>
        </div>
      </div>
      <CourtConnections originId={venueId} onPlan={onPlan} onHub={onHub}/>
      <aside className="court-practice-idea"><span>{idea.inspiration}</span><strong>{idea.name}</strong><p>{idea.steps}</p><button type="button" aria-expanded={showStory} onClick={() => setShowStory(value => !value)}>{showStory ? 'Close the story' : 'The story behind the idea'} <Icon name="arrow" size={12}/></button>
        {showStory && <div className="court-practice-story">{idea.story.map(paragraph => <p key={paragraph}>{paragraph}</p>)}<a href={idea.source} target="_blank" rel="noreferrer">{idea.sourceLabel} <Icon name="external" size={12}/></a>{'further' in idea && <a href={idea.further} target="_blank" rel="noreferrer">{idea.furtherLabel} <Icon name="external" size={12}/></a>}</div>}
        <small>Inspired by their play and coaching; a modern suggestion, not a historical drill.</small>
      </aside>
      <div className="court-practice-kit"><span>IN YOUR BAG</span><strong>{frame || 'Add a frame in the racquet room'}</strong>{frame && <small>{[profile.gripSize && `Grip ${profile.gripSize}`, profile.strings].filter(Boolean).join(' · ') || 'Strings not recorded'}</small>}</div>
    </div>
  </section>
}
