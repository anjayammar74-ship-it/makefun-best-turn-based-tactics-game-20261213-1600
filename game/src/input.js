// Mouse and keyboard translation. The game logic in main.js receives clean
// intents: a tile was clicked/hovered, a button was pressed, a key action fired.

import { BUTTONS, VIEW_W, VIEW_H, pixelToTile } from './render.js';

// Convert a pointer event to logical 1280x720 coordinates, whatever the
// canvas's displayed size (it letterboxes to keep the aspect ratio).
export function logicalPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H);
  const offsetX = (rect.width - VIEW_W * scale) / 2;
  const offsetY = (rect.height - VIEW_H * scale) / 2;
  return {
    x: (event.clientX - rect.left - offsetX) / scale,
    y: (event.clientY - rect.top - offsetY) / scale,
  };
}

export function buttonAt(point) {
  return BUTTONS.find((b) =>
    point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h) || null;
}

const KEY_ACTIONS = {
  Enter: 'confirm', ' ': 'confirm', Escape: 'cancel', Tab: 'next',
  e: 'end', E: 'end', q: 'ability', Q: 'ability',
  d: 'danger', D: 'danger', h: 'help', H: 'help', m: 'mute', M: 'mute',
  ArrowLeft: 'left', a: 'left', A: 'left',
  ArrowRight: 'right', d2: 'right',
  ArrowUp: 'up', w: 'up', W: 'up',
  ArrowDown: 'down', s: 'down', S: 'down',
};
// 'd' is both WASD-right and the danger toggle; danger wins (arrows still move).
KEY_ACTIONS.ArrowRight = 'right';

export function attachInput(canvas, handlers) {
  canvas.addEventListener('pointermove', (event) => {
    const point = logicalPoint(canvas, event);
    handlers.onHover(pixelToTile(point.x, point.y), point);
  });
  canvas.addEventListener('pointerdown', (event) => {
    const point = logicalPoint(canvas, event);
    const button = buttonAt(point);
    if (button) handlers.onButton(button.id);
    else handlers.onClick(pixelToTile(point.x, point.y), point);
  });
  window.addEventListener('keydown', (event) => {
    const action = KEY_ACTIONS[event.key];
    if (!action) return;
    if (event.key === 'Tab' || event.key === ' ' || event.key.startsWith('Arrow')) {
      event.preventDefault();
    }
    handlers.onKey(action);
  });
}
