import React, { useEffect, useRef, useState } from 'react';
import { marked } from 'marked';
const h = React.createElement;
const CSS = `.fd-doc{outline:0;min-height:60vh;padding:32px 24px;line-height:1.5;font:11pt Arial,sans-serif;overflow-wrap:break-word}
.fd-doc h1{font-size:20pt}.fd-doc h2{font-size:16pt}.fd-doc h3{font-size:14pt;font-weight:700}.fd-doc h4,.fd-doc h5,.fd-doc h6{font-weight:700}
.fd-doc ul{list-style:disc;padding-left:28px}.fd-doc ol{list-style:decimal;padding-left:28px}.fd-doc a{color:#1a73e8;text-decoration:underline}
.fd-doc img{max-width:100%}.fd-doc blockquote{margin-left:32px}.fd-doc td,.fd-doc th{border:1px solid #999;padding:4px}
.fd-doc ul.fd-check{list-style:none}.fd-check li:before{content:'☐';display:inline-block;width:22px;margin-left:-22px;cursor:pointer}
.fd-check li[data-done]{text-decoration:line-through}.fd-check li[data-done]:before{content:'☑'}
.fd-bar button,.fd-bar select,.fd-bar label{height:30px;min-width:30px;padding:0 4px;border-radius:4px;background:transparent}.fd-bar button:hover{background:#8883}
@media print{body *{visibility:hidden}.fd-page,.fd-page *{visibility:visible}.fd-page{position:absolute;left:0;top:0;width:100%;-webkit-print-color-adjust:exact;print-color-adjust:exact}}`;
function clean(html) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  d.querySelectorAll('script,iframe,object,embed,style,link,meta').forEach((e) => e.remove());
  d.body.querySelectorAll('*').forEach((e) => [...e.attributes].forEach((a) => {
    if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) e.removeAttribute(a.name);
  }));
  return d.body.innerHTML;
}
export default function NoteEditor({ note, colors, onSave, onBack }) {
  const ed = useRef(), sel = useRef(), timer = useRef(), pending = useRef({}), paint = useRef(), save = useRef(onSave);
  save.current = onSave;
  const [zoom, setZoom] = useState(100), [size, setSize] = useState(11), [spell, setSpell] = useState(true);
  const [bg, setBg] = useState(note.bgColor || '#ffffff');
  const flush = (done) => { clearTimeout(timer.current); save.current(note.id, pending.current, done); };
  const change = (patch) => { Object.assign(pending.current, patch); clearTimeout(timer.current); timer.current = setTimeout(flush, 500); };
  const input = () => change({ body: ed.current.innerHTML, contentType: 'rich' });
  useEffect(() => {
    ed.current.innerHTML = clean(note.contentType === 'rich' ? note.body : marked.parse(note.body || ''));
    document.execCommand('defaultParagraphSeparator', false, 'p');
    const track = () => { const s = getSelection(); if (s.rangeCount && ed.current && ed.current.contains(s.anchorNode)) sel.current = s.getRangeAt(0).cloneRange(); };
    document.addEventListener('selectionchange', track);
    window.addEventListener('pagehide', flush);
    return () => { document.removeEventListener('selectionchange', track); window.removeEventListener('pagehide', flush); flush(true); };
  }, []);
  const restore = () => { ed.current.focus(); if (sel.current) { const s = getSelection(); s.removeAllRanges(); s.addRange(sel.current); } };
  const run = (cmd, val) => { restore(); document.execCommand('styleWithCSS', false, /Color|justify|indent|outdent/.test(cmd)); document.execCommand(cmd, false, val); input(); };
  const fontSize = (n) => {
    n = Math.min(96, Math.max(6, n)); setSize(n); run('fontSize', 7);
    ed.current.querySelectorAll('font[size="7"]').forEach((f) => { f.removeAttribute('size'); f.style.fontSize = n + 'pt'; }); input();
  };
  const blocks = () => { restore(); const r = getSelection().getRangeAt(0); return [...ed.current.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,div')].filter((b) => r.intersectsNode(b)); };
  const spacing = (v) => { blocks().forEach((b) => (b.style.lineHeight = v)); input(); };
  const checklist = () => { run('insertUnorderedList'); const n = getSelection().anchorNode; const ul = (n.nodeType === 1 ? n : n.parentElement).closest('ul'); if (ul) ul.classList.add('fd-check'); input(); };
  const link = () => { const url = prompt('Link URL'); if (url) { const full = /^(https?:|mailto:)/i.test(url) ? url : 'https://' + url; restore(); run(getSelection().isCollapsed ? 'insertHTML' : 'createLink', getSelection().isCollapsed ? `<a href="${encodeURI(full)}">${encodeURI(full)}</a>` : full); } };
  const image = (e) => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    const img = new Image();
    img.onload = () => { const k = Math.min(1, 900 / img.width), c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); run('insertImage', c.toDataURL('image/webp', 0.8)); URL.revokeObjectURL(img.src); };
    img.src = URL.createObjectURL(file);
  };
  const copyFormat = () => { restore(); paint.current = { on: ['bold', 'italic', 'underline', 'strikeThrough'].filter((c) => document.queryCommandState(c)), font: document.queryCommandValue('fontName'), color: document.queryCommandValue('foreColor') }; };
  const pasteFormat = () => { const p = paint.current; if (!p || getSelection().isCollapsed) return; run('removeFormat'); p.on.forEach((c) => run(c)); run('fontName', p.font); run('foreColor', p.color); };
  const keys = (e) => {
    const mod = e.ctrlKey || e.metaKey, c = e.code;
    let f;
    if (e.key === 'Tab') f = () => run(e.shiftKey ? 'outdent' : 'indent');
    else if (mod && e.altKey && /^Digit[0-6]$/.test(c)) f = () => run('formatBlock', c[5] === '0' ? 'p' : 'h' + c[5]);
    else if (mod && e.altKey) f = { KeyC: copyFormat, KeyV: pasteFormat }[c];
    else if (e.altKey && e.shiftKey && c === 'Digit5') f = () => run('strikeThrough');
    else if (mod && e.shiftKey) f = { Digit7: () => run('insertOrderedList'), Digit8: () => run('insertUnorderedList'), Digit9: checklist, KeyL: () => run('justifyLeft'), KeyE: () => run('justifyCenter'), KeyR: () => run('justifyRight'), KeyJ: () => run('justifyFull'), KeyX: () => run('strikeThrough'), Period: () => fontSize(size + 1), Comma: () => fontSize(size - 1) }[c];
    else if (mod) f = { KeyK: link, Backslash: () => run('removeFormat'), Period: () => run('superscript'), Comma: () => run('subscript'), BracketRight: () => run('indent'), BracketLeft: () => run('outdent') }[c];
    if (f) { e.preventDefault(); f(); }
  };
  const click = (e) => {
    const li = e.target.closest('.fd-check li');
    if (li && e.clientX < li.getBoundingClientRect().left) { li.toggleAttribute('data-done'); input(); }
    const a = e.target.closest('a'); if (a && (e.ctrlKey || e.metaKey)) window.open(a.href, '_blank', 'noopener');
  };
  const btn = (label, title, fn, style) => h('button', { key: title, title, 'aria-label': title, style, onMouseDown: (e) => e.preventDefault(), onClick: fn }, label);
  const pick = (title, items, fn) => h('select', { key: title, title, value: '', onChange: (e) => fn(e.target.value) }, h('option', { value: '', disabled: true }, title), items.map(([v, l]) => h('option', { key: v, value: v }, l)));
  const color = (label, title, fn, value) => h('label', { key: title, title, className: 'flex items-center gap-1' }, label, h('input', { type: 'color', defaultValue: value, onChange: (e) => fn(e.target.value), style: { width: 22, height: 22 } }));
  const ink = colors.ink, rule = { borderColor: colors.rule, backgroundColor: colors.card, color: ink };
  return h('div', { className: 'flex flex-col gap-2' }, h('style', null, CSS),
    h('div', { className: 'flex gap-2 items-center' }, btn('‹ Notes', 'Back', onBack, { color: ink }),
      h('input', { defaultValue: note.title, 'aria-label': 'Title', onChange: (e) => change({ title: e.target.value.trim() || 'Untitled note' }), className: 'flex-1 min-w-0 rounded border px-2 py-1 font-bold', style: rule })),
    h('div', { className: 'fd-bar sticky top-0 z-10 flex flex-wrap items-center gap-1 rounded-lg border p-1 text-sm', style: rule },
      btn('↶', 'Undo (Ctrl+Z)', () => run('undo')), btn('↷', 'Redo (Ctrl+Y)', () => run('redo')), btn('🖨', 'Print', () => window.print()),
      btn('A✓', 'Spell check', () => setSpell(!spell), { opacity: spell ? 1 : 0.4 }), btn('🖌', 'Copy format', copyFormat), btn('🖌↓', 'Apply format', pasteFormat),
      pick('Zoom ' + zoom + '%', [50, 75, 90, 100, 125, 150, 200].map((z) => [z, z + '%']), (z) => setZoom(+z)),
      pick('Style', [['p', 'Normal text'], ...[1, 2, 3, 4, 5, 6].map((n) => ['h' + n, 'Heading ' + n])], (v) => run('formatBlock', v)),
      pick('Font', ['Arial', 'Calibri', 'Courier New', 'Georgia', 'Times New Roman', 'Verdana'].map((f) => [f, f]), (v) => run('fontName', v)),
      btn('−', 'Smaller', () => fontSize(size - 1)), h('span', null, size), btn('+', 'Larger', () => fontSize(size + 1)),
      btn('B', 'Bold (Ctrl+B)', () => run('bold'), { fontWeight: 700 }), btn('I', 'Italic (Ctrl+I)', () => run('italic'), { fontStyle: 'italic' }), btn('U', 'Underline (Ctrl+U)', () => run('underline'), { textDecoration: 'underline' }),
      color('A', 'Text color', (v) => run('foreColor', v), '#000000'), color('🖍', 'Highlight', (v) => run('hiliteColor', v), '#ffff00'),
      btn('🔗', 'Link (Ctrl+K)', link), h('label', { key: 'img', title: 'Image', className: 'flex items-center cursor-pointer' }, '🖼', h('input', { type: 'file', accept: 'image/*', onChange: image, className: 'hidden' })),
      pick('Align', [['Left', 'Left'], ['Center', 'Center'], ['Right', 'Right'], ['Full', 'Justify']], (v) => run('justify' + v)),
      pick('Spacing', [['1', 'Single'], ['1.15', '1.15'], ['1.5', '1.5'], ['2', 'Double']], spacing),
      btn('☑', 'Checklist', checklist), btn('•', 'Bulleted list', () => run('insertUnorderedList')), btn('1.', 'Numbered list', () => run('insertOrderedList')),
      btn('⇤', 'Decrease indent', () => run('outdent')), btn('⇥', 'Increase indent', () => run('indent')), btn('T̶ₓ', 'Clear formatting', () => run('removeFormat')),
      color('Page', 'Note background color', (v) => { setBg(v); change({ bgColor: v }); }, bg)),
    h('div', { className: 'fd-page rounded shadow', style: { backgroundColor: bg, color: parseInt(bg.slice(1, 3), 16) * 0.3 + parseInt(bg.slice(3, 5), 16) * 0.59 + parseInt(bg.slice(5), 16) * 0.11 > 128 ? '#000' : '#fff' } },
      h('div', { ref: ed, className: 'fd-doc', style: { zoom: zoom / 100 }, contentEditable: true, suppressContentEditableWarning: true, spellCheck: spell, onInput: input, onKeyDown: keys, onClick: click, onMouseUp: () => { if (paint.current) { pasteFormat(); paint.current = null; } } })));
}
