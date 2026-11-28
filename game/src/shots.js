// The screenshot scenes behind ?shot=start|play|end|escape. Each one plays the real rules
// forward from a fresh world for a fixed time, steered by a simple autopilot (jump the fences,
// bales and ovens, duck the low branches, sidestep the falling knives, chase the corn), so the
// frame is what a real game looks like and the same seed always gives the same frame.
import { FIELD, PLAYER, STAGES, STEP } from './config.js';
import { EVENT_OVER, KIND_BEAM, OBSTACLE_SIZE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const LIMIT_SECONDS = 600;

/** How far ahead, in seconds, the autopilot's knife warning looks. */
const KNIFE_HORIZON = 0.55;
/** Extra room, each side, it keeps between the turkey and a landing knife. */
const MARGIN = 26;

/** The nearest ground obstacle ahead of the turkey, or null. */
function nearestObstacle(state) {
  const front = state.player.x + state.player.width;
  let nearest = null;
  for (let index = 0; index < state.obstacles.length; index += 1) {
    const item = state.obstacles[index];
    if (!item.active) continue;
    if (item.x + item.width < state.player.x - 20 || item.x > state.player.x + 520) continue;
    if (nearest === null || item.x < nearest.x) nearest = item;
  }
  return nearest;
}

/** -1, 0 or 1 to step away from a knife that is about to land on the turkey. */
function dodgeKnife(state) {
  const centre = state.player.x + state.player.width / 2;
  for (let index = 0; index < state.knives.length; index += 1) {
    const knife = state.knives[index];
    if (!knife.active) continue;
    // A knife already at the turkey's height is a threat now, not only where it lands:
    // a jumping turkey can rise straight into its path. The band reaches 150 px above
    // the turkey's head, so the dodge starts while there is still time to step clear.
    const atHeight =
      knife.y + 66 > state.player.y - 150 && knife.y < state.player.y + state.player.height + 40;
    const overX = knife.x + 24 > centre - state.player.width / 2 - MARGIN && knife.x < centre + state.player.width / 2 + MARGIN;
    if (atHeight && overX) {
      let dir = knife.x + 12 > centre ? -1 : 1;
      if (dir < 0 && state.player.x <= PLAYER.xMin + 5) dir = 1;
      if (dir > 0 && state.player.x >= PLAYER.xMax - 5) dir = -1;
      return dir;
    }
    const timeToLand = (FIELD.groundY - (knife.y + 66)) / knife.vy;
    if (timeToLand < 0 || timeToLand > KNIFE_HORIZON) continue;
    // The knife drifts left with the world while it falls: where it will be when it lands.
    const landX = knife.x - state.speed * 0.4 * timeToLand;
    if (landX + 24 < centre - state.player.width / 2 - MARGIN || landX > centre + state.player.width / 2 + MARGIN) continue;
    let dir = landX + 12 > centre ? -1 : 1;
    // Never dodge into the wall: at the left edge the only way out is right, and
    // at the right edge the only way out is left.
    if (dir < 0 && state.player.x <= PLAYER.xMin + 5) dir = 1;
    if (dir > 0 && state.player.x >= PLAYER.xMax - 5) dir = -1;
    return dir;
  }
  return 0;
}

/** The full autopilot: jump, duck, sidestep and chase corn. */
export function autopilot(state) {
  const player = state.player;
  const front = player.x + player.width;
  let move = dodgeKnife(state);
  let jump = false;
  let duck = false;
  const obstacle = nearestObstacle(state);
  if (obstacle !== null) {
    const gap = obstacle.x - front;
    if (obstacle.kind === KIND_BEAM) {
      if (gap < 140 && obstacle.x + obstacle.width > player.x) duck = true;
    } else {
      // Jump late enough that the turkey is still airborne when the obstacle's tail
      // passes under it: the lead is the jump's airtime minus the turkey and the
      // obstacle's widths, so a wide oven is jumped later than a narrow fence.
      const lead = state.speed * 0.875 - player.width - obstacle.width - 12;
      if (player.grounded && gap < lead && gap > -20) jump = true;
      // Already airborne: the second jump is an emergency only, spent when the
      // obstacle is about to touch and the turkey's feet are too low to clear its
      // top. Spending it any earlier keeps the turkey up so long that the next
      // obstacle arrives while it is still in the air with no jump left. The
      // obstacle may already be under the turkey (its left edge behind the front),
      // which is exactly the landing-on-it case: the only test is that its right
      // edge has not passed the turkey yet.
      else if (
        !player.grounded &&
        player.jumps < 2 &&
        gap < 60 &&
        obstacle.x + obstacle.width > player.x - 10 &&
        player.y + player.height > FIELD.groundY - OBSTACLE_SIZE[obstacle.kind].height - 30
      ) {
        jump = true;
      }
      // A knife in the jump path comes first: the turkey sidesteps instead of rising
      // into the blade, unless the obstacle is already close enough that the jump
      // cannot wait.
      if (move !== 0 && gap > 120) jump = false;
    }
  }
  if (move === 0 && !duck && (obstacle === null || obstacle.x - front > 500)) {
    // Drift toward the nearest corn when nothing is about to hurt the turkey, but
    // never chase it past the middle of the lane: out there the next obstacle
    // arrives with no room left to sidestep.
    let corn = null;
    for (let index = 0; index < state.corns.length; index += 1) {
      const item = state.corns[index];
      if (!item.active) continue;
      if (corn === null || item.x < corn.x) corn = item;
    }
    if (corn !== null) {
      const centre = player.x + player.width / 2;
      if (corn.x + 13 > centre + 10 && player.x < 320) move = 1;
      else if (corn.x + 13 < centre - 10) move = -1;
    } else {
      // No corn to chase: drift back toward the middle of the running lane, so there
      // is room to sidestep either way when the next knife falls.
      const centre = player.x + player.width / 2;
      if (centre < 222) move = 1;
      else if (centre > 238) move = -1;
    }
  }
  return { move, jump, duck };
}

/** A careless autopilot: it never moves, jumps or ducks, so it is caught quickly. */
function carelessPilot() {
  return { move: 0, jump: false, duck: false };
}

/**
 * Set `world` to the named scene (start, play, end or escape; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end' && name !== 'escape') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, { move: 0, jump: false, duck: false }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    // Start the farmer close enough to be seen chasing in the frame.
    world.state.gap = 55;
    for (let index = 0; index < PLAY_SECONDS / STEP; index += 1) {
      if (world.step(STEP, autopilot(world.state), false) & EVENT_OVER) break;
    }
    const over = world.state.over;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    for (let index = 0; index < LIMIT_SECONDS / STEP; index += 1) {
      if (world.step(STEP, carelessPilot(), false) & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  // The escape scene starts 200 m from the forest gate, in the Kitchen Yard, so the
  // autopilot only has to survive the final stretch to reach the escaped screen:
  // a full run from the farmyard is a two-minute playthrough, not a screenshot.
  // The frame is still a real playthrough of the real game, from a real start.
  world.state.distance = 1000;
  world.state.stage = STAGES.length - 1;
  world.state.stageName = STAGES[STAGES.length - 1].name;
  for (let index = 0; index < LIMIT_SECONDS / STEP; index += 1) {
    if (world.step(STEP, autopilot(world.state), false) & EVENT_OVER) break;
    if (world.state.escaped) break;
  }
  return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
