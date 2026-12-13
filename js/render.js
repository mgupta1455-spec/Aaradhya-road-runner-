// ─────────────────────────────────────────────────────────────
// Procedural graphics: every car, pickup and roadside object is
// drawn with Canvas 2D shapes, so there are no image files needed.
// All sprites are drawn centred on (x, y), facing up the screen.
// ─────────────────────────────────────────────────────────────

export function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function shade(hex, amt) {
  let c = hex.replace('#', '');
  if (c.length === 3) c = c.split('').map((x) => x + x).join('');
  const n = parseInt(c, 16);
  const f = (v) => Math.max(0, Math.min(255, v + amt));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

function bodyPath(ctx, style, hw, hh) {
  ctx.beginPath();
  switch (style) {
    case 'racer':
      ctx.moveTo(-hw * 0.3, -hh);
      ctx.lineTo(hw * 0.3, -hh);
      ctx.lineTo(hw * 0.7, -hh * 0.25);
      ctx.lineTo(hw * 0.8, hh * 0.75);
      ctx.lineTo(hw * 0.7, hh);
      ctx.lineTo(-hw * 0.7, hh);
      ctx.lineTo(-hw * 0.8, hh * 0.75);
      ctx.lineTo(-hw * 0.7, -hh * 0.25);
      ctx.closePath();
      break;
    case 'buggy':
      rr(ctx, -hw * 0.72, -hh * 0.82, hw * 1.44, hh * 1.64, 9);
      break;
    case 'super':
      ctx.moveTo(0, -hh);
      ctx.quadraticCurveTo(hw, -hh * 0.92, hw - 1, -hh * 0.15);
      ctx.lineTo(hw - 1, hh - 6);
      ctx.quadraticCurveTo(hw - 1, hh, hw - 8, hh);
      ctx.lineTo(-hw + 8, hh);
      ctx.quadraticCurveTo(-hw + 1, hh, -hw + 1, hh - 6);
      ctx.lineTo(-hw + 1, -hh * 0.15);
      ctx.quadraticCurveTo(-hw, -hh * 0.92, 0, -hh);
      ctx.closePath();
      break;
    case 'hyper':
      ctx.moveTo(0, -hh);
      ctx.bezierCurveTo(hw * 0.95, -hh * 0.95, hw, -hh * 0.35, hw, hh * 0.2);
      ctx.lineTo(hw * 0.88, hh);
      ctx.lineTo(-hw * 0.88, hh);
      ctx.lineTo(-hw, hh * 0.2);
      ctx.bezierCurveTo(-hw, -hh * 0.35, -hw * 0.95, -hh * 0.95, 0, -hh);
      ctx.closePath();
      break;
    case 'truck':
    case 'van':
      rr(ctx, -hw + 1, -hh, hw * 2 - 2, hh * 2, 6);
      break;
    default: // coupe, sedan, taxi, police
      rr(ctx, -hw + 2, -hh, hw * 2 - 4, hh * 2, 12);
  }
}

function glass(ctx, x1, y1, x2, y2, topW, botW) {
  const g = ctx.createLinearGradient(0, y1, 0, y2);
  g.addColorStop(0, '#9be7ff');
  g.addColorStop(0.35, '#1e293b');
  g.addColorStop(1, '#0f172a');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-topW, y1);
  ctx.lineTo(topW, y1);
  ctx.lineTo(botW, y2);
  ctx.lineTo(-botW, y2);
  ctx.closePath();
  ctx.fill();
}

/**
 * Draw a car. o = { w, h, color, accent, style, angle, night, brake, t, alpha }
 */
