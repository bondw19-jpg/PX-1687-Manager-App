import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X, ZoomIn, ZoomOut, Download, RotateCcw,
  ChevronLeft, ChevronRight, Image, File, FileText,
  FileImage, FileType, FileBadge,
} from 'lucide-react';
import {
  MIN_SCALE, MAX_SCALE, DOUBLE_TAP_SCALE,
  clamp, clampPan, fitContain, touchDistance, touchMidpoint, zoomAroundPoint,
} from '../lib/photoViewerMath';

function fileIcon(type) {
  if (!type) return <File size={18} className="text-gray-400" />;
  if (type.startsWith('image/')) return <FileImage size={18} className="text-blue-500" />;
  if (type === 'application/pdf') return <FileType size={18} className="text-red-500" />;
  if (type.includes('word')) return <FileText size={18} className="text-blue-600" />;
  if (type.includes('excel') || type.includes('sheet')) return <FileBadge size={18} className="text-green-600" />;
  return <File size={18} className="text-gray-400" />;
}

function attachmentSrc(att) {
  return att?.storageUrl || att?.dataUrl || null;
}

function lockPageScroll() {
  const body = document.body;
  const html = document.documentElement;
  const prev = {
    bodyOverflow: body.style.overflow,
    htmlOverflow: html.style.overflow,
    bodyTouch: body.style.touchAction,
  };
  body.style.overflow = 'hidden';
  html.style.overflow = 'hidden';
  body.style.touchAction = 'none';
  return () => {
    body.style.overflow = prev.bodyOverflow;
    html.style.overflow = prev.htmlOverflow;
    body.style.touchAction = prev.bodyTouch;
  };
}

/**
 * Full-screen note attachment viewer.
 * Pinch / pan / wheel update a GPU transform on every animation frame
 * so zoom stays smooth on phones.
 */
