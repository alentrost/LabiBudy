const canvas = document.getElementById("labirint");
const ctx = canvas.getContext("2d");

const btnStart = document.getElementById("btnStart");
const btnReset = document.getElementById("btnReset");
const btnManual = document.getElementById("btnManual");
const speedInput = document.getElementById("speed");
const infoText = document.getElementById("info");
const colorButtons = document.querySelectorAll(".color-dot");

const COLORS = {
  red: { line: "#cc332b", fill: "rgba(204, 51, 43, 0.22)", outfit: "#cc332b", cap: "#a8241d" },
  blue: { line: "#2463a6", fill: "rgba(36, 99, 166, 0.20)", outfit: "#2463a6", cap: "#1a4a7d" },
  amber: { line: "#d67c16", fill: "rgba(214, 124, 22, 0.23)", outfit: "#d67c16", cap: "#ad600c" },
  teal: { line: "#1a8a7d", fill: "rgba(26, 138, 125, 0.21)", outfit: "#1a8a7d", cap: "#12665c" }
};

const SMERI = [
  { key: "N", dr: -1, dc: 0, bit: 1 },
  { key: "E", dr: 0, dc: 1, bit: 2 },
  { key: "S", dr: 1, dc: 0, bit: 4 },
  { key: "W", dr: 0, dc: -1, bit: 8 }
];

function najdiPot() {
  const queue = [MAZE_START];
  const prev = new Map();
  const key = (p) => p.r * 100 + p.c;
  prev.set(key(MAZE_START), null);

  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    if (cur.r === MAZE_END.r && cur.c === MAZE_END.c) break;

    const mask = MAZE_GRID[cur.r][cur.c];
    for (const d of SMERI) {
      if ((mask & d.bit) !== 0) continue;
      const nr = cur.r + d.dr;
      const nc = cur.c + d.dc;
      if (nr < 0 || nr >= MAZE_SIZE || nc < 0 || nc >= MAZE_SIZE) continue;
      const next = { r: nr, c: nc };
      if (!prev.has(key(next))) {
        prev.set(key(next), cur);
        queue.push(next);
      }
    }
  }

  const pot = [];
  let cur = MAZE_END;
  while (cur) {
    pot.push(cur);
    cur = prev.get(key(cur));
  }
  pot.reverse();
  return pot;
}

const solutionPath = najdiPot();

let colorKey = "red";
let mode = "auto";
let running = false;
let finished = false;
let stepFloat = 0;
let speed = Number(speedInput.value);
let walkPhase = 0;
let facing = { dx: 0, dy: 1 };

let manualPath = [MAZE_START];
let manualFrom = MAZE_START;
let manualTo = MAZE_START;
let manualMoveT = 1;
const heldKeys = new Set();

let lastTime = performance.now();

let cssSize = 620;
let cellSize = 18;
let boardX = 28;
let boardY = 34;

