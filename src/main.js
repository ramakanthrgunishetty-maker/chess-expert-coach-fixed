
import { Chess } from "chess.js";
import "./style.css";

const app = document.querySelector("#app");

const $ = (id) => document.getElementById(id);

let game = new Chess();
let playerColor = "w";
let engine = null;
let engineReady = false;
let engineBusy = false;
let bestMove = null;
let bestLine = [];
let currentDepth = 0;
let engineStatus = "Loading Stockfish...";
let gameStarted = false;
let pgnGameLoaded = false;
let reviewMode = false;
let reviewInitialFen = null;
let reviewMoves = [];
let reviewIndex = 0;
let selectedSquare = null;
let selectedMoves = [];

const PIECE_SYMBOLS = {
  wk: "♔",
  wq: "♕",
  wr: "♖",
  wb: "♗",
  wn: "♘",
  wp: "♙",
  bk: "♚",
  bq: "♛",
  br: "♜",
  bb: "♝",
  bn: "♞",
  bp: "♟"
};

app.innerHTML = `
  <header class="topbar">
    <div>
      <h1>Chess Expert Coach</h1>
      <p>Your personal Stockfish-powered chess trainer</p>
    </div>
    <div id="engine-status" class="engine-status">
      Loading Stockfish...
    </div>
  </header>

  <main class="container">
    <section class="setup-panel">
      <h2>Start a new game</h2>

      <label for="player-color">Choose your side</label>
      <select id="player-color">
        <option value="w">Play as White</option>
        <option value="b">Play as Black</option>
      </select>

      <button id="start-game" class="primary-btn">
        Start Game
      </button>

      <div class="pgn-import">
        <label for="pgn-text">Review a game by pasting PGN</label>
        <textarea
          id="pgn-text"
          rows="6"
          placeholder='Paste PGN here, for example: 1. e4 e5 2. Nf3 Nc6'
          aria-describedby="pgn-help"
        ></textarea>
        <p id="pgn-help">Paste a complete game, including its moves and any optional headers.</p>
        <button id="import-pgn" class="secondary-btn">Load PGN</button>
      </div>
    </section>

    <section class="workspace">
      <div class="game-panel">
        <h2>Your Game</h2>

        <div id="game-status" class="status-box">
          Game not started
        </div>

        <div id="chess-board" class="chess-board" role="grid" aria-label="Chess board"></div>
        <p class="board-help">Select a piece, then a highlighted square to move. Stockfish's suggestion is outlined in green.</p>
        <div id="review-position" class="review-position" hidden></div>
        <div id="review-controls" class="review-controls" hidden>
          <button id="review-start" class="secondary-btn" aria-label="Go to starting position">|&lt;</button>
          <button id="review-previous" class="secondary-btn" aria-label="Previous position">&lt;</button>
          <button id="review-next" class="secondary-btn" aria-label="Next position">&gt;</button>
          <button id="review-end" class="secondary-btn" aria-label="Go to final position">&gt;|</button>
          <button id="continue-game" class="primary-btn" hidden>Continue from this position</button>
        </div>

        <h3>Complete game history</h3>
        <div id="move-list" class="move-list">
          No moves played yet.
        </div>

        <div id="opponent-section" hidden>
          <h3>Opponent's move</h3>
          <p>Enter the move your opponent played.</p>

          <form id="opponent-form" class="move-form">
            <input
              id="opponent-move"
              type="text"
              placeholder="Example: e5, Nf6, Bc4"
              autocomplete="off"
            />
            <button type="submit">Submit Move</button>
          </form>
        </div>

        <div id="own-move-section" hidden>
          <h3>Did you play a different move?</h3>
          <p>Enter your actual move if you did not play the recommendation.</p>

          <form id="own-move-form" class="move-form">
            <input
              id="own-move"
              type="text"
              placeholder="Example: Nf3"
              autocomplete="off"
            />
            <button type="submit">Submit My Move</button>
          </form>
        </div>

        <button id="new-game" class="secondary-btn">
          New Game
        </button>
      </div>

      <div class="analysis-panel">
        <h2>Stockfish Analysis</h2>

        <div id="analysis-status" class="status-box">
          Waiting for a game to start.
        </div>

        <div class="recommendation">
          <h3>Stockfish's suggestion</h3>
          <div id="best-move" class="best-move">
            Waiting for your turn
          </div>
          <p id="evaluation">Evaluation: --</p>
          <p id="depth">Search depth: --</p>
        </div>

        <div class="explanation">
          <h3>Why Stockfish likes it</h3>
          <p id="explanation">
            Start a game to receive your first recommendation.
          </p>
          <p class="analysis-method">
            Stockfish starts from the current board, searches many legal move sequences several moves ahead, and compares the positions they lead to. It considers things like pieces won or lost, king safety, piece activity, and threats. The move reasons below describe visible effects in its top line; Stockfish itself returns moves and scores, not written explanations.
          </p>
        </div>

        <div class="prediction">
          <h3>Likely line and why each move helps</h3>
          <div id="prediction-list">
            Predictions will appear here.
          </div>
        </div>

        <div class="threats">
          <h3>Position and opponent threats</h3>
          <p id="threats-text">
            Threat analysis will appear after Stockfish evaluates a position.
          </p>
        </div>

        <button id="confirm-move" class="primary-btn" disabled>
          I played this recommended move
        </button>

        <div id="error-message" class="error-message" hidden></div>
      </div>
    </section>
  </main>
`;

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = value;
}

