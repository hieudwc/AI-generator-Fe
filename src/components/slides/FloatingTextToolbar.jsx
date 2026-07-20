import React, { useRef, useState, useEffect } from 'react';
import './FloatingTextToolbar.css';

// ── Icon Components ──────────────────────────────────────────────────────────
const IconBold = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"/>
    <path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"/>
  </svg>
);
const IconItalic = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <line x1="19" y1="4" x2="10" y2="4"/>
    <line x1="14" y1="20" x2="5" y2="20"/>
    <line x1="15" y1="4" x2="9" y2="20"/>
  </svg>
);
const IconUnderline = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <path d="M6 3v7a6 6 0 0 0 6 6 6 6 0 0 0 6-6V3"/>
    <line x1="4" y1="21" x2="20" y2="21"/>
  </svg>
);
const IconAlignLeft = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <line x1="3" y1="6" x2="21" y2="6"/>
    <line x1="3" y1="12" x2="15" y2="12"/>
    <line x1="3" y1="18" x2="18" y2="18"/>
  </svg>
);
const IconAlignCenter = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <line x1="3" y1="6" x2="21" y2="6"/>
    <line x1="6" y1="12" x2="18" y2="12"/>
    <line x1="4" y1="18" x2="20" y2="18"/>
  </svg>
);
const IconAlignRight = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <line x1="3" y1="6" x2="21" y2="6"/>
    <line x1="9" y1="12" x2="21" y2="12"/>
    <line x1="6" y1="18" x2="21" y2="18"/>
  </svg>
);
const IconList = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <line x1="9" y1="6" x2="20" y2="6"/>
    <line x1="9" y1="12" x2="20" y2="12"/>
    <line x1="9" y1="18" x2="20" y2="18"/>
    <circle cx="4" cy="6" r="1" fill="currentColor" stroke="none"/>
    <circle cx="4" cy="12" r="1" fill="currentColor" stroke="none"/>
    <circle cx="4" cy="18" r="1" fill="currentColor" stroke="none"/>
  </svg>
);

// ── Font options ─────────────────────────────────────────────────────────────
const FONT_OPTIONS = [
  { label: 'Body font',   value: '' },
  { label: 'Inter',       value: 'Inter, sans-serif' },
  { label: 'Outfit',      value: 'Outfit, sans-serif' },
  { label: 'Georgia',     value: 'Georgia, serif' },
  { label: 'Roboto',      value: 'Roboto, sans-serif' },
  { label: 'Courier New', value: "'Courier New', monospace" },
];

// ── Core: wrap selected text in a <span> with given styles ───────────────────
function applySpanStyle(styles = {}) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;
  const range = sel.getRangeAt(0);
  if (range.collapsed) return; // no selection — nothing to do

  // Check if the selection is entirely within a single existing span we can reuse
  const container = range.commonAncestorContainer;
  const parentSpan =
    container.nodeType === Node.TEXT_NODE
      ? container.parentElement
      : container;

  // Create new span
  const span = document.createElement('span');
  Object.entries(styles).forEach(([prop, val]) => {
    if (val) span.style[prop] = val;
  });

  try {
    // surroundContents works when selection doesn't cross element boundaries
    const contents = range.extractContents();
    span.appendChild(contents);
    range.insertNode(span);

    // Restore selection to the new span
    const newRange = document.createRange();
    newRange.selectNodeContents(span);
    sel.removeAllRanges();
    sel.addRange(newRange);
  } catch (e) {
    // Fallback to execCommand for complex selections
    console.warn('applySpanStyle fallback:', e);
  }
}

// ── Core: execCommand helpers ─────────────────────────────────────────────────
function execCmd(cmd, value = null) {
  document.execCommand(cmd, false, value);
}
function queryState(cmd) {
  try { return document.queryCommandState(cmd); } catch { return false; }
}

