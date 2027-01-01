export const VERSION = '0.1.0';

export { hashSeed, mixSeed, mulberry32, seedFromLocation, randRange, randPick, rngFromSeed } from './rng.js';

export {
  pointInPolygon, pointInOrNearPolygon, distanceToPolygonEdges, polygonBounds,
  nearestPoint, rectanglePolygon, lShapePolygon, circlePolygon, PRESET_SHAPES,
} from './polygon.js';

export { generateTraditionalMaze, isSolvable, TRADITIONAL_DIRS } from './traditional-maze.js';

export {
  wallSegments, buildTraditionalThemeGroup, TRADITIONAL_THEMES,
} from './traditional-theme.js';

export {
  generateMirrorMaze, isMirrorMazeConnected, mirrorNormalFor, panelsOverlap, findPanelOverlaps,
} from './mirror-maze.js';

export {
  MIRROR_THEMES, CLEARANCE_HEIGHTS, buildMirrorThemeGroup,
  buildGlowingEggProp, buildDragonDisplayProp,
} from './mirror-theme.js';

export { canStandAt, moveWalker } from './navigation.js';
