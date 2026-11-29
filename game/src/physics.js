// physics.js — a small custom 2D verlet physics engine.
// Point masses + distance constraints + circle collision + static segment
// (ground) collision. No libraries, no network. Everything here is original.
//
// A particle stores its current and previous position; velocity is implicit
// (current - previous), which makes constraints and collisions stable.
'use strict';

// ---------------------------------------------------------------- particles

function makeParticle(x, y, radius, mass) {
  return {
    x: x, y: y, px: x, py: y,
    r: radius,
    invMass: mass > 0 ? 1 / mass : 0, // mass 0 => pinned / immovable
    sleep: 0, // frames spent nearly still; > SLEEP_FRAMES => frozen at rest
    ox: x, oy: y, // position at the start of the current frame (sleep test)
  };
}

var SLEEP_FRAMES = 45;
var SLEEP_SPEED = 0.05; // px moved in a whole frame: below this, "at rest"

function particleSpeed(p) {
  var dx = p.x - p.px, dy = p.y - p.py;
  return Math.sqrt(dx * dx + dy * dy);
}

// ---------------------------------------------------------------- constraints

// type 'rod'  : rigid distance constraint (stiffness 1, solved to convergence)
// type 'spring': elastic distance constraint (soft, Hooke-style correction)
function makeConstraint(a, b, type, stiffness) {
  var dx = b.x - a.x, dy = b.y - a.y;
  return {
    a: a, b: b,
    rest: Math.sqrt(dx * dx + dy * dy),
    type: type || 'rod',
    stiffness: stiffness === undefined ? 1 : stiffness,
  };
}

// ---------------------------------------------------------------- the sim

function makeSim(width, height) {
  return {
    width: width, height: height,
    gravity: 900,          // px / s^2 (Earth default)
    particles: [],         // all particles
    constraints: [],       // rods + springs
    segments: [],          // static ground / wall segments {x1,y1,x2,y2}
    impacts: [],           // filled each step: {x, y, strength} for dust + sound
    grabbed: null,         // particle currently dragged by the mouse
    grabX: 0, grabY: 0,
    substeps: 4,
    iterations: 8,
    maxSpeed: 1500,        // px / s — clamps velocity so nothing tunnels
  };
}

function simAddParticle(sim, p) { sim.particles.push(p); return p; }
function simAddConstraint(sim, c) { sim.constraints.push(c); return c; }
function simAddSegment(sim, x1, y1, x2, y2) {
  sim.segments.push({ x1: x1, y1: y1, x2: x2, y2: y2 });
}

function simStep(sim, dt) {
  var sub = sim.substeps, h = dt / sub;
  sim.impacts.length = 0;
  var parts = sim.particles;
  for (var q = 0; q < parts.length; q++) { parts[q].ox = parts[q].x; parts[q].oy = parts[q].y; }
  for (var s = 0; s < sub; s++) {
    integrate(sim, h);
    // alternate the solve direction each iteration: Gauss-Seidel is
    // order-dependent, and a fixed order drifts stacked bodies sideways
    for (var i = 0; i < sim.iterations; i++) solveConstraints(sim, i % 2 === 1);
    collideParticles(sim);
    collideSegments(sim, true);
  }
  updateSleep(sim);
}

// Sleeping: a particle that has been nearly still for SLEEP_FRAMES is
// frozen (skipped by integrate) and has its velocity zeroed each frame.
// Stacked point contacts are an unstable equilibrium — float-level
// perturbations grow exponentially and walk a tower off its base — so
// settled bodies must actually stop, not just slow down. A sleeping
// particle wakes on a hard impact, when grabbed, or when its support
// disappears (nothing within reach below/around it).
function updateSleep(sim) {
  var parts = sim.particles;
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    if (p.invMass === 0) continue;
    // frame displacement, not the last substep's: the solver and the
    // collision shove a resting particle back and forth within a frame,
    // so the per-substep velocity never looks "still" even at rest
    var dx = p.x - p.ox, dy = p.y - p.oy;
    if (dx * dx + dy * dy < SLEEP_SPEED * SLEEP_SPEED) {
      p.sleep++;
    } else {
      p.sleep = 0;
    }
    if (p.sleep > SLEEP_FRAMES && sim.grabbed !== p) {
      p.px = p.x; p.py = p.y; // zero velocity: truly at rest
      if (!hasSupport(sim, p)) p.sleep = 0; // support gone: wake and fall
    }
  }
}

