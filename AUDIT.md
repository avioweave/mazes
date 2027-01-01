# Maze walkthrough audit

I compared [Lewis’s original brief](README.md) with commit `b127552` and opened
the [live demo](https://avioweave.github.io/mazes/) in headless Chromium with
WebGL enabled. The original site loaded with HTTP 200. I switched views, walked
with W and generated all six mirror variants. No console errors, uncaught page
errors or failed resources appeared. All 23 original Node tests passed.

**First-person already existed.** The demo had a separate perspective camera,
keyboard movement, drag-to-look and wheel steps. It aimed straight at the exit
through intervening walls. Neither movement handler checked for collisions.

| Brief | What I found at b127552 | Changes |
| --- | --- | --- |
| Overhead and first-person | The stats covered the controls. Switching back to first-person reset the walk. | Stats sit over the canvas. Start facing the first open leg, check the map without losing position, and press R to restart. Keyboard and wheel steps stop at walls and panels. |
| Misleading reflections | The normal calculation worked. The side-mounted metallic boxes had no reflected scene, and a visitor could leave the disconnected floor tiles. | Joined walls and flooring follow short seeded turns. A planar mirror bevels the outside of a bend. Light from the next leg makes the blocked direction appear open. |
| Skyline Caverns | The half rings hung down across the path. The clearance value described their origin. | Round stone columns support upright arches with a 1.78 m inside crown. The camera automatically dips by up to 18 cm. |
| Front Royal | Trunks stood in the path, one canopy covered the start, the egg was 78 cm tall and scattered cones gave ambiguous hints. | Trees flank sections of the walk. A 60.96 cm luminous egg rests on ten rocks in a wall recess. Pairs of small red floor arrows point along the route every fifth leg. |
| Glass and darkness | One fixed-axis box cut across turns. A few cones occupied the middle of the walkway. The global lights stayed bright in dark mode. | Glass sides, end caps and roof follow the walk, with mirrors at bends. A lit six-sided case holds a horned dragon head and three hatchlings. Dark mode dims the sky and sun while keeping the displays visible. |
| Straight, party and portable | Thin connectors and colored lights existed. Carnival posts blocked the path. | Framed panels, colored strips and lights, or paired side posts with low crossbars distinguish the three builds. |
| Hedge, corn and hay | All three existed. The 2.2 m hedges were tall enough. Bare corn stalks offered little visual cover and round bales overlapped. | The same carved graph drives all three. Seeded leaves fill out the corn rows. Two tiers of tied bales fit each wall segment. |

## Design limits and assets

- The mirror route uses one winding path. The apparent continuation is a reflection. A visitor must turn around the panel to progress. Seeds remain deterministic, but mirror paths have changed since the original commit.
- The walkthrough renders one reflection per visible nearby panel, within 6 m. Other mirrors show their backings in reflected views. The overhead map omits the roof and reflection passes. Very short routes may have no bend to mirror.
- Dark mode applies to the whole selected maze. Ducking is automatic. The glass display is a static sculpture. The portable version uses a modular frame and honors the selected endpoints.
- All scenery is stylized procedural geometry. No external art asset is required. Exact replicas of the venues would require reference measurements and artwork that the brief does not supply.

## Verification

The revised local Pages build passed the nine-theme Chromium check, including
camera movement, collision, switching, restart, automatic ducking, dark mode
and actual offscreen reflection renders. I inspected the egg and dragon case
close up. The 32 Node tests include ray intersections with the finite mirror
faces, 100 seeded walks with dense panel placement, arch headroom, display
geometry and parity between `src/` and `docs/src/`.

Run `npm ci`, `npm test` and `npx playwright-core install chromium`. Serve
`docs/` with `python3 -m http.server 8000 --directory docs` and run
`npm run test:browser` in a second terminal. To check the deployed version,
run `npm run test:browser -- https://avioweave.github.io/mazes/`.

## Cross-audit addendum (re-verified independently, no new bugs)

Re-ran this audit's own evidence from scratch rather than trusting the write-up above: `npm ci && npm test`
— 32/32 pass. `npm run test:browser -- https://avioweave.github.io/mazes/` against the live deployed site —
all 9 themes (3 traditional, 6 mirror) checked in both overhead and first-person cameras, 0 console/page
errors. GitHub Pages' last two deploy runs both show `success`. Manually drove a first-person walk through
the live skyline-caverns mirror variant (WASD) and observed a reflected sightline at a bend that reads as a
continuing corridor — confirms `mirrorNormalFor()` (law-of-reflection normal: `d - 2(d·n)n ≈ r`, tested in
`test/mirror-maze.test.mjs`) is driving a genuinely misleading sightline, not a flat cosmetic mirror.

Also checked this repo's one real external dependency direction: `avioweave/controls` (audited separately,
see that repo's own `AUDIT.md`) has no code dependency on this repo and vice versa — the two repos share no
import surface, so there is nothing to cross-wire here.

**Needs Lewis's decision:** none newly found. The only standing open item is the one already named above
under "Design limits and assets" — exact replicas of the real venues (Skyline Caverns, Front Royal, etc.)
would need reference measurements/artwork the brief doesn't supply; the current stylized procedural
geometry is a deliberate substitute, not a bug, but whether to commission real reference material is
Lewis's call.
