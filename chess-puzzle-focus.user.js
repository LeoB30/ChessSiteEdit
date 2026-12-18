// ==UserScript==
// @name         Chess.com Puzzle Focus Mode
// @namespace    leo.chess.focus
// @version      1.13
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
    /* Menu toggle (square rule) */
    #cc-focus-panel .cc-menu-toggle {
      padding: 8px 12px; border: 1px solid #555; border-radius: 6px; background: transparent; color: #ddd;
      font: 600 14px sans-serif; cursor: pointer; text-align: left;
    }
    #cc-focus-panel .cc-menu-toggle:hover { border-color: #888; }
    #cc-focus-panel .cc-menu-toggle[aria-pressed="true"] { border-color: #81b64c; color: #fff; background: rgba(129,182,76,.15); }

    /* Square rule boxes drawn on the board */
    .cc-square-layer { position: absolute; inset: 0; pointer-events: none; z-index: 4; }
    .cc-square-rule {
      position: absolute; box-sizing: border-box; pointer-events: none;
      border: 4px dashed rgba(255, 213, 79, .95); background: rgba(255, 213, 79, .14); border-radius: 4px;
    }
    .cc-square-rule.cc-promo-mark { border-style: solid; background: rgba(255, 213, 79, .35); border-width: 3px; }
    /* Board-analysis toggles: just outside the board's left edge, vertically centred */
    #cc-attack-ctrl { display: none; }
    html.cc-focus #cc-attack-ctrl {
      display: flex; flex-direction: column; gap: 8px; position: absolute; z-index: 10;
      right: calc(100% + 12px); top: 50%; transform: translateY(-50%); width: 160px;
      font: 12px/1.3 sans-serif; color: #aaa;
    }
    #cc-attack-ctrl .cc-toggle {
      padding: 8px 10px; border: 1px solid #555; border-radius: 6px; background: rgba(255,255,255,.06); color: #ddd;
      font: 600 13px sans-serif; cursor: pointer; text-align: left;
    }
    #cc-attack-ctrl .cc-toggle:hover { border-color: #888; }
    #cc-attack-ctrl .cc-toggle[aria-pressed="true"] { border-color: #81b64c; color: #fff; background: rgba(129,182,76,.15); }
    #cc-attack-ctrl .cc-legend { display: none; flex-direction: column; gap: 4px; margin-bottom: 4px; }
    #cc-attack-ctrl .cc-toggle[aria-pressed="true"] + .cc-legend { display: flex; }
    #cc-attack-ctrl .cc-legend span {
      display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; box-sizing: border-box;
    }

    /* Markers drawn on the board. The square-XY classes are chess.com's own,
       so they land on the right square whether the board is flipped or not. */
    .cc-attack-layer { position: absolute; inset: 0; pointer-events: none; z-index: 3; }
    .cc-mark { position: absolute; top: 0; left: 0; width: 12.5%; height: 12.5%; box-sizing: border-box; pointer-events: none; }
    /* Attacked: solid ring */
    .cc-attacked.cc-mine   { box-shadow: inset 0 0 0 4px rgba(255, 152, 0, .95); background: rgba(255, 152, 0, .18); }
    .cc-attacked.cc-theirs { box-shadow: inset 0 0 0 4px rgba(66, 165, 245, .9);  background: rgba(66, 165, 245, .15); }
    /* Undefended: dashed inner outline */
    .cc-undefended.cc-mine   { outline: 4px dashed rgba(255, 152, 0, .95); outline-offset: -10px; }
    .cc-undefended.cc-theirs { outline: 4px dashed rgba(66, 165, 245, .95); outline-offset: -10px; }
    /* Pins: purple stripes on the pinned piece, purple dot on the piece doing the pinning */
    .cc-pinned { background: repeating-linear-gradient(45deg, rgba(171, 71, 188, .45) 0 6px, transparent 6px 12px);
                 box-shadow: inset 0 0 0 2px rgba(171, 71, 188, .95); }
    /* Checks: green arrows from the piece to the square where it gives check */
    .cc-checks-svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
    .cc-pinner::after { content: ""; position: absolute; top: 6%; right: 6%; width: 22%; height: 22%;
                        border-radius: 50%; background: #ab47bc; box-shadow: 0 0 0 2px #fff; }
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
    updateSquareRule();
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
        <button class="cc-menu-toggle cc-sqrule-toggle" type="button" aria-pressed="false">Square rule: Off</button>
        <div class="cc-hint-text">When on, right-click a pawn to draw its square. Right-click it again to remove it.</div>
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

  // ---- Board analysis overlays: attacked pieces, undefended pieces, pins ----
  const ORANGE = 'rgba(255,152,0,.95)', BLUE = 'rgba(66,165,245,.9)', PURPLE = '#ab47bc', GREEN = 'rgba(76,175,80,.9)';
  const TOGGLES = [
    // Every toggle cycles Off -> Theirs -> All.
    //   Theirs = only what concerns the opponent's pieces / king (good news for you)
    //   All    = the same for your own pieces / king too
    // legacyOn: which state an old "on" setting (stored as '1' before v1.12) should become
    { id: 'attacked', label: 'Attacked pieces', store: 'ccFocusShowAttacks', legacyOn: 2, legend: `
        <div class="cc-only-all"><span style="background:${ORANGE}"></span>Your piece is attacked</div>
        <div><span style="background:${BLUE}"></span>You attack their piece</div>` },
    { id: 'undefended', label: 'Undefended pieces', store: 'ccFocusShowUndefended', legacyOn: 2, legend: `
        <div class="cc-only-all"><span style="border:2px dashed ${ORANGE}"></span>Your piece, undefended</div>
        <div><span style="border:2px dashed ${BLUE}"></span>Their piece, undefended</div>` },
    { id: 'pins', label: 'Pins', store: 'ccFocusShowPins', legacyOn: 2, legend: `
        <div><span style="background:repeating-linear-gradient(45deg,${PURPLE} 0 3px,transparent 3px 6px);border:1px solid ${PURPLE}"></span>Pinned piece</div>
        <div><span style="background:${PURPLE};border-radius:50%"></span>Piece doing the pinning</div>
        <div class="cc-only-theirs" style="color:#888">Only their pinned pieces</div>` },
    { id: 'checks', label: 'Checks', store: 'ccFocusShowChecks', legacyOn: 1, legend: `
        <div><span style="background:linear-gradient(90deg,transparent 0 10%,${GREEN} 10% 90%,transparent 90%);height:4px;vertical-align:3px"></span>Your moves that give check</div>
        <div class="cc-only-all"><span style="background:linear-gradient(90deg,transparent 0 10%,${ORANGE} 10% 90%,transparent 90%);height:4px;vertical-align:3px"></span>Their moves that give check</div>` },
  ];
  const show = {};

  const attackCtrl = document.createElement('div');
  attackCtrl.id = 'cc-attack-ctrl';
  for (const t of TOGGLES) {
    // show[id] is a state number: 0 = off; 1 = on (or the 2nd state of a multi-state toggle); 2 = 3rd state, ...
    const states = ['Off', 'Theirs', 'All'];
    let saved = null, migrated = false;
    try { saved = localStorage.getItem(t.store); migrated = !!localStorage.getItem(t.store + 'V2'); } catch (e) { /* ignore */ }
    show[t.id] = saved === null ? 0
               : (saved === '1' && !migrated) ? t.legacyOn            // setting saved by an older version
               : Math.min(2, Math.max(0, parseInt(saved, 10) || 0));
    const b = document.createElement('button');
    b.className = 'cc-toggle';
    b.type = 'button';
    const legend = document.createElement('div');
    legend.className = 'cc-legend';
    legend.innerHTML = t.legend;
    const sync = () => {
      b.setAttribute('aria-pressed', String(show[t.id] > 0));
      b.textContent = `${t.label}: ${states[show[t.id]]}`;
      // In "Theirs" mode only the "their piece" line of the key applies
      legend.querySelectorAll('.cc-only-all').forEach(el => { el.style.display = show[t.id] === 1 ? 'none' : ''; });
      legend.querySelectorAll('.cc-only-theirs').forEach(el => { el.style.display = show[t.id] === 1 ? '' : 'none'; });
    };
    sync();
    b.addEventListener('click', () => {
      show[t.id] = (show[t.id] + 1) % states.length;
      try {
        localStorage.setItem(t.store, String(show[t.id]));
        localStorage.setItem(t.store + 'V2', '1');
      } catch (e) { /* ignore */ }
      sync();
      overlayKey = null;
      updateAttacks();
    });
    attackCtrl.append(b, legend);
  }

  // Keep the controls attached to the board area (chess.com can re-render it)
  function placeAttackCtrl() {
    const main = document.querySelector('#board-layout-main');
    if (main && attackCtrl.parentElement !== main) main.appendChild(attackCtrl);
  }
  let overlayKey = null;   // last drawn state, so we only redraw when something changed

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

  const ORTHO = [[1,0],[-1,0],[0,1],[0,-1]];
  const DIAG = [[1,1],[1,-1],[-1,1],[-1,-1]];
  const onBoard = (x, y) => x >= 1 && x <= 8 && y >= 1 && y <= 8;
  const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

  function slideDirs(type) {
    return type === 'b' ? DIAG : type === 'r' ? ORTHO : type === 'q' ? [...ORTHO, ...DIAG] : [];
  }

  // Squares the piece on (f, r) attacks or defends (includes squares holding its own pieces)
  function attacksFrom(pos, f, r, piece) {
    const out = [];
    const add = (x, y) => { if (onBoard(x, y)) out.push(`${x}${y}`); };
    switch (piece.type) {
      case 'p': { const dy = piece.colour === 'w' ? 1 : -1; add(f - 1, r + dy); add(f + 1, r + dy); break; }
      case 'n': for (const [dx, dy] of [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]]) add(f + dx, r + dy); break;
      case 'k': for (const [dx, dy] of [...ORTHO, ...DIAG]) add(f + dx, r + dy); break;
      default:
        for (const [dx, dy] of slideDirs(piece.type)) {
          let x = f + dx, y = r + dy;
          while (onBoard(x, y)) {
            out.push(`${x}${y}`);
            if (pos.has(`${x}${y}`)) break;   // blocked
            x += dx; y += dy;
          }
        }
    }
    return out;
  }

  // Pins: a bishop/rook/queen looks through an enemy piece at a more valuable enemy piece (or the king) behind it
  // onlyBy: if given ('w' or 'b'), only pins made by that side's pieces
  function findPins(pos, onlyBy = null) {
    const pinned = new Set(), pinners = new Set();
    for (const [sq, attacker] of pos) {
      if (onlyBy && attacker.colour !== onlyBy) continue;
      const f = +sq[0], r = +sq[1];
      for (const [dx, dy] of slideDirs(attacker.type)) {
        let x = f + dx, y = r + dy, first = null;
        while (onBoard(x, y)) {
          const here = pos.get(`${x}${y}`);
          if (here) {
            if (!first) {
              if (here.colour === attacker.colour) break;   // own piece in the way
              first = { sq: `${x}${y}`, piece: here };
            } else {
              if (here.colour === first.piece.colour &&
                  (here.type === 'k' || VALUE[here.type] > VALUE[first.piece.type])) {
                pinned.add(first.sq);
                pinners.add(sq);
              }
              break;
            }
          }
          x += dx; y += dy;
        }
      }
    }
    return { pinned, pinners };
  }

  // ---- Checks: moves for `side` that give check (pseudo-legal moves, minus ones leaving own king in check) ----
  function isAttacked(pos, sq, byColour) {
    for (const [from, piece] of pos) {
      if (piece.colour !== byColour) continue;
      if (attacksFrom(pos, +from[0], +from[1], piece).includes(sq)) return true;
    }
    return false;
  }

  function kingSquare(pos, colour) {
    for (const [sq, p] of pos) if (p.colour === colour && p.type === 'k') return sq;
    return null;
  }

  function movesFor(pos, from, piece) {
    const f = +from[0], r = +from[1];
    const out = [];   // { to, promo }
    const occ = (x, y) => pos.get(`${x}${y}`);
    if (piece.type === 'p') {
      const dy = piece.colour === 'w' ? 1 : -1;
      const start = piece.colour === 'w' ? 2 : 7;
      const last = piece.colour === 'w' ? 8 : 1;
      const push = (x, y) => {
        if (y === last) for (const promo of ['q', 'n']) out.push({ to: `${x}${y}`, promo });
        else out.push({ to: `${x}${y}` });
      };
      if (onBoard(f, r + dy) && !occ(f, r + dy)) {
        push(f, r + dy);
        if (r === start && !occ(f, r + 2 * dy)) push(f, r + 2 * dy);
      }
      for (const dx of [-1, 1]) {
        const t = occ(f + dx, r + dy);
        if (t && t.colour !== piece.colour) push(f + dx, r + dy);
      }
    } else {
      for (const to of attacksFrom(pos, f, r, piece)) {
        const t = pos.get(to);
        if (!t || t.colour !== piece.colour) out.push({ to });
      }
    }
    return out.filter(m => { const t = pos.get(m.to); return !(t && t.type === 'k'); });
  }

  function findChecks(pos, side) {
    const enemy = side === 'w' ? 'b' : 'w';
    if (!kingSquare(pos, enemy)) return [];
    const checks = [];
    for (const [from, piece] of pos) {
      if (piece.colour !== side) continue;
      for (const m of movesFor(pos, from, piece)) {
        const next = new Map(pos);
        next.delete(from);
        next.set(m.to, m.promo ? { colour: side, type: m.promo } : piece);
        const myKing = kingSquare(next, side);
        if (myKing && isAttacked(next, myKing, enemy)) continue;            // illegal: own king left in check
        if (isAttacked(next, kingSquare(next, enemy), side)) checks.push({ from, to: m.to });
      }
    }
    // A pawn promoting to both queen and knight can give the same check twice: keep one arrow
    const seen = new Set();
    return checks.filter(c => { const k = c.from + c.to; if (seen.has(k)) return false; seen.add(k); return true; });
  }

  function drawCheckArrows(layer, checks, flipped, colour, headId) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'cc-checks-svg');
    svg.setAttribute('viewBox', '0 0 8 8');
    svg.innerHTML = `<defs><marker id="${headId}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3" markerHeight="3" orient="auto-start-reverse">
      <path d="M0,0 L10,5 L0,10 z" fill="${colour}"/></marker></defs>`;
    // Centre of a square in board coordinates (0..8), respecting which way the board is turned
    const centre = sq => {
      const f = +sq[0], r = +sq[1];
      return flipped ? [8 - f + 0.5, r - 1 + 0.5] : [f - 1 + 0.5, 8 - r + 0.5];
    };
    for (const c of checks) {
      const [x1, y1] = centre(c.from), [x2, y2] = centre(c.to);
      const len = Math.hypot(x2 - x1, y2 - y1);
      const shorten = 0.3 / len;   // stop just short of the square's centre so the head sits on the square
      const line = document.createElementNS(NS, 'line');
      line.setAttribute('x1', x1); line.setAttribute('y1', y1);
      line.setAttribute('x2', x2 - (x2 - x1) * shorten); line.setAttribute('y2', y2 - (y2 - y1) * shorten);
      line.setAttribute('stroke', colour);
      line.setAttribute('stroke-width', '0.16');
      line.setAttribute('stroke-linecap', 'round');
      line.setAttribute('marker-end', `url(#${headId})`);
      svg.appendChild(line);
    }
    layer.appendChild(svg);
  }

  function updateAttacks() {
    const board = document.querySelector('#board-primary');
    if (!board) return;
    let layer = board.querySelector(':scope > .cc-attack-layer');
    const anyOn = TOGGLES.some(t => show[t.id]);

    if (!anyOn || !isOn()) {
      if (layer) layer.remove();
      overlayKey = null;
      return;
    }

    const pos = readBoard(board);
    // The side at the bottom of the board is the one solving the puzzle
    const me = board.classList.contains('flipped') ? 'b' : 'w';

    // How many white / black pieces cover each square
    const cover = new Map();
    for (const [sq, piece] of pos) {
      for (const t of attacksFrom(pos, +sq[0], +sq[1], piece)) {
        const c = cover.get(t) || { w: 0, b: 0 };
        c[piece.colour]++;
        cover.set(t, c);
      }
    }

    const marks = [];   // [square, class]
    for (const [sq, piece] of pos) {
      const c = cover.get(sq) || { w: 0, b: 0 };
      const enemy = piece.colour === 'w' ? 'b' : 'w';
      const side = piece.colour === me ? 'cc-mine' : 'cc-theirs';
      // Attacked: 1 = only their pieces (that you attack), 2 = all pieces
      if (show.attacked && c[enemy] > 0 && (show.attacked === 2 || piece.colour !== me)) marks.push([sq, `cc-attacked ${side}`]);
      // Undefended: 1 = only their pieces, 2 = all pieces
      if (show.undefended && piece.type !== 'k' && c[piece.colour] === 0 && (show.undefended === 2 || piece.colour !== me))
        marks.push([sq, `cc-undefended ${side}`]);
    }
    if (show.pins) {
      // Pins: 1 = only their pieces pinned (by you), 2 = pins on both sides
      const { pinned, pinners } = findPins(pos, show.pins === 1 ? me : null);
      for (const sq of pinned) marks.push([sq, 'cc-pinned']);
      for (const sq of pinners) marks.push([sq, 'cc-pinner']);
    }

    // Checks: 1 = your checking moves, 2 = also the opponent's checking moves
    const them = me === 'w' ? 'b' : 'w';
    const checks = show.checks ? findChecks(pos, me) : [];
    const theirChecks = show.checks === 2 ? findChecks(pos, them) : [];
    const flipped = board.classList.contains('flipped');

    const key = me + '|' + marks.map(m => m.join(':')).sort().join(',') + '|' + checks.map(c => c.from + c.to).join(',') + '|' + theirChecks.map(c => c.from + c.to).join(',');
    if (key === overlayKey && layer) return;
    overlayKey = key;

    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'cc-attack-layer';
      board.appendChild(layer);
    }
    layer.textContent = '';
    for (const [sq, cls] of marks) {
      const d = document.createElement('div');
      d.className = `cc-mark square-${sq} ${cls}`;
      layer.appendChild(d);
    }
    if (theirChecks.length) drawCheckArrows(layer, theirChecks, flipped, ORANGE, 'cc-check-head-theirs');
    if (checks.length) drawCheckArrows(layer, checks, flipped, GREEN, 'cc-check-head');
  }

  // ---- Square rule: right-click a pawn to draw its "square" ----
  // The square runs from the pawn to its promotion square and is as wide as it is tall, drawn toward the
  // enemy king. If the defending king can step inside it, it catches the pawn. A pawn on its starting
  // rank counts as one rank further on, because it can move two squares.
  const SQRULE_KEY = 'ccFocusSquareRule';
  const elSqToggle = panel.querySelector('.cc-sqrule-toggle');
  let sqRuleOn = false;
  try { sqRuleOn = localStorage.getItem(SQRULE_KEY) === '1'; } catch (e) { /* ignore */ }
  const sqRulePawns = new Set();   // squares ("fr") of pawns that currently show their square
  let sqRuleKey = null;

  function syncSqToggle() {
    elSqToggle.setAttribute('aria-pressed', String(sqRuleOn));
    elSqToggle.textContent = 'Square rule: ' + (sqRuleOn ? 'On' : 'Off');
  }
  syncSqToggle();
  elSqToggle.addEventListener('click', () => {
    sqRuleOn = !sqRuleOn;
    try { localStorage.setItem(SQRULE_KEY, sqRuleOn ? '1' : '0'); } catch (e) { /* ignore */ }
    if (!sqRuleOn) sqRulePawns.clear();
    syncSqToggle();
    sqRuleKey = null;
    updateSquareRule();
  });

  // Which square ("fr") is under the mouse, respecting which way the board is turned
  function squareAtPoint(board, clientX, clientY) {
    const rect = board.getBoundingClientRect();
    const col = Math.floor((clientX - rect.left) / rect.width * 8);
    const row = Math.floor((clientY - rect.top) / rect.height * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    const flipped = board.classList.contains('flipped');
    const f = flipped ? 8 - col : col + 1;
    const r = flipped ? row + 1 : 8 - row;
    return `${f}${r}`;
  }

  function pawnAt(board, sq) {
    const p = readBoard(board).get(sq);
    return p && p.type === 'p' ? p : null;
  }

  // Take over right-clicks on pawns only (capture phase, before chess.com's own handlers)
  function rightClickTarget(e) {
    if (!sqRuleOn || !isOn() || e.button !== 2) return null;
    const board = document.querySelector('#board-primary');
    if (!board || !board.contains(e.target)) return null;
    const sq = squareAtPoint(board, e.clientX, e.clientY);
    return sq && pawnAt(board, sq) ? sq : null;
  }
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
    window.addEventListener(type, e => {
      const sq = rightClickTarget(e);
      if (!sq) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (type === 'pointerdown') {
        if (sqRulePawns.has(sq)) sqRulePawns.delete(sq); else sqRulePawns.add(sq);
        updateSquareRule();
      }
    }, true);
  }
  window.addEventListener('contextmenu', e => {
    if (!sqRuleOn || !isOn()) return;
    const board = document.querySelector('#board-primary');
    if (board && board.contains(e.target)) { e.preventDefault(); }
  }, true);

  // Box covering files f1..f2 and ranks r1..r2 (inclusive), as percentages of the board
  function boxStyle(f1, f2, r1, r2, flipped) {
    const left = flipped ? 8 - f2 : f1 - 1;
    const top = flipped ? r1 - 1 : 8 - r2;
    return `left:${left * 12.5}%;top:${top * 12.5}%;width:${(f2 - f1 + 1) * 12.5}%;height:${(r2 - r1 + 1) * 12.5}%`;
  }

  function updateSquareRule() {
    const board = document.querySelector('#board-primary');
    if (!board) return;
    let layer = board.querySelector(':scope > .cc-square-layer');
    const pos = readBoard(board);

    // Forget pawns that have moved, been captured, or belong to an old puzzle
    for (const sq of [...sqRulePawns]) {
      const p = pos.get(sq);
      if (!p || p.type !== 'p') sqRulePawns.delete(sq);
    }

    if (!sqRuleOn || !isOn() || sqRulePawns.size === 0) {
      if (layer) layer.remove();
      sqRuleKey = null;
      return;
    }

    const flipped = board.classList.contains('flipped');
    const boxes = [];
    for (const sq of sqRulePawns) {
      const pawn = pos.get(sq);
      const f = +sq[0];
      const white = pawn.colour === 'w';
      let r = +sq[1];
      if (white && r === 2) r = 3;          // double step
      if (!white && r === 7) r = 6;
      const promoRank = white ? 8 : 1;
      const size = Math.abs(promoRank - r) + 1;   // squares from pawn to promotion square, inclusive

      // Draw toward the enemy king (or toward the centre if there's no king on the board)
      let kingFile = null;
      for (const [ksq, p] of pos) if (p.type === 'k' && p.colour !== pawn.colour) kingFile = +ksq[0];
      const goRight = kingFile !== null ? kingFile >= f : f <= 4;
      const f1 = goRight ? f : Math.max(1, f - size + 1);
      const f2 = goRight ? Math.min(8, f + size - 1) : f;
      const r1 = Math.min(r, promoRank), r2 = Math.max(r, promoRank);
      boxes.push(boxStyle(f1, f2, r1, r2, flipped));
      boxes.push('promo:' + boxStyle(f, f, promoRank, promoRank, flipped));   // mark the promotion square
    }

    const key = boxes.join('|');
    if (key === sqRuleKey && layer) return;
    sqRuleKey = key;

    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'cc-square-layer';
      board.appendChild(layer);
    }
    layer.textContent = '';
    for (const b of boxes) {
      const d = document.createElement('div');
      const promo = b.startsWith('promo:');
      d.className = 'cc-square-rule' + (promo ? ' cc-promo-mark' : '');
      d.setAttribute('style', promo ? b.slice(6) : b);
      layer.appendChild(d);
    }
  }

  new MutationObserver(() => { checkSolved(); updatePanel(); updateAttacks(); updateSquareRule(); })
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
