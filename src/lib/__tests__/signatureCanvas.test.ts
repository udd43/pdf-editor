import { describe, it, expect } from "vitest";
import { computeStrokesBounds } from "../signatureCanvas";

describe("signatureCanvas", () => {
  it("returns null for empty strokes", () => {
    expect(computeStrokesBounds([], 800, 400)).toBeNull();
    expect(computeStrokesBounds([{ points: [], color: "#000", width: 4 }], 800, 400)).toBeNull();
  });

  it("computes bounding box with stroke width and padding", () => {
    const bounds = computeStrokesBounds(
      [
        {
          color: "#000000",
          width: 4,
          points: [
            { x: 100, y: 50 },
            { x: 200, y: 120 },
          ],
        },
      ],
      800,
      400,
      10
    );

    expect(bounds).toEqual({
      minX: 86,
      minY: 36,
      maxX: 214,
      maxY: 134,
      width: 128,
      height: 98,
    });
  });

  it("clamps bounding box within canvas dimensions", () => {
    const bounds = computeStrokesBounds(
      [
        {
          color: "#000000",
          width: 10,
          points: [
            { x: 2, y: 3 },
            { x: 558, y: 279 },
          ],
        },
      ],
      560,
      280,
      8
    );

    expect(bounds).toEqual({
      minX: 0,
      minY: 0,
      maxX: 560,
      maxY: 280,
      width: 560,
      height: 280,
    });
  });
});
