export function formatFileSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    return new Blob([dataUrl], { type: 'application/octet-stream' });
  }
  const header = dataUrl.slice(0, commaIdx);
  const body = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/data:([^;]+)/i);
  const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
  const isBase64 = /;base64/i.test(header);

  if (!isBase64) {
    return new Blob([decodeURIComponent(body)], { type: mime });
  }

  const binary = atob(body);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function inferExtensionFromMime(mime?: string | null): string {
  if (!mime) return '';
  const map: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'application/pdf': '.pdf',
    'text/plain': '.txt',
    'text/markdown': '.md',
    'text/csv': '.csv',
    'application/json': '.json',
    'application/zip': '.zip',
    'video/webm': '.webm',
    'audio/webm': '.webm',
  };
  return map[mime.toLowerCase()] || '';
}

export function ensureFileName(rawName: string | null | undefined, url: string, mime?: string | null): string {
  const cleaned = (rawName || '').trim().replace(/[\\/:*?"<>|]+/g, '_');
  if (cleaned) {
    if (cleaned.includes('.')) return cleaned;
    const ext = inferExtensionFromMime(mime);
    return `${cleaned}${ext}`;
  }
  if (url.startsWith('data:')) {
    const mimeMatch = url.match(/^data:([^;]+)/i);
    const ext = inferExtensionFromMime(mime || mimeMatch?.[1] || null) || '.bin';
    return `attachment${ext}`;
  }
  try {
    const u = new URL(url);
    const seg = decodeURIComponent(u.pathname.split('/').pop() || '');
    if (seg && seg.includes('.')) return seg;
  } catch {
    // ignore URL parse error
  }
  return `attachment${inferExtensionFromMime(mime)}`;
}

/**
 * Safely opens any file URL (including data: URLs that modern browsers block
 * from direct top-level navigation) by converting data URLs into a Blob URL.
 */
export function openFileSafely(url: string, fileName?: string | null, mime?: string | null): boolean {
  if (!url) return false;
  try {
    if (url.startsWith('data:')) {
      const blob = dataUrlToBlob(url);
      const blobUrl = URL.createObjectURL(blob);
      const opened = window.open(blobUrl, '_blank', 'noopener,noreferrer');
      if (!opened) {
        // Fallback when popup blocker blocks new tabs: trigger download
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = ensureFileName(fileName, url, mime || blob.type);
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      return true;
    }

    const opened = window.open(url, '_blank', 'noopener,noreferrer');
    return Boolean(opened);
  } catch {
    return false;
  }
}

/**
 * Reliably downloads any file URL (data: URL, blob: URL, or remote URL) with the
 * requested filename across Chrome, Edge, Firefox, and Safari.
 */
export async function downloadFileSafely(
  url: string,
  fileName?: string | null,
  mime?: string | null
): Promise<boolean> {
  if (!url) return false;
  const safeName = ensureFileName(fileName, url, mime);
  try {
    if (url.startsWith('data:')) {
      const blob = dataUrlToBlob(url);
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = ensureFileName(fileName, url, mime || blob.type);
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 30_000);
      return true;
    }

    if (url.startsWith('blob:')) {
      const a = document.createElement('a');
      a.href = url;
      a.download = safeName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      return true;
    }

    // Remote HTTPS URL: try CORS fetch -> Blob so cross-origin download works cleanly
    try {
      const resp = await fetch(url);
      if (resp.ok) {
        const blob = await resp.blob();
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = safeName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 30_000);
        return true;
      }
    } catch {
      // Cross-origin without CORS headers: fall back to direct link
    }

    const a = document.createElement('a');
    a.href = url;
    a.download = safeName;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  } catch {
    return false;
  }
}
