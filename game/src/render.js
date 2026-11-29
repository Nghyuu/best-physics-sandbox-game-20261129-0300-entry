// render.js — canvas drawing for Tumbleworks. Everything is drawn with the
// 2D canvas API: sky, hills, terrain, bodies, springs, ropes, the goal flag,
// impact dust, and the GOAL banner. No images, no network.
'use strict';

function makeRenderer(canvas) {
  return {
    canvas: canvas,
    ctx: canvas.getContext('2d'),
    dust: [],      // {x, y, vx, vy, life, size}
    confetti: [],  // {x, y, vx, vy, life, color}
    confettiSpawned: false,
  };
}

function spawnDust(r, impacts) {
  for (var i = 0; i < impacts.length; i++) {
    var im = impacts[i];
    var n = Math.min(6, Math.floor(im.strength / 2));
    for (var j = 0; j < n; j++) {
      r.dust.push({
        x: im.x + (Math.random() - 0.5) * 14,
        y: im.y - 2,
        vx: (Math.random() - 0.5) * 40,
        vy: -Math.random() * 30,
        life: 30 + Math.random() * 20,
        size: 2 + Math.random() * 3,
      });
    }
  }
}

function spawnConfetti(r, x, y) {
  var colors = ['#e74c3c', '#f1c40f', '#2ecc71', '#3498db', '#9b59b6', '#e67e22'];
  for (var i = 0; i < 90; i++) {
    r.confetti.push({
      x: x, y: y,
      vx: (Math.random() - 0.5) * 320,
      vy: -Math.random() * 260 - 60,
      life: 120 + Math.random() * 60,
      color: colors[i % colors.length],
    });
  }
}

