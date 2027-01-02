/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import NotePhotoViewer from './NotePhotoViewer.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';

function mount(ui) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  act(() => { root.render(ui); });
  return {
    host,
    unmount() {
      act(() => { root.unmount(); });
      host.remove();
    },
  };
}

describe('NotePhotoViewer', () => {
  let view;

  afterEach(() => {
    view?.unmount();
    view = null;
    document.body.style.overflow = '';
  });

  it('opens with the photo and closes from the close button', () => {
    const onClose = vi.fn();
    view = mount(
      <NotePhotoViewer
        attachments={[{ id: 'a1', name: 'walk-in.png', type: 'image/png', dataUrl: PIXEL }]}
        startIndex={0}
        onClose={onClose}
      />,
    );

    const dialog = document.querySelector('[data-testid="note-photo-viewer"]');
    expect(dialog).toBeTruthy();
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.querySelector('[data-testid="note-photo-viewer-image"]')?.getAttribute('src')).toBe(PIXEL);

    act(() => {
      document.querySelector('[data-testid="note-photo-viewer-image"]').click();
    });
    expect(onClose).not.toHaveBeenCalled();

    act(() => {
      document.querySelector('[data-testid="note-photo-viewer-close"]').click();
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes when Escape is pressed', () => {
    const onClose = vi.fn();
    view = mount(
      <NotePhotoViewer
        attachments={[{ id: 'a1', name: 'walk-in.png', type: 'image/png', dataUrl: PIXEL }]}
        onClose={onClose}
      />,
    );

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