export function drawCar(ctx, x, y, o) {
  const { w, h, color, accent = '#ffffff', style = 'coupe', angle = 0, night = false, brake = false, t = 0 } = o;
  const hw = w / 2;
  const hh = h / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;

  // drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  rr(ctx, -hw + 3, -hh + 7, w, h, 10);
  ctx.fill();

  // wheels
  const big = style === 'buggy' || style === 'truck' || style === 'racer';
  const ww = big ? 10 : 7;
  const wh = big ? 20 : 15;
  const wx = hw - ww / 2 + (style === 'buggy' || style === 'racer' ? 3 : 0);
  ctx.fillStyle = '#0b0b10';
  for (const sy of [-1, 1]) {
    for (const sx of [-1, 1]) {
      rr(ctx, sx * wx - ww / 2, sy * hh * 0.6 - wh / 2, ww, wh, 3);
      ctx.fill();
    }
  }
  // spinning tread lines on wheels
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  const tread = (t * 40) % 5;
  for (const sy of [-1, 1]) {
    for (const sx of [-1, 1]) {
      for (let k = -wh / 2 + tread; k < wh / 2; k += 5) {
        ctx.beginPath();
        ctx.moveTo(sx * wx - ww / 2 + 1, sy * hh * 0.6 + k);
        ctx.lineTo(sx * wx + ww / 2 - 1, sy * hh * 0.6 + k);
        ctx.stroke();
      }
    }
  }

  // body
  const g = ctx.createLinearGradient(-hw, 0, hw, 0);
  g.addColorStop(0, shade(color, -70));
  g.addColorStop(0.5, color);
  g.addColorStop(1, shade(color, -70));
  ctx.fillStyle = g;
  bodyPath(ctx, style, hw, hh);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // specular highlight
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  rr(ctx, -hw * 0.5, -hh * 0.9, hw * 0.35, hh * 1.6, 6);
  ctx.fill();

  // style details
  switch (style) {
    case 'racer': {
      ctx.fillStyle = accent;
      rr(ctx, -hw, -hh - 3, w, 6, 2); ctx.fill();            // front wing
      ctx.fillStyle = '#111827';
      rr(ctx, -hw - 1, hh - 5, w + 2, 8, 2); ctx.fill();     // rear wing
      ctx.fillStyle = '#0f172a';
      ctx.beginPath(); ctx.ellipse(0, hh * 0.05, hw * 0.38, hh * 0.25, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(0, hh * 0.08, hw * 0.25, 0, Math.PI * 2); ctx.fill(); // helmet
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-hw * 0.18, hh * 0.0, hw * 0.36, 3);
      break;
    }
    case 'buggy': {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 3;
      rr(ctx, -hw * 0.55, -hh * 0.35, hw * 1.1, hh * 0.8, 5); ctx.stroke(); // roll cage
      ctx.beginPath(); ctx.moveTo(-hw * 0.55, 0); ctx.lineTo(hw * 0.55, 0); ctx.stroke();
      ctx.fillStyle = '#111827';
      rr(ctx, -hw * 0.35, -hh * 0.25, hw * 0.7, hh * 0.5, 4); ctx.fill();    // seats
      ctx.fillStyle = '#6b7280';
      rr(ctx, -hw * 0.4, hh * 0.5, hw * 0.8, hh * 0.25, 3); ctx.fill();     // engine
      break;
    }
    case 'truck': {
      glass(ctx, -hh * 0.62, -hh * 0.62, -hh * 0.42, -hh * 0.42, hw * 0.6, hw * 0.75);
      ctx.fillStyle = shade(color, -25);
      rr(ctx, -hw * 0.75, -hh * 0.42, hw * 1.5, hh * 0.35, 5); ctx.fill();  // cab roof
      ctx.fillStyle = shade(color, -90);
      rr(ctx, -hw * 0.8, 0, hw * 1.6, hh * 0.9, 4); ctx.fill();             // bed
      ctx.strokeStyle = shade(color, -40);
      ctx.lineWidth = 2;
      for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(-hw * 0.8 + k * hw * 0.4, 4); ctx.lineTo(-hw * 0.8 + k * hw * 0.4, hh * 0.85); ctx.stroke(); }
      ctx.fillStyle = accent;
      ctx.fillRect(-hw * 0.6, -hh * 0.48, hw * 1.2, 3);                    // light bar
      break;
    }
    case 'van': {
      glass(ctx, 0, -hh * 0.82, 0, -hh * 0.62, hw * 0.7, hw * 0.8);
      ctx.fillStyle = shade(color, 15);
      rr(ctx, -hw * 0.8, -hh * 0.55, hw * 1.6, hh * 1.4, 5); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 2;
      for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(-hw * 0.6, -hh * 0.3 + k * hh * 0.3); ctx.lineTo(hw * 0.6, -hh * 0.3 + k * hh * 0.3); ctx.stroke(); }
      break;
    }
    default: {
      // windshield, roof, rear window
      glass(ctx, 0, -hh * 0.48, 0, -hh * 0.14, hw * 0.55, hw * 0.75);
      ctx.fillStyle = shade(color, -30);
      rr(ctx, -hw * 0.68, -hh * 0.14, hw * 1.36, hh * 0.56, 7); ctx.fill();
      glass(ctx, 0, hh * 0.42, 0, hh * 0.62, hw * 0.68, hw * 0.5);
      if (style === 'coupe' || style === 'super') {
        ctx.fillStyle = accent;
        ctx.fillRect(-5, -hh + 2, 3, h - 4);
        ctx.fillRect(2, -hh + 2, 3, h - 4);
      }
      if (style === 'hyper') {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.shadowColor = accent;
        ctx.shadowBlur = 8;
        ctx.beginPath(); ctx.moveTo(-hw * 0.85, hh * 0.1); ctx.lineTo(-hw * 0.6, -hh * 0.7); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(hw * 0.85, hh * 0.1); ctx.lineTo(hw * 0.6, -hh * 0.7); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#0f172a';
        rr(ctx, -hw * 0.9, hh - 8, hw * 1.8, 6, 2); ctx.fill(); // diffuser
      }
      if (style === 'taxi') {
        ctx.fillStyle = '#111';
        rr(ctx, -9, 0, 18, 8, 2); ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 6px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('TAXI', 0, 6.5);
        ctx.fillStyle = '#111';
        for (let k = 0; k < 6; k++) ctx.fillRect(hw - 4, -hh * 0.5 + k * 6, 2, 3);
      }
      if (style === 'police') {
        const on = Math.floor(t * 8) % 2 === 0;
        ctx.fillStyle = on ? '#ef4444' : '#7f1d1d';
        rr(ctx, -hw * 0.6, 2, hw * 0.6, 7, 2); ctx.fill();
        ctx.fillStyle = on ? '#1e3a8a' : '#3b82f6';
        rr(ctx, 0, 2, hw * 0.6, 7, 2); ctx.fill();
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const lg = ctx.createRadialGradient(on ? -hw * 0.3 : hw * 0.3, 5, 0, on ? -hw * 0.3 : hw * 0.3, 5, 40);
        lg.addColorStop(0, on ? 'rgba(239,68,68,0.6)' : 'rgba(59,130,246,0.6)');
        lg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lg;
        ctx.fillRect(-45, -35, 90, 80);
        ctx.restore();
      }
    }
  }

  // headlights
  ctx.fillStyle = '#fff8d6';
  const hlY = style === 'racer' ? -hh * 0.3 : -hh + 2;
  rr(ctx, -hw * 0.68, hlY, hw * 0.4, 4, 2); ctx.fill();
  rr(ctx, hw * 0.28, hlY, hw * 0.4, 4, 2); ctx.fill();
  // tail lights
  ctx.fillStyle = brake ? '#ff3030' : '#b91c1c';
  rr(ctx, -hw * 0.7, hh - 4, hw * 0.42, 3, 1); ctx.fill();
  rr(ctx, hw * 0.28, hh - 4, hw * 0.42, 3, 1); ctx.fill();
  if (brake || night) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const a = brake ? 0.55 : 0.3;
    for (const sx of [-1, 1]) {
      const tg = ctx.createRadialGradient(sx * hw * 0.5, hh, 0, sx * hw * 0.5, hh, 16);
      tg.addColorStop(0, `rgba(255,40,40,${a})`);
      tg.addColorStop(1, 'rgba(255,0,0,0)');
      ctx.fillStyle = tg;
      ctx.fillRect(sx * hw * 0.5 - 16, hh - 16, 32, 32);
    }
    ctx.restore();
  }
  ctx.restore();
}

