Original prompt: I love this tennis game. can you use the repo etc. to reporodeuce and imprave for addeded fun to the site. Reference: Pixel Plays / Tie-Break screenshots supplied on 4 December 2026.

## Scope
- Adapt only the MIT-licensed Tie-Break game and renderer from amirmushichge/pixel-plays at 0c2a70f6809478772ac0b3976496a5147e60a43e. Retain original licence and visible credits. Do not copy its separately licensed music.
- Add a self-contained game reached from Rallies; preserve existing venue rallies and Practice sketches. Suspend the map while the modal is open.
- Add rally challenge, three pace levels, a timing hint, local best rally, pause/restart, optional synthesised effects and responsive controls.
- Validate the game with the develop-web-game client, meaningful rules tests and desktop/phone integration checks; publish through the normal Lovable workflow.

## Progress
- Inspected current app overlays, Rallies list, practice sketches and upstream game/renderer/licence.
- Implementation and verification in progress. No backend, account or booking changes planned.
- First skill-client serve burst passed: toss → timed serve → airborne rally, no console errors. Used the supplied client with only Chrome channel selected because its expected bundled browser revision is absent. Explicit index.html is required by Vite's public-file routing; the iframe now uses it.
- Gameplay checks passed: legal serve, two faults costing one point, a 12-return challenge, best-rally persistence after reload, game-over/retry, 0–7 match loss/rematch, all pace controls, pause/resume, rules, sound and fullscreen. No browser console errors after adding the existing site favicon.
- Improved canvas scaling to fill the available stage on low-DPR screens while retaining pixelated edges. Escape and P/F shortcuts work after button focus as well as court focus.
- Site integration passed at 1280×800, 390×844 and 390×600: lazy loading, actual touch serves, map suspension, native modal close/reopen and focus return to Rallies. The focus test found and fixed a disconnected-launcher fallback to body.
- Landscape rotation (844×390) needed a two-column court/control layout; implemented and verified all actions remain visible. A separate cold map load at that size timed out before opening the game; this does not involve the new game and remains a map-loading follow-up.
- A complete 7–0 win, keyboard serve/return and blur pause passed with storage disabled. WebKit touch serve, rally, rules and pause passed. No new dependencies or music assets.
- Final verification: `npm run build` passed (existing bundle-size warning); 265 serial tests passed; final skill-client serve burst produced valid rally state and no console errors. Latest screenshots were opened and reviewed.
- In-site WebKit phone flow passed, including modal launch, touch serve/return, rules, pause, Escape close, map restoration and focus return. Native selects retain their authored control height in WebKit.
- At 1.5× browser pinch zoom the modal stayed within the visual viewport and its narrow-layout controls remained reachable by scrolling.

## Follow-ups and handoff
- No remaining gameplay TODOs for this pass. Test on a physical iPhone for device-specific sound/fullscreen behaviour; automated Chrome and WebKit are not hardware Safari tests.
- Investigate the separate cold landscape map-loading timeout noted above without changing the game's isolated lifecycle. Rotation after portrait loading passed.
- Publication is verified separately after the normal commit/push; see the task response and `/tmp/islington-game-qa/` for deployment confirmation, public-file comparison and live interaction evidence.

## Court-first refinement, 4 December 2026
Request: simplify clunky controls, make play discoverable from Watch a rally and court selection, favour tapping the court, and nest the artwork into the map instead of a large window.
- Replaced the modal with a transparent, bounded map card owned by App's shared card state. Kept optional enlargement and returned focus to the visit launcher.
- Added Play mini tennis to the venue detail and watched-rally bar; tapping an already watched mapped court also opens play. Existing Watch and Practice remain available.
- Preserved the pixel court, with transparent empty background and tighter canvas framing. Controls and score are compact; settings/credits live under Options.
- One tap now serves automatically; Relaxed returns stay inside the lines and a slightly early incoming tap queues one swing. Added focused rules checks. Verification in progress.
- Final interaction checks passed in Chrome (1280×800, 390×844, 390×600) and WebKit phone: Watch → Play, direct venue Play, single-tap serve, Options/rules, enlargement, close/reopen and switching to another map card. A second tap on the actual watched 3D court opened the game.
- Gameplay: repeated buffered taps produced exactly one return; 12-return challenge, 7–0 match, rematch, local best, keyboard, pause and settings all passed without console errors.
- Rotation, night and 1.5× pinch checks passed. Tight/expanded layouts hide conflicting map controls. Visible-map redraws remain possible on resize; activity and trains pause, and an idle-frame check stayed at 881 after one second (no continuous map redraw).
- Removed the mobile browser tap highlight so the transparent canvas does not briefly flash a grey rectangle. Reviewed the resulting phone screenshot.
- `npm run build` passed with the existing size warning; all 267 serial tests passed. No new dependencies or backend/data changes. Physical iPhone remains a follow-up; publication evidence is recorded separately after this commit.

## Mouse placement and quiet controls, 4 December 2026
Request: remove instruction popups, long bars and game options; keep tie-break, the court artwork and left score; aim with the mouse and add Mini tennis beside Rallies.
- Removed mode/pace/rules UI and long instruction bars. Retained small pause, replay and sound icons, brief point results and visible MIT credits.
- Added pointer landing positions for short/deep/angled shots, clamped legal serves, and a single buffered return throughout the incoming flight. Player movement stays automatic.
- Added a shared-state footer launcher beside Rallies, with a bounded phone row. Verification in progress.
- Mouse-placement checks passed for three distinct spots and nine short/deep/wide flight combinations; six service edge combinations stayed legal. Repeated incoming clicks made exactly one return with the selected spot preserved. Full 7–0 tie-break, replay, pause, sound and best-rally persistence passed without page errors.
- Chrome desktop/phone and WebKit phone passed footer launch/toggle, no popups/bars, serve, pause, enlarge, venue launch and close. Fixed pointer-down outside dismissal reopening the footer toggle. Phone rotation, 1.5x pinch and night passed; hide map pins during play to keep them clear of the score.
- Final build passed with the existing bundle-size warning; all 267 serial tests passed. The supplied game client produced airborne rally state with no errors, and screenshots were reviewed. No new dependencies, backend, account, booking, geography or persistence-key changes. Physical iPhone remains untested.

## Playing on the selected map court, 21 December 2026
- The requested effect is a transition from the chosen rally into the existing pixel game with the original neighbourhood and neighbouring courts visible.
- Checked the supplied game client against the original standalone serve and reviewed the screenshot and toss state. The client runs unchanged from a temporary directory linked to the existing Playwright install.
- Added site and pitch selection and camera maths using the drawn court dimensions. Map pick, rotation, touch, controls and return still need integration checks.
- The map now flies into the selected pitch and frames its real enclosure. The existing clay court and controls sit over the visible neighbourhood. Zoom, rotation and the return trip use the same camera.
- Geometry checks cover both camera directions at all 106 pitches. Chromium and WebKit picked adjacent Highbury Fields pitches independently, matched the projected nets, served, returned shots, paused, restarted and left the map idle during play.
- Added Play links from local and park listings, nearby player, coaching, hire and booking links, and Båstad on the tour with a Blender-rendered court. Checked Sweden marker spacing at 11 sizes, weather previews and the single-line Google button.
- The clay opens from the net to both baselines after landing. Reduced motion skips the flight and reveal. Enlarge keeps keyboard focus on the game, hover reports the next action, and the bottom margin leaves space for the map credit.
- Final local checks passed. The production build completed with the existing dependency annotation and bundle-size warnings, all 371 tests passed, and the supplied game client showed an airborne serve. Responsive checks from 320 × 568 and 568 × 320 through desktop found no clipped controls. Recorded a five-shot Highbury rally and the return to the map. No physical device checks or bookings were made.

## Highbury Fields clearance
- Reproduced the overlap on the southern pair in both camera sizes. Inset the clay within the run-off, limited the on-map verge and moved the tree bases in with it. Hid the map title during play from the footer.
- Checked the grass footprint against every neighbouring doubles rectangle and verified the Highbury pair in normal and enlarged views. Added map booking service links and the local practice menu. Reviewed the Umag and Doha renders and tested both events on the map.
- Replay returns focus to Play and keeps the last tapped court for the visit. Checked both Highbury views, a multi-shot rally, adjacent court selection, and Spa Fields in WebKit. The full test suite and production build passed. Tested local menu destinations and tour marker spacing in Chromium and WebKit without making reservations or signing in.

## Six-serve practice and local play
- Added a view selector at multi-court sites. The numbers identify map views only. The six-serve challenge and the tie-break share the selected court. Locked the serve target at the toss to prevent pointer release from changing the shot.
- Checked five hits and one deliberate miss from actual landings, touch release, rotation, keyboard aiming, pause, help, a tie-break after the drill and focus return in Chromium and WebKit. Checked all three Atlas launch routes and the original Highbury pair in normal and enlarged views. Adjusted the Practice sheet to leave room for a wrapping court bar across ten window sizes.
- Rendered Hong Kong and Rotterdam with Blender and added tournament directories and a player list filter. The first viewport sweep caught a Netherlands label touching Britain in portrait. Adjusted its placement and checked eleven sizes in both browsers.
- Tour practice now carries a London date, destination and drill into editable local messages. Checked player, coach and restringing drafts, booking links and the nearest mapped shop without sending or booking. The production build and all 377 tests passed. No physical devices tested.

## Return practice and the Australian summer
- Added six deep returns on alternating serves. Start each feed when ready and aim during the toss or flight. The first bounce decides each hit. Preserve the court footprint, selected view, tie-break and local best.
- Modelled and rendered Perth and Sydney in Blender. Added United Cup teams, session starts and a proposed London hour for local practice.
- Overlapping tap areas now resolve to the nearest playing rectangle. Hover, venue selection and the game use the same view number. Checked Highbury view 10 at normal and enlarged size and replayed there after a rally.
- Checked the six returns with one deliberate miss, keyboard, touch, an early return during the toss, rotation, help, pause, tie-break and restored focus in Chromium and WebKit. Checked the tour, park and Islington launches and ten Practice window sizes. The return challenge leaves the rally best alone.
- Verified the two United Cup stops, team lookup, the previous London day in a Sydney calendar file, and eleven Atlas window sizes. Checked named directory results and the local hour through comparison and player, coach and stringer drafts. No messages sent or courts booked.
- Regenerated guide data with no diff. Production build and all 381 tests passed. Browser coverage included emulated phone sizes, with no physical-device testing.

