import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';

/**
 * Resize and compress any image client-side (max 900px, WebP/JPEG < 180KB).
 */
export async function compressImageClientSide(
  file: File,
  maxDim = 900,
  maxBytes = 175_000
): Promise<{ blob: Blob; dataUrl: string; mimeType: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = objectUrl;
    });

    let { width, height } = img;
    if (width > maxDim || height > maxDim) {
      const ratio = Math.min(maxDim / width, maxDim / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.drawImage(img, 0, 0, width, height);

    const mimeCandidates = ['image/webp', 'image/jpeg'];
    let chosenMime = 'image/jpeg';
    let dataUrl = '';

    for (const mime of mimeCandidates) {
      let quality = 0.82;
      while (quality >= 0.35) {
        const candidate = canvas.toDataURL(mime, quality);
        if (candidate.startsWith(`data:${mime}`)) {
          const byteEstimate = Math.round((candidate.length * 3) / 4);
          chosenMime = mime;
          dataUrl = candidate;
          if (byteEstimate <= maxBytes) {
            break;
          }
        }
        quality -= 0.12;
      }
      if (dataUrl && Math.round((dataUrl.length * 3) / 4) <= maxBytes) break;
    }

    if (!dataUrl) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.65);
      chosenMime = 'image/jpeg';
    }

    const res = await fetch(dataUrl);
    const blob = await res.blob();
    return { blob, dataUrl, mimeType: chosenMime };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('Storage upload timed out')), ms);
    promise
      .then((val) => {
        window.clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        window.clearTimeout(timer);
        reject(err);
      });
  });
}

/**
 * Spark-plan safe image upload:
 * 1) Compresses client-side (<=900px, <180KB).
 * 2) Attempts Firebase Storage upload (4.5s timeout).
 * 3) Automatically falls back to storing compressed DataURL directly in Firestore on Spark tier.
 */
export async function uploadSparkSafeImage(
  file: File,
  storagePath: string
): Promise<{ url: string; viaStorage: boolean }> {
  const { blob, dataUrl, mimeType } = await compressImageClientSide(file);
  try {
    const storageRef = ref(storage, storagePath);
    await withTimeout(uploadBytes(storageRef, blob, { contentType: mimeType }), 4500);
    const downloadUrl = await withTimeout(getDownloadURL(storageRef), 3500);
    return { url: downloadUrl, viaStorage: true };
  } catch {
    return { url: dataUrl, viaStorage: false };
  }
}

/**
 * Spark-plan safe PDF / resource file upload for Student Library.
 * Tries Firebase Storage first; falls back to DataURL if small (< 450KB), else guides user to Smart Link.
 */
export async function uploadSparkSafeLibraryFile(
  file: File,
  storagePath: string
): Promise<{ url: string; viaStorage: boolean }> {
  if (file.type.startsWith('image/')) {
    return uploadSparkSafeImage(file, storagePath);
  }

  try {
    const storageRef = ref(storage, storagePath);
    await withTimeout(uploadBytes(storageRef, file, { contentType: file.type || 'application/pdf' }), 6000);
    const downloadUrl = await withTimeout(getDownloadURL(storageRef), 4000);
    return { url: downloadUrl, viaStorage: true };
  } catch {
    if (file.size <= 450_000) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file.'));
        reader.readAsDataURL(file);
      });
      return { url: dataUrl, viaStorage: false };
    }
    throw new Error(
      'For PDF files over 450KB, paste a Google Drive, arXiv, or web PDF link instead—it embeds natively inside the reader!'
    );
  }
}

/**
 * Converts Google Drive, YouTube, and arXiv URLs into clean embeddable preview URLs for the In-App Reader.
 */
export function resolveEmbedInfo(rawUrl: string | null): {
  kind: 'iframe' | 'image' | 'external';
  embedUrl: string;
  providerLabel: string;
} | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('data:image/')) {
    return { kind: 'image', embedUrl: trimmed, providerLabel: 'Uploaded Image' };
  }
  if (trimmed.startsWith('data:application/pdf')) {
    return { kind: 'iframe', embedUrl: trimmed, providerLabel: 'PDF Document' };
  }

  // Google Drive file link -> /preview embed
  const gdriveMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (gdriveMatch) {
    return {
      kind: 'iframe',
      embedUrl: `https://drive.google.com/file/d/${gdriveMatch[1]}/preview`,
      providerLabel: 'Google Drive Preview',
    };
  }

  // YouTube link -> embed
  const ytMatch = trimmed.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/
  );
  if (ytMatch) {
    return {
      kind: 'iframe',
      embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}`,
      providerLabel: 'YouTube Video',
    };
  }

  // arXiv abstract -> PDF embed
  const arxivMatch = trimmed.match(/arxiv\.org\/(?:abs|pdf)\/([0-9]+\.[0-9]+(?:v\d+)?)/);
  if (arxivMatch) {
    return {
      kind: 'iframe',
      embedUrl: `https://arxiv.org/pdf/${arxivMatch[1]}.pdf`,
      providerLabel: 'arXiv PDF',
    };
  }

  if (/\.(png|jpg|jpeg|webp|gif)(\?|$)/i.test(trimmed)) {
    return { kind: 'image', embedUrl: trimmed, providerLabel: 'Image' };
  }

  if (/\.pdf(\?|$)/i.test(trimmed)) {
    return { kind: 'iframe', embedUrl: trimmed, providerLabel: 'Direct PDF' };
  }

  return { kind: 'external', embedUrl: trimmed, providerLabel: 'External Web Resource' };
}
