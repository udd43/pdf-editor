import imageCompression from "browser-image-compression";

export interface ImageCompressionOptions {
  maxSizeMB?: number;
  maxWidthOrHeight?: number;
  fileType?: "image/jpeg" | "image/png" | "image/webp";
  initialQuality?: number;
}

/**
 * browser-image-compression을 이용해 클라이언트 로컬에서 이미지 용량을 최적화합니다.
 * WebP 등 pdf-lib가 직접 임베드하지 못하는 포맷을 JPEG/PNG로 안전하게 변환할 때도 사용합니다.
 */
export async function compressImageFile(
  file: File,
  options: ImageCompressionOptions = {}
): Promise<File> {
  const {
    maxSizeMB = 1.2,
    maxWidthOrHeight = 2048,
    fileType,
    initialQuality = 0.85,
  } = options;

  const compressedBlob = await imageCompression(file, {
    maxSizeMB,
    maxWidthOrHeight,
    useWebWorker: true,
    initialQuality,
    ...(fileType ? { fileType } : {}),
  });

  const targetType = fileType || compressedBlob.type || file.type || "image/jpeg";
  const ext = targetType === "image/png" ? "png" : targetType === "image/webp" ? "webp" : "jpg";
  const baseName = file.name.replace(/\.[^/.]+$/, "") || "image";
  const outputName = `${baseName}.${ext}`;

  return new File([compressedBlob], outputName, { type: targetType });
}
