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
const [{ evaluatePosition, quiescence }, { default: arbiter }] =
  await Promise.all([
    vite.ssrLoadModule("/src/components/Pieces/chessWorker.js"),
    vite.ssrLoadModule("/src/arbiter/arbiter.js"),
  ]);
after(() => vite.close());

const createEmptyBoard = () =>
  Array.from({ length: 8 }, () => Array(8).fill(""));

describe("chess analysis search", () => {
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
