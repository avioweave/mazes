# AvioWeave Mazes

<img src="icon.svg" width="72" height="72" alt="icon" align="right">

Maze generation for three.js: **traditional mazes** (hedge, corn-field, hay-bale)
built from an outlined shape plus entry/exit points, and **mirror mazes**, which
use a fundamentally different mechanic — reflection, not long hallways. Includes
both an overhead map view and a first-person navigation view. Part of the
[AvioWeave](https://github.com/avioweave) family.

## Lewis's own description (verbatim, the seed for this repo)

> "we could use another repo for mazes. skline caverns has a mirror maze. some
> places have a corn field and hale bale maze for halloween. some places have
> tall hedge mazes. so, we need different types of maze generation algorithms
> that can build a maze when given an entry and exit point of an oulined shape.
>
> Mirror mazes are a bit different than traditional mazes as they take
> advantage of mirrors and dont have the long hallways. The one here has round
> stone columns and arches that come up like you are in a in an area under a
> church, and ithink you have to bend down a little as an adult to walk
> through it. others are just strit up mirrors with thin connections on the
> left-right. many have a light-up area that feels like a party. it looks like
> the one in front royal changes appearance, so some parts look like tree
> trunks on the sides with a canopy of trees overhead, and they have little
> things on display occasionally along walls - a two foot glowing egg
> supported by a cirlce of rocks. the one in front royal appears to have two
> tiny red arrows on the floor occasionally, possibly to show where to go.
> some places are enclosed in glass from all sides with a little curiosity
> demonstration, like a dragon head and baby dragons, and other parts are
> really dark to walk through. the mirrors need to be planned out while
> thinking about reflection and making things confusing to navigate. we need
> both an overhead view and first person view to navigate mazes. some carnival
> attractions may also feature a temporary/portable mirror maze as well."

## Scope (two distinct generators, not one)

**Traditional mazes** — hedge, corn-field, hay-bale. Standard long-hallway maze
algorithms (recursive backtracker / Prim's / Wilson's, etc.) applied inside an
arbitrary outline polygon, given entry and exit points. Materials/props vary by
theme (hedge walls, corn-stalk walls, stacked hay bales) but the underlying
graph algorithm is shared.

**Mirror mazes** — a genuinely different mechanic: short connections, not long
hallways, with layout driven by *reflection planning* (deliberately confusing
sightlines via mirror placement) rather than a graph maze. Real references
Lewis named, kept distinct rather than merged into one generic "mirror maze":

- **Skyline Caverns's mirror maze** — round stone columns and arches, feels
  like being under a church; an adult has to duck slightly to pass through.
- **Straight-mirror style** — plain upright mirrors with thin left-right
  connections between them (no columns/arches).
- **Light-up party style** — a section that feels like a lit-up party space.
- **Front Royal's mirror maze** (shape-shifting through the walk) — sections
  styled as tree trunks on the sides with a canopy overhead; occasional small
  display pieces along the walls (e.g. a two-foot glowing egg on a circle of
  rocks); tiny red floor arrows appearing occasionally, likely wayfinding.
- **Glass-enclosed curiosity-display style** — fully glass-walled sections with
  a small demonstration piece inside (e.g. a dragon head with baby dragons);
  other parts intentionally very dark to walk through.
- **Portable/carnival mirror maze** — a temporary attraction variant, same
  mechanic at smaller/simpler scale.

## Navigation views

Both an **overhead (top-down) view** and a **first-person walkthrough view**
are required — not optional extras — since a maze's whole point is how
different it feels from above versus from inside.

[Open the demo](https://avioweave.github.io/mazes/) or read the
[walkthrough audit and verification instructions](AUDIT.md). Select a maze
type and theme, click **Generate**, then switch to **First-person**. Walk with
WASD or the arrow keys, drag to look around, scroll to step and press R to
restart. Switching to **Overhead** preserves your place.
