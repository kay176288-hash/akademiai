import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  type EdgeUploadFolder,
  EdgeApiError,
  MAX_EDGE_UPLOAD_BYTES,
  getEdgeCapabilities,
  uploadFileToEdgeR2,
} from './edgeApi';
import { storage } from './firebase';

function resolveEdgeFolder(storagePath: string): EdgeUploadFolder {
  const first = (storagePath || '').split('/')[0]?.trim().toLowerCase() || '';
  const valid: EdgeUploadFolder[] = [
    'library',
    'rooms',
    'avatars',
    'banners',
    'projects',
    'blogs',
    'community',
    'chat',
    'studio',
    'general',
  ];
  return (valid.includes(first as EdgeUploadFolder) ? first : 'general') as EdgeUploadFolder;
}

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
 * Cloud-first image upload:
 * 1) If Cloudflare R2 is active on `akademiai-api`, uploads high-resolution WebP/JPEG (<=1400px, $0 egress).
 * 2) Otherwise attempts Firebase Storage upload (4.5s timeout).
 * 3) Automatically falls back to storing compressed DataURL directly in Firestore on Spark tier.
 */
export async function uploadSparkSafeImage(
  file: File,
  storagePath: string
): Promise<{ url: string; viaStorage: boolean }> {
  const caps = await getEdgeCapabilities();
  if (caps?.storage) {
    try {
      const hd = await compressImageClientSide(file, 1600, 900_000);
      const ext = hd.mimeType === 'image/webp' ? '.webp' : '.jpg';
      const baseName = (file.name || 'image').replace(/\.[^.]+$/, '') + ext;
      const uploaded = await uploadFileToEdgeR2(
        hd.blob,
        resolveEdgeFolder(storagePath),
        baseName,
        hd.mimeType
      );
      return { url: uploaded.url, viaStorage: true };
    } catch (err) {
      if (
        err instanceof EdgeApiError &&
        (err.code === 'STORAGE_QUOTA_EXCEEDED' || err.code === 'FILE_TOO_LARGE_FOR_PLAN')
      ) {
        throw err;
      }
      // Fall through cleanly to Spark-safe path on transient network errors
    }
  }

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
 * Cloud-first PDF / resource file upload for Student Library and Rooms:
 * 1) Uploads directly to Cloudflare Edge Cloud (KV active now, R2 automatically when enabled)
 *    with strict per-tier limits (5 MB Free / 15 MB Plus / 25 MB Pro).
 * 2) Falls back to Spark-safe DataURL only if cloud storage is offline or unconfigured.
 */
export async function uploadSparkSafeLibraryFile(
  file: File,
  storagePath: string
): Promise<{ url: string; viaStorage: boolean }> {
  if (file.type.startsWith('image/')) {
    return uploadSparkSafeImage(file, storagePath);
  }

  const caps = await getEdgeCapabilities();
  if (caps?.storage) {
    if (file.size > MAX_EDGE_UPLOAD_BYTES) {
      throw new EdgeApiError(
        'Files up to 25 MB are supported for direct cloud upload. For larger files, paste a Smart Link.',
        413,
        'FILE_TOO_LARGE_FOR_PLAN',
        { maxFileBytes: MAX_EDGE_UPLOAD_BYTES, upgradeRequired: false }
      );
    }
    try {
      const uploaded = await uploadFileToEdgeR2(
        file,
        resolveEdgeFolder(storagePath),
        file.name || 'document.pdf',
        file.type || 'application/pdf'
      );
      return { url: uploaded.url, viaStorage: true };
    } catch (err) {
      if (err instanceof EdgeApiError && err.code !== 'STORAGE_UNBOUND') {
        throw err;
      }
    }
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

  if (/\.(png|jpg|jpeg|webp|gif|avif)(\?|$)/i.test(trimmed)) {
    return { kind: 'image', embedUrl: trimmed, providerLabel: 'Image' };
  }

  if (/\.pdf(\?|$)/i.test(trimmed)) {
    return { kind: 'iframe', embedUrl: trimmed, providerLabel: 'PDF Document' };
  }

  return { kind: 'external', embedUrl: trimmed, providerLabel: 'External Web Resource' };
}
