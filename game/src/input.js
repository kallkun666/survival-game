// Keyboard and pointer input. Held keys give a steering direction and the mouse aim; one-shot
// presses (start, pause, build, eat, mute) are queued as bit flags and taken once by the loop,
// so a press between two frames is never lost and never counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_EAT = 4;
export const ACTION_BUILD_CAMPFIRE = 8;
export const ACTION_BUILD_SHELTER = 16;
export const ACTION_BUILD_TRAP = 32;
export const ACTION_MUTE = 64;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(target) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let actions = 0;
  let mouseDown = false;
  const mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };

  function onKeyDown(event) {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (CONFIRM.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (event.code === 'KeyF') { if (!event.repeat) actions |= ACTION_EAT; }
    else if (event.code === 'Digit1') { if (!event.repeat) actions |= ACTION_BUILD_CAMPFIRE; }
    else if (event.code === 'Digit2') { if (!event.repeat) actions |= ACTION_BUILD_SHELTER; }
    else if (event.code === 'Digit3') { if (!event.repeat) actions |= ACTION_BUILD_TRAP; }
    else if (event.code === 'KeyM') { if (!event.repeat) actions |= ACTION_MUTE; }
    else return;
    event.preventDefault();
  }

  function onKeyUp(event) {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  }

  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', () => {
    up = false; down = false; left = false; right = false; mouseDown = false;
  });
  target.addEventListener('pointermove', (event) => {
    mouse.x = event.clientX;
    mouse.y = event.clientY;
  });
  target.addEventListener('pointerdown', (event) => {
    mouse.x = event.clientX;
    mouse.y = event.clientY;
    mouseDown = true;
    actions |= ACTION_CONFIRM;
  });
  target.addEventListener('pointerup', () => { mouseDown = false; });
  target.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** Steering direction, -1/0/1 on each axis. */
    move() {
      return { x: (right ? 1 : 0) - (left ? 1 : 0), y: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    /** Is the mouse (or a touch) held down right now? Holding it keeps swinging. */
    held() { return mouseDown; },
    mouse() { return mouse; },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
