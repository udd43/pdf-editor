import { describe, it, expect } from "vitest";
import { koreanToRoman } from "../romanize";

describe("koreanToRoman", () => {
  it("converts common one-character Korean surnames accurately", () => {
    expect(koreanToRoman("김철수")).toBe("kim_cheolsu");
    expect(koreanToRoman("홍길동")).toBe("hong_gildong");
    expect(koreanToRoman("박지성")).toBe("park_jiseong");
  });

  it("converts two-character surnames accurately", () => {
    expect(koreanToRoman("남궁민")).toBe("namgoong_min");
    expect(koreanToRoman("선우용여")).toBe("sunwoo_yongyeo");
  });

  it("preserves ASCII alphanumeric characters and normalizes spaces", () => {
    expect(koreanToRoman("문서 2026")).toBe("moon_seo_2026");
  });
});
