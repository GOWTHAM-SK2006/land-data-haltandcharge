const MAX_DIMENSION = 1920;
const COMPRESS_THRESHOLD_BYTES = 450 * 1024; // 450 KB
const JPEG_QUALITY = 0.82;

const COMPRESSIBLE_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

async function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to decode image'));
    };
    img.src = url;
  });
}

function getScaledDimensions(
  width: number,
  height: number
): { width: number; height: number } {
  const longestSide = Math.max(width, height);
  if (longestSide <= MAX_DIMENSION) {
    return { width, height };
  }
  const scale = MAX_DIMENSION / longestSide;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Compresses large mobile camera photographs on-device before upload.
 * Falls back cleanly to the original file whenever compression is unnecessary,
 * unsupported, or does not reduce file size.
 */
export async function compressImageIfNeeded(file: File): Promise<File> {
  if (typeof window === 'undefined') return file;

  const mime = file.type.toLowerCase();
  if (!COMPRESSIBLE_TYPES.has(mime)) {
    return file;
  }

  if (file.size <= COMPRESS_THRESHOLD_BYTES) {
    return file;
  }

  try {
    let source: CanvasImageSource;
    let srcWidth: number;
    let srcHeight: number;
    let bitmap: ImageBitmap | null = null;

    if (typeof createImageBitmap === 'function') {
      try {
        bitmap = await createImageBitmap(file, {
          imageOrientation: 'from-image',
        });
        source = bitmap;
        srcWidth = bitmap.width;
        srcHeight = bitmap.height;
      } catch {
        const img = await loadImageElement(file);
        source = img;
        srcWidth = img.naturalWidth;
        srcHeight = img.naturalHeight;
      }
    } else {
      const img = await loadImageElement(file);
      source = img;
      srcWidth = img.naturalWidth;
      srcHeight = img.naturalHeight;
    }

    const { width, height } = getScaledDimensions(srcWidth, srcHeight);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      bitmap?.close();
      return file;
    }

    // Fill white background for PNGs with transparency converted to JPEG
    if (mime === 'image/png') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
    }

    ctx.drawImage(source, 0, 0, width, height);
    bitmap?.close();

    const targetMime = mime === 'image/webp' ? 'image/webp' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, targetMime, JPEG_QUALITY)
    );

    if (!blob || blob.size === 0 || blob.size >= file.size) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, '') || 'site-photo';
    const ext = targetMime === 'image/webp' ? 'webp' : 'jpg';

    return new File([blob], `${baseName}.${ext}`, {
      type: targetMime,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
