/* ============================================================
   MEMORY GAUNTLET — game.js
   Vanilla JS, Web Audio API, no dependencies
   ============================================================ */

'use strict';

// ===== AUDIO ENGINE =====
const Audio = (() => {
  let ctx = null;
  function getCtx() {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    return ctx;
  }
  function tone(freq, duration = 0.15, type = 'sine', vol = 0.3) {
    try {
      const c = getCtx();
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.connect(gain); gain.connect(c.destination);
      osc.type = type; osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, c.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
      osc.start(c.currentTime);
      osc.stop(c.currentTime + duration);
    } catch(e) {}
  }
  function chord(freqs, dur = 0.2, type = 'sine') {
    freqs.forEach(f => tone(f, dur, type, 0.15));
  }
  function success() { chord([523, 659, 784], 0.3, 'sine'); setTimeout(() => chord([784, 988], 0.4), 200); }
  function fail() { tone(180, 0.3, 'sawtooth', 0.3); setTimeout(() => tone(140, 0.4, 'sawtooth', 0.2), 150); }
  function click() { tone(800, 0.05, 'square', 0.1); }
  function countdown() { tone(440, 0.1, 'sine', 0.2); }
  function countdownGo() { chord([523, 784, 1046], 0.4, 'sine'); }
  function numpadPress() { tone(600, 0.08, 'triangle', 0.15); }
  function correct() { tone(880, 0.15, 'sine', 0.25); }
  function wrong() { tone(220, 0.25, 'sawtooth', 0.3); }

  const colorFreqs = { red:260, blue:330, green:392, yellow:494, orange:311, purple:415, cyan:554, pink:622 };
  function colorTone(color) {
    const f = colorFreqs[color] || 440;
    tone(f, 0.2, 'sine', 0.3);
  }
  return { tone, chord, success, fail, click, countdown, countdownGo, numpadPress, correct, wrong, colorTone };
})();