function showError(message) {
  const element = $("error-message");
  if (!element) return;

  element.hidden = false;
  element.textContent = message;
}

function clearError() {
  const element = $("error-message");
  if (element) {
    element.hidden = true;
    element.textContent = "";
  }
}

function updateEngineStatus(message, ready = false) {
  engineStatus = message;
  setText("engine-status", message);

  const element = $("engine-status");
  if (element) {
    element.classList.toggle("ready", ready);
  }
}

function initialiseEngine() {
  try {
    engine = new Worker("./engine/stockfish.js");

    engine.onmessage = (event) => {
      const message =
        typeof event.data === "string"
          ? event.data
          : event.data?.toString?.() || "";

      handleEngineMessage(message);
    };

    engine.onerror = (error) => {
      console.error("Stockfish worker error:", error);
      updateEngineStatus("Stockfish failed to load");
      showError(
        "Stockfish could not load. Check that public/engine/stockfish.js and stockfish.wasm exist."
      );
    };

    engine.postMessage("uci");
  } catch (error) {
    console.error(error);
    updateEngineStatus("Engine unavailable");
    showError("Could not start Stockfish. Check the engine files.");
  }
}

function handleEngineMessage(message) {
  if (message === "uciok") {
    engine.postMessage("setoption name Threads value 1");
    engine.postMessage("setoption name Hash value 64");
    engine.postMessage("isready");
    return;
  }

  if (message === "readyok") {
    engineReady = true;
    updateEngineStatus("Stockfish ready", true);

    if (gameStarted && (reviewMode || game.turn() === playerColor)) {
      analysePosition();
    }
    return;
  }

  if (message.startsWith("info ")) {
    handleAnalysisInfo(message);
    return;
  }

  if (message.startsWith("bestmove ")) {
    handleBestMove(message);
  }
}

function handleAnalysisInfo(message) {
  const depthMatch = message.match(/\bdepth (\d+)/);
  const scoreMatch = message.match(/\bscore (cp|mate) (-?\d+)/);
  const pvMatch = message.match(/\bpv (.+)$/);

  if (depthMatch) {
    currentDepth = Number(depthMatch[1]);
    setText("depth", `Search depth: ${currentDepth}`);
  }

  if (scoreMatch) {
    const type = scoreMatch[1];
    const value = Number(scoreMatch[2]);

    if (type === "cp") {
      const score = (value / 100).toFixed(2);
      setText("evaluation", `Evaluation: ${score}`);
    } else {
      setText("evaluation", `Evaluation: Mate in ${value}`);
    }
  }

  if (pvMatch) {
    bestLine = pvMatch[1].trim().split(/\s+/);
  }
}

