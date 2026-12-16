// Illustrations are baked once into a high-DPI canvas for each new course.
const tau = Math.PI * 2;

export function disc(ctx, x, y, size, fill) {
  ctx.beginPath();
  ctx.arc(x, y, size, 0, tau);
  ctx.fillStyle = fill;
  ctx.fill();
}
export function polygon(ctx, points, color) {
  ctx.beginPath();
  for (let j = 0; j < points.length; j += 2) ctx.lineTo(points[j], points[j + 1]);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}
function oval(ctx, x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, tau);
  ctx.fillStyle = color;
  ctx.fill();
}
function glow(ctx, x, y, radius, color) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, color.slice(0, 7) + '00');
  disc(ctx, x, y, radius, light);
}
function cove(ctx) {
  for (let i = 0; i < 6; i++)
    polygon(ctx, [i * 100, 0, i * 100 + 35, 0, i * 100 - 132, 410, i * 100 - 226, 410], '#83f7f50b');
  for (let i = 0; i < 15; i++) {
    const x = (i * 43) % 450,
      y = 258 + ((i * 59) % 112);
    const size = 4 + (i % 3) * 2;
    oval(ctx, x, y, size * 1.6, size * 0.75, '#0a345d66');
    polygon(ctx, [x - size, y, x - 2.4 * size, y - size, x - 2.4 * size, y + size], '#0a345d66');
    disc(ctx, x + size, y - 1, 1, '#ccffffab');
  }
  for (let i = 0; i < 17; i++) {
    const x = (i * 73) % 450;
    oval(ctx, x, 420, 46, 18 + (i % 4) * 7, '#164467');
    ctx.strokeStyle = i % 2 ? '#c96c68' : '#16736e';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, 418);
    ctx.lineTo(x, 370 + (i % 4) * 5);
    for (const s of [-1, 1]) {
      ctx.moveTo(x, 399 + s * 4);
      ctx.quadraticCurveTo(x + 14 * s, 402 + s * 4, x + 11 * s, 384 + s * 4);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 22; i++) {
    const x = ((i * 93) % 410) + 20,
      y = 65 + ((i * 41) % 332),
      r = 3 + (i % 4);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, tau);
    ctx.strokeStyle = '#80e6eb4d';
    ctx.lineWidth = 1;
    ctx.stroke();
    disc(ctx, x - r / 2, y - r / 2, r / 4, '#ffffff88');
  }
}
function peaks(ctx) {
  for (let i = 0; i < 5; i++) {
    const x = -12 + i * 119,
      y = 276 + ((i * 93) % 73);
    polygon(ctx, [x - 128, 419, x - 37, y + 51, x, y, x + 128, 419], '#183369');
    polygon(ctx, [x, y, x + 128, 419, x + 15, 419, x - 11, y + 76, x + 15, y + 57], '#33638e');
    polygon(
      ctx,
      [
        x - 37,
        y + 51,
        x,
        y,
        x + 51,
        y + 55,
        x + 11,
        y + 30,
        x + 18,
        y + 64,
        x - 11,
        y + 36,
        x - 29,
        y + 57,
        x - 16,
        y + 30,
      ],
      '#bbdfefbe',
    );
  }
  for (let i = 0; i < 34; i++) {
    const x = 14 * i;
    const y = 350 + ((i * 19) % 45);
    for (let j = 0; j < 3; j++) {
      const r = 7 + j * 4;
      polygon(ctx, [x, y + j * 11, x - r, y + j * 11 + 26, x + r, y + j * 11 + 26], '#0a2544');
    }
  }
  oval(ctx, 144, 426, 212, 24, '#5798bf');
  oval(ctx, 374, 425, 170, 29, '#97c9dd');
}
function rings(ctx) {
  glow(ctx, 330, 134, 153, '#a572db86');
  ctx.save();
  ctx.translate(330, 134);
  ctx.rotate(-0.38);
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#bea7ed8f';
  function ring(start, end) {
    ctx.beginPath();
    ctx.ellipse(0, 0, 108, 21, 0, start, end);
    ctx.stroke();
  }
  ring(Math.PI, tau);
  const planet = ctx.createRadialGradient(10, -37, 5, -2, 0, 60);
  planet.addColorStop(0, '#ab85c6');
  planet.addColorStop(0.6, '#7156a3');
  planet.addColorStop(0.95, '#2f2763');
  planet.addColorStop(1, '#7378c2');
  disc(ctx, 0, 0, 61, planet);
  ring(0, Math.PI);
  ctx.restore();
  oval(ctx, 103, 469, 399, 134, '#d1bdff7a');
  oval(ctx, 103, 471, 399, 132, '#4f4a92');
  for (let i = 0; i < 13; i++) {
    const x = (i * 81 + 15) % 450,
      y = 355 + (x - 103) ** 2 / 2160 + ((i * 7) % 28);
    oval(ctx, x, y, 10 + (i % 6) * 5, 3 + (i % 6), '#9980c1');
    oval(ctx, x, y - 2, 10 + (i % 6) * 5, 3 + (i % 6), '#2b2759');
  }
}
function mesa(ctx) {
  glow(ctx, 206, 342, 150, '#ffcf7899');
  disc(ctx, 206, 342, 56, '#ffd898b3');
  for (let i = 0; i < 14; i++) {
    const x = i * 37 - 12,
      y = 289 + ((i * 53) % 93);
    polygon(ctx, [x - 51, 417, x - 19, y + 49, x - 11, y, x + 9, y, x + 14, y + 52, x + 46, 417], '#7a2a46');
    polygon(
      ctx,
      [x + 9, y, x + 14, y + 52, x + 46, 417, x + 20, 417, x + 7, y + 57, x - 2, y + 35],
      '#ad4551',
    );
  }
  oval(ctx, 115, 432, 398, 53, '#401f3b');
  for (const x of [52, 129, 384]) {
    const y = x === 129 ? 357 : 317;
    ctx.strokeStyle = '#281637';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, 416);
    ctx.lineTo(x, y);
    for (const s of [-1, 1]) {
      ctx.moveTo(x, y + 48 + s * 7);
      ctx.quadraticCurveTo(x + s * 18, y + 48 + s * 7, x + 18 * s, y + 39 + s * 7);
      ctx.lineTo(x + 18 * s, y + 22 + s * 7);
    }
    ctx.stroke();
  }
}
function keep(ctx) {
  for (let i = 0; i < 9; i++) {
    const x = 24 + i * 50,
      y = 325 + ((i * 31) % 65) - (i === 4 ? 69 : 0);
    ctx.fillStyle = '#362548';
    ctx.fillRect(x - 21, y, 42, 424 - y);
    ctx.fillRect(x - 1, y - 73, 2, 44);
    polygon(ctx, [x, y - 73, x + 24, y - 67, x, y - 61], '#e97074');
    polygon(ctx, [x - 26, y, x, y - 53, x + 26, y], '#603353');
    polygon(ctx, [x - 26, y, x, y - 53, x - 6, y], '#b54c6e');
    ctx.fillStyle = '#ffdb99ad';
    for (let j = y + 11; j < 415; j += 22)
      for (const s of [-1, 1]) {
        ctx.fillRect(x + s * 8 - 2, j, 4, 10);
        disc(ctx, x + s * 8, j, 2, '#ffdb99ad');
      }
  }
  ctx.fillStyle = '#241835';
  ctx.fillRect(0, 389, 450, 29);
  for (let x = 0; x < 450; x += 19) ctx.fillRect(x, 381, 11, 10);
}
function pond(ctx) {
  for (let i = 0; i < 10; i++) oval(ctx, i * 53 - 11, 386, 74, 26 + ((i * 11) % 40), '#0e3044');
  ctx.fillStyle = '#165368';
  ctx.fillRect(0, 372, 450, 45);
  for (let i = 0; i < 40; i++) oval(ctx, (i * 67) % 450, 378 + ((i * 7) % 39), 5 + (i % 8), 1, '#f4e6a773');
  for (const x of [53, 195, 309, 422]) {
    const y = 393 + (x % 18);
    glow(ctx, x, y - 14, 59, '#ed7da88c');
    oval(ctx, x, y, 44, 8, '#53ad85');
    ctx.save();
    ctx.translate(x, y);
    for (let j = -3; j <= 3; j++) {
      ctx.save();
      ctx.rotate(j * 0.42);
      polygon(ctx, [-2, 0, -8, -15, 0, -36 + Math.abs(j) * 4, 8, -15, 2, 0], j % 2 ? '#eb91b2' : '#ffb8cd');
      ctx.restore();
    }
    disc(ctx, 0, -5, 6, '#ffdb86');
    ctx.restore();
  }
}
function mill(ctx) {
  oval(ctx, 360, 476, 329, 154, '#355c50');
  oval(ctx, 133, 459, 359, 107, '#284843');
  for (const [x, y, r] of [
    [126, 310, 57],
    [344, 291, 43],
    [402, 322, 30],
  ]) {
    polygon(
      ctx,
      [x - r * 0.38, y + r * 1.5, x - r * 0.2, y, x + r * 0.2, y, x + r * 0.38, y + r * 1.5],
      '#f9d5a7',
    );
    polygon(ctx, [x - r * 0.32, y, x, y - r * 0.44, x + r * 0.32, y], '#963752');
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(x);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(tau / 4);
      polygon(ctx, [0, 0, 0, -r, r * 0.24, -r, r * 0.17, -r * 0.33], '#ac674d');
      polygon(ctx, [0, -r * 0.24, 0, -r, r * 0.15, -r], '#ffe9b9');
    }
    disc(ctx, 0, 0, r * 0.1, '#723751');
    ctx.restore();
  }
  oval(ctx, 220, 495, 413, 111, '#184138');
  for (let i = 0; i < 60; i++)
    disc(ctx, (i * 41) % 450, 390 + ((i * 13) % 30), (i % 3) + 1, i % 2 ? '#f0aa68' : '#e17288');
}
function fair(ctx) {
  for (const x of [77, 365]) {
    ctx.save();
    ctx.translate(x, 380);
    ctx.scale(x === 77 ? 0.75 : 1, x === 77 ? 0.75 : 1);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#37285594';
    ctx.beginPath();
    ctx.arc(0, 0, 72, 0, tau);
    ctx.stroke();
    for (let i = 0; i < 12; i++) {
      ctx.rotate(tau / 12);
      ctx.fillStyle = '#422d5b94';
      ctx.fillRect(-1, -72, 2, 72);
      disc(ctx, 0, -72, 6, '#432b59bf');
      disc(ctx, 0, -72, 2.5, '#ffd891bb');
    }
    ctx.restore();
  }
  for (let i = 0; i < 9; i++) {
    const x = i * 60 - 14;
    const y = 380 + (i % 3) * 10;
    polygon(ctx, [x, y, x + 50, 425, x - 50, 425], i % 2 ? '#a84666' : '#5d3f74');
    polygon(ctx, [x, y, x + 14, 425, x - 14, 425], '#ffd9975c');
    ctx.fillStyle = '#624665';
    ctx.fillRect(x - 1, y - 20, 2, 20);
    polygon(ctx, [x, y - 22, x + 18, y - 17, x, y - 12], '#f6b766');
  }
}