function render(r, world) {
  var ctx = r.ctx, W = WORLD_W, H = WORLD_H;
  spawnDust(r, world.sim.impacts);

  // ---- sky
  var sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#7ec8f7');
  sky.addColorStop(0.65, '#cfeefb');
  sky.addColorStop(1, '#fdf3d8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // sun + clouds
  ctx.fillStyle = '#fff6c9';
  ctx.beginPath(); ctx.arc(1120, 90, 42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  cloud(ctx, 180, 90, 1); cloud(ctx, 620, 60, 0.7); cloud(ctx, 980, 150, 0.85);

  // distant hills
  ctx.fillStyle = '#a8d8a0';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(200, 520, 420, GROUND_Y);
  ctx.quadraticCurveTo(640, 545, 860, GROUND_Y);
  ctx.quadraticCurveTo(1080, 530, 1280, GROUND_Y);
  ctx.lineTo(1280, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

  drawTerrain(ctx, world);
  drawGoal(ctx, world);
  drawBodies(ctx, world);
  drawDust(ctx, r);
  drawConfetti(ctx, r, world);
  if (world.goalReached && world.goalFlash > 0) drawGoalBanner(ctx, world);
  drawHint(ctx, world);
}

function cloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.arc(x, y, 26 * s, 0, Math.PI * 2);
  ctx.arc(x + 28 * s, y - 8 * s, 20 * s, 0, Math.PI * 2);
  ctx.arc(x + 56 * s, y, 24 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawTerrain(ctx, world) {
  // dirt body + grass top, with the gap left open
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(-40, GROUND_Y, GAP_X1 + 40, WORLD_H - GROUND_Y);
  ctx.fillRect(GAP_X2, GROUND_Y, WORLD_W - GAP_X2 + 40, WORLD_H - GROUND_Y);
  // pit walls + floor (darker, shadowed)
  ctx.fillStyle = '#6e4525';
  ctx.fillRect(GAP_X1, GROUND_Y, GAP_X2 - GAP_X1, PIT_Y - GROUND_Y);
  ctx.fillStyle = '#7d4f2c';
  ctx.fillRect(GAP_X1, PIT_Y - 6, GAP_X2 - GAP_X1, WORLD_H - PIT_Y + 6);
  // grass
  ctx.fillStyle = '#58b368';
  ctx.fillRect(-40, GROUND_Y - 6, GAP_X1 + 40, 12);
  ctx.fillRect(GAP_X2, GROUND_Y - 6, WORLD_W - GAP_X2 + 40, 12);
  ctx.fillStyle = '#3f9e57';
  ctx.fillRect(-40, GROUND_Y + 4, GAP_X1 + 40, 4);
  ctx.fillRect(GAP_X2, GROUND_Y + 4, WORLD_W - GAP_X2 + 40, 4);
  // "BRIDGE THE GAP" label carved into the pit wall
  ctx.fillStyle = '#f5e6c8';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BRIDGE THE GAP', (GAP_X1 + GAP_X2) / 2, PIT_Y - 24);
  ctx.textAlign = 'left';
}

function drawGoal(ctx, world) {
  var gx = GOAL.x, gy = GOAL.y;
  // pole
  ctx.strokeStyle = '#5b4636';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx, gy - 108); ctx.stroke();
  // waving flag (wave phase from the world clock)
  var wave = Math.sin(world.time * 6) * 5;
  ctx.fillStyle = world.goalReached ? '#2ecc71' : '#e74c3c';
  ctx.beginPath();
  ctx.moveTo(gx, gy - 108);
  ctx.quadraticCurveTo(gx + 26, gy - 104 + wave, gx + 52, gy - 98 + wave);
  ctx.lineTo(gx + 52, gy - 74 + wave);
  ctx.quadraticCurveTo(gx + 26, gy - 80 + wave, gx, gy - 76);
  ctx.closePath(); ctx.fill();
  // goal zone ring
  ctx.strokeStyle = world.goalReached ? 'rgba(46,204,113,0.9)' : 'rgba(231,76,60,0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  ctx.beginPath(); ctx.arc(gx, gy - 40, GOAL.r, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#5b4636';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GOAL', gx, gy - 118);
  ctx.textAlign = 'left';
}

function drawBodies(ctx, world) {
  var bodies = world.bodies;
  // springs + ropes first (under the solid bodies)
  for (var i = 0; i < bodies.length; i++) {
    var b = bodies[i];
    if (b.kind === 'spring') drawSpring(ctx, b);
    if (b.kind === 'rope') drawRope(ctx, b);
  }
  for (var j = 0; j < bodies.length; j++) {
    var b2 = bodies[j];
    if (b2.kind === 'ball') drawBall(ctx, b2);
    else if (b2.kind === 'wheel') drawWheel(ctx, b2);
    else if (b2.kind === 'crate') drawCrate(ctx, b2);
    else if (b2.kind === 'plank') drawPlank(ctx, b2);
    else if (b2.kind === 'seesaw') drawSeesaw(ctx, b2);
    else if (b2.kind === 'anchor') drawAnchor(ctx, b2);
  }
}

function drawBall(ctx, b) {
  var p = b.parts[0];
  var g = ctx.createRadialGradient(p.x - 6, p.y - 7, 3, p.x, p.y, b.r + 2);
  g.addColorStop(0, '#ffb199');
  g.addColorStop(0.6, '#e74c3c');
  g.addColorStop(1, '#a93226');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(p.x, p.y, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // shine
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.arc(p.x - 6, p.y - 7, 4, 0, Math.PI * 2); ctx.fill();
}

function drawWheel(ctx, b) {
  var p = b.parts[0];
  ctx.fillStyle = '#2c3e50';
  ctx.beginPath(); ctx.arc(p.x, p.y, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#34495e';
  ctx.beginPath(); ctx.arc(p.x, p.y, b.r - 6, 0, Math.PI * 2); ctx.fill();
  // spokes rotate with the roll angle
  ctx.strokeStyle = '#ecf0f1';
  ctx.lineWidth = 3;
  for (var i = 0; i < 4; i++) {
    var a = b.angle + i * Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.cos(a) * (b.r - 5), p.y + Math.sin(a) * (b.r - 5));
    ctx.stroke();
  }
  ctx.fillStyle = '#e67e22';
  ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill();
}

function drawCrate(ctx, b) {
  var ci = b.corners || [0, 1, 2, 3];
  var pts = [b.parts[ci[0]], b.parts[ci[1]], b.parts[ci[2]], b.parts[ci[3]]];
  var cx = 0, cy = 0;
  for (var i = 0; i < 4; i++) { cx += pts[i].x; cy += pts[i].y; }
  cx /= 4; cy /= 4;
  // draw the square expanded by the corner-particle radius, so two crates
  // whose particles just touch look stacked with no visible gap
  var ex = [], ey = [];
  for (var k = 0; k < 4; k++) {
    var vx = pts[k].x - cx, vy = pts[k].y - cy;
    var vl = Math.sqrt(vx * vx + vy * vy);
    var f = (vl + 6) / vl;
    ex.push(cx + vx * f); ey.push(cy + vy * f);
  }
  ctx.beginPath();
  ctx.moveTo(ex[0], ey[0]);
  for (var j = 1; j < 4; j++) ctx.lineTo(ex[j], ey[j]);
  ctx.closePath();
  ctx.fillStyle = '#c98f4e';
  ctx.fill();
  ctx.strokeStyle = '#8a5a22';
  ctx.lineWidth = 3;
  ctx.stroke();
  // wood grain: cross + frame
  ctx.strokeStyle = 'rgba(138,90,34,0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(ex[0], ey[0]); ctx.lineTo(ex[2], ey[2]);
  ctx.moveTo(ex[1], ey[1]); ctx.lineTo(ex[3], ey[3]);
  ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
}

function drawPlankBody(ctx, a, b, width) {
  var dx = b.x - a.x, dy = b.y - a.y;
  var len = Math.sqrt(dx * dx + dy * dy);
  var nx = -dy / len, ny = dx / len;
  var hw = width / 2;
  ctx.beginPath();
  ctx.moveTo(a.x + nx * hw, a.y + ny * hw);
  ctx.lineTo(b.x + nx * hw, b.y + ny * hw);
  ctx.lineTo(b.x - nx * hw, b.y - ny * hw);
  ctx.lineTo(a.x - nx * hw, a.y - ny * hw);
  ctx.closePath();
  var g = ctx.createLinearGradient(a.x + nx * hw, a.y + ny * hw, a.x - nx * hw, a.y - ny * hw);
  g.addColorStop(0, '#e0aa6e');
  g.addColorStop(0.5, '#c98f4e');
  g.addColorStop(1, '#a06a2e');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#7d5220';
  ctx.lineWidth = 2;
  ctx.stroke();
  // bolt dots at the ends
  ctx.fillStyle = '#5b4636';
  ctx.beginPath(); ctx.arc(a.x, a.y, 3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x, b.y, 3, 0, Math.PI * 2); ctx.fill();
}

function drawPlank(ctx, b) { drawPlankBody(ctx, b.parts[0], b.parts[1], 14); }

function drawSeesaw(ctx, b) {
  var a = b.parts[0], m = b.parts[1], c = b.parts[2];
  // pivot post (triangle)
  ctx.fillStyle = '#6b7c93';
  ctx.beginPath();
  ctx.moveTo(m.x - 16, GROUND_Y);
  ctx.lineTo(m.x, m.y + 4);
  ctx.lineTo(m.x + 16, GROUND_Y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#4a5a70';
  ctx.lineWidth = 2;
  ctx.stroke();
  drawPlankBody(ctx, a, c, 16);
  // pivot bolt
  ctx.fillStyle = '#e67e22';
  ctx.beginPath(); ctx.arc(m.x, m.y, 6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#7d5220';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawAnchor(ctx, b) {
  var p = b.parts[0];
  ctx.fillStyle = '#5b4636';
  ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f1c40f';
  ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill();
}

function drawSpring(ctx, b) {
  var a = b.parts[0], c = b.parts[1];
  var dx = c.x - a.x, dy = c.y - a.y;
  var len = Math.sqrt(dx * dx + dy * dy);
  if (len === 0) return;
  var nx = -dy / len, ny = dx / len;
  var coils = 7;
  ctx.strokeStyle = '#8e44ad';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  for (var i = 1; i < coils; i++) {
    var t = i / coils;
    var off = (i % 2 === 0 ? 1 : -1) * 8;
    ctx.lineTo(a.x + dx * t + nx * off, a.y + dy * t + ny * off);
  }
  ctx.lineTo(c.x, c.y);
  ctx.stroke();
}

function drawRope(ctx, b) {
  var pts = b.parts;
  ctx.strokeStyle = '#7d5220';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
}

function drawDust(ctx, r) {
  for (var i = r.dust.length - 1; i >= 0; i--) {
    var d = r.dust[i];
    d.life--;
    d.x += d.vx * 0.016; d.y += d.vy * 0.016; d.vy += 0.6;
    if (d.life <= 0) { r.dust.splice(i, 1); continue; }
    ctx.fillStyle = 'rgba(190,170,140,' + (d.life / 50) + ')';
    ctx.beginPath(); ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2); ctx.fill();
  }
}

function drawConfetti(ctx, r, world) {
  if (world.goalReached && !r.confettiSpawned) {
    spawnConfetti(r, GOAL.x, GOAL.y - 60);
    r.confettiSpawned = true;
  }
  if (!world.goalReached) r.confettiSpawned = false;
  for (var i = r.confetti.length - 1; i >= 0; i--) {
    var c = r.confetti[i];
    c.life--;
    c.vy += 5 * 0.016 * 60 * 0.016;
    c.x += c.vx * 0.016; c.y += c.vy * 0.016;
    if (c.life <= 0 || c.y > WORLD_H) { r.confetti.splice(i, 1); continue; }
    ctx.fillStyle = c.color;
    ctx.fillRect(c.x, c.y, 6, 4);
  }
}

function drawGoalBanner(ctx, world) {
  var alpha = Math.min(1, world.goalFlash / 60);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(20,40,20,0.55)';
  ctx.fillRect(340, 250, 600, 110);
  ctx.strokeStyle = '#f1c40f';
  ctx.lineWidth = 4;
  ctx.strokeRect(340, 250, 600, 110);
  ctx.fillStyle = '#f1c40f';
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GOAL!', 640, 310);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('The ball reached the flag — bridge complete!', 640, 342);
  ctx.restore();
  ctx.textAlign = 'left';
}

function drawHint(ctx, world) {
  ctx.fillStyle = 'rgba(40,60,80,0.75)';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('Build a bridge across the gap so a ball can roll to the flag. Knock the tower down!', 16, 700);
}