## Court practice and Australian singles
- Added a first-bounce mark and aiming cues for missed targets. Players can switch drills on the same court, start a tie-break or take the drill into Play locally. The Atlas receives the drill type and keeps the score private.
- Added a small court layout to the view selector and a Local tab to Rallies for public player activities, coaches and gear. Checked the Highbury Fields pair on View 10 by direct tap and view selection, enlargement, rotation, keyboard and touch, a deliberate miss, replay and focus restoration.
- Checked listed Better starts and proposed practice times separately through editable drafts. The nearest mapped stringer now appears alongside each venue when comparing restringing options.
- Modelled Brisbane and Melbourne in Blender. Checked player links across Brisbane, Melbourne and Sydney, London time conversions and a calendar download. The Pat Rafter Arena starts are provisional.
- Checked desktop and emulated mobile windows in Chromium and WebKit. Regenerated guide data with no diff. The production build and all 383 tests passed. No physical-device test, real booking or outbound invitation was involved.

## Retry missed shots and plan from a court
- Marked first bounces in the drill review and added retries for just the missed shots. Checked one missed return, two serves from the same side, consecutive retries, replaying all six, a tie-break, rotation and restored focus on Highbury Fields View 10.
- Linked the Rallies Local directory to the four public Better venues, listed times, map visits and existing player, coaching and restringing drafts. Checked two mapped shop distances, an expired feed, the weekly social and coaching links, and the practice goal in a copied invite.
- Built Hobart and Adelaide miniatures in Blender. Linked selected singles entries from United Cup teams. Checked the provisional Hobart starts, London reminders and Adelaide’s half-hour conversion. Adelaide start times remain manual.
- Regenerated the visitor guide data with no changes. Production build and all 385 tests passed. Checked Chromium and WebKit with emulated phone sizes. No physical device, sent messages or real bookings were involved.

## Serve + 1 and local court plans
- Added six serve and follow-up pairs on the chosen map court. A retry starts with the original serve on its original side. Re-centred keyboard aim for the second shot. Checked early taps, both wings, missed serves and second shots, a missed feed, pause, help, replay, touch and keyboard controls.
- Matched All views labels to the picker. Checked all 11 Highbury Fields positions, View 10 in play and focus on return. Map view numbers are separate from booking numbers.
- Linked the local player, coaching and gear menus to nearby court plans. Verified both a listed Better start and an editable proposed hour, practice notes, tentative calendar links and local message previews.
- Modelled Auckland and Canberra in Blender. Checked the player links between both fields and Melbourne, and Canberra’s previous-evening London start.
- Verified the second corner with five arrow presses and replay with normal map motion. A simulated stale feed offered no times. Checked Chromium and WebKit with emulated phone windows. No physical devices, bookings, payments or outgoing messages. The guide data regenerated without changes. The production build and all 388 tests passed.

## Clay swing and targeted retries
- Added previous and next controls to the court picker. Checked all 11 Highbury Fields views, wraparound, enlarged play, short landscape controls and keyboard focus on return.
- Players can tap a missed target or use keys 1–6 to retry a missed attempt. Serve + 1 replays the original pair from the correct side. The full retry and restart choices remain available.
- Preserved the chosen local date, time and recipient through practice. Checked the suggested practice focus in player and coach drafts and tentative calendar entries. Gear enquiries keep the time without the drill notes.
- Added an earliest listed start order alongside distance for nearby bookings. Verified map numbering and return to the sorted list, including venues with no listed times.
- Modelled Buenos Aires and Rio in Blender, linked the announced players across stops and checked saving multiple stops to the diary. Checked Hong Kong start times in London.
- Regenerated guide data with no changes. The production build and all 393 tests passed. Checked Chromium and WebKit with desktop and emulated touch viewports. No physical devices, sent messages, purchases or reservations were involved.

## Indoor tour and Return + 1
- Modelled Montpellier and Frisco in Blender 5.3.1. Added Open Occitanie, expanded the Dallas session list and connected seven announced Rotterdam singles players to Melbourne. Checked the next London times in the diary, including Dallas evening starts on the following London date.
- A hover or a selected court shows the same inset as Mini tennis. Checked all four preview corners against the picker for every court and played Highbury Fields View 10 beside View 11 at both zoom levels.
- Return + 1 pairs a deep return with a shot into the open lane. Checked six pairs, early and late aim, missed shots, individual retries by keyboard and touch, replay and the transition to a practice plan. Rechecked Serve + 1 and tie-break play.
- The practice sketch can now open a nearby comparison with a player, coach or stringer draft. Comparison shows the other listed starts for each venue. Simulated a second, 90-minute Better listing and a stale feed. Checked draft contents, tentative calendar, weather, keyboard focus and the operator link. No messages sent or courts booked.
- Regenerated guide data with no changes. All 396 tests and the production build passed. Checked desktop Chromium and emulated phone and landscape sizes in Chromium and WebKit. No physical device checks.

## Sunshine Double and guided retries
- Modelled Indian Wells and Miami in Blender. The Sunshine Double is searchable, both stops can be saved together and the two miniatures link to each other. Checked all 25 published Indian Wells starts and the two March clock changes. Miami retains the manual time converter until individual starts are available.
- A drill retry uses the previous bounce and correction for that attempt and shot only. Checked keyboard and touch selection, the second shot in Return + 1, replay, the on-court transition, zoom, focus return and clearance at Highbury Fields.
- Carried a selected Better time and practice goal between the map, comparison, tentative calendar, booking view and hub drafts. Checked player, coach and stringer flows using a simulated 90-minute listing. Changed dates, changed times, expired and removed listings hide the shortcut. Equipment stays opt-in.
- Regenerated guide data with no changes. All 398 tests and the production build passed. Checked Chromium and WebKit, including narrow and short landscape viewports. One forecast request failed temporarily and recovered on recheck. No physical device, messages sent, bookings or payments.
- Follow-up for the next tour update is to recheck the Miami schedule for individual session times.

## US clay week and Crosscourt to line
- Modelled Charleston and Houston in Blender. Both tour stops share a save action and link to the announced players. Added 14 Charleston session starts and checked London times across the March clock change. Miami still lists dates only, so check it again before adding starts.
- Added a two-shot drill from the map sketch, clay events and local practice menus. Checked six alternating pairs, second feeds on the same side, missed shots, touch and keyboard retries, pause, help, tie-break and focus return at Highbury Fields View 10. Checked the original Sunshine Double and Return + 1 flow too.
- A change to an active listed time keeps the practice goal in player and coach drafts and the tentative calendar. Tested moving from Highbury Fields to an indoor start at Islington Tennis Centre with simulated listings. The stringer draft uses the new time and omits the drill.
- Simulated failed street detail and unavailable court times in Chromium and WebKit. Reconnecting reloaded the 21 missing sections in the test view and refreshed the listing. Checked the Atlas at 11 viewport sizes and Mini tennis in portrait and short landscape. No physical device, messages sent, bookings or payments.
- Regenerating guide data produced no changes. All 401 tests and the production build passed. Vite still reports the Zod annotation and bundle size warnings.

## London grass and Serve & volley
- Modelled Queen’s and Wimbledon in Blender and linked both events in On tour. Saving the pair and following the link from Grand Slams keeps both clubs reachable.
- Added Serve & volley to the wide-serve sketch, grass practice plans and both local menus. Six pairs alternate sides. A wide serve opens a deep, angled or middle volley before the bounce.
- Checked the approach, volley contact, missed serves, missed volleys, late input, retries, pause, help, tie-break and return to Highbury Fields View 10. Also opened the drill at Clissold Park and replayed the US clay flow.
- In Chromium and mobile WebKit emulation, checked player, coach and stringer drafts, tentative calendar and court link. Checked the Atlas at 11 sizes. No physical device, sends, bookings or payments.
- All 404 tests and the production build passed. Guide regeneration was unchanged. The existing Zod annotation and bundle size warnings remain.

## Show court ball collection and 3D match play
- Modelled the articulated kit in Blender. Each show court now alternates net runners, with a net ball, two bounces, pickup and recovery driven by the rally clock. All 348 previous meshes compared equal.
- Checked all five show courts in Chromium desktop and Android emulation, including crowd, pause, day and night visibility. Connected the Blender court and player kit to the existing game clock and practice markings.
- Added a one-set default, best of three, quick tie-break and playable original Pixel archive in Match. The game includes three rival levels, service variations, timed power, five return styles, net approaches and live statistics. Portrait 3D matches share a baseline projection with the map.
- Fixed a failing deciding-set test and the WebGL cleanup warning. In Chromium, checked a full two-set result, a kick serve and a slice volley, help, pause, restart, archive, tie-break, and exit. Also checked touch targeting and 3D to archive switching in Android and WebKit emulation.
- Played each of the six drills in 3D and checked all five return choices, a first fault, second serve and double fault. Power serve accuracy varies with toss timing.
- All 442 tests and the production build passed. Existing Zod annotation and bundle size warnings remain. Phone testing used browser emulation.

## Playable Wimbledon and Queen’s show courts
- Court view launches the selected Wimbledon show court or the Andy Murray Arena. Match also lets a player change courts, choose the match length up to best of five, or return to the Pixel archive. The Atlas pauses behind the game and regains focus on close.
- Exported the scoreboard case, trim and louvres in Blender. The previous 357 meshes were unchanged. Both scoreboards follow live scoring. Spectators watch the ball and a net or baseline runner collects it after the point.
- Tightened the grass bounce and carry, replaced the oval with two round screen-facing cues and aligned line calls with the calculated first bounce. Added generated racquet, bounce and applause effects, standard controller input and disconnect pause.
- Played full simulated matches through the Atlas at both clubs, checked all five show courts, the archive, audio playback and mute, and used an emulated standard gamepad. Checked Android Chromium and mobile WebKit layouts including the short landscape controls. A WebKit test that sent two immediate Escapes crashed in the browser key handler. Single Escape and the touch exit both passed on repeat.
- Reproduced a stale landscape width after rotating back to portrait. Capped the map and match at layout size, then verified the original portrait width and scale while paused and finished a set with scripted returns. Physical phones and controllers were not tested.
- The full 445-test suite passed. Rechecked the 39 game and scene tests after final scorecard adjustments. The production build still reports the existing Zod annotation and chunk size warnings.

## Full view and footwork
- Added an optional baseline perspective, with the existing isometric match on entry. Full view frames the court between the HUD and shot dock. A park surround is built on demand and the existing stadium uses its own crowd and scoreboards.
- Match centre switches between assisted and manual movement without resetting the score. Left stick or WASD moves, RB or Shift sprints, and the right stick or arrows aim. Manual shots require physical reach. Touch has a separate movement pad.
- Rebuilt the kit and parasol trim with Blender. Checked the mesh diff and confirmed that only four named parts changed. Atlas now names Mini tennis on its play buttons.
- Initial build and desktop Chromium checks passed, including both show court launches, controller simulation, restoring the view and a preserved score. Further checks cover smaller screens, touch input, and manual returns.
- Confirmed manual misses, baseline returns and running volleys against the same feed. Verified simultaneous touch steering and hitting, reduced the touch-pad footprint and fixed short landscape toolbar overflow. Rechecked 320×568 Chromium and 740×360 WebKit in emulation. Verified native fullscreen in Chromium and the in-page fallback in mobile WebKit. A physical controller and physical phones remain untested.
- All 447 tests passed. The final build passed with existing Zod annotation and bundle size warnings. Confirmed all five show courts, Layers and Rallies, returning to the local court, Pixel archive, score preservation, pause, disconnect, audio and focus return. The standalone Playwright input bursts also passed.

