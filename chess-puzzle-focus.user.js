// ==UserScript==
// @name         Chess.com Puzzle Focus Mode
// @namespace    leo.chess.focus
// @version      2.7
// @description  Focus mode for chess.com puzzles: fullscreen board, info panel, auto-next, tactical overlays (attacks, undefended, pins, checks, forks, hanging pieces, captures, king safety, skewers/discoveries, square control, trapped pieces), square rule, training tools (hide aids, shortcuts, auto-retry, session stats, rating graph, timer, mistake log) and comfort options. Optional features are switched on in the hover menu.
// @match        https://www.chess.com/*
// @grant        none
// @run-at       document-idle
// @updateURL    https://raw.githubusercontent.com/LeoB30/ChessSiteEdit/main/chess-puzzle-focus.user.js
// @downloadURL  https://raw.githubusercontent.com/LeoB30/ChessSiteEdit/main/chess-puzzle-focus.user.js
// ==/UserScript==

(function () {
  'use strict';

  /* =====================================================================
   * Storage helpers (everything is kept in chess.com's localStorage under "ccFocus…" keys)
   * ===================================================================== */
  const store = {
    get(k, d = null) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) { /* ignore */ } },
    json(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    setJson(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
  };

  /* =====================================================================
   * Optional features (switched on/off in the hover menu)
   * ===================================================================== */
  const FEATURES = [
    { id: 'forks', group: 'Tactical aids', label: 'Forks' },
    { id: 'hanging', group: 'Tactical aids', label: 'Hanging pieces' },
    { id: 'captures', group: 'Tactical aids', label: 'Captures' },
    { id: 'kingZone', group: 'Tactical aids', label: 'King safety zone' },
    { id: 'skewers', group: 'Tactical aids', label: 'Skewers & discovered attacks' },
    { id: 'heatmap', group: 'Tactical aids', label: 'Square control heatmap' },
    { id: 'trapped', group: 'Tactical aids', label: 'Trapped pieces' },
    { id: 'mateFocus', group: 'Tactical aids', label: 'Checkmate puzzles: only king aids' },
    { id: 'pieceFocus', group: 'Tactical aids', label: '"Win a …" puzzles: only aids for that piece' },
    { id: 'hideAids', group: 'Training', label: 'Hide aids until stuck' },
    { id: 'shortcuts', group: 'Training', label: 'Keyboard shortcuts' },
    { id: 'autoRetry', group: 'Training', label: 'Auto-retry on mistakes' },
    { id: 'stats', group: 'Training', label: 'Session stats' },
    { id: 'sparkline', group: 'Training', label: 'Rating graph' },
    { id: 'timer', group: 'Training', label: 'Timer display' },
    { id: 'mistakes', group: 'Training', label: 'Mistake log' },
    { id: 'settingsIO', group: 'Comfort', label: 'Settings export / import' },
    { id: 'boardSize', group: 'Comfort', label: 'Board size slider' },
    { id: 'colours', group: 'Comfort', label: 'Custom colours' },
    { id: 'sounds', group: 'Comfort', label: 'Sound cues' },
    { id: 'otherModes', group: 'Comfort', label: 'Daily puzzle, analysis & vs computer' },
  ];
  const features = store.json('ccFocusFeatures', {});
  const featureOn = id => !!features[id];

  /* =====================================================================
   * Pages
   * Focus mode works on puzzle pages; with "other modes" also on the daily puzzle,
   * analysis and games against the computer. Never in games against people.
   * ===================================================================== */
  const path = () => location.pathname;
  const isPeopleGame = () => /\/game\/|^\/play\/online|^\/live\b/.test(path());
  const isPuzzlePage = () => /^\/puzzles(\/|$)/.test(path());
  const isOtherModePage = () => /^\/(daily|daily-chess-puzzle)\/?$/.test(path()) ||
                               /^\/analysis(\/|$)/.test(path()) || /^\/play\/computer(\/|$)/.test(path());
  const focusAllowed = () => !isPeopleGame() && (isPuzzlePage() || (featureOn('otherModes') && isOtherModePage()));

  const getBoard = () => document.querySelector('#board-layout-chessboard wc-chess-board') ||
                         document.querySelector('wc-chess-board.board');
  const sidebar = () => document.querySelector('#board-layout-sidebar');
  const isOn = () => document.documentElement.classList.contains('cc-focus');

  /* =====================================================================
   * Colours (CSS variables, can be customised)
   * ===================================================================== */
  const COLOURS = [
    { id: 'mine', label: 'Your pieces', def: '#ff9800' },
    { id: 'theirs', label: 'Their pieces', def: '#42a5f5' },
    { id: 'pin', label: 'Pins', def: '#ab47bc' },
    { id: 'check', label: 'Checks / your control', def: '#4caf50' },
    { id: 'capture', label: 'Captures', def: '#fdd835' },
    { id: 'fork', label: 'Forks', def: '#26c6da' },
    { id: 'danger', label: 'Danger / their control', def: '#e53935' },
    { id: 'skewer', label: 'Skewers & discoveries', def: '#00bfa5' },
  ];
  const colourVar = id => getComputedStyle(document.documentElement).getPropertyValue('--cc-' + id).trim() ||
                          COLOURS.find(c => c.id === id).def;
  function applyColours() {
    const custom = store.json('ccFocusColours', {});
    for (const c of COLOURS) {
      if (featureOn('colours') && custom[c.id]) document.documentElement.style.setProperty('--cc-' + c.id, custom[c.id]);
      else document.documentElement.style.removeProperty('--cc-' + c.id);
    }
  }

  /* =====================================================================
   * Styles
   * ===================================================================== */
  const HIDE = [
    '.board-layout-nav', '#board-layout-sidebar', '#board-layout-main-2', '#board-layout-comments',
    '#mobile-top-section', '.opened-chats-container', '#board-layout-controls', '#board-layout-ad', '.board-layout-ad',
  ].join(', ');
  const mix = (v, pct) => `color-mix(in srgb, var(--cc-${v}) ${pct}%, transparent)`;

  const style = document.createElement('style');
  style.textContent = `
    :root { ${COLOURS.map(c => `--cc-${c.id}: ${c.def};`).join(' ')} --cc-board-scale: 1; }
    html.cc-focus :is(${HIDE}) { display: none !important; }
    html.cc-focus body { display: flex !important; justify-content: center; align-items: center; min-height: 100vh; }
    html.cc-focus #board-layout-main { transform: scale(var(--cc-board-scale)); transform-origin: center; }

    #cc-focus-btn {
      position: fixed; left: 68px; bottom: 16px; z-index: 99999; padding: 8px 14px; border: none; border-radius: 6px;
      background: #81b64c; color: #fff; font: 600 14px sans-serif; cursor: pointer; box-shadow: 0 2px 6px rgba(0,0,0,.4);
    }
    #cc-focus-btn:hover { background: #a3d160; }
    html.cc-focus #cc-focus-btn { left: 16px; opacity: .5; }
    html.cc-focus #cc-focus-btn:hover { opacity: 1; }

    /* Panel (top left) */
    #cc-focus-panel { display: none; }
    html.cc-focus #cc-focus-panel {
      display: block; position: fixed; top: 16px; left: 16px; z-index: 99998; width: 240px;
      font: 14px/1.4 sans-serif; color: #fff;
    }
    #cc-focus-panel .cc-box { padding: 12px 14px; border-radius: 8px; background: #2f2d2a; border: 1px solid #3d3a36; box-shadow: 0 4px 14px rgba(0,0,0,.35); }
    #cc-focus-panel .cc-tomove { display: flex; align-items: center; gap: 8px; font-weight: 700; }
    #cc-focus-panel .cc-swatch { width: 16px; height: 16px; border-radius: 3px; border: 1px solid #888; flex: none; }
    #cc-focus-panel .cc-msg { margin-top: 6px; color: #ddd; }
    #cc-focus-panel .cc-line { margin-top: 6px; font-variant-numeric: tabular-nums; }
    #cc-focus-panel .cc-rating { margin-top: 10px; font-weight: 700; color: #bbb; }
    #cc-focus-panel .cc-countdown { color: #81b64c; font-weight: 700; }
    #cc-focus-panel .cc-aids { color: #ffd54f; font-weight: 700; }
    #cc-focus-panel .cc-timer { color: #bbb; font-weight: 700; }
    #cc-focus-panel .cc-timer.cc-over { color: #ef5350; }
    #cc-focus-panel .cc-stats { color: #bbb; font-size: 13px; }
    #cc-focus-panel .cc-spark { display: block; margin-top: 6px; width: 100%; height: 36px; }
    #cc-focus-panel .cc-spark:empty { display: none; }
    #cc-focus-panel :is(.cc-msg, .cc-tomove, .cc-line, .cc-rating):empty { display: none; }

    /* Hover menu */
    #cc-focus-panel .cc-menu { display: none; padding-top: 8px; }
    #cc-focus-panel:hover .cc-menu { display: block; }
    #cc-focus-panel .cc-menu > .cc-box { display: flex; flex-direction: column; gap: 10px; max-height: calc(100vh - 220px); overflow-y: auto; }
    #cc-focus-panel .cc-btn {
      padding: 8px 12px; border: none; border-radius: 6px; background: #81b64c; color: #fff;
      font: 600 14px sans-serif; cursor: pointer;
    }
    #cc-focus-panel .cc-btn:hover { background: #a3d160; }
    #cc-focus-panel .cc-btn:disabled { background: #555; color: #999; cursor: default; }
    #cc-focus-panel .cc-btn.cc-small { padding: 5px 10px; font-size: 13px; background: #444; }
    #cc-focus-panel .cc-btn.cc-small:hover { background: #555; }
    #cc-focus-panel label { display: flex; align-items: center; justify-content: space-between; gap: 8px; color: #ddd; }
    #cc-focus-panel input[type=number] {
      width: 64px; padding: 4px 6px; border: 1px solid #555; border-radius: 4px; background: #222; color: #fff;
      font: 14px sans-serif; text-align: right;
    }
    #cc-focus-panel input[type=range] { width: 120px; }
    #cc-focus-panel input[type=color] { width: 36px; height: 24px; padding: 0; border: 1px solid #555; background: none; }
    #cc-focus-panel textarea {
      width: 100%; box-sizing: border-box; height: 70px; background: #222; color: #ddd; border: 1px solid #555;
      border-radius: 4px; font: 11px monospace;
    }
    #cc-focus-panel .cc-hint-text { font-size: 12px; color: #888; }
    #cc-focus-panel .cc-section { display: flex; flex-direction: column; gap: 8px; padding-top: 10px; border-top: 1px solid #444; }
    #cc-focus-panel .cc-section h4 { margin: 0; font-size: 12px; color: #aaa; font-weight: 700; }
    #cc-focus-panel .cc-row { display: flex; gap: 6px; flex-wrap: wrap; }
    #cc-focus-panel .cc-check { justify-content: flex-start; font-size: 13px; cursor: pointer; }
    #cc-focus-panel .cc-check input { margin: 0; }
    #cc-focus-panel .cc-menu-toggle {
      padding: 8px 12px; border: 1px solid #555; border-radius: 6px; background: transparent; color: #ddd;
      font: 600 14px sans-serif; cursor: pointer; text-align: left;
    }
    #cc-focus-panel .cc-menu-toggle:hover { border-color: #888; }
    #cc-focus-panel .cc-menu-toggle[aria-pressed="true"] { border-color: #81b64c; color: #fff; background: rgba(129,182,76,.15); }
    #cc-focus-panel .cc-mistake { display: flex; gap: 8px; align-items: center; font-size: 12px; color: #bbb; }
    #cc-focus-panel .cc-mistake a { color: #81b64c; cursor: pointer; }
    #cc-focus-panel .cc-kbd { font: 12px/1.6 sans-serif; color: #bbb; }
    #cc-focus-panel .cc-kbd b { display: inline-block; min-width: 16px; padding: 0 4px; border: 1px solid #555; border-radius: 3px; text-align: center; color: #fff; }

    /* Board aids menu: bottom left, above the Show all button, opens upwards on hover */
    #cc-attack-ctrl { display: none; }
    html.cc-focus #cc-attack-ctrl {
      display: flex; flex-direction: column; position: fixed; left: 16px; bottom: 60px; z-index: 99997; width: 200px;
      font: 12px/1.3 sans-serif; color: #aaa;
    }
    #cc-attack-ctrl .cc-aids-handle {
      padding: 8px 12px; border: 1px solid #3d3a36; border-radius: 6px; background: #2f2d2a; color: #ddd;
      font: 600 13px sans-serif; cursor: default; box-shadow: 0 4px 14px rgba(0,0,0,.35);
    }
    #cc-attack-ctrl .cc-aids-list {
      display: none; flex-direction: column; gap: 6px; margin-bottom: 8px; padding: 10px; max-height: calc(100vh - 140px); overflow-y: auto;
      border: 1px solid #3d3a36; border-radius: 8px; background: #2f2d2a; box-shadow: 0 4px 14px rgba(0,0,0,.35);
    }
    #cc-attack-ctrl:hover .cc-aids-list { display: flex; }
    #cc-attack-ctrl .cc-toggle {
      padding: 7px 10px; border: 1px solid #555; border-radius: 6px; background: #2f2d2a; color: #ddd;
      font: 600 13px sans-serif; cursor: pointer; text-align: left;
    }
    #cc-attack-ctrl .cc-toggle:hover { border-color: #888; }
    #cc-attack-ctrl .cc-toggle[aria-pressed="true"] { border-color: #81b64c; color: #fff; background: rgba(129,182,76,.15); }
    #cc-attack-ctrl .cc-legend { display: none; flex-direction: column; gap: 3px; margin-bottom: 4px; }
    #cc-attack-ctrl .cc-toggle[aria-pressed="true"] + .cc-legend { display: flex; }
    #cc-attack-ctrl .cc-legend span,
    #cc-preset-ctrl .cc-legend span {
      display: inline-block; width: 12px; height: 12px; border-radius: 3px; margin-right: 6px; vertical-align: -1px; box-sizing: border-box;
    }
    #cc-attack-ctrl [hidden] { display: none !important; }

    /* Aid presets: three tick boxes just outside the board's left edge, vertically centred */
    #cc-preset-ctrl { display: none; }
    html.cc-focus #cc-preset-ctrl {
      display: flex; flex-direction: column; gap: 6px; position: absolute; z-index: 10;
      right: calc(100% + 10px); top: 50%; transform: translateY(-50%); width: 150px;
      font: 600 13px/1.3 sans-serif; color: #ddd;
    }
    #cc-preset-ctrl label {
      display: flex; align-items: center; gap: 8px; padding: 8px 10px; border: 1px solid #555; border-radius: 6px;
      background: #2f2d2a; cursor: pointer;
    }
    #cc-preset-ctrl label:hover { border-color: #888; }
    #cc-preset-ctrl label:has(input:checked) { border-color: #81b64c; color: #fff; background: #36402c; }
    #cc-preset-ctrl input { margin: 0; accent-color: #81b64c; width: 16px; height: 16px; }
    #cc-preset-ctrl .cc-custom { font: 12px sans-serif; color: #888; padding: 0 2px; }

    /* Board overlays. square-XY classes are chess.com's own, so markers land on the right square either way up. */
    .cc-attack-layer { position: absolute; inset: 0; pointer-events: none; z-index: 3; }
    .cc-mark { position: absolute; top: 0; left: 0; width: 12.5%; height: 12.5%; box-sizing: border-box; pointer-events: none; }
    .cc-attacked.cc-mine   { box-shadow: inset 0 0 0 4px var(--cc-mine);   background: ${mix('mine', 18)}; }
    .cc-attacked.cc-theirs { box-shadow: inset 0 0 0 4px var(--cc-theirs); background: ${mix('theirs', 15)}; }
    .cc-undefended.cc-mine   { outline: 4px dashed var(--cc-mine);   outline-offset: -10px; }
    .cc-undefended.cc-theirs { outline: 4px dashed var(--cc-theirs); outline-offset: -10px; }
    .cc-pinned { background: repeating-linear-gradient(45deg, ${mix('pin', 45)} 0 6px, transparent 6px 12px);
                 box-shadow: inset 0 0 0 2px var(--cc-pin); }
    .cc-dot::after { content: ""; position: absolute; top: 6%; right: 6%; width: 22%; height: 22%; border-radius: 50%;
                     box-shadow: 0 0 0 2px #fff; background: var(--cc-dot); }
    .cc-pinner { --cc-dot: var(--cc-pin); }
    .cc-skewerer { --cc-dot: var(--cc-skewer); }
    .cc-badge::before {
      content: attr(data-badge); position: absolute; top: 5%; left: 5%; width: 26%; height: 26%; border-radius: 50%;
      display: flex; align-items: center; justify-content: center; font: 800 min(1.6vh, 14px)/1 sans-serif; color: #fff;
      background: var(--cc-badge); box-shadow: 0 0 0 2px #fff;
    }
    .cc-hanging.cc-mine { --cc-badge: var(--cc-mine); }
    .cc-hanging.cc-theirs { --cc-badge: var(--cc-theirs); }
    .cc-discoverer { --cc-badge: var(--cc-skewer); }
    .cc-skewered { outline: 4px dotted var(--cc-skewer); outline-offset: -6px; }
    .cc-trapped { background: repeating-linear-gradient(45deg, rgba(0,0,0,.35) 0 3px, transparent 3px 9px),
                              repeating-linear-gradient(-45deg, rgba(0,0,0,.35) 0 3px, transparent 3px 9px);
                  box-shadow: inset 0 0 0 3px rgba(30,30,30,.8); }
    .cc-kz-attacked { background: ${mix('danger', 35)}; }
    .cc-kz-escape::after { content: ""; position: absolute; left: 38%; top: 38%; width: 24%; height: 24%; border-radius: 50%;
                           background: var(--cc-check); box-shadow: 0 0 0 2px #fff; }
    .cc-heat { }
    .cc-flash { position: absolute; inset: 0; background: ${mix('danger', 45)}; pointer-events: none; z-index: 6;
                animation: cc-flash .7s ease-out forwards; }
    @keyframes cc-flash { from { opacity: 1; } to { opacity: 0; } }
    .cc-arrows-svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; pointer-events: none; }

    /* Square rule */
    .cc-square-layer { position: absolute; inset: 0; pointer-events: none; z-index: 4; }
    .cc-square-rule { position: absolute; box-sizing: border-box; pointer-events: none;
                      border: 4px dashed rgba(255, 213, 79, .95); background: rgba(255, 213, 79, .14); border-radius: 4px; }
    .cc-square-rule.cc-promo-mark { border-style: solid; background: rgba(255, 213, 79, .35); border-width: 3px; }
  `;
  document.head.appendChild(style);

  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* =====================================================================
   * Sounds (Web Audio beeps; only when the "Sound cues" feature is on)
   * ===================================================================== */
  let audioCtx = null;
  function beep(freqs, dur = 0.12, gap = 0.02, vol = 0.08) {
    if (!featureOn('sounds') || !isOn()) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      let t = audioCtx.currentTime;
      for (const f of freqs) {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(audioCtx.destination);
        o.start(t); o.stop(t + dur);
        t += dur + gap;
      }
    } catch (e) { /* audio unavailable */ }
  }
  const sound = {
    solved: () => beep([660, 880], 0.12),
    wrong: () => beep([220], 0.3),
    tick: () => beep([1200], 0.05, 0, 0.05),
  };

  /* =====================================================================
   * Chess logic (reads chess.com's piece elements: "piece wp square-72" = white pawn on g2)
   * ===================================================================== */
  function readBoard(board) {
    const pos = new Map();
    if (!board) return pos;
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
  const KNIGHT = [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
  const onBoard = (x, y) => x >= 1 && x <= 8 && y >= 1 && y <= 8;
  const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
  const other = c => (c === 'w' ? 'b' : 'w');
  const slideDirs = t => (t === 'b' ? DIAG : t === 'r' ? ORTHO : t === 'q' ? [...ORTHO, ...DIAG] : []);

  // Squares the piece on (f, r) attacks or defends (including squares holding its own pieces)
  function attacksFrom(pos, f, r, piece) {
    const out = [];
    const add = (x, y) => { if (onBoard(x, y)) out.push(`${x}${y}`); };
    switch (piece.type) {
      case 'p': { const dy = piece.colour === 'w' ? 1 : -1; add(f - 1, r + dy); add(f + 1, r + dy); break; }
      case 'n': for (const [dx, dy] of KNIGHT) add(f + dx, r + dy); break;
      case 'k': for (const [dx, dy] of [...ORTHO, ...DIAG]) add(f + dx, r + dy); break;
      default:
        for (const [dx, dy] of slideDirs(piece.type)) {
          let x = f + dx, y = r + dy;
          while (onBoard(x, y)) {
            out.push(`${x}${y}`);
            if (pos.has(`${x}${y}`)) break;
            x += dx; y += dy;
          }
        }
    }
    return out;
  }

  // For every square: the pieces of each colour that attack/defend it
  function coverage(pos) {
    const cover = new Map();
    for (const [sq, piece] of pos) {
      for (const t of attacksFrom(pos, +sq[0], +sq[1], piece)) {
        let c = cover.get(t);
        if (!c) cover.set(t, (c = { w: [], b: [] }));
        c[piece.colour].push(piece.type);
      }
    }
    return cover;
  }
  const coverAt = (cover, sq) => cover.get(sq) || { w: [], b: [] };
  const minValue = types => Math.min(...types.map(t => VALUE[t]));

  function isAttacked(pos, sq, byColour) {
    for (const [from, p] of pos) {
      if (p.colour === byColour && attacksFrom(pos, +from[0], +from[1], p).includes(sq)) return true;
    }
    return false;
  }
  function kingSquare(pos, colour) {
    for (const [sq, p] of pos) if (p.colour === colour && p.type === 'k') return sq;
    return null;
  }

  // Pseudo-legal moves for one piece (no castling or en passant)
  function movesFor(pos, from, piece) {
    const f = +from[0], r = +from[1];
    const out = [];
    const occ = (x, y) => pos.get(`${x}${y}`);
    if (piece.type === 'p') {
      const dy = piece.colour === 'w' ? 1 : -1, start = piece.colour === 'w' ? 2 : 7, last = piece.colour === 'w' ? 8 : 1;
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

  // Legal moves for a side: each { from, to, piece, captured, next } (next = position after the move)
  function legalMoves(pos, side) {
    const enemy = other(side);
    const list = [];
    for (const [from, piece] of pos) {
      if (piece.colour !== side) continue;
      for (const m of movesFor(pos, from, piece)) {
        const next = new Map(pos);
        next.delete(from);
        const moved = m.promo ? { colour: side, type: m.promo } : piece;
        next.set(m.to, moved);
        const k = kingSquare(next, side);
        if (k && isAttacked(next, k, enemy)) continue;
        list.push({ from, to: m.to, piece: moved, captured: pos.get(m.to) || null, next });
      }
    }
    return list;
  }

  const dedupe = moves => { const seen = new Set(); return moves.filter(m => { const k = m.from + m.to; if (seen.has(k)) return false; seen.add(k); return true; }); };

  function findChecks(pos, side) {
    const ek = kingSquare(pos, other(side));
    if (!ek) return [];
    return dedupe(legalMoves(pos, side).filter(m => isAttacked(m.next, kingSquare(m.next, other(side)), side)));
  }

  function findCaptures(pos, side) {
    return dedupe(legalMoves(pos, side).filter(m => m.captured));
  }

  // Forks: after the move, the moved piece attacks 2+ worthwhile enemy pieces
  // (the king, anything worth more than the forking piece, or anything undefended),
  // and the forking piece isn't simply lost (it gives check, or its square is safe).
  function findForks(pos, side) {
    const enemy = other(side);
    const out = [];
    for (const m of legalMoves(pos, side)) {
      const cover = coverage(m.next);
      const targets = attacksFrom(m.next, +m.to[0], +m.to[1], m.piece).filter(sq => {
        const t = m.next.get(sq);
        if (!t || t.colour !== enemy) return false;
        return t.type === 'k' || VALUE[t.type] > VALUE[m.piece.type] || coverAt(cover, sq)[enemy].length === 0;
      });
      if (targets.length < 2) continue;
      const givesCheck = targets.some(sq => m.next.get(sq).type === 'k');
      const c = coverAt(cover, m.to);
      const safe = c[enemy].length === 0 || (c[side].length > 0 && minValue(c[enemy]) >= VALUE[m.piece.type]);
      if (givesCheck || safe) out.push(m);
    }
    return dedupe(out);
  }

  // Hanging: attacked and either undefended, or attacked by something worth less
  function findHanging(pos, cover) {
    const out = [];
    for (const [sq, p] of pos) {
      if (p.type === 'k') continue;
      const c = coverAt(cover, sq);
      const att = c[other(p.colour)], def = c[p.colour];
      if (att.length && (def.length === 0 || minValue(att) < VALUE[p.type])) out.push(sq);
    }
    return out;
  }

  // Pins: a slider looks through an enemy piece at a more valuable enemy piece (or the king) behind it
  // kingOnly: only pins against the king
  function findPins(pos, onlyBy = null, kingOnly = false) {
    const pinned = new Set(), pinners = new Set();
    const pairs = [];   // { pinned, pinner, behind }
    for (const [sq, attacker] of pos) {
      if (onlyBy && attacker.colour !== onlyBy) continue;
      for (const [dx, dy] of slideDirs(attacker.type)) {
        let x = +sq[0] + dx, y = +sq[1] + dy, first = null;
        while (onBoard(x, y)) {
          const here = pos.get(`${x}${y}`);
          if (here) {
            if (!first) {
              if (here.colour === attacker.colour) break;
              first = { sq: `${x}${y}`, piece: here };
            } else {
              if (here.colour === first.piece.colour && (here.type === 'k' || (!kingOnly && VALUE[here.type] > VALUE[first.piece.type]))) {
                pinned.add(first.sq); pinners.add(sq);
                pairs.push({ pinned: first.sq, pinner: sq, behind: `${x}${y}` });
              }
              break;
            }
          }
          x += dx; y += dy;
        }
      }
    }
    return { pinned, pinners, pairs };
  }

  // Skewers: a slider attacks a valuable enemy piece (or the king) with a less valuable enemy piece behind it.
  // Discovered attacks: one of your pieces blocks your own slider's line to a worthwhile enemy piece,
  // so moving it off the line uncovers the attack.
  function findSkewersAndDiscoveries(pos, side) {
    const enemy = other(side);
    const skewered = new Set(), skewerers = new Set(), discoverers = new Set();
    const kingSkewered = new Set(), kingSkewerers = new Set(), kingDiscoverers = new Set();   // involving the enemy king
    const skewerPairs = [], discoveryPairs = [];   // { front, behind, by } and { mover, target }
    const cover = coverage(pos);
    let legal = null;
    for (const [sq, s] of pos) {
      if (s.colour !== side) continue;
      for (const [dx, dy] of slideDirs(s.type)) {
        let x = +sq[0] + dx, y = +sq[1] + dy, first = null;
        const line = [];
        while (onBoard(x, y)) {
          const key = `${x}${y}`;
          const here = pos.get(key);
          if (here) {
            if (!first) { first = { sq: key, piece: here }; }
            else {
              if (first.piece.colour === enemy && here.colour === enemy &&
                  (first.piece.type === 'k' || VALUE[first.piece.type] > VALUE[here.type])) {
                skewered.add(first.sq); skewerers.add(sq);
                if (first.piece.type === 'k') { kingSkewered.add(first.sq); kingSkewerers.add(sq); }
                skewerPairs.push({ front: first.sq, behind: key, by: sq });
              }
              if (first.piece.colour === side && here.colour === enemy &&
                  (here.type === 'k' || VALUE[here.type] >= 3 || coverAt(cover, key)[enemy].length === 0)) {
                legal = legal || legalMoves(pos, side);
                const lineSet = new Set([...line, sq]);
                if (legal.some(m => m.from === first.sq && !lineSet.has(m.to))) {
                  discoverers.add(first.sq);
                  if (here.type === 'k') kingDiscoverers.add(first.sq);   // discovered check
                  discoveryPairs.push({ mover: first.sq, target: key });
                }
              }
              break;
            }
          }
          if (!first) line.push(key); else if (!line.includes(key)) line.push(key);
          x += dx; y += dy;
        }
      }
    }
    return { skewered, skewerers, discoverers, kingSkewered, kingSkewerers, kingDiscoverers, skewerPairs, discoveryPairs };
  }

  // Trapped: a piece (not pawn/king) that is under threat and has no safe square to go to
  function findTrapped(pos, side) {
    const enemy = other(side);
    const out = [];
    const cover = coverage(pos);
    const moves = legalMoves(pos, side);
    const threatened = (sq, p, cv) => {
      const c = coverAt(cv, sq);
      return c[enemy].length > 0 && (c[side].length === 0 || minValue(c[enemy]) < VALUE[p.type]);
    };
    for (const [sq, p] of pos) {
      if (p.colour !== side || p.type === 'p' || p.type === 'k') continue;
      if (!threatened(sq, p, cover)) continue;
      const escapes = moves.filter(m => m.from === sq).filter(m => !threatened(m.to, p, coverage(m.next)));
      if (escapes.length === 0) out.push(sq);
    }
    return out;
  }

  // King safety: squares around a king the enemy attacks, and the king's free escape squares
  function kingZone(pos, colour) {
    const k = kingSquare(pos, colour);
    if (!k) return { attacked: [], escapes: [] };
    const without = new Map(pos);
    without.delete(k);                       // so sliders "see through" where the king stands
    const attacked = [], escapes = [];
    for (const [dx, dy] of [...ORTHO, ...DIAG]) {
      const x = +k[0] + dx, y = +k[1] + dy;
      if (!onBoard(x, y)) continue;
      const sq = `${x}${y}`;
      const occ = pos.get(sq);
      if (isAttacked(without, sq, other(colour))) attacked.push(sq);
      else if (!occ || occ.colour !== colour) escapes.push(sq);
    }
    return { attacked, escapes };
  }

  // FEN of a position (castling / en passant unknown)
  function toFen(pos, sideToMove) {
    const rows = [];
    for (let r = 8; r >= 1; r--) {
      let row = '', empty = 0;
      for (let f = 1; f <= 8; f++) {
        const p = pos.get(`${f}${r}`);
        if (!p) { empty++; continue; }
        if (empty) { row += empty; empty = 0; }
        row += p.colour === 'w' ? p.type.toUpperCase() : p.type;
      }
      if (empty) row += empty;
      rows.push(row);
    }
    return `${rows.join('/')} ${sideToMove} - - 0 1`;
  }
  const posKey = pos => [...pos].map(([s, p]) => s + p.colour + p.type).sort().join('');
  function posDiff(a, b) {
    let n = 0;
    for (let f = 1; f <= 8; f++) for (let r = 1; r <= 8; r++) {
      const k = `${f}${r}`, x = a.get(k), y = b.get(k);
      if ((x && x.colour + x.type) !== (y && y.colour + y.type)) n++;
    }
    return n;
  }

  /* =====================================================================
   * Focus button
   * ===================================================================== */
  const btn = document.createElement('button');
  btn.id = 'cc-focus-btn';
  btn.textContent = 'Focus';

  function setFocus(on) {
    document.documentElement.classList.toggle('cc-focus', on);
    btn.textContent = on ? 'Show all' : 'Focus';
    if (on) { wasSolved = isSolved(); startSession(); }
    else cancelAutoNext();
    applyBoardScale();
    refreshAll(true);
    setTimeout(() => window.dispatchEvent(new Event('resize')), 100);
  }
  async function toggleFocus() {
    const on = !isOn();
    setFocus(on);
    try {
      if (on && !document.fullscreenElement) await document.documentElement.requestFullscreen();
      if (!on && document.fullscreenElement) await document.exitFullscreen();
    } catch (e) { console.log('Focus mode: fullscreen not available', e); }
  }
  btn.addEventListener('click', toggleFocus);
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && isOn()) setFocus(false);
  });

  /* =====================================================================
   * Panel + hover menu
   * ===================================================================== */
  const panel = document.createElement('div');
  panel.id = 'cc-focus-panel';
  panel.innerHTML = `
    <div class="cc-box">
      <div class="cc-tomove"></div>
      <div class="cc-msg"></div>
      <div class="cc-rating"></div>
      <div class="cc-line cc-timer" data-feature="timer"></div>
      <div class="cc-line cc-stats" data-feature="stats"></div>
      <svg class="cc-spark" data-feature="sparkline" viewBox="0 0 230 36" preserveAspectRatio="none"></svg>
      <div class="cc-line cc-aids"></div>
      <div class="cc-line cc-focus-note" style="color:#ef9a9a;font-weight:700"></div>
      <div class="cc-line cc-countdown"></div>
    </div>
    <div class="cc-menu">
      <div class="cc-box">
        <button class="cc-btn cc-next" type="button">Next puzzle</button>
        <label>Auto-next after (seconds) <input class="cc-delay" type="number" min="0" step="0.5"></label>
        <div class="cc-hint-text">Leave empty to turn auto-next off.</div>
        <button class="cc-menu-toggle cc-sqrule-toggle" type="button" aria-pressed="false">Square rule: Off</button>
        <div class="cc-hint-text">When on, right-click a pawn to draw its square. Right-click it again to remove it.</div>

        <div class="cc-section" data-feature="hideAids">
          <h4>Hide aids until stuck</h4>
          <label>Show aids after (seconds) <input class="cc-aids-delay" type="number" min="0" step="1"></label>
          <label>Add per move you make (seconds) <input class="cc-aids-per-move" type="number" min="0" step="1"></label>
          <button class="cc-btn cc-small cc-show-aids" type="button">Show aids now</button>
        </div>
        <div class="cc-section" data-feature="timer">
          <h4>Timer</h4>
          <label>Turn red after (seconds) <input class="cc-timer-limit" type="number" min="0" step="5"></label>
        </div>
        <div class="cc-section" data-feature="stats">
          <h4>Session stats</h4>
          <button class="cc-btn cc-small cc-reset-stats" type="button">Reset session</button>
        </div>
        <div class="cc-section" data-feature="boardSize">
          <h4>Board size</h4>
          <label><input class="cc-scale" type="range" min="50" max="130" step="5"> <span class="cc-scale-val"></span></label>
        </div>
        <div class="cc-section" data-feature="colours">
          <h4>Colours</h4>
          <div class="cc-colours"></div>
          <button class="cc-btn cc-small cc-reset-colours" type="button">Reset colours</button>
        </div>
        <div class="cc-section" data-feature="mistakes">
          <h4>Mistake log</h4>
          <div class="cc-mistakes"></div>
          <button class="cc-btn cc-small cc-clear-mistakes" type="button">Clear log</button>
        </div>
        <div class="cc-section" data-feature="shortcuts">
          <h4>Keyboard shortcuts</h4>
          <div class="cc-kbd"><b>F</b> focus mode &nbsp;<b>N</b> next &nbsp;<b>H</b> hint &nbsp;<b>R</b> retry<br>
            <b>A</b> show aids now &nbsp;<b>1</b>–<b>9</b>, <b>0</b> Board aids toggles (top to bottom)</div>
        </div>
        <div class="cc-section" data-feature="settingsIO">
          <h4>Settings</h4>
          <textarea class="cc-settings-text" placeholder="Click Export to copy your settings, or paste settings here and click Import."></textarea>
          <div class="cc-row">
            <button class="cc-btn cc-small cc-export" type="button">Export</button>
            <button class="cc-btn cc-small cc-import" type="button">Import</button>
          </div>
        </div>

        <div class="cc-section cc-features"><h4>Features</h4></div>
      </div>
    </div>`;
  const $p = sel => panel.querySelector(sel);
  const elToMove = $p('.cc-tomove'), elMsg = $p('.cc-msg'), elRating = $p('.cc-rating'), elCountdown = $p('.cc-countdown');
  const elTimer = $p('.cc-timer'), elStats = $p('.cc-stats'), elSpark = $p('.cc-spark'), elAids = $p('.cc-aids');
  const elNext = $p('.cc-next'), elDelay = $p('.cc-delay');

  // Inputs in the panel must not trigger chess.com or our own keyboard shortcuts
  panel.addEventListener('keydown', e => { if (e.target.matches('input, textarea')) e.stopPropagation(); });

  // Feature checkboxes
  {
    const box = $p('.cc-features');
    let group = null;
    for (const f of FEATURES) {
      if (f.group !== group) {
        group = f.group;
        const h = document.createElement('div');
        h.className = 'cc-hint-text';
        h.textContent = group;
        box.appendChild(h);
      }
      const lab = document.createElement('label');
      lab.className = 'cc-check';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = featureOn(f.id);
      cb.addEventListener('change', () => {
        features[f.id] = cb.checked;
        store.setJson('ccFocusFeatures', features);
        applyFeatures();
      });
      lab.append(cb, document.createTextNode(f.label));
      box.appendChild(lab);
    }
  }

  // Show/hide everything that belongs to a feature
  function applyFeatures() {
    for (const el of document.querySelectorAll('[data-feature]')) {
      const on = el.dataset.feature.split(' ').every(featureOn);
      el.hidden = !on;
      if (el instanceof SVGElement) el.style.display = on ? '' : 'none';
    }
    for (const t of BOARD_TOGGLES) {
      if (!t.feature) continue;
      const on = featureOn(t.feature);
      t.button.hidden = !on;
      t.legendEl.hidden = !on;
      if (!on && show[t.id]) { show[t.id] = 0; t.sync(); }
    }
    syncPresets();
    applyColours();
    applyBoardScale();
    if (!featureOn('hideAids')) aidsHiddenUntil = 0;
    renderMistakes();
    update();
    refreshAll(true);
  }

  // ---- Auto-next delay ----
  const DELAY_KEY = 'ccFocusAutoNextSeconds', OFF = 'off';
  function getDelaySeconds() {
    const v = parseFloat(store.get(DELAY_KEY, '2'));
    return !isNaN(v) && v >= 0 ? v : 2;
  }
  const autoNextEnabled = () => store.get(DELAY_KEY) !== OFF;
  function loadDelayField() { elDelay.value = store.get(DELAY_KEY) === OFF ? '' : String(getDelaySeconds()); }
  elDelay.addEventListener('change', () => {
    const v = parseFloat(elDelay.value);
    if (elDelay.value.trim() === '') store.set(DELAY_KEY, OFF);
    else if (!isNaN(v) && v >= 0) store.set(DELAY_KEY, v);
    loadDelayField();
  });
  loadDelayField();
  elNext.addEventListener('click', () => { cancelAutoNext(); clickNext(); });

  // ---- Hide aids ----
  const AIDS_KEY = 'ccFocusAidsDelay';
  const aidsDelay = () => { const v = parseFloat(store.get(AIDS_KEY, '20')); return isNaN(v) ? 20 : Math.max(0, v); };
  $p('.cc-aids-delay').value = aidsDelay();
  $p('.cc-aids-delay').addEventListener('change', e => { store.set(AIDS_KEY, Math.max(0, parseFloat(e.target.value) || 0)); e.target.value = aidsDelay(); });
  let aidsHiddenUntil = 0;
  const aidsHidden = () => featureOn('hideAids') && Date.now() < aidsHiddenUntil;
  // Each move you make adds more hidden time (default 10 s). If the wait had already run out, the aids are hidden
  // again for that long, so you get fresh thinking time in the new position. Not after "Show aids now" / A.
  const AIDS_MOVE_KEY = 'ccFocusAidsPerMove';
  const aidsPerMove = () => { const v = parseFloat(store.get(AIDS_MOVE_KEY, '10')); return isNaN(v) ? 10 : Math.max(0, v); };
  $p('.cc-aids-per-move').value = aidsPerMove();
  $p('.cc-aids-per-move').addEventListener('change', e => { store.set(AIDS_MOVE_KEY, Math.max(0, parseFloat(e.target.value) || 0)); e.target.value = aidsPerMove(); });
  let aidsRevealedByHand = false;
  function extendAidsForMove() {
    if (!featureOn('hideAids') || aidsRevealedByHand || !aidsPerMove()) return;
    aidsHiddenUntil = Math.max(aidsHiddenUntil, Date.now()) + aidsPerMove() * 1000;
    // (no redraw here: this runs inside the main refresh, which hides the overlays right after)
  }
  function showAidsNow() { aidsHiddenUntil = 0; aidsRevealedByHand = true; refreshAll(true); }
  $p('.cc-show-aids').addEventListener('click', showAidsNow);

  // ---- Timer limit ----
  const TIMER_KEY = 'ccFocusTimerLimit';
  $p('.cc-timer-limit').value = store.get(TIMER_KEY, '60');
  $p('.cc-timer-limit').addEventListener('change', e => store.set(TIMER_KEY, e.target.value.trim()));

  // ---- Board size ----
  const SCALE_KEY = 'ccFocusBoardScale';
  const elScale = $p('.cc-scale'), elScaleVal = $p('.cc-scale-val');
  elScale.value = store.get(SCALE_KEY, '100');
  function applyBoardScale() {
    const pct = featureOn('boardSize') ? parseInt(elScale.value, 10) || 100 : 100;
    elScaleVal.textContent = pct + '%';
    document.documentElement.style.setProperty('--cc-board-scale', String(pct / 100));
  }
  elScale.addEventListener('input', () => { store.set(SCALE_KEY, elScale.value); applyBoardScale(); });

  // ---- Colours ----
  {
    const box = $p('.cc-colours');
    const custom = store.json('ccFocusColours', {});
    for (const c of COLOURS) {
      const lab = document.createElement('label');
      const inp = document.createElement('input');
      inp.type = 'color';
      inp.value = custom[c.id] || c.def;
      inp.dataset.colour = c.id;
      inp.addEventListener('input', () => {
        const cur = store.json('ccFocusColours', {});
        cur[c.id] = inp.value;
        store.setJson('ccFocusColours', cur);
        applyColours();
        refreshAll(true);
      });
      lab.append(document.createTextNode(c.label), inp);
      box.appendChild(lab);
    }
    $p('.cc-reset-colours').addEventListener('click', () => {
      store.setJson('ccFocusColours', {});
      for (const inp of box.querySelectorAll('input')) inp.value = COLOURS.find(c => c.id === inp.dataset.colour).def;
      applyColours();
      refreshAll(true);
    });
  }

  // ---- Settings export / import ----
  $p('.cc-export').addEventListener('click', async () => {
    const data = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('ccFocus')) data[k] = localStorage.getItem(k);
      }
    } catch (e) { /* ignore */ }
    const text = JSON.stringify(data);
    $p('.cc-settings-text').value = text;
    try { await navigator.clipboard.writeText(text); $p('.cc-export').textContent = 'Copied!'; }
    catch (e) { $p('.cc-export').textContent = 'Exported (copy the text)'; }
    setTimeout(() => { $p('.cc-export').textContent = 'Export'; }, 2000);
  });
  $p('.cc-import').addEventListener('click', () => {
    try {
      const data = JSON.parse($p('.cc-settings-text').value);
      for (const [k, v] of Object.entries(data)) if (k.startsWith('ccFocus')) localStorage.setItem(k, String(v));
      location.reload();
    } catch (e) {
      $p('.cc-import').textContent = 'Not valid settings';
      setTimeout(() => { $p('.cc-import').textContent = 'Import'; }, 2000);
    }
  });

  // ---- Mistake log ----
  const MISTAKES_KEY = 'ccFocusMistakes';
  function renderMistakes() {
    const box = $p('.cc-mistakes');
    const list = store.json(MISTAKES_KEY, []);
    box.textContent = '';
    if (!list.length) { box.innerHTML = '<div class="cc-hint-text">No mistakes logged yet.</div>'; return; }
    for (const m of list.slice(-10).reverse()) {
      const row = document.createElement('div');
      row.className = 'cc-mistake';
      const d = new Date(m.t);
      const when = d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' +
                   d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
      row.innerHTML = `<span>${esc(when)}</span>
        <a href="https://www.chess.com/analysis?fen=${encodeURIComponent(m.fen)}" target="_blank" rel="noopener">Analyse</a>
        <a class="cc-copy-fen">Copy FEN</a>`;
      row.querySelector('.cc-copy-fen').addEventListener('click', async ev => {
        try { await navigator.clipboard.writeText(m.fen); ev.target.textContent = 'Copied'; } catch (e) { ev.target.textContent = m.fen; }
      });
      box.appendChild(row);
    }
    const more = document.createElement('div');
    more.className = 'cc-hint-text';
    more.textContent = `${list.length} logged in total (newest shown).`;
    box.appendChild(more);
  }
  function logMistake(fen) {
    if (!fen) return;
    const list = store.json(MISTAKES_KEY, []);
    if (list.length && list[list.length - 1].fen === fen) return;
    list.push({ t: Date.now(), fen });
    store.setJson(MISTAKES_KEY, list.slice(-100));
    renderMistakes();
  }
  $p('.cc-clear-mistakes').addEventListener('click', () => { store.setJson(MISTAKES_KEY, []); renderMistakes(); });

  /* =====================================================================
   * Coach message, rating, timer, stats
   * ===================================================================== */
  const coachBubble = () => document.querySelector('#board-layout-sidebar .bot-speech-content-botMessage');
  const coachLine = () => {
    const t = document.querySelector('#board-layout-sidebar .coach-feedback-detail-text');
    return t ? t.textContent.trim() : '';
  };
  function readRating() {
    const el = document.querySelector('#board-layout-sidebar .user-rating-animated-rating');
    if (!el) return null;
    const n = parseInt(el.textContent.replace(/[^\d-]/g, ''), 10);
    return isNaN(n) ? null : n;
  }

  // Session (reset each time focus mode is switched on, or with the button)
  const session = { solved: 0, failed: 0, times: [], ratingStart: null, ratings: [] };
  function startSession() {
    session.solved = 0; session.failed = 0; session.times = [];
    session.ratingStart = readRating();
    session.ratings = session.ratingStart !== null ? [session.ratingStart] : [];
  }
  $p('.cc-reset-stats').addEventListener('click', () => { startSession(); updatePanel(); });

  function drawSparkline() {
    const pts = session.ratings;
    if (pts.length < 2) { elSpark.innerHTML = ''; return; }
    const lo = Math.min(...pts), hi = Math.max(...pts), span = Math.max(1, hi - lo);
    const coords = pts.map((v, i) => `${(i / (pts.length - 1)) * 226 + 2},${34 - ((v - lo) / span) * 30}`).join(' ');
    const up = pts[pts.length - 1] >= pts[0];
    elSpark.innerHTML = `<polyline points="${coords}" fill="none" stroke="${up ? '#81b64c' : '#ef5350'}" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
  }

  function parseClock(s) {
    const m = /(\d+):(\d{2})/.exec(s || '');
    return m ? +m[1] * 60 + +m[2] : null;
  }

  function updatePanel() {
    if (!isOn()) return;
    const bubble = coachBubble();

    // First line ("Black to move", "Solved", …) with a coloured square for the side to move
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
    let msg = '';
    if (bubble) {
      const copy = bubble.cloneNode(true);
      copy.querySelectorAll('.coach-feedback-detail-component, svg, button').forEach(e => e.remove());
      msg = copy.textContent.replace(/\s+/g, ' ').trim();
    }
    setText(elMsg, msg);

    const rating = readRating();
    setText(elRating, rating !== null ? 'Rating: ' + rating : '');
    if (rating !== null) {
      if (session.ratingStart === null) session.ratingStart = rating;
      if (session.ratings[session.ratings.length - 1] !== rating) { session.ratings.push(rating); drawSparkline(); }
    }

    // Timer
    if (featureOn('timer')) {
      const t = document.querySelector('#board-layout-sidebar .timer-label-component, .timer-label-component');
      const text = t ? t.textContent.trim() : '';
      setText(elTimer, text ? 'Time: ' + text : '');
      const limit = parseFloat(store.get(TIMER_KEY, '60'));
      const secs = parseClock(text);
      elTimer.classList.toggle('cc-over', !isNaN(limit) && limit > 0 && secs !== null && secs > limit);
    }

    // Session stats
    if (featureOn('stats')) {
      const total = session.solved + session.failed;
      const acc = total ? Math.round((session.solved / total) * 100) + '%' : '–';
      const avg = session.times.length ? Math.round(session.times.reduce((a, b) => a + b, 0) / session.times.length / 1000) + 's' : '–';
      let delta = '';
      if (rating !== null && session.ratingStart !== null) {
        const d = rating - session.ratingStart;
        delta = ` · ${d >= 0 ? '+' : ''}${d}`;
      }
      setText(elStats, total ? `Session: ${session.solved}/${total} (${acc}) · avg ${avg}${delta}` : `Session: no puzzles yet${delta}`);
    }

    {
      const mate = mateMode(), tt = mate ? null : targetPieceType();
      setText($p('.cc-focus-note'), mate ? 'Checkmate puzzle: showing king aids only'
        : tt ? `Win a ${PIECE_NAMES[tt]}: showing aids for their ${PIECE_NAMES[tt]}s only` : '');
    }

    // Aids countdown, and the "Show aids now" button says why it can't do anything
    const anyAidOn = BOARD_TOGGLES.some(t => show[t.id] && (!t.feature || featureOn(t.feature)));
    if (aidsHidden() && anyAidOn) setText(elAids, `Aids in ${Math.ceil((aidsHiddenUntil - Date.now()) / 1000)}s (press A to show)`);
    else setText(elAids, '');
    const showBtn = $p('.cc-show-aids');
    const btnText = !anyAidOn ? 'No aids switched on (tick an option left of the board)'
                  : aidsHidden() ? 'Show aids now' : 'Aids are showing';
    setText(showBtn, btnText);
    showBtn.disabled = !anyAidOn || !aidsHidden();

    const disabled = !findNextButton();
    if (elNext.disabled !== disabled) elNext.disabled = disabled;
  }

  /* =====================================================================
   * Puzzle flow: solved, auto-next, new puzzle, mistakes, auto-retry
   * ===================================================================== */
  const findSidebarButton = re => [...document.querySelectorAll('#board-layout-sidebar button')].find(b =>
    re.test(((b.getAttribute('aria-label') || '') + ' ' + b.textContent).trim()) && !b.disabled);
  const findNextButton = () => findSidebarButton(/next puzzle/i);
  function clickNext() { const b = findNextButton(); if (b) b.click(); return !!b; }
  const isSolved = () => /^\s*solved\s*$/i.test(coachLine());

  let wasSolved = false, autoNextTimer = null, countdownTimer = null;
  function cancelAutoNext() {
    clearTimeout(autoNextTimer); clearInterval(countdownTimer);
    autoNextTimer = countdownTimer = null;
    setText(elCountdown, '');
  }
  function startAutoNext() {
    cancelAutoNext();
    if (!autoNextEnabled()) return;
    const delayMs = getDelaySeconds() * 1000;
    const end = Date.now() + delayMs;
    let ticked = false;
    const tick = () => {
      const left = Math.max(0, (end - Date.now()) / 1000);
      setText(elCountdown, `Next puzzle in ${left.toFixed(1)}s`);
      if (!ticked && left <= 1 && delayMs > 1000) { ticked = true; sound.tick(); }
    };
    tick();
    countdownTimer = setInterval(tick, 100);
    autoNextTimer = setTimeout(function tryNext(attempt = 0) {
      if (!isOn() || !isSolved()) return cancelAutoNext();
      if (clickNext()) return cancelAutoNext();
      if (attempt < 40) autoNextTimer = setTimeout(() => tryNext(attempt + 1), 250);
      else cancelAutoNext();
    }, delayMs);
  }

  // Per-puzzle state
  // snap / prevSnap: the last two positions where it was someone's turn to find a move (used for the mistake log)
  const puzzle = { start: Date.now(), failed: false, snap: null, prevSnap: null, lastPos: new Map() };
  const seenIncorrect = new WeakSet();

  function onNewPuzzle() {
    puzzle.start = Date.now();
    puzzle.failed = false;
    puzzle.snap = puzzle.prevSnap = null;
    aidsHiddenUntil = featureOn('hideAids') && isPuzzlePage() ? Date.now() + aidsDelay() * 1000 : 0;
    aidsRevealedByHand = false;
    overlayKey = null;
  }

  // Colour of the side that just moved: the colour of a piece that now stands on a square it didn't before
  function movedColour(before, after) {
    for (const [sq, p] of after) {
      const was = before.get(sq);
      if (!was || was.colour !== p.colour || was.type !== p.type) return p.colour;
    }
    return null;
  }

  function trackPuzzle(pos) {
    if (!isPuzzlePage()) return;
    const board = getBoard();
    // While a piece is being dragged the position is incomplete: wait until it's dropped
    if (board && !board.querySelector('.piece.dragging')) {
      const diff = posDiff(puzzle.lastPos, pos);
      // A big change in the position (more than a castling move) means a new puzzle was loaded
      if (pos.size && diff > 4) onNewPuzzle();
      // A small change is a move; if it was yours, give the hidden aids more time
      else if (diff > 0 && puzzle.lastPos.size) {
        const me = board.classList.contains('flipped') ? 'b' : 'w';
        if (movedColour(puzzle.lastPos, pos) === me) extendAidsForMove();
      }
      puzzle.lastPos = pos;
    }

    // Remember the positions where it's our turn to find a move, for the mistake log
    const wrong = board && board.querySelector('.effect [id="incorrect"]');
    const m = /^(white|black) to move$/i.exec(coachLine());
    if (m && pos.size && !wrong) {
      const key = posKey(pos);
      if (!puzzle.snap || puzzle.snap.key !== key) {
        puzzle.prevSnap = puzzle.snap;
        puzzle.snap = { key, fen: toFen(pos, m[1][0].toLowerCase()) };
      }
    }

    // Solved
    const solved = isSolved();
    if (solved && !wasSolved && isOn()) {
      if (!puzzle.failed) { session.solved++; session.times.push(Date.now() - puzzle.start); }
      sound.solved();
      startAutoNext();
    }
    if (!solved && wasSolved) cancelAutoNext();
    wasSolved = solved;

    // Wrong move: chess.com shows an "incorrect" mark on the board
    if (wrong && !seenIncorrect.has(wrong)) {
      seenIncorrect.add(wrong);
      if (isOn()) onMistake(board, pos);
    }
  }

  function onMistake(board, pos) {
    if (!puzzle.failed) {
      puzzle.failed = true;
      session.failed++;
      // Log the position just before the wrong move (the board may already show the wrong move)
      const now = posKey(pos);
      const snap = puzzle.snap && puzzle.snap.key !== now ? puzzle.snap : puzzle.prevSnap || puzzle.snap;
      if (featureOn('mistakes') && snap) logMistake(snap.fen);
    }
    sound.wrong();
    if (featureOn('autoRetry')) {
      const flash = document.createElement('div');
      flash.className = 'cc-flash';
      board.appendChild(flash);
      setTimeout(() => flash.remove(), 800);
      setTimeout(() => {
        if (!isOn() || isSolved()) return;
        const retry = findSidebarButton(/^retry$/i) || findSidebarButton(/retry/i);
        if (retry) retry.click();
      }, 1200);
    }
  }

  /* =====================================================================
   * Board toggles (left of the board). Each cycles Off -> Theirs -> All.
   *   Theirs = about the opponent's pieces / king (your chances)
   *   All    = your own pieces / king as well (their chances)
   * ===================================================================== */
  const sw = (css) => `<span style="${css}"></span>`;
  const line = (colour, dashed) => sw(`height:4px;vertical-align:3px;background:${dashed
    ? `repeating-linear-gradient(90deg,var(--cc-${colour}) 0 4px,transparent 4px 7px)` : `var(--cc-${colour})`}`);
  const BOARD_TOGGLES = [
    { id: 'attacked', label: 'Attacked pieces', store: 'ccFocusShowAttacks', legacyOn: 2, legend: `
        <div class="cc-only-all">${sw('background:var(--cc-mine)')}Your piece is attacked</div>
        <div>${sw('background:var(--cc-theirs)')}You attack their piece</div>` },
    { id: 'undefended', label: 'Undefended pieces', store: 'ccFocusShowUndefended', legacyOn: 2, legend: `
        <div class="cc-only-all">${sw('border:2px dashed var(--cc-mine)')}Your piece, undefended</div>
        <div>${sw('border:2px dashed var(--cc-theirs)')}Their piece, undefended</div>` },
    { id: 'pins', label: 'Pins', store: 'ccFocusShowPins', legacyOn: 2, legend: `
        <div>${sw('background:repeating-linear-gradient(45deg,var(--cc-pin) 0 3px,transparent 3px 6px);border:1px solid var(--cc-pin)')}Pinned piece</div>
        <div>${sw('background:var(--cc-pin);border-radius:50%')}Piece doing the pinning</div>
        <div class="cc-only-theirs" style="color:#888">Only their pinned pieces</div>` },
    { id: 'checks', label: 'Checks', store: 'ccFocusShowChecks', legacyOn: 1, legend: `
        <div>${line('check')}Your moves that give check</div>
        <div class="cc-only-all">${line('check', true)}Their moves that give check</div>` },
    { id: 'forks', feature: 'forks', label: 'Forks', store: 'ccFocusShowForks', legend: `
        <div>${line('fork')}Your forking moves</div>
        <div class="cc-only-all">${line('fork', true)}Their forking moves</div>` },
    { id: 'hanging', feature: 'hanging', label: 'Hanging pieces', store: 'ccFocusShowHanging', legend: `
        <div>${sw('background:var(--cc-theirs);border-radius:50%')}Their piece can be won</div>
        <div class="cc-only-all">${sw('background:var(--cc-mine);border-radius:50%')}Your piece can be won</div>` },
    { id: 'captures', feature: 'captures', label: 'Captures', store: 'ccFocusShowCaptures', legend: `
        <div>${line('capture')}Your captures</div>
        <div class="cc-only-all">${line('capture', true)}Their captures</div>` },
    { id: 'kingZone', feature: 'kingZone', label: 'King safety', store: 'ccFocusShowKingZone', legend: `
        <div>${sw('background:color-mix(in srgb, var(--cc-danger) 60%, transparent)')}Square next to the king that's attacked</div>
        <div>${sw('background:var(--cc-check);border-radius:50%')}King's escape square</div>
        <div class="cc-only-theirs" style="color:#888">Their king only</div>` },
    { id: 'skewers', feature: 'skewers', label: 'Skewers & discoveries', store: 'ccFocusShowSkewers', legend: `
        <div>${sw('border:2px dotted var(--cc-skewer)')}Skewered piece</div>
        <div>${sw('background:var(--cc-skewer);border-radius:50%')}Piece doing the skewer</div>
        <div>${sw('background:var(--cc-skewer);border-radius:50%;outline:1px solid #fff')}D = move it for a discovered attack</div>
        <div class="cc-only-theirs" style="color:#888">Only your chances</div>` },
    { id: 'heatmap', feature: 'heatmap', label: 'Square control', store: 'ccFocusShowHeatmap', states: ['Off', 'On'], legend: `
        <div>${sw('background:color-mix(in srgb, var(--cc-check) 45%, transparent)')}You control it</div>
        <div>${sw('background:color-mix(in srgb, var(--cc-danger) 45%, transparent)')}They control it</div>` },
    { id: 'trapped', feature: 'trapped', label: 'Trapped pieces', store: 'ccFocusShowTrapped', legend: `
        <div>${sw('background:repeating-linear-gradient(45deg,#333 0 2px,transparent 2px 5px);border:1px solid #333')}Piece with no safe square</div>
        <div class="cc-only-theirs" style="color:#888">Their pieces only</div>` },
  ];
  const show = {};

  // Bottom-left "Board aids" menu (opens upwards on hover) holding the individual toggles
  const attackCtrl = document.createElement('div');
  attackCtrl.id = 'cc-attack-ctrl';
  attackCtrl.innerHTML = '<div class="cc-aids-list"></div><div class="cc-aids-handle">Board aids ▲</div>';
  const aidsList = attackCtrl.querySelector('.cc-aids-list');
  for (const t of BOARD_TOGGLES) {
    const states = t.states || ['Off', 'Theirs', 'All'];
    const saved = store.get(t.store), migrated = !!store.get(t.store + 'V2');
    show[t.id] = saved === null ? 0
               : (saved === '1' && !migrated && t.legacyOn) ? t.legacyOn
               : Math.min(states.length - 1, Math.max(0, parseInt(saved, 10) || 0));
    const b = document.createElement('button');
    b.className = 'cc-toggle';
    b.type = 'button';
    const legend = document.createElement('div');
    legend.className = 'cc-legend';
    legend.innerHTML = t.legend;
    t.button = b; t.legendEl = legend;
    t.sync = () => {
      b.setAttribute('aria-pressed', String(show[t.id] > 0));
      b.textContent = `${t.label}: ${states[show[t.id]]}`;
      legend.querySelectorAll('.cc-only-all').forEach(el => { el.style.display = show[t.id] === 1 && states.length > 2 ? 'none' : ''; });
      legend.querySelectorAll('.cc-only-theirs').forEach(el => { el.style.display = show[t.id] === 1 ? '' : 'none'; });
    };
    t.cycle = () => {
      show[t.id] = (show[t.id] + 1) % states.length;
      store.set(t.store, show[t.id]);
      store.set(t.store + 'V2', '1');
      t.sync();
      syncPresets();
      refreshAll(true);
    };
    t.sync();
    b.addEventListener('click', t.cycle);
    aidsList.append(b, legend);
  }

  // ---- Aid presets (left of the board): No aids / Aids for me / All aids ----
  //   No aids     = every toggle Off
  //   Aids for me = every toggle on "Theirs" (square control left off)
  //   All aids    = every toggle on "All" (square control on)
  // Only the toggles of features you've switched on are touched. Only one box can be ticked;
  // if you change toggles by hand so they match none of the presets, no box is ticked.
  const PRESETS = [
    { level: 0, label: 'No aids' },
    { level: 1, label: 'Aids for me' },
    { level: 2, label: 'All aids' },
  ];
  const activeToggles = () => BOARD_TOGGLES.filter(t => !t.feature || featureOn(t.feature));
  const presetValue = (t, level) => (t.id === 'heatmap' ? (level === 2 ? 1 : 0) : level);
  const presetCtrl = document.createElement('div');
  presetCtrl.id = 'cc-preset-ctrl';
  const presetBoxes = PRESETS.map(p => {
    const lab = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.addEventListener('change', () => applyPreset(p.level));
    lab.append(cb, document.createTextNode(p.label));
    presetCtrl.appendChild(lab);
    return cb;
  });
  const customNote = document.createElement('div');
  customNote.className = 'cc-custom';
  customNote.textContent = 'Custom (set in Board aids, bottom left)';
  presetCtrl.appendChild(customNote);
  const rcNote = document.createElement('div');
  rcNote.className = 'cc-custom';
  rcNote.textContent = 'Tip: right-click an empty square to switch between No aids and Aids for me.';
  presetCtrl.appendChild(rcNote);

  function applyPreset(level) {
    for (const t of activeToggles()) {
      show[t.id] = presetValue(t, level);
      store.set(t.store, show[t.id]);
      store.set(t.store + 'V2', '1');
      t.sync();
    }
    syncPresets();
    refreshAll(true);
  }
  // Level of the preset the toggles currently match (0, 1, 2), or null for a custom mix
  function currentPreset() {
    const p = PRESETS.find(pr => activeToggles().every(t => show[t.id] === presetValue(t, pr.level)));
    return p ? p.level : null;
  }
  function syncPresets() {
    const level = currentPreset();
    const current = level === null ? null : PRESETS.find(p => p.level === level);
    presetBoxes.forEach((cb, i) => { cb.checked = !!current && PRESETS[i] === current; });
    customNote.hidden = !!current;
  }
  syncPresets();

  function placeAttackCtrl() {
    const main = document.querySelector('#board-layout-main');
    if (main && presetCtrl.parentElement !== main) main.appendChild(presetCtrl);
    if (!attackCtrl.isConnected) document.body.appendChild(attackCtrl);
  }

  /* =====================================================================
   * Drawing the overlays
   * ===================================================================== */
  let overlayKey = null, lastInputKey = null;

  function drawArrows(layer, arrows, flipped) {
    if (!arrows.length) return;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'cc-arrows-svg');
    svg.setAttribute('viewBox', '0 0 8 8');
    const colours = [...new Set(arrows.map(a => a.colour))];
    svg.innerHTML = '<defs>' + colours.map((c, i) =>
      `<marker id="cc-head-${i}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3" markerHeight="3" orient="auto-start-reverse">
         <path d="M0,0 L10,5 L0,10 z" fill="${c}"/></marker>`).join('') + '</defs>';
    const centre = sq => {
      const f = +sq[0], r = +sq[1];
      return flipped ? [8 - f + 0.5, r - 1 + 0.5] : [f - 1 + 0.5, 8 - r + 0.5];
    };
    for (const a of arrows) {
      const [x1, y1] = centre(a.from), [x2, y2] = centre(a.to);
      const shorten = 0.3 / Math.hypot(x2 - x1, y2 - y1);
      const l = document.createElementNS(NS, 'line');
      l.setAttribute('x1', x1); l.setAttribute('y1', y1);
      l.setAttribute('x2', x2 - (x2 - x1) * shorten); l.setAttribute('y2', y2 - (y2 - y1) * shorten);
      l.setAttribute('stroke', a.colour);
      l.setAttribute('stroke-width', '0.15');
      l.setAttribute('stroke-linecap', 'round');
      l.setAttribute('opacity', '0.9');
      if (a.dashed) l.setAttribute('stroke-dasharray', '0.25 0.18');
      l.setAttribute('marker-end', `url(#cc-head-${colours.indexOf(a.colour)})`);
      svg.appendChild(l);
    }
    layer.appendChild(svg);
  }

  // "Checkmate puzzles: only king aids": the coach message mentions checkmate in any form
  // (checkmate, checkmating, mate, mating, "mate in 2") or says "attack my king". "Material" doesn't count.
  const MATE_WORDS = /checkmat|\bmat(?:e|es|ed|ing)\b|attack my king/i;
  function mateMode() {
    if (!featureOn('mateFocus')) return false;
    const bubble = coachBubble();
    return !!bubble && MATE_WORDS.test(bubble.textContent);
  }

  // '"Win a …" puzzles': the coach message asks you to win a particular piece, e.g. "Find a way to win a bishop."
  const PIECE_WORDS = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q' };
  const PIECE_NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
  function targetPieceType() {
    if (!featureOn('pieceFocus')) return null;
    const bubble = coachBubble();
    if (!bubble) return null;
    const m = /\b(?:win|winning|wins|capture|take|trap|grab)\s+(?:a|an|the|my|your|their|his|her|that|this|one)?\s*(pawn|knight|bishop|rook|queen)s?\b/i
      .exec(bubble.textContent);
    return m ? PIECE_WORDS[m[1].toLowerCase()] : null;
  }

  function updateAttacks(force = false) {
    const board = getBoard();
    if (!board) return;
    let layer = board.querySelector(':scope > .cc-attack-layer');
    const anyOn = BOARD_TOGGLES.some(t => show[t.id] && (!t.feature || featureOn(t.feature)));

    if (!anyOn || !isOn() || aidsHidden()) {
      if (layer) layer.remove();
      overlayKey = null; lastInputKey = null;
      return;
    }

    const pos = readBoard(board);
    const flipped = board.classList.contains('flipped');
    const me = flipped ? 'b' : 'w', them = other(me);

    // Skip the (fairly heavy) analysis if nothing relevant changed
    const mate = mateMode();
    const targetType = mate ? null : targetPieceType();
    const inputKey = posKey(pos) + '|' + flipped + '|' + mate + '|' + targetType + '|' + JSON.stringify(show) + '|' + JSON.stringify(features) + '|' +
                     (store.get('ccFocusColours') || '');
    if (!force && inputKey === lastInputKey && layer) return;
    lastInputKey = inputKey;

    const cover = coverage(pos);
    const marks = [];          // [square, classes, extra attributes]
    const arrows = [];         // { from, to, colour, dashed }

    // Puzzle-specific filters (optional features):
    //   mate  - checkmate puzzle: only aids about the opponent's king
    //   piece - "win a bishop" etc.: only aids about the opponent's pieces of that type ("targets")
    // In both cases only your own chances are shown (their moves are left out, even on "All").
    const focus = mate ? 'mate' : targetType ? 'piece' : null;
    const both = id => show[id] === 2 && !focus;
    const sideOf = p => (p.colour === me ? 'cc-mine' : 'cc-theirs');
    const theirKing = kingSquare(pos, them);
    const targets = new Set([...pos].filter(([, p]) => p.colour === them && p.type === targetType).map(([q]) => q));
    const isTarget = q => targets.has(q);
    const givesCheck = m => { const k = kingSquare(m.next, them); return !!k && isAttacked(m.next, k, me); };
    const nearTheirKing = q => theirKing && Math.abs(q[0] - theirKing[0]) <= 1 && Math.abs(q[1] - theirKing[1]) <= 1;
    // A move is relevant to the target piece if it captures it or attacks it from its new square
    const hitsTarget = m => isTarget(m.to) || attacksFrom(m.next, +m.to[0], +m.to[1], m.piece).some(isTarget);
    const relevantMove = m => (focus === 'mate' ? givesCheck(m) : focus === 'piece' ? hitsTarget(m) : true);
    const relevantSquare = q => (focus === 'mate' ? q === theirKing : focus === 'piece' ? isTarget(q) : true);

    for (const [sq, piece] of pos) {
      const c = coverAt(cover, sq);
      const enemy = other(piece.colour);
      if (show.attacked && c[enemy].length && (both('attacked') || piece.colour !== me) && relevantSquare(sq))
        marks.push([sq, `cc-attacked ${sideOf(piece)}`]);
      if (show.undefended && focus !== 'mate' && piece.type !== 'k' && !c[piece.colour].length &&
          (both('undefended') || piece.colour !== me) && relevantSquare(sq))
        marks.push([sq, `cc-undefended ${sideOf(piece)}`]);
    }
    if (show.pins) {
      const { pairs } = findPins(pos, show.pins === 1 || focus ? me : null, focus === 'mate');
      for (const pr of pairs) {
        if (focus === 'piece' && !isTarget(pr.pinned) && !isTarget(pr.behind)) continue;
        marks.push([pr.pinned, 'cc-pinned']);
        marks.push([pr.pinner, 'cc-pinner cc-dot']);
      }
    }
    const addMoves = (moves, colour, dashed) => { for (const m of moves) arrows.push({ from: m.from, to: m.to, colour, dashed }); };
    if (show.checks) {
      addMoves(findChecks(pos, me).filter(m => focus !== 'piece' || hitsTarget(m)), colourVar('check'), false);
      if (both('checks')) addMoves(findChecks(pos, them), colourVar('check'), true);
    }
    if (featureOn('forks') && show.forks) {
      addMoves(findForks(pos, me).filter(relevantMove), colourVar('fork'), false);
      if (both('forks')) addMoves(findForks(pos, them), colourVar('fork'), true);
    }
    if (featureOn('captures') && show.captures) {
      addMoves(findCaptures(pos, me).filter(relevantMove), colourVar('capture'), false);
      if (both('captures')) addMoves(findCaptures(pos, them), colourVar('capture'), true);
    }
    if (featureOn('hanging') && show.hanging && focus !== 'mate') {
      for (const sq of findHanging(pos, cover)) {
        const p = pos.get(sq);
        if ((both('hanging') || p.colour !== me) && relevantSquare(sq)) marks.push([sq, `cc-hanging cc-badge ${sideOf(p)}`, { 'data-badge': '!' }]);
      }
    }
    if (featureOn('kingZone') && show.kingZone && focus !== 'piece') {
      for (const colour of both('kingZone') ? [them, me] : [them]) {
        const z = kingZone(pos, colour);
        for (const sq of z.attacked) marks.push([sq, 'cc-kz-attacked']);
        for (const sq of z.escapes) marks.push([sq, 'cc-kz-escape']);
      }
    }
    if (featureOn('skewers') && show.skewers) {
      for (const side of both('skewers') ? [me, them] : [me]) {
        const r = findSkewersAndDiscoveries(pos, side);
        for (const pr of r.skewerPairs) {
          if (focus === 'mate' && pr.front !== theirKing) continue;
          if (focus === 'piece' && !isTarget(pr.front) && !isTarget(pr.behind)) continue;
          marks.push([pr.front, 'cc-skewered']);
          marks.push([pr.by, 'cc-skewerer cc-dot']);
        }
        for (const pr of r.discoveryPairs) {
          if (focus === 'mate' && pr.target !== theirKing) continue;
          if (focus === 'piece' && !isTarget(pr.target)) continue;
          marks.push([pr.mover, 'cc-discoverer cc-badge', { 'data-badge': 'D' }]);
        }
      }
    }
    if (featureOn('trapped') && show.trapped && focus !== 'mate') {
      for (const side of both('trapped') ? [them, me] : [them])
        for (const sq of findTrapped(pos, side)) if (relevantSquare(sq)) marks.push([sq, 'cc-trapped']);
    }
    if (featureOn('heatmap') && show.heatmap) {
      // In a "win a …" puzzle: the target pieces' squares and the squares they could run to
      const targetArea = new Set(targets);
      for (const q of targets) for (const m of movesFor(pos, q, pos.get(q))) targetArea.add(m.to);
      for (let f = 1; f <= 8; f++) for (let r = 1; r <= 8; r++) {
        const sq = `${f}${r}`;
        if (focus === 'mate' && !nearTheirKing(sq)) continue;
        if (focus === 'piece' && !targetArea.has(sq)) continue;
        const c = coverAt(cover, sq);
        const net = c[me].length - c[them].length;
        if (!net) continue;
        const pct = Math.min(50, 14 * Math.abs(net));
        marks.push([sq, 'cc-heat', { style: `background: color-mix(in srgb, var(--cc-${net > 0 ? 'check' : 'danger'}) ${pct}%, transparent)` }]);
      }
    }

    { const seen = new Set(); for (let i = marks.length - 1; i >= 0; i--) { const k = marks[i][0] + marks[i][1]; if (seen.has(k)) marks.splice(i, 1); else seen.add(k); } }
    const key = JSON.stringify([marks, arrows, flipped]);
    if (key === overlayKey && layer) return;
    overlayKey = key;

    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'cc-attack-layer';
      board.appendChild(layer);
    }
    layer.textContent = '';
    // Heatmap first so it sits underneath the other markers
    marks.sort((a, b) => (a[1] === 'cc-heat' ? -1 : 0) - (b[1] === 'cc-heat' ? -1 : 0));
    for (const [sq, cls, attrs] of marks) {
      const d = document.createElement('div');
      d.className = `cc-mark square-${sq} ${cls}`;
      if (attrs) for (const [k, v] of Object.entries(attrs)) d.setAttribute(k, v);
      layer.appendChild(d);
    }
    drawArrows(layer, arrows, flipped);
  }

  /* =====================================================================
   * Square rule (right-click a pawn)
   * ===================================================================== */
  const SQRULE_KEY = 'ccFocusSquareRule';
  const elSqToggle = $p('.cc-sqrule-toggle');
  let sqRuleOn = store.get(SQRULE_KEY) === '1';
  const sqRulePawns = new Set();
  let sqRuleKey = null;
  function syncSqToggle() {
    elSqToggle.setAttribute('aria-pressed', String(sqRuleOn));
    elSqToggle.textContent = 'Square rule: ' + (sqRuleOn ? 'On' : 'Off');
  }
  syncSqToggle();
  elSqToggle.addEventListener('click', () => {
    sqRuleOn = !sqRuleOn;
    store.set(SQRULE_KEY, sqRuleOn ? '1' : '0');
    if (!sqRuleOn) sqRulePawns.clear();
    syncSqToggle();
    sqRuleKey = null;
    updateSquareRule();
  });

  function squareAtPoint(board, x, y) {
    const rect = board.getBoundingClientRect();
    const col = Math.floor((x - rect.left) / rect.width * 8), row = Math.floor((y - rect.top) / rect.height * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    const flipped = board.classList.contains('flipped');
    return `${flipped ? 8 - col : col + 1}${flipped ? row + 1 : 8 - row}`;
  }
  // Right-clicks on the board in focus mode that we take over (all others are left to chess.com):
  //   a pawn (when Square rule is on) -> draw / remove its square
  //   an empty square                 -> switch between "No aids" and "Aids for me"
  function rightClickTarget(e) {
    if (!isOn() || e.button !== 2) return null;
    const board = getBoard();
    if (!board || !board.contains(e.target)) return null;
    const sq = squareAtPoint(board, e.clientX, e.clientY);
    if (!sq) return null;
    const p = readBoard(board).get(sq);
    if (!p) return { kind: 'empty', sq };
    if (p.type === 'p' && sqRuleOn) return { kind: 'pawn', sq };
    return null;
  }
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
    window.addEventListener(type, e => {
      const target = rightClickTarget(e);
      if (!target) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (type !== 'pointerdown') return;
      if (target.kind === 'pawn') {
        if (sqRulePawns.has(target.sq)) sqRulePawns.delete(target.sq); else sqRulePawns.add(target.sq);
        updateSquareRule();
      } else {
        applyPreset(currentPreset() === 0 ? 1 : 0);
      }
    }, true);
  }
  window.addEventListener('contextmenu', e => {
    if (!isOn()) return;
    const board = getBoard();
    if (board && board.contains(e.target)) e.preventDefault();
  }, true);

  function boxStyle(f1, f2, r1, r2, flipped) {
    const left = flipped ? 8 - f2 : f1 - 1, top = flipped ? r1 - 1 : 8 - r2;
    return `left:${left * 12.5}%;top:${top * 12.5}%;width:${(f2 - f1 + 1) * 12.5}%;height:${(r2 - r1 + 1) * 12.5}%`;
  }
  function updateSquareRule() {
    const board = getBoard();
    if (!board) return;
    let layer = board.querySelector(':scope > .cc-square-layer');
    const pos = readBoard(board);
    for (const sq of [...sqRulePawns]) { const p = pos.get(sq); if (!p || p.type !== 'p') sqRulePawns.delete(sq); }
    if (!sqRuleOn || !isOn() || sqRulePawns.size === 0) {
      if (layer) layer.remove();
      sqRuleKey = null;
      return;
    }
    const flipped = board.classList.contains('flipped');
    const boxes = [];
    for (const sq of sqRulePawns) {
      const pawn = pos.get(sq);
      const f = +sq[0], white = pawn.colour === 'w';
      let r = +sq[1];
      if (white && r === 2) r = 3;
      if (!white && r === 7) r = 6;
      const promo = white ? 8 : 1;
      const size = Math.abs(promo - r) + 1;
      let kingFile = null;
      for (const [ks, p] of pos) if (p.type === 'k' && p.colour !== pawn.colour) kingFile = +ks[0];
      const goRight = kingFile !== null ? kingFile >= f : f <= 4;
      const f1 = goRight ? f : Math.max(1, f - size + 1), f2 = goRight ? Math.min(8, f + size - 1) : f;
      boxes.push(boxStyle(f1, f2, Math.min(r, promo), Math.max(r, promo), flipped));
      boxes.push('promo:' + boxStyle(f, f, promo, promo, flipped));
    }
    const key = boxes.join('|');
    if (key === sqRuleKey && layer) return;
    sqRuleKey = key;
    if (!layer) { layer = document.createElement('div'); layer.className = 'cc-square-layer'; board.appendChild(layer); }
    layer.textContent = '';
    for (const b of boxes) {
      const d = document.createElement('div');
      const promoBox = b.startsWith('promo:');
      d.className = 'cc-square-rule' + (promoBox ? ' cc-promo-mark' : '');
      d.setAttribute('style', promoBox ? b.slice(6) : b);
      layer.appendChild(d);
    }
  }

  /* =====================================================================
   * Keyboard shortcuts
   * ===================================================================== */
  window.addEventListener('keydown', e => {
    if (!featureOn('shortcuts') || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    const k = e.key.toLowerCase();
    let handled = true;
    if (k === 'f' && focusAllowed()) toggleFocus();
    else if (!isOn()) handled = false;
    else if (k === 'n') { cancelAutoNext(); clickNext(); }
    else if (k === 'h') { const b = findSidebarButton(/^hint$/i) || findSidebarButton(/hint/i); if (b) b.click(); }
    else if (k === 'r') { const b = findSidebarButton(/^retry$/i) || findSidebarButton(/retry/i); if (b) b.click(); }
    else if (k === 'a') showAidsNow();
    else if (/^[0-9]$/.test(k)) {
      const visible = BOARD_TOGGLES.filter(t2 => !t2.feature || featureOn(t2.feature));
      const idx = k === '0' ? 9 : parseInt(k, 10) - 1;
      if (visible[idx]) visible[idx].cycle(); else handled = false;
    } else handled = false;
    if (handled) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  /* =====================================================================
   * Auto-press "Solve Puzzles" on the /puzzles landing page
   * ===================================================================== */
  let solvePressedForVisit = false;
  function autoSolvePuzzles() {
    if (!/^\/puzzles\/?$/.test(path())) { solvePressedForVisit = false; return; }
    if (solvePressedForVisit) return;
    const b = [...document.querySelectorAll('button, a')].find(x =>
      /^solve puzzles$/i.test((x.getAttribute('aria-label') || x.textContent || '').trim()) && !x.disabled);
    if (b) { solvePressedForVisit = true; b.click(); }
  }

  /* =====================================================================
   * Main loop
   * ===================================================================== */
  let rafPending = false;
  function refreshAll(force = false) {
    if (force) { overlayKey = null; lastInputKey = null; sqRuleKey = null; }
    autoSolvePuzzles();
    const board = getBoard();
    trackPuzzle(readBoard(board));
    updatePanel();
    updateAttacks(force);
    updateSquareRule();
  }
  function schedule() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => { rafPending = false; refreshAll(); });
  }
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, characterData: true });

  // Keep our elements on the page (chess.com changes pages without full reloads)
  let wasHidingAids = false;
  function update() {
    if (focusAllowed()) {
      if (!btn.isConnected) document.body.append(btn, panel);
      placeAttackCtrl();
    } else if (btn.isConnected) {
      if (isOn()) setFocus(false);
      if (document.fullscreenElement) document.exitFullscreen();
      btn.remove(); panel.remove(); attackCtrl.remove(); presetCtrl.remove();
    }
    // Aids just became visible again: redraw
    const hiding = aidsHidden();
    if (wasHidingAids && !hiding) refreshAll(true);
    wasHidingAids = hiding;
  }
  applyFeatures();
  setInterval(() => { update(); if (isOn()) updatePanel(); }, 500);
})();