function handleBestMove(message) {
  engineBusy = false;

  const parts = message.trim().split(/\s+/);
  const uciMove = parts[1];

  if (!uciMove || uciMove === "(none)") {
    setText("analysis-status", "No legal move available.");
    return;
  }

  bestMove = uciMove;

  const san = uciToSan(game, uciMove);

  setText("best-move", san || uciMove);
  setText("analysis-status", "Analysis complete.");
  setText("explanation", createExplanation(san, uciMove));
  setText("threats-text", createThreatSummary());

  renderBoard();
  renderPrediction();

  if (!reviewMode) {
    $("confirm-move").disabled = false;
    $("own-move-section").hidden = false;
  }
}

function uciToSan(position, uci) {
  try {
    const copy = new Chess(position.fen());

    const move = copy.move({
      from: uci.substring(0, 2),
      to: uci.substring(2, 4),
      promotion: uci.length > 4 ? uci[4] : "q"
    });

    return move ? move.san : null;
  } catch {
    return null;
  }
}

function describeMoveReason(move, positionBefore, positionAfter) {
  const pieceNames = {
    p: "pawn",
    n: "knight",
    b: "bishop",
    r: "rook",
    q: "queen",
    k: "king"
  };
  const pieceName = pieceNames[move.piece];

  if (positionBefore.isCheck()) {
    return "The king is in check. This move stops the check and makes the position safe.";
  }

  if (move.isPromotion()) {
    const promotedPiece = pieceNames[move.promotion];
    return `Your pawn reaches the other end of the board and becomes a ${promotedPiece}.`;
  }

  if (move.isCapture()) {
    return `Captures a ${pieceNames[move.captured]} and removes it from the board.`;
  }

  if (move.isKingsideCastle() || move.isQueensideCastle()) {
    return "Moves the king toward safety and brings the rook closer to the action.";
  }

  if (positionAfter.isCheck()) {
    return "Gives check, so the opponent must deal with the threat to their king.";
  }

  const enemyColor = move.color === "w" ? "b" : "w";
  const targetOrder = ["q", "r", "b", "n", "p"];
  for (const targetType of targetOrder) {
    const targets = positionAfter.findPiece({ type: targetType, color: enemyColor });
    const threatenedSquare = targets.find((square) =>
      positionAfter.attackers(square, move.color).includes(move.to) &&
      positionBefore.attackers(square, move.color).length === 0
    );
    if (threatenedSquare) {
      return `Now puts pressure on the other side's ${pieceNames[targetType]} on ${threatenedSquare}.`;
    }
  }

  if (["d4", "e4", "d5", "e5"].includes(move.to)) {
    return `Moves the ${pieceName} into the center, where it can influence more squares.`;
  }

  if (
    (move.piece === "n" || move.piece === "b") &&
    (move.from[1] === "1" || move.from[1] === "8")
  ) {
    return `Brings the ${pieceName} into play, so it can help control more of the board.`;
  }

  return `Moves the ${pieceName} to ${move.to}, changing the squares it controls and helping its pieces work together.`;
}

function analyseUciMove(position, uci) {
  const positionBefore = new Chess(position.fen());
  const positionAfter = new Chess(position.fen());

  try {
    const move = positionAfter.move({
      from: uci.substring(0, 2),
      to: uci.substring(2, 4),
      promotion: uci.length > 4 ? uci[4] : "q"
    });

    if (!move) return null;

    return {
      move,
      positionAfter,
      reason: describeMoveReason(move, positionBefore, positionAfter)
    };
  } catch {
    return null;
  }
}