## Local two-player singles
- Added a two-controller option in Match centre. Player slots stay bound to the same end through a disconnect. Both players use camera-relative movement and make their own shot and serve decisions, including high drive volleys.
- Verified the standalone input burst through serve and rally. Integrated controller and camera checks in progress.
- Rebuilt the five changed kit meshes in Blender. Added directional steps, a two-handed backhand, serve release and stroke-specific follow-throughs. The game animates the Blender parts at runtime.
- Tightened the diagonal stadium framing and improved the far-end perspective in Full view. Added worn baselines, a lighter net, a ball contact shadow, two player rings, stand details and local court scoring. Atlas zoom clears the roof and borough rally framing clears foreground foliage at Highbury Fields.
- Checked simulated gamepads with sparse browser slots in Chromium and WebKit. Played a three-shot exchange, a P2 tie-break victory and rematch. Verified two-way disconnect recovery, controller readiness, pause, returning to solo and the archive, controller shot selection, sound and muting, simultaneous touch movement and hitting, baseline returns and a running overhead.
- All 451 tests and the production build passed. The build has the existing Zod annotation and bundle size warnings. Desktop and emulated phone checks included Atlas and borough navigation. The isolated WebKit Atlas check passed after an earlier run lost WebGL contexts. No physical controllers or phones tested.

## Court framing and player detail
- Published the two-player build and verified fb8b7a5 on islingtontennis.com with a simulated two-controller rally.
- Reproduced the Islington Tennis Centre roof overlap. Raised the diagonal for roof-adjacent pitches and synchronised map, game and pointer angles. Softened the outside run-off and kept the white lines opaque.
- Rebuilt four Blender kit meshes and adjusted the player proportions and stance. Reused the map's trees and furniture in the park. Pulled Full view back and separated the ball's visible size from its collision radius.
- Hid the active map court's original lines, posts and net during play. Checked restoration across 114 pitches. Verified both Islington Tennis Centre views from both ends, and pointer alignment through 3D, archive and back. The raised angle is specific to 22 mapped pitches. Very tall foreground roofs elsewhere may still obscure a view.
- All 454 tests and the production build passed with the existing Zod annotation and bundle size warnings. Checked solo and simulated two-controller rallies in Chromium and WebKit, map taps, and Wimbledon and Queen's zoom, pan and focus. One concurrent WebKit run lost its graphics context on startup. The isolated repeat passed. Phones and gamepads were emulated.

## 26 December 2026 · Match conditions and court clearance
- Rebuilt player faces, racket and seated crowd parts in Blender. Full view now uses a wider lens and approximately 1.81 m players. Mini view keeps its existing figure scale. Both cameras have smaller, depth-aware balls and the same net clearance rules. The player rig follows the live ball through the stroke. Atlas and match crowds share tracking and applause.
- Added simulated overcast, crosswind, light rain and a manual rain delay in Match. Changing conditions alone keeps the score. The map's initial weather and per-pitch floodlighting inform the opening conditions. The separate indoor Islington Tennis Centre illustration has no wind or rain. No indoor pitch locations were added to the map.
- Projected local building walls and roof allowances over all 114 enclosures. Selected clearer ends or steeper angles where needed, fitted watched rallies to fences and shortened the extra painted run-off at Lewis Street. The steepest courts appear close to overhead.
- 457 tests and the production build passed. The build retains Zod annotation and large chunk warnings. Checked map taps, both Atlas clubs, 3D and archive aim, the standalone game client, simulated two-pad play, conditions, rain pause and resume, and indoor switching. Chromium and an isolated short-landscape WebKit run passed. A concurrent WebKit run lost its graphics context at startup. Phones and gamepads were emulated.

## 26 December 2026 · Player mechanics and court finishes
- Changed assisted match positioning to take the incoming forehand or backhand, anticipate the bounce and brake into contact. The server tosses across to the hitting shoulder. The frame loop shows the instant of impact before using the remaining elapsed time.
- Rebuilt faces, fingers, racquet and gate in Blender. The hand follows the handle, with capped roll as the elbow crosses its axis. Added a two-handed backhand, racquet drop, rear leg kick and longer recovery. Added deterministic court grain, shoe wear, grass surround shading, planting and scoreboard plinths.
- Removed the windbreak emblem and the gate badge. Single-pitch visits frame the enclosure directly. Maria Fidelis retains the source footprint and gains low borders in the mapped green.
- Defined the Maria Fidelis lawn edge and trimmed tree sizes by distance to the nearest rotated fence. Checked the third Highbury Fields view, Maria Fidelis, Full view and restoration at desktop and phone sizes. Court sites, source tree positions and navigation are unchanged.
- All 461 tests and the production build passed with the existing annotation and chunk warnings. Local checks included the standalone client, 224 rig contacts and six serves, an eleven-shot Chromium rally, paired controllers and short-landscape WebKit. Phones and gamepads were emulated.

## 27 December 2026 · Footwork and shared courts
- Rebuilt the match shoes, socks and shorts in Blender. The match measures strides from court travel, holds the supporting shoe in place, flexes the knees on landing and braces the outside foot before a wide return. The racquet accelerates through contact and follows a different path for each stroke. The regular cameras and scoring are unchanged.
- Checked 114 pitches at 25 sites for overlaps and visually sampled 14 sites and six stadium presets. Joined 54 shared strips of run-off, removed crossing fences and spaced floodlights. Corrected the Lewis Street enclosure and camera using its full outline, cleared a border and kept the Stationers Park fence away from a mapped tree.
- All 468 tests and the production build passed with the existing annotation and chunk warnings. Local checks covered foot placement at 30, 60 and 120 fps, 224 stroke contacts and six serves, an eleven-shot Chromium rally, the standalone client, two simulated controllers and short-landscape WebKit. A separate tracking camera was used only for the close-up replay.

## 27 December 2026 · Courtside camera, point replays and map detail
- Added Match camera and point replay choices to 3D play. C switches between the normal court and a tracking close-up of the green player. An overhead inset shows both players, aim, flight and bounce. View changes keep the score.
- A bounded 480-sample buffer shows the last stroke at half speed and widens for the outcome. The live match pauses during playback. Skip advances to the next serve or keeps the final result. Reduced motion starts with replays off. Drills and the pixel archive keep their own views.
- Rebuilt swan-neck lights, park lanterns, meadow flowers and pergolas in Blender. Kept existing placement and batched rendering. Prioritised roofs within 50 m of a court under the existing limit of 24 dormers per cell.
- Production build and all 470 tests passed with the existing Zod annotation and chunk warnings. Chromium and WebKit checks covered the map, close-up, replay, normal camera and archive. Also checked a real-time replay, first and double faults, restart, a complete tie-break, two simulated controllers, weather and the standalone client. Fixed a stale portrait canvas size on returning from replay. Phones and controllers were emulated.

## 27 December 2026 · Court highlights and mobile polish
- Each selected map view gets a 2.5-second outline after arrival and a 0.9-second fade. Reduced motion clears it in one step. The visit and tap target remain active. Confirmed in Chromium and WebKit after reproducing the persistent outline and testing the global reduced-motion reset.
- Reordered Practice around the sketch, corrected the illustrated T serve, and kept the drill switch and close control available. Mobile map controls share a row and map cards allow for the visit bar. Match actions stay in reach and replay calls distinguish the scorer from the player who missed.
- Kept the normal mobile tennis camera and shot physics. Updated the local park with a weather-coloured horizon, hedges and timber planters. The two players have distinct kit bags. The ball seam rotates from the recorded shot time. Checked 3D serves, replay, pause, skip, returning to the court and the pixel archive. The standalone skill client also exercised a rally with no console errors.
- Adjusted short-screen court framing to account for the horizontal zoom strip and the transport row. Checked Islington Tennis Centre in All views and both individual views across 11 screen sizes in WebKit and Chromium. Rechecked the production build in WebKit. No measured overlap between the selected pitch or view numbers and controls.
- All 471 tests and the production build passed. Existing Zod annotation and large chunk warnings remain. Browser checks covered six Practice launches, Match settings, a full tie-break, faults, restarting, simulated controllers, weather and indoor and outdoor cameras. The Forecast layout check used sample data.
- Follow-up for device testing: check Safari toolbar resizing and touch targets on a physical phone. At 640 × 320 a short scroll reveals the bottom of the Practice diagram.

## 27 December 2026 · Passing shots and terrace details
- A queued assisted return can use the last recovery step within the original contact window. A ball past either net player must land before it wins the point. Show the queued and next shot separately, align solo controller aim with the angled view and mark the actual first bounce briefly in 3D and replay.
- Refined five shared Blender meshes for terrace entrances and chimneys (doorcase, letterplate, chimney, capstone and pot). Preserved their bounds and the other 379 meshes. The Highbury check measured 688,890 triangles in 70 draws after simplifying the new detail to meet the original budget.
- On very short screens, fit the map tools above the selected court and temporarily hide the visit bar behind open panels. Checked six menus at three small sizes, including a simulated bottom inset.
- Production build and all 473 tests passed. WebKit at 390 × 790 and Chromium at 1280 × 800 verified a queued slice with topspin selected next, landing, replay, unchanged score and skip to serve. Phone and controller checks used emulation. Physical device checks remain open.
- Verified the published app at 4c155d3 on both public domains against GitHub. Repeated the shot and replay checks on islingtontennis.com. At 430 × 775 both Islington Tennis Centre outlines faded in about 3.4 seconds. Tapping the second court opened Mini tennis and closing it kept that court selected.

## 27 December 2026 · Footwork, stroke preparation and park benches
- Keep small weight shifts grounded, redirect the recovering shoe on a sprint reversal and replant through moving shots. Separate the serve, smash, drive, topspin, slice, lob, drop and volley finishes. Manual players can prepare for the incoming ball without changing hit eligibility, shot physics or movement speed.
- Record the strike between ticks, match the replay toss to a timed serve and briefly hold a decisive bounce. In one repeatable 60 fps rally the server’s largest frame-to-frame racquet turn fell from 93.9° to 23.1°. The power-serve contact check measured a 34 mm gap from ball centre to strings for a 40 mm radius.
- Added cast arms and aligned the back supports on the shared Blender bench. Only the timber and frame meshes changed, keeping 220 triangles per bench and the previous bounds.
- The production build and all 478 tests passed. Browser checks covered eight controlled returns, a timed serve, real-time replay, fault and restart, manual movement, sprint, pause, changing venue and two players. Phones and gamepads were simulated. Physical-device testing remains open.

