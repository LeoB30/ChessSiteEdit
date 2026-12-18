// ==UserScript==
// @name         Chess.com Puzzle Focus Mode
// @namespace    leo.chess.focus
// @version      1.8
// @description  Adds a button (bottom left) on chess.com puzzle pages that goes fullscreen and hides everything except the board, with a small info panel (coach message + rating). Automatically goes to the next puzzle a set number of seconds after it's solved. Hover the panel for a manual Next button and the delay setting.
// @match        https://www.chess.com/*
// @grant        none
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/LeoB30/ChessSiteEdit/main/chess-puzzle-focus.user.js
// @downloadURL  https://raw.githubusercontent.com/LeoB30/ChessSiteEdit/main/chess-puzzle-focus.user.js
// ==/UserScript==

(function () {
  'use strict';

  const DELAY_KEY = 'ccFocusAutoNextSeconds';
  const DEFAULT_DELAY = 2;

  function getDelaySeconds() {
    let v = DEFAULT_DELAY;
    try {
      const stored = parseFloat(localStorage.getItem(DELAY_KEY));
      if (!isNaN(stored) && stored >= 0) v = stored;
    } catch (e) { /* storage unavailable: use default */ }
    return v;
  }
  function setDelaySeconds(v) {
    try { localStorage.setItem(DELAY_KEY, String(v)); } catch (e) { /* ignore */ }
  }

  // Only these page sections get hidden; everything inside the board (hints, highlights, arrows) is left alone.
  const HIDE = [
    '.board-layout-nav',        // left nav bar
    '#board-layout-sidebar',    // puzzle panel on the right
    '#board-layout-main-2',
    '#board-layout-comments',
    '#mobile-top-section',
    '.opened-chats-container',
    '#board-layout-controls',   // thin control strip beside the board
    '#board-layout-ad',
    '.board-layout-ad',
  ].join(', ');

  const style = document.createElement('style');
  style.textContent = `
    html.cc-focus :is(${HIDE}) { display: none !important; }
    html.cc-focus body { display: flex !important; justify-content: center; align-items: center; min-height: 100vh; }

    #cc-focus-btn {
      position: fixed; left: 68px; bottom: 16px; z-index: 99999;
      padding: 8px 14px; border: none; border-radius: 6px;
      background: #81b64c; color: #fff; font: 600 14px sans-serif;
      cursor: pointer; box-shadow: 0 2px 6px rgba(0,0,0,.4);
    }
    #cc-focus-btn:hover { background: #a3d160; }
    html.cc-focus #cc-focus-btn { left: 16px; opacity: .5; }
    html.cc-focus #cc-focus-btn:hover { opacity: 1; }

    /* Top-left panel: info box + hover menu, only in focus mode */
    #cc-focus-panel { display: none; }
    html.cc-focus #cc-focus-panel {
      display: block; position: fixed; top: 16px; left: 16px; z-index: 99998; width: 260px;
      font: 14px/1.4 sans-serif; color: #fff;
    }
    #cc-focus-panel .cc-box {
      padding: 12px 14px; border-radius: 8px; background: rgba(255,255,255,.06);
    }
    #cc-focus-panel .cc-tomove { display: flex; align-items: center; gap: 8px; font-weight: 700; }
    #cc-focus-panel .cc-swatch { width: 16px; height: 16px; border-radius: 3px; border: 1px solid #888; flex: none; }
    #cc-focus-panel .cc-msg { margin-top: 6px; color: #ddd; }
    #cc-focus-panel .cc-msg:empty, #cc-focus-panel .cc-tomove:empty { display: none; }
    #cc-focus-panel .cc-rating { margin-top: 10px; font-weight: 700; color: #bbb; font-variant-numeric: tabular-nums; }
    #cc-focus-panel .cc-countdown { margin-top: 6px; color: #81b64c; font-weight: 700; }
    #cc-focus-panel .cc-countdown:empty { display: none; }

    /* Menu: hidden until the panel is hovered. Padding-top keeps the hover alive across the gap. */
    #cc-focus-panel .cc-menu { display: none; padding-top: 8px; }
    #cc-focus-panel:hover .cc-menu { display: block; }
    #cc-focus-panel .cc-menu .cc-box { display: flex; flex-direction: column; gap: 10px; }
    #cc-focus-panel .cc-next {
      padding: 8px 12px; border: none; border-radius: 6px; background: #81b64c; color: #fff;
      font: 600 14px sans-serif; cursor: pointer;
    }
    #cc-focus-panel .cc-next:hover { background: #a3d160; }
    #cc-focus-panel .cc-next:disabled { background: #555; color: #999; cursor: default; }
    #cc-focus-panel label { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: #ddd; }
    #cc-focus-panel input[type=number] {
      width: 64px; padding: 4px 6px; border: 1px solid #555; border-radius: 4px;
      background: #222; color: #fff; font: 14px sans-serif; text-align: right;
    }
    #cc-focus-panel .cc-hint-text { font-size: 12px; color: #888; }
    /* Attacked-pieces toggle: just outside the board's left edge, vertically centred */
    #cc-attack-ctrl { display: none; }
    html.cc-focus #cc-attack-ctrl {
      display: flex; flex-direction: column; gap: 8px; position: absolute; z-index: 10;
      right: calc(100% + 12px); top: 50%; transform: translateY(-50%); width: 150px;
      font: 12px/1.3 sans-serif; color: #aaa;
    }
    #cc-attack-ctrl .cc-toggle {
      padding: 8px 10px; border: 1px solid #555; border-radius: 6px; background: rgba(255,255,255,.06); color: #ddd;
      font: 600 13px sans-serif; cursor: pointer; text-align: left;
    }
    #cc-attack-ctrl .cc-toggle:hover { border-color: #888; }
    #cc-attack-ctrl .cc-toggle[aria-pressed="true"] { border-color: #81b64c; color: #fff; background: rgba(129,182,76,.15); }
    #cc-attack-ctrl .cc-legend { display: none; flex-direction: column; gap: 4px; }
    #cc-attack-ctrl .cc-toggle[aria-pressed="true"] + .cc-legend { display: flex; }
    #cc-attack-ctrl .cc-legend span { display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; }

    /* Attacked-piece rings drawn on the board. The square-XY classes are chess.com's own,
       so they land on the right square whether the board is flipped or not. */
    .cc-attack-layer { position: absolute; inset: 0; pointer-events: none; z-index: 3; }
    .cc-attack { position: absolute; top: 0; left: 0; width: 12.5%; height: 12.5%; box-sizing: border-box; pointer-events: none; }
    .cc-attack.cc-mine   { box-shadow: inset 0 0 0 4px rgba(255, 152, 0, .95); background: rgba(255, 152, 0, .18); }
    .cc-attack.cc-theirs { box-shadow: inset 0 0 0 4px rgba(66, 165, 245, .9); background: rgba(66, 165, 245, .15); }
  `;
  document.head.appendChild(style);

  // ---- Focus button ----
  const btn = document.createElement('button');
  btn.id = 'cc-focus-btn';
  btn.textContent = 'Focus';

  const isOn = () => document.documentElement.classList.contains('cc-focus');

  function setFocus(on) {
    document.documentElement.classList.toggle('cc-focus', on);
    btn.textContent = on ? 'Show all' : 'Focus';
    if (on) { wasSolved = isSolved(); updatePanel(); }
    else cancelAutoNext();
    updateAttacks();
    // let chess.com recalculate the board size for the new space
    setTimeout(() => window.dispatchEvent(new Event('resize')), 100);
  }

  btn.addEventListener('click', async () => {
    const on = !isOn();
    setFocus(on);
    try {
      if (on && !document.fullscreenElement) await document.documentElement.requestFullscreen();
      if (!on && document.fullscreenElement) await document.exitFullscreen();
    } catch (e) {
      console.log('Focus mode: fullscreen not available', e);
    }
  });

  // Pressing Esc leaves fullscreen; restore the page at the same time
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && isOn()) setFocus(false);
  });

  // ---- Panel (info box + hover menu) ----
  const panel = document.createElement('div');
  panel.id = 'cc-focus-panel';
  panel.innerHTML = `
    <div class="cc-box">
      <div class="cc-tomove"></div>
      <div class="cc-msg"></div>
      <div class="cc-rating"></div>
      <div class="cc-countdown"></div>
    </div>
    <div class="cc-menu">
      <div class="cc-box">
        <button class="cc-next" type="button">Next puzzle</button>
        <label>Auto-next after (seconds)
          <input class="cc-delay" type="number" min="0" step="0.5">
        </label>
        <div class="cc-hint-text">Leave empty to turn auto-next off.</div>
      </div>
    </div>`;
  const elToMove = panel.querySelector('.cc-tomove');
  const elMsg = panel.querySelector('.cc-msg');
  const elRating = panel.querySelector('.cc-rating');
  const elCountdown = panel.querySelector('.cc-countdown');
  const elNext = panel.querySelector('.cc-next');
  const elDelay = panel.querySelector('.cc-delay');

  // Delay setting: a number (0 or more) = seconds; empty = auto-next off
  const OFF = 'off';
  function loadDelayField() {
    let raw = null;
    try { raw = localStorage.getItem(DELAY_KEY); } catch (e) { /* ignore */ }
    elDelay.value = raw === OFF ? '' : String(getDelaySeconds());
  }
  function autoNextEnabled() {
    try { return localStorage.getItem(DELAY_KEY) !== OFF; } catch (e) { return true; }
  }
  elDelay.addEventListener('change', () => {
    const v = parseFloat(elDelay.value);
    if (elDelay.value.trim() === '') setDelaySeconds(OFF);
    else if (!isNaN(v) && v >= 0) setDelaySeconds(v);
    loadDelayField();
    // Don't let typing in the box trigger chess.com keyboard shortcuts
  });
  elDelay.addEventListener('keydown', e => e.stopPropagation());
  loadDelayField();

  elNext.addEventListener('click', () => {
    cancelAutoNext();
    clickNext();
  });

  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };

  function coachBubble() {
    return document.querySelector('#board-layout-sidebar .bot-speech-content-botMessage');
  }

  function updatePanel() {
    if (!isOn()) return;
    const bubble = coachBubble();

    // First line ("Black to move", "Solved", ...) with a coloured square for the side to move
    const detail = bubble && bubble.querySelector('.coach-feedback-detail-component');
    const detailText = detail ? detail.textContent.trim() : '';
    const colour = detail && detail.querySelector('.coach-feedback-detail-white-to-move') ? '#fff'
                 : detail && detail.querySelector('.coach-feedback-detail-black-to-move') ? '#000' : null;
    const lineKey = (colour || '') + '|' + detailText;
    if (elToMove.dataset.key !== lineKey) {
      elToMove.dataset.key = lineKey;
      elToMove.textContent = '';
      if (detailText) {
        if (colour) {
          const sw = document.createElement('span');
          sw.className = 'cc-swatch';
          sw.style.background = colour;
          elToMove.append(sw);
        }
        elToMove.append(detailText);
      }
    }

    // Rest of the message ("Can you find a way to win material?")
    let msg = '';
    if (bubble) {
      const copy = bubble.cloneNode(true);
      copy.querySelectorAll('.coach-feedback-detail-component, svg, button').forEach(e => e.remove());
      msg = copy.textContent.replace(/\s+/g, ' ').trim();
    }
    setText(elMsg, msg);

    // Rating
    const rating = document.querySelector('#board-layout-sidebar .user-rating-animated-rating');
    setText(elRating, rating ? 'Rating: ' + rating.textContent.trim() : '');

    // Manual Next button is only usable when chess.com offers "Next Puzzle"
    const next = findNextButton();
    const disabled = !next;
    if (elNext.disabled !== disabled) elNext.disabled = disabled;
  }

  // ---- Solved detection + auto next ----
  // chess.com's "Next Puzzle" can be an icon-only button, so match its aria-label as well as its text.
  function findNextButton() {
    return [...document.querySelectorAll('#board-layout-sidebar button')].find(b =>
      /next puzzle/i.test((b.getAttribute('aria-label') || '') + ' ' + b.textContent) && !b.disabled);
  }

  function clickNext() {
    const next = findNextButton();
    if (next) next.click();
    return !!next;
  }

  function isSolved() {
    const t = document.querySelector('#board-layout-sidebar .coach-feedback-detail-text');
    return !!t && /^\s*solved\s*$/i.test(t.textContent);
  }

  let wasSolved = false;
  let autoNextTimer = null;
  let countdownTimer = null;

  function cancelAutoNext() {
    clearTimeout(autoNextTimer);
    clearInterval(countdownTimer);
    autoNextTimer = countdownTimer = null;
    setText(elCountdown, '');
  }

  function startAutoNext() {
    cancelAutoNext();
    if (!autoNextEnabled()) return;
    const delayMs = getDelaySeconds() * 1000;
    const end = Date.now() + delayMs;
    const tick = () => {
      const left = Math.max(0, (end - Date.now()) / 1000);
      setText(elCountdown, `Next puzzle in ${left.toFixed(1)}s`);
    };
    tick();
    countdownTimer = setInterval(tick, 100);

    // After the delay, click "Next Puzzle"; if it isn't ready yet keep trying for up to 10 s
    autoNextTimer = setTimeout(function tryNext(attempt = 0) {
      if (!isOn() || !isSolved()) return cancelAutoNext();
      if (clickNext()) return cancelAutoNext();
      if (attempt < 40) autoNextTimer = setTimeout(() => tryNext(attempt + 1), 250);
      else cancelAutoNext();
    }, delayMs);
  }

  function checkSolved() {
    const solved = isSolved();
    if (solved && !wasSolved && isOn()) startAutoNext();
    if (!solved && wasSolved) cancelAutoNext();   // new puzzle loaded (or user moved on)
    wasSolved = solved;
  }

  // ---- Attacked pieces overlay ----
  const ATTACK_KEY = 'ccFocusShowAttacks';
  const attackCtrl = document.createElement('div');
  attackCtrl.id = 'cc-attack-ctrl';
  attackCtrl.innerHTML = `
    <button class="cc-toggle" type="button" aria-pressed="false">Attacked pieces: Off</button>
    <div class="cc-legend">
      <div><span style="background:rgba(255,152,0,.95)"></span>Your piece is attacked</div>
      <div><span style="background:rgba(66,165,245,.9)"></span>You attack their piece</div>
    </div>`;
  const elAttackToggle = attackCtrl.querySelector('.cc-toggle');

  // Keep the control attached to the board area (chess.com can re-render it)
  function placeAttackCtrl() {
    const main = document.querySelector('#board-layout-main');
    if (main && attackCtrl.parentElement !== main) main.appendChild(attackCtrl);
  }
  let showAttacks = false;
  try { showAttacks = localStorage.getItem(ATTACK_KEY) === '1'; } catch (e) { /* ignore */ }
  let attackKey = null;   // last drawn state, so we only redraw when something changed

  function syncAttackToggle() {
    elAttackToggle.setAttribute('aria-pressed', String(showAttacks));
    elAttackToggle.textContent = 'Attacked pieces: ' + (showAttacks ? 'On' : 'Off');
  }
  syncAttackToggle();
  elAttackToggle.addEventListener('click', () => {
    showAttacks = !showAttacks;
    try { localStorage.setItem(ATTACK_KEY, showAttacks ? '1' : '0'); } catch (e) { /* ignore */ }
    syncAttackToggle();
    attackKey = null;
    updateAttacks();
  });

  // Read the position from chess.com's piece elements: class "piece wp square-72" = white pawn on file 7, rank 2
  function readBoard(board) {
    const pos = new Map();   // "fr" -> { colour: 'w'|'b', type: 'p'|'n'|'b'|'r'|'q'|'k' }
    for (const el of board.querySelectorAll('.piece')) {
      if (el.classList.contains('dragging')) continue;
      let sq = null, code = null;
      for (const c of el.classList) {
        const m = /^square-([1-8])([1-8])$/.exec(c);
        if (m) sq = m[1] + m[2];
        else if (/^[wb][pnbrqk]$/.test(c)) code = c;
      }
      if (sq && code) pos.set(sq, { colour: code[0], type: code[1] });
    }
    return pos;
  }

  // Squares attacked by the piece on (f, r)
  function attacksFrom(pos, f, r, piece) {
    const out = [];
    const on = (x, y) => x >= 1 && x <= 8 && y >= 1 && y <= 8;
    const add = (x, y) => { if (on(x, y)) out.push(`${x}${y}`); };
    const slide = dirs => {
      for (const [dx, dy] of dirs) {
        let x = f + dx, y = r + dy;
        while (on(x, y)) {
          out.push(`${x}${y}`);
          if (pos.has(`${x}${y}`)) break;   // blocked
          x += dx; y += dy;
        }
      }
    };
    const ORTHO = [[1,0],[-1,0],[0,1],[0,-1]];
    const DIAG = [[1,1],[1,-1],[-1,1],[-1,-1]];
    switch (piece.type) {
      case 'p': { const dy = piece.colour === 'w' ? 1 : -1; add(f - 1, r + dy); add(f + 1, r + dy); break; }
      case 'n': for (const [dx, dy] of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]]) add(f + dx, r + dy); break;
      case 'k': for (const [dx, dy] of [...ORTHO, ...DIAG]) add(f + dx, r + dy); break;
      case 'b': slide(DIAG); break;
      case 'r': slide(ORTHO); break;
      case 'q': slide([...ORTHO, ...DIAG]); break;
    }
    return out;
  }

  function updateAttacks() {
    const board = document.querySelector('#board-primary');
    if (!board) return;
    let layer = board.querySelector(':scope > .cc-attack-layer');

    if (!showAttacks || !isOn()) {
      if (layer) layer.remove();
      attackKey = null;
      return;
    }

    const pos = readBoard(board);
    // The side at the bottom of the board is the one solving the puzzle
    const me = board.classList.contains('flipped') ? 'b' : 'w';

    const attacked = new Set();
    for (const [sq, piece] of pos) {
      const f = +sq[0], r = +sq[1];
      for (const t of attacksFrom(pos, f, r, piece)) {
        const target = pos.get(t);
        if (target && target.colour !== piece.colour) attacked.add(t);
      }
    }

    const key = me + '|' + [...attacked].sort().join(',');
    if (key === attackKey && layer) return;
    attackKey = key;

    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'cc-attack-layer';
      board.appendChild(layer);
    }
    layer.textContent = '';
    for (const sq of attacked) {
      const d = document.createElement('div');
      d.className = `cc-attack square-${sq} ${pos.get(sq).colour === me ? 'cc-mine' : 'cc-theirs'}`;
      layer.appendChild(d);
    }
  }

  new MutationObserver(() => { checkSolved(); updatePanel(); updateAttacks(); })
    .observe(document.body, { childList: true, subtree: true, characterData: true });

  // ---- Auto-press "Solve Puzzles" on the /puzzles landing page ----
  // Pressed once each time you arrive on the page.
  let solvePressedForVisit = false;
  function autoSolvePuzzles() {
    const onLanding = /^\/puzzles\/?$/.test(location.pathname);
    if (!onLanding) { solvePressedForVisit = false; return; }
    if (solvePressedForVisit) return;
    const solve = [...document.querySelectorAll('button, a')].find(b =>
      /^solve puzzles$/i.test((b.getAttribute('aria-label') || b.textContent || '').trim()) && !b.disabled);
    if (solve) {
      solvePressedForVisit = true;
      solve.click();
    }
  }
  new MutationObserver(autoSolvePuzzles).observe(document.body, { childList: true, subtree: true });

  // chess.com changes pages without full reloads, so keep checking whether we're on a puzzles page
  function update() {
    autoSolvePuzzles();
    const onPuzzles = location.pathname.startsWith('/puzzles');
    if (onPuzzles && !btn.isConnected) {
      document.body.append(btn, panel);
    } else if (!onPuzzles && btn.isConnected) {
      if (isOn()) setFocus(false);
      if (document.fullscreenElement) document.exitFullscreen();
      btn.remove();
      panel.remove();
      attackCtrl.remove();
    }
    if (onPuzzles) placeAttackCtrl();
  }
  update();
  setInterval(update, 1000);
})();