export function drawBike(ctx, x, y, color, t, night) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  rr(ctx, -8, -20, 18, 46, 8); ctx.fill();
  ctx.fillStyle = '#111';
  rr(ctx, -3, -26, 6, 14, 3); ctx.fill();   // front wheel
  rr(ctx, -3, 12, 6, 14, 3); ctx.fill();    // rear wheel
  ctx.fillStyle = color;
  rr(ctx, -6, -14, 12, 28, 5); ctx.fill();  // body
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(-11, -14, 22, 3);            // handlebar
  ctx.fillStyle = shade(color, 60);
  ctx.beginPath(); ctx.arc(0, -2, 6, 0, Math.PI * 2); ctx.fill(); // helmet
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-4, -6, 8, 2);
  ctx.fillStyle = '#fff8d6';
  ctx.fillRect(-2, -26, 4, 3);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(-2, 24, 4, 2);
  if (night) {
    ctx.globalCompositeOperation = 'lighter';
    const tg = ctx.createRadialGradient(0, 25, 0, 0, 25, 12);
    tg.addColorStop(0, 'rgba(255,40,40,0.4)');
    tg.addColorStop(1, 'rgba(255,0,0,0)');
    ctx.fillStyle = tg;
    ctx.fillRect(-12, 13, 24, 24);
  }
  ctx.restore();
}