## 27 December 2026 · Running returns and bus stops
- Keep the loaded foot planted when braking and bring the racquet through the ready position when a sprint crosses the ball. Prepare for late returns, use the shoulder to extend the reach, and carry the follow-through along the outgoing shot. Keep the wrist steady on repeated replay frames.
- Sampled twelve controlled feeds at 60 fps. On the late forehand the largest single-frame movement of the strings during the final 0.2 seconds before contact fell from 74 cm to 18 cm. In a separate sprint across the ball the largest single-frame shoulder turn fell from 85° to 10°.
- Refined the shared bus stop in Blender with rounded double-sided signs, a bus symbol and an illustrative timetable. Only stopPost, stopEnamel and stopTrim changed. Each stop uses 424 triangles, down from 428, across 861 existing locations.
- All 482 tests and the production build passed. Browser checks covered a timed serve, manual sprint, two players, venue changes, full screen, real-time replay, faults and restart. Phones and gamepads were simulated. Physical-device checks remain open.

## 27 December 2026 · Volleys, overheads and court floodlights
- Step into a volley with the opposite shoe, bend for a low ball, keep the racquet head up and release the off hand for a backhand block. A high smash now loads through the knees, rises and lands according to contact height. A low putaway stays grounded.
- Checked 12 controlled feeds against 05493fc. The ball, player coordinates, rally, phase and match state matched in all 947 samples. On the wide overhead the gap from the ball centre to the strings at impact fell from 111 mm to 34 mm, with the rear foot following the hip to avoid stretching the leg.
- Rebuilt the shared floodlights in Blender with six panels per lamp and stepped housings. The two exported parts retain the mast and lens bounds. Triangle count fell from 140 to 138 per mast.
- Production build and 485 tests passed, including volley steps on both sides at 30, 60 and 120 fps. Browser checks covered manual movement, timed serve, venue changes and real-time replay. Check touch timing on a physical phone when available.

## 27 December 2026 · Serving, aiming and park planting
- Connected the racquet drop, knee drive and landing in one service motion, with different finishes for flat, kick and slice. Timed the receiver’s split step to contact. Across five controlled serve sequences, 400 samples of ball flight, positions, targets and scores matched ef2f5cb. An unusually early power tap can still cut the animation short because contact is immediate.
- Removed the pixel court from the embedded game and its Match menu. Keep the original standalone page and transparent drill markings. A delayed 3D load went from 69 pixel canvas uploads to zero. Tested reopening and retrying a failed download.
- Highlighted the receiving service box and added five dots pointing into the lime sight. Tap the far court or drag from your own half at half speed and release to toss. Returns still fire on press. Checked placement in the diagonal, portrait and full views, plus the six-serve drill.
- Rebuilt flower borders in Blender. Park path beds use 461 triangles each, down from 480 across 2,909 placements. Courtside planting fell from 382 to 372 triangles and club planters from 341 to 322.
- The production build and 489 tests passed. Browser checks covered pointer cancellation, serves, manual movement, shot selection and replay. One local WebKit run failed during map start-up. Repeat runs passed. Phones and gamepads were simulated.

## 27 December 2026 · Groundstrokes, return placement and court gates
- Pivot the outside foot around the toe, bend earlier for a low ball and prepare the racquet at the incoming height. In six controlled feeds, 595 samples of ball flight, player positions, targets and scoring matched b133204.
- Press to queue a return immediately. Hold and drag until release or contact to adjust placement. Dragging on your half moves the target at half speed. Keep the original shot and timing when picking the next shot. Keep the inset scale through the whole drag and clear serve aim before the first return.
- Rebuilt the shared court entrance in Blender with a folded canopy, recessed panels, hinges and latch. Kept the original bounds and reduced each gate from 392 to 368 triangles.
- The production build and all 493 tests passed. Browser checks covered portrait and landscape, close-up and full views, movement, replay, the six-serve drill and retrying a failed 3D load without a pixel court flash. Phones and gamepads were simulated. Physical devices remain untested.

## 27 December 2026 · Racquet grip, running returns and courtside kit
- Lower the ready frame and guide the throat through small steps. Keep the supporting hand on a two-handed backhand, let go for the slice and ease back into the grip after braking. Finish the leading stride sooner if both feet are airborne at a stop.
- Preview the moving receiver’s next stride and ease into a late shoulder turn. Six controlled feeds matched 9f2d303 across 526 samples of ball flight, positions, targets and scoring. In the running lob the largest frame-to-frame jump of the string centre during preparation fell from 1.42 m to 0.28 m at 60 fps. A last-instant hit still takes priority over completing the backswing.
- Tap again, drag, tap an arrow or hold the controller hit button and aim before contact to correct a queued return. Keep the same stroke and timing. Unproject the stick using the diagonal court scale and elevation.
- Rebuilt the courtside bag, webbing, towel folds, paving and practice balls in Blender. Each kit went from 300 to 298 triangles with the same bounds. A second export matched the first.
- All 500 tests and the production build passed. Browser checks covered aiming and actual landing, sprinting, both controller ends, pause and reconnect, full view, changing courts and half-speed replay. Phones and gamepads were simulated.

## 27 December 2026 · Swing recovery, early aiming and park benches
- Let one foot turn back to the net after a diagonal sprint while the other stays planted. Lead the forehand finish with the elbow, keep the handle clear of the wrist and let the racquet head trail on a running backhand. Prepare stretched slices earlier and show the computer's final stroke in replay.
- Show a small target when the player aims during the outgoing shot in singles. Score practice rings at the calculated first bounce. Two edge cases that used to score incorrectly now agree with the ring boundary, and a shot into the net still misses.
- Rebuilt the grip, hand, throat, 16 × 19 string bed and arched park bench supports in Blender. Two exports matched byte for byte. The racquet dropped from 628 to 604 triangles and the bench stayed at 220.
- All 503 tests and the production build passed. Across 16 controlled shots, 1,486 samples of flight, position, aim and scoring matched ad2e9d0. Browser checks covered touch, keyboard, controller play, practice and replays. A timed controller check initially ran during replay. Waiting for the replay to finish confirmed player two could serve, also verified with reduced motion. Phones and controllers were simulated.

## 27 December 2026 · Receiving a serve, lateral adjustments and lanterns
- A short shuffle could lift the same foot twice and cross the ankles. The outside foot now leads and the other follows. The regression covers both directions at 30, 60 and 120 fps.
- Let the receiver line up an aim before the rival serves. The hit still requires an incoming ball. Match arrows follow the screen on diagonal courts. Practice keeps its court-relative controls. Desktop and touch browser checks confirmed the preview, locked serve, unchanged queue and chosen landing.
- Rebuilt the park lantern caps, brass rims, sockets and arched bars in Blender. Both exports matched. The six glass panels, lighting positions and extents stayed fixed, with 372 triangles per lamp down from 376.
- Bring the backhand take-back within reach of the supporting hand. Release it into a longer, flatter slice and keep both hands together for the compact drop. Frame checks caught a brief gap on the drop during the first adjustment. The final version kept the grip and preserved impact.
- All 506 tests and the production build passed. Across 16 controlled feeds, 1,486 samples matched the previous ball, player, target and score state. The production preview also passed pre-aimed returns and controller reconnection. Phone and gamepad input were simulated.

## 27 December 2026 · Direction changes, lobs, touch aiming and net posts
- On a cut back across the baseline, shorten the trailing step so the shoes no longer overlap. The closest ankle spacing in 4,500 simulated reversals grew from 6.0 to 15.6 cm. Straight runs stayed unchanged.
- On a wide two-handed backhand bring the handle above the sweet spot. Load through the knees for a lob, lift out to the side with an open face and ease back sooner. Across 16 controlled feeds all 1,486 sampled ball, player, target and score states matched 8a1756e.
- Drag on your half while the rival tosses or your own shot travels to preview a placement at half speed. The rival's strike ends the adjustment. Tap as the ball comes back to queue the swing.
- Put touch instructions first in How to play. Keep Back to court visible so WebKit opens at the first tip. Verified portrait, landscape and full view, controller scrolling, classic and all six drills. Phones and controllers were simulated.
- Refined the net post and brass winder in Blender, keeping the same bounds and tape height at 164 triangles per post, down from 168. Turned the cranks clear of the net in Mini tennis. Both exports matched.
- All 509 tests and the production build passed. Browser checks covered the close-up inset, pre-aim through a change of hitter, manual sprints and both show courts. A physical iPhone check of safe areas, grip and touch timing remains useful.

## 27 December 2026 · Running backhand contact, rotating phones and double-deckers
- Replayed the running backhand lob from the screenshot. Lifting both wrists had pointed the head down at chest height. The new test failed on the previous pose. Turn the shoulders further and lead the racquet in depth, keeping it close to level on that ball and allowing a low pickup.
- Keep a held aim when the phone rotates. Releasing at the same screen coordinates previously moved a serve from (−4.2, −1.5) to (−3.4, −0.8). Re-anchor any further adjustment to the resized view.
- In short landscape Match settings, start the controls beside the scorecard so the action bar clears the player and court controls. In phone-sized WebKit at 844 × 390 the scroll distance fell from 399 to 163 CSS pixels.
- Rebuilt the curled fingers and thumb in Blender and placed the two hands on opposing handle bevels. The second hand now stays centred on the handle while closed. Keep the trailing shoe lower on the run and finish a backhand lob beside the face.
- Split the bus windscreens and added inset roof lights, vent blades and door handles. Each bus uses 882 triangles, down from 888. Two Blender exports produced identical data.
- All 510 tests and the production build passed. In 16 controlled feeds, 1,486 samples matched the previous ball, player, target and score states. Chromium touch checks covered rotation in court view and the inset. Phone-sized WebKit covered Match settings, including full view.
- Next check on a physical iPhone: hold an aim through rotation, then compare the running backhand from the side and baseline during slow replay.
- After publishing 76fd06e, one phone-sized WebKit check lost its WebGL context during map startup. A forced loss reproduced Three's autoReset error on the previous build. Discard the unfinished canvas and retry once after 250 ms. Forced first-attempt loss in both Chromium and WebKit then opened the game. Repeated loss and unavailable WebGL both opened the directory in Chromium. The production build and all 510 tests passed again.
- A repeated live Route 19 tour stopped at 59% as a car began a U-turn. Reserve the turning arc only between the turning vehicle and an active tour bus. Extending this to ordinary traffic held up the Stringer street scene. With the narrower check, a local phone-sized tour finished, all 486 simulated encounters cleared without overlap, all 512 tests passed and the production build succeeded.