function hasSupport(sim, p) {
  var parts = sim.particles, segs = sim.segments;
  for (var i = 0; i < parts.length; i++) {
    var q = parts[i];
    if (q === p) continue;
    var dx = q.x - p.x, dy = q.y - p.y;
    var rr = p.r + q.r + 2;
    if (dx * dx + dy * dy < rr * rr) return true;
  }
  for (var s = 0; s < segs.length; s++) {
    var c = closestOnSegment(segs[s], p.x, p.y);
    var sx = p.x - c.x, sy = p.y - c.y;
    var d = p.r + 2;
    if (sx * sx + sy * sy < d * d) return true;
  }
  return false;
}

function integrate(sim, h) {
  var g = sim.gravity, maxV = sim.maxSpeed * h, damp = 0.999;
  var parts = sim.particles;
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    if (p.invMass === 0) continue;
    if (p.sleep > SLEEP_FRAMES) continue; // asleep: frozen at rest
    var vx = (p.x - p.px) * damp;
    var vy = (p.y - p.py) * damp;
    // clamp velocity so fast parts cannot tunnel through planks or ground
    var sp = Math.sqrt(vx * vx + vy * vy);
    if (sp > maxV) { vx *= maxV / sp; vy *= maxV / sp; }
    p.px = p.x; p.py = p.y;
    p.x += vx;
    p.y += vy + g * h * h;
  }
  // mouse grab: pull the grabbed particle toward the cursor like a stiff spring
  if (sim.grabbed) {
    var gp = sim.grabbed;
    gp.px = gp.x; gp.py = gp.y;
    gp.x += (sim.grabX - gp.x) * 0.4;
    gp.y += (sim.grabY - gp.y) * 0.4;
  }
}

function solveConstraints(sim, reverse) {
  var cons = sim.constraints;
  var start = reverse ? cons.length - 1 : 0;
  var end = reverse ? -1 : cons.length;
  var step = reverse ? -1 : 1;
  for (var i = start; i !== end; i += step) {
    var c = cons[i];
    var a = c.a, b = c.b;
    var dx = b.x - a.x, dy = b.y - a.y;
    var d = Math.sqrt(dx * dx + dy * dy);
    if (d === 0) continue;
    var diff = (d - c.rest) / d;
    var k = c.type === 'spring' ? c.stiffness * 0.25 : c.stiffness;
    var w = a.invMass + b.invMass;
    if (w === 0) continue;
    var wa = a.invMass / w, wb = b.invMass / w;
    var ox = dx * diff * k, oy = dy * diff * k;
    var ax = ox * wa, ay = oy * wa;
    var bx = -ox * wb, by = -oy * wb;
    a.x += ax; a.y += ay;
    b.x += bx; b.y += by;
  }
}

function collideParticles(sim) {
  var parts = sim.particles;
  for (var i = 0; i < parts.length; i++) {
    var a = parts[i];
    for (var j = i + 1; j < parts.length; j++) {
      var b = parts[j];
      var minD = a.r + b.r;
      var dx = b.x - a.x, dy = b.y - a.y;
      var d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD) continue;
      var d = Math.sqrt(d2);
      var nx, ny;
      if (d === 0) {
        // exactly coincident: separate along x so the pair can never wedge
        nx = 1; ny = 0; d = 0.0001;
      } else {
        nx = dx / d; ny = dy / d;
      }
      var overlap = (minD - d) / 2;
      var w = a.invMass + b.invMass;
      if (w === 0) continue;
      // a deep overlap is a real hit: wake sleeping bodies so they react
      if (minD - d > 0.5) { a.sleep = 0; b.sleep = 0; }
      var wa = a.invMass / w, wb = b.invMass / w;
      a.x -= nx * overlap * 2 * wa; a.y -= ny * overlap * 2 * wa;
      b.x += nx * overlap * 2 * wb; b.y += ny * overlap * 2 * wb;
      // friction: scrub the relative tangential velocity so stacked
      // crates grip instead of sliding off each other (verlet: adjust
      // previous positions, which is what velocity is made of)
      var rvx = (a.x - a.px) - (b.x - b.px);
      var rvy = (a.y - a.py) - (b.y - b.py);
      var tx = -ny, ty = nx;
      var vt = rvx * tx + rvy * ty;
      var mu = 0.08; // applied once per solver iteration, so it compounds
      a.px += tx * vt * mu * wa; a.py += ty * vt * mu * wa;
      b.px -= tx * vt * mu * wb; b.py -= ty * vt * mu * wb;
    }
  }
}