export function drawVehicle(ctx, e, t, night) {
  if (e.type === 'bike') return drawBike(ctx, e.x, e.y, e.color, t, night);
  if (e.type === 'truck') return drawSemi(ctx, e, night);
  const style = e.type; // sedan / taxi / police / van – no racing stripes on traffic
  drawCar(ctx, e.x, e.y, {
    w: e.w, h: e.h, color: e.color, accent: '#e5e7eb', style,
    angle: e.angle || 0, night, brake: e.brake, t,
  });
  // blinker when about to change lanes
  if (e.blink > 0 && Math.floor(t * 6) % 2 === 0) {
    const side = Math.sign(e.targetX - e.x) || e.blinkDir || 1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const bx = e.x + side * e.w * 0.45;
    for (const by of [e.y - e.h * 0.45, e.y + e.h * 0.45]) {
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, 12);
      g.addColorStop(0, 'rgba(255,180,0,0.95)');
      g.addColorStop(1, 'rgba(255,140,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(bx - 12, by - 12, 24, 24);
    }
    ctx.restore();
  }
}

function drawSemi(ctx, e, night) {
  const { x, y, w, h, color } = e;
  const hw = w / 2;
  const hh = h / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(e.angle || 0);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  rr(ctx, -hw + 4, -hh + 8, w, h, 6); ctx.fill();
  ctx.fillStyle = '#0b0b10';
  for (const wy of [-hh + 14, -hh + 50, hh - 30, hh - 12]) {
    ctx.fillRect(-hw - 2, wy - 7, 6, 14);
    ctx.fillRect(hw - 4, wy - 7, 6, 14);
  }
  // cab
  const cg = ctx.createLinearGradient(-hw, 0, hw, 0);
  cg.addColorStop(0, shade(color, -70)); cg.addColorStop(0.5, color); cg.addColorStop(1, shade(color, -70));
  ctx.fillStyle = cg;
  rr(ctx, -hw + 2, -hh, w - 4, 36, 6); ctx.fill();
  glass(ctx, 0, -hh + 4, 0, -hh + 14, hw * 0.65, hw * 0.75);
  ctx.fillStyle = '#fff8d6';
  ctx.fillRect(-hw + 5, -hh, 8, 3); ctx.fillRect(hw - 13, -hh, 8, 3);
  // trailer
  const tg = ctx.createLinearGradient(-hw, 0, hw, 0);
  tg.addColorStop(0, '#9ca3af'); tg.addColorStop(0.5, '#f3f4f6'); tg.addColorStop(1, '#9ca3af');
  ctx.fillStyle = tg;
  rr(ctx, -hw, -hh + 40, w, h - 40, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 2;
  for (let k = -hh + 55; k < hh - 5; k += 14) { ctx.beginPath(); ctx.moveTo(-hw + 3, k); ctx.lineTo(hw - 3, k); ctx.stroke(); }
  ctx.fillStyle = color;
  ctx.fillRect(-hw, -hh + 40, w, 5);
  ctx.fillStyle = e.brake ? '#ff3030' : '#b91c1c';
  ctx.fillRect(-hw + 2, hh - 3, 9, 3); ctx.fillRect(hw - 11, hh - 3, 9, 3);
  if (night || e.brake) {
    ctx.globalCompositeOperation = 'lighter';
    for (const sx of [-1, 1]) {
      const g = ctx.createRadialGradient(sx * (hw - 7), hh, 0, sx * (hw - 7), hh, 16);
      g.addColorStop(0, 'rgba(255,40,40,0.45)');
      g.addColorStop(1, 'rgba(255,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx * (hw - 7) - 16, hh - 16, 32, 32);
    }
  }
  ctx.restore();
}

// ── pickups ──────────────────────────────────────────────────
const PICKUP_COLORS = { coin: '#ffd23f', nitro: '#ff7a1a', shield: '#38bdf8', magnet: '#f43f5e', heart: '#ff5fa2' };

export function drawPickup(ctx, p, t) {
  const bob = Math.sin(t * 4 + p.phase) * 3;
  const x = p.x;
  const y = p.y + bob;
  const col = PICKUP_COLORS[p.type];
  ctx.save();

  // glow
  ctx.globalCompositeOperation = 'lighter';
  const gr = p.type === 'coin' ? 22 : 34;
  const g = ctx.createRadialGradient(x, y, 0, x, y, gr);
  g.addColorStop(0, col + '88');
  g.addColorStop(1, col + '00');
  ctx.fillStyle = g;
  ctx.fillRect(x - gr, y - gr, gr * 2, gr * 2);
  ctx.globalCompositeOperation = 'source-over';

  if (p.type === 'coin') {
    const sx = Math.max(0.15, Math.abs(Math.cos(t * 5 + p.phase)));
    ctx.translate(x, y);
    ctx.scale(sx, 1);
    ctx.fillStyle = '#b8860b';
    ctx.beginPath(); ctx.arc(1.5, 1.5, 11, 0, Math.PI * 2); ctx.fill();
    const cg = ctx.createRadialGradient(-3, -3, 1, 0, 0, 11);
    cg.addColorStop(0, '#fff7c2'); cg.addColorStop(0.5, '#ffd23f'); cg.addColorStop(1, '#e09a00');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c47f00';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, 7.5, 0, Math.PI * 2); ctx.stroke();
    star(ctx, 0, 0, 4.5, 2, '#c47f00');
    ctx.restore();
    return;
  }

  // power-up capsule
  const pulse = 1 + Math.sin(t * 6 + p.phase) * 0.06;
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.arc(2, 3, 17, 0, Math.PI * 2); ctx.fill();
  const bg = ctx.createRadialGradient(-5, -5, 2, 0, 0, 17);
  bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.35, col); bg.addColorStop(1, shade(col, -80));
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#fff';
  switch (p.type) {
    case 'nitro': // flame
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.quadraticCurveTo(9, 0, 5, 8);
      ctx.quadraticCurveTo(0, 12, -5, 8);
      ctx.quadraticCurveTo(-9, 0, 0, -10);
      ctx.fill();
      ctx.fillStyle = '#ff7a1a';
      ctx.beginPath(); ctx.ellipse(0, 4, 3, 5, 0, 0, Math.PI * 2); ctx.fill();
      break;
    case 'shield': // hexagon
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 2;
        ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 9, Math.sin(a) * 9);
      }
      ctx.closePath(); ctx.stroke();
      break;
    case 'magnet':
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, -1, 7, Math.PI, 0, true); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-7, -1); ctx.lineTo(-7, -8); ctx.moveTo(7, -1); ctx.lineTo(7, -8); ctx.stroke();
      break;
    case 'heart':
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.bezierCurveTo(-12, 0, -7, -11, 0, -4);
      ctx.bezierCurveTo(7, -11, 12, 0, 0, 8);
      ctx.fill();
      break;
  }
  ctx.restore();
}

