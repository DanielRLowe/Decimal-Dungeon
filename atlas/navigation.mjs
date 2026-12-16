import { wrapX, shortestX } from './projections.mjs';

// Follow the shorter arc across the Pacific. Ease at both ends, and pull
// back on long hops to keep part of the previous country in view.
export function cameraTrip(start, end, minScale, time) {
  const dx = shortestX(end.x - start.x),
    dy = end.y - start.y;
  const angle = Math.atan2(Math.sin(end.az - start.az), Math.cos(end.az - start.az));
  const distance = Math.hypot(dx, dy) * Math.min(start.scale, end.scale);
  const logZoom = Math.log(end.scale / start.scale);
  const weight = Math.min(
    1,
    distance / 730 + Math.abs(logZoom) * 0.42 + Math.abs(angle) * 0.41 + Math.abs(end.tilt - start.tilt),
  );
  if (weight < 0.06) return null;
  const duration = 230 + weight * 245;
  const pull = Math.min(1.65, Math.max(0, Math.log(Math.max(distance, 1) / 520)));
  const pose = ({ x, y, az, tilt, scale }) => ({ x, y, az, tilt, scale });
  return {
    until: time + duration,
    target: pose(end),
    at(now) {
      if (now <= time) return pose(start);
      if (now >= time + duration) return pose(end);
      const t = (now - time) / duration;
      const k = t * t * (3 - 2 * t);
      return {
        x: wrapX(start.x + dx * k),
        y: start.y + dy * k,
        az: start.az + angle * k,
        tilt: start.tilt + (end.tilt - start.tilt) * k,
        scale: Math.max(minScale, start.scale * Math.exp(logZoom * k - pull * 4 * k * (1 - k))),
      };
    },
  };
}
// Only capture gestures over the map itself. A scroll over a list must still
// scroll the list, and the browser's keyboard zoom shortcuts stay available.
export const defaultControl = () => (/Mac|iPhone|iPad/.test(navigator.platform) ? 'trackpad' : 'mouse');

export function bindNavigation(surface, { mode, pan, zoom, turn, start }) {
  let pinching = false,
    scale = 1,
    angle = 0,
    turning = false;
  const point = (e) => {
    const box = surface.getBoundingClientRect();
    const x = e.clientX - box.left,
      y = e.clientY - box.top;
    return x >= 0 && y >= 0 && x <= box.width && y <= box.height ? [x, y] : [box.width / 2, box.height / 2];
  };
  const on = (name, fn) =>
    surface.addEventListener(
      name,
      (e) => {
        e.preventDefault();
        fn(e);
      },
      { passive: false },
    );

  // Use the OS's momentum, including diagonal swipes. The gesture's axis
  // can change mid-flight, so never infer zoom from the direction of motion.
  on('wheel', (e) => {
    if (pinching || e.metaKey) return;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? surface.clientHeight : 1;
    const dx = e.deltaX * unit,
      dy = e.deltaY * unit;
    if (!Number.isFinite(dx + dy)) return;
    start?.();
    if (e.ctrlKey || e.altKey || (mode() === 'mouse' && !dx)) {
      const step = -dy * (e.ctrlKey ? 0.011 : 0.0028);
      zoom(Math.exp(Math.max(-1, Math.min(1, step))), ...point(e));
    } else if (e.shiftKey && turn) {
      turn(dx * 0.005, dy * 0.003, ...point(e));
    } else pan(dx, dy);
  });
  // WebKit reports cumulative scale and rotation (degrees). A small dead
  // zone keeps an ordinary pinch north-up even if the fingers drift.
  on('gesturestart', (e) => {
    pinching = true;
    turning = false;
    scale = e.scale > 0 ? e.scale : 1;
    angle = e.rotation || 0;
    start?.();
  });
  on('gesturechange', (e) => {
    start?.();
    pinching = true;
    const anchor = point(e);
    if (e.scale > 0 && Number.isFinite(e.scale)) {
      zoom(e.scale / scale, ...anchor);
      scale = e.scale;
    }
    if (turn && Number.isFinite(e.rotation)) {
      const delta = ((e.rotation - angle + 540) % 360) - 180;
      if (!turning && Math.abs(delta) > 6) {
        turning = true;
        angle = e.rotation - delta + Math.sign(delta) * 6;
      }
      if (turning) {
        turn(((((e.rotation - angle + 540) % 360) - 180) * Math.PI) / 180, 0, ...anchor);
        angle = e.rotation;
      }
    }
  });
  on('gestureend', () => {
    pinching = false;
  });
  // Some WebKit versions end a pinch outside the originating canvas.
  surface.addEventListener('pointerdown', () => {
    pinching = false;
  });
  surface.addEventListener('pointerleave', () => {
    pinching = false;
  });
}

// Fit the smallest wrapped arc. Countries on opposite sides of the date
// line should appear next to one another, even when framing a long border.
export function extent(points) {
  const xs = points.map(([x]) => x).sort((a, b) => a - b);
  const ys = points.map(([, y]) => y);
  let gap = -1,
    left = xs[0];
  for (let i = 0; i < xs.length; i++) {
    const next = xs[i + 1] ?? xs[0] + 1000;
    if (next - xs[i] > gap) {
      gap = next - xs[i];
      left = next % 1000;
    }
  }
  const top = Math.min(...ys),
    bottom = Math.max(...ys);
  return { x: (left + (1000 - gap) / 2) % 1000, y: (top + bottom) / 2, w: 1000 - gap, h: bottom - top };
}
