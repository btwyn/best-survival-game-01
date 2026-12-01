// Keyboard and pointer input. Held keys steer; one-shot presses (gather, craft, pause, roll,
// use-item) are queued as flags and taken once by the loop, so a press between two frames is
// never lost and never counted twice.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_GATHER = 4;
export const ACTION_CRAFT = 8;
export const ACTION_BAIT = 16;
export const ACTION_ROLL = 32;
export const ACTION_MUTE = 64;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const SNEAK = new Set(['KeyC', 'ControlLeft', 'ControlRight']);

export function createInput(target) {
  const held = { up: false, down: false, left: false, right: false, sprint: false, sneak: false };
  let actions = 0;
  let useSlot = 0;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (SPRINT.has(event.code)) held.sprint = true;
    else if (SNEAK.has(event.code)) held.sneak = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) {
        actions |= ACTION_CONFIRM;
        if (event.code === 'Space') actions |= ACTION_ROLL; // Space confirms on menus, rolls in play.
      }
    }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (event.code === 'KeyE') { if (!event.repeat) actions |= ACTION_GATHER; }
    else if (event.code === 'KeyQ') { if (!event.repeat) actions |= ACTION_CRAFT; }
    else if (event.code === 'KeyF') { if (!event.repeat) actions |= ACTION_BAIT; }
    else if (event.code === 'KeyM') { if (!event.repeat) actions |= ACTION_MUTE; }
    else if (event.code === 'Digit1') useSlot = 1;
    else if (event.code === 'Digit2') useSlot = 2;
    else if (event.code === 'Digit3') useSlot = 3;
    else if (event.code === 'Digit4') useSlot = 4;
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
    else if (SPRINT.has(event.code)) held.sprint = false;
    else if (SNEAK.has(event.code)) held.sneak = false;
  });
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = held.sprint = held.sneak = false;
  });
  target.addEventListener('pointerdown', () => { actions |= ACTION_CONFIRM; });

  return {
    /** Movement vector + mode flags, read every step. */
    move() {
      return {
        mx: (held.right ? 1 : 0) - (held.left ? 1 : 0),
        my: (held.down ? 1 : 0) - (held.up ? 1 : 0),
        sprint: held.sprint, sneak: held.sneak,
        roll: false,
      };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** A 1-4 item key pressed since the last call (0 when none). */
    takeUseSlot() {
      const slot = useSlot;
      useSlot = 0;
      return slot;
    },
  };
}
