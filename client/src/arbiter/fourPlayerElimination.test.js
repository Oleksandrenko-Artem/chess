import assert from "node:assert/strict";
import { after, describe, it } from "node:test";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const clientRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const vite = await createServer({
  configFile: false,
  root: clientRoot,
  optimizeDeps: { entries: [], noDiscovery: true },
  server: { middlewareMode: true, hmr: false },
  appType: "custom",
});
const { default: arbiter } = await vite.ssrLoadModule("/src/arbiter/arbiter.js");
after(() => vite.close());

const createEmptyBoard = () =>
  Array.from({ length: 14 }, () => Array(14).fill(""));

describe("four-player eliminated pieces", () => {
  it("allows live pieces to move through eliminated pieces", () => {
    const position = createEmptyBoard();
    position[7][7] = "yellow_rook";
    position[13][13] = "yellow_king";
    position[7][9] = "red_pawn";

    const moves = arbiter.getBoardValidMoves({
      position,
      playerColor: "yellow",
      gameVariant: "four_player_chess",
      eliminatedColors: ["red"],
    });

    assert.ok(
      moves.some(
        (move) => move.rank === 7 && move.file === 7 &&
          move.targetRank === 7 && move.targetFile === 10,
      ),
    );
  });

  it("does not count an eliminated piece as attacking a live king", () => {
    const position = createEmptyBoard();
    position[7][7] = "yellow_king";
    position[0][0] = "red_king";
    position[7][0] = "red_rook";

    assert.equal(
      arbiter.isKingInCheck({
        position,
        playerColor: "yellow",
        gameVariant: "four_player_chess",
      }),
      true,
    );
    assert.equal(
      arbiter.isKingInCheck({
        position,
        playerColor: "yellow",
        gameVariant: "four_player_chess",
        eliminatedColors: ["red"],
      }),
      false,
    );
  });

  it("finds checkmates from the same pre-elimination position", () => {
    const position = createEmptyBoard();
    for (const [index, color] of ["yellow", "blue", "green", "red"].entries()) {
      position[index][index] = `${color}_king`;
    }

    const checkmatedColors = arbiter.getFourPlayerCheckmatedColors.call(
      {
        isKingInCheck: ({ playerColor, eliminatedColors }) =>
          playerColor !== "yellow" &&
          !(playerColor === "red" && eliminatedColors.includes("blue")),
        getBoardValidMoves: () => [],
      },
      {
        position,
        playerColors: ["yellow", "blue", "green", "red"],
      },
    );

    assert.deepEqual(checkmatedColors, ["blue", "green", "red"]);
  });
});
