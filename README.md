# ChessSiteEdit

Tampermonkey userscript for chess.com puzzles.

**Install / update:** open [chess-puzzle-focus.user.js](https://raw.githubusercontent.com/LeoB30/ChessSiteEdit/main/chess-puzzle-focus.user.js) in a browser with Tampermonkey.

Features (puzzle pages):
- **Focus** button (bottom left): fullscreen, hides everything except the board. Click again or press Esc to restore.
- Info panel (top left): side to move, coach message, rating, auto-next countdown.
- Hover the panel: manual *Next puzzle* button, the auto-next delay in seconds (empty = off), and the *Square rule* option: when on, right-click a pawn to draw its square (right-click again to remove).
- Automatically presses **Solve Puzzles** on the chess.com/puzzles page.
- Toggles left of the board:
  - *Attacked pieces*: click to cycle Off → Theirs (only their pieces you attack, blue) → All (orange = yours, blue = theirs); solid ring
  - *Undefended pieces*: dashed ring (orange = yours, blue = theirs)
  - *Pins*: purple stripes on the pinned piece, purple dot on the piece pinning it
  - *Checks*: green arrows for every legal move of yours that gives check (including discovered checks)
