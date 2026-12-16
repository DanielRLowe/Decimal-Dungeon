# Atlas Command follow-up notes

## Version 2.2.0 · Offline browser edition

This build keeps the existing world, learning and custom-map formats. The [game guide](README.md) describes the new controls, parent setting and campaign goals. The [practice video](art/atlas-in-action.mp4) shows four scenes rendered by the game. All art and simulation needed for play are in the browser ZIP. The video, editable scenes and parent switch stay with the source project.

## What still needs a real playtest

1. **Safari on the MacBook Neo.** Tests used temporary Playwright WebKit and desktop Chrome profiles on the development Mac. The controls were exercised with simulated wheel and gesture events. Native trackpad inertia, Safari history swipes at the edge, hardware pinch and twist sensitivity, battery draw and sustained performance on the Neo remain unverified. Try a long campaign, finish a math break, close Safari and reopen the same local game. Low graphics and Replays only are available if needed.
2. **Readability for young players.** Try Mexico, select Guatemala, send half a team and train replacements. Check whether the player can tell which groups stay home and find the arrival day without help. Test the same tasks with a long custom country name, increased browser text size and Safari’s toolbar visible. Small viewports may require scrolling within long reports, lists or expanded instructions.
3. **Busy borders.** The map prioritizes the selected country, routes and troop counters. Labels and facility icons can still compete in dense areas or on small islands. Zoom in or choose Borders only. Check a long campaign at high speed with several simultaneous challenges. Balance the new Great Project rewards and Sky Mail fuel after watching real play.

## Deliberate limits

- **Combat.** A maximum of ten representative figures per side keeps the 3D scenes light. Real encounters use the participating troop counts, losses and outcome recorded by the strategy game. The movements and effects are staged. There is no second combat roll. Unopposed arrivals get a flag ceremony. Six landscape families and a selection of local landmarks are illustrative. Without WebGL 2 the game uses a flat map and still illustrations.
- **Replay history.** News keeps the twelve most recent encounters. A single scene takes priority when several events finish together. The time-lapse stores up to 192 border snapshots, sampling older changes when needed. A campaign from an earlier version starts its visual history at the first load with this version. Historic maps use the current custom names, colors and flags.
- **Local saves and family settings.** Moving the folder or changing browser profiles can hide a local save. Use **Settings → Download backup** before updating. The source-only `Atlas-Parent.json` controls whether a release includes math activities. The compiled choice has no browser switch. A person who can edit local files can still change the game. This is a family preference, with no account, server or cross-device enforcement.

## Development notes

A test campaign from version 2.1.0 was upgraded in both WebKit and Chrome with a named group traveling to Guatemala. The campaign, pending order and play timer survived the update and a restore from the older backup. The arrival produced a replay and a new history snapshot. Tests use freshly generated worlds in disposable browser profiles.

Blender and Godot are artwork tools here. Blender produces miniatures, icons and scenery. Godot bakes terrain data. The existing browser renderer uses the prebuilt assets directly. See the [artwork guide](art/README.md) for reproducible commands and the [Aurora illustration record](art/aurora.md) for the original generation prompt.