function analyseVariation(position, pv, maxMoves) {
  const moves = [];
  let currentPosition = new Chess(position.fen());

  for (const uci of pv.slice(0, maxMoves)) {
    const analysis = analyseUciMove(currentPosition, uci);
    if (!analysis) break;

    moves.push(analysis);
    currentPosition = analysis.positionAfter;
  }

  return moves;
}

function renderPrediction() {
  const container = $("prediction-list");

  if (!container) return;

  if (!bestLine.length) {
    container.textContent = "No predicted continuation available.";
    return;
  }

  container.innerHTML = "";

  const variation = analyseVariation(game, bestLine, 5);
  variation.forEach((analysis, index) => {
    const item = document.createElement("div");
    item.className = "prediction-row";

    const moveLabel = document.createElement("strong");
    moveLabel.textContent = `${index + 1}. ${analysis.move.san}`;

    const reason = document.createElement("p");
    reason.textContent = analysis.reason;

    item.append(moveLabel, reason);
    container.appendChild(item);
  });

  if (!container.childElementCount) {
    container.textContent = "No predicted continuation available.";
  }
}

function renderBoard() {
  const boardElement = $("chess-board");
  if (!boardElement) return;

  boardElement.innerHTML = "";
  const rows = game.board();
  const displayRows = playerColor === "b"
    ? rows.slice().reverse().map((row) => row.slice().reverse())
    : rows;

  displayRows.forEach((row, rowIndex) => {
    row.forEach((piece, columnIndex) => {
      const square = document.createElement("button");
      square.type = "button";
      square.className = `board-square ${(rowIndex + columnIndex) % 2 === 0 ? "light" : "dark"}`;
      square.setAttribute("role", "gridcell");

      const fileIndex = playerColor === "b" ? 7 - columnIndex : columnIndex;
      const file = String.fromCharCode("a".charCodeAt(0) + fileIndex);
      const rank = playerColor === "b" ? rowIndex + 1 : 8 - rowIndex;
      const squareName = `${file}${rank}`;
      const pieceName = piece
        ? `${piece.color === "w" ? "White" : "Black"} ${piece.type}`
        : "empty";

      square.dataset.square = squareName;
      square.setAttribute("aria-label", `${squareName}: ${pieceName}`);
      square.setAttribute("aria-pressed", String(selectedSquare === squareName));
      square.classList.toggle("selected", selectedSquare === squareName);
      const targetMove = selectedMoves.find((move) => move.to === squareName);
      if (targetMove) {
        square.classList.add(targetMove.isCapture() ? "capture-target" : "legal-target");
      }

      if (bestMove && bestMove.substring(0, 2) === squareName) {
        square.classList.add("recommended-from");
      }
      if (bestMove && bestMove.substring(2, 4) === squareName) {
        square.classList.add("recommended-to");
      }

      square.textContent = piece ? PIECE_SYMBOLS[`${piece.color}${piece.type}`] : "";
      boardElement.appendChild(square);
    });
  });
}

function clearBoardSelection() {
  selectedSquare = null;
  selectedMoves = [];
}

function handleBoardClick(event) {
  const squareElement = event.target.closest(".board-square");
  if (!squareElement || !gameStarted || reviewMode || game.isGameOver()) return;
  if (engineBusy && game.turn() === playerColor) return;

  clearError();
  const destination = squareElement.dataset.square;

  if (selectedSquare) {
    const destinationMoves = selectedMoves.filter((move) => move.to === destination);
    if (destinationMoves.length) {
      let move = destinationMoves[0];

      if (move.promotion) {
        const promotion = window.prompt("Promote to queen, rook, bishop, or knight? (q/r/b/n)", "q");
        if (promotion === null) return;

        const choice = promotion.trim().toLowerCase();
        if (!["q", "r", "b", "n"].includes(choice)) {
          showError("Choose q, r, b, or n for the promotion piece.");
          return;
        }

        move = destinationMoves.find((candidate) => candidate.promotion === choice);
      }

      try {
        game.move({
          from: selectedSquare,
          to: destination,
          promotion: move.promotion
        });
        clearBoardSelection();
        afterMove();
      } catch (error) {
        console.error("Could not play the selected board move:", error);
        showError("That move could not be played.");
      }
      return;
    }
  }

  const piece = game.get(destination);
  if (piece && piece.color === game.turn()) {
    selectedSquare = destination;
    selectedMoves = game.moves({ square: destination, verbose: true });
  } else {
    clearBoardSelection();
  }

  renderBoard();
}