export default function NotePhotoViewer({ attachments, startIndex = 0, onClose }) {
  const [idx, setIdx] = useState(startIndex);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const stageRef = useRef(null);
  const imgRef = useRef(null);
  const zoomLabelRef = useRef(null);
  const viewRef = useRef({ scale: 1, x: 0, y: 0 });
  const fittedRef = useRef({ width: 0, height: 0 });
  const rafRef = useRef(0);
  const gestureRef = useRef(null);
  const lastTapRef = useRef({ t: 0, x: 0, y: 0 });
  const tapTimerRef = useRef(0);
  const pointersRef = useRef(new Map());
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const current = attachments[idx];
  const isImage = current?.type?.startsWith('image/');
  const total = attachments.length;
  const currentSrc = attachmentSrc(current);

  const applyTransform = useCallback((animateSwipeY = 0) => {
    const img = imgRef.current;
    if (!img) return;
    const { scale, x, y } = viewRef.current;
    img.style.transform = `translate3d(${x}px, ${y + animateSwipeY}px, 0) scale(${scale})`;
    if (zoomLabelRef.current) {
      zoomLabelRef.current.textContent = `${Math.round(scale * 100)}%`;
    }
  }, []);

  const scheduleApply = useCallback((swipeY = 0) => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      applyTransform(swipeY);
    });
  }, [applyTransform]);

  const measureFitted = useCallback(() => {
    const stage = stageRef.current;
    const img = imgRef.current;
    if (!stage || !img) return;
    const fitted = fitContain(
      img.naturalWidth,
      img.naturalHeight,
      stage.clientWidth,
      stage.clientHeight,
    );
    fittedRef.current = fitted;
    img.style.width = `${fitted.width}px`;
    img.style.height = `${fitted.height}px`;
  }, []);

  const setView = useCallback((next, { clampToStage = true, swipeY = 0 } = {}) => {
    const stage = stageRef.current;
    const fitted = fittedRef.current;
    viewRef.current = clampToStage && stage
      ? clampPan(next, stage.clientWidth, stage.clientHeight, fitted.width, fitted.height)
      : next;
    scheduleApply(swipeY);
  }, [scheduleApply]);

  const resetView = useCallback((animate = false) => {
    viewRef.current = { scale: 1, x: 0, y: 0 };
    const img = imgRef.current;
    if (img) img.style.transition = animate ? 'transform 0.2s ease-out' : 'none';
    applyTransform(0);
    if (img && animate) {
      window.setTimeout(() => { if (imgRef.current) imgRef.current.style.transition = 'none'; }, 220);
    }
  }, [applyTransform]);

  const goTo = useCallback((nextIdx) => {
    setIdx(nextIdx);
    setLoaded(false);
    setLoadError(false);
    viewRef.current = { scale: 1, x: 0, y: 0 };
  }, []);

  const prev = useCallback(() => goTo((idx - 1 + total) % total), [goTo, idx, total]);
  const next = useCallback(() => goTo((idx + 1) % total), [goTo, idx, total]);

  const zoomByButton = (delta) => {
    const stage = stageRef.current;
    if (!stage) return;
    const nextScale = clamp(viewRef.current.scale + delta, MIN_SCALE, MAX_SCALE);
    const img = imgRef.current;
    if (img) img.style.transition = 'transform 0.18s ease-out';
    setView(zoomAroundPoint(viewRef.current, nextScale, 0, 0));
    window.setTimeout(() => { if (imgRef.current) imgRef.current.style.transition = 'none'; }, 200);
  };

  const handleDownload = () => {
    if (!currentSrc) return;
    const a = document.createElement('a');
    a.href = currentSrc;
    a.download = current.name || 'attachment';
    a.click();
  };

  // Lock background scroll while the viewer is open.
  useEffect(() => lockPageScroll(), []);

  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (tapTimerRef.current) window.clearTimeout(tapTimerRef.current);
  }, []);

  // Keyboard: close, gallery, zoom.
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape') closeRef.current();
      if (e.key === 'ArrowLeft' && total > 1) prev();
      if (e.key === 'ArrowRight' && total > 1) next();
      if (e.key === '+' || e.key === '=') zoomByButton(0.25);
      if (e.key === '-') zoomByButton(-0.25);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [prev, next, total]);

  // Recalc fitted size after rotate / resize, then keep pan in bounds.
  useEffect(() => {
    const onResize = () => {
      measureFitted();
      setView(viewRef.current);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, [measureFitted, setView]);

  // Native listeners so iOS Safari will honor preventDefault during pinch.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !isImage) return undefined;

    const stagePoint = (clientX, clientY) => {
      const rect = stage.getBoundingClientRect();
      return {
        x: clientX - rect.left - rect.width / 2,
        y: clientY - rect.top - rect.height / 2,
      };
    };

    const pointerList = () => Array.from(pointersRef.current.values());

    const onPointerDown = (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target.closest?.('button')) return;
      stage.setPointerCapture?.(e.pointerId);
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pts = pointerList();
      const img = imgRef.current;
      if (img) img.style.transition = 'none';

      if (pts.length === 2) {
        const a = pts[0];
        const b = pts[1];
        gestureRef.current = {
          type: 'pinch',
          startDist: touchDistance(a, b),
          startView: { ...viewRef.current },
          startMid: stagePoint(
            touchMidpoint(a, b).x,
            touchMidpoint(a, b).y,
          ),
        };
        return;
      }

      gestureRef.current = {
        type: viewRef.current.scale > 1.02 ? 'pan' : 'swipe',
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
        startView: { ...viewRef.current },
        moved: false,
        t: Date.now(),
      };
    };

    const onPointerMove = (e) => {
      if (!pointersRef.current.has(e.pointerId)) return;
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const gesture = gestureRef.current;
      if (!gesture) return;
      e.preventDefault();

      const pts = pointerList();
      if (pts.length >= 2 || gesture.type === 'pinch') {
        if (pts.length < 2) return;
        const dist = touchDistance(pts[0], pts[1]);
        if (!gesture.startDist) return;
        const mid = touchMidpoint(pts[0], pts[1]);
        const center = stagePoint(mid.x, mid.y);
        const nextScale = gesture.startView.scale * (dist / gesture.startDist);
        const zoomed = zoomAroundPoint(gesture.startView, nextScale, gesture.startMid.x, gesture.startMid.y);
        // Follow the pinch midpoint so the photo stays under the fingers.
        zoomed.x += center.x - gesture.startMid.x;
        zoomed.y += center.y - gesture.startMid.y;
        setView(zoomed, { clampToStage: false });
        gesture.type = 'pinch';
        return;
      }

      const dx = e.clientX - gesture.startX;
      const dy = e.clientY - gesture.startY;
      if (Math.hypot(dx, dy) > 8) gesture.moved = true;

      if (gesture.type === 'pan') {
        setView({
          scale: gesture.startView.scale,
          x: gesture.startView.x + dx,
          y: gesture.startView.y + dy,
        }, { clampToStage: false });
        return;
      }

      // Unzoomed: horizontal swipe changes photo; vertical swipe can dismiss.
      if (Math.abs(dx) > Math.abs(dy)) {
        scheduleApply(0);
        if (imgRef.current) {
          imgRef.current.style.transform = `translate3d(${dx}px, 0, 0) scale(1)`;
        }
      } else if (dy > 0) {
        scheduleApply(dy);
      }
      gesture.lastX = e.clientX;
      gesture.lastY = e.clientY;
    };

    const tapHitsImage = (clientX, clientY) => {
      const img = imgRef.current;
      if (!img) return false;
      const rect = img.getBoundingClientRect();
      return clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
    };

    const finishTap = (e) => {
      const now = Date.now();
      const last = lastTapRef.current;
      const isDouble = now - last.t < 280 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 36;
      lastTapRef.current = { t: now, x: e.clientX, y: e.clientY };
      if (tapTimerRef.current) {
        window.clearTimeout(tapTimerRef.current);
        tapTimerRef.current = 0;
      }
      if (!isDouble) return false;

      const pt = stagePoint(e.clientX, e.clientY);
      const img = imgRef.current;
      if (img) img.style.transition = 'transform 0.2s ease-out';
      if (viewRef.current.scale > 1.05) {
        resetView(true);
      } else {
        setView(zoomAroundPoint(viewRef.current, DOUBLE_TAP_SCALE, pt.x, pt.y));
        window.setTimeout(() => { if (imgRef.current) imgRef.current.style.transition = 'none'; }, 220);
      }
      lastTapRef.current = { t: 0, x: 0, y: 0 };
      return true;
    };

    const onPointerUp = (e) => {
      pointersRef.current.delete(e.pointerId);
      const gesture = gestureRef.current;
      const remaining = pointerList();

      if (remaining.length === 1) {
        gestureRef.current = {
          type: viewRef.current.scale > 1.02 ? 'pan' : 'swipe',
          startX: remaining[0].x,
          startY: remaining[0].y,
          lastX: remaining[0].x,
          lastY: remaining[0].y,
          startView: { ...viewRef.current },
          moved: true,
          t: Date.now(),
        };
        setView(viewRef.current);
        return;
      }

      if (remaining.length > 0) return;
      gestureRef.current = null;
      if (!gesture) return;

      const dx = e.clientX - gesture.startX;
      const dy = e.clientY - gesture.startY;
      const isTap = !gesture.moved && Date.now() - gesture.t < 280;

      if (isTap) {
        if (finishTap(e)) return;
        // Wait so a second tap can zoom. A single tap on empty space closes.
        const tapX = e.clientX;
        const tapY = e.clientY;
        tapTimerRef.current = window.setTimeout(() => {
          tapTimerRef.current = 0;
          if (!tapHitsImage(tapX, tapY) && viewRef.current.scale <= 1.02) {
            closeRef.current();
          }
        }, 280);
        return;
      }

      if (gesture.type === 'pinch' || gesture.type === 'pan') {
        const img = imgRef.current;
        if (img) img.style.transition = 'transform 0.18s ease-out';
        setView(viewRef.current);
        window.setTimeout(() => { if (imgRef.current) imgRef.current.style.transition = 'none'; }, 200);
        return;
      }

      if (viewRef.current.scale <= 1.02) {
        if (dy > 90 && Math.abs(dy) > Math.abs(dx) * 1.2) {
          closeRef.current();
          return;
        }
        if (total > 1 && Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy)) {
          if (dx < 0) next();
          else prev();
          return;
        }
      }

      resetView(true);
    };

    const onPointerCancel = (e) => {
      pointersRef.current.delete(e.pointerId);
      if (pointersRef.current.size === 0) {
        gestureRef.current = null;
        setView(viewRef.current);
      }
    };

    const onWheel = (e) => {
      e.preventDefault();
      const pt = stagePoint(e.clientX, e.clientY);
      const factor = Math.exp(-e.deltaY * 0.0022);
      const nextScale = clamp(viewRef.current.scale * factor, MIN_SCALE, MAX_SCALE);
      setView(zoomAroundPoint(viewRef.current, nextScale, pt.x, pt.y));
    };

    const opts = { passive: false };
    stage.addEventListener('pointerdown', onPointerDown);
    stage.addEventListener('pointermove', onPointerMove, opts);
    stage.addEventListener('pointerup', onPointerUp);
    stage.addEventListener('pointercancel', onPointerCancel);
    stage.addEventListener('wheel', onWheel, opts);
    return () => {
      stage.removeEventListener('pointerdown', onPointerDown);
      stage.removeEventListener('pointermove', onPointerMove, opts);
      stage.removeEventListener('pointerup', onPointerUp);
      stage.removeEventListener('pointercancel', onPointerCancel);
      stage.removeEventListener('wheel', onWheel, opts);
    };
  }, [isImage, next, prev, resetView, scheduleApply, setView, total, loaded]);

  const onImageLoad = () => {
    measureFitted();
    resetView(false);
    setLoaded(true);
    const img = imgRef.current;
    if (img?.decode) img.decode().catch(() => {});
  };

  const viewer = (
    <div
      className="fixed inset-0 z-[10050] flex flex-col bg-black select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Note photo viewer"
      data-testid="note-photo-viewer"
      style={{ touchAction: 'none', paddingTop: 'env(safe-area-inset-top, 0px)' }}
    >
      <div className="flex items-center justify-between px-4 py-3 bg-black flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="text-white/80 hover:text-white p-1.5 rounded-lg hover:bg-white/10"
            aria-label="Close photo viewer"
            data-testid="note-photo-viewer-close"
          >
            <X size={22} />
          </button>
          <div className="text-white min-w-0">
            <div className="font-semibold text-sm truncate max-w-[200px] md:max-w-none">{current?.name}</div>
            {total > 1 && <div className="text-xs text-white/50">{idx + 1} / {total}</div>}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isImage && (
            <>
              <button type="button" onClick={() => zoomByButton(-0.25)}
                className="text-white/80 hover:text-white p-2 rounded-lg hover:bg-white/10 flex items-center gap-1 text-xs"
                aria-label="Zoom out">
                <ZoomOut size={18} />
                <span className="hidden sm:inline">Out</span>
              </button>
              <span ref={zoomLabelRef} className="text-white/60 text-xs font-mono w-10 text-center">100%</span>
              <button type="button" onClick={() => zoomByButton(0.25)}
                className="text-white/80 hover:text-white p-2 rounded-lg hover:bg-white/10 flex items-center gap-1 text-xs"
                aria-label="Zoom in">
                <ZoomIn size={18} />
                <span className="hidden sm:inline">In</span>
              </button>
              <button type="button" onClick={() => resetView(true)}
                className="text-white/80 hover:text-white p-2 rounded-lg hover:bg-white/10"
                aria-label="Reset zoom">
                <RotateCcw size={16} />
              </button>
            </>
          )}
          <button type="button" onClick={handleDownload}
            className="text-white/80 hover:text-white p-2 rounded-lg hover:bg-white/10"
            aria-label="Download">
            <Download size={18} />
          </button>
        </div>
      </div>

      <div
        ref={stageRef}
        className="flex-1 flex items-center justify-center overflow-hidden relative"
        style={{ touchAction: 'none', cursor: isImage ? 'grab' : 'default' }}
        data-testid="note-photo-viewer-stage"
      >
        {isImage && currentSrc && !loadError ? (
          <>
            {!loaded && (
              <div className="absolute inset-0 flex items-center justify-center" data-testid="note-photo-viewer-spinner">
                <div className="w-10 h-10 border-4 border-white/20 border-t-white rounded-full animate-spin" />
              </div>
            )}
            <img
              ref={imgRef}
              src={currentSrc}
              alt={current.name}
              draggable={false}
              decoding="async"
              onLoad={onImageLoad}
              onError={() => { setLoadError(true); setLoaded(true); }}
              data-testid="note-photo-viewer-image"
              style={{
                transform: 'translate3d(0,0,0) scale(1)',
                transformOrigin: 'center center',
                willChange: 'transform',
                maxWidth: '100%',
                maxHeight: '100%',
                objectFit: 'contain',
                userSelect: 'none',
                opacity: loaded ? 1 : 0,
                pointerEvents: 'none',
              }}
            />
          </>
        ) : (
          <div className="flex flex-col items-center gap-4 text-white p-8">
            <div className="w-24 h-24 bg-white/10 rounded-2xl flex items-center justify-center">
              {isImage ? <Image size={40} className="text-white/40" /> : fileIcon(current?.type)}
            </div>
            <div className="text-center">
              <p className="font-semibold text-lg">{current?.name}</p>
              <p className="text-white/50 text-sm mt-1">{current?.size ? (current.size / 1024).toFixed(1) + ' KB' : ''}</p>
              <p className="text-white/40 text-xs mt-2">
                {isImage && (!currentSrc || loadError)
                  ? 'Image preview not available — reopen to reload from cloud'
                  : 'Preview not available for this file type'}
              </p>
            </div>
            {currentSrc && (
              <button
                type="button"
                onClick={handleDownload}
                className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl font-semibold text-sm mt-2"
              >
                <Download size={16} /> Download File
              </button>
            )}
          </div>
        )}

        {total > 1 && (
          <>
            <button
              type="button"
              onClick={prev}
              className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center bg-black/50 text-white rounded-full hover:bg-black/70"
              aria-label="Previous attachment"
            >
              <ChevronLeft size={22} />
            </button>
            <button
              type="button"
              onClick={next}
              className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center bg-black/50 text-white rounded-full hover:bg-black/70"
              aria-label="Next attachment"
            >
              <ChevronRight size={22} />
            </button>
          </>
        )}
      </div>

      {total > 1 && (
        <div
          className="flex items-center gap-2 p-3 bg-black overflow-x-auto flex-shrink-0"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom, 0px))', touchAction: 'pan-x' }}
        >
          {attachments.map((att, i) => (
            <button
              type="button"
              key={att.id || i}
              onClick={() => goTo(i)}
              className={`flex-shrink-0 w-14 h-14 rounded-lg overflow-hidden border-2 ${
                i === idx ? 'border-primary' : 'border-transparent opacity-50'
              }`}
            >
              {att.type?.startsWith('image/') && attachmentSrc(att) ? (
                <img src={attachmentSrc(att)} alt={att.name} loading="lazy" decoding="async" className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full bg-white/10 flex items-center justify-center">
                  {fileIcon(att.type)}
                </div>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  if (typeof document === 'undefined') return viewer;
  return createPortal(viewer, document.body);
}
