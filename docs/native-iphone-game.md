# Mini tennis on iPhone

Keep the website as the main project. For the first native experiment, build one offline tie-break on one court. The question to answer is whether serving, aiming and returning feel good on a real phone.

## What runs the game

The website uses React and TypeScript. [MiniTennis](../src/components/MiniTennis.tsx) opens a [JavaScript game](../public/games/tie-break/game.js) with its own simulation. [Three.js draws the 3D scene](../src/scene/miniTennisRenderer.ts) using WebGL. [Player motion](../src/scene/miniTennisMotion.ts) and the [pixel renderer](../public/games/tie-break/engine.js) are also in the repository.

For an iPhone-only 3D game I would use **Xcode, Swift and RealityKit**. Write the rules and ball flight in plain Swift, draw the court with [RealityKit in non-AR mode](https://developer.apple.com/documentation/realitykit/arview/cameramode-swift.enum/nonar), and use SwiftUI for menus and the scoreboard. Non-AR gives the player a virtual court camera without needing to point their phone at a room.

Codex and Claude are coding assistants. The same Xcode project and tests can be used with either. Start with Codex and bring Claude in for a review after the first playable point. There is no need to choose a second assistant or buy an asset pack to begin. [SpriteKit](https://developer.apple.com/documentation/spritekit) would suit a 2D version. Revisit Unity or Godot if Android becomes a launch requirement.

## Three small milestones

1. **One repeatable shot.** Create a separate Xcode project with a Swift test target. Use a plain court, a net, a ball and a fixed portrait camera behind the baseline. Match the flight below, then check a ball that hits the net and one that lands long. The simulation decides the result. The renderer reads its positions.
2. **One playable point.** Use a Highbury Fields hard court, the green left-hander and the coral right-hander. Start with assisted footwork, one computer opponent, a serve and a drive on either wing. Tap or drag to place a visible target, then time the swing. Check that the strings meet the ball and the landing spot matches the preview on both sides.
3. **One complete tie-break.** Use [the existing scoring and aiming rules](../public/games/tie-break/rules.js). Play to seven with a two-point lead. Test 6–6, 7–6 and 8–6, service changes, a second bounce, pause, backgrounding, resume and restart. A phone interruption should never cost the player a point.

Before adding more courts, play a complete match offline on an actual iPhone. Check thumb reach, the home indicator, text size and whether the ball stays visible on the smallest supported screen. Aim for smooth 60 fps during rallies and measure it on the device. Keep the simulation on a fixed clock so a slower frame never changes a shot.

Next try manual movement. Use one finger for the movement pad and another for aim. Begin with the web game's thresholds measured from the centre as a percentage of pad width. Allow 6% for a resting thumb, reach full running speed at 34% and sprint at 40%. Releasing the aiming finger must leave movement unchanged. Then add volleys, spin, drops and lobs one at a time.

Leave the borough, Atlas, bookings, accounts, online play and purchases on the sidelines for this experiment. The app should run without a website login or a Lovable deployment.

## A first Swift test

This sample covers the flight up to the first bounce in clear conditions. In the web game's coordinates, x runs along the court, y across it and z upwards. The net is at x = 0. Keep those axes in the simulation and convert to the scene's coordinates when rendering.

Save this as `Drive.swift` and run `swift Drive.swift` on a Mac with the Swift toolchain.

```swift
struct Drive {
    let time = 1.10
    func position(_ t: Double) -> SIMD3<Double> {
        let from = SIMD3<Double>(-9, 0, 1.04)
        let to = SIMD3<Double>(7.6, 2.25, 0.22)
        return from + (to - from) * (t / time) + SIMD3<Double>(0, 0, 7 * t * (time - t))
    }
}

let ball = Drive()
for step in [0, 45, 90, 165] {
    print(step, ball.position(Double(step) / 150))
}
print("net", ball.position(9 * ball.time / 16.6))
```

The web loop advances 1/120 second per update at a game speed of 0.8. That gives 1/150 simulated second per step. The arc uses half the game's gravity of 14. Check the coordinates to within 0.000001 before adding bounce or spin.

| Step | x | y | z |
| --- | ---: | ---: | ---: |
| 0 | −9.000000 | 0.000000 | 1.040000 |
| 45 | −4.472727 | 0.613636 | 2.496364 |
| Net crossing | 0.000000 | 1.219880 | 2.697860 |
| 90 | 0.054545 | 1.227273 | 2.692727 |
| 165 | 7.600000 | 2.250000 | 0.220000 |

The analytic crossing clears [the match net](../public/games/tie-break/match.js). The browser checks the crossing between consecutive steps. Use the browser's test when comparing close calls at the tape.

## Artwork and review

Start with simple shapes. Once the controls work, trial one prop from the [Blender source](../scripts/build-map-furniture.py) and check scale, colour, orientation and cost on the phone. The website's mesh data, materials, player poses and shaders need adapting for RealityKit. Keep the [Pixel Plays notice](../public/games/tie-break/LICENSE.txt) with reused code and track the source of each imported asset.

For a later Claude review, share the native repository and exact commit alongside this brief and the [web reference](https://github.com/ptgh/islington-tennis-archive). Ask for a read-only comparison of flight, net calls, score changes, handedness and touch cancellation. Request a failing test for each discrepancy before changing the game.
