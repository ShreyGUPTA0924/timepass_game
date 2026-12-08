// Keyboard, gamepad and touch controls merged into { throttle, brake, steer, handbrake, back, trick }.
const KEYS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'brake', KeyS: 'brake',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Space: 'use',
  ShiftLeft: 'handbrake', ShiftRight: 'handbrake', KeyX: 'handbrake',
  KeyF: 'trick', KeyC: 'trick',
  KeyQ: 'back',
  KeyE: 'swap', Tab: 'swap',
};

export const isTouch = matchMedia('(pointer: coarse)').matches;

export function createInput(onKey) {
  const held = new Set();
  const actions = { up: 0, brake: 0, left: 0, right: 0, use: 0, handbrake: 0, back: 0, swap: 0, trick: 0 };
  let useWaiting = false;
  let padUse = false;
  let swapWaiting = false;
  let padSwap = false;
  let touchAutoAccel = true;

  const set = (source, action, down) => {
    if (down === held.has(source)) return;
    if (down) held.add(source);
    else held.delete(source);
    actions[action] += down ? 1 : -1;
    if (down && action === 'use') useWaiting = true;
    if (down && action === 'swap') swapWaiting = true;
  };
  const releaseAll = () => {
    held.clear();
    for (const a of Object.keys(actions)) actions[a] = 0;
    for (const b of document.querySelectorAll('#touch .down')) b.classList.remove('down');
  };

  addEventListener('keydown', (e) => {
    if (e.target.closest?.('#tuning, .panel, #start, #join')) {
      if (e.code === 'Escape') onKey(e.code);
      return;
    }
    const action = KEYS[e.code];
    if (action) {
      e.preventDefault();
      if (!e.repeat) set(e.code, action, true);
    } else if (!e.repeat) onKey(e.code);
  });
  addEventListener('keyup', (e) => KEYS[e.code] && set(e.code, KEYS[e.code], false));
  addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', releaseAll);

  for (const button of document.querySelectorAll('#touch [data-key]')) {
    const action = button.dataset.key;
    const change = (down) => (e) => {
      e.preventDefault();
      if (down) button.setPointerCapture(e.pointerId);
      button.classList.toggle('down', down);
      set(`touch-${action}`, action, down);
    };
    button.addEventListener('pointerdown', change(true));
    button.addEventListener('pointerup', change(false));
    button.addEventListener('pointercancel', change(false));
    button.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  return {
    setTouchAutoAccel(v) {
      touchAutoAccel = Boolean(v);
    },
    takeUse() {
      const use = useWaiting;
      useWaiting = false;
      return use;
    },
    holdUse() {
      useWaiting = true;
    },
    takeSwap() {
      const swap = swapWaiting;
      swapWaiting = false;
      return swap;
    },
    holdSwap() {
      swapWaiting = true;
    },
    read() {
      const auto = isTouch && touchAutoAccel && !actions.brake;
      const input = {
        throttle: actions.up || auto ? 1 : 0,
        brake: actions.brake ? 1 : 0,
        steer: (actions.right ? 1 : 0) - (actions.left ? 1 : 0),
        handbrake: actions.handbrake > 0,
        trick: actions.trick > 0,
        back: actions.back > 0,
      };
      const pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard');
      if (pad) {
        const stick = pad.axes[0];
        if (Math.abs(stick) > 0.15) input.steer = stick;
        input.throttle = Math.max(input.throttle, pad.buttons[7].value, pad.buttons[0].value);
        input.brake = Math.max(input.brake, pad.buttons[6].value, pad.buttons[1].value);
        input.handbrake ||= pad.buttons[4].pressed;
        input.trick ||= pad.buttons[3].pressed;
        input.back ||= pad.buttons[10]?.pressed || pad.buttons[11]?.pressed;
        const using = pad.buttons[2].pressed || pad.buttons[5].pressed;
        if (using && !padUse) useWaiting = true;
        padUse = using;
        const swapping = pad.buttons[12]?.pressed || pad.buttons[13]?.pressed;
        if (swapping && !padSwap) swapWaiting = true;
        padSwap = swapping;
      }
      return input;
    },
  };
}