## 27 December 2026 · Baseline rallies and two-handed finishes
- Use the painted baselines and singles sidelines in the borough and the Atlas. Groundstroke rallies now recover behind the line and bounce past the service line. A 360-frame check across 112 animated borough courts and 78 club layouts kept the shoes behind the lines and inside the fences.
- In Mini tennis the receiver and assisted recovery start 0.8 court units behind the line. A short ball can still bring the player forward. Both match players are left-handed. Changed the grip and the supporting elbow through a two-handed backhand, carrying the frame around the shoulder on a drive or topspin finish.
- Reversing a near-side aim beyond a placement limit now responds immediately. The same touch check first failed on the old game. Tested on the main court and the inset, including rotation. Across 16 controlled feeds, all 1,486 samples matched the previous ball, landing, aim and score. Player positions intentionally changed.
- Retain the tapped Compare button's position when results appear above it. The previous 405–501 px shift measured 0–1 px across seven WebKit phone sizes. Made Save and Compare easier to distinguish and reach. Refined the twin floodlight housings in Blender at the same 138 triangles per mast. Both exports matched.
- All 514 tests and the production build passed. Chromium covered the map, both clubs, manual play, aiming and replay. WebKit covered the directory and Match settings. A physical iPhone check of thumb reversals and short landscape remains useful.

## 27 December 2026 · Opposite hands and serve landings
- Green stays left-handed and coral plays right-handed in Mini tennis. Carry the hand through stance, toss, swing, replay and the classic view. Mirror the miniature rallies on the map and in the Atlas. Hold the serve grip through extension, let the front foot land before assisted recovery and finish the forehand over the opposite shoulder.
- On a held drag, switching shot type now continues from the visible target. The inset hides the next aim during the outgoing shot until the player chooses one. Hide the map players and ball on the active court only, restoring the paused rally on exit.
- Added a brass ball and green seams to the park gate in Blender. Both exports matched. Made net tape easier to see at rally zoom. Phone court filters now scroll their controls into view, have 44 px touch targets and show Any time for an unset start time.
- All 517 tests and the production build passed. All 1,486 samples across 16 controlled feeds matched the previous ball, landing, aim and score. Checked both hands on serves, topspin forehands and backhand drives, plus manual play and a practice serve. WebKit and Chromium covered seven phone sizes including short landscape. Check the native time picker and finger drags on a physical iPhone when available.

## 28 December 2026 · Serve preparation and touch placement
- Both players take the serving wrist back on the hitting side and turn the frame behind the shoulder. Limit elbow swivel around the shoulder-to-hand line during stroke recovery. Keep the palm on the same bevel during single-handed contact, with a different angle for slices and lobs.
- A one-by-two CSS pixel drift when lifting a finger moved the inset serve target by 0.573 court units. Ignore touch releases under 3 px from the last adjustment. The main court and inset now keep the displayed serve and queued lob target. Mouse and live drag adjustments stay responsive.
- The shared Blender bench now has cast arms, bevelled timber and brass details at the same 220 triangles. Repeat exports matched. At 812 × 275 the court detail area below the tabs grew from 4 to 71 px. Comparison actions and links now have 44 px phone targets.
- All 521 tests and the production build passed. All 2,293 samples across 22 controlled shots matched the previous ball, aim, player coordinates and score. Checked the menu at eight WebKit and three Chromium phone sizes, plus desktop. A physical iPhone check of release accuracy and landscape browser chrome remains useful.

## 28 December 2026 · Footwork and shot previews
- Both players pivot off the trailing toe and release the heel as they recover. Set the grip earlier, open the guide hand as it leaves the handle and let the frame dip before brushing up on topspin. In 24 controlled groundstrokes the trailing leg stayed within its modelled reach around contact.
- Choosing a stroke in a single-player match previews its target during the outgoing flight or before receiving a serve. It leaves the live ball and swing timing alone. Across 26 controlled shots, all 2,658 samples matched the previous ball, landing spot, aim, player positions and score.
- Follow the net tape with a continuous weave and level bottom cord. Hide the map's centre strap beneath the active game. Refined the shared courtside bag, flask and strung spare racquets in Blender. Two exports matched at 300 triangles for the kit.
- Keep the active option in view after rotating a phone, including at 812 × 275. Checked six WebKit phone sizes, Chromium, touch, keyboard, simulated gamepad and replay. All 526 tests and the production build passed. Physical iPhone and controller testing remains useful.

## 28 December 2026 · Drop shots and the full borough
- Green plays left-handed and coral right-handed. Both plant the opposite foot on compact slices and drops, stay flexed through contact and carry the open frame forward and down. Across 26 controlled shots all 2,658 samples matched the previous ball, landing spot, aim, player positions and score.
- Touching just beyond the net on the main court or inset now preserves fine aim. At full zoom-out the map frames the projected borough beside the desktop directory. Checked the outline, pins and manual pan on phones and at 800, 1024 and 1376 px desktop widths.
- Checked 300 source cells and all 114 enclosures against the rally picker. Added Blender net tension cables, crank grips and dormer ridges, vents and glazing bars within the existing batches. Repeat exports matched.
- On tour keeps diary controls in view during searches and returns focus to the selected event. Checked six WebKit phone sizes and Chromium. All 529 tests and the production build passed. Physical iPhone testing remains useful.

## 28 December 2026 · Low volleys and tour maps
- Both players set the volley grip and bend earlier for a dipping pass. They plant the opposite foot and keep the follow-through low. Across 16 feeds and 1,604 samples the ball, aim, player positions and score matched the previous game.
- A resting thumb stays neutral on the movement pad. A second touch can aim without taking over the pad. Tested two simultaneous touches in Chromium and single-touch movement in WebKit.
- At full borough zoom, hovering or focusing a dot reveals its name. On tour keeps the regional map visible until a city is selected. Checked all seven regions across six WebKit phone sizes and desktop Chromium. Refined the Blender canopies and flower planters shared by the show courts.
- All 530 tests and the production build passed. Wrote the separate native iPhone scope and checked the sample Swift flight against the browser calculations. Physical iPhone play remains untested.

## 28 December 2026 · Smashes and touch aiming
- Both players bend the hitting elbow before a smash, hold the grip through contact and fold the free arm across the turning chest. The front foot rolls onto its toes at full reach. Across 16 feeds and 1,528 samples the ball, landing, aim, positions and score matched the previous game.
- Resuming an embedded match by touching the court preserves the aim point. Checked in Chromium and WebKit, including the inset view. Physical iPhone play remains untested.
- In short landscape views On tour shows the complete event title. Tapping On tour again returns to the selected marker. Checked six emulated phone sizes and desktop Chromium.
- Refined the shared swan-neck streetlights in Blender for Islington and both Atlas clubs. Repeat exports matched. All 531 tests and the production build passed.

## 28 December 2026 · Serve balance and court footwork
- Both players extend through the falling toss, keep the hitting hand on the same bevel as the racquet turns and balance the landing with the rear leg. Across 24 flat, slice and kick serves, 1,872 samples matched the previous ball flight, aim, positions and score.
- Touching the near court during an outgoing shot reveals the planned return before the thumb moves. Tested the full and inset views in mobile browser emulation. Physical iPhone play remains untested.
- Map players load their knees, split-step and shuffle sideways with level soles in the borough and club views. Raised the shared bench backrest and added a small brass plaque in Blender. Repeat exports matched.
- Restored the phone menu handle and widened small touch targets. Returning to On tour in short landscape keeps the UK marker, stops and tournament title visible. All 533 tests and the production build passed.

## 28 December 2026 · Slices, drop shots and phone controls
- Both players step farther into slices and stay lower through contact. The free arm folds with the chest on forehands and balances the reach on backhands. A steadier grip and earlier recovery soften the transition out of slices and drop shots. Across 60 returns and 24 serves, 9,932 simulation samples matched the previous ball flight, aim, positions and score.
- A thumb just past the net in the close-up inset keeps the intended target without blocking short drops. Tested in emulation. Physical iPhone play remains untested.
- Borough and Atlas rallies now use distinct free-arm movement on each wing. Refined the shared slate dormers and sash windows in Blender. Repeat exports matched.
- Kept all six map angle controls in reach in short landscape, enlarged phone controls and separated crowded On tour targets on narrow phones. All 535 tests and the production build passed.

## 28 December 2026 · Drives, planted feet and the event diary
- Both players set the racquet earlier, plant through drives and topspin, and recover with steadier wrists. All 24 drive and topspin returns had both feet down at impact. Over 60 returns and 24 serves, 9,932 simulation samples matched the previous ball flight, aim, positions and score. Restored keyboard aiming after a pointer press on Sound.
- Kept miniature players’ feet planted through borough and Atlas swings. Refined the courtside towels and paving in Blender within the same triangle budget. Repeat exports matched.
- Joined the borough outline at corners, improved day and night label contrast and moved City of London clear of the boundary.
- The phone hub restores focus and scroll position. The On tour diary count jumps to the first matching event on short screens. All 538 tests and the production build passed. Phone checks used emulation. Physical iPhone play remains untested.

## 28 December 2026 · York Bridge, court labels and lobs
- Rebuilt the desktop and phone maps from all 300 source cells. Included the York Bridge extension behind the twelve Regent’s Park courts. Preserved courtyard openings, joined street edges, separated nearby court names and aligned the Atlas distance map with the wider image.
- Updated the Blender rooftop extractors across the borough and both clubs without increasing triangle count. Repeat mesh exports and overview bakes matched.
- Both players plant through the lob and recover with a steadier grip. The two-handed finish clears the face. A single arrow tap now makes a smaller adjustment before a lob or drop shot. Eight matched replays cover both hands and both wings.
- On phones the court count jumps to results and Tour map returns to the event pin. Separated closely spaced German tour labels. All 542 tests and the production build passed. Phone checks used browser emulation.

## 28 December 2026 · Net play, court surfaces and neighbourhood planting
- Both players settle through volley contact, release the guide hand earlier and recover with steadier grips. In 32 feeds, 30 volleys held both shoes down at contact, up from 26. The two widest running steps continue through. Shoe shadows now follow heel lift.
- Fine touch aiming on the near side of the inset now moves serve, drop and lob depth by at most 0.4 court units for an eight-pixel drag. Confirmed a queued lob landed on its adjusted target in emulated portrait and landscape play.
- Added shaped windscreen panels with stitched hems, timber planter details and inset points on scoreboards. Reshaped the shared Blender holdall within the same 88 triangles.
- Included illustrative garden plots, courtyard beds, small shrubs and avenue trees in both overview sizes using the existing placement rules. Excluded recorded trunks inside buildings. Repeat image and model exports matched.
- Empty On tour searches and Saved diaries now offer reachable recovery actions. All 546 tests and the production build passed. Phone checks used browser emulation.

