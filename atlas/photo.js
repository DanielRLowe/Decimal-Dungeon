import { bindNavigation } from './navigation.mjs';

const limit = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const cleanLens = () => ({ yaw: 0, rise: 0, zoom: 1, x: 0, y: 0 });

// Camera inspection only touches the film clock and its temporary lens.
// A saved frame is read directly after rendering, so the normal WebGL
// surface never needs preserveDrawingBuffer or a second, hidden renderer.
export function photoTools(modal, control, config, pause, day) {
  const surface = modal.querySelector('.film-screen');
  const button = (k) => modal.querySelector('[data-film="' + k + '"]');
  const tip = modal.querySelector('.photo-tip');
  const hints = () =>
    config().controls === 'trackpad'
      ? 'Drag to turn · Pinch to zoom · Shift-drag to move'
      : 'Drag to turn · Scroll to zoom · Shift-drag to move';
  let drag = null;
  const adjust = (dx, dy, pan = false) => {
    const lens = control.lens;
    if (!lens) return;
    if (pan) {
      const scale = 8 / (lens.zoom * surface.clientHeight);
      lens.x = limit(lens.x - dx * scale, -4.2, 4.2);
      lens.y = limit(lens.y + dy * scale, -1.8, 2.7);
    } else {
      lens.yaw = limit(lens.yaw - dx * 0.004, -1.01, 1.01);
      lens.rise = limit(lens.rise + dy * 0.018, -3, 6.5);
    }
    control.dirty = true;
  };
  const zoom = (factor) => {
    if (!control.lens) return;
    control.lens.zoom = limit(control.lens.zoom * factor, 0.81, 2.8);
    control.dirty = true;
  };
  bindNavigation(surface, {
    mode: () => config().controls,
    pan: (x, y) => adjust(-x, -y),
    turn: (angle, tilt) => adjust(-angle * 225, tilt * 235),
    zoom,
  });
  surface.onpointerdown = (e) => {
    if (!control.lens || e.button !== 0) return;
    surface.setPointerCapture(e.pointerId);
    drag = e;
  };
  surface.onpointermove = (e) => {
    if (!drag || drag.pointerId !== e.pointerId) return;
    adjust(e.clientX - drag.clientX, e.clientY - drag.clientY, e.shiftKey);
    drag = e;
  };
  surface.onlostpointercapture = () => {
    drag = null;
  };
  surface.onkeydown = (e) => {
    if (!control.lens) return;
    const moves = { ArrowLeft: [-26, 0], ArrowRight: [26, 0], ArrowUp: [0, -26], ArrowDown: [0, 26] };
    const move = moves[e.key];
    if (move) adjust(...move, e.shiftKey);
    else if (e.key === '=' || e.key === '+') zoom(1.12);
    else if (e.key === '-') zoom(1 / 1.12);
    else return;
    e.preventDefault();
  };
  function reset() {
    control.lens = cleanLens();
    control.dirty = true;
    tip.textContent = hints();
  }
  function open() {
    pause();
    reset();
    modal.classList.add('photo');
    surface.tabIndex = 0;
    surface.setAttribute('aria-label', hints() + '. Arrow keys turn the camera. Plus and minus change zoom.');
    surface.focus({ preventScroll: true });
  }
  function close() {
    modal.classList.remove('photo');
    control.lens = null;
    control.dirty = true;
    surface.removeAttribute('tabindex');
    surface.removeAttribute('aria-label');
    button('photo').focus({ preventScroll: true });
  }
  function save() {
    if (!control.lens || control.snapshot) return;
    if (!surface.querySelector('canvas')) {
      tip.textContent = 'The 3D view is unavailable.';
      return;
    }
    tip.textContent = 'Preparing picture…';
    control.dirty = true;
    control.snapshot = (blob) => {
      if (!blob) {
        tip.textContent = 'Could not save the picture. Try again.';
        return;
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Atlas-Command-Day-' + day + '.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      tip.textContent = 'Picture ready · Check Downloads';
    };
  }
  modal.addEventListener('cancel', (e) => {
    if (control.lens) {
      e.preventDefault();
      close();
    }
  });
  return { photo: open, reset, back: close, snapshot: save };
}