function resizeCanvas() {
  const box = canvas.getBoundingClientRect();
  cssSize = Math.max(300, Math.floor(box.width || 620));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(cssSize * dpr);
  canvas.height = Math.round(cssSize * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const padX = Math.max(16, Math.round(cssSize * 0.045));
  const padY = Math.max(28, Math.round(cssSize * 0.056));
  const usable = Math.min(cssSize - padX * 2, cssSize - padY * 2);
  cellSize = Math.floor(usable / MAZE_SIZE);
  const boardPx = cellSize * MAZE_SIZE;
  boardX = Math.floor((cssSize - boardPx) / 2);
  boardY = Math.floor((cssSize - boardPx) / 2);
}

function cellCenter(r, c) {
  return {
    x: boardX + (c + 0.5) * cellSize,
    y: boardY + (r + 0.5) * cellSize
  };
}

function updateUI() {
  if (mode === "manual") {
    btnStart.disabled = true;
    btnManual.textContent = "Samodejno";
    btnManual.classList.add("is-active");
    if (finished) {
      infoText.textContent = `LabiBudy je na cilju! (${manualPath.length} korakov)`;
    } else {
      infoText.textContent = `Ročno (WASD ali puščice) · korak ${manualPath.length}`;
    }
    return;
  }

  btnStart.disabled = false;
  btnManual.textContent = "Ročno";
  btnManual.classList.remove("is-active");

  const curStep = Math.min(solutionPath.length, Math.floor(stepFloat) + 1);
  if (finished) {
    btnStart.textContent = "Ponovi";
    infoText.textContent = `LabiBudy je prispel na cilj · ${solutionPath.length} / ${solutionPath.length} korakov`;
  } else if (running) {
    btnStart.textContent = "Pavza";
    infoText.textContent = `Korak ${curStep} / ${solutionPath.length}`;
  } else {
    btnStart.textContent = stepFloat > 0 ? "Nadaljuj" : "Začni";
    infoText.textContent = `Korak ${curStep} / ${solutionPath.length}`;
  }
}

function resetAll(startImmediately) {
  stepFloat = 0;
  finished = false;
  facing = { dx: 0, dy: 1 };
  manualPath = [MAZE_START];
  manualFrom = MAZE_START;
  manualTo = MAZE_START;
  manualMoveT = 1;
  heldKeys.clear();
  running = Boolean(startImmediately) && mode === "auto";
  updateUI();
}

function tryManualStep(dirKey) {
  if (mode !== "manual" || finished) return false;
  const cur = manualPath[manualPath.length - 1];
  const d = SMERI.find((x) => x.key === dirKey);
  if (!d) return false;
  facing = { dx: d.dc, dy: d.dr };
  if ((MAZE_GRID[cur.r][cur.c] & d.bit) !== 0) return false;

  const nr = cur.r + d.dr;
  const nc = cur.c + d.dc;
  if (nr < 0 || nr >= MAZE_SIZE || nc < 0 || nc >= MAZE_SIZE) return false;

  manualFrom = cur;
  manualTo = { r: nr, c: nc };
  manualMoveT = 0;

  const prev = manualPath.length > 1 ? manualPath[manualPath.length - 2] : null;
  if (prev && prev.r === nr && prev.c === nc) {
    manualPath.pop();
  } else {
    manualPath.push({ r: nr, c: nc });
  }

  if (nr === MAZE_END.r && nc === MAZE_END.c) {
    finished = true;
  }
  updateUI();
  return true;
}

function keyToDir(key) {
  if (key === "ArrowUp" || key === "w" || key === "W") return "N";
  if (key === "ArrowRight" || key === "d" || key === "D") return "E";
  if (key === "ArrowDown" || key === "s" || key === "S") return "S";
  if (key === "ArrowLeft" || key === "a" || key === "A") return "W";
  return null;
}

function draw(nowSec) {
  const boardPx = cellSize * MAZE_SIZE;
  const pal = COLORS[colorKey];

  ctx.fillStyle = "#e7eedf";
  ctx.fillRect(0, 0, cssSize, cssSize);

  ctx.fillStyle = "#f6f0e2";
  ctx.fillRect(boardX, boardY, boardPx, boardPx);

  ctx.strokeStyle = "rgba(130, 118, 92, 0.14)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < MAZE_SIZE; i++) {
    const x = boardX + i * cellSize + 0.5;
    const y = boardY + i * cellSize + 0.5;
    ctx.moveTo(x, boardY);
    ctx.lineTo(x, boardY + boardPx);
    ctx.moveTo(boardX, y);
    ctx.lineTo(boardX + boardPx, y);
  }
  ctx.stroke();

  let pathCells;
  let pos;
  let isWalking = false;

  if (mode === "manual") {
    pathCells = manualPath;
    if (manualMoveT < 1) {
      const a = cellCenter(manualFrom.r, manualFrom.c);
      const b = cellCenter(manualTo.r, manualTo.c);
      pos = {
        x: a.x + (b.x - a.x) * manualMoveT,
        y: a.y + (b.y - a.y) * manualMoveT
      };
      isWalking = true;
    } else {
      const last = manualPath[manualPath.length - 1];
      pos = cellCenter(last.r, last.c);
    }
  } else {
    const maxIdx = solutionPath.length - 1;
    const idx = Math.min(maxIdx, Math.floor(stepFloat));
    const frac = stepFloat - idx;
    pathCells = solutionPath.slice(0, idx + 1);

    const c0 = solutionPath[idx];
    const c1 = solutionPath[Math.min(maxIdx, idx + 1)];
    const a = cellCenter(c0.r, c0.c);
    const b = cellCenter(c1.r, c1.c);
    pos = {
      x: a.x + (b.x - a.x) * frac,
      y: a.y + (b.y - a.y) * frac
    };
    if (c1.r !== c0.r || c1.c !== c0.c) {
      facing = { dx: Math.sign(c1.c - c0.c), dy: Math.sign(c1.r - c0.r) };
    }
    isWalking = running && !finished;
  }

  if (pathCells.length > 0) {
    ctx.fillStyle = pal.fill;
    for (let i = 0; i < pathCells.length; i++) {
      const cell = pathCells[i];
      ctx.fillRect(
        boardX + cell.c * cellSize + 1,
        boardY + cell.r * cellSize + 1,
        cellSize - 2,
        cellSize - 2
      );
    }

    ctx.save();
    ctx.strokeStyle = pal.line;
    ctx.lineWidth = Math.max(2.6, cellSize * 0.25);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();

    const entry = cellCenter(MAZE_START.r, MAZE_START.c);
    ctx.moveTo(entry.x, boardY - 3);
    ctx.lineTo(entry.x, entry.y);

    for (let i = 1; i < pathCells.length; i++) {
      const pt = cellCenter(pathCells[i].r, pathCells[i].c);
      ctx.lineTo(pt.x, pt.y);
    }
    ctx.lineTo(pos.x, pos.y);

    if (finished) {
      const exit = cellCenter(MAZE_END.r, MAZE_END.c);
      ctx.lineTo(exit.x, boardY + boardPx + 4);
    }
    ctx.stroke();
    ctx.restore();
  }

  drawHedgeWalls();

  const startCenter = cellCenter(MAZE_START.r, MAZE_START.c);
  const endCenter = cellCenter(MAZE_END.r, MAZE_END.c);

  ctx.save();
  ctx.font = "700 11px 'Trebuchet MS', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "#243b27";
  ctx.fillText("START ↓", startCenter.x, boardY - 10);
  ctx.fillStyle = finished ? pal.line : "#243b27";
  ctx.fillText(finished ? "CILJ!" : "↓ CILJ", endCenter.x, boardY + boardPx + 18);
  ctx.restore();

  if (!finished) {
    drawGoalFlag(endCenter.x, endCenter.y, nowSec);
  }

  drawPerson(pos.x, pos.y, pal, isWalking, nowSec);
}

