import * as pdfjsLib from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

// 외부 CDN(unpkg)에 의존하지 않고 Vite 번들에 포함된 로컬 워커를 사용 (완전 오프라인 지원)
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export { pdfjsLib, pdfWorkerUrl };
