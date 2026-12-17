import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

globalThis.self = { postMessage() {} };
const clientRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const vite = await createServer({
  configFile: false,
  root: clientRoot,
  optimizeDeps: { entries: [], noDiscovery: true },
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
});
const [
  {
    evaluatePosition,
    quiescence,
    isSacrificedPiece,
    getMaterialBalance,
    hasKingAndQueenFork,
    getSacrificeContext,
  },
  { default: arbiter },
  { selectBestMove },
  { getCastlingRookMove },
] =
  await Promise.all([
    vite.ssrLoadModule("/src/components/Pieces/chessWorker.js"),
    vite.ssrLoadModule("/src/arbiter/arbiter.js"),
    vite.ssrLoadModule("/src/pages/AnalysisPage.jsx"),
    vite.ssrLoadModule("/src/helpers/getCastlingRookMove.js"),
  ]);
after(() => vite.close());

const createEmptyBoard = () =>
  Array.from({ length: 8 }, () => Array(8).fill(""));

describe("chess analysis search", () => {
  it("finds the rook movement during castling", () => {
    const previousPosition = createEmptyBoard();
    const nextPosition = createEmptyBoard();
    previousPosition[7][4] = "white_king";
    previousPosition[7][7] = "white_rook";
    nextPosition[7][6] = "white_king";
    nextPosition[7][5] = "white_rook";

    assert.deepEqual(
      getCastlingRookMove(previousPosition, nextPosition, {
        fromRank: 7,
        fromFile: 4,
        toRank: 7,
        toFile: 6,
      }),
      {
        fromRank: 7,
        fromFile: 7,
        toRank: 7,
        toFile: 5,
      },
    );
  });

  it("finds the rook during Chess960 castling when the king moves one square", () => {
    const previousPosition = createEmptyBoard();
    const nextPosition = createEmptyBoard();
    previousPosition[7][4] = "white_king";
    previousPosition[7][7] = "white_rook";
    nextPosition[7][5] = "white_king";
    nextPosition[7][6] = "white_rook";

    assert.deepEqual(
      getCastlingRookMove(previousPosition, nextPosition, {
        fromRank: 7,
        fromFile: 4,
        toRank: 7,
        toFile: 5,
      }),
      {
        fromRank: 7,
        fromFile: 7,
        toRank: 7,
        toFile: 6,
      },
    );
  });

  it("prioritizes brilliant moves and ranks them by advantage then sacrifice value", () => {
    const ordinaryMove = {
      notation: "Rh8+",
      isBrilliant: false,
      moveLoss: 0,
    };
    const lowerAdvantageSacrifice = {
      notation: "Qxh7",
      isBrilliant: true,
      playerAdvantage: 400,
      sacrificeValue: 900,
      moveLoss: 100,
    };
    const higherAdvantageSacrifice = {
      notation: "Rxf7",
      isBrilliant: true,
      playerAdvantage: 600,
      sacrificeValue: 500,
      moveLoss: 200,
    };
    const mostValuableSacrifice = {
      notation: "Bxh7",
      isBrilliant: true,
      playerAdvantage: 600,
      sacrificeValue: 900,
      moveLoss: 250,
    };

    assert.equal(
      selectBestMove([
        ordinaryMove,
        lowerAdvantageSacrifice,
        higherAdvantageSacrifice,
        mostValuableSacrifice,
      ]),
      mostValuableSacrifice,
    );
  });

  it("recognizes a queen sacrifice for a rook", () => {
    const position = createEmptyBoard();
    position[7][4] = "white_king";
    position[0][4] = "black_king";
    position[4][4] = "white_ferz";
    position[3][3] = "black_rook";
    position[4][2] = "black_bishop";

    const move = {
      rank: 4,
      file: 4,
      targetRank: 3,
      targetFile: 3,
    };

    assert.equal(
      isSacrificedPiece(position, move, "white", null, "chess"),
      true,
    );
  });

  it("recognizes a sacrifice when the exchange difference is at least 100 points", () => {
    const position = createEmptyBoard();
    position[7][4] = "white_king";
    position[0][4] = "black_king";
    position[4][4] = "white_horse";
    position[3][3] = "black_advisor";
    position[2][2] = "black_pawn";

    const move = {
      rank: 4,
      file: 4,
      targetRank: 3,
      targetFile: 3,
    };

    assert.equal(
      isSacrificedPiece(position, move, "white", null, "chess"),
      true,
    );
  });

  it("recognizes a knight fork of the king and queen", () => {
    const position = createEmptyBoard();
    position[7][4] = "white_king";
    position[4][4] = "white_horse";
    position[2][3] = "black_king";
    position[2][5] = "black_ferz";

    assert.equal(
      hasKingAndQueenFork(position, "white", {
        targetRank: 4,
        targetFile: 4,
      }),
      true,
    );
  });

  it("does not attribute an existing fork to a later rook move", () => {
    const position = createEmptyBoard();
    position[7][4] = "white_king";
    position[4][4] = "white_horse";
    position[7][0] = "white_rook";
    position[2][3] = "black_king";
    position[2][5] = "black_ferz";

    assert.equal(
      hasKingAndQueenFork(position, "white", {
        targetRank: 7,
        targetFile: 1,
      }),
      false,
    );
  });

  it("detects a tactical check as sacrifice context", () => {
    const position = createEmptyBoard();
    position[7][4] = "white_king";
    position[0][4] = "black_king";
    position[4][4] = "white_rook";

    const nextPosition = position.map((row) => [...row]);
    nextPosition[4][4] = "";
    nextPosition[4][5] = "white_rook";

    const context = getSacrificeContext({
      position,
      nextPosition,
      move: {
        rank: 4,
        file: 4,
        targetRank: 4,
        targetFile: 5,
      },
      playerTurn: "white",
      castleDirection: null,
      gameVariant: "chess",
      previousAdvantage: 0,
      playerAdvantage: 100,
    });

    assert.equal(context.evaluationImproved, true);
  });

  it("does not classify a knight capture of a queen as a sacrifice", () => {
    const position = createEmptyBoard();
    position[7][4] = "white_king";
    position[0][4] = "black_king";
    position[4][4] = "white_horse";
    position[3][3] = "black_ferz";
    position[2][2] = "black_rook";

    const move = {
      rank: 4,
      file: 4,
      targetRank: 3,
      targetFile: 3,
    };

    assert.equal(
      isSacrificedPiece(position, move, "white", null, "chess"),
      false,
    );
  });

  it("does not classify an ordinary rook capture as a sacrifice", () => {
    const position = createEmptyBoard();
    position[7][4] = "white_king";
    position[0][4] = "black_king";
    position[4][4] = "white_ferz";
    position[4][3] = "black_rook";

    const move = {
      rank: 4,
      file: 4,
      targetRank: 4,
      targetFile: 3,
    };

    assert.equal(
      isSacrificedPiece(position, move, "white", null, "chess"),
      false,
    );
  });

  it("measures the material advantage after a sacrifice and fork", () => {
    const position = createEmptyBoard();
    position[7][4] = "white_king";
    position[0][4] = "black_king";
    position[7][0] = "white_horse";
    position[7][1] = "white_rook";
    position[6][0] = "white_pawn";
    position[0][1] = "black_alfil";

    assert.equal(getMaterialBalance(position, "white"), 750);
  });

  it("recognizes checkmate during quiescence search", () => {
    const position = createEmptyBoard();
    position[0][0] = "black_king";
    position[1][1] = "white_ferz";
    position[2][2] = "white_king";

    assert.equal(
      arbiter.isKingInCheck({
        position,
        playerColor: "black",
        gameVariant: "chess",
      }),
      true,
    );
    assert.equal(
      arbiter.getBoardValidMoves({
        position,
        playerColor: "black",
        gameVariant: "chess",
      }).length,
      0,
    );
    assert.equal(
      quiescence(
        position,
        false,
        -Infinity,
        Infinity,
        null,
        null,
        "chess",
        0,
        { quiescenceDepth: 0, quiescenceMoves: 1 },
      ),
      1000000,
    );
  });

  it("uses each variant's stalemate rule during quiescence search", () => {
    const position = createEmptyBoard();
    position[0][0] = "black_king";
    position[2][1] = "white_ferz";
    position[2][2] = "white_king";

    assert.equal(
      arbiter.isKingInCheck({
        position,
        playerColor: "black",
        gameVariant: "chess",
      }),
      false,
    );
    assert.equal(
      arbiter.getBoardValidMoves({
        position,
        playerColor: "black",
        gameVariant: "chess",
      }).length,
      0,
    );

    const getScore = (gameVariant) =>
      quiescence(
        position,
        false,
        -Infinity,
        Infinity,
        null,
        null,
        gameVariant,
        0,
        { quiescenceDepth: 0, quiescenceMoves: 1 },
      );

    assert.equal(getScore("chess"), 0);
    for (const variant of ["shatranj", "shatranj960", "shatranj_modern"]) {
      assert.equal(getScore(variant), 1000000);
    }
  });

  it("searches all quiet check evasions even when the move cap is one", () => {
    const position = createEmptyBoard();
    position[0][0] = "black_king";
    position[7][0] = "white_rook";
    position[7][7] = "white_king";

    const legalMoves = arbiter.getBoardValidMoves({
      position,
      playerColor: "black",
      gameVariant: "chess",
    });
    assert.ok(legalMoves.length > 1);
    assert.ok(legalMoves.every((move) => !position[move.targetRank][move.targetFile]));

    const expectedScore = Math.min(
      ...legalMoves.map((move) => {
        const nextPosition = position.map((row) => [...row]);
        nextPosition[move.targetRank][move.targetFile] =
          nextPosition[move.rank][move.file];
        nextPosition[move.rank][move.file] = "";
        return evaluatePosition(nextPosition, "chess");
      }),
    );
    const actualScore = quiescence(
      position,
      false,
      -Infinity,
      Infinity,
      null,
      null,
      "chess",
      0,
      { quiescenceDepth: 0, quiescenceMoves: 1 },
    );

    assert.equal(actualScore, expectedScore);
  });
});