function renderReviewHistory() {
  const list = $("move-list");
  list.innerHTML = "";

  if (!reviewMoves.length) {
    list.textContent = "This PGN contains no moves.";
    return;
  }

  for (let index = 0; index < reviewMoves.length; index += 2) {
    const row = document.createElement("div");
    row.className = "review-move-row";

    const number = document.createElement("span");
    number.textContent = `${Math.floor(index / 2) + 1}.`;
    row.appendChild(number);

    [index, index + 1].forEach((ply) => {
      const move = reviewMoves[ply];
      if (!move) return;

      const button = document.createElement("button");
      button.type = "button";
      button.className = "review-move";
      button.dataset.ply = String(ply + 1);
      button.textContent = move.san;
      button.classList.toggle("active", reviewIndex === ply + 1);
      button.setAttribute("aria-label", `Go to position after ${move.san}`);
      row.appendChild(button);
    });

    list.appendChild(row);
  }
}

function updateReviewControls() {
  const controls = $("review-controls");
  controls.hidden = !pgnGameLoaded;
  $("review-position").hidden = !pgnGameLoaded;
  $("continue-game").hidden = !reviewMode;

  if (!pgnGameLoaded) return;

  setText("review-position", `Position ${reviewIndex} of ${reviewMoves.length}`);
  $("review-start").disabled = reviewIndex === 0;
  $("review-previous").disabled = reviewIndex === 0;
  $("review-next").disabled = reviewIndex === reviewMoves.length;
  $("review-end").disabled = reviewIndex === reviewMoves.length;
}

function showReviewPosition(index) {
  if (!pgnGameLoaded) return;

  clearBoardSelection();
  reviewMode = true;
  reviewIndex = Math.max(0, Math.min(index, reviewMoves.length));
  game = new Chess(reviewInitialFen);

  for (const move of reviewMoves.slice(0, reviewIndex)) {
    game.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion
    });
  }

  bestMove = null;
  bestLine = [];
  currentDepth = 0;
  engineBusy = false;
  $("confirm-move").hidden = true;
  $("opponent-section").hidden = true;
  $("own-move-section").hidden = true;
  setText("best-move", "Waiting for analysis...");
  setText("evaluation", "Evaluation: --");
  setText("depth", "Search depth: --");
  setText("prediction-list", "Waiting for Stockfish...");
  setText("explanation", "Calculating the strongest move for this position.");
  setText("threats-text", "Analysing the position...");

  renderTurn();
  renderReviewHistory();
  updateReviewControls();

  if (game.isGameOver()) {
    setText("analysis-status", "This position is the end of the game.");
    setText("best-move", "Game finished");
  } else if (engineReady) {
    analysePosition();
  } else {
    setText("analysis-status", "Waiting for Stockfish to become ready...");
  }
}

function continueFromPosition() {
  if (!pgnGameLoaded) return;

  playerColor = $("player-color").value;
  reviewMode = false;
  beginInteractivePosition();
}

function beginInteractivePosition() {
  clearBoardSelection();
  bestMove = null;
  bestLine = [];
  currentDepth = 0;
  engineBusy = false;
  $("confirm-move").hidden = false;
  $("confirm-move").disabled = true;
  $("opponent-section").hidden = true;
  $("own-move-section").hidden = true;
  setText("best-move", "Waiting for analysis...");
  setText("evaluation", "Evaluation: --");
  setText("depth", "Search depth: --");
  setText("prediction-list", "Waiting for Stockfish...");
  setText("explanation", "Calculating the strongest move.");
  setText("threats-text", "Analysing the position...");

  renderTurn();

  if (game.isGameOver()) {
    showGameOver();
  } else if (game.turn() === playerColor) {
    setText("analysis-status", engineReady ? "Your turn. Calculating..." : "Waiting for Stockfish...");
    if (engineReady) analysePosition();
  } else {
    setText("analysis-status", "Waiting for your opponent's move.");
    setText("best-move", "Waiting for opponent");
    setText("explanation", "Enter the opponent's move to continue.");
    setText("prediction-list", "Predictions will appear after your next turn.");
    setText("threats-text", "Waiting for the opponent's move.");
    $("opponent-section").hidden = false;
  }
}

