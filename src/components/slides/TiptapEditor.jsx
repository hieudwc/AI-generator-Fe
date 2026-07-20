import React, { useRef, useState, useCallback, useEffect } from 'react';
import FloatingTextToolbar from './FloatingTextToolbar';
import './FloatingTextToolbar.css';

/**
 * TiptapInlineEditor — pure contentEditable rich text editor.
 * Toolbar shows on both click AND text selection.
 */
export function TiptapInlineEditor({
  value = '',
  onSave,
  className = '',
  style = {},
  placeholder = '',
}) {
  const editorRef = useRef(null);
  const [toolbarVisible, setToolbarVisible] = useState(false);
  const [toolbarPos, setToolbarPos] = useState({ x: 0, y: 0 });

  // ── Compute toolbar position ─────────────────────────────────────────────
  const computePosition = useCallback(() => {
    const sel = window.getSelection();

    // If text is selected inside this editor → position above selection
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      const range = sel.getRangeAt(0);
      if (editorRef.current?.contains(range.commonAncestorContainer)) {
        const rect = range.getBoundingClientRect();
        return {
          x: rect.left + rect.width / 2,
          y: rect.top,
        };
      }
    }

    // Otherwise → position above the editor element itself
    if (editorRef.current) {
      const rect = editorRef.current.getBoundingClientRect();
      return {
        x: rect.left + rect.width / 2,
        y: rect.top,
      };
    }

    return null;
  }, []);

  // ── Show toolbar on click / focus ────────────────────────────────────────
  const handleFocus = useCallback(() => {
    const pos = computePosition();
    if (pos) {
      setToolbarPos(pos);
      setToolbarVisible(true);
    }
  }, [computePosition]);

  // ── Update toolbar position when selection changes ────────────────────────
  const handleSelectionChange = useCallback(() => {
    if (!toolbarVisible) return;
    const pos = computePosition();
    if (pos) setToolbarPos(pos);
  }, [toolbarVisible, computePosition]);

  useEffect(() => {
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => document.removeEventListener('selectionchange', handleSelectionChange);
  }, [handleSelectionChange]);

  // ── Hide toolbar when focus leaves editor area ────────────────────────────
  const handleBlur = useCallback(() => {
    setTimeout(() => {
      // Check if focus moved to toolbar (toolbar buttons use onMouseDown preventDefault)
      const activeEl = document.activeElement;
      if (editorRef.current?.contains(activeEl)) return;
      // If focused element is inside floating-toolbar div, keep open
      if (activeEl?.closest('.floating-toolbar')) return;
      setToolbarVisible(false);
      if (onSave) onSave(editorRef.current?.innerHTML || '');
    }, 120);
  }, [onSave]);

  // ── Set initial HTML on mount ─────────────────────────────────────────────
  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = value || '';
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // mount only

  return (
    <>
      <FloatingTextToolbar
        editorRef={editorRef}
        visible={toolbarVisible}
        position={toolbarPos}
      />
      <div
        ref={editorRef}
        className={`tiptap-editor-wrapper ${className}`}
        style={style}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onFocus={handleFocus}
        onClick={handleFocus}
        onBlur={handleBlur}
      />
    </>
  );
}

export const useTiptapEditor = null;
