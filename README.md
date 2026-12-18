# ChessSiteEdit

Tampermonkey userscript for chess.com puzzles.

**Install / update:** open [chess-puzzle-focus.user.js](https://raw.githubusercontent.com/LeoB30/ChessSiteEdit/main/chess-puzzle-focus.user.js) in a browser with Tampermonkey.

## Always on
- **Focus** button (bottom left): fullscreen, hides everything except the board. Click again or press Esc to restore.
- Info panel (top left): side to move, coach message, rating, auto-next countdown.
- Hover the panel for the menu: manual *Next puzzle*, auto-next delay (empty = off), *Square rule* (right-click a pawn to draw its square), settings for enabled features, and the **Features** checklist.
- Automatically presses **Solve Puzzles** on chess.com/puzzles.
- **Aid presets** (tick boxes left of the board, only one at a time): *No aids*, *Aids for me* (every aid on "Theirs", square control off) and *All aids* (every aid on "All", square control on). They only touch the aids of features you've switched on. In focus mode, **right-click an empty square** to switch between *No aids* and *Aids for me*.
- **Board aids** menu (bottom left, above *Show all*, opens on hover) with the individual toggles. Each click cycles **Off → Theirs → All** (Theirs = only the opponent's pieces / king, i.e. your chances; All = both sides). Changing one by hand shows "Custom" under the presets.
  - *Attacked pieces*: solid ring (orange = yours, blue = theirs)
  - *Undefended pieces*: dashed ring
  - *Pins*: purple stripes on the pinned piece, purple dot on the pinner
  - *Checks*: green arrows (solid = your moves, dashed = theirs)

## Optional features (tick them in the hover menu's Features list)
**Tactical aids** (each adds a toggle to the Board aids menu):
- *Forks*: cyan arrows for moves that attack two or more worthwhile pieces
- *Hanging pieces*: "!" badge on pieces that can be won (attacked and undefended, or attacked by something cheaper)
- *Captures*: yellow arrows for every capture
- *King safety*: red squares next to the king that are attacked, green dots on escape squares
- *Skewers & discoveries*: dotted ring on a skewered piece (dot on the skewering piece); "D" badge on a piece you can move to uncover an attack
- *Square control*: green/red heatmap of who controls each square (On/Off)
- *Trapped pieces*: cross-hatching on a threatened piece with no safe square
- *Checkmate puzzles: only king aids*: when the coach message mentions checkmate in any form (checkmate, checkmating, mate, mating, "mate in 2") or says "attack my king", only aids about the opponent's king are drawn (your checks, attacks on their king, pins/skewers/discovered checks against it, forks and captures that give check, their king's safety zone, square control around it)
- *"Win a …" puzzles: only aids for that piece*: when the coach asks you to win (capture, take, trap) a pawn, knight, bishop, rook or queen, only aids about their pieces of that type are drawn (attacks on it, pins/skewers/discoveries involving it, forks, captures and checks that hit it, square control on it and its escape squares)

**Training**
- *Hide aids until stuck*: overlays stay hidden for the first N seconds of each puzzle, plus extra time for every move you make (default 10 s; if the wait had run out, the aids hide again for that long). Press A or "Show aids now" to reveal early, which also stops moves from hiding them again for that puzzle
- *Keyboard shortcuts*: F focus, N next, H hint, R retry, A show aids, 1–9 / 0 board toggles
- *Auto-retry on mistakes*: red flash, then Retry is pressed for you
- *Session stats*: solved / attempted, accuracy, average solve time, rating change
- *Rating graph*: sparkline of your rating this session
- *Timer display*: puzzle timer in the panel, turns red past a limit you set
- *Mistake log*: positions where you went wrong, with "Analyse" and "Copy FEN"

**Comfort**
- *Settings export / import*
- *Board size slider* (focus mode)
- *Custom colours* for every overlay
- *Sound cues*: solved, wrong, 1 s before auto-next
- *Daily puzzle, analysis & vs computer*: focus mode and overlays on those pages too. Never active in games against people.
