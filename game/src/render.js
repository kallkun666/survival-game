// Drawing only: the world's state and the current screen in, pixels out. A 1280x720 logical
// view over a 2560x1920 island, the camera following the survivor; the margin is filled with
// the backdrop colour. Day and night come from the world's brightness, campfires and the
// survivor's lantern punch warm light through the dark, and the HUD is drawn in the same art
// as the world. Text that holds a number is rebuilt only when the number changes.
import { BUILD, FONT, PALETTE, VIEW, WORLD } from './config.js';
import { BUILD_CAMPFIRE, BUILD_SHELTER, BUILD_TRAP, KIND_BUSH, KIND_ROCK, KIND_TREE } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const TAU = Math.PI * 2;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const hpLabel = cachedLabel('');
  const hungerLabel = cachedLabel('');
  const dayLabel = cachedLabel('Day ');
  const slainLabel = cachedLabel('Wolves slain: ');
  const builtLabel = cachedLabel('Built: ');
  const woodLabel = cachedLabel('');
  const stoneLabel = cachedLabel('');
  const berryLabel = cachedLabel('');
  const meatLabel = cachedLabel('');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    ctx.font = fonts.get(key);
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.fillText(value, x, y);
  }

  // ---- small drawn icons, no image files ----------------------------------
  function drawHeart(x, y, s, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.35);
    ctx.bezierCurveTo(x - s * 0.55, y - s * 0.25, x - s * 0.2, y - s * 0.6, x, y - s * 0.15);
    ctx.bezierCurveTo(x + s * 0.2, y - s * 0.6, x + s * 0.55, y - s * 0.25, x, y + s * 0.35);
    ctx.fill();
  }

  function drawLogIcon(x, y, s) {
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(x - s / 2, y - s * 0.28, s, s * 0.56);
    ctx.fillStyle = '#d9c184';
    ctx.beginPath();
    ctx.arc(x + s / 2, y, s * 0.28, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#8a6a42';
    ctx.beginPath();
    ctx.arc(x + s / 2, y, s * 0.14, 0, TAU);
    ctx.fill();
  }

  function drawStoneIcon(x, y, s) {
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.45, y + s * 0.3);
    ctx.lineTo(x - s * 0.3, y - s * 0.35);
    ctx.lineTo(x + s * 0.3, y - s * 0.3);
    ctx.lineTo(x + s * 0.45, y + s * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.rockDark;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.45, y + s * 0.3);
    ctx.lineTo(x + s * 0.45, y + s * 0.25);
    ctx.lineTo(x + s * 0.2, y + s * 0.42);
    ctx.lineTo(x - s * 0.2, y + s * 0.42);
    ctx.closePath();
    ctx.fill();
  }

  function drawBerryIcon(x, y, s) {
    ctx.fillStyle = PALETTE.berry;
    ctx.beginPath();
    ctx.arc(x - s * 0.2, y, s * 0.26, 0, TAU);
    ctx.arc(x + s * 0.22, y - s * 0.08, s * 0.24, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#3d7a33';
    ctx.fillRect(x - s * 0.1, y - s * 0.5, s * 0.2, s * 0.3);
  }

  function drawMeatIcon(x, y, s) {
    ctx.fillStyle = '#c98a5a';
    ctx.beginPath();
    ctx.ellipse(x, y, s * 0.42, s * 0.3, -0.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#f2ead8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + s * 0.32, y - s * 0.22);
    ctx.lineTo(x + s * 0.55, y - s * 0.42);
    ctx.stroke();
  }

  // ---- the island -----------------------------------------------------------
  function drawTiles(state, camX, camY) {
    const tile = WORLD.tile;
    const c0 = Math.max(0, Math.floor(camX / tile));
    const c1 = Math.min(state.cols - 1, Math.floor((camX + VIEW.width) / tile));
    const r0 = Math.max(0, Math.floor(camY / tile));
    const r1 = Math.min(state.rows - 1, Math.floor((camY + VIEW.height) / tile));
    for (let row = r0; row <= r1; row += 1) {
      for (let col = c0; col <= c1; col += 1) {
        const i = row * state.cols + col;
        const kind = state.tiles[i];
        const x = col * tile;
        const y = row * tile;
        if (kind === 2) {
          // Water: deep blue with a slow shimmer.
          ctx.fillStyle = PALETTE.water;
          ctx.fillRect(x - 0.5, y - 0.5, tile + 1, tile + 1);
          const wob = Math.sin(state.elapsed * 1.4 + (x + y) * 0.02) * 0.5 + 0.5;
          ctx.fillStyle = wob > 0.6 ? PALETTE.waterShallow : PALETTE.waterDeep;
          ctx.globalAlpha = 0.35 + wob * 0.3;
          ctx.beginPath();
          ctx.ellipse(x + tile * 0.5, y + tile * (0.3 + wob * 0.4), 22, 5, 0, 0, TAU);
          ctx.fill();
          ctx.globalAlpha = 1;
        } else if (kind === 1) {
          ctx.fillStyle = state.shade[i] % 2 === 0 ? PALETTE.sand : PALETTE.sandWet;
          ctx.fillRect(x - 0.5, y - 0.5, tile + 1, tile + 1);
        } else {
          ctx.fillStyle = PALETTE.grass[state.shade[i]];
          ctx.fillRect(x - 0.5, y - 0.5, tile + 1, tile + 1);
        }
      }
    }
    // Decor: tufts, flowers, pebbles.
    for (const d of state.decor) {
      if (d.x < camX - 20 || d.x > camX + VIEW.width + 20 || d.y < camY - 20 || d.y > camY + VIEW.height + 20) continue;
      if (d.kind === 'tuft') {
        ctx.strokeStyle = '#3f6b31';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(d.x - 6, d.y);
        ctx.lineTo(d.x - 8, d.y - 10);
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x, d.y - 12);
        ctx.moveTo(d.x + 6, d.y);
        ctx.lineTo(d.x + 8, d.y - 10);
        ctx.stroke();
      } else if (d.kind === 'flower') {
        const color = PALETTE.flower[Math.floor(d.phase * 10) % PALETTE.flower.length];
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(d.x, d.y - 6, 4, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = '#3f6b31';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y - 2);
        ctx.lineTo(d.x, d.y + 4);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#9a9a92';
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, 5, 3.5, d.phase, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawTree(r, elapsed) {
    const sway = Math.sin(elapsed * 1.1 + r.phase) * 3;
    ctx.fillStyle = PALETTE.treeTrunk;
    ctx.fillRect(r.x - 5, r.y - 14, 10, 26);
    ctx.fillStyle = PALETTE.treeLeafDark;
    ctx.beginPath();
    ctx.arc(r.x + sway * 0.4, r.y - 34, 24, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PALETTE.treeLeaf;
    ctx.beginPath();
    ctx.arc(r.x - 12 + sway * 0.6, r.y - 22, 17, 0, TAU);
    ctx.arc(r.x + 13 + sway * 0.6, r.y - 24, 18, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PALETTE.treeLeafLight;
    ctx.beginPath();
    ctx.arc(r.x + sway, r.y - 40, 13, 0, TAU);
    ctx.fill();
  }

  function drawRock(r) {
    ctx.fillStyle = PALETTE.rockDark;
    ctx.beginPath();
    ctx.moveTo(r.x - 24, r.y + 10);
    ctx.lineTo(r.x - 16, r.y - 16);
    ctx.lineTo(r.x + 6, r.y - 22);
    ctx.lineTo(r.x + 24, r.y - 6);
    ctx.lineTo(r.x + 20, r.y + 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath();
    ctx.moveTo(r.x - 16, r.y - 16);
    ctx.lineTo(r.x + 6, r.y - 22);
    ctx.lineTo(r.x + 18, r.y - 8);
    ctx.lineTo(r.x - 4, r.y - 2);
    ctx.closePath();
    ctx.fill();
  }

  function drawBush(r) {
    ctx.fillStyle = PALETTE.bush;
    ctx.beginPath();
    ctx.arc(r.x - 10, r.y - 6, 13, 0, TAU);
    ctx.arc(r.x + 10, r.y - 8, 14, 0, TAU);
    ctx.arc(r.x, r.y - 16, 13, 0, TAU);
    ctx.fill();
    if (r.hp > 0) {
      ctx.fillStyle = PALETTE.berry;
      ctx.beginPath();
      ctx.arc(r.x - 12, r.y - 12, 3.5, 0, TAU);
      ctx.arc(r.x + 4, r.y - 18, 3.5, 0, TAU);
      ctx.arc(r.x + 12, r.y - 8, 3.5, 0, TAU);
      ctx.arc(r.x - 2, r.y - 6, 3, 0, TAU);
      ctx.fill();
    }
  }

  function drawCampfire(b, elapsed) {
    ctx.fillStyle = PALETTE.rockDark;
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * TAU;
      ctx.beginPath();
      ctx.arc(b.x + Math.cos(a) * 20, b.y + Math.sin(a) * 14, 5, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = '#5a3d24';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(b.x - 12, b.y + 6);
    ctx.lineTo(b.x + 12, b.y - 6);
    ctx.moveTo(b.x + 12, b.y + 6);
    ctx.lineTo(b.x - 12, b.y - 6);
    ctx.stroke();
    const flick = Math.sin(elapsed * 9 + b.phase) * 3 + Math.sin(elapsed * 17 + b.phase * 2) * 2;
    ctx.fillStyle = PALETTE.fireEdge;
    ctx.beginPath();
    ctx.moveTo(b.x - 11, b.y + 2);
    ctx.quadraticCurveTo(b.x - 6, b.y - 22 - flick, b.x, b.y - 30 - flick);
    ctx.quadraticCurveTo(b.x + 6, b.y - 22 - flick, b.x + 11, b.y + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.fireMid;
    ctx.beginPath();
    ctx.moveTo(b.x - 7, b.y + 2);
    ctx.quadraticCurveTo(b.x - 3, b.y - 14 - flick, b.x, b.y - 20 - flick);
    ctx.quadraticCurveTo(b.x + 3, b.y - 14 - flick, b.x + 7, b.y + 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath();
    ctx.ellipse(b.x, b.y - 2, 4.5, 7 + flick * 0.4, 0, 0, TAU);
    ctx.fill();
  }

  function drawShelter(b) {
    ctx.fillStyle = PALETTE.shelterRoof;
    ctx.beginPath();
    ctx.moveTo(b.x - 44, b.y + 18);
    ctx.lineTo(b.x, b.y - 38);
    ctx.lineTo(b.x + 44, b.y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.shelter;
    ctx.beginPath();
    ctx.moveTo(b.x - 30, b.y + 18);
    ctx.lineTo(b.x, b.y - 24);
    ctx.lineTo(b.x + 30, b.y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2a1c10';
    ctx.beginPath();
    ctx.moveTo(b.x - 13, b.y + 18);
    ctx.lineTo(b.x, b.y - 8);
    ctx.lineTo(b.x + 13, b.y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#5a3d24';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(b.x - 44, b.y + 18);
    ctx.lineTo(b.x, b.y - 38);
    ctx.lineTo(b.x + 44, b.y + 18);
    ctx.stroke();
  }

  function drawTrap(b) {
    ctx.fillStyle = '#6e5334';
    ctx.fillRect(b.x - 20, b.y - 5, 40, 10);
    ctx.fillStyle = PALETTE.trapWood;
    for (let i = -1; i <= 1; i += 1) {
      ctx.beginPath();
      ctx.moveTo(b.x + i * 13 - 6, b.y + 2);
      ctx.lineTo(b.x + i * 13, b.y - 24);
      ctx.lineTo(b.x + i * 13 + 6, b.y + 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#d9394f';
    ctx.beginPath();
    ctx.arc(b.x - 13, b.y - 24, 2.5, 0, TAU);
    ctx.arc(b.x, b.y - 24, 2.5, 0, TAU);
    ctx.arc(b.x + 13, b.y - 24, 2.5, 0, TAU);
    ctx.fill();
  }

  function drawWolf(w, elapsed) {
    const bob = Math.sin(elapsed * 8 + w.phase) * 2;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.ellipse(w.x, w.y + 12, 16, 5, 0, 0, TAU);
    ctx.fill();
    const body = w.flash > 0 ? '#e8e8e8' : PALETTE.wolf;
    const dark = w.flash > 0 ? '#ffffff' : PALETTE.wolfDark;
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(w.x, w.y + bob * 0.4, 22, 12, 0, 0, TAU);
    ctx.fill();
    const hx = w.x + 18;
    ctx.beginPath();
    ctx.arc(hx, w.y - 6 + bob * 0.4, 10, 0, TAU);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(hx - 6, w.y - 13 + bob * 0.4);
    ctx.lineTo(hx - 3, w.y - 22 + bob * 0.4);
    ctx.lineTo(hx + 1, w.y - 13 + bob * 0.4);
    ctx.closePath();
    ctx.moveTo(hx + 3, w.y - 13 + bob * 0.4);
    ctx.lineTo(hx + 7, w.y - 22 + bob * 0.4);
    ctx.lineTo(hx + 10, w.y - 13 + bob * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.wolfEye;
    ctx.beginPath();
    ctx.arc(hx + 4, w.y - 8 + bob * 0.4, 2.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(w.x - 20, w.y + bob * 0.4);
    ctx.lineTo(w.x - 32, w.y - 6 + bob);
    ctx.lineTo(w.x - 30, w.y + 4 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = body;
    ctx.fillRect(w.x - 12, w.y + 8, 5, 8);
    ctx.fillRect(w.x + 8, w.y + 8, 5, 8);
  }

  function drawPlayer(p, elapsed) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 14, 15, 5, 0, 0, TAU);
    ctx.fill();
    const blink = p.invulnerable > 0 && Math.floor(p.invulnerable * 10) % 2 === 0;
    if (blink) return;
    const bob = p.moving ? Math.sin(elapsed * 12) * 2 : Math.sin(elapsed * 2) * 1;
    // Hatchet swing.
    if (p.swing > 0) {
      const prog = 1 - p.swing / 0.28;
      const a = p.facing - 1.1 + prog * 2.2;
      ctx.strokeStyle = '#d5d7dc';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 34, a - 0.5, a + 0.5);
      ctx.stroke();
      ctx.fillStyle = '#8a6a42';
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * 34, p.y + Math.sin(a) * 34, 5, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.playerTunic;
    ctx.beginPath();
    ctx.arc(p.x, p.y + bob * 0.3, 15, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#256b78';
    ctx.fillRect(p.x - 15, p.y + 2 + bob * 0.3, 30, 8);
    ctx.fillStyle = PALETTE.playerSkin;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 12 + bob * 0.3, 10, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PALETTE.playerHair;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 15 + bob * 0.3, 10, Math.PI, TAU);
    ctx.fill();
    ctx.fillStyle = '#2a1c10';
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(p.facing) * 4, p.y - 12 + Math.sin(p.facing) * 3 + bob * 0.3, 1.8, 0, TAU);
    ctx.fill();
  }

  // ---- HUD ------------------------------------------------------------------
  function drawBar(x, y, w, h, frac, color) {
    ctx.fillStyle = PALETTE.barBack;
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = color;
    if (frac > 0.02) {
      roundRect(ctx, x + 2, y + 2, (w - 4) * clamp(frac, 0, 1), h - 4, (h - 4) / 2);
      ctx.fill();
    }
  }

  function timeLabel(t) {
    if (t < 0.06 || t >= 0.94) return 'Dawn';
    if (t < 0.28) return 'Morning';
    if (t < 0.5) return 'Afternoon';
    if (t < 0.58) return 'Dusk';
    return 'Night';
  }

  function drawHud(state, screen, muted) {
    const p = state.player;
    const inv = state.inv;
    ctx.textBaseline = 'alphabetic';
    // Top-left vitals panel.
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, 16, 14, 268, 84, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawHeart(40, 46, 26, PALETTE.heart);
    drawBar(58, 26, 196, 18, p.hp / 100, PALETTE.heart);
    text(hpLabel(`${Math.ceil(p.hp)} / 100`), 262, 41, 15, PALETTE.text, 'right');
    ctx.fillStyle = PALETTE.hunger;
    ctx.beginPath();
    ctx.arc(40, 74, 7, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f2ead8';
    ctx.beginPath();
    ctx.arc(40, 74, 2.5, 0, TAU);
    ctx.fill();
    drawBar(58, 64, 196, 18, p.hunger / 100, PALETTE.hunger);
    text(hungerLabel(`${Math.ceil(p.hunger)} / 100`), 262, 79, 15, PALETTE.text, 'right');

    // Top-centre day pill with a sun/moon and a day-progress arc.
    const pillX = VIEW.width / 2 - 150;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, pillX, 14, 300, 52, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.stroke();
    const night = state.time >= 0.58 && state.time < 0.94;
    if (night) {
      ctx.fillStyle = '#e8e4c8';
      ctx.beginPath();
      ctx.arc(pillX + 34, 40, 11, 0, TAU);
      ctx.fill();
      ctx.fillStyle = PALETTE.panel;
      ctx.beginPath();
      ctx.arc(pillX + 40, 36, 10, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.arc(pillX + 34, 40, 11, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 2.5;
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * TAU;
        ctx.beginPath();
        ctx.moveTo(pillX + 34 + Math.cos(a) * 15, 40 + Math.sin(a) * 15);
        ctx.lineTo(pillX + 34 + Math.cos(a) * 20, 40 + Math.sin(a) * 20);
        ctx.stroke();
      }
    }
    text(dayLabel(state.day), pillX + 58, 38, 24, PALETTE.text, 'left', '700');
    text(timeLabel(state.time), pillX + 58, 58, 14, PALETTE.muted, 'left');
    const prog = state.time;
    ctx.fillStyle = PALETTE.barBack;
    roundRect(ctx, pillX + 190, 30, 92, 8, 4);
    ctx.fill();
    ctx.fillStyle = night ? '#8a93c8' : '#ffd23e';
    roundRect(ctx, pillX + 192, 32, 88 * prog, 4, 2);
    ctx.fill();

    // Top-right tallies.
    text(slainLabel(state.wolvesSlain), VIEW.width - 16, 34, 16, PALETTE.text, 'right');
    text(builtLabel(state.built), VIEW.width - 16, 56, 16, PALETTE.text, 'right');
    if (muted) text('Muted (M)', VIEW.width - 16, 78, 14, PALETTE.muted, 'right');

    // Bottom-centre hotbar: wood, stone, berries, meat.
    const slots = [
      { draw: drawLogIcon, count: inv.wood, key: 'Wood' },
      { draw: drawStoneIcon, count: inv.stone, key: 'Stone' },
      { draw: drawBerryIcon, count: inv.berry, key: 'Berries' },
      { draw: drawMeatIcon, count: inv.meat, key: 'Meat' },
    ];
    const slotSize = 58;
    const gap = 10;
    const barW = slots.length * slotSize + (slots.length - 1) * gap;
    const barX = (VIEW.width - barW) / 2;
    const barY = VIEW.height - 78;
    for (let i = 0; i < slots.length; i += 1) {
      const x = barX + i * (slotSize + gap);
      ctx.fillStyle = PALETTE.hotbarSlot;
      roundRect(ctx, x, barY, slotSize, slotSize, 8);
      ctx.fill();
      ctx.strokeStyle = PALETTE.hotbarEdge;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      slots[i].draw(x + slotSize / 2, barY + 24, 30);
      const label = i === 0 ? woodLabel(String(inv.wood)) : i === 1 ? stoneLabel(String(inv.stone)) : i === 2 ? berryLabel(String(inv.berry)) : meatLabel(String(inv.meat));
      text(label, x + slotSize - 6, barY + slotSize - 8, 16, PALETTE.text, 'right', '700');
    }
    text('1 Campfire (5 wood, 3 stone)   2 Shelter (10 wood, 4 stone)   3 Spike Trap (4 wood, 2 stone)   F Eat   Click Chop / Attack', VIEW.width / 2, VIEW.height - 10, 14, PALETTE.text, 'center');

    // Toasts under the day pill.
    for (let i = 0; i < state.toasts.length; i += 1) {
      const t = state.toasts[i];
      ctx.globalAlpha = clamp(t.life, 0, 1);
      text(t.text, VIEW.width / 2, 96 + i * 24, 16, '#ffe9a8', 'center', '600');
      ctx.globalAlpha = 1;
    }

    if (state.rain > 0) text('Rain', 16, 116, 14, '#9ec8e8', 'left');
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 34 + 64;
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    roundRect(ctx, x + 4, y + 6, width, height, 14);
    ctx.fill();
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, y, width, height, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textBaseline = 'alphabetic';
    text(title, VIEW.width / 2, y + 74, 46, accent || PALETTE.text, 'center', '800');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], VIEW.width / 2, y + 122 + i * 34, 19, PALETTE.muted, 'center');
    }
    text(prompt, VIEW.width / 2, y + height - 30, 21, '#ffd23e', 'center', '600');
  }

  // ---- the frame -------------------------------------------------------------
  function draw(state, screen, best, brightness, muted) {
    const p = state.player;
    // On the title screen the panel covers the middle, so frame the survivor off-centre
    // where the panel does not hide them; in play the camera sits on the survivor.
    const anchorX = screen === SCREEN_TITLE ? 1010 : VIEW.width / 2;
    const anchorY = screen === SCREEN_TITLE ? 610 : VIEW.height / 2;
    const camX = clamp(p.x - anchorX, 0, WORLD.width - VIEW.width);
    const camY = clamp(p.y - anchorY, 0, WORLD.height - VIEW.height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // World space.
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x - camX * view.scale, view.y - camY * view.scale);
    drawTiles(state, camX, camY);
    // Depth-sorted drawables: resources, builds, wolves, the survivor.
    const items = [];
    for (const r of state.resources) {
      if (r.hp > 0 || r.kind === KIND_BUSH) items.push({ y: r.y, draw: () => { if (r.kind === KIND_TREE) drawTree(r, state.elapsed); else if (r.kind === KIND_ROCK) drawRock(r); else drawBush(r); } });
    }
    for (const b of state.builds) {
      items.push({ y: b.y, draw: () => { if (b.kind === BUILD_CAMPFIRE) drawCampfire(b, state.elapsed); else if (b.kind === BUILD_SHELTER) drawShelter(b); else drawTrap(b); } });
    }
    for (const w of state.wolves) items.push({ y: w.y, draw: () => drawWolf(w, state.elapsed) });
    items.push({ y: p.y, draw: () => drawPlayer(p, state.elapsed) });
    items.sort((a, b) => a.y - b.y);
    for (const item of items) item.draw();
    // Particles and floating popups.
    for (const pt of state.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textBaseline = 'alphabetic';
    for (const pop of state.popups) {
      ctx.globalAlpha = clamp(pop.life, 0, 1);
      text(pop.text, pop.x, pop.y, 15, pop.color, 'center', '700');
    }
    ctx.globalAlpha = 1;
    // Drifting clouds.
    ctx.fillStyle = '#ffffff';
    for (const c of state.clouds) {
      if (c.x < camX - c.s || c.x > camX + VIEW.width + c.s || c.y < camY - c.s || c.y > camY + VIEW.height + c.s) continue;
      ctx.globalAlpha = 0.10;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.s, c.s * 0.32, 0, 0, TAU);
      ctx.ellipse(c.x + c.s * 0.5, c.y + 6, c.s * 0.6, c.s * 0.26, 0, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Night falls: a dark wash, then warm light punched back through it.
    const dark = (1 - brightness) * 0.62;
    if (dark > 0.01) {
      ctx.fillStyle = `rgba(8, 14, 44, ${dark.toFixed(3)})`;
      ctx.fillRect(camX - 4, camY - 4, VIEW.width + 8, VIEW.height + 8);
      ctx.globalCompositeOperation = 'lighter';
      const lights = [];
      for (const b of state.builds) {
        if (b.kind === BUILD_CAMPFIRE) lights.push({ x: b.x, y: b.y, r: 210, color: 'rgba(255, 140, 46, 0.30)' });
        else if (b.kind === BUILD_SHELTER) lights.push({ x: b.x, y: b.y, r: 90, color: 'rgba(255, 190, 90, 0.14)' });
      }
      lights.push({ x: p.x, y: p.y, r: 130, color: 'rgba(255, 210, 120, 0.16)' });
      for (const l of lights) {
        const g = ctx.createRadialGradient(l.x, l.y, 8, l.x, l.y, l.r);
        g.addColorStop(0, l.color);
        g.addColorStop(1, 'rgba(255, 140, 46, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(l.x, l.y, l.r, 0, TAU);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    // Rain streaks, screen space.
    if (state.rain > 0) {
      ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
      ctx.strokeStyle = 'rgba(158, 200, 232, 0.4)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 60; i += 1) {
        const rx = ((i * 173.3 + state.elapsed * 340) % (VIEW.width + 40)) - 20;
        const ry = ((i * 97.7 + state.elapsed * 520) % (VIEW.height + 40)) - 20;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 6, ry + 18);
        ctx.stroke();
      }
    }
    // HUD and panels, screen space.
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawHud(state, screen, muted);
      drawPanel('EMBER ISLE', [
        'Washed up alone on a wild isle. Gather wood, stone and berries.',
        'Build a campfire and a shelter before dark — shadow wolves hunt at night.',
        'Chop trees, smash rocks, pick berries. Eat to stay alive. Survive.',
        `Best survival so far: ${best} day${best === 1 ? '' : 's'}`,
      ], 'Click or press Space to survive', '#ffd23e');
      return;
    }
    drawHud(state, screen, muted);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The isle waits for you.'], 'Press P to keep surviving');
    } else if (screen === SCREEN_OVER) {
      drawPanel('The isle claims another', [
        `You survived ${state.day} day${state.day === 1 ? '' : 's'} on Ember Isle.`,
        `Gathered ${state.gathered} times  ·  Built ${state.built} things  ·  Wolves slain: ${state.wolvesSlain}`,
        `Best survival so far: ${best} day${best === 1 ? '' : 's'}`,
      ], 'Press Space or click to wash up again', '#ff8a7a');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return {
    draw,
    /** Convert a screen (client) point to island coordinates. */
    toWorld(clientX, clientY, player) {
      const camX = clamp(player.x - VIEW.width / 2, 0, WORLD.width - VIEW.width);
      const camY = clamp(player.y - VIEW.height / 2, 0, WORLD.height - VIEW.height);
      const rect = canvas.getBoundingClientRect();
      const lx = (clientX - rect.left - view.x) / view.scale;
      const ly = (clientY - rect.top - view.y) / view.scale;
      return { x: lx + camX, y: ly + camY };
    },
  };
}
