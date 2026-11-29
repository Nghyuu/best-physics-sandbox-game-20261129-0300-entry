// world.js — the sandbox scene: terrain, bodies, tools, and the goal.
// Bodies are built from physics particles + constraints, so every part the
// player builds is genuinely simulated: it stacks, rolls, and collapses.
'use strict';

var WORLD_W = 1280, WORLD_H = 720;
var GROUND_Y = 620;
var GAP_X1 = 520, GAP_X2 = 760;   // the gap the bridge must cross
var GOAL = { x: 1145, y: GROUND_Y, r: 52 };
var PIT_Y = 742;                  // floor of the pit under the gap

// gravity presets (px / s^2)
var GRAVITIES = [
  { name: 'Earth',   g: 900 },
  { name: 'Moon',    g: 150 },
  { name: 'Jupiter', g: 2200 },
  { name: 'Zero-G',  g: 0 },
];

function makeWorld() {
  var sim = makeSim(WORLD_W, WORLD_H);
  var world = {
    sim: sim,
    bodies: [],        // {kind, parts:[particles], ...} — one entry per placed thing
    anchors: [],       // fixed anchor particles (pins / spring mounts)
    gravityIndex: 0,
    paused: false,
    goalReached: false,
    goalFlash: 0,      // counts down after the goal is hit (banner + confetti)
    ballsLost: 0,
    time: 0,
  };
  buildTerrain(world);
  buildDefaultScene(world);
  return world;
}

// ---------------------------------------------------------------- terrain

function buildTerrain(world) {
  var sim = world.sim;
  // ground: left bank, right bank, pit floor under the gap
  simAddSegment(sim, -40, GROUND_Y, GAP_X1, GROUND_Y);
  simAddSegment(sim, GAP_X2, GROUND_Y, WORLD_W + 40, GROUND_Y);
  simAddSegment(sim, GAP_X1, PIT_Y, GAP_X2, PIT_Y);
  // pit walls
  simAddSegment(sim, GAP_X1, GROUND_Y, GAP_X1, PIT_Y);
  simAddSegment(sim, GAP_X2, GROUND_Y, GAP_X2, PIT_Y);
  // side walls + ceiling so nothing escapes the canvas
  simAddSegment(sim, 0, -40, 0, WORLD_H + 40);
  simAddSegment(sim, WORLD_W, -40, WORLD_W, WORLD_H + 40);
  simAddSegment(sim, -40, 0, WORLD_W + 40, 0);
}

// ---------------------------------------------------------------- body factories

function registerBody(world, kind, parts, extra) {
  var body = { kind: kind, parts: parts, born: world.time };
  if (extra) for (var k in extra) body[k] = extra[k];
  world.bodies.push(body);
  return body;
}

function worldAddBall(world, x, y, r) {
  r = r || 18;
  var p = simAddParticle(world.sim, makeParticle(x, y, r, 1));
  return registerBody(world, 'ball', [p], { r: r, hue: 8 + Math.floor(Math.random() * 40) });
}

function worldAddWheel(world, x, y, r) {
  r = r || 26;
  var p = simAddParticle(world.sim, makeParticle(x, y, r, 2));
  return registerBody(world, 'wheel', [p], { r: r, angle: 0 });
}

function worldAddCrate(world, x, y, size) {
  size = size || 44;
  var h = size / 2, sim = world.sim;
  // 4 corner particles, perimeter rods + both diagonals. The network is
  // mirror-symmetric, so the solver cannot ratchet a stacked crate
  // sideways; one diagonal alone breaks left-right symmetry. (Edge
  // midpoints were tried and removed: they bow under load and tilt the
  // stack while it settles, before sleep engages.)
  var pts = [
    simAddParticle(sim, makeParticle(x - h, y - h, 6, 1)),
    simAddParticle(sim, makeParticle(x + h, y - h, 6, 1)),
    simAddParticle(sim, makeParticle(x + h, y + h, 6, 1)),
    simAddParticle(sim, makeParticle(x - h, y + h, 6, 1)),
  ];
  var edges = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2], [1, 3]];
  for (var i = 0; i < edges.length; i++) {
    simAddConstraint(sim, makeConstraint(pts[edges[i][0]], pts[edges[i][1]], 'rod', 1));
  }
  return registerBody(world, 'crate', pts, { size: size, corners: [0, 1, 2, 3] });
}