function closestOnSegment(seg, x, y) {
  var dx = seg.x2 - seg.x1, dy = seg.y2 - seg.y1;
  var len2 = dx * dx + dy * dy;
  var t = len2 === 0 ? 0 : ((x - seg.x1) * dx + (y - seg.y1) * dy) / len2;
  t = t < 0 ? 0 : (t > 1 ? 1 : t);
  return { x: seg.x1 + dx * t, y: seg.y1 + dy * t };
}

function collideSegments(sim, recordImpacts) {
  var parts = sim.particles, segs = sim.segments;
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    if (p.invMass === 0) continue;
    for (var s = 0; s < segs.length; s++) {
      var seg = segs[s];
      var c = closestOnSegment(seg, p.x, p.y);
      var nx = p.x - c.x, ny = p.y - c.y;
      var d = Math.sqrt(nx * nx + ny * ny);
      // which side did the particle come from? The previous position is the
      // authority: a particle sitting exactly on the line (or a hair past
      // it) has a meaningless current-side normal, and pushing along it
      // would shove the particle THROUGH the surface.
      var cp = closestOnSegment(seg, p.px, p.py);
      var sx = p.px - cp.x, sy = p.py - cp.y;
      var sd = Math.sqrt(sx * sx + sy * sy);
      var ux, uy;
      if (d > 0.5 && sd > 0.001 && (nx * sx + ny * sy) >= 0) {
        ux = nx / d; uy = ny / d; // current side agrees with approach side
      } else if (sd > 0.001) {
        ux = sx / sd; uy = sy / sd; // approach side from previous position
      } else {
        // previous position was exactly on the line too (e.g. a part placed
        // resting on the ground): the side it came from is opposite its
        // velocity — it was moving into the surface from that side.
        var mvx = p.x - p.px, mvy = p.y - p.py;
        var md = Math.sqrt(mvx * mvx + mvy * mvy);
        if (md > 0.001) { ux = -mvx / md; uy = -mvy / md; }
        else { ux = 0; uy = -1; }
      }
      // swept rescue: crossed the line since last step and now sits beyond
      // r on the far side — snap back to the side it came from
      if (d >= p.r && d < p.r + 24 && sd > 0.001 && (nx * ux + ny * uy) < 0) {
        p.x = c.x + ux * p.r;
        p.y = c.y + uy * p.r;
        var rvx = p.x - p.px, rvy = p.y - p.py;
        var rvn = rvx * ux + rvy * uy;
        if (rvn < 0) { p.px = p.x - (rvx - rvn * ux); p.py = p.y - (rvy - rvn * uy); }
        continue;
      }
      if (d >= p.r) continue;
      if (d === 0) { // exactly on the line: lift it out to the approach side
        p.x += ux * p.r; p.y += uy * p.r;
        continue;
      }
      // incoming normal speed (verlet velocity vs the surface normal)
      var vx = p.x - p.px, vy = p.y - p.py;
      var vn = vx * ux + vy * uy;
      // push out of the surface along the approach side
      var outX = ux * (p.r - d), outY = uy * (p.r - d);
      p.x += outX; p.y += outY;
      if (vn < 0) {
        if (-vn > 0.5) p.sleep = 0; // a real impact wakes a sleeping body
        var rest = 0.15; // a little bounce
        vx -= (1 + rest) * vn * ux;
        vy -= (1 + rest) * vn * uy;
        // friction: scrub tangential velocity (light: a ball should roll)
        var tx = -uy, ty = ux;
        var vt = vx * tx + vy * ty;
        vx -= vt * 0.02 * tx; vy -= vt * 0.02 * ty;
        p.px = p.x - vx; p.py = p.y - vy;
        if (recordImpacts && -vn > 0.9) sim.impacts.push({ x: p.x, y: p.y, strength: -vn });
      } else {
        // not moving into the surface: the push-out is a position fix,
        // not a velocity — move the previous position along with it
        p.px += outX; p.py += outY;
      }
    }
  }
}
