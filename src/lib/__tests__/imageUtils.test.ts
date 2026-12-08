import { describe, it, expect } from "vitest";
import { isHeicFile } from "../imageUtils";

describe("isHeicFile", () => {
  it("detects HEIC/HEIF file names case-insensitively", () => {
    expect(isHeicFile("IMG_001.HEIC")).toBe(true);
    expect(isHeicFile("photo.heif")).toBe(true);
    expect(isHeicFile("photo.png")).toBe(false);
    expect(isHeicFile("document.pdf")).toBe(false);
  });

  it("detects HEIC/HEIF File objects by mime type or extension", () => {
    const byExt = new File(["dummy"], "IMG_1234.HEIC", { type: "" });
    const byMime = new File(["dummy"], "blob", { type: "image/heic" });
    const pngFile = new File(["dummy"], "pic.png", { type: "image/png" });

    expect(isHeicFile(byExt)).toBe(true);
    expect(isHeicFile(byMime)).toBe(true);
    expect(isHeicFile(pngFile)).toBe(false);
  });
});
