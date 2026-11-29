import { invokeTextTask } from '../services/aiEngine';
import { compressImageClientSide } from '../services/mediaService';
import type { AISettings } from '../types';

export interface ExtractedStudyMaterial {
  title: string;
  text: string;
  kind: 'text' | 'docx' | 'pptx' | 'pdf' | 'image';
  imagePreviewDataUrl?: string;
  rawMediaPart?: { mimeType: string; data: string };
}

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'csv',
  'tsv',
  'json',
  'xml',
  'yaml',
  'yml',
  'html',
  'htm',
  'css',
  'js',
  'jsx',
  'ts',
  'tsx',
  'py',
  'java',
  'c',
  'cpp',
  'h',
  'hpp',
  'cs',
  'go',
  'rs',
  'rb',
  'php',
  'sql',
  'sh',
  'tex',
  'rtf',
  'log',
]);

function fileExtension(name: string): string {
  const parts = name.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Lightweight zero-dependency browser ZIP entry reader using Web Streams DecompressionStream.
 * Used for extracting readable XML text from .docx and .pptx files client-side.
 */
async function readZipEntries(buffer: ArrayBuffer): Promise<Map<string, string>> {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const results = new Map<string, string>();

  // Find End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) return results;

  const cdEntries = view.getUint16(eocdOffset + 10, true);
  let cdOffset = view.getUint32(eocdOffset + 16, true);

  for (let idx = 0; idx < cdEntries && cdOffset + 46 <= bytes.length; idx++) {
    if (view.getUint32(cdOffset, true) !== 0x02014b50) break;
    const compression = view.getUint16(cdOffset + 10, true);
    const compSize = view.getUint32(cdOffset + 20, true);
    const nameLen = view.getUint16(cdOffset + 28, true);
    const extraLen = view.getUint16(cdOffset + 30, true);
    const commentLen = view.getUint16(cdOffset + 32, true);
    const localHeaderOffset = view.getUint32(cdOffset + 42, true);

    const name = decoder.decode(bytes.subarray(cdOffset + 46, cdOffset + 46 + nameLen));
    cdOffset += 46 + nameLen + extraLen + commentLen;

    const wanted =
      name === 'word/document.xml' ||
      /^ppt\/slides\/slide\d+\.xml$/i.test(name) ||
      /^xl\/sharedStrings\.xml$/i.test(name);
    if (!wanted) continue;

    if (localHeaderOffset + 30 > bytes.length) continue;
    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const compData = bytes.subarray(dataStart, dataStart + compSize);

    if (compression === 0) {
      results.set(name, decoder.decode(compData));
    } else if (compression === 8 && typeof DecompressionStream !== 'undefined') {
      try {
        const ds = new DecompressionStream('deflate-raw');
        const writer = ds.writable.getWriter();
        void writer.write(compData);
        void writer.close();
        const outBuf = await new Response(ds.readable).arrayBuffer();
        results.set(name, decoder.decode(outBuf));
      } catch {
        // skip corrupted entry
      }
    }
  }
  return results;
}

function xmlToPlainText(xml: string): string {
  return xml
    .replace(/<\/w:p>/gi, '\n')
    .replace(/<\/a:p>/gi, '\n')
    .replace(/<w:tab\/>/gi, ' ')
    .replace(/<w:br[^>]*\/>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Extracts study-ready text & optional multimodal media from ANY uploaded file:
 * - Plain text / Markdown / CSV / JSON / Code files
 * - Microsoft Word (.docx), PowerPoint (.pptx), Excel (.xlsx) via native ZIP XML decompression
 * - PDF documents (via Gemini native PDF reader)
 * - Images / Screenshots / Whiteboard photos (via high-clarity compression + optional Gemini Vision extraction)
 */
export async function extractStudyMaterialFromFile(
  file: File,
  opts: {
    aiSettings?: AISettings;
    extractTextWithAi?: boolean;
    onCircuitTrip?: (until: number) => void;
    maxChars?: number;
  } = {}
): Promise<ExtractedStudyMaterial> {
  const maxChars = opts.maxChars ?? 8000;
  const ext = fileExtension(file.name);
  const mime = (file.type || '').toLowerCase();

  // 1) Images (PNG, JPG, WebP, GIF, etc.)
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext)) {
    const compressed = await compressImageClientSide(file, 1800, 900_000);
    const base64 = compressed.dataUrl.includes(',')
      ? compressed.dataUrl.split(',')[1]
      : compressed.dataUrl;

    let extractedText = '';
    if (opts.extractTextWithAi && opts.aiSettings) {
      const res = await invokeTextTask({
        profile: 'vision',
        settings: opts.aiSettings,
        systemInstruction:
          'You transcribe and summarize study diagrams, lecture slides, handwritten notes, or textbook pages accurately into structured Markdown.',
        prompt:
          'Extract all legible text, formulas, definitions, diagrams, and key study takeaways from this image cleanly in Markdown.',
        mediaPart: { mimeType: compressed.mimeType, data: base64 },
        onCircuitTrip: opts.onCircuitTrip,
      });
      extractedText = res.data.slice(0, maxChars);
    }

    return {
      title: file.name,
      text: extractedText || `[Attached image: ${file.name}]`,
      kind: 'image',
      imagePreviewDataUrl: compressed.dataUrl,
      rawMediaPart: { mimeType: compressed.mimeType, data: base64 },
    };
  }

  // 2) PDFs (.pdf)
  if (mime === 'application/pdf' || ext === 'pdf') {
    if (file.size > 8 * 1024 * 1024) {
      throw new Error('PDF is larger than 8 MB. Please upload a smaller PDF or paste key excerpts.');
    }
    const buf = await file.arrayBuffer();
    const base64 = arrayBufferToBase64(buf);
    let extractedText = '';

    if (opts.extractTextWithAi && opts.aiSettings) {
      const res = await invokeTextTask({
        profile: 'vision',
        settings: opts.aiSettings,
        systemInstruction:
          'You extract structured study notes, key definitions, formulas, and facts from uploaded PDF lecture slides and readings.',
        prompt: `Read this attached PDF ("${file.name}") thoroughly and output clean, structured Markdown study notes preserving all headings, key definitions, formulas, dates, and important facts.`,
        mediaPart: { mimeType: 'application/pdf', data: base64 },
        onCircuitTrip: opts.onCircuitTrip,
      });
      extractedText = res.data.slice(0, maxChars);
    }

    return {
      title: file.name,
      text: extractedText || `[Attached PDF: ${file.name}]`,
      kind: 'pdf',
      rawMediaPart: { mimeType: 'application/pdf', data: base64 },
    };
  }

  // 3) Word (.docx), PowerPoint (.pptx), Excel (.xlsx)
  if (['docx', 'pptx', 'xlsx'].includes(ext)) {
    const buf = await file.arrayBuffer();
    const entries = await readZipEntries(buf);
    if (ext === 'docx') {
      const docXml = entries.get('word/document.xml');
      if (docXml) {
        const text = xmlToPlainText(docXml).slice(0, maxChars);
        if (text) return { title: file.name, text, kind: 'docx' };
      }
    } else if (ext === 'pptx') {
      const slideNames = Array.from(entries.keys())
        .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
        .sort((a, b) => {
          const na = Number(a.match(/slide(\d+)/i)?.[1] || 0);
          const nb = Number(b.match(/slide(\d+)/i)?.[1] || 0);
          return na - nb;
        });
      const combined = slideNames
        .map((name, i) => {
          const txt = xmlToPlainText(entries.get(name) || '');
          return txt ? `### Slide ${i + 1}\n${txt}` : '';
        })
        .filter(Boolean)
        .join('\n\n')
        .slice(0, maxChars);
      if (combined) return { title: file.name, text: combined, kind: 'pptx' };
    } else if (ext === 'xlsx') {
      const shared = entries.get('xl/sharedStrings.xml');
      if (shared) {
        const text = xmlToPlainText(shared).slice(0, maxChars);
        if (text) return { title: file.name, text, kind: 'text' };
      }
    }
    throw new Error(`Could not extract text from ${file.name}. Try saving as .pdf, .docx, or .txt.`);
  }

  // 4) Plain text / Markdown / CSV / JSON / Code / Fallback text
  if (mime.startsWith('text/') || TEXT_EXTENSIONS.has(ext) || !mime) {
    const text = (await file.text()).trim();
    if (!text) {
      throw new Error(`"${file.name}" appears to be empty.`);
    }
    return {
      title: file.name,
      text: text.slice(0, maxChars),
      kind: 'text',
    };
  }

  // Last-resort UTF-8 attempt for other document formats
  const fallbackText = (await file.text()).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').trim();
  if (fallbackText.length >= 20) {
    return { title: file.name, text: fallbackText.slice(0, maxChars), kind: 'text' };
  }

  throw new Error(
    `Unsupported file format (${file.name}). Supported: PDF, DOCX, PPTX, images, TXT, MD, CSV, JSON, and code files.`
  );
}

/**
 * Extracts readable study text from a saved Library item (including uploaded PDFs and
 * images stored as data URLs or accessible file URLs) so Studio AI reads the real document.
 */
export async function extractStudyTextFromLibraryItem(
  item: {
    title: string;
    description?: string;
    contentMarkdown?: string | null;
    fileUrl?: string | null;
    resourceType?: string;
    clips?: Array<{ quote?: string; note?: string; pageRef?: string }>;
  },
  opts: {
    aiSettings?: AISettings;
    onCircuitTrip?: (until: number) => void;
    maxChars?: number;
  } = {}
): Promise<string> {
  const maxChars = opts.maxChars ?? 6000;
  const clipText = (item.clips || [])
    .map((c) => [c.pageRef ? `(${c.pageRef})` : '', c.quote, c.note].filter(Boolean).join(' '))
    .filter(Boolean)
    .join('\n');

  if (item.contentMarkdown && item.contentMarkdown.trim().length > 20) {
    return [item.contentMarkdown.trim(), clipText ? `\n\nSaved Highlights:\n${clipText}` : '']
      .join('')
      .slice(0, maxChars);
  }

  const url = (item.fileUrl || '').trim();
  if (url && opts.aiSettings) {
    try {
      // Data URL (base64 PDF or image saved in Library)
      if (url.startsWith('data:')) {
        const commaIdx = url.indexOf(',');
        const header = commaIdx > 0 ? url.slice(5, commaIdx) : '';
        const mime = header.split(';')[0].toLowerCase() || 'application/octet-stream';
        const base64 = commaIdx > 0 ? url.slice(commaIdx + 1) : '';

        if (base64 && (mime === 'application/pdf' || mime.startsWith('image/'))) {
          const isPdf = mime === 'application/pdf';
          const res = await invokeTextTask({
            profile: 'vision',
            settings: opts.aiSettings,
            systemInstruction:
              'You extract structured study notes, headings, definitions, formulas, and key facts accurately from uploaded student documents.',
            prompt: isPdf
              ? `Read this attached PDF ("${item.title}") thoroughly and extract clean, structured Markdown study notes preserving all headings, key definitions, formulas, and important facts.`
              : `Transcribe all legible text, formulas, diagrams, and key study concepts from this image ("${item.title}") into clean Markdown.`,
            mediaPart: { mimeType: mime, data: base64 },
            onCircuitTrip: opts.onCircuitTrip,
          });
          const body = res.data.trim();
          if (body.length > 20) {
            return [body, clipText ? `\n\nSaved Highlights:\n${clipText}` : '']
              .join('')
              .slice(0, maxChars);
          }
        }
      } else if (/^https?:\/\//i.test(url)) {
        // Attempt CORS-allowed fetch for PDFs, images, or plain text files
        const resp = await fetch(url);
        if (resp.ok) {
          const ct = (resp.headers.get('content-type') || '').toLowerCase();
          if (ct.includes('pdf') || ct.startsWith('image/') || ct.includes('text/')) {
            const blob = await resp.blob();
            const ext = ct.includes('pdf') ? '.pdf' : ct.startsWith('image/') ? '.png' : '.txt';
            const fname = item.title.includes('.') ? item.title : `${item.title}${ext}`;
            const file = new File([blob], fname, { type: blob.type || ct });
            const extracted = await extractStudyMaterialFromFile(file, {
              aiSettings: opts.aiSettings,
              extractTextWithAi: true,
              onCircuitTrip: opts.onCircuitTrip,
              maxChars,
            });
            if (extracted.text && !extracted.text.startsWith('[Attached ')) {
              return [extracted.text, clipText ? `\n\nSaved Highlights:\n${clipText}` : '']
                .join('')
                .slice(0, maxChars);
            }
          }
        }
      }
    } catch {
      // Fall back to description/clips gracefully
    }
  }

  return [item.description?.trim(), clipText ? `Saved Highlights:\n${clipText}` : '', item.title]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, maxChars);
}
