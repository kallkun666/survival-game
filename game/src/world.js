// Ember Isle's rules and state, with no drawing and no browser in it: the island, its trees,
// rocks and berry bushes, the day/night cycle, hunger and health, campfires, shelters and spike
// traps, and the shadow wolves that hunt after dark. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react without the world knowing about screens
// or sound. Nothing here allocates after createWorld returns, except the small particle lists.
import { BUILD, DAY_LENGTH, HUNGER, NIGHT_END, NIGHT_START, PLAYER, RESOURCE, WOLF, WORLD } from './config.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';

export const BUILD_CAMPFIRE = 'campfire';
export const BUILD_SHELTER = 'shelter';
export const BUILD_TRAP = 'trap';

export const EVENT_HIT = 1;
export const EVENT_GATHER = 2;
export const EVENT_OVER = 4;
export const EVENT_BUILD = 8;
export const EVENT_EAT = 16;
export const EVENT_WOLF_DIED = 32;
export const EVENT_NIGHT = 64;
export const EVENT_DAY = 128;

const TILE_GRASS = 0;
const TILE_SAND = 1;
const TILE_WATER = 2;

const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function createWorld(random) {
  const cols = Math.floor(WORLD.width / WORLD.tile);
  const rows = Math.floor(WORLD.height / WORLD.tile);
  const tiles = new Uint8Array(cols * rows);
  const shade = new Uint8Array(cols * rows);
  const decor = [];
  const resources = [];
  const builds = [];
  const wolves = [];
  const particles = [];
  const popups = [];
  const toasts = [];
  const clouds = [];

  const player = {
    x: WORLD.width / 2, y: WORLD.height / 2, facing: -Math.PI / 2,
    hp: PLAYER.maxHp, hunger: PLAYER.maxHunger,
    swing: 0, attackCd: 0, invulnerable: 0, moving: false,
  };
  const inv = { wood: 0, stone: 0, berry: 0, meat: 0 };
  const state = {
    player, inv,
    time: 0.08, day: 1, elapsed: 0,
    tiles, shade, cols, rows, decor, resources, builds, wolves,
    particles, popups, toasts, clouds,
    rain: 0, rainTimer: 55,
    wolvesSlain: 0, gathered: 0, built: 0,
    wolfTimer: 6, nightAnnounced: false,
    over: false,
  };

  // ---- island generation -------------------------------------------------
  function tileAt(col, row) {
    if (col < 0 || row < 0 || col >= cols || row >= rows) return TILE_WATER;
    return tiles[row * cols + col];
  }

  function generate() {
    // A lake in the north-west and a pond in the south-east, ringed with sand.
    const waters = [
      { cx: 560, cy: 430, rx: 330, ry: 250 },
      { cx: 2020, cy: 1480, rx: 270, ry: 190 },
    ];
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        const x = (col + 0.5) * WORLD.tile;
        const y = (row + 0.5) * WORLD.tile;
        let kind = TILE_GRASS;
        let nearWater = false;
        for (const w of waters) {
          const dx = (x - w.cx) / w.rx;
          const dy = (y - w.cy) / w.ry;
          const d = dx * dx + dy * dy;
          if (d < 1) kind = TILE_WATER;
          else if (d < 1.55) nearWater = true;
        }
        if (kind === TILE_GRASS && nearWater) kind = TILE_SAND;
        tiles[row * cols + col] = kind;
        shade[row * cols + col] = Math.floor(random() * 4);
      }
    }
    // Grass tufts, flowers and pebbles scattered on dry land.
    for (let i = 0; i < 150; i += 1) {
      const x = 40 + random() * (WORLD.width - 80);
      const y = 40 + random() * (WORLD.height - 80);
      const t = tileAt(Math.floor(x / WORLD.tile), Math.floor(y / WORLD.tile));
      if (t !== TILE_GRASS) continue;
      decor.push({ kind: random() < 0.6 ? 'tuft' : random() < 0.5 ? 'flower' : 'pebble', x, y, phase: random() * TAU });
    }
    // Resources, kept clear of the landing beach where the survivor wakes.
    const spawn = { x: WORLD.width / 2, y: WORLD.height / 2 };
    function scatter(kind, count, minGap) {
      let placed = 0;
      let tries = 0;
      while (placed < count && tries < count * 40) {
        tries += 1;
        const x = 90 + random() * (WORLD.width - 180);
        const y = 90 + random() * (WORLD.height - 180);
        if (tileAt(Math.floor(x / WORLD.tile), Math.floor(y / WORLD.tile)) !== TILE_GRASS) continue;
        if (dist(x, y, spawn.x, spawn.y) < 150) continue;
        let clear = true;
        for (const r of resources) {
          if (dist(x, y, r.x, r.y) < minGap) { clear = false; break; }
        }
        if (!clear) continue;
        const hp = kind === KIND_TREE ? RESOURCE.treeHits : kind === KIND_ROCK ? RESOURCE.rockHits : RESOURCE.bushHits;
        resources.push({ kind, x, y, hp, maxHp: hp, phase: random() * TAU, regrow: 0 });
        placed += 1;
      }
    }
    scatter(KIND_TREE, RESOURCE.counts.trees, 95);
    scatter(KIND_ROCK, RESOURCE.counts.rocks, 110);
    scatter(KIND_BUSH, RESOURCE.counts.bushes, 120);
    for (let i = 0; i < 6; i += 1) {
      clouds.push({ x: random() * WORLD.width, y: random() * WORLD.height, s: 90 + random() * 130, speed: 6 + random() * 8 });
    }
  }

  function reset() {
    player.x = WORLD.width / 2;
    player.y = WORLD.height / 2;
    player.facing = -Math.PI / 2;
    player.hp = PLAYER.maxHp;
    player.hunger = PLAYER.maxHunger;
    player.swing = 0;
    player.attackCd = 0;
    player.invulnerable = 0;
    player.moving = false;
    inv.wood = 0;
    inv.stone = 0;
    inv.berry = 0;
    inv.meat = 0;
    state.time = 0.08;
    state.day = 1;
    state.elapsed = 0;
    state.rain = 0;
    state.rainTimer = 55;
    state.wolvesSlain = 0;
    state.gathered = 0;
    state.built = 0;
    state.wolfTimer = 6;
    state.nightAnnounced = false;
    state.over = false;
    resources.length = 0;
    builds.length = 0;
    wolves.length = 0;
    particles.length = 0;
    popups.length = 0;
    toasts.length = 0;
    decor.length = 0;
    clouds.length = 0;
    generate();
  }

  // ---- small helpers ------------------------------------------------------
  function toast(text) {
    toasts.push({ text, life: 3.2 });
    if (toasts.length > 3) toasts.shift();
  }

  function popup(x, y, text, color) {
    popups.push({ x, y, text, color, life: 1.1 });
    if (popups.length > 24) popups.shift();
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * TAU;
      const v = speed * (0.4 + random() * 0.8);
      particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 0.5 + random() * 0.4, maxLife: 0.9, color, size: 2 + random() * 3, gravity: 160 });
    }
    if (particles.length > 220) particles.splice(0, particles.length - 220);
  }

  function embers(x, y) {
    particles.push({
      x: x + (random() - 0.5) * 14, y: y - 4, vx: (random() - 0.5) * 12, vy: -28 - random() * 26,
      life: 0.7 + random() * 0.6, maxLife: 1.3, color: random() < 0.5 ? '#ffd23e' : '#ff8c2e', size: 2 + random() * 2, gravity: -30,
    });
  }

  /** 1 in full daylight, ~0.22 in the deep night, smooth at dawn and dusk. */
  function brightness() {
    const t = state.time;
    if (t < 0.5) return 1;
    if (t < NIGHT_START) return 1 - ((t - 0.5) / (NIGHT_START - 0.5)) * 0.78;
    if (t < NIGHT_END) return 0.22;
    return 0.22 + ((t - NIGHT_END) / (1 - NIGHT_END)) * 0.78;
  }

  function isNight() {
    return brightness() < 0.55;
  }

  function solidAt(x, y) {
    for (const r of resources) {
      if (r.hp <= 0) continue;
      const rad = r.kind === KIND_TREE ? 20 : r.kind === KIND_ROCK ? 24 : 16;
      if (dist(x, y, r.x, r.y) < rad + PLAYER.radius - 6) return r;
    }
    for (const b of builds) {
      if (b.kind === BUILD_TRAP) continue;
      const rad = b.kind === BUILD_SHELTER ? 46 : 26;
      if (dist(x, y, b.x, b.y) < rad + PLAYER.radius - 8) return b;
    }
    return null;
  }

  // ---- actions ------------------------------------------------------------
  function gatherHit(resource) {
    resource.hp -= 1;
    if (resource.kind === KIND_TREE) {
      inv.wood += RESOURCE.woodPerHit;
      burst(resource.x, resource.y - 20, '#4a8f35', 6, 70);
      popup(resource.x, resource.y - 44, `+${RESOURCE.woodPerHit} Wood`, '#9ed07e');
    } else if (resource.kind === KIND_ROCK) {
      inv.stone += RESOURCE.stonePerHit;
      burst(resource.x, resource.y - 10, '#b9bbc2', 6, 70);
      popup(resource.x, resource.y - 40, `+${RESOURCE.stonePerHit} Stone`, '#d5d7dc');
    } else {
      inv.berry += RESOURCE.berriesPerBush;
      burst(resource.x, resource.y - 12, '#d9394f', 8, 60);
      popup(resource.x, resource.y - 40, `+${RESOURCE.berriesPerBush} Berries`, '#ff8a96');
    }
    state.gathered += 1;
    if (resource.hp <= 0) {
      if (resource.kind === KIND_TREE) {
        inv.wood += RESOURCE.woodBonus;
        burst(resource.x, resource.y - 30, '#2f6b2a', 12, 110);
        popup(resource.x, resource.y - 60, `Tree felled! +${RESOURCE.woodBonus} Wood`, '#cfe8a8');
      } else if (resource.kind === KIND_ROCK) {
        inv.stone += RESOURCE.stoneBonus;
        burst(resource.x, resource.y - 14, '#8d8f96', 12, 110);
        popup(resource.x, resource.y - 56, `Rock broken! +${RESOURCE.stoneBonus} Stone`, '#e8e8e8');
      } else {
        resource.regrow = RESOURCE.bushRegrowSeconds;
        popup(resource.x, resource.y - 56, 'Bush picked clean — it will regrow', '#ffb3bb');
      }
    }
    return EVENT_GATHER;
  }

  function wolfHit(wolf) {
    wolf.hp -= 1;
    wolf.flash = 0.18;
    const a = Math.atan2(wolf.y - player.y, wolf.x - player.x);
    wolf.x += Math.cos(a) * 26;
    wolf.y += Math.sin(a) * 26;
    burst(wolf.x, wolf.y, '#ff5340', 7, 90);
    if (wolf.hp <= 0) {
      wolf.dead = true;
      inv.meat += WOLF.meatDrop;
      state.wolvesSlain += 1;
      burst(wolf.x, wolf.y, '#4a4a55', 14, 130);
      popup(wolf.x, wolf.y - 26, `Wolf down! +${WOLF.meatDrop} Meat`, '#ffb3a0');
      toast('A shadow wolf is down. Its meat will keep you fed.');
      return EVENT_WOLF_DIED;
    }
    return EVENT_GATHER;
  }

  /** Swing the hatchet at the aim point: nearest wolf first, else the nearest resource. */
  function interactAt(ax, ay) {
    if (player.attackCd > 0 || player.swing > 0) return 0;
    player.swing = PLAYER.swingTime;
    player.attackCd = PLAYER.attackCooldown;
    player.facing = Math.atan2(ay - player.y, ax - player.x);
    let bestWolf = null;
    let bestWolfD = Infinity;
    for (const w of wolves) {
      const d = dist(player.x, player.y, w.x, w.y);
      if (d < PLAYER.reach + 24 && d < bestWolfD) { bestWolf = w; bestWolfD = d; }
    }
    if (bestWolf) return wolfHit(bestWolf);
    let best = null;
    let bestD = Infinity;
    for (const r of resources) {
      if (r.hp <= 0) continue;
      const d = dist(player.x, player.y, r.x, r.y);
      if (d < PLAYER.reach + 22 && d < bestD) { best = r; bestD = d; }
    }
    if (best) return gatherHit(best);
    return 0;
  }

  function tryBuild(kind, px, py) {
    const cost = BUILD[kind];
    if (!cost) return 0;
    if (inv.wood < cost.wood || inv.stone < cost.stone) {
      toast(`Need ${cost.wood} wood and ${cost.stone} stone for a ${cost.name}.`);
      return 0;
    }
    const x = px ?? player.x + Math.cos(player.facing) * 58;
    const y = py ?? player.y + Math.sin(player.facing) * 58;
    if (x < 70 || y < 70 || x > WORLD.width - 70 || y > WORLD.height - 70) {
      toast('Too close to the edge of the isle.');
      return 0;
    }
    if (tileAt(Math.floor(x / WORLD.tile), Math.floor(y / WORLD.tile)) === TILE_WATER) {
      toast('Cannot build on water.');
      return 0;
    }
    for (const b of builds) {
      if (dist(x, y, b.x, b.y) < 90) { toast('Too close to another build.'); return 0; }
    }
    inv.wood -= cost.wood;
    inv.stone -= cost.stone;
    builds.push({ kind, x, y, phase: random() * TAU });
    state.built += 1;
    burst(x, y, '#d9c184', 12, 90);
    popup(x, y - 30, `${cost.name} built!`, '#ffe9a8');
    toast(kind === BUILD_CAMPFIRE ? 'Campfire lit — its light keeps the wolves wary, and its warmth heals.'
      : kind === BUILD_SHELTER ? 'Shelter raised — rest near it to recover.'
      : 'Spike trap set — wolves that step on it will regret it.');
    return EVENT_BUILD;
  }

  function eat() {
    if (inv.berry > 0) {
      inv.berry -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + HUNGER.berryFood);
      player.hp = Math.min(PLAYER.maxHp, player.hp + 2);
      popup(player.x, player.y - 30, `Ate berries (+${HUNGER.berryFood} food)`, '#ff8a96');
      return EVENT_EAT;
    }
    if (inv.meat > 0) {
      inv.meat -= 1;
      player.hunger = Math.min(PLAYER.maxHunger, player.hunger + HUNGER.meatFood);
      player.hp = Math.min(PLAYER.maxHp, player.hp + HUNGER.meatHeal);
      popup(player.x, player.y - 30, `Ate cooked meat (+${HUNGER.meatFood} food)`, '#ffb3a0');
      return EVENT_EAT;
    }
    toast('Nothing to eat — gather berries from the bushes.');
    return 0;
  }

  function spawnWolfAt(x, y) {
    if (wolves.length >= WOLF.maxAtOnce) return;
    wolves.push({
      x: clamp(x, 40, WORLD.width - 40), y: clamp(y, 40, WORLD.height - 40),
      hp: WOLF.hp, speed: WOLF.speed + WOLF.speedPerDay * (state.day - 1),
      attackCd: 0, flash: 0, dead: false, phase: random() * TAU,
    });
  }

  function spawnWolfNearPlayer() {
    const a = random() * TAU;
    const d = 560 + random() * 160;
    spawnWolfAt(player.x + Math.cos(a) * d, player.y + Math.sin(a) * d);
  }

  // ---- the step ------------------------------------------------------------
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;
    const wasNight = isNight();
    state.time += dt / DAY_LENGTH;
    if (state.time >= 1) {
      state.time -= 1;
      state.day += 1;
      player.hp = Math.min(PLAYER.maxHp, player.hp + 6);
      toast(`Day ${state.day} — you survived the night. (+6 health at dawn)`);
      events |= EVENT_DAY;
    }
    if (!wasNight && isNight() && !state.nightAnnounced) {
      state.nightAnnounced = true;
      toast('Night falls — shadow wolves stir in the dark. Stay near your fire.');
      events |= EVENT_NIGHT;
    }
    if (!isNight()) state.nightAnnounced = false;

    // Hunger and health.
    if (!harmless) {
      player.hunger = Math.max(0, player.hunger - HUNGER.drainPerSecond * dt);
      if (player.hunger <= 0) {
        player.hp -= HUNGER.starvePerSecond * dt;
      } else if (player.hunger > 50) {
        player.hp = Math.min(PLAYER.maxHp, player.hp + HUNGER.regenPerSecond * dt);
      }
      // Warmth: a campfire or shelter nearby heals a little more.
      for (const b of builds) {
        if (b.kind === BUILD_TRAP) continue;
        if (dist(player.x, player.y, b.x, b.y) < BUILD[b.kind].warmRadius) {
          player.hp = Math.min(PLAYER.maxHp, player.hp + BUILD[b.kind].healPerSecond * dt);
        }
      }
    }

    // Movement, with a push-out against trees, rocks, bushes and solid builds.
    const mx = input.mx || 0;
    const my = input.my || 0;
    player.moving = mx !== 0 || my !== 0;
    if (player.moving) {
      const len = Math.hypot(mx, my) || 1;
      const nx = player.x + (mx / len) * PLAYER.speed * dt;
      const ny = player.y + (my / len) * PLAYER.speed * dt;
      player.x = clamp(nx, 30, WORLD.width - 30);
      player.y = clamp(ny, 30, WORLD.height - 30);
      const hit = solidAt(player.x, player.y);
      if (hit) {
        const a = Math.atan2(player.y - hit.y, player.x - hit.x);
        const rad = (hit.kind === KIND_TREE ? 20 : hit.kind === KIND_ROCK ? 24 : hit.kind === KIND_BUSH ? 16 : hit.kind === BUILD_SHELTER ? 46 : 26) + PLAYER.radius - 6;
        player.x = hit.x + Math.cos(a) * rad;
        player.y = hit.y + Math.sin(a) * rad;
      }
      player.facing = Math.atan2(my, mx);
    }
    if (input.aimX !== undefined && input.aimY !== undefined && !player.moving) {
      player.facing = Math.atan2(input.aimY - player.y, input.aimX - player.x);
    }
    if (player.swing > 0) player.swing = Math.max(0, player.swing - dt);
    if (player.attackCd > 0) player.attackCd = Math.max(0, player.attackCd - dt);
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);

    if (input.interact) events |= interactAt(input.aimX ?? player.x + Math.cos(player.facing) * 60, input.aimY ?? player.y + Math.sin(player.facing) * 60);
    if (input.build) events |= tryBuild(input.build);
    if (input.eat) events |= eat();

    // Wolves: spawn after dark, hunt the survivor, fear the fire, die on traps.
    if (!harmless && isNight()) {
      state.wolfTimer -= dt;
      if (state.wolfTimer <= 0) {
        state.wolfTimer = WOLF.spawnInterval;
        spawnWolfNearPlayer();
      }
    }
    for (let i = wolves.length - 1; i >= 0; i -= 1) {
      const w = wolves[i];
      if (w.dead) { wolves.splice(i, 1); continue; }
      if (w.flash > 0) w.flash = Math.max(0, w.flash - dt);
      if (w.attackCd > 0) w.attackCd = Math.max(0, w.attackCd - dt);
      const a = Math.atan2(player.y - w.y, player.x - w.x);
      let vx = Math.cos(a);
      let vy = Math.sin(a);
      // A lit campfire pushes wolves back: they circle it instead of charging through.
      for (const b of builds) {
        if (b.kind !== BUILD_CAMPFIRE) continue;
        const d = dist(w.x, w.y, b.x, b.y);
        if (d < 130) {
          const push = (130 - d) / 130;
          vx += ((w.x - b.x) / (d || 1)) * push * 1.6;
          vy += ((w.y - b.y) / (d || 1)) * push * 1.6;
        }
      }
      const len = Math.hypot(vx, vy) || 1;
      w.x = clamp(w.x + (vx / len) * w.speed * dt, 30, WORLD.width - 30);
      w.y = clamp(w.y + (vy / len) * w.speed * dt, 30, WORLD.height - 30);
      // Spike traps.
      for (let j = builds.length - 1; j >= 0; j -= 1) {
        const b = builds[j];
        if (b.kind !== BUILD_TRAP) continue;
        if (dist(w.x, w.y, b.x, b.y) < 34) {
          builds.splice(j, 1);
          w.hp -= 3;
          burst(b.x, b.y, '#8a6a42', 12, 120);
          popup(b.x, b.y - 24, 'Trap springs!', '#ffe9a8');
          if (w.hp <= 0) {
            w.dead = true;
            inv.meat += WOLF.meatDrop;
            state.wolvesSlain += 1;
            popup(w.x, w.y - 26, `Wolf down! +${WOLF.meatDrop} Meat`, '#ffb3a0');
            events |= EVENT_WOLF_DIED;
          }
          break;
        }
      }
      // Bite.
      if (!harmless && w.attackCd === 0 && dist(w.x, w.y, player.x, player.y) < WOLF.radius + PLAYER.radius + 4) {
        w.attackCd = WOLF.attackCooldown;
        if (player.invulnerable === 0) {
          player.hp -= WOLF.damage;
          player.invulnerable = PLAYER.invulnerable;
          burst(player.x, player.y, '#ff5340', 10, 110);
          events |= EVENT_HIT;
        }
      }
    }

    // Berry bushes regrow.
    for (const r of resources) {
      if (r.kind === KIND_BUSH && r.hp <= 0 && r.regrow > 0) {
        r.regrow -= dt;
        if (r.regrow <= 0) { r.hp = r.maxHp; }
      }
    }
    // Campfire embers.
    for (const b of builds) {
      if (b.kind === BUILD_CAMPFIRE && random() < 0.5) embers(b.x, b.y - 6);
    }
    // Weather: rain comes and goes.
    if (state.rain > 0) {
      state.rain -= dt;
      if (state.rain <= 0) state.rainTimer = 45 + random() * 40;
    } else {
      state.rainTimer -= dt;
      if (state.rainTimer <= 0) {
        state.rain = 14 + random() * 10;
        toast('Rain sweeps in over the isle.');
      }
    }
    for (const c of clouds) {
      c.x += c.speed * dt;
      if (c.x - c.s > WORLD.width) c.x = -c.s;
    }
    // Particles and popups.
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = popups.length - 1; i >= 0; i -= 1) {
      const p = popups[i];
      p.life -= dt;
      p.y -= 34 * dt;
      if (p.life <= 0) popups.splice(i, 1);
    }
    for (let i = toasts.length - 1; i >= 0; i -= 1) {
      toasts[i].life -= dt;
      if (toasts[i].life <= 0) toasts.splice(i, 1);
    }

    if (!harmless && player.hp <= 0) {
      player.hp = 0;
      state.over = true;
      events |= EVENT_OVER;
    }
    return events;
  }

  reset();
  return {
    state, reset, step, interactAt, tryBuild, eat,
    brightness, isNight,
    /** Staging helpers for the screenshot scenes (and only those). */
    teleport(x, y) { player.x = clamp(x, 30, WORLD.width - 30); player.y = clamp(y, 30, WORLD.height - 30); },
    setTime(t) { state.time = t; },
    setDay(n) { state.day = n; },
    give(kind, n) { if (kind in inv) inv[kind] += n; },
    setVitals(hp, hunger) { player.hp = hp; player.hunger = hunger; },
    spawnWolfAt,
    nearestResource(kind) {
      let best = null;
      let bestD = Infinity;
      for (const r of resources) {
        if (kind && r.kind !== kind) continue;
        if (r.hp <= 0) continue;
        const d = dist(player.x, player.y, r.x, r.y);
        if (d < bestD) { best = r; bestD = d; }
      }
      return best;
    },
  };
}
