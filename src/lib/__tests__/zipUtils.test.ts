import { describe, it, expect } from "vitest";
import { unzipSync, strToU8, strFromU8 } from "fflate";
import { deduplicateZipNames, createZipBlob } from "../zipUtils";

describe("zipUtils", () => {
  it("deduplicateZipNames handles unique and duplicate names", () => {
    expect(deduplicateZipNames(["a.png", "b.png", "a.png", "a.png", "noext", "noext"])).toEqual([
      "a.png",
      "b.png",
      "a_1.png",
      "a_2.png",
      "noext",
      "noext_1",
    ]);
  });

  it("createZipBlob packages multiple Uint8Array and Blob entries into a valid zip", async () => {
    const blob = await createZipBlob([
      { name: "page1.txt", data: strToU8("hello page 1") },
      { name: "page2.txt", data: new Blob(["hello page 2"], { type: "text/plain" }) },
      { name: "page1.txt", data: strToU8("duplicate entry") },
    ]);

    expect(blob.type).toBe("application/zip");
    expect(blob.size).toBeGreaterThan(0);

    const unzipped = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    expect(Object.keys(unzipped).sort()).toEqual(["page1.txt", "page1_1.txt", "page2.txt"]);
    expect(strFromU8(unzipped["page1.txt"])).toBe("hello page 1");
    expect(strFromU8(unzipped["page2.txt"])).toBe("hello page 2");
    expect(strFromU8(unzipped["page1_1.txt"])).toBe("duplicate entry");
  });

  it("createZipBlob throws on empty entries", async () => {
    await expect(createZipBlob([])).rejects.toThrow();
  });
});