function importPgn() {
  clearError();

  const pgn = $("pgn-text").value.trim();
  if (!pgn) {
    showError("Paste a PGN game to review.");
    return;
  }

  try {
    const importedGame = new Chess();
    importedGame.loadPgn(pgn);

    const moves = importedGame.history({ verbose: true });
    if (!moves.length) {
      showError("This PGN does not contain any moves to review.");
      return;
    }

    pgnGameLoaded = true;
    reviewMode = false;
    reviewMoves = moves;
    reviewInitialFen = moves[0].before;
    reviewIndex = moves.length;
    game = importedGame;
    playerColor = $("player-color").value;
    gameStarted = true;
    setText("analysis-status", "PGN loaded. Preparing to continue from the final position...");
    beginInteractivePosition();
  } catch (error) {
    console.error("PGN import failed:", error);
    showError("Could not read this PGN. Check that the file contains a valid chess game.");
  }
}

function createExplanation(san, uci) {
  if (!san || !uci) {
    return "Stockfish has finished checking the position. Take a look at its suggestion and the line below.";
  }

  const analysis = analyseUciMove(game, uci);
  if (!analysis) {
    return `Stockfish's top suggestion is ${san}. Follow the line below to see how the position might continue.`;
  }

  const pv = bestLine[0] === uci ? bestLine : [uci];
  const variation = analyseVariation(game, pv, 3);
  const line = variation.map((step) => step.move.san).join(", then ");
  const lineSummary = line
    ? ` Its strongest line is ${line}.`
    : "";

  return `Stockfish recommends ${san}. ${analysis.reason}${lineSummary}`;
}

function createThreatSummary() {
  if (game.isCheck()) {
    return "Your king is in check, so your next move needs to answer that threat. Stockfish's line can help you compare your legal options.";
  }

  const side = game.turn() === "w" ? "White" : "Black";
  return `It's ${side}'s turn. The continuation is one line Stockfish has calculated, not the only possible sequence. See if you can spot what your opponent might try.`;
}

function startGame() {
  clearError();
  clearBoardSelection();

  pgnGameLoaded = false;
  reviewMode = false;
  reviewMoves = [];
  reviewInitialFen = null;
  game = new Chess();
  playerColor = $("player-color").value;
  gameStarted = true;

  bestMove = null;
  bestLine = [];
  currentDepth = 0;

  $("confirm-move").disabled = true;
  $("confirm-move").hidden = false;
  $("opponent-section").hidden = true;
  $("own-move-section").hidden = true;

  setText("best-move", "Waiting for analysis...");
  setText("evaluation", "Evaluation: --");
  setText("depth", "Search depth: --");
  setText("prediction-list", "Waiting for Stockfish...");
  setText("explanation", "Calculating the strongest move.");
  setText("threats-text", "Analysing the position...");

  renderTurn();

  if (playerColor === "w") {
    setText("analysis-status", "Calculating your first move...");
    if (engineReady) {
      analysePosition();
    } else {
      setText("analysis-status", "Waiting for Stockfish to become ready...");
    }
  } else {
    setText("analysis-status", "Waiting for White's opening move.");
    setText("best-move", "Waiting for opponent");
    $("opponent-section").hidden = false;
  }
}

