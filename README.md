# Don't Drop Grandma

She's on the sofa. The sofa's on the roof. Nothing is tied down. Get her to bingo.

`npm install && npm run dev` to play locally, `npm test` for the automated physics playtest (a simple driver runs the whole route at several speeds).

## How it works
- `src/level.js` the route as a pure height function: bumps, potholes, hump bridge, cobbles
- `src/sim.js` physics at 120 Hz (Rapier): raycast truck, loose sofa, and grandma as an 11-part ragdoll that actively holds her posture. No rendering, so it also runs in Node
- `src/world.js`, `src/actors.js` everything you see (three.js)
- `src/main.js` game flow, cameras, replay, score card. `src/audio.js` synthesised engine and effects
- `blender/` scripts that generate the truck, houses, trees and grandma

## Credits
- Scanned props, textures and sky: [Poly Haven](https://polyhaven.com) (CC0)
- Grandma's body, clothes and hair: [MakeHuman community](https://static.makehumancommunity.org) asset packs (CC0), built with MPFB
- Truck, houses and bingo hall: modelled for this game
- Voice: generated with ElevenLabs. Fonts: Young Serif, Bricolage Grotesque (OFL)