// ===== PARTICLE BACKGROUND =====
const Particles = (() => {
  const canvas = document.getElementById('bg-canvas');
  const ctx = canvas.getContext('2d');
  let stars = [], W, H;

  function resize() {
    W = canvas.width = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }
  function init() {
    resize();
    stars = Array.from({length: 120}, () => ({
      x: Math.random() * W, y: Math.random() * H,
      r: Math.random() * 1.5 + 0.3,
      alpha: Math.random() * 0.6 + 0.1,
      vx: (Math.random() - 0.5) * 0.15,
      vy: (Math.random() - 0.5) * 0.15,
      twinkle: Math.random() * Math.PI * 2,
      speed: Math.random() * 0.02 + 0.005
    }));
  }
  function draw() {
    ctx.clearRect(0, 0, W, H);
    stars.forEach(s => {
      s.twinkle += s.speed;
      const a = s.alpha * (0.5 + 0.5 * Math.sin(s.twinkle));
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(79,195,247,${a})`;
      ctx.fill();
      s.x += s.vx; s.y += s.vy;
      if (s.x < 0) s.x = W; if (s.x > W) s.x = 0;
      if (s.y < 0) s.y = H; if (s.y > H) s.y = 0;
    });
    requestAnimationFrame(draw);
  }
  window.addEventListener('resize', resize);
  init(); draw();
  return {};
})();

// ===== GAME STATE =====
const State = {
  gameOrder: [],
  currentGameIndex: 0,
  scores: { colorflash: 0, maze: 0, codevault: 0 },
  combo: 0,
  multiplier: 1,
  highScore: parseInt(localStorage.getItem('mg_highscore') || '0'),
};

function totalScore() {
  return State.scores.colorflash + State.scores.maze + State.scores.codevault;
}
function comboMultiplier(combo) {
  if (combo >= 4) return 2;
  if (combo >= 2) return 1.5;
  return 1;
}

// ===== SCREEN MANAGER =====
const screens = {
  landing: document.getElementById('screen-landing'),
  transition: document.getElementById('screen-transition'),
  colorflash: document.getElementById('screen-colorflash'),
  maze: document.getElementById('screen-maze'),
  codevault: document.getElementById('screen-codevault'),
  final: document.getElementById('screen-final'),
};

function showScreen(name) {
  Object.entries(screens).forEach(([k, el]) => {
    if (k === name) { el.classList.add('active'); el.classList.remove('fade-out'); }
    else { el.classList.remove('active'); }
  });
}

function transitionTo(name, delay = 0) {
  return new Promise(res => {
    setTimeout(() => { showScreen(name); res(); }, delay);
  });
}

// ===== GLITCH EFFECT =====
function glitchEffect() {
  const el = document.createElement('div');
  el.className = 'glitch-overlay';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 400);
}

function shakeElement(el) {
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}

// ===== SCORE COUNTER ANIMATION =====
function animateCount(el, from, to, duration = 600) {
  const start = performance.now();
  function step(now) {
    const t = Math.min(1, (now - start) / duration);
    const ease = t < 0.5 ? 2*t*t : -1+(4-2*t)*t;
    el.textContent = Math.round(from + (to - from) * ease);
    if (t < 1) requestAnimationFrame(step);
    else el.textContent = to;
  }
  requestAnimationFrame(step);
}

// ===== LANDING =====
function initLanding() {
  const hs = document.getElementById('landing-high-score');
  if (State.highScore > 0) hs.textContent = `HIGH SCORE: ${State.highScore}`;
  document.getElementById('btn-start').onclick = () => { Audio.click(); startGame(); };
}

// ===== GAME FLOW =====
function startGame() {
  State.gameOrder = shuffle(['colorflash', 'maze', 'codevault']);
  State.currentGameIndex = 0;
  State.scores = { colorflash: 0, maze: 0, codevault: 0 };
  State.combo = 0;
  State.multiplier = 1;
  nextGame();
}

function nextGame() {
  if (State.currentGameIndex >= 3) { showFinal(); return; }
  const gameName = State.gameOrder[State.currentGameIndex];
  showTransition(gameName);
}

const gameDescriptions = {
  colorflash: 'Watch the color sequence, then repeat it in order.',
  maze: 'Memorize the path through the maze, then navigate it.',
  codevault: 'Memorize the digit code, then enter it on the keypad.',
};
const gameDisplayNames = { colorflash: 'COLOR FLASH', maze: 'MAZE SPRINT', codevault: 'CODE VAULT' };

function showTransition(gameName) {
  document.getElementById('transition-game-name').textContent = gameDisplayNames[gameName];
  document.getElementById('transition-game-desc').textContent = gameDescriptions[gameName];
  document.getElementById('transition-score').textContent = `SCORE SO FAR: ${totalScore()}`;
  showScreen('transition');
  let count = 3;
  const cdEl = document.getElementById('transition-countdown');
  cdEl.textContent = count;
  cdEl.style.animation = 'none'; void cdEl.offsetWidth; cdEl.style.animation = 'countdown-pulse 1s ease-out';
  Audio.countdown();
  const interval = setInterval(() => {
    count--;
    if (count > 0) {
      cdEl.textContent = count;
      cdEl.style.animation = 'none'; void cdEl.offsetWidth; cdEl.style.animation = 'countdown-pulse 1s ease-out';
      Audio.countdown();
    } else {
      clearInterval(interval);
      Audio.countdownGo();
      launchGame(gameName);
    }
  }, 1000);
}

function launchGame(name) {
  showScreen(name);
  if (name === 'colorflash') ColorFlash.start();
  else if (name === 'maze') MazeSprint.start();
  else if (name === 'codevault') CodeVault.start();
}

function onGameComplete(name) {
  State.currentGameIndex++;
  State.combo = 0; State.multiplier = 1;
  setTimeout(() => nextGame(), 600);
}

// ===== UTILITIES =====
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function sleep(ms) { return new Promise(res => setTimeout(res, ms)); }

// ===== GAME 1: COLOR FLASH =====
const ColorFlash = (() => {
  const COLORS = ['red','blue','green','yellow','orange','purple','cyan','pink'];
  const ROUND_SEQLENS = [2, 3, 4, 5, 6];
  let round, sequence, playerInput, phase, gameScore, roundStartTime;
  let wrongCount;

  function start() {
    round = 0; gameScore = 0;
    buildGrid();
    nextRound();
  }

  function buildGrid() {
    const grid = document.getElementById('cf-grid');
    grid.innerHTML = '';
    COLORS.forEach(color => {
      const tile = document.createElement('div');
      tile.className = 'color-tile';
      tile.dataset.color = color;
      tile.addEventListener('click', () => onTileClick(color));
      tile.addEventListener('touchstart', e => { e.preventDefault(); onTileClick(color); }, {passive:false});
      grid.appendChild(tile);
    });
  }

  function updateUI() {
    document.getElementById('cf-round-info').textContent = `ROUND ${round+1}/5`;
    document.getElementById('cf-score').textContent = gameScore;
    const mult = comboMultiplier(State.combo);
    document.getElementById('cf-combo').textContent = mult > 1 ? `COMBO x${mult}` : '';
  }

  function setStatus(text, color) {
    const el = document.getElementById('cf-status');
    el.textContent = text;
    el.style.color = color || '';
  }

  async function nextRound() {
    if (round >= 5) { State.scores.colorflash = gameScore; onGameComplete('colorflash'); return; }
    phase = 'showing';
    wrongCount = 0;
    const seqLen = ROUND_SEQLENS[round];
    sequence = Array.from({length: seqLen}, () => COLORS[Math.floor(Math.random() * COLORS.length)]);
    playerInput = [];
    updateUI();
    setDots(seqLen, [], []);
    setTilesEnabled(false);
    setStatus('WATCH SEQUENCE...', '#4fc3f7');
    await sleep(800);
    await showSequence();
    phase = 'input';
    setTilesEnabled(true);
    setStatus('YOUR TURN — REPEAT THE SEQUENCE', '#bb86fc');
    roundStartTime = performance.now();
  }

  async function showSequence() {
    for (let i = 0; i < sequence.length; i++) {
      await sleep(300);
      const color = sequence[i];
      Audio.colorTone(color);
      flashTile(color, 600);
      await sleep(700);
    }
  }

  function flashTile(color, duration) {
    const tile = document.querySelector(`.color-tile[data-color="${color}"]`);
    if (!tile) return;
    tile.classList.add('active');
    setTimeout(() => tile.classList.remove('active'), duration);
  }

  function setTilesEnabled(enabled) {
    document.querySelectorAll('.color-tile').forEach(t => {
      t.style.pointerEvents = enabled ? '' : 'none';
    });
  }

  function setDots(total, correct, wrong) {
    const container = document.getElementById('cf-sequence-dots');
    container.innerHTML = '';
    for (let i = 0; i < total; i++) {
      const dot = document.createElement('div');
      dot.className = 'seq-dot';
      if (i < correct.length) dot.classList.add('correct');
      else if (wrong.includes(i)) dot.classList.add('wrong');
      else if (i < playerInput.length) dot.classList.add('filled');
      container.appendChild(dot);
    }
  }

  function onTileClick(color) {
    if (phase !== 'input') return;
    Audio.colorTone(color);
    const tile = document.querySelector(`.color-tile[data-color="${color}"]`);
    tile.classList.add('correct-flash');
    setTimeout(() => tile.classList.remove('correct-flash'), 300);

    const expected = sequence[playerInput.length];
    playerInput.push(color);

    if (color === expected) {
      setDots(sequence.length, Array.from({length: playerInput.length}, (_,i)=>i), []);
      if (playerInput.length === sequence.length) {
        // Correct sequence!
        phase = 'done';
        setTilesEnabled(false);
        const elapsed = (performance.now() - roundStartTime) / 1000;
        const timeBonus = elapsed < sequence.length * 3 ? Math.max(0, Math.round((sequence.length * 3 - elapsed) * 20)) : 0;
        State.combo++;
        const mult = comboMultiplier(State.combo);
        const pts = Math.round((100 + timeBonus) * mult) - wrongCount * 10;
        gameScore += Math.max(0, pts);
        updateUI();
        Audio.success();
        setStatus(`✓ CORRECT! +${Math.max(0, pts)}pts`, '#69f0ae');
        round++;
        setTimeout(nextRound, 1200);
      }
    } else {
      // Wrong
      wrongCount++;
      State.combo = 0;
      Audio.fail();
      glitchEffect();
      shakeElement(document.getElementById('screen-colorflash'));
      const wrongIdx = playerInput.length - 1;
      setDots(sequence.length, Array.from({length: wrongIdx}, (_,i)=>i), [wrongIdx]);
      flashTile(color, 400);
      tile.style.filter = 'brightness(1) saturate(0.3) hue-rotate(0deg)';
      setTimeout(() => tile.style.filter = '', 400);
      gameScore = Math.max(0, gameScore - 10);
      updateUI();
      setStatus('✗ WRONG — TRY AGAIN', '#ff5252');
      // Reset player input but keep sequence
      playerInput = [];
      setTimeout(() => {
        setStatus('YOUR TURN — REPEAT THE SEQUENCE', '#bb86fc');
        setDots(sequence.length, [], []);
      }, 600);
    }
  }

  return { start };
})();

// ===== GAME 2: MAZE SPRINT =====
const MazeSprint = (() => {
  const MAZE_SIZES = [7, 7, 9];
  let round, gameScore, maze, size, path, playerPos, playerPath, phase;
  let timerInterval, timeLeft;
  let wrongCount;

  function start() {
    round = 0; gameScore = 0;
    nextRound();
  }

  function nextRound() {
    if (round >= 3) { State.scores.maze = gameScore; onGameComplete('maze'); return; }
    size = MAZE_SIZES[round];
    wrongCount = 0;
    document.getElementById('maze-round-info').textContent = `ROUND ${round+1}/3`;
    document.getElementById('maze-score').textContent = gameScore;
    document.getElementById('maze-combo').textContent = '';
    generateMaze();
    drawMaze(false);
    startMemorize();
  }

  function generateMaze() {
    // Initialize all walls
    maze = Array.from({length: size}, () => Array(size).fill(1));
    path = [];
    // Recursive backtracker from (0,0) to reach (size-1,size-1)
    const visited = Array.from({length: size}, () => Array(size).fill(false));
    function carve(r, c) {
      visited[r][c] = true;
      maze[r][c] = 0;
      const dirs = shuffle([[0,2],[2,0],[0,-2],[-2,0]]);
      for (const [dr, dc] of dirs) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && !visited[nr][nc]) {
          maze[r + dr/2][c + dc/2] = 0;
          carve(nr, nc);
        }
      }
    }
    // Work on odd-indexed cells for classic maze
    const mazeSize = size % 2 === 0 ? size - 1 : size;
    maze = Array.from({length: size}, () => Array(size).fill(1));
    const vis2 = Array.from({length: size}, () => Array(size).fill(false));
    function carve2(r, c) {
      vis2[r][c] = true;
      maze[r][c] = 0;
      const dirs = shuffle([[0,2],[2,0],[0,-2],[-2,0]]);
      for (const [dr, dc] of dirs) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size && !vis2[nr][nc]) {
          maze[r + Math.floor(dr/2)][c + Math.floor(dc/2)] = 0;
          carve2(nr, nc);
        }
      }
    }
    carve2(0, 0);
    maze[0][0] = 0;
    maze[size-1][size-1] = 0;

    // Find path via BFS
    path = bfsPath(maze, size);
    // Ensure path exists
    if (!path || path.length === 0) {
      // Force clear path to end
      for (let i = 0; i < size; i++) { maze[i][i] = 0; maze[i][Math.min(i+1,size-1)] = 0; }
      path = bfsPath(maze, size) || [[0,0],[size-1,size-1]];
    }
  }

  function bfsPath(maze, size) {
    const queue = [[0, 0, [[0,0]]]];
    const visited = Array.from({length:size}, ()=>Array(size).fill(false));
    visited[0][0] = true;
    while (queue.length) {
      const [r, c, p] = queue.shift();
      if (r === size-1 && c === size-1) return p;
      for (const [dr,dc] of [[0,1],[1,0],[0,-1],[-1,0]]) {
        const nr = r+dr, nc = c+dc;
        if (nr>=0&&nr<size&&nc>=0&&nc<size&&!visited[nr][nc]&&maze[nr][nc]===0) {
          visited[nr][nc] = true;
          queue.push([nr, nc, [...p, [nr,nc]]]);
        }
      }
    }
    return null;
  }

  function drawMaze(showPath) {
    const grid = document.getElementById('maze-grid');
    grid.innerHTML = '';
    const cellSize = Math.min(36, Math.floor((window.innerWidth - 80) / size));
    grid.style.gridTemplateColumns = `repeat(${size}, ${cellSize}px)`;
    grid.style.gap = '2px';

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const cell = document.createElement('div');
        cell.className = 'maze-cell';
        cell.style.width = cellSize + 'px';
        cell.style.height = cellSize + 'px';
        cell.dataset.r = r; cell.dataset.c = c;
        if (maze[r][c] === 1) cell.classList.add('wall');
        else {
          cell.classList.add('path');
          if (r === 0 && c === 0) cell.classList.add('start');
          else if (r === size-1 && c === size-1) cell.classList.add('end');
          if (showPath && isOnPath(r,c)) cell.classList.add('highlight-path');
          cell.addEventListener('click', () => onCellClick(r, c));
          cell.addEventListener('touchstart', e => { e.preventDefault(); onCellClick(r, c); }, {passive:false});
        }
        grid.appendChild(cell);
      }
    }
  }

  function isOnPath(r, c) { return path.some(([pr,pc]) => pr===r && pc===c); }
  function getCellEl(r, c) { return document.querySelector(`.maze-cell[data-r="${r}"][data-c="${c}"]`); }

  async function startMemorize() {
    phase = 'memorize';
    document.getElementById('maze-phase-text').textContent = 'MEMORIZE';
    document.getElementById('maze-phase-text').style.color = '#69f0ae';
    drawMaze(false);
    // Animate path cell by cell
    await sleep(400);
    for (const [r,c] of path) {
      const el = getCellEl(r,c);
      if (el) el.classList.add('highlight-path');
      await sleep(80);
    }
    // Countdown timer
    timeLeft = 10;
    document.getElementById('maze-phase-timer').textContent = timeLeft;
    timerInterval = setInterval(() => {
      timeLeft--;
      document.getElementById('maze-phase-timer').textContent = timeLeft > 0 ? timeLeft : '';
      if (timeLeft <= 0) { clearInterval(timerInterval); startNavigate(); }
    }, 1000);
  }

  function startNavigate() {
    phase = 'navigate';
    document.getElementById('maze-phase-text').textContent = 'NAVIGATE';
    document.getElementById('maze-phase-text').style.color = '#4fc3f7';
    document.getElementById('maze-phase-timer').textContent = '';
    drawMaze(false); // hide path
    playerPos = [0, 0];
    playerPath = [[0,0]];
    getCellEl(0, 0)?.classList.add('current');
    timeLeft = size * 4;
    document.getElementById('maze-phase-timer').textContent = timeLeft;
    timerInterval = setInterval(() => {
      timeLeft--;
      document.getElementById('maze-phase-timer').textContent = timeLeft > 0 ? timeLeft : '0';
      if (timeLeft <= 0) {
        clearInterval(timerInterval);
        failRound();
      }
    }, 1000);
  }

  function onCellClick(r, c) {
    if (phase !== 'navigate') return;
    const [pr, pc] = playerPos;
    // Must be adjacent
    const dr = Math.abs(r-pr), dc = Math.abs(c-pc);
    if (!((dr===1&&dc===0)||(dr===0&&dc===1))) return;
    if (maze[r][c] === 1) return;

    if (isOnPath(r, c)) {
      // Check it's the next step
      const pathIdx = path.findIndex(([pr2,pc2]) => pr2===pr && pc2===pc);
      const nextStep = path[pathIdx + 1];
      if (nextStep && nextStep[0] === r && nextStep[1] === c) {
        // Correct
        Audio.correct();
        getCellEl(pr,pc)?.classList.remove('current');
        getCellEl(pr,pc)?.classList.add('player-path');
        playerPos = [r, c];
        playerPath.push([r, c]);
        getCellEl(r,c)?.classList.add('current');
        State.combo++;
        document.getElementById('maze-combo').textContent = comboMultiplier(State.combo) > 1 ? `COMBO x${comboMultiplier(State.combo)}` : '';
        if (r === size-1 && c === size-1) {
          clearInterval(timerInterval);
          phase = 'done';
          completeRound();
        }
      } else {
        wrongStep(r, c);
      }
    } else {
      wrongStep(r, c);
    }
  }

  function wrongStep(r, c) {
    wrongCount++;
    State.combo = 0;
    Audio.wrong();
    glitchEffect();
    const el = getCellEl(r, c);
    if (el) {
      el.classList.add('wrong-cell');
      setTimeout(() => el.classList.remove('wrong-cell'), 500);
    }
    gameScore = Math.max(0, gameScore - 15);
    document.getElementById('maze-score').textContent = gameScore;
  }

  function completeRound() {
    const timeBonus = Math.max(0, timeLeft * 15);
    const mult = comboMultiplier(State.combo);
    const pts = Math.round((200 + timeBonus) * mult);
    gameScore += pts;
    document.getElementById('maze-score').textContent = gameScore;
    Audio.success();
    document.getElementById('maze-phase-text').textContent = 'COMPLETE!';
    document.getElementById('maze-phase-text').style.color = '#69f0ae';
    round++;
    setTimeout(nextRound, 1200);
  }

  function failRound() {
    phase = 'done';
    Audio.fail();
    document.getElementById('maze-phase-text').textContent = 'TIME UP!';
    document.getElementById('maze-phase-text').style.color = '#ff5252';
    round++;
    setTimeout(nextRound, 1200);
  }

  return { start };
})();

// ===== GAME 3: CODE VAULT =====
const CodeVault = (() => {
  const DIGIT_COUNTS = [4, 5, 6, 7, 8];
  let round, gameScore, code, playerInput, phase, wrongCount;

  function start() {
    round = 0; gameScore = 0;
    setupNumpad();
    nextRound();
  }

  function setupNumpad() {
    document.querySelectorAll('.numpad-btn').forEach(btn => {
      btn.onclick = () => onNumpad(btn.dataset.val);
      btn.addEventListener('touchstart', e => { e.preventDefault(); onNumpad(btn.dataset.val); }, {passive:false});
    });
  }

  async function nextRound() {
    if (round >= 5) { State.scores.codevault = gameScore; onGameComplete('codevault'); return; }
    const digits = DIGIT_COUNTS[round];
    code = Array.from({length: digits}, () => String(randInt(0, 9)));
    playerInput = [];
    wrongCount = 0;
    phase = 'show';
    document.getElementById('cv-round-info').textContent = `ROUND ${round+1}/5`;
    document.getElementById('cv-score').textContent = gameScore;
    document.getElementById('cv-combo').textContent = '';
    buildInputSlots(digits);
    setNumpadEnabled(false);

    // Build digit display
    const digsEl = document.getElementById('cv-digits');
    digsEl.innerHTML = '';
    code.forEach(d => {
      const span = document.createElement('span');
      span.className = 'vault-digit';
      span.textContent = d;
      digsEl.appendChild(span);
    });

    document.getElementById('cv-vault-label').textContent = 'VAULT SEQUENCE';
    setStatus('MEMORIZE...', '#69f0ae');
    await sleep(400);

    // Fade in digits one by one
    const digitEls = digsEl.querySelectorAll('.vault-digit');
    for (const el of digitEls) {
      el.classList.add('visible');
      Audio.tone(400 + Math.random() * 200, 0.1, 'sine', 0.1);
      await sleep(180);
    }

    // Show for display time
    const showTime = digits * 0.7 * 1000;
    await sleep(showTime);

    // Fade out all at once
    digitEls.forEach(el => el.classList.remove('visible'));
    await sleep(400);

    phase = 'input';
    setNumpadEnabled(true);
    setStatus('ENTER THE CODE', '#4fc3f7');
    document.getElementById('cv-vault-label').textContent = 'ENTER CODE';
  }

  function buildInputSlots(count) {
    const slots = document.getElementById('cv-input-slots');
    slots.innerHTML = '';
    for (let i = 0; i < count; i++) {
      const slot = document.createElement('div');
      slot.className = 'input-slot' + (i === 0 ? ' cursor-active' : '');
      slot.dataset.idx = i;
      slots.appendChild(slot);
    }
  }

  function updateInputSlots() {
    const slots = document.querySelectorAll('.input-slot');
    slots.forEach((slot, i) => {
      slot.textContent = i < playerInput.length ? playerInput[i] : '';
      slot.className = 'input-slot';
      if (i < playerInput.length) slot.classList.add('filled');
      else if (i === playerInput.length) slot.classList.add('cursor-active');
    });
  }

  function setNumpadEnabled(enabled) {
    document.querySelectorAll('.numpad-btn').forEach(b => { b.disabled = !enabled; b.style.opacity = enabled ? '' : '0.4'; });
  }

  function setStatus(text, color) {
    const el = document.getElementById('cv-status');
    el.textContent = text; el.style.color = color || '';
    el.className = 'vault-status';
  }

  async function onNumpad(val) {
    if (phase !== 'input') return;
    Audio.numpadPress();
    const btn = document.querySelector(`.numpad-btn[data-val="${val}"]`);
    if (btn) {
      btn.classList.add('pressed');
      setTimeout(() => btn.classList.remove('pressed'), 150);
    }

    if (val === 'clear') { playerInput = []; updateInputSlots(); return; }
    if (val === 'del') { playerInput.pop(); updateInputSlots(); return; }
    if (playerInput.length >= code.length) return;
    playerInput.push(val);
    updateInputSlots();

    if (playerInput.length === code.length) {
      phase = 'checking';
      setNumpadEnabled(false);
      await decryptAnimation();

      if (playerInput.join('') === code.join('')) {
        State.combo++;
        const mult = comboMultiplier(State.combo);
        const pts = Math.round((150 + 50) * mult);
        gameScore += pts;
        document.getElementById('cv-score').textContent = gameScore;
        document.getElementById('cv-combo').textContent = mult > 1 ? `COMBO x${mult}` : '';
        Audio.success();
        setStatus(`✓ UNLOCKED! +${pts}pts`, '#69f0ae');
        round++;
        setTimeout(nextRound, 1200);
      } else {
        wrongCount++;
        State.combo = 0;
        gameScore = Math.max(0, gameScore - 20);
        document.getElementById('cv-score').textContent = gameScore;
        Audio.fail();
        glitchEffect();
        shakeElement(document.getElementById('cv-input-slots'));
        setStatus('✗ WRONG CODE — RETRY', '#ff5252');
        // Show correct answer briefly
        const digsEl = document.getElementById('cv-digits');
        const digitEls = digsEl.querySelectorAll('.vault-digit');
        digitEls.forEach(el => el.classList.add('visible'));
        await sleep(1500);
        digitEls.forEach(el => el.classList.remove('visible'));
        playerInput = [];
        phase = 'input';
        setNumpadEnabled(true);
        updateInputSlots();
        setStatus('ENTER THE CODE', '#4fc3f7');
      }
    }
  }

  async function decryptAnimation() {
    const el = document.getElementById('cv-status');
    el.className = 'vault-status decrypting';
    el.textContent = 'DECRYPTING...';
    await sleep(800);
    el.className = 'vault-status';
  }

  return { start };
})();

// ===== FINAL SCORE =====
function showFinal() {
  showScreen('final');
  const total = totalScore();

  // Determine grade
  let grade = 'F';
  if (total >= 3000) grade = 'S';
  else if (total >= 2200) grade = 'A';
  else if (total >= 1500) grade = 'B';
  else if (total >= 800) grade = 'C';

  document.getElementById('final-grade').textContent = grade;
  const gradeColors = {S:'#ffeb3b', A:'#69f0ae', B:'#4fc3f7', C:'#bb86fc', F:'#ff5252'};
  const gc = gradeColors[grade] || '#fff';
  document.getElementById('final-grade').style.color = gc;
  document.getElementById('final-grade').style.textShadow = `0 0 30px ${gc}`;
  document.querySelector('.final-grade-container').style.borderColor = gc;
  document.querySelector('.final-grade-container').style.boxShadow = `0 0 40px ${gc}33, inset 0 0 30px ${gc}22`;

  // Animate total
  const totalEl = document.getElementById('final-total');
  animateCount(totalEl, 0, total, 1200);

  // Breakdown
  const bd = document.getElementById('score-breakdown');
  bd.innerHTML = '';
  const names = {colorflash:'COLOR FLASH', maze:'MAZE SPRINT', codevault:'CODE VAULT'};
  [['colorflash', State.scores.colorflash], ['maze', State.scores.maze], ['codevault', State.scores.codevault]].forEach(([key, score], i) => {
    const item = document.createElement('div');
    item.className = 'breakdown-item';
    item.style.animationDelay = `${i * 0.15}s`;
    item.innerHTML = `<span class="breakdown-name">${names[key]}</span><span class="breakdown-score">${score}</span>`;
    bd.appendChild(item);
  });

  // High score
  const hs = document.getElementById('high-score-announce');
  if (total > State.highScore) {
    State.highScore = total;
    localStorage.setItem('mg_highscore', total);
    hs.textContent = '★ NEW HIGH SCORE! ★';
    Audio.success();
  } else {
    hs.textContent = `BEST: ${State.highScore}`;
  }

  document.getElementById('btn-play-again').onclick = () => { Audio.click(); startGame(); };
  document.getElementById('btn-main-menu').onclick = () => { Audio.click(); showScreen('landing'); initLanding(); };
}

// ===== KEYBOARD SUPPORT =====
document.addEventListener('keydown', e => {
  const active = document.querySelector('.screen.active');
  if (!active) return;
  const id = active.id;
  if (id === 'screen-codevault') {
    if (/^[0-9]$/.test(e.key)) {
      document.querySelector(`.numpad-btn[data-val="${e.key}"]`)?.click();
    } else if (e.key === 'Backspace') {
      document.querySelector('.numpad-btn[data-val="del"]')?.click();
    } else if (e.key === 'Escape') {
      document.querySelector('.numpad-btn[data-val="clear"]')?.click();
    }
  }
  if (id === 'screen-landing' && e.key === 'Enter') {
    document.getElementById('btn-start')?.click();
  }
});

// ===== INIT =====
initLanding();
