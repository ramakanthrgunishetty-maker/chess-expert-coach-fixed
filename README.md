# Chess Expert Coach — Fixed Engine Build

This version fixes the Stockfish browser-worker path.

## Requirements
- Node.js 20+
- npm
- Internet access during dependency installation

## Run
```bash
npm install
npm run dev
```
Open the localhost URL printed by Vite.

The `postinstall` and `predev` scripts copy the matching Stockfish **lite single-threaded JavaScript and WASM files** from `node_modules/stockfish/bin/` into `public/engine/`. The app then loads `/engine/stockfish.js`. The JS and WASM files must stay together in that folder.

## If it still says Engine unavailable
1. Stop Vite with Ctrl+C.
2. Run `npm install` again.
3. Run `npm run dev`.
4. In the browser, open DevTools → Network and check that `/engine/stockfish.js` and `/engine/stockfish.wasm` both return HTTP 200.
5. If either request fails, share the browser Console error and Network status.

## Input
- Click a piece and then a highlighted square to enter a move on the board; Stockfish's recommended move is highlighted in green.
- SAN: `e4`, `Nf3`, `Bxc6`
- Coordinate: `e2e4`, `g1f3`, `e7e8q`
- Or import a `.pgn` file to review and analyze positions, then continue playing from the final or selected position. Choose White or Black to set your side and board orientation.

Move explanations are conversational coaching notes generated from Stockfish's analysis; the suggested moves remain engine recommendations. Use engine analysis for completed games, study, puzzles and practice positions—not as outside assistance during live rated Chess.com games.
