// The game's rules and state, with no drawing and no browser in it: the player's turkey, the
// farmer chasing from behind, the pool of obstacles, falling knives and corn, spawning,
// collisions, score, distance, lives and stages. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react without the world knowing about screens or
// sound. Nothing here allocates after createWorld returns.

import { CORN, FARMER, FIELD, GOAL_M, KNIFE, LIVES, OBSTACLE, PLAYER, POOL_SIZE, PX_PER_M, STAGES } from './config.js';

export const KIND_FENCE = 'fence';
export const KIND_BALE = 'bale';
export const KIND_OVEN = 'oven';
export const KIND_BEAM = 'beam';

export const EVENT_HIT = 1;
export const EVENT_CORN = 2;
export const EVENT_OVER = 4;
export const EVENT_ESCAPE = 8;
export const EVENT_STAGE = 16;
export const EVENT_JUMP = 32;

export const OBSTACLE_SIZE = {
  [KIND_FENCE]: { width: 26, height: 56 },
  [KIND_BALE]: { width: 68, height: 62 },
  [KIND_OVEN]: { width: 110, height: 82 },
  // A low branch the turkey must duck under: its beam hangs from high up down to 40px above
  // the ground, so standing or jumping into it hurts and only ducking clears it.
  [KIND_BEAM]: { width: 90, height: 150, top: 190 },
};

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function obstacleBox(item) {
  if (item.kind === KIND_BEAM) {
    return { x: item.x, y: FIELD.groundY - OBSTACLE_SIZE[KIND_BEAM].top, width: item.width, height: OBSTACLE_SIZE[KIND_BEAM].height };
  }
  const size = OBSTACLE_SIZE[item.kind];
  return { x: item.x, y: FIELD.groundY - size.height, width: item.width, height: size.height };
}

