import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getArrowGeometry } from "./getArrowGeometry.js";

describe("getArrowGeometry", () => {
  it("ends the shaft at a centered, sharp arrowhead near the target edge", () => {
    const arrow = getArrowGeometry(
      { x: "6.25%", y: "6.25%" },
      { x: "18.75%", y: "6.25%" },
      8,
    );

    assert.ok(arrow.start.x > 6.25);
    assert.ok(arrow.tip.x < 18.75);
    assert.equal(arrow.start.y, 6.25);
    assert.equal(arrow.tip.y, 6.25);
    assert.ok(Math.abs(arrow.start.x - 6.25 - 4.125) < 1e-10);
    assert.ok(Math.abs(18.75 - arrow.tip.x - 4.125) < 1e-10);
    assert.equal(
      arrow.shaftEnd.x,
      (arrow.headStart.x + arrow.headEnd.x) / 2,
    );
    assert.equal(
      arrow.shaftEnd.y,
      (arrow.headStart.y + arrow.headEnd.y) / 2,
    );
    assert.ok(arrow.headStart.y > arrow.tip.y);
    assert.ok(arrow.headEnd.y < arrow.tip.y);
  });

  it("keeps diagonal arrows on the same line", () => {
    const arrow = getArrowGeometry(
      { x: 6.25, y: 6.25 },
      { x: 31.25, y: 31.25 },
      8,
    );

    assert.ok(arrow.start.x > 6.25);
    assert.ok(arrow.start.y > 6.25);
    assert.ok(Math.abs(arrow.start.x - 6.25 - (arrow.start.y - 6.25)) < 1e-10);
    assert.ok(
      Math.abs(31.25 - arrow.tip.x - (31.25 - arrow.tip.y)) < 1e-10,
    );
    assert.ok(
      Math.abs(
        arrow.tip.x - arrow.shaftEnd.x - (arrow.tip.y - arrow.shaftEnd.y),
      ) < 1e-10,
    );
  });

  it("uses a longer, sharper arrowhead for longer moves", () => {
    const arrow = getArrowGeometry(
      { x: 6.25, y: 6.25 },
      { x: 56.25, y: 6.25 },
      8,
    );
    const headLength = arrow.tip.x - arrow.shaftEnd.x;
    const headWidth = arrow.headStart.y - arrow.headEnd.y;

    assert.ok(headLength > 6);
    assert.ok(headLength >= headWidth);
    assert.equal(headWidth, arrow.strokeWidth);
  });
});