// ── FloatingTextToolbar Component ─────────────────────────────────────────────
export default function FloatingTextToolbar({ editorRef, visible, position }) {
  const colorRef = useRef(null);
  const [isBold, setIsBold]           = useState(false);
  const [isItalic, setIsItalic]       = useState(false);
  const [isUnderline, setIsUnderline] = useState(false);
  const [align, setAlign]             = useState('left');
  const [fontSize, setFontSize]       = useState(14);
  const [fontFamily, setFontFamily]   = useState('');
  const [color, setColor]             = useState('#ffffff');

  // Sync state with current selection format
  useEffect(() => {
    if (!visible) return;
    setIsBold(queryState('bold'));
    setIsItalic(queryState('italic'));
    setIsUnderline(queryState('underline'));
    setAlign(
      queryState('justifyCenter') ? 'center' :
      queryState('justifyRight')  ? 'right'  : 'left'
    );
  }, [visible]);

  if (!visible) return null;

  // ── Position: fixed, above the selection/editor ───────────────────────────
  const toolbarStyle = {
    position: 'fixed',
    top:  Math.max(8, position.y - 54),
    left: Math.min(
      Math.max(80, position.x),
      window.innerWidth - 80
    ),
    transform: 'translateX(-50%)',
    zIndex: 99999,
  };

  // Keep selection alive when clicking toolbar
  const handleMouseDown = (e) => e.preventDefault();

  // ── Apply font family to selected text ────────────────────────────────────
  const handleFontFamily = (family) => {
    setFontFamily(family);
    if (!family) return;
    applySpanStyle({ fontFamily: family });
  };

  // ── Apply font size to selected text ─────────────────────────────────────
  const handleFontSize = (sz) => {
    const num = parseInt(sz, 10);
    if (!num || num < 4) return;
    setFontSize(num);
    applySpanStyle({ fontSize: `${num}px` });
  };

  // ── Apply color to selected text ──────────────────────────────────────────
  const handleColor = (c) => {
    setColor(c);
    applySpanStyle({ color: c });
  };

  // ── Toggle bold/italic/underline via execCommand (these work reliably) ────
  const toggleBold = () => {
    execCmd('bold');
    setIsBold(!isBold);
  };
  const toggleItalic = () => {
    execCmd('italic');
    setIsItalic(!isItalic);
  };
  const toggleUnderline = () => {
    execCmd('underline');
    setIsUnderline(!isUnderline);
  };

  // ── Align (works on block level via execCommand) ──────────────────────────
  const applyAlign = (dir) => {
    execCmd(`justify${dir.charAt(0).toUpperCase() + dir.slice(1)}`);
    setAlign(dir);
  };

  return (
    <div
      className="floating-toolbar"
      style={toolbarStyle}
      onMouseDown={handleMouseDown}
    >
      {/* ── Font Family ── */}
      <select
        className="ft-select"
        value={fontFamily}
        onChange={(e) => handleFontFamily(e.target.value)}
      >
        {FONT_OPTIONS.map((f) => (
          <option key={f.value} value={f.value}>{f.label}</option>
        ))}
      </select>

      {/* ── Font Size ── */}
      <input
        type="number"
        className="ft-size-input"
        value={fontSize}
        min={6}
        max={200}
        onChange={(e) => setFontSize(Number(e.target.value))}
        onBlur={(e) => handleFontSize(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            handleFontSize(fontSize);
            // Re-focus the editor after applying
            editorRef?.current?.focus();
          }
        }}
      />

      <div className="ft-divider" />

      {/* ── Bold ── */}
      <button
        className={`ft-btn ${isBold ? 'active' : ''}`}
        onClick={toggleBold}
        title="Bold (Ctrl+B)"
      ><IconBold /></button>

      {/* ── Italic ── */}
      <button
        className={`ft-btn ${isItalic ? 'active' : ''}`}
        onClick={toggleItalic}
        title="Italic (Ctrl+I)"
      ><IconItalic /></button>

      {/* ── Underline ── */}
      <button
        className={`ft-btn ${isUnderline ? 'active' : ''}`}
        onClick={toggleUnderline}
        title="Underline (Ctrl+U)"
      ><IconUnderline /></button>

      <div className="ft-divider" />

      {/* ── Bullet list ── */}
      <button
        className="ft-btn"
        onClick={() => execCmd('insertUnorderedList')}
        title="Bullet list"
      ><IconList /></button>

      <div className="ft-divider" />

      {/* ── Text Align ── */}
      <button
        className={`ft-btn ${align === 'left' ? 'active' : ''}`}
        onClick={() => applyAlign('left')}
        title="Align left"
      ><IconAlignLeft /></button>
      <button
        className={`ft-btn ${align === 'center' ? 'active' : ''}`}
        onClick={() => applyAlign('center')}
        title="Align center"
      ><IconAlignCenter /></button>
      <button
        className={`ft-btn ${align === 'right' ? 'active' : ''}`}
        onClick={() => applyAlign('right')}
        title="Align right"
      ><IconAlignRight /></button>

      <div className="ft-divider" />

      {/* ── Text Color ── */}
      <div
        className="ft-color-btn"
        title="Text color"
        onClick={() => colorRef.current?.click()}
      >
        <div className="ft-color-swatch" style={{ background: color }} />
        <input
          ref={colorRef}
          type="color"
          value={color}
          onChange={(e) => handleColor(e.target.value)}
        />
      </div>
    </div>
  );
}
