# Mini tennis — Islington Tennis adaptation

Source: https://github.com/amirmushichge/pixel-plays
Pinned source revision: 0c2a70f6809478772ac0b3976496a5147e60a43e
Original game and software pixel renderer: Amir Mushich. Concept: abhi.
Original source is MIT licensed; the full copyright and permission notice is in LICENSE.txt.

Adapted files: engine.js and game.js (from tie-break/index.html). The scene, animation, shot timing, physics and synthesised effects derive from Pixel Plays. The Islington shell, responsive controls, mouse placement, pause/lifecycle handling, best-rally storage and rules helpers are additions. The game uses the selected map enclosure. Matches and opponents are illustrative.

No upstream music is included. Sound starts only when enabled. The Pixel archive retains its synthesised effects. The 3D game uses original generated sound effects in audio/ with variations in level, filtering, playback rate and position. They are not recordings from either tournament.

The app loads this self-contained page only while its transparent map card is mounted. The card shares App's overlay state and pauses map activity. The visible map can still redraw for resizing and streaming, so its geography remains behind the transparent court. Closing removes the iframe, canvas, event listeners and audio context. Empty canvas pixels are transparent; white court markings stay opaque. Hidden windows pause; sizing the embedded court keeps it in the same play session.

## Match play

The map opens one set by default. Match opens the scorecard, three opponent levels, best of three or five sets and a quick tie-break. Pick a Wimbledon show court or Queen’s Andy Murray Arena there, or start directly from Court view in the Atlas. The stands are illustrations for play. Each uses the live match clock, ball and score. Tap after the point to skip ball collection. The standalone page still opens the original tie-break. Active games and settings last until the iframe closes. The best rally stays on the device.

Tap the opposite service box or press Space to serve. Drag on your half to adjust the lime target at half speed and release to start the toss. Hit again near the top of the toss for power. Pick flat, kick or slice on serve. During a rally, choose drive, topspin, slice, lob or drop with the buttons or keys 1–5. With Assisted movement your player tracks the ball automatically and V toggles a net approach. Choose a target before the incoming ball reaches you.

In a solo match, aim while the rival prepares to serve or while your shot is travelling to preview the next placement with a small lime target. Drag on your half to move this target at half speed without covering it. The preview stops when the rival hits. Arrow keys follow the screen even on a diagonal court. Press as the ball comes back to prepare a return. You can tap again before contact to change placement. Drag on the far court to place the ball directly or on your half for finer control. Tap an arrow key for small adjustments to a serve or queued return, or hold it to aim faster. On a controller, hold the hit button to adjust your return with the aiming stick or D-pad until contact. Your chosen shot and timing stay the same.

In Match → Movement choose Manual to move with the left stick or WASD. Hold RB or Shift to sprint. Use the right stick, D-pad or arrows to aim. On touch screens drag the pad and tap the court with a second finger. Move along your half of the baseline before the toss. During rallies, press hit to prepare the swing and get within reach of the ball. Moving forward lets you volley after the serve return. Changing only movement keeps the score.

For local singles, open Match → Two players. Press a button on each standard gamepad and wait for both to show connected. P1 plays the near end in green and P2 plays the far end in coral. Both move manually, aim with the right stick or D-pad and hit with the bottom face button or right trigger. The receiver must let serves bounce. A high drive volley becomes an overhead. Losing either controller pauses play. Reconnect and press Start to continue. Full view gives both players a longer view down the court.

On a standard browser gamepad, use the left stick or D-pad to aim in Assisted mode. The bottom face button or right trigger hits in either mode. The left face button toggles flat/kick or drive/topspin, right slices and top lobs. The left bumper selects drop and the right toggles the net approach in Assisted mode. Start pauses and View opens Match. In the menu move up/down, change options left/right, confirm with the bottom button or go back with the right one.

The iframe owns scoring, sounds, pause, input and the simulation clock. The map attaches miniTennisRenderer to draw the exported Blender kit. Match play uses a baseline camera in portrait. Full view (F or R3) frames the court from behind your player, using native fullscreen where available. Use Restore to return to the original angle. Practice drills retain the diagonal projection for their targets. The embedded game opens directly in 3D. If the renderer fails to load, the player can retry or close the court. The original pixel court remains available on the standalone page.

Test hooks: render_game_to_text() reports visible state; advanceTime(ms) advances fixed simulation steps (at most ten seconds per call), switches the session to a manual test clock and honours pause. Reload to return to the real-time clock.