## 28 December 2026 · Court movement and saved tournaments
- Manual movement follows the same camera axes as aim on angled courts. Checked 3,648 runs at both ends of 114 courts and a straight run on Highbury Fields View 10.
- Both players carry the frame through the split step and bring it back closer to the body when braking. Ball flight, targets, positions and scores matched across 92 recorded feeds. At map scale each waiting player supports the throat and releases for the stroke.
- Refitted the Blender doorway, fanlight and brass detail to a pitched stone hood shared across the borough and the London clubs. The assembly uses 55 triangles, down from 56.
- Removing the only visible saved event keeps it open with the month and search intact. Checked phone layouts in emulated WebKit and Chromium. All 549 tests and the production build passed.

## 28 December 2026 · Returning to ready and finding a court
- Both players bring the free hand around the grip after a forehand and open the balancing arm on a backhand slice. Ball flight, placement, player positions and scores matched across 92 recorded practice feeds.
- Fine touch adjustments resist sideways drift during a depth change. In portrait and landscape emulation, a two-pixel sideways wobble moved the target about 0.10 court units, down from 0.26–0.27.
- Map players take another shuffle on wider runs and keep the planted foot steadier. Rebuilt the shared Wimbledon and Queen’s seats in Blender with a contoured back and rolled front at the same triangle count.
- Search brings the first matching item into view in Courts, Coaching, Gear and On tour. Checked phone layouts in emulated WebKit and Chromium. All 552 tests and the production build passed.

## 28 December 2026 · Wide volleys and the turn back to centre
- Both players keep separate shoe tracks through touchdown, return to a balanced stance after diagonal runs and open the free arm earlier on a backhand volley. In 1,024 simulated recoveries, 52 previously fell below the spacing threshold. All now pass. Across 92 recorded feeds, player positions, targets, ball, landing and scores matched.
- Touch steering now returns to the starting line after a small wobble, a longer drag and a reversal. Checked serves, lobs, drops and queued shots in portrait and landscape Chromium emulation.
- Map and club players watch the bounce while their shoulders turn. The shared Blender kit has a folded collar and twin stripes at the same triangle count.
- Reopening a diary entry from Whole world brings the city pin into focus. WebKit and Chromium checks covered five screen sizes each. The production build and all 555 tests passed.

## 28 December 2026 · Backhand preparation and braking
- Both players set the racquet head behind the hand on backhand volleys, drops and slices. The descending shoe holds its landing spot when braking. Across 92 matched feeds, the ball, landing, targets, player positions and scores matched for all 11,268 frames.
- Small thumb movements on the aiming inset have less effect perpendicular to a drive, topspin or slice drag. Checked queued shots in portrait and short landscape.
- Map and club rallies have soft shadows under the ball and shoes. Rebuilt the shared flower borders and planters in Blender with open petals at the original triangle count.
- Filters at the end of the On tour diary returns focus to the heading and preserves search. Checked six viewport sizes in Chromium and WebKit. The production build and all 558 tests passed.

## 28 December 2026 · Diagonal retreats and club links
- Both players settle the descending shoe earlier on a diagonal retreat. Average slide in the final frame fell by 73–85% over 2,100 simulated landings at 30, 60, 75 and 120 fps.
- Drives and topspin shots extend longer before the elbows fold. The hitting hand unwinds more gradually after a slice or drop. Ball, landing, targets, player positions and scores matched the previous release across 92 recorded returns and 11,268 frames.
- Touch aiming near a line no longer carries a small wobble into the next turn. The Blender racquet has a tapered guard and wrapped grip with 16 fewer triangles. The shared bench gained rounded arms at the same triangle count.
- Club links reveal the selected On tour heading and keep compatible filters. Checked both London clubs and simulated portrait and short landscape layouts in Chromium and WebKit. The production build and all 561 tests passed.

## 28 December 2026 · Mobile browser sound
- Sound remains opt-in. The button confirms a running context with a short bounce, offers Retry sound after a blocked start and recovers interrupted or closed sessions during play.
- The game requests playback only for enabled, running audio when the browser session is automatic. Mute, pause and page exit release it. Existing impact synthesis covers delayed or failed recordings. Local venues and double faults stay free of applause.
- The build and 562 tests passed. In simulated mobile WebKit and Chromium the embedded match produced a measurable serve signal with and without working clip decoding. Tested interruptions, retry, pause, mute and page exit. The analyser used a silent output and simulated audio session policy. Physical iPhone speaker and Silent mode behaviour remain unverified.

## 28 December 2026 · Landing and balance
- Both players land the descending shoe under the hip after a late stop and open the stance on the following step. Checked 654 two-foot flight landings at 30, 60, 75 and 120 fps.
- The shoulders extend gradually, the upper hand stays on its bevel longer and the head tracks the ball independently of the shoulder turn. Compared 92 returns with the previous motion across 11,268 frames. Player locations, targets, ball, landings and scores matched.
- A thumb lifting after an inset drag can still adjust depth without a one-pixel wobble moving the aim sideways. Blender court kits gained a bag zip and flared spare grips. Roof fans gained guard stays and louvre supports. Each model fits the 300-triangle budget.
- London icons fit short landscape views. Returning to On tour reveals the chosen city and keeps menu focus. Verified nine simulated WebKit sizes and three Chromium sizes. All 566 tests and the production build passed.

## 29 December 2026 · Recovery steps and the slice
- Both players lift the higher shoe clear on a turn and give a longer shuffle more clearance. Across 92 matched returns, the largest frame-to-frame toe movement below 3 cm fell from 12.4 cm to 8.6 cm.
- Slices come back towards ready sooner. The hand releases around the handle as the elbow folds, reducing peak backhand slice grip rotation from 18.6° to 16.2° per frame. Ball, target, player and score states matched over 11,268 frames.
- Switching shots during a sideways drag now measures depth from the new preview. Verified fine changes and deliberate reversals in Chromium touch emulation, plus both directions on three inset sizes in tests.
- Regenerated the shared net hardware and dormers in Blender. On short phones, London icons links directly to the club details and the On tour diary fits more filters in view. Checked nine simulated sizes in WebKit and Chromium. Production build and 569 tests passed.
- A follow-up live test at 568 × 320 caught a three-pixel reversal reported as 2.999992 px. With a 0.0001 px tolerance the same touch coordinates produce the expected 0.406-unit depth adjustment without moving the width. A 2.99 px turn still uses fine aim. Rechecked the build and 569 tests.

## 29 December 2026 · Lobs, braking and touch aim
- Both players carry the trailing foot higher through the last braking step without delaying touchdown. A longer lob finish releases the upper hand as the elbow lowers. Peak supporting hand rotation on backhand lobs fell from 18.5° to 14.1° per frame at 60 fps. Player, ball, target, landing and score states matched across 92 feeds and 11,268 frames.
- A small thumb wobble against a placement limit now returns to the chosen line. Deliberate reversals still move on the first pixel. The sound button shows a pending start for up to 900 ms before offering a retry. Checked Web Audio output, blocked startup and failed sample decoding in mobile browser emulation.
- Rebuilt the 220-triangle bench in Blender with curved arms, tapered inlays and a brass tennis ball. The borough and Mini tennis use the same geometry.
- Unmatched On tour searches keep the query and focus the zero count and Reset. The field moved 1 px instead of 58–64 px at the two short landscape sizes tested in WebKit. Checked nine layouts in each of WebKit and Chromium. Production build and 572 tests passed.

## 29 December 2026 · Topspin, drop shots and park gates
- Both players hold the push-off a little longer and relax through the finish on drives, topspin and drop shots. Peak hitting-hand rotation after a topspin forehand fell from 16.4° to 13.5° per frame at 60 fps. Player positions, ball, targets, landings and scores matched across 11,748 frames from 92 local returns.
- A final nudge on the small aiming court keeps the other axis steady through minor lift drift, including after diagonal steering. Checked deliberate diagonals, both sides and six shot choices.
- Rebuilt the shared park gate in Blender with arched trim, diamond inlays, a tapered canopy and folded hinges. The bounds and 420-triangle budget are unchanged. Two exports matched byte for byte.
- Courts, Coaching and Gear keep the count and Clear within reach after an unsuccessful search. Coaching and Gear now jump to results like Courts. Checked all three in seven layouts each in WebKit and Chromium. The production build and all 573 tests passed.

## 29 December 2026 · Timing the serve
- Both players push off and turn the racquet upright earlier on the toss. The serving hand stays on the bevel as the flat and slice finishes fold down and the kick travels out. Peak hand and racquet rotation at contact fell from 34° to 15.7° in one frame at 60 fps. The ball, targets, landings and scores matched across 1,872 frames from 24 local serves.
- Two-player aiming clears the service-box target after a legal bounce and keeps it after a first fault. Reproduced and checked both servers with simulated controllers.
- Rebuilt the shared enamel clock in Blender with minute marks, tapered hour indices, shaped hands and a brass centre pin. Two exports matched and the triangle count fell from 636 to 624.
- On tour now brings the search controls and count back into view after Reset. Checked 54 cases across nine viewport sizes in WebKit and Chromium. The production build and all 574 tests passed.

## 29 December 2026 · Recovering from the volley
- Both players ease off the planted toe on a diagonal retreat. Average movement at the first step fell from 19.1 to 12.7 mm at 60 fps in the retreat test. The forehand grip unwinds with the block and the free hand comes forward earlier on a backhand volley. Its peak movement after contact fell from 20.8 to 17.7 cm per frame. The ball, player positions, targets, landings and scores matched across 11,748 frames of 92 local returns.
- A solo first fault restores the placement chosen at the toss even after a groundstroke preview. Checked assisted and manual play, the kick default, fine adjustments and both servers with simulated controllers.
- Removing a tournament from the On tour Saved list focuses the next heading, or the previous one at the end. Checked 54 cases across nine viewport sizes in WebKit and Chromium, including a second Enter.
- Rebuilt umpire chairs and garden furniture in Blender. Two exports matched with the same bounds. The chair fell from 540 to 536 triangles and the garden set stayed at 236. The production build and all 575 tests passed.

## 29 December 2026 · Between points
- Added presentation-only match intervals for both handed players, including ball wear, net recoil, pickups, three bounces, racket carries, drink breaks, the opening coin and final handshake. The computer's existing toss deadline takes precedence over the interludes. Club and Expert solo games use a tracking umpire and a runner instead of aiming and landing rings.
- The park shares one schedule for quiet visitors. Outdoor matches follow visitor time across a 24-minute day, with explicit indoor and floodlit choices preserved. The sound control gates the effects. No new settings or music.
- Separated walking foot placement from rally footwork. A short diagonal thumb lift now keeps fine aim. On tour keeps visible focus through a phone rotation without undoing manual scrolling.
- Rebuilt floodlights, street lanterns and articulated umpire sleeves in Blender. Two exports matched. The production build and 588 tests passed. Browser checks covered all seven groups in order, harder rivals and the existing computer serve deadline. Phone and sound checks used emulation.