function star(ctx, x, y, R, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rad = i % 2 ? r : R;
    ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
}

// ── obstacles ────────────────────────────────────────────────
export function drawObstacle(ctx, o, t) {
  ctx.save();
  ctx.translate(o.x, o.y);
  switch (o.type) {
    case 'cone':
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.arc(3, 4, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1f2937';
      rr(ctx, -13, -13, 26, 26, 4); ctx.fill();
      ctx.fillStyle = '#ff6b00';
      ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff6b00';
      ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
      break;
    case 'oil': {
      ctx.rotate(o.rot || 0);
      ctx.fillStyle = '#05050a';
      ctx.beginPath();
      for (let i = 0; i <= 12; i++) {
        const a = (Math.PI * 2 * i) / 12;
        const r = (i % 2 ? 0.75 : 1) * (o.w / 2);
        ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r * 0.75);
      }
      ctx.closePath();
      ctx.fill();
      // rainbow sheen
      const sh = ctx.createLinearGradient(-20, -10, 20, 10);
      const k = (Math.sin(t * 2) + 1) / 2;
      sh.addColorStop(0, 'rgba(124,58,237,0)');
      sh.addColorStop(Math.max(0.01, k * 0.6), 'rgba(56,189,248,0.35)');
      sh.addColorStop(Math.min(0.99, k * 0.6 + 0.25), 'rgba(236,72,153,0.3)');
      sh.addColorStop(1, 'rgba(250,204,21,0)');
      ctx.fillStyle = sh;
      ctx.beginPath(); ctx.ellipse(-3, -2, o.w * 0.3, o.h * 0.25, 0.4, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'barrier': {
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      rr(ctx, -o.w / 2 + 3, -o.h / 2 + 5, o.w, o.h, 3); ctx.fill();
      ctx.fillStyle = '#f8fafc';
      rr(ctx, -o.w / 2, -o.h / 2, o.w, o.h, 3); ctx.fill();
      ctx.save();
      rr(ctx, -o.w / 2, -o.h / 2, o.w, o.h, 3); ctx.clip();
      ctx.fillStyle = '#ef4444';
      for (let k = -o.w; k < o.w; k += 14) {
        ctx.beginPath();
        ctx.moveTo(k, o.h / 2); ctx.lineTo(k + 7, o.h / 2); ctx.lineTo(k + 7 + o.h, -o.h / 2); ctx.lineTo(k + o.h, -o.h / 2);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      const on = Math.floor(t * 3) % 2 === 0;
      ctx.fillStyle = on ? '#fbbf24' : '#78350f';
      ctx.beginPath(); ctx.arc(-o.w / 2 + 5, -o.h / 2 - 2, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(o.w / 2 - 5, -o.h / 2 - 2, 4, 0, Math.PI * 2); ctx.fill();
      break;
    }
  }
  ctx.restore();
}

// ── roadside scenery ─────────────────────────────────────────
const NEON = ['#ff3fd2', '#2de2ff', '#ffe066', '#7cff6b'];

export function drawScenery(ctx, s, t) {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.scale(s.scale, s.scale);
  switch (s.type) {
    case 'city': {
      const w = 46;
      const h = 50 + (s.variant % 3) * 14;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-w / 2 + 6, -h / 2 + 8, w, h);
      ctx.fillStyle = ['#1c1745', '#231a4f', '#16133a'][s.variant % 3];
      ctx.fillRect(-w / 2, -h / 2, w, h);
      const neon = NEON[s.variant % NEON.length];
      ctx.strokeStyle = neon;
      ctx.lineWidth = 2;
      ctx.shadowColor = neon;
      ctx.shadowBlur = 10;
      ctx.strokeRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#3b3570';
      ctx.fillRect(-12, -h / 2 + 8, 12, 9);
      ctx.fillRect(4, h / 2 - 18, 10, 8);
      // blinking roof beacon
      if (Math.floor(t * 2 + s.variant) % 2 === 0) {
        ctx.fillStyle = '#ff3b3b';
        ctx.beginPath(); ctx.arc(w / 2 - 7, -h / 2 + 7, 2.5, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'cactus': {
      if (s.variant % 4 === 3) { // rock
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath(); ctx.ellipse(4, 5, 15, 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#a0643a';
        ctx.beginPath(); ctx.ellipse(0, 0, 15, 10, 0.3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#c17f4a';
        ctx.beginPath(); ctx.ellipse(-3, -3, 8, 5, 0.3, 0, Math.PI * 2); ctx.fill();
        break;
      }
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.arc(4, 5, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2f7d3b';
      ctx.beginPath(); ctx.arc(0, 0, 11, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(-13, -4, 6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(12, 5, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#48a656';
      ctx.beginPath(); ctx.arc(-2, -2, 6, 0, Math.PI * 2); ctx.fill();
      if (s.variant % 2) {
        ctx.fillStyle = '#ff5fa2';
        ctx.beginPath(); ctx.arc(0, 0, 3, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'pine': {
      ctx.fillStyle = 'rgba(30,58,95,0.25)';
      ctx.beginPath(); ctx.arc(6, 7, 20, 0, Math.PI * 2); ctx.fill();
      const layers = [[20, '#1f4d3a'], [14, '#2f6b4f'], [8, '#f8fafc']];
      for (const [R, c] of layers) {
        ctx.fillStyle = c;
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const a = (Math.PI / 8) * i + s.variant;
          const r = i % 2 ? R * 0.65 : R;
          ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'palm': {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.arc(6, 8, 22, 0, Math.PI * 2); ctx.fill();
      const sway = Math.sin(t * 2 + s.variant) * 0.08;
      for (let i = 0; i < 7; i++) {
        ctx.save();
        ctx.rotate((Math.PI * 2 * i) / 7 + s.variant + sway);
        ctx.fillStyle = i % 2 ? '#2e9e4f' : '#3fbf63';
        ctx.beginPath(); ctx.ellipse(12, 0, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#7c4a1e';
      ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'grid': {
      const c = NEON[s.variant % 2];
      ctx.rotate(t * 0.6 + s.variant);
      ctx.strokeStyle = c;
      ctx.lineWidth = 2;
      ctx.shadowColor = c;
      ctx.shadowBlur = 12;
      ctx.strokeRect(-14, -14, 28, 28);
      ctx.rotate(Math.PI / 4);
      ctx.globalAlpha = 0.5;
      ctx.strokeRect(-8, -8, 16, 16);
      break;
    }
    case 'rock': {
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath(); ctx.ellipse(5, 6, 18, 13, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2b1d1a';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI / 4) * i;
        const r = 15 + ((i * 7 + s.variant * 3) % 5);
        ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r * 0.8);
      }
      ctx.closePath();
      ctx.fill();
      const glow = 0.6 + Math.sin(t * 3 + s.variant) * 0.4;
      ctx.strokeStyle = `rgba(255,${100 + glow * 80},0,${glow})`;
      ctx.lineWidth = 2;
      ctx.shadowColor = '#ff5a00';
      ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.moveTo(-9, -4); ctx.lineTo(-2, 1); ctx.lineTo(4, -3); ctx.lineTo(10, 3); ctx.stroke();
      break;
    }
  }
  ctx.restore();
}