function analysePosition() {
  if (!engineReady || !gameStarted || game.isGameOver()) return;
  if (!reviewMode && game.turn() !== playerColor) return;

  engineBusy = true;
  bestMove = null;
  bestLine = [];
  currentDepth = 0;
  renderBoard();

  $("confirm-move").disabled = true;
  $("own-move-section").hidden = true;

  setText("analysis-status", "Stockfish is calculating...");
  setText("best-move", "Calculating...");
  setText("prediction-list", "Calculating continuation...");

  engine.postMessage("stop");
  engine.postMessage(`position fen ${game.fen()}`);
  engine.postMessage("go depth 15");
}

function confirmRecommendedMove() {
  if (!bestMove || !gameStarted || engineBusy) return;

  const uci = bestMove;

  try {
    const move = game.move({
      from: uci.substring(0, 2),
      to: uci.substring(2, 4),
      promotion: uci.length > 4 ? uci[4] : "q"
    });

    if (!move) {
      showError("The recommended move could not be played.");
      return;
    }

    bestMove = null;
    bestLine = [];

    afterMove();
  } catch (error) {
    showError("Could not apply the recommended move.");
    console.error(error);
  }
}

function playManualMove(input, expectedTurn) {
  clearError();

  if (!gameStarted) {
    showError("Start a game first.");
    return false;
  }

  if (game.turn() !== expectedTurn) {
    showError("It is not this player's turn.");
    return false;
  }

  const value = input.trim();

  if (!value) {
    showError("Please enter a move.");
    return false;
  }

  try {
    let move = null;

    // Accept SAN notation, such as Nf3 or e5.
    try {
      move = game.move(value);
    } catch {
      move = null;
    }

    // Also accept coordinate notation, such as e2e4.
    if (!move && /^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(value)) {
      move = game.move({
        from: value.substring(0, 2),
        to: value.substring(2, 4),
        promotion: value.length > 4 ? value[4].toLowerCase() : "q"
      });
    }

    if (!move) {
      showError("Invalid move. Try standard chess notation, for example e5, Nf6 or Bc4.");
      return false;
    }

    afterMove();
    return true;
  } catch {
    showError("That move is not legal in the current position.");
    return false;
  }
}

function afterMove() {
  reviewMode = false;
  clearBoardSelection();
  if (pgnGameLoaded) {
    reviewMoves = game.history({ verbose: true });
    reviewIndex = reviewMoves.length;
  }
  bestMove = null;
  bestLine = [];
  engineBusy = false;

  $("confirm-move").disabled = true;
  $("opponent-section").hidden = true;
  $("own-move-section").hidden = true;

  renderTurn();

  if (game.isGameOver()) {
    showGameOver();
    return;
  }

  if (game.turn() === playerColor) {
    setText("analysis-status", "Your turn. Calculating...");
    if (engineReady) {
      analysePosition();
    } else {
      setText("analysis-status", "Waiting for Stockfish...");
    }
  } else {
    setText("analysis-status", "Waiting for your opponent's move.");
    setText("best-move", "Waiting for opponent");
    setText("explanation", "Enter the opponent's move to continue.");
    setText("prediction-list", "Predictions will appear after your next turn.");
    setText("threats-text", "Waiting for the opponent's move.");
    $("opponent-section").hidden = false;
  }
}

function renderTurn() {
  const turn = game.turn() === "w" ? "White" : "Black";
  const mySide = playerColor === "w" ? "White" : "Black";

  let status = "";

  if (!gameStarted) {
    status = "Game not started";
  } else if (game.isCheckmate()) {
    status = "Checkmate!";
  } else if (game.isDraw()) {
    status = "Draw!";
  } else if (game.isCheck()) {
    status = `${turn} is in check!`;
  } else if (reviewMode) {
    status = `Reviewing game — ${turn} to move`;
  } else if (game.turn() === playerColor) {
    status = `Your turn (${mySide})`;
  } else {
    status = `Opponent's turn (${turn})`;
  }

  setText("game-status", status);

  const history = game.history();

  if (!history.length) {
    setText("move-list", "New game — no moves played yet.");
  } else if (pgnGameLoaded) {
    renderReviewHistory();
  } else {
    const moveText = [];

    for (let i = 0; i < history.length; i += 2) {
      const number = Math.floor(i / 2) + 1;
      const white = history[i];
      const black = history[i + 1] || "";

      moveText.push(`${number}. ${white} ${black}`);
    }

    setText("move-list", moveText.join("   "));
  }

  renderBoard();
  updateReviewControls();

  if (!reviewMode && gameStarted && !game.isGameOver() && game.turn() !== playerColor) {
    $("opponent-section").hidden = false;
  }
}

