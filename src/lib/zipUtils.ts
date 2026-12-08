import { zipSync, type Zippable } from "fflate";
import { saveFile, type SaveResult } from "./saveFile";

export interface ZipFileEntry {
  name: string;
  data: Blob | Uint8Array;
}

/**
 * 중복 파일명이 존재할 경우 `_1`, `_2` 접미사를 붙여 고유 파일명을 생성합니다.
 */
export function deduplicateZipNames(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((rawName) => {
    const cleanName = rawName.replace(/^\/+/, "") || "file";
    const count = seen.get(cleanName) ?? 0;
    seen.set(cleanName, count + 1);
    if (count === 0) return cleanName;

    const dotIdx = cleanName.lastIndexOf(".");
    if (dotIdx > 0) {
      return `${cleanName.slice(0, dotIdx)}_${count}${cleanName.slice(dotIdx)}`;
    }
    return `${cleanName}_${count}`;
  });
}

/**
 * 여러 Blob / Uint8Array 항목을 단일 ZIP Blob으로 패키징합니다.
 * PNG/JPG 등 이미 압축된 이미지는 level: 0(무압축 스토어)으로 즉시 묶어 속도와 메모리를 최적화합니다.
 */
export async function createZipBlob(
  entries: ZipFileEntry[],
  compressionLevel: 0 | 1 | 6 = 0
): Promise<Blob> {
  if (entries.length === 0) {
    throw new Error("ZIP에 추가할 파일이 없습니다.");
  }

  const uniqueNames = deduplicateZipNames(entries.map((e) => e.name));
  const filesMap: Zippable = {};

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const bytes =
      entry.data instanceof Uint8Array
        ? entry.data
        : new Uint8Array(await entry.data.arrayBuffer());
    filesMap[uniqueNames[i]] = [bytes, { level: compressionLevel }];
  }

  const zipped = zipSync(filesMap);
  return new Blob([zipped.buffer as ArrayBuffer], { type: "application/zip" });
}

/**
 * 여러 파일을 단일 `.zip` 아카이브로 생성하여 저장합니다 (모바일/데스크톱 공통 지원).
 */
export async function saveFilesAsZip(
  entries: ZipFileEntry[],
  zipFilename: string,
  compressionLevel: 0 | 1 | 6 = 0
): Promise<SaveResult> {
  const normalizedName = zipFilename.toLowerCase().endsWith(".zip")
    ? zipFilename
    : `${zipFilename}.zip`;
  const zipBlob = await createZipBlob(entries, compressionLevel);
  return saveFile(zipBlob, normalizedName, "application/zip");
}
