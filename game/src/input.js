// input.js — mouse + keyboard + toolbar for Tumbleworks.
// Tools: Ball, Crate, Plank, Wheel, Spring, Rope, Pin, Grab, Eraser.
// Spring is a two-click tool: click one body (or anchor), then another.
'use strict';

var TOOLS = ['ball', 'crate', 'plank', 'wheel', 'spring', 'rope', 'pin', 'grab', 'eraser'];
var TOOL_LABELS = {
  ball: 'Ball', crate: 'Crate', plank: 'Plank', wheel: 'Wheel',
  spring: 'Spring', rope: 'Rope', pin: 'Pin / Anchor',
  grab: 'Grab', eraser: 'Eraser',
};

function makeInput(world, canvas, ui) {
  var input = {
    world: world, canvas: canvas, ui: ui,
    tool: 'ball',
    mouseDown: false,
    mouseX: 0, mouseY: 0,
    springFrom: null,   // first endpoint particle for the spring tool
    plankFrom: null,    // drag start for the plank tool
  };

  function canvasPos(e) {
    var rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (WORLD_W / rect.width),
      y: (e.clientY - rect.top) * (WORLD_H / rect.height),
    };
  }

  canvas.addEventListener('mousedown', function (e) {
    var pos = canvasPos(e);
    input.mouseDown = true;
    input.mouseX = pos.x; input.mouseY = pos.y;
    handlePress(input, pos.x, pos.y);
  });
  canvas.addEventListener('mousemove', function (e) {
    var pos = canvasPos(e);
    input.mouseX = pos.x; input.mouseY = pos.y;
    if (input.tool === 'grab' && world.sim.grabbed) {
      world.sim.grabX = pos.x; world.sim.grabY = pos.y;
    }
  });
  window.addEventListener('mouseup', function () {
    finishPlankDrag(input);
    input.mouseDown = false;
    if (world.sim.grabbed) world.sim.grabbed = null;
    input.plankFrom = null;
  });

  window.addEventListener('keydown', function (e) {
    if (e.code === 'Space') { e.preventDefault(); togglePause(input); return; }
    var idx = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5',
               'Digit6', 'Digit7', 'Digit8', 'Digit9'].indexOf(e.code);
    if (idx >= 0) setTool(input, TOOLS[idx]);
    else if (e.code === 'KeyG') cycleGravity(input);
    else if (e.code === 'KeyR') resetWorld(input);
    else if (e.code === 'KeyC') clearWorld(input);
  });

  return input;
}

function setTool(input, tool) {
  input.tool = tool;
  input.springFrom = null;
  input.plankFrom = null;
  if (input.ui && input.ui.setActiveTool) input.ui.setActiveTool(tool);
}

function handlePress(input, x, y) {
  var world = input.world, sim = world.sim;
  switch (input.tool) {
    case 'ball':
      worldAddBall(world, x, y, 18);
      break;
    case 'crate':
      worldAddCrate(world, x, y, 44);
      break;
    case 'wheel':
      worldAddWheel(world, x, y, 26);
      break;
    case 'plank':
      // drag to set the plank's length + angle; a plain click drops one flat
      input.plankFrom = { x: x, y: y };
      break;
    case 'rope':
      worldAddRope(world, x, y, 130);
      break;
    case 'pin':
      pinParticle(world, x, y);
      break;
    case 'grab': {
      var p = nearestParticle(world, x, y, 60);
      if (p && p.invMass > 0) {
        p.sleep = 0; // grabbing wakes a sleeping body
        sim.grabbed = p; sim.grabX = x; sim.grabY = y;
      }
      break;
    }
    case 'eraser': {
      var ep = nearestParticle(world, x, y, 50);
      if (ep) {
        var body = bodyOfParticle(world, ep);
        if (body && body.kind !== 'seesaw') removeBody(world, body);
      }
      break;
    }
    case 'spring': {
      var sp = nearestParticle(world, x, y, 60);
      if (!sp) sp = worldAddAnchor(world, x, y).parts[0];
      if (!input.springFrom) {
        input.springFrom = sp;
      } else {
        if (input.springFrom !== sp) worldAddSpring(world, input.springFrom, sp);
        input.springFrom = null;
      }
      break;
    }
  }
}

// called on mouseup after a plank drag: place the plank along the drag line
function finishPlankDrag(input) {
  if (!input.plankFrom || input.tool !== 'plank') return;
  var x0 = input.plankFrom.x, y0 = input.plankFrom.y;
  var x1 = input.mouseX, y1 = input.mouseY;
  var dx = x1 - x0, dy = y1 - y0;
  var len = Math.sqrt(dx * dx + dy * dy);
  if (len < 12) {
    worldAddPlank(input.world, x0, y0, 130, 0);
  } else {
    var clamped = Math.max(40, Math.min(220, len));
    worldAddPlank(input.world, (x0 + x1) / 2, (y0 + y1) / 2, clamped, Math.atan2(dy, dx));
  }
  input.plankFrom = null;
}

function togglePause(input) {
  input.world.paused = !input.world.paused;
  if (input.ui && input.ui.setPaused) input.ui.setPaused(input.world.paused);
}

function cycleGravity(input) {
  var name = worldCycleGravity(input.world);
  if (input.ui && input.ui.setGravity) input.ui.setGravity(name);
}

function resetWorld(input) {
  worldReset(input.world);
  input.springFrom = null;
  input.plankFrom = null;
}

function clearWorld(input) {
  worldClear(input.world);
  input.springFrom = null;
  input.plankFrom = null;
}
