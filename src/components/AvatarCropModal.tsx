import {
  Check,
  ImagePlus,
  Loader2,
  Maximize2,
  Minimize2,
  Move,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface AvatarCropModalProps {
  imageSrc: string;
  onCancel: () => void;
  onConfirm: (croppedFile: File) => Promise<void>;
  onPickNewFile?: (file: File) => void;
}

const VIEWPORT = 280;
const OUTPUT_SIZE = 512;

export function AvatarCropModal({
  imageSrc,
  onCancel,
  onConfirm,
  onPickNewFile,
}: AvatarCropModalProps) {
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const dragStartRef = useRef<{ ptrX: number; ptrY: number; startX: number; startY: number } | null>(
    null
  );
  const imgRef = useRef<HTMLImageElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Reset framing whenever the source image changes
  useEffect(() => {
    setNaturalSize(null);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setLoadError(null);
  }, [imageSrc]);

  const baseScale = naturalSize
    ? Math.max(VIEWPORT / naturalSize.w, VIEWPORT / naturalSize.h)
    : 1;

  const fitScaleRatio = naturalSize
    ? Math.min(VIEWPORT / naturalSize.w, VIEWPORT / naturalSize.h) / baseScale
    : 1;

  const minZoom = Math.min(0.6, Math.max(0.35, Number(fitScaleRatio.toFixed(2))));
  const maxZoom = 3.5;

  const renderedW = naturalSize ? naturalSize.w * baseScale * zoom : VIEWPORT;
  const renderedH = naturalSize ? naturalSize.h * baseScale * zoom : VIEWPORT;

  const clampOffset = (nextX: number, nextY: number, z: number) => {
    if (!naturalSize) return { x: nextX, y: nextY };
    const w = naturalSize.w * baseScale * z;
    const h = naturalSize.h * baseScale * z;
    // Allow moving freely while keeping the photo anchored inside the viewport frame
    const maxOffsetX = Math.max(Math.abs(w - VIEWPORT) / 2, VIEWPORT * 0.35);
    const maxOffsetY = Math.max(Math.abs(h - VIEWPORT) / 2, VIEWPORT * 0.35);
    return {
      x: Math.max(-maxOffsetX, Math.min(maxOffsetX, nextX)),
      y: Math.max(-maxOffsetY, Math.min(maxOffsetY, nextY)),
    };
  };

  const drawX = (VIEWPORT - renderedW) / 2 + offset.x;
  const drawY = (VIEWPORT - renderedH) / 2 + offset.y;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      ptrX: e.clientX,
      ptrY: e.clientY,
      startX: offset.x,
      startY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.ptrX;
    const dy = e.clientY - dragStartRef.current.ptrY;
    setOffset(clampOffset(dragStartRef.current.startX + dx, dragStartRef.current.startY + dy, zoom));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }
      setDragging(false);
      dragStartRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const step = e.deltaY > 0 ? -0.08 : 0.08;
    const nextZoom = Math.max(minZoom, Math.min(maxZoom, Number((zoom + step).toFixed(2))));
    setZoom(nextZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, nextZoom));
  };

  const applyZoom = (nextZoom: number) => {
    const clamped = Math.max(minZoom, Math.min(maxZoom, nextZoom));
    setZoom(clamped);
    setOffset((prev) => clampOffset(prev.x, prev.y, clamped));
  };

  const handleSave = async () => {
    const imgEl = imgRef.current;
    if (!imgEl || !naturalSize) return;
    setSaving(true);
    setLoadError(null);

    try {
      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable in this browser.');

      // Clean neutral backdrop if the user zoomed out to show the whole photo
      ctx.fillStyle = '#F4F4F2';
      ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);

      const scaleRatio = OUTPUT_SIZE / VIEWPORT;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        imgEl,
        drawX * scaleRatio,
        drawY * scaleRatio,
        renderedW * scaleRatio,
        renderedH * scaleRatio
      );

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.92)
      );

      if (!blob) {
        throw new Error('Could not export cropped photo. Try uploading a local image file.');
      }

      const file = new File([blob], `avatar_${Date.now()}.jpg`, { type: 'image/jpeg' });
      await onConfirm(file);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'This image cannot be re-cropped directly. Please choose a local photo instead.'
      );
    } finally {
      setSaving(false);
    }
  };

  const isRemoteHttp = imageSrc.startsWith('http://') || imageSrc.startsWith('https://');

  // Preview scale factor for live mini-avatars (48px circle + 56px rounded-square)
  const miniPreviewRatio = 56 / VIEWPORT;

  return (
    <div
      className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[3px]"
      onClick={() => !saving && onCancel()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="axiom-panel w-full max-w-md overflow-hidden p-5 sm:p-6"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-[17px] font-bold tracking-tight text-primary">
              Position & Frame Photo
            </h2>
            <p className="mt-0.5 text-[12.5px] text-secondary">
              Drag freely to align your photo, and scroll or slide to zoom.
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="rounded-lg p-1.5 text-secondary hover:bg-elevated hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Interactive Framing Stage */}
        <div className="mt-4 flex flex-col items-center">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            style={{ width: VIEWPORT, height: VIEWPORT }}
            className={`relative touch-none select-none overflow-hidden rounded-2xl border-2 border-strong bg-[#F4F4F2] shadow-inner dark:bg-[#1E1E21] ${
              dragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            <img
              ref={imgRef}
              src={imageSrc}
              alt="Crop preview"
              draggable={false}
              crossOrigin={isRemoteHttp ? 'anonymous' : undefined}
              onLoad={(e) => {
                const el = e.currentTarget;
                if (el.naturalWidth > 0 && el.naturalHeight > 0) {
                  setNaturalSize({ w: el.naturalWidth, h: el.naturalHeight });
                  setLoadError(null);
                }
              }}
              onError={() => {
                setLoadError('Could not load this image. Choose a different photo from your device.');
              }}
              style={{
                position: 'absolute',
                left: drawX,
                top: drawY,
                width: renderedW,
                height: renderedH,
                maxWidth: 'none',
                pointerEvents: 'none',
                userSelect: 'none',
              }}
            />

            {/* Subtle alignment guides */}
            <div className="pointer-events-none absolute inset-0">
              {/* Rule of thirds faint lines */}
              <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/25" />
              <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/25" />
              <div className="absolute top-1/3 left-0 right-0 h-px bg-white/25" />
              <div className="absolute top-2/3 left-0 right-0 h-px bg-white/25" />
              {/* Circular safe-zone ring (for sidebar/chat circular avatars) */}
              <div className="absolute inset-2 rounded-full border border-dashed border-white/55 shadow-[0_0_0_1px_rgba(0,0,0,0.12)]" />
            </div>

            {!naturalSize && !loadError && (
              <div className="absolute inset-0 flex items-center justify-center bg-canvas/70">
                <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-cobalt)]" />
              </div>
            )}

            <div className="pointer-events-none absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/55 px-2.5 py-0.5 text-[10.5px] font-medium text-white backdrop-blur-xs">
              <Move className="h-3 w-3" />
              <span>Drag to position</span>
            </div>
          </div>

          {/* Live Dual Preview (Profile Card + Circular Avatar) */}
          {naturalSize && (
            <div className="mt-3.5 flex items-center gap-4">
              <div className="flex items-center gap-2">
                <div
                  style={{ width: 56, height: 56 }}
                  className="relative overflow-hidden rounded-xl border border-strong bg-[#F4F4F2] dark:bg-[#1E1E21]"
                >
                  <img
                    src={imageSrc}
                    alt=""
                    style={{
                      position: 'absolute',
                      left: drawX * miniPreviewRatio,
                      top: drawY * miniPreviewRatio,
                      width: renderedW * miniPreviewRatio,
                      height: renderedH * miniPreviewRatio,
                      maxWidth: 'none',
                    }}
                  />
                </div>
                <span className="text-[11px] font-medium text-muted">Profile</span>
              </div>

              <div className="flex items-center gap-2">
                <div
                  style={{ width: 44, height: 44 }}
                  className="relative overflow-hidden rounded-full border border-strong bg-[#F4F4F2] dark:bg-[#1E1E21]"
                >
                  <img
                    src={imageSrc}
                    alt=""
                    style={{
                      position: 'absolute',
                      left: drawX * (44 / VIEWPORT),
                      top: drawY * (44 / VIEWPORT),
                      width: renderedW * (44 / VIEWPORT),
                      height: renderedH * (44 / VIEWPORT),
                      maxWidth: 'none',
                    }}
                  />
                </div>
                <span className="text-[11px] font-medium text-muted">Circle</span>
              </div>
            </div>
          )}
        </div>

        {/* Zoom Slider & Quick Framing Presets */}
        <div className="mt-4 space-y-2.5 rounded-xl border border-subtle bg-canvas p-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => applyZoom(zoom - 0.15)}
              className="rounded-md p-1 text-secondary hover:bg-elevated hover:text-primary"
              title="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <input
              type="range"
              min={minZoom}
              max={maxZoom}
              step={0.02}
              value={zoom}
              onChange={(e) => applyZoom(Number(e.target.value))}
              className="h-1.5 flex-1 cursor-pointer accent-[var(--accent-cobalt)]"
              aria-label="Zoom level"
            />
            <button
              type="button"
              onClick={() => applyZoom(zoom + 0.15)}
              className="rounded-md p-1 text-secondary hover:bg-elevated hover:text-primary"
              title="Zoom in"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <span className="w-11 text-right font-mono text-[11px] font-semibold text-secondary">
              {Math.round(zoom * 100)}%
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setZoom(Number(fitScaleRatio.toFixed(2)));
                  setOffset({ x: 0, y: 0 });
                }}
                className="flex items-center gap-1 rounded-lg border border-subtle bg-surface px-2.5 py-1 text-[11px] font-semibold text-secondary hover:border-strong hover:text-primary"
              >
                <Minimize2 className="h-3 w-3" />
                <span>Fit All</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }}
                className="flex items-center gap-1 rounded-lg border border-subtle bg-surface px-2.5 py-1 text-[11px] font-semibold text-secondary hover:border-strong hover:text-primary"
              >
                <Maximize2 className="h-3 w-3" />
                <span>Fill Frame</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }}
                className="flex items-center gap-1 rounded-lg border border-subtle bg-surface px-2 py-1 text-[11px] font-semibold text-secondary hover:border-strong hover:text-primary"
                title="Reset position"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            </div>

            {onPickNewFile && (
              <>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1 rounded-lg border border-subtle bg-surface px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-cobalt)] hover:border-[var(--accent-cobalt)]"
                >
                  <ImagePlus className="h-3 w-3" />
                  <span>Change Photo</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onPickNewFile(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </>
            )}
          </div>
        </div>

        {loadError && (
          <div className="mt-3 rounded-lg border border-[var(--accent-rose)]/30 bg-[var(--accent-rose-soft)] px-3 py-2 text-[12px] text-[var(--accent-rose)]">
            {loadError}
          </div>
        )}

        {/* Footer Actions */}
        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="rounded-lg border border-subtle px-3.5 py-2 text-[12.5px] font-semibold text-secondary hover:bg-elevated hover:text-primary"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || !naturalSize}
            onClick={() => void handleSave()}
            className="flex items-center gap-1.5 rounded-lg bg-[var(--accent-cobalt)] px-4 py-2 text-[12.5px] font-semibold text-white hover:opacity-95 disabled:opacity-45"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            <span>{saving ? 'Saving...' : 'Save Photo'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
