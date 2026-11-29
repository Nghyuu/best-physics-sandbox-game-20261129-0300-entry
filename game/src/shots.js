// shots.js — deterministic screenshot scenes for Tumbleworks.
// ?shot=start  — toolbar + a small built structure at rest
// ?shot=play   — the crate tower mid-collapse, parts in motion
// ?shot=end    — a bridge built across the gap, ball at the goal
// Each preset builds on the default scene, then advances the simulation a
// fixed number of fixed-size steps, so the render is reproducible.
'use strict';

var SHOT_STEPS = 1 / 60;

function applyShot(world, name) {
  if (name === 'play') return shotPlay(world);
  if (name === 'end') return shotEnd(world);
  return shotStart(world);
}

function stepN(world, n) {
  for (var i = 0; i < n; i++) simStep(world.sim, SHOT_STEPS);
}

function shotStart(world) {
  // a small built structure at rest: a second ball on the left bank and
  // two planks stacked as a little ramp on the right bank. Everything is
  // placed clear of the tower and the goal flag so nothing collides,
  // launches, or falls into the gap while it settles.
  worldAddBall(world, 190, GROUND_Y - 18, 18);
  worldAddPlank(world, 1180, GROUND_Y - 8, 120, 0);
  worldAddPlank(world, 1180, GROUND_Y - 30, 120, -0.15);
  stepN(world, 45);
  return 'start';
}

function shotPlay(world) {
  // a heavy ball slams into the tower; capture it mid-collapse
  var ball = worldAddBall(world, 120, GROUND_Y - 150, 22);
  var p = ball.parts[0];
  // give it a fast rightward + slightly downward velocity (verlet: shift prev)
  var vx = 480, vy = 120;
  p.px = p.x - vx * SHOT_STEPS;
  p.py = p.y - vy * SHOT_STEPS;
  // tip the top crate so the collapse reads immediately
  var bodies = world.bodies;
  for (var i = 0; i < bodies.length; i++) {
    if (bodies[i].kind === 'crate' && bodies[i].parts[0].y < GROUND_Y - 100) {
      var top = bodies[i].parts;
      for (var j = 0; j < top.length; j++) {
        top[j].px = top[j].x - 3;
        top[j].py = top[j].y - 1;
      }
    }
  }
  // a plank flies off the seesaw as the wheel rolls
  var wheel = null;
  for (var k = 0; k < bodies.length; k++) if (bodies[k].kind === 'wheel') wheel = bodies[k];
  if (wheel) {
    var wp = wheel.parts[0];
    wp.px = wp.x - 260 * SHOT_STEPS;
  }
  stepN(world, 38);
  return 'play';
}

function shotEnd(world) {
  // a bridge across the gap: two pinned planks meeting in the middle,
  // and the ball already home at the goal flag
  var sim = world.sim;
  var a = simAddParticle(sim, makeParticle(GAP_X1 - 6, GROUND_Y - 7, 7, 0));
  var b = simAddParticle(sim, makeParticle((GAP_X1 + GAP_X2) / 2, GROUND_Y - 7, 7, 1));
  var c = simAddParticle(sim, makeParticle(GAP_X2 + 6, GROUND_Y - 7, 7, 0));
  simAddConstraint(sim, makeConstraint(a, b, 'rod', 1));
  simAddConstraint(sim, makeConstraint(b, c, 'rod', 1));
  world.bodies.push(
    { kind: 'plank', parts: [a, b], len: 126, born: 0 },
    { kind: 'plank', parts: [b, c], len: 126, born: 0 }
  );
  // a rope swing hanging over the gap for extra life
  worldAddRope(world, (GAP_X1 + GAP_X2) / 2, 300, 120);
  // the ball, home at the flag
  var ball = worldAddBall(world, GOAL.x - 8, GROUND_Y - 18, 18);
  var bp = ball.parts[0];
  bp.px = bp.x; bp.py = bp.y;
  stepN(world, 25);
  world.goalReached = true;
  world.goalFlash = 240;
  return 'end';
}