## 30 December 2026 · Pickups, pivots and direct touch aim
- Corrected the knee flex variable masking the pickup reach. Both players now ease out of the last swing, lower the frame, reach the ball and turn into the handoff. The visual pass starts from the reaching hand. The existing scoring, skip and computer serve clocks are unchanged.
- Measured stride in projected court units, separated short pivots from full stride and started slice recovery earlier. Direct drags on the far half of the touch inset now filter incidental single-axis lift drift.
- Increased touch targets in the hub and Atlas. Rebuilt the shared folded leaves in Blender with unchanged bounds. Two bakes matched.
- Passed 591 tests and the production build. Compared 11,748 sampled frames of 92 returns against 5f1c62f, including both hands. All nine browser groups passed. Use a day timezone for the park sequence, since the hour starts on the visitor clock. Tested WebKit and Chromium touch emulation in both orientations. Physical iPhone feel and audio remain to be checked on hardware.

## 30 December 2026 · Planting for wide returns
- Both players keep the descending shoe on its mark when braking into a shot. They start the topspin loop 20 ms earlier and unwind the lower grip over more of the two-handed follow-through. Across 92 scripted returns the near-ground toe movement before contact peaked at 1.9 mm per frame, down from 31.4 mm, sampled at 60 fps. Positions, targets, ball flight, landings and scores matched 5391130 across all 11,748 frames.
- Steadied quick inset taps released before the first move. Tested 40 touch cases in WebKit and Chromium, including deliberate changes of depth and direction. Expanded touch targets for On tour and Play locally. Venue and weather selectors keep their 16 px text after rotation.
- Rebuilt the shared tree crowns and both pairs of shoes in Blender. Two exports matched. The four changed parts keep their bounds and each shoe uses two fewer triangles.
- Production build and 594 tests passed. Browser checks covered all nine match scenarios, all 25 mapped venues, both Atlas clubs and the 82 tournament events. Touch results use emulation. Physical iPhone feel and speaker output remain unverified.

## 30 December 2026 · Short braking steps and close court markers
- Both players settle short, low steps before adjusting their stance and release the slice grip in time with the arm. On the sampled left-handed drop shot the landing shoe travelled under 0.1 mm horizontally in the last frame of the step, down from 38.2 mm. Peak wrist rotation in the right-handed backhand slice fell from 15.7 to 12.7 degrees per frame at 60 fps. Across 92 scripted returns, player positions, targets, ball flight, landings and scores matched ea043b9 in all 11,748 frames.
- Filtered small finger lifts in the full court while preserving diagonal steering. Chromium and WebKit covered 40 simulated releases. All nine match scenarios passed in order. Check feel and sound on physical iPhone hardware separately.
- Kept the London and On tour maps alongside the details in short landscape views and restored the club heading after a switch. Tested all 82 events at four widths. In the borough overview, shifted crowded numbers with a line back to the court and split overlapping touch areas between nearby dots. Hit-tested 59 marker centres across three layouts and visited Golden Lane Estate and Waterlow Park by touch.
- Rebuilt the bench supports and folded towel in Blender. Repeat exports matched, with unchanged triangle counts and bounds.
- The production build and all 597 tests passed. Visited each of the 25 venues in Chromium and checked the multi-court selectors against the map catalogue.

## 30 December 2026 · Volley recovery and rotating the borough
- Let each shoe land before it reaches for another step. The sampled left-handed volley showed 0.14 mm of horizontal travel at touchdown, down from 13.17 mm. The upper hand eased off the right-handed topspin backhand at a peak of 14.1 degrees per frame, down from 15.6 at 60 fps. Across 92 returns, player positions, targets, ball flight, landings and scores matched cca3b2c in all 11,748 sampled frames.
- Kept small diagonal wobbles from engaging aim just before lift. All 70 simulated aiming cases and nine match groups passed. Start the park check in a morning time zone so that its simulated afternoon stays in daylight. Physical iPhone feel and speaker output remain unverified.
- Repositioned crowded overview numbers while rotating the map. In two phone layouts across 65 angles each, 37 marker centres opened a different court before the change and none did afterwards. The fixed controls can still obscure locations during rotation. Both edge taps opened Golden Lane Estate.
- Kept focused London club details visible across rotation. Checked all 82 On tour events at four sizes, both clubs and 25 map venues. Rebuilt the shared courtside holdall in Blender with a tapered grip end. Two exports matched with the same triangle count and bounds.
- All 602 tests and the production build passed.

## 30 December 2026 · Slice recovery and steady touch aim
- Spread the first backward step's slowdown over the descent and eased the supporting palm off the drop shot. Across six backhand drops at 60 fps, peak hand rotation fell from 15.04 to 14.14 degrees per frame. Against ef2a385, all 11,748 frames from 92 returns matched for player positions, ball flight, landings, targets and scores.
- Kept a small crosswise finger movement from changing the other aim coordinate on direct touches. Passed 45 Chromium and WebKit phone checks, nine match scenarios in sequence and a real-time production-build replay. Physical iPhone feel and speaker output remain unverified.
- Measured court labels from the displayed number after avoiding neighbouring pins. At 320 × 568, the same 65 turns now show zero clipped labels instead of twelve. At 390 × 844 none clipped either. Both Golden Lane taps reached the correct court. Fixed controls can still cover markers when turning the map.
- Kept the focused local comparison time visible through rotation unless the visitor had scrolled away. Checked the hub, both Atlas clubs, all 82 On tour events at four sizes and 25 map venues. Reshaped the two courtside racquet forks in Blender. Repeated exports matched with unchanged bounds and triangle counts.
- All 605 tests and the production build passed.

## 30 December 2026 · Retreating footwork, volley grip and phone map rotation
- Both players now settle the outside foot sooner when braking backwards. The supporting hand closes more gradually on a backhand volley. The largest turn while gripping fell from 15.76 to 12.95 degrees per frame at 60 fps. All 11,748 frames across 92 returns matched 99cebc3 for player positions, ball, landings, aim, targets and score.
- Kept straight baseline drags on the intended line when a small wobble clips a boundary. All 85 Chromium and WebKit pointer sequences passed, and five queued slices landed as aimed. Checked nine match scenarios in order and replayed the production build. Phone checks used emulation.
- Rotating the fitted phone overview keeps the court group below the controls. No visible numbered centre was covered or opened a different court in 260 views across four sizes. Two production-build tilt and turn round trips restored all eight centres to the pixel. Small secondary dots retain their map positions and can still pass under controls.
- Kept On tour map controls and nearby stops in view after rotating with a city focused. Checked 82 events at four sizes, both Atlas clubs, the phone hub, 25 borough venues and five Golden Lane taps. Rebuilt the shared park flowers as open cups in Blender with unchanged bounds and triangle count.
- All 610 tests and the production build passed.

## 30 December 2026 · Lob recovery, touch aim and court markers
- Both players now carry momentum into the next stride and brake earlier on a diagonal retreat. The supporting hand releases more gradually on a backhand lob. Its peak turn fell from 14.07 to 13.36 degrees per frame at 60 fps. Across 92 returns all 11,748 frames matched 35f1e77 for player positions, ball, landings, aim, targets and score.
- Lifting a finger just across the drag threshold no longer pulls a straight shot off line. All 144 simulated touch sequences passed and all six queued slices landed as aimed.
- On small phone overviews, court dots beside the toolbar move clear of it with a fine line back to the court. Across 260 views at four sizes, toolbar overlaps with these dots fell from 138 to zero. Five targeted taps opened the intended courts. Visited 25 venues and reshaped the shared borough and Atlas net fittings in Blender within the same 163 triangles per post.
- On tour keeps the diary search and filters together on rotation, prioritising the focused control when space is tight. Checked 30 rotations in Chromium and WebKit. Phone checks used emulation.
- All 613 tests, the production build and nine ordered browser scenarios passed. Used a daylight starting hour to check the squirrel, then checked the fox and owl at night.

## 30 December 2026 · Topspin, first steps and landscape courts
- Both players carry an airborne adjustment into a chase and ease their feet apart before landing. Extended the topspin finish and eased both hands through the shoulder turn. At 60 fps the largest supporting-hand turn in the topspin backhands fell from 14.09° to 13.08° per frame. Across 92 scripted returns, all 11,748 sampled frames matched the prior player and ball states, aims, landings and scores.
- A touch release just past the drag threshold keeps the visible aim after a slight drift. Rotating the phone clears the old finger position. Checked 198 touch sequences across Chromium and WebKit emulation, including six queued slices.
- Reshaped the shared racquet throat and shoulder inlays in Blender. Two exports matched and the frame, strings and handle together still use 588 triangles.
- Landscape markers fit around the controls and keep their court anchors. The listed time stays beside the corresponding number where space permits. Across 65 views at each of six landscape sizes no court marker centre was covered. Checked both Atlas club links on narrow screens and all 82 On tour entries at four phone sizes.
- All 616 tests, the production build and nine ordered game scenarios passed. Rechecked the build and the shortest keyboard label layouts after clearing the second toolbar row. Phone checks used emulation.

## 30 December 2026 · Slice and drop recovery, touch previews and court numbers
- Both players ease their heels down and push off progressively. Extended the slice and drop finishes and supported the slice grip as the elbow folds. At 60 fps the largest hand turns on a backhand slice and drop fell from 14.0 to 13.6 and from 14.0 to 13.2 degrees per frame respectively. Ball, target, player and score data matched the previous build across 92 returns and 11,748 frames.
- A sideways adjustment during a drop or lob preview keeps the original depth when switching back. Deliberate depth changes still start at the visible preview.
- Rotated the line from each displaced number to its court so it stays visible at shallow angles. Checked 1,729 displaced numbers across 390 views at six landscape sizes. No covered marker centres or clipped number labels.
- The shared Blender water bottle has a tapered base and raised spout. Two exports matched at the original 28 triangles. On tour keeps the selected region and Indoor events in view at 568 by 320 and gives search more room on short screens.
- All 617 tests, the production build and nine ordered game scenarios passed. Checked On tour at 15 sizes in each of WebKit and Chromium. Phone checks used emulation.
- The live angled view at 844 by 390 exposed a further case. A horizontal swipe could push against the preview limit and replace the original depth without visibly changing it. Depth now follows the displayed spot. Reproduced the failure in a regression test, then checked inward reversals and queued returns in Chromium and WebKit. All 618 tests and the production build passed.

