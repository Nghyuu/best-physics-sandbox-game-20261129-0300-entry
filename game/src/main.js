// main.js — boot + game loop for Tumbleworks.
// Builds the world, applies a ?shot= preset when present, wires the toolbar,
// then runs a fixed-timestep simulation (1/60 s) with rendering each frame.
'use strict';

(function () {
  var canvas = document.getElementById('game');
  var world = makeWorld();
  var renderer = makeRenderer(canvas);

  // screenshot preset from the URL, e.g. ?shot=start
  var params = new URLSearchParams(window.location.search);
  var shot = params.get('shot');
  if (shot) applyShot(world, shot);

  var ui = buildToolbar(world);
  var input = makeInput(world, canvas, ui);
  // exposed for debugging / automated checks (not part of the game UI)
  window.__world = world;
  window.__input = input;

  var last = performance.now();
  var acc = 0;
  var DT = 1 / 60;

  function frame(now) {
    var elapsed = (now - last) / 1000;
    last = now;
    if (elapsed > 0.25) elapsed = 0.25; // tab was hidden: don't spiral
    acc += elapsed;
    var steps = 0;
    while (acc >= DT && steps < 5) {
      worldUpdate(world, DT);
      acc -= DT;
      steps++;
    }
    if (steps === 5) acc = 0;
    render(renderer, world);
    updateStatus(world);
    requestAnimationFrame(frame);
  }

  function updateStatus(world) {
    var el = document.getElementById('status');
    if (!el) return;
    var g = GRAVITIES[world.gravityIndex].name;
    el.textContent =
      'Gravity: ' + g +
      '  ·  Parts: ' + world.sim.particles.length +
      '  ·  ' + (world.paused ? 'PAUSED — Space to resume' : 'Running — Space to pause') +
      (world.goalReached ? '  ·  GOAL REACHED!' : '  ·  Roll a ball to the flag!') +
      (world.ballsLost > 0 ? '  ·  Balls lost in the pit: ' + world.ballsLost : '');
  }

  function buildToolbar(world) {
    var bar = document.getElementById('toolbar');
    var buttons = {};
    var tools = [
      ['ball', 'Ball (1)'], ['crate', 'Crate (2)'], ['plank', 'Plank (3)'],
      ['wheel', 'Wheel (4)'], ['spring', 'Spring (5)'], ['rope', 'Rope (6)'],
      ['pin', 'Pin (7)'], ['grab', 'Grab (8)'], ['eraser', 'Eraser (9)'],
    ];
    for (var i = 0; i < tools.length; i++) {
      (function (tool, label) {
        var b = document.createElement('button');
        b.textContent = label;
        b.className = 'tool';
        b.addEventListener('click', function () { setTool(input, tool); });
        bar.appendChild(b);
        buttons[tool] = b;
      })(tools[i][0], tools[i][1]);
    }

    function actionBtn(label, fn, cls) {
      var b = document.createElement('button');
      b.textContent = label;
      b.className = cls || 'action';
      b.addEventListener('click', fn);
      bar.appendChild(b);
      return b;
    }

    var pauseBtn = actionBtn('Pause', function () { togglePause(input); });
    var gravBtn = actionBtn('Gravity: Earth', function () { cycleGravity(input); });
    actionBtn('Clear', function () { clearWorld(input); });
    actionBtn('Reset', function () { resetWorld(input); });

    var ui = {
      setActiveTool: function (tool) {
        for (var t in buttons) buttons[t].classList.toggle('active', t === tool);
        var hint = document.getElementById('toolhint');
        if (hint) hint.textContent = toolHint(tool);
      },
      setPaused: function (paused) { pauseBtn.textContent = paused ? 'Play' : 'Pause'; },
      setGravity: function (name) { gravBtn.textContent = 'Gravity: ' + name; },
    };
    ui.setActiveTool('ball');
    return ui;
  }

  function toolHint(tool) {
    switch (tool) {
      case 'ball': return 'Click to drop a bouncy ball.';
      case 'crate': return 'Click to drop a wooden crate — stack them!';
      case 'plank': return 'Drag to place a plank at any angle and length.';
      case 'wheel': return 'Click to drop a wheel — it rolls.';
      case 'spring': return 'Click two bodies to connect them with a spring.';
      case 'rope': return 'Click to hang a rope from that point.';
      case 'pin': return 'Click a part to pin it in place, or empty space for an anchor.';
      case 'grab': return 'Drag parts around with the mouse.';
      case 'eraser': return 'Click a part to remove it.';
      default: return '';
    }
  }

  requestAnimationFrame(frame);
})();