function drawHedgeWalls() {
  const wThick = Math.max(2.4, cellSize * 0.15);

  ctx.save();
  ctx.strokeStyle = "#1f3a24";
  ctx.lineWidth = wThick;
  ctx.lineCap = "square";
  traceWalls();
  ctx.stroke();

  ctx.strokeStyle = "#345d3b";
  ctx.lineWidth = Math.max(1, wThick * 0.45);
  traceWalls();
  ctx.stroke();
  ctx.restore();
}

function traceWalls() {
  ctx.beginPath();
  for (let r = 0; r < MAZE_SIZE; r++) {
    const y0 = boardY + r * cellSize;
    const y1 = y0 + cellSize;
    for (let c = 0; c < MAZE_SIZE; c++) {
      const m = MAZE_GRID[r][c];
      const x0 = boardX + c * cellSize;
      const x1 = x0 + cellSize;
      if (m & 1) {
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y0);
      }
      if (m & 8) {
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0, y1);
      }
      if (r === MAZE_SIZE - 1 && (m & 4)) {
        ctx.moveTo(x0, y1);
        ctx.lineTo(x1, y1);
      }
      if (c === MAZE_SIZE - 1 && (m & 2)) {
        ctx.moveTo(x1, y0);
        ctx.lineTo(x1, y1);
      }
    }
  }
}