export function createWorld(random) {
  const player = {
    x: PLAYER.startX,
    y: FIELD.groundY - PLAYER.height,
    vy: 0,
    grounded: true,
    ducking: false,
    jumps: 0,
    width: PLAYER.width,
    height: PLAYER.height,
    invulnerable: 0,
  };
  const obstacles = [];
  const knives = [];
  const corns = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    obstacles.push({ active: false, kind: KIND_FENCE, x: 0, width: 0 });
    knives.push({ active: false, x: 0, y: 0, vy: 0 });
    corns.push({ active: false, x: 0, y: 0 });
  }
  const state = {
    player,
    obstacles,
    knives,
    corns,
    score: 0,
    cornCount: 0,
    lives: LIVES,
    gap: FARMER.gapStart,
    stage: 0,
    stageName: STAGES[0].name,
    distance: 0,
    scroll: 0,
    speed: 300,
    elapsed: 0,
    obstacleTimer: 1.0,
    knifeTimer: 2.2,
    cornTimer: 0.8,
    toast: '',
    toastTimer: 0,
    shake: 0,
    flash: 0,
    over: false,
    overReason: '',
    escaped: false,
  };

  function reset() {
    player.x = PLAYER.startX;
    player.y = FIELD.groundY - PLAYER.height;
    player.vy = 0;
    player.grounded = true;
    player.ducking = false;
    player.jumps = 0;
    player.height = PLAYER.height;
    player.invulnerable = 0;
    for (const item of obstacles) item.active = false;
    for (const knife of knives) knife.active = false;
    for (const corn of corns) corn.active = false;
    state.score = 0;
    state.cornCount = 0;
    state.lives = LIVES;
    state.gap = FARMER.gapStart;
    state.stage = 0;
    state.stageName = STAGES[0].name;
    state.distance = 0;
    state.scroll = 0;
    state.speed = 300;
    state.elapsed = 0;
    state.obstacleTimer = 1.0;
    state.knifeTimer = 2.2;
    state.cornTimer = 0.8;
    state.toast = '';
    state.toastTimer = 0;
    state.shake = 0;
    state.flash = 0;
    state.over = false;
    state.overReason = '';
    state.escaped = false;
  }

  function free(pool) {
    for (let index = 0; index < pool.length; index += 1) if (!pool[index].active) return pool[index];
    return null;
  }

  /** How often an obstacle spawns, in seconds: quicker as the run goes on. */
  function obstacleInterval() {
    const progress = Math.min(1, state.distance / GOAL_M);
    return OBSTACLE.intervalStart - (OBSTACLE.intervalStart - OBSTACLE.intervalEnd) * progress;
  }

  // Spawn sequencing: a low branch is never sprung on a turkey that is still in the air
  // from the last jump, so the run is always fair: a beam needs 1.1 s since the last
  // obstacle spawned, and the obstacle after a beam waits a little longer, so the turkey
  // can stand up and jump again.
  let lastSpawnKind = '';
  let lastSpawnElapsed = -10;
  let extraDelay = 0;

  function spawnObstacle() {
    const item = free(obstacles);
    if (item === null) return;
    const roll = random();
    // The oven shows up more the nearer the kitchen gets.
    const ovenChance = 0.1 + 0.15 * state.stage;
    const beamChance = 0.18;
    let kind = roll < ovenChance ? KIND_OVEN : roll < ovenChance + beamChance ? KIND_BEAM : roll < ovenChance + beamChance + 0.32 ? KIND_BALE : KIND_FENCE;
    if (kind === KIND_BEAM && state.elapsed - lastSpawnElapsed < 1.1) {
      kind = roll < 0.5 ? KIND_FENCE : KIND_BALE;
    }
    item.active = true;
    item.kind = kind;
    item.width = OBSTACLE_SIZE[kind].width;
    item.x = FIELD.width + 40;
    lastSpawnKind = kind;
    lastSpawnElapsed = state.elapsed;
    extraDelay = kind === KIND_BEAM ? 0.35 : 0;
  }

  function spawnKnife() {
    const knife = free(knives);
    if (knife === null) return;
    knife.active = true;
    knife.x = Math.max(60, Math.min(FIELD.width - 120, player.x - 120 + random() * 380));
    knife.y = -KNIFE.height;
    knife.vy = KNIFE.fallSpeed + random() * 120;
  }

  function spawnCorn() {
    const count = 1 + Math.floor(random() * 3);
    const high = random() < 0.45;
    const baseX = FIELD.width + 40;
    for (let index = 0; index < count; index += 1) {
      const corn = free(corns);
      if (corn === null) return;
      corn.active = true;
      corn.x = baseX + index * 44;
      corn.y = high ? FIELD.groundY - 150 : FIELD.groundY - CORN.size - 6;
    }
  }

  function hurt(events) {
    state.lives -= 1;
    state.gap = Math.max(0, state.gap - FARMER.hitLoss);
    player.invulnerable = PLAYER.invulnerable;
    state.shake = 0.35;
    state.flash = 0.25;
    events |= EVENT_HIT;
    if (state.lives === 0 || state.gap === 0) {
      state.over = true;
      state.overReason = 'caught';
      events |= EVENT_OVER;
    }
    return events;
  }

  /**
   * One fixed step. `input` is { move: -1|0|1, jump: boolean (edge), duck: boolean (held) }.
   * With `harmless` set (the title screen's backdrop) things scroll but nothing touches the
   * player, nothing scores and the farmer never catches up.
   */
  function step(dt, input, harmless) {
    let events = 0;
    if (state.over) return events;
    state.elapsed += dt;
    state.speed = 300 + Math.min(340, state.distance * 0.28);
    state.scroll += state.speed * dt;
    if (!harmless) state.distance += (state.speed * dt) / PX_PER_M;

    const nextStage = state.stage < STAGES.length - 1 && state.distance >= STAGES[state.stage].until ? state.stage + 1 : state.stage;
    if (nextStage !== state.stage) {
      state.stage = nextStage;
      state.stageName = STAGES[nextStage].name;
      state.toast = `${STAGES[nextStage].name} — he's gaining on you!`;
      state.toastTimer = 2.5;
      events |= EVENT_STAGE;
    }
    if (state.toastTimer > 0) state.toastTimer = Math.max(0, state.toastTimer - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);

    // The farmer never stops: the gap drifts shut, a hit costs a chunk, corn buys room.
    if (!harmless) state.gap = Math.max(0, state.gap - FARMER.drift * dt);

    player.ducking = Boolean(input.duck) && player.grounded;
    player.height = player.ducking ? PLAYER.duckHeight : PLAYER.height;
    player.x = Math.min(PLAYER.xMax, Math.max(PLAYER.xMin, player.x + input.move * PLAYER.shiftSpeed * dt));
    // A jump from the ground, and one more in the air: the second jump is a weaker
    // correction (it clears a wide oven, or saves a turkey that jumped a fence into
    // the next obstacle) rather than a full second flight, so the turkey comes down
    // sooner and the next obstacle stays survivable.
    if (input.jump && !player.ducking && (player.grounded || player.jumps < PLAYER.maxJumps)) {
      player.vy = player.grounded ? -PLAYER.jumpVelocity : -PLAYER.jumpVelocity * 0.85;
      player.grounded = false;
      player.jumps += 1;
      events |= EVENT_JUMP;
    }
    if (!player.grounded) {
      player.vy += PLAYER.gravity * dt;
      player.y += player.vy * dt;
      if (player.y >= FIELD.groundY - player.height) {
        player.y = FIELD.groundY - player.height;
        player.vy = 0;
        player.grounded = true;
        player.jumps = 0;
      }
    } else {
      player.y = FIELD.groundY - player.height;
    }

    state.obstacleTimer -= dt;
    if (state.obstacleTimer <= 0) {
      spawnObstacle();
      state.obstacleTimer += obstacleInterval() + random() * OBSTACLE.intervalJitter + extraDelay;
      extraDelay = 0;
    }
    state.knifeTimer -= dt;
    if (state.knifeTimer <= 0) {
      spawnKnife();
      const progress = Math.min(1, state.distance / GOAL_M);
      state.knifeTimer += KNIFE.intervalStart - (KNIFE.intervalStart - KNIFE.intervalEnd) * progress + random() * 0.5;
    }
    state.cornTimer -= dt;
    if (state.cornTimer <= 0) {
      spawnCorn();
      state.cornTimer += CORN.interval + random() * CORN.intervalJitter;
    }

    const move = state.speed * dt;
    for (let index = 0; index < obstacles.length; index += 1) {
      const item = obstacles[index];
      if (!item.active) continue;
      item.x -= move;
      if (item.x + item.width < -40) {
        item.active = false;
        continue;
      }
      if (harmless || player.invulnerable > 0) continue;
      if (overlaps(obstacleBox(item), player)) {
        item.active = false;
        events = hurt(events);
        if (events & EVENT_OVER) return events;
      }
    }
    for (let index = 0; index < knives.length; index += 1) {
      const knife = knives[index];
      if (!knife.active) continue;
      knife.x -= move * 0.4;
      knife.y += knife.vy * dt;
      if (knife.y > FIELD.groundY) {
        knife.active = false;
        continue;
      }
      if (harmless || player.invulnerable > 0) continue;
      if (overlaps({ x: knife.x, y: knife.y, width: KNIFE.width, height: KNIFE.height }, player)) {
        knife.active = false;
        events = hurt(events);
        if (events & EVENT_OVER) return events;
      }
    }
    for (let index = 0; index < corns.length; index += 1) {
      const corn = corns[index];
      if (!corn.active) continue;
      corn.x -= move;
      if (corn.x + CORN.size < -40) {
        corn.active = false;
        continue;
      }
      if (harmless) continue;
      if (overlaps({ x: corn.x, y: corn.y, width: CORN.size, height: CORN.size }, player)) {
        corn.active = false;
        state.cornCount += 1;
        state.gap = Math.min(FARMER.gapStart, state.gap + FARMER.cornGain);
        events |= EVENT_CORN;
      }
    }

    state.score = Math.floor(state.distance) + state.cornCount * CORN.points;
    if (!harmless && state.gap === 0) {
      state.over = true;
      state.overReason = 'caught';
      events |= EVENT_OVER;
      return events;
    }
    if (!harmless && state.distance >= GOAL_M) {
      state.over = true;
      state.overReason = 'escaped';
      state.escaped = true;
      state.score += 500;
      events |= EVENT_ESCAPE | EVENT_OVER;
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