const scenes = { fair, cove, peaks, rings, mesa, keep, pond, mill };
export function backdrop(ctx, { scene, sky }) {
  const gradient = ctx.createLinearGradient(0, 0, 0, 417);
  sky.forEach((color, i) => gradient.addColorStop([0, 0.48, 0.85, 1][i], color));
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 450, 454);
  if (['peaks', 'keep', 'pond', 'mill'].includes(scene)) {
    const x = scene === 'keep' ? 88 : 318;
    glow(ctx, x, 126, 112, '#ffe9a64f');
    disc(ctx, x, 126, 35, '#fff9d582');
  }
  for (let i = 0; i < 130; i++) {
    const x = (i * 137.31) % 450,
      y = ((i * i * 1.13) % 380) + 30;
    disc(ctx, x, y, i % 4 ? 0.9 : 1.6, '#f1f9ff55');
    if (i % 13 === 2) {
      oval(ctx, x, y, 0.7, 5, '#f1f9ff6a');
      oval(ctx, x, y, 4, 0.7, '#f1f9ff6a');
    }
  }
  ctx.save();
  scenes[scene](ctx);
  ctx.restore();
  const edges = ctx.createRadialGradient(225, 231, 105, 225, 231, 305);
  edges.addColorStop(0, '#0b143000');
  edges.addColorStop(1, '#030c37a8');
  ctx.fillStyle = edges;
  ctx.fillRect(0, 0, 450, 417);
}