function worldAddPlank(world, x, y, len, angle, pinnedEnds) {
  len = len || 130;
  angle = angle || 0;
  var dx = Math.cos(angle) * len / 2, dy = Math.sin(angle) * len / 2;
  var sim = world.sim;
  var a = simAddParticle(sim, makeParticle(x - dx, y - dy, 7, 1));
  var b = simAddParticle(sim, makeParticle(x + dx, y + dy, 7, 1));
  simAddConstraint(sim, makeConstraint(a, b, 'rod', 1));
  if (pinnedEnds) {
    a.invMass = 0; b.invMass = 0;
  }
  return registerBody(world, 'plank', [a, b], { len: len, angle: angle });
}

// a seesaw: a plank whose middle particle is pinned to a pivot post
function worldAddSeesaw(world, x, y, len) {
  var sim = world.sim;
  var dx = len / 2;
  var a = simAddParticle(sim, makeParticle(x - dx, y, 7, 1));
  var m = simAddParticle(sim, makeParticle(x, y, 7, 0)); // pivot: fixed
  var b = simAddParticle(sim, makeParticle(x + dx, y, 7, 1));
  simAddConstraint(sim, makeConstraint(a, m, 'rod', 1));
  simAddConstraint(sim, makeConstraint(m, b, 'rod', 1));
  return registerBody(world, 'seesaw', [a, m, b], { len: len, pivotX: x, pivotY: y });
}

function worldAddAnchor(world, x, y) {
  var p = simAddParticle(world.sim, makeParticle(x, y, 5, 0));
  world.anchors.push(p);
  return registerBody(world, 'anchor', [p], {});
}

function worldAddSpring(world, a, b) {
  var c = simAddConstraint(world.sim, makeConstraint(a, b, 'spring', 0.35));
  return registerBody(world, 'spring', [a, b], { constraint: c, rest: c.rest });
}

function worldAddRope(world, x, y, len) {
  var sim = world.sim;
  var n = 8, step = len / n;
  var parts = [];
  var prev = simAddParticle(sim, makeParticle(x, y, 4, 0)); // hangs from a pin
  parts.push(prev);
  for (var i = 1; i <= n; i++) {
    var p = simAddParticle(sim, makeParticle(x, y + i * step, 4, 0.5));
    simAddConstraint(sim, makeConstraint(prev, p, 'rod', 1));
    parts.push(p);
    prev = p;
  }
  return registerBody(world, 'rope', parts, {});
}

// ---------------------------------------------------------------- scene

function buildDefaultScene(world) {
  var sim = world.sim;
  // knock-down crate tower on the left bank: a 3-high column on a 3-crate
  // base. Crate centers sit at GROUND_Y-28 so the bottom particles rest
  // exactly on the ground (particle r=6); placing them at -22 put the
  // particles ON the ground line, and the first collision push-out
  // (a full 6 px) launched the stack into the air. Stacked crates are
  // spaced 56 px apart (44 + 12) so their edge particles just touch.
  worldAddCrate(world, 244, GROUND_Y - 28, 44);
  worldAddCrate(world, 300, GROUND_Y - 28, 44);
  worldAddCrate(world, 356, GROUND_Y - 28, 44);
  worldAddCrate(world, 300, GROUND_Y - 84, 44);
  worldAddCrate(world, 300, GROUND_Y - 140, 44);
  // seesaw on a true pivot on the right bank
  worldAddSeesaw(world, 920, GROUND_Y - 42, 180);
  // a ball waiting on the left bank + a wheel on the seesaw
  worldAddBall(world, 150, GROUND_Y - 18, 18);
  worldAddWheel(world, 880, GROUND_Y - 68, 24);
  // a couple of loose planks to play with, on the right bank (clear of the
  // goal flag, so the ?shot=end ball can spawn at the flag untouched)
  worldAddPlank(world, 1000, GROUND_Y - 8, 130, 0.1);
  worldAddPlank(world, 1000, GROUND_Y - 30, 130, -0.08);
  sim.gravity = GRAVITIES[world.gravityIndex].g;
}

