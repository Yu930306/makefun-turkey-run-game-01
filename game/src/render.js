// Drawing only: the world's state and the current screen in, pixels out. The 1280x720 playfield
// is scaled to fit the window and centred, the margin filled with the backdrop colour. Every
// picture is drawn in code (a turkey, a farmer, the farm, the oven, knives, corn), flat autumn
// colours, canvas text for the HUD and the panels. Animation phases come from the world's own
// elapsed time, so a staged screenshot is the same frame every time it is taken.

import { FIELD, FONT, GOAL_M, LIVES, PALETTE, STAGES } from './config.js';
import { KIND_BALE, KIND_BEAM, KIND_FENCE, KIND_OVEN } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 660, top: 138, line: 34, bottom: 74 };
const HEART = 18;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score ');
  const distanceLabel = cachedLabel('');
  const finalLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');
  const distanceBestLabel = cachedLabel('Distance ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function ellipse(cx, cy, rx, ry, color) {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    context.fill();
  }

  function rect(x, y, w, h, color) {
    context.fillStyle = color;
    context.fillRect(x, y, w, h);
  }

  function heart(cx, cy, size, color) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(cx, cy + size * 0.7);
    context.bezierCurveTo(cx - size, cy, cx - size * 0.55, cy - size * 0.8, cx, cy - size * 0.25);
    context.bezierCurveTo(cx + size * 0.55, cy - size * 0.8, cx + size, cy, cx, cy + size * 0.7);
    context.fill();
  }

  /** The turkey: a flat brown body under a fan of three tail colours, a small head, a red
   * wattle, and legs that run while it is on the ground. */
  function drawTurkey(player, elapsed) {
    const cx = player.x + player.width / 2;
    const ducking = player.ducking;
    const running = player.grounded && !ducking;
    const bob = running ? Math.sin(elapsed * 16) * 2 : 0;
    const base = player.y + player.height;
    const bodyH = player.height;
    if (player.invulnerable === 0 || Math.floor(player.invulnerable * 10) % 2 === 1) {
      // Tail fan.
      for (let index = 0; index < 3; index += 1) {
        context.fillStyle = PALETTE.tail[index];
        context.beginPath();
        context.arc(cx, base - 8, player.width * (0.6 - index * 0.11), Math.PI, 0);
        context.fill();
      }
      // Body.
      ellipse(cx, base - bodyH * 0.55 + bob, player.width * 0.32, bodyH * 0.42, PALETTE.player);
      // Wing.
      ellipse(cx - 4, base - bodyH * 0.5 + bob, player.width * 0.16, bodyH * 0.24, PALETTE.tail[0]);
      // Head, beak and wattle.
      const headY = base - bodyH + 8 + bob;
      ellipse(cx + 12, headY, 11, 12, PALETTE.head);
      context.fillStyle = PALETTE.beak;
      context.beginPath();
      context.moveTo(cx + 21, headY - 2);
      context.lineTo(cx + 34, headY + 2);
      context.lineTo(cx + 21, headY + 6);
      context.closePath();
      context.fill();
      rect(cx + 22, headY + 6, 5, 9, PALETTE.wattle);
      ellipse(cx + 15, headY - 3, 2.2, 2.2, '#22201c');
      // Legs.
      if (running) {
        const swing = Math.sin(elapsed * 16) * 8;
        context.strokeStyle = PALETTE.beak;
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(cx - 8, base - 6);
        context.lineTo(cx - 8 + swing, base + 2);
        context.moveTo(cx + 8, base - 6);
        context.lineTo(cx + 8 - swing, base + 2);
        context.stroke();
      } else if (!player.grounded) {
        context.strokeStyle = PALETTE.beak;
        context.lineWidth = 3;
        context.beginPath();
        context.moveTo(cx - 8, base - 6);
        context.lineTo(cx - 12, base + 2);
        context.moveTo(cx + 8, base - 6);
        context.lineTo(cx + 12, base + 2);
        context.stroke();
      }
    }
  }

  /** The farmer chasing from behind: overalls, a red shirt, a straw hat, a beard, and a
   * carving fork. He grows as the gap closes, and he reaches out when he is almost on you. */
  function drawFarmer(player, gap, elapsed) {
    const scale = 0.72 + ((100 - gap) / 100) * 0.5;
    const cx = player.x - 30 - gap * 1.6;
    const base = FIELD.groundY + 4;
    const h = 84 * scale;
    const swing = Math.sin(elapsed * 16 + 1) * 9 * scale;
    const reaching = gap < 22;
    // Legs.
    context.strokeStyle = PALETTE.farmerOveralls;
    context.lineWidth = 6 * scale;
    context.beginPath();
    context.moveTo(cx - 8 * scale, base - h * 0.45);
    context.lineTo(cx - 8 * scale + swing, base);
    context.moveTo(cx + 8 * scale, base - h * 0.45);
    context.lineTo(cx + 8 * scale - swing, base);
    context.stroke();
    // Overalls and shirt.
    rect(cx - 16 * scale, base - h * 0.78, 32 * scale, h * 0.36, PALETTE.farmerOveralls);
    rect(cx - 16 * scale, base - h * 0.95, 32 * scale, h * 0.2, PALETTE.farmerShirt);
    // Arm, reaching out when close, and the fork.
    context.strokeStyle = PALETTE.farmerSkin;
    context.lineWidth = 5 * scale;
    context.beginPath();
    context.moveTo(cx + 14 * scale, base - h * 0.88);
    context.lineTo(cx + (reaching ? 34 : 20) * scale, base - h * (reaching ? 0.72 : 0.6));
    context.stroke();
    context.strokeStyle = PALETTE.knife;
    context.lineWidth = 3 * scale;
    const forkX = cx + (reaching ? 34 : 20) * scale;
    const forkY = base - h * (reaching ? 0.72 : 0.6);
    context.beginPath();
    context.moveTo(forkX, forkY);
    context.lineTo(forkX + 10 * scale, forkY - 22 * scale);
    context.moveTo(forkX + 4 * scale, forkY - 2 * scale);
    context.lineTo(forkX + 14 * scale, forkY - 24 * scale);
    context.stroke();
    // Head, beard, hat.
    ellipse(cx, base - h, 13 * scale, 14 * scale, PALETTE.farmerSkin);
    ellipse(cx, base - h + 8 * scale, 10 * scale, 7 * scale, PALETTE.farmerBeard);
    ellipse(cx + 6 * scale, base - h - 12 * scale, 18 * scale, 5 * scale, PALETTE.farmerHat);
    rect(cx - 4 * scale, base - h - 26 * scale, 20 * scale, 14 * scale, PALETTE.farmerHat);
    // Angry brows.
    context.strokeStyle = '#22201c';
    context.lineWidth = 2.5 * scale;
    context.beginPath();
    context.moveTo(cx - 2 * scale, base - h - 8 * scale);
    context.lineTo(cx + 5 * scale, base - h - 5 * scale);
    context.moveTo(cx + 16 * scale, base - h - 5 * scale);
    context.lineTo(cx + 9 * scale, base - h - 8 * scale);
    context.stroke();
  }

  function drawOven(item, elapsed) {
    const flicker = 0.75 + 0.25 * Math.sin(elapsed * 13 + item.x * 0.05);
    rect(item.x, FIELD.groundY - 82, 110, 82, PALETTE.oven);
    rect(item.x + 8, FIELD.groundY - 74, 94, 58, PALETTE.ovenDoor);
    // The fire glowing in the oven door.
    context.fillStyle = PALETTE.fire;
    context.beginPath();
    context.ellipse(item.x + 55, FIELD.groundY - 45, 26 * flicker + 8, 16 * flicker + 6, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.fireBright;
    context.beginPath();
    context.ellipse(item.x + 55, FIELD.groundY - 42, 14 * flicker + 4, 9 * flicker + 3, 0, 0, Math.PI * 2);
    context.fill();
    // Chimney and smoke.
    rect(item.x + 78, FIELD.groundY - 108, 20, 28, PALETTE.oven);
    for (let index = 0; index < 3; index += 1) {
      const rise = ((elapsed * 0.35 + index / 3) % 1);
      ellipse(item.x + 88 + Math.sin(elapsed + index * 2) * 6, FIELD.groundY - 112 - rise * 46, 7 + rise * 8, 7 + rise * 8, `rgba(230, 225, 215, ${0.5 - rise * 0.4})`);
    }
    text('HOT', item.x + 55, FIELD.groundY - 88, 16, PALETTE.fireBright, 'center');
  }

  function drawKnife(item, elapsed) {
    // A red marker on the ground shows exactly where it will land.
    context.strokeStyle = PALETTE.danger;
    context.lineWidth = 2;
    context.beginPath();
    context.ellipse(item.x + 12, FIELD.groundY + 6, 20, 5, 0, 0, Math.PI * 2);
    context.stroke();
    const handle = 20;
    context.fillStyle = PALETTE.handle;
    context.fillRect(item.x + 8, item.y, 8, handle);
    context.fillStyle = PALETTE.knife;
    context.beginPath();
    context.moveTo(item.x, item.y + handle);
    context.lineTo(item.x + 24, item.y + handle);
    context.lineTo(item.x + 12, item.y + 66);
    context.closePath();
    context.fill();
    context.strokeStyle = PALETTE.knifeGlint;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(item.x + 8, item.y + handle + 8);
    context.lineTo(item.x + 14, item.y + handle + 30);
    context.stroke();
    void elapsed;
  }

  function drawField(state) {
    const elapsed = state.elapsed;
    const scroll = state.scroll;
    // Autumn sky.
    const sky = context.createLinearGradient(0, 0, 0, FIELD.groundY);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(1, PALETTE.skyBottom);
    context.fillStyle = sky;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY);
    // Sun.
    ellipse(1080, 110, 46, 46, PALETTE.sun);
    // Clouds, drifting slowly.
    for (let index = 0; index < 4; index += 1) {
      const cx = ((index * 380 + 120 - scroll * 0.08) % 1500 + 1500) % 1500 - 110;
      const cy = 70 + index * 42;
      ellipse(cx, cy, 52, 18, PALETTE.cloud);
      ellipse(cx + 34, cy + 6, 38, 14, PALETTE.cloud);
      ellipse(cx - 36, cy + 8, 30, 12, PALETTE.cloud);
    }
    // Distant hills.
    context.fillStyle = PALETTE.hillFar;
    context.beginPath();
    context.moveTo(0, FIELD.groundY);
    for (let x = 0; x <= FIELD.width; x += 40) {
      const wx = x + scroll * 0.25;
      context.lineTo(x, FIELD.groundY - 60 - Math.sin(wx * 0.004) * 34 - Math.sin(wx * 0.011) * 14);
    }
    context.lineTo(FIELD.width, FIELD.groundY);
    context.closePath();
    context.fill();
    // The barn, passing by again and again.
    const barnX = ((920 - scroll * 0.25) % 1700 + 1700) % 1700 - 210;
    rect(barnX, FIELD.groundY - 150, 150, 150, PALETTE.barn);
    context.fillStyle = PALETTE.barnRoof;
    context.beginPath();
    context.moveTo(barnX - 12, FIELD.groundY - 148);
    context.lineTo(barnX + 75, FIELD.groundY - 198);
    context.lineTo(barnX + 162, FIELD.groundY - 148);
    context.closePath();
    context.fill();
    rect(barnX + 58, FIELD.groundY - 96, 34, 96, PALETTE.barnRoof);
    // Trees.
    for (let index = 0; index < 5; index += 1) {
      const tx = ((index * 340 + 60 - scroll * 0.4) % 1500 + 1500) % 1500 - 110;
      const treeColor = index % 2 === 0 ? PALETTE.tree : PALETTE.treeAutumn;
      rect(tx - 4, FIELD.groundY - 70, 8, 70, PALETTE.branch);
      ellipse(tx, FIELD.groundY - 96, 34, 30, treeColor);
      ellipse(tx - 22, FIELD.groundY - 76, 22, 18, treeColor);
      ellipse(tx + 22, FIELD.groundY - 76, 22, 18, treeColor);
    }
    // Ground and grass.
    rect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY, PALETTE.ground);
    rect(0, FIELD.groundY, FIELD.width, 10, PALETTE.grass);
    // Grass tufts and dry leaves scrolling with the ground.
    for (let x = -((scroll % 90) + 90) % 90; x < FIELD.width; x += 90) {
      context.strokeStyle = PALETTE.grassDry;
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(x, FIELD.groundY + 26);
      context.lineTo(x + 4, FIELD.groundY + 16);
      context.moveTo(x + 10, FIELD.groundY + 26);
      context.lineTo(x + 12, FIELD.groundY + 18);
      context.stroke();
    }
    // Fence posts.
    for (let x = -((scroll % 160) + 160) % 160; x < FIELD.width; x += 160) {
      rect(x, FIELD.groundY - 44, 8, 44, PALETTE.fence);
    }
    rect(0, FIELD.groundY - 40, FIELD.width, 5, PALETTE.fence);
    rect(0, FIELD.groundY - 24, FIELD.width, 5, PALETTE.fence);
    // Pumpkins in the patch, kitchen crates near the house.
    if (state.stage >= 1) {
      for (let index = 0; index < 4; index += 1) {
        const px = ((index * 380 + 200 - scroll) % 1500 + 1500) % 1500 - 110;
        ellipse(px, FIELD.groundY - 12, 22, 16, PALETTE.pumpkin);
        rect(px - 2, FIELD.groundY - 32, 4, 8, PALETTE.tree);
      }
    }

    const obstacles = state.obstacles;
    for (let index = 0; index < obstacles.length; index += 1) {
      const item = obstacles[index];
      if (!item.active) continue;
      if (item.kind === KIND_FENCE) {
        rect(item.x, FIELD.groundY - 56, 26, 56, PALETTE.fence);
        rect(item.x - 6, FIELD.groundY - 56, 38, 7, PALETTE.fence);
        rect(item.x - 6, FIELD.groundY - 34, 38, 7, PALETTE.fence);
      } else if (item.kind === KIND_BALE) {
        ellipse(item.x + 34, FIELD.groundY - 31, 34, 31, PALETTE.bale);
        context.strokeStyle = PALETTE.baleBand;
        context.lineWidth = 3;
        context.beginPath();
        context.ellipse(item.x + 34, FIELD.groundY - 31, 22, 20, 0, 0, Math.PI * 2);
        context.stroke();
      } else if (item.kind === KIND_OVEN) {
        drawOven(item, elapsed);
      } else if (item.kind === KIND_BEAM) {
        // A curtain of vines hanging from a low branch: the vines reach down to 45 px
        // above the ground, which is exactly the hitbox (groundY - 190 to groundY - 40).
        // A standing turkey's head is inside the curtain; a ducking turkey's head is
        // below it. The curtain is too tall to jump over, so the only way through is
        // to duck under it.
        rect(item.x + 6, FIELD.groundY - 190, 10, 190, PALETTE.branch);
        rect(item.x + item.width - 16, FIELD.groundY - 190, 10, 190, PALETTE.branch);
        rect(item.x, FIELD.groundY - 196, item.width, 16, PALETTE.branch);
        for (let strand = 0; strand < 6; strand += 1) {
          const vineX = item.x + 8 + strand * 15;
          const vineBottom = FIELD.groundY - 45 - (strand % 2) * 8;
          rect(vineX, FIELD.groundY - 182, 4, vineBottom - (FIELD.groundY - 182), PALETTE.leaf);
          ellipse(vineX + 2, FIELD.groundY - 160 - (strand % 3) * 22, 7, 5, PALETTE.leaf);
          ellipse(vineX + 2, vineBottom - 4, 7, 5, PALETTE.leaf);
        }
        text('DUCK!', item.x + item.width / 2, FIELD.groundY - 204, 16, PALETTE.leaf, 'center');
      }
    }
    for (let index = 0; index < state.corns.length; index += 1) {
      const corn = state.corns[index];
      if (!corn.active) continue;
      const bobY = Math.sin(elapsed * 5 + corn.x * 0.02) * 3;
      ellipse(corn.x + 13, corn.y + 13 + bobY, 9, 13, PALETTE.corn);
      context.fillStyle = PALETTE.cornHusk;
      context.beginPath();
      context.moveTo(corn.x + 13, corn.y + 22 + bobY);
      context.lineTo(corn.x + 4, corn.y + 28 + bobY);
      context.lineTo(corn.x + 22, corn.y + 28 + bobY);
      context.closePath();
      context.fill();
    }
    for (let index = 0; index < state.knives.length; index += 1) {
      const knife = state.knives[index];
      if (!knife.active) continue;
      drawKnife(knife, elapsed);
    }

    drawFarmer(state.player, state.gap, elapsed);
    drawTurkey(state.player, elapsed);
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    text(scoreLabel(state.score), 24, 18, 28, PALETTE.text, 'left');
    const stageText = `${Math.floor(state.distance)}m · ${state.stageName}`;
    text(distanceLabel(stageText), FIELD.width / 2, 18, 28, PALETTE.text, 'center');
    // Progress to the forest gate.
    const barW = 260;
    const barX = FIELD.width / 2 - barW / 2;
    rect(barX, 54, barW, 8, 'rgba(43, 29, 22, 0.45)');
    rect(barX, 54, barW * Math.min(1, state.distance / GOAL_M), 8, PALETTE.accent);
    ellipse(barX + barW + 14, 58, 9, 10, PALETTE.tree);
    text('FOREST', barX + barW + 30, 50, 13, PALETTE.text, 'left');
    // Lives as hearts.
    const firstHeart = FIELD.width - 24 - LIVES * (HEART * 2 + 8) + 8;
    for (let life = 0; life < LIVES; life += 1) {
      heart(firstHeart + life * (HEART * 2 + 8) + HEART, 32, HEART * 0.62, life < state.lives ? PALETTE.heart : PALETTE.heartEmpty);
    }
    // The farmer meter: how close he is behind you.
    const meterW = 200;
    const meterX = 24;
    const meterY = 56;
    text('FARMER', meterX, meterY - 4, 15, PALETTE.text, 'left');
    rect(meterX + 74, meterY, meterW, 10, 'rgba(43, 29, 22, 0.45)');
    const closeness = (100 - state.gap) / 100;
    rect(meterX + 74, meterY, meterW * closeness, 10, closeness > 0.75 ? PALETTE.danger : PALETTE.accent);
    if (state.toastTimer > 0) {
      context.globalAlpha = Math.min(1, state.toastTimer);
      text(state.toast, FIELD.width / 2, 84, 24, PALETTE.accent, 'center');
      context.globalAlpha = 1;
    }
    context.textBaseline = 'alphabetic';
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.accent;
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 46, PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 24, PALETTE.accent, 'center');
  }

  const TITLE_LINES = [
    "Thanksgiving is coming, and you are the dinner.",
    'Outrun the farmer: jump the fences, bales and ovens,',
    'duck the low branches, sidestep the carving knives.',
    'Grab the corn to buy room. Reach the forest, 1200m away.',
    'Move with ← → or A D · Jump with Space or ↑',
    'Double jump: Space again in the air · Duck with ↓ or S',
    '',
  ];
  const PAUSED_LINES = ['The farmer will wait for you. He is patient.'];
  const CAUGHT_LINES = ['', '', ''];
  const ESCAPED_LINES = ['', '', ''];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shakeX = state.shake > 0 ? Math.sin(state.elapsed * 90) * state.shake * 18 : 0;
    const shakeY = state.shake > 0 ? Math.cos(state.elapsed * 77) * state.shake * 12 : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[6] = bestLabel(best);
      drawPanel('TURKEY RUN', TITLE_LINES, 'Press Space or click to start');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      if (state.overReason === 'escaped') {
        ESCAPED_LINES[0] = finalLabel(state.score);
        ESCAPED_LINES[1] = distanceBestLabel(`${Math.floor(state.distance)}m`);
        ESCAPED_LINES[2] = bestLabel(best);
        drawPanel("ESCAPED! You're free!", ESCAPED_LINES, 'Press Space or click to run again');
      } else {
        CAUGHT_LINES[0] = finalLabel(state.score);
        CAUGHT_LINES[1] = distanceBestLabel(`${Math.floor(state.distance)}m`);
        CAUGHT_LINES[2] = bestLabel(best);
        drawPanel('CAUGHT FOR DINNER!', CAUGHT_LINES, 'Press Space or click to run again');
      }
    }
    if (state.flash > 0) {
      context.fillStyle = `rgba(229, 83, 75, ${state.flash * 0.9})`;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