function showGameOver() {
  $("opponent-section").hidden = true;
  $("own-move-section").hidden = true;
  $("confirm-move").disabled = true;

  let message = "Game over.";

  if (game.isCheckmate()) {
    message = game.turn() === playerColor
      ? "Checkmate. Your side has lost."
      : "Checkmate. Your side has won!";
  } else if (game.isDraw()) {
    message = "The game ended in a draw.";
  }

  setText("analysis-status", message);
  setText("best-move", "Game finished");
  setText("explanation", message);
  setText("prediction-list", "No further moves to predict.");
  setText("threats-text", "The game has ended.");
  setText("game-status", message);
}

function resetGame() {
  gameStarted = false;
  clearBoardSelection();
  pgnGameLoaded = false;
  reviewMode = false;
  reviewMoves = [];
  reviewInitialFen = null;
  reviewIndex = 0;
  game = new Chess();
  bestMove = null;
  bestLine = [];
  engineBusy = false;

  $("opponent-section").hidden = true;
  $("own-move-section").hidden = true;
  $("confirm-move").disabled = true;
  $("confirm-move").hidden = false;

  setText("game-status", "Game not started");
  setText("move-list", "No moves played yet.");
  setText("best-move", "Waiting for your turn");
  setText("evaluation", "Evaluation: --");
  setText("depth", "Search depth: --");
  setText("analysis-status", "Waiting for a new game.");
  setText("explanation", "Start a game to receive a recommendation.");
  setText("prediction-list", "Predictions will appear here.");
  setText("threats-text", "Threat analysis will appear after evaluation.");
  updateReviewControls();
  renderBoard();

  clearError();
}

// Event listeners
$("start-game").addEventListener("click", startGame);
$("new-game").addEventListener("click", resetGame);
$("confirm-move").addEventListener("click", confirmRecommendedMove);
$("import-pgn").addEventListener("click", importPgn);
$("continue-game").addEventListener("click", continueFromPosition);
$("review-start").addEventListener("click", () => showReviewPosition(0));
$("review-previous").addEventListener("click", () => showReviewPosition(reviewIndex - 1));
$("review-next").addEventListener("click", () => showReviewPosition(reviewIndex + 1));
$("review-end").addEventListener("click", () => showReviewPosition(reviewMoves.length));
$("move-list").addEventListener("click", (event) => {
  const moveButton = event.target.closest(".review-move");
  if (moveButton) showReviewPosition(Number(moveButton.dataset.ply));
});
$("chess-board").addEventListener("click", handleBoardClick);
$("player-color").addEventListener("change", () => {
  if (pgnGameLoaded || !gameStarted) {
    playerColor = $("player-color").value;
  }
  renderBoard();
  if (pgnGameLoaded && !reviewMode) beginInteractivePosition();
});

$("opponent-form").addEventListener("submit", (event) => {
  event.preventDefault();

  const input = $("opponent-move");
  const opponentColor = playerColor === "w" ? "b" : "w";

  if (playManualMove(input.value, opponentColor)) {
    input.value = "";
  }
});

$("own-move-form").addEventListener("submit", (event) => {
  event.preventDefault();

  const input = $("own-move");

  if (playManualMove(input.value, playerColor)) {
    input.value = "";
  }
});

// Start Stockfish when the page loads.
renderBoard();
updateReviewControls();
initialiseEngine();
