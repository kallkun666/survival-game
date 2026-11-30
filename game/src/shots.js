// The screenshot scenes behind ?shot=start|gather|build|night. Each one plays the real rules
// forward from a fresh island for a fixed number of steps, steered through the same actions a
// player uses (walk, chop, build, spawn), so every frame is what a short game really looks like
// and the same seed always gives the same frame.
import { STEP } from './config.js';
import { BUILD_CAMPFIRE, BUILD_SHELTER, BUILD_TRAP, KIND_BUSH, KIND_TREE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = STEP;

/** Run `seconds` of the world with no input (the title screen's backdrop). */
function idle(world, seconds) {
  for (let i = 0; i < seconds / SAMPLE; i += 1) world.step(SAMPLE, { mx: 0, my: 0 }, true);
}

/** A spot near (cx, cy) with no tree, rock or bush within 70px and no build within 110px. */
function clearSpot(world, cx, cy, dist) {
  const st = world.state;
  for (let ring = 0; ring < 6; ring += 1) {
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2 + ring * 0.4;
      const x = cx + Math.cos(a) * (dist + ring * 45);
      const y = cy + Math.sin(a) * (dist + ring * 45);
      let ok = true;
      for (const r of st.resources) {
        if (r.hp > 0 && Math.hypot(r.x - x, r.y - y) < 75) { ok = false; break; }
      }
      if (!ok) continue;
      for (const b of st.builds) {
        if (Math.hypot(b.x - x, b.y - y) < 115) { ok = false; break; }
      }
      if (ok) return { x, y };
    }
  }
  return { x: cx + dist, y: cy };
}

/** Walk the survivor next to `target`, then swing at it until it is spent. */
function workAt(world, target, swings) {
  const p = world.state.player;
  const a = Math.atan2(target.y - p.y, target.x - p.x);
  world.teleport(target.x - Math.cos(a) * 62, target.y - Math.sin(a) * 62);
  for (let s = 0; s < swings; s += 1) {
    world.interactAt(target.x, target.y);
    for (let i = 0; i < 0.45 / SAMPLE; i += 1) world.step(SAMPLE, { mx: 0, my: 0 }, false);
  }
}

/**
 * Set `world` to the named scene (start, gather, build or night; any other name is start) and
 * return the screen to draw over it and the best survival to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'gather') {
    // Mid-morning: fell a tree, smash a rock, pick a bush — wood, stone and berries in the bag.
    world.setTime(0.22);
    const tree = world.nearestResource(KIND_TREE);
    if (tree) workAt(world, tree, 3);
    const rock = world.nearestResource('rock');
    if (rock) workAt(world, rock, 2);
    const bush = world.nearestResource(KIND_BUSH);
    if (bush) workAt(world, bush, 1);
    idle(world, 0.4);
    return { screen: SCREEN_PLAY, best: 2 };
  }
  if (name === 'build') {
    // Late afternoon: a campfire, a shelter and a spike trap stand by the survivor, the bag full.
    world.setTime(0.48);
    world.give('wood', 24);
    world.give('stone', 14);
    world.give('berry', 6);
    world.give('meat', 2);
    const p = world.state.player;
    const fire = clearSpot(world, p.x, p.y, 110);
    world.tryBuild(BUILD_CAMPFIRE, fire.x, fire.y);
    const tent = clearSpot(world, p.x, p.y, 170);
    world.tryBuild(BUILD_SHELTER, tent.x, tent.y);
    const trap = clearSpot(world, p.x, p.y, 150);
    world.tryBuild(BUILD_TRAP, trap.x, trap.y);
    world.teleport(p.x + 30, p.y + 90);
    idle(world, 1.2);
    return { screen: SCREEN_PLAY, best: 3 };
  }
  if (name === 'night') {
    // Deep night: three shadow wolves close in on the survivor by the campfire's light.
    world.setTime(0.74);
    world.setDay(2);
    world.give('wood', 12);
    world.give('stone', 8);
    world.give('berry', 4);
    world.give('meat', 2);
    world.setVitals(78, 64);
    const p = world.state.player;
    world.tryBuild(BUILD_CAMPFIRE, p.x + 70, p.y + 30);
    world.spawnWolfAt(p.x + 190, p.y - 120);
    world.spawnWolfAt(p.x - 210, p.y + 60);
    world.spawnWolfAt(p.x + 60, p.y + 220);
    world.state.wolvesSlain = 1;
    const wolf = world.state.wolves[0];
    if (wolf) {
      world.interactAt(wolf.x, wolf.y);
      for (let i = 0; i < 0.5 / SAMPLE; i += 1) world.step(SAMPLE, { mx: 0, my: 0 }, false);
    }
    return { screen: SCREEN_PLAY, best: 2 };
  }
  // start: the title over a living island at first light.
  world.setTime(0.1);
  idle(world, 5);
  return { screen: SCREEN_TITLE, best: 2 };
}

export { SCREEN_OVER };