function worldReset(world) {
  var sim = world.sim;
  sim.particles.length = 0;
  sim.constraints.length = 0;
  sim.impacts.length = 0;
  sim.grabbed = null;
  world.bodies.length = 0;
  world.anchors.length = 0;
  world.goalReached = false;
  world.goalFlash = 0;
  world.ballsLost = 0;
  buildDefaultScene(world);
}

function worldClear(world) {
  // remove everything the player built, keep the terrain + goal + seesaw +
  // crate tower: reset, then drop the starter ball, wheel and loose planks
  worldReset(world);
  var drop = [];
  for (var k = 0; k < world.bodies.length; k++) {
    var bb = world.bodies[k];
    if (bb.kind === 'ball' || bb.kind === 'plank' || bb.kind === 'wheel') drop.push(bb);
  }
  for (var d = 0; d < drop.length; d++) removeBody(world, drop[d]);
}

// ---------------------------------------------------------------- removal

function removeBody(world, body) {
  var sim = world.sim;
  // a real Set: a plain object would stringify every particle to the
  // same "[object Object]" key and delete ALL particles
  var set = new Set(body.parts);
  sim.constraints = sim.constraints.filter(function (c) {
    return !set.has(c.a) && !set.has(c.b);
  });
  sim.particles = sim.particles.filter(function (p) { return !set.has(p); });
  world.bodies = world.bodies.filter(function (b) { return b !== body; });
  if (sim.grabbed && set.has(sim.grabbed)) sim.grabbed = null;
}

function nearestParticle(world, x, y, maxD) {
  var best = null, bestD = maxD;
  var parts = world.sim.particles;
  for (var i = 0; i < parts.length; i++) {
    var p = parts[i];
    var d = Math.sqrt((p.x - x) * (p.x - x) + (p.y - y) * (p.y - y));
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function bodyOfParticle(world, p) {
  for (var i = 0; i < world.bodies.length; i++) {
    var b = world.bodies[i];
    for (var j = 0; j < b.parts.length; j++) if (b.parts[j] === p) return b;
  }
  return null;
}

function pinParticle(world, x, y) {
  var p = nearestParticle(world, x, y, 40);
  if (p) { p.invMass = 0; p.px = p.x; p.py = p.y; return p; }
  return worldAddAnchor(world, x, y).parts[0];
}

// ---------------------------------------------------------------- per-frame update

function worldUpdate(world, dt) {
  var sim = world.sim;
  if (!world.paused) {
    simStep(sim, dt);
    world.time += dt;
  }
  // wheel spin (visual): roll angle follows horizontal travel
  for (var i = 0; i < world.bodies.length; i++) {
    var b = world.bodies[i];
    if (b.kind === 'wheel') {
      var p = b.parts[0];
      b.angle += (p.x - p.px) / b.r;
    }
  }
  // goal detection: any ball inside the flag zone
  if (!world.goalReached) {
    for (var j = 0; j < world.bodies.length; j++) {
      var bb = world.bodies[j];
      if (bb.kind !== 'ball') continue;
      var bp = bb.parts[0];
      var dx = bp.x - GOAL.x, dy = bp.y - (GOAL.y - 40);
      if (dx * dx + dy * dy < GOAL.r * GOAL.r) {
        world.goalReached = true;
        world.goalFlash = 240; // ~4 s of banner + confetti
        break;
      }
    }
  } else if (world.goalFlash > 0) {
    world.goalFlash--;
  }
  // balls that fell into the pit and stopped are counted as lost
  for (var k = world.bodies.length - 1; k >= 0; k--) {
    var b2 = world.bodies[k];
    if (b2.kind === 'ball') {
      var p2 = b2.parts[0];
      if (p2.y > PIT_Y - p2.r - 2 && p2.x > GAP_X1 && p2.x < GAP_X2) {
        world.ballsLost++;
        removeBody(world, b2);
        worldAddBall(world, 150, GROUND_Y - 18, 18); // a fresh ball spawns
      }
    }
  }
}

function worldCycleGravity(world) {
  world.gravityIndex = (world.gravityIndex + 1) % GRAVITIES.length;
  world.sim.gravity = GRAVITIES[world.gravityIndex].g;
  return GRAVITIES[world.gravityIndex].name;
}