function drawGoalFlag(cx, cy, nowSec) {
  const s = cellSize;
  const wave = Math.sin(nowSec * 5) * 1.2;
  ctx.save();
  ctx.strokeStyle = "#243b27";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.12, cy + s * 0.34);
  ctx.lineTo(cx - s * 0.12, cy - s * 0.32);
  ctx.stroke();

  ctx.fillStyle = "#cc332b";
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.1, cy - s * 0.32);
  ctx.lineTo(cx + s * 0.32, cy - s * 0.18 + wave);
  ctx.lineTo(cx - s * 0.1, cy - s * 0.02);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPerson(x, y, pal, isWalking, nowSec) {
  const u = Math.max(13, cellSize) * 0.064;
  const stride = isWalking ? Math.sin(walkPhase) : 0;
  const hop = finished ? Math.abs(Math.sin(nowSec * 7)) * 3 : Math.abs(stride) * 1.1;
  const py = y - hop;

  ctx.save();

  ctx.fillStyle = "rgba(31, 49, 34, 0.25)";
  ctx.beginPath();
  ctx.ellipse(x, y + 6.5 * u, 4.8 * u, 2.1 * u, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#1f2922";
  ctx.lineWidth = Math.max(1.8, 1.9 * u);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - 1.8 * u, py + 2.8 * u);
  ctx.lineTo(x - 2.1 * u, py + (5.8 + stride * 1.5) * u);
  ctx.moveTo(x + 1.8 * u, py + 2.8 * u);
  ctx.lineTo(x + 2.1 * u, py + (5.8 - stride * 1.5) * u);
  ctx.stroke();

  ctx.strokeStyle = pal.cap;
  ctx.lineWidth = Math.max(1.6, 1.6 * u);
  ctx.beginPath();
  if (finished) {
    ctx.moveTo(x - 3.2 * u, py + 0.2 * u);
    ctx.lineTo(x - 5.8 * u, py - 3.4 * u);
    ctx.moveTo(x + 3.2 * u, py + 0.2 * u);
    ctx.lineTo(x + 5.8 * u, py - 3.4 * u);
  } else {
    ctx.moveTo(x - 3.2 * u, py + 0.4 * u);
    ctx.lineTo(x - 5.0 * u, py + (2.8 - stride * 1.3) * u);
    ctx.moveTo(x + 3.2 * u, py + 0.4 * u);
    ctx.lineTo(x + 5.0 * u, py + (2.8 + stride * 1.3) * u);
  }
  ctx.stroke();

  ctx.fillStyle = pal.outfit;
  ctx.strokeStyle = "#1f2922";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x - 3.5 * u, py - 1.0 * u, 7.0 * u, 4.8 * u, 2.2 * u);
  ctx.fill();
  ctx.stroke();

  const headY = py - 4.1 * u;
  const headR = 3.5 * u;
  ctx.fillStyle = "#f7cda6";
  ctx.beginPath();
  ctx.arc(x, headY, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = pal.cap;
  ctx.beginPath();
  ctx.arc(x, headY - 0.5 * u, headR + 0.2 * u, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const brimDir = facing.dx !== 0 ? facing.dx : 1;
  ctx.strokeStyle = "#1f2922";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(x - headR, headY - 0.5 * u);
  ctx.lineTo(x + headR + brimDir * 1.4 * u, headY - 0.5 * u);
  ctx.stroke();

  const lookX = facing.dx * 0.9 * u;
  const lookY = facing.dy * 0.5 * u;
  ctx.fillStyle = "#1f2922";
  ctx.beginPath();
  ctx.arc(x - 1.2 * u + lookX, headY + 0.8 * u + lookY, Math.max(0.9, 0.72 * u), 0, Math.PI * 2);
  ctx.arc(x + 1.2 * u + lookX, headY + 0.8 * u + lookY, Math.max(0.9, 0.72 * u), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function loop(ts) {
  const dt = Math.min(0.05, (ts - lastTime) / 1000);
  lastTime = ts;

  if (mode === "auto" && running && !finished) {
    stepFloat += speed * dt;
    walkPhase += Math.max(10, speed * 1.1) * dt;
    if (stepFloat >= solutionPath.length - 1) {
      stepFloat = solutionPath.length - 1;
      finished = true;
      running = false;
    }
    updateUI();
  } else if (mode === "manual") {
    if (manualMoveT < 1) {
      manualMoveT = Math.min(1, manualMoveT + dt * 11);
      walkPhase += 18 * dt;
    }
    if (manualMoveT >= 1 && !finished && heldKeys.size > 0) {
      for (const k of heldKeys) {
        const dir = keyToDir(k);
        if (dir && tryManualStep(dir)) break;
      }
    }
  }

  draw(ts / 1000);
  requestAnimationFrame(loop);
}

btnStart.addEventListener("click", () => {
  if (mode !== "auto") return;
  if (finished) {
    resetAll(true);
  } else {
    running = !running;
    updateUI();
  }
});

btnReset.addEventListener("click", () => resetAll(false));

btnManual.addEventListener("click", () => {
  mode = mode === "auto" ? "manual" : "auto";
  btnManual.blur();
  resetAll(false);
});

speedInput.addEventListener("input", () => {
  speed = Number(speedInput.value);
});

colorButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    colorKey = btn.dataset.color;
    colorButtons.forEach((b) => b.classList.toggle("selected", b === btn));
  });
});

window.addEventListener("keydown", (e) => {
  const dir = keyToDir(e.key);
  if (dir) {
    e.preventDefault();
    if (mode !== "manual") {
      mode = "manual";
      resetAll(false);
    }
    heldKeys.add(e.key);
    if (manualMoveT >= 1) {
      tryManualStep(dir);
    }
    return;
  }

  if (e.code === "Space" && mode === "auto" && e.target.tagName !== "BUTTON" && e.target.tagName !== "INPUT") {
    e.preventDefault();
    btnStart.click();
  }
});

window.addEventListener("keyup", (e) => {
  heldKeys.delete(e.key);
});

window.addEventListener("blur", () => {
  heldKeys.clear();
});

window.addEventListener("resize", resizeCanvas);

resizeCanvas();
updateUI();
requestAnimationFrame(loop);

setTimeout(() => {
  if (mode === "auto" && !running && !finished && stepFloat === 0) {
    running = true;
    updateUI();
  }
}, 400);