## 30 December 2026 · Match centre and the wider map
- Match centre now shows the selected location, individual sets, game points, server and longest rally alongside the existing match statistics. The current score stays visible while editing the proposed settings. The desktop layout is 576 px tall at 1592 × 1003. The shared action bar stays reachable on short screens.
- Played a point, checked 15–0 in the panel and on court, applied manual movement without losing the point and started a new match at Wimbledon. Verified cancel, Escape, focus return, pause, setup, camera and replay access on desktop and in Chromium and WebKit phone emulation. All nine ordered play scenarios passed.
- Added 2,282 illustrative trees along open streets in 224 cells. The full suite caught a triangle overrun in the Highbury pilot. Capping the new trees there at four gave 689,594 triangles and 70 draws, within the original limits.
- Rebuilt the desktop and phone overviews with clearer streets, footpaths, water, parks, brick and slate. All new tree centres line up and the original overview court pixels are unchanged. Wimbledon and Queen’s have planted walks and larger skylights within existing tree and border budgets. Added mapped lawns and made the clay courts by the lake easier to distinguish.
- All 621 tests and the production build passed. Checked the desktop and phone overviews in daylight and at night, and verified that the desktop WebP matches the master pixel for pixel. Phone checks used emulation.

### Street life, club terraces and serve recovery

- Places now opens seven Street life scenes. Added a borough overview destination for each moving miniature and checked the first phone arrivals. A roof and tree obscured two subjects, so Street life now looks down more steeply.
- Smoothed both servers’ grip release and follow-through. Compared 24 serves over 1,872 frames in Chromium. Targets, ball movement, player positions and score matched the previous build. The standalone game client reached a rally.
- Added rolling axles and paint variations to traffic, plus illustrated outdoor tables at Wimbledon and Queen’s. Checked pause and resume and kept both clubs’ furniture clear of mapped paths.
- Street life now follows the selected instance by cell and batch, without holding on to evicted geometry. Scene searches also recognise terms such as “bikes” and “narrow boat”. Checked all seven arrivals in desktop Chromium and emulated WebKit, including a moving jogger label and a stationary picnic label. Checked keyboard focus, search, short landscape and all five hub tabs.
- All 635 tests and the production build passed. All nine ordered play scenarios passed with a fixed morning start. A run starting in the afternoon had crossed into the in-game evening before the daytime squirrel check.

### Park walks, street windows and volley footwork

- Added dogs on checked paths with their walkers and a Places shortcut to follow them. Checked all eight Street life choices on mobile WebKit. Window boxes face mapped streets, partial blinds respond to room lighting and small drifts of flowers fade out on park lawns with distance.
- Both Atlas clubs gained neighbourhood walks, planting and benches. The taller phone directory keeps the same filters and scroll surface across all five sections. Court detail keeps the original height.
- Smoothed the extended foot on the first diagonal step back. Compared 92 returns over 11,748 frames with d565d9a. Ball motion, targets, player coordinates and score matched. The standalone game client reached a rally with a keyboard serve.
- Built all 300 map cells locally. Found 3,229 window boxes across 224 cells and 27 dogs in 19 parks. The Highbury pilot used 687,916 triangles and 70 draws. Chromium and WebKit checks covered expanding and restoring the directory, filters, court details and rotation.
- All 640 automated tests, the production build and nine ordered 3D tennis scenarios passed. Phone checks used browser emulation.

### Walking companions, rooftop planting and shot placement

- Built all 300 map cells. Counted 274 walking pairs in 224 cells and 526 illustrative rooftop gardens in 165 cells. Highbury used 688,220 triangles and 70 draws. Wind moves the 12 Wimbledon and six Queen’s pennants on the club clock.
- Smoothed forward landings, body-shot shoulder turns and the start of both players’ racquet dips. Across 92 returns and 11,748 frames, player coordinates, shots, targets, ball flight and score matched c452d07.
- Sideways key and stick adjustments preserve depth behind a drop or lob preview. The placement guide shows the available depth in Social and two-player games. Club and Expert retain their clear court. Checked touch and keyboard aim, a queued slice landing and a standalone serve.
- Added area filters to Rallies. Checked all 25 destinations in the list, six in Islington and 19 beyond, with search, Booking and Local at five emulated WebKit phone sizes. All 648 tests, the production build and nine 3D gameplay scenarios passed.

### Trades vans, doorstep planting and match controls

- Built all 300 cells. Existing kerb spaces now include 429 ladder vans across 204 cells. Paired potted bays frame 1,476 street-facing entrances across 224 cells. Added 86 foraging pigeons beside 43 picnics. Highbury used 689,788 triangles and 70 draws.
- Checked ten Atlas rally boards on five show courts across Wimbledon and Queen’s. Each pair stays in sync through play, pause and a change to night lighting.
- Softened lateral foot plants for both players and completed the weight transfer on serve landings. In 92 controlled returns across 11,748 frames, player coordinates, targets, shots, ball paths and score matched 533bf29.
- Added optional Show my aim for Club and Expert, plus drop and lob ranges in Close-up. Checked that applying the guide keeps the score. Tested phone Stats, pending settings and portrait to landscape changes in emulated WebKit, including 320 × 568, 390 × 844 and 844 × 390.
- TypeScript, all 652 tests, the production build, a standalone serve and nine 3D gameplay scenarios passed locally.

### Cycle couriers, bench readers and touch aiming

- Built all 300 cells. Counted 147 courier slots among 644 cyclists, 782 readers on existing benches and 285 washing lines in rear gardens. Neighbouring cells share road occupancy, so these are totals across individual cells. Omitting buried faces on paving and roads kept Highbury at 689,566 triangles and 70 draws.
- Added Readers and Couriers to Places → Street life and arranged the ten choices in two columns on phones. A paused start exposed a shared road claim that could leave the courier pin without a rider. Reproduced it with neighbouring cells loaded first, then verified the new starting route in the same test and mobile WebKit.
- Checked the two end boards and pin placement on each of the five Atlas show courts at Wimbledon and Queen’s.
- Softened both players’ follow-through and extended the lead foot plant on low slices and drops. Compared 92 returns over 11,748 frames with 2df83dc. Player positions, shot targets, ball paths and scores matched. Tested sideways touch drags across drop and lob previews on the court and Close-up inset. Both restore the original depth on switching back.
- Checked a standalone serve and nine 3D gameplay scenarios locally. Tested mobile menu fit and final-row taps in WebKit at widths from 320 to 844 CSS pixels.

### Park walks, shopfronts and court navigation

- Assembled all 300 cells. Counted 26 pram walks in 25 green spaces, 2,492 rooftop aerials, 127 produce displays and 24 hanging pub signs. These are illustrative details. Motorbikes carry rear cases inside the existing traffic clearance. Retriangulating the flat junction and tree discs kept the Highbury sample at 689,496 triangles and 70 draws.
- Smoothed both receivers’ split steps and turns into the incoming shot. Compared 92 returns over 11,748 frames with 0daa272. Ball paths, player positions, targets and scores matched. Checked the held serve guide and sideways adjustments to lobs and drops in portrait and landscape.
- Tested court stepping and the details sheet at Wimbledon and Queen’s. Checked all 22 station services against the search results and tested the 3D filter in mobile WebKit, including short keyboard-sized viewports.
- All 664 tests, the production build, a standalone serve and nine 3D gameplay scenarios passed locally. Phone checks used browser emulation.

### Planted streets, park rides and volley footwork

- Built all 300 cells and counted 179 illustrative kerbside seats in existing parking bays, 199 rooftop pergolas and 58 scooter riders alongside adults. The Highbury sample measured 689,180 triangles in 70 draws. Tested the Scooters and Pram walks pins and the last row of Places in mobile WebKit.
- Both players now keep the front shoe down through a volley and transfer weight for longer on low pickups. Compared 92 returns across 11,748 frames with 617c3cf. Positions, targets, ball flight and scores matched. Checked the held serve and shot placement cues in portrait and landscape.
- Stepped through 82 tournaments with the new diary navigation and checked filtered and saved lists. Short landscape checks included 275 CSS pixels of height.
- All 667 tests, the production build, a standalone serve and nine 3D scenarios passed locally. Phone checks used browser emulation.

### Shop displays, park flocks and groundstroke follow-through

- Built all 300 cells. Counted 86 illustrative flower stands, 342 pitched solar arrays and 256 additional birds. Inspected the street ironwork and rotated views of the shopfronts. Highbury measured 689,464 triangles in 70 draws. Companions gesture in turn at stops. The scooter check caught a hand leaving the handlebar, so riders and pram pushers keep both hands in place.
- Compared 92 returns over 11,748 frames against 01bf9a2. Both players turn through the finish on drives and topspin. Contacts, ball flight and scores matched. Checked the Close-up aiming line on serves, drops and lobs, including release, plus single-key adjustments before queuing a return.
- Checked the saved Rallies filter through search, booking and rotation. Tested Travel & access for both London clubs, including keyboard focus and 275-pixel-high landscape. Phone checks used browser emulation.
- All 673 tests, the production build, a standalone serve and nine 3D scenarios passed locally.

### Pavement shoppers, garden glasshouses and low slice returns

- Built all 300 cells and counted 176 illustrative greenhouses in 103 cells. Added swinging shopping bags on 97 pavement walks, striped shades at 31 of 77 picnics and warmer lamps behind selected windows after dark. Inspected day and night views. Highbury measured 689,824 triangles in 70 draws.
- Compared 156 returns over 19,318 frames against 44fa690. Both players keep their knees flexed and lift the rear heel as the frame extends after low slices. Contacts, ball flight and scores matched. Checked temporary keyboard and simulated gamepad placement guides, touch serves, drops and lobs.
- Checked the four-stop Places tour through backtracking, restart and end. Checked the Atlas Week and People shortcuts and return to Court times with venue and period preserved. WebKit and Chromium checks included rotation and 275-pixel-high landscape. Phone checks used browser emulation.
- All 675 tests, the production build, a standalone serve and nine 3D scenarios passed locally.

### Cyclists, park benches and Mini tennis returns

- Checked all 300 cells. The existing parking spaces now include 230 illustrative convertibles in 156 cells, and 139 dogs share park readers’ benches in 104 cells. Inspected the warm clay ridges, street scene and park. Fine upright rails and pipes omit hidden undersides. Highbury measured 686,396 triangles in 70 draws.
- Cyclists lean into turns and shift with the pedals. Both players settle onto the front knee and use a shorter backhand pickup on drop shots. Compared 156 paired shots over 19,318 frames against 7b34f49. Contact positions, ball flight and scoring matched.
- Checked return placement from the rival’s serve through a change from drop to lob, plus touch, keyboard and simulated controller aiming. Checked separate Atlas court choices and resets, station search and return, and short landscape controls. Phone checks used WebKit and Chromium emulation.
- All 678 tests, the production build, standalone serve and nine 3D scenarios passed locally.
