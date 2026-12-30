import React, { useEffect, useRef, useState } from 'react';
import { marked } from 'marked';
import { NoteAI } from './gemini.js';
const h = React.createElement;
const CSS = `.fd-doc{outline:0;min-height:60vh;padding:32px 24px;line-height:1.5;font:11pt Arial,sans-serif;overflow-wrap:break-word}
.fd-doc h1{font-size:20pt}.fd-doc h2{font-size:16pt}.fd-doc h3{font-size:14pt;font-weight:700}.fd-doc h4,.fd-doc h5,.fd-doc h6{font-weight:700}
.fd-doc ul{list-style:disc;padding-left:28px}.fd-doc ol{list-style:decimal;padding-left:28px}.fd-doc a{color:#00747C;text-decoration:underline}
.fd-doc font[color="#000000"],.fd-doc [style^="color: rgb(0, 0, 0)"]{color:inherit!important}
.fd-doc img{max-width:100%}.fd-doc blockquote{margin-left:32px}.fd-doc td,.fd-doc th{border:1px solid #999;padding:4px}
.fd-doc ul.fd-check{list-style:none}.fd-check li:before{content:'☐';display:inline-block;width:22px;margin-left:-22px;cursor:pointer}
.fd-check li[data-done]{text-decoration:line-through}.fd-check li[data-done]:before{content:'☑'}
.fd-read .fd-check li:before{cursor:default}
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
// Google Docs colour grid: greys, pure colours, then light to dark shades.
const PALETTE = [
  '000000 434343 666666 999999 b7b7b7 cccccc d9d9d9 efefef f3f3f3 ffffff',
  '980000 ff0000 ff9900 ffff00 00ff00 00ffff 4a86e8 0000ff 9900ff ff00ff',
  'e6b8af f4cccc fce5cd fff2cc d9ead3 d0e0e3 c9daf8 cfe2f3 d9d2e9 ead1dc',
  'dd7e6b ea9999 f9cb9c ffe599 b6d7a8 a2c4c9 a4c2f4 9fc5e8 b4a7d6 d5a6bd',
  'cc4125 e06666 f6b26b ffd966 93c47d 76a5af 6d9eeb 6fa8dc 8e7cc3 c27ba0',
  'a61c00 cc0000 e69138 f1c232 6aa84f 45818e 3c78d8 3d85c6 674ea7 a64d79',
  '85200c 990000 b45f06 bf9000 38761d 134f5c 1155cc 0b5394 351c75 741b47',
  '5b0f00 660000 783f04 7f6000 274e13 0c343d 1c4587 073763 20124d 4c1130',
].flatMap((row) => row.split(' ').map((c) => '#' + c));

// Full-screen, read-only view of one note. Used for rich, markdown and HTML notes.
export function ImmersiveView({ background, color, onClose, children }) {
  const close = useRef(), exit = useRef(onClose);
  exit.current = onClose;
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') exit.current(); };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', esc);
    close.current.focus();
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', esc); };
  }, []);
  return h('div', { role: 'dialog', 'aria-modal': true, 'aria-label': 'Immersive note view', className: 'fixed inset-0 z-50 overflow-y-auto', style: { backgroundColor: background, color } },
    h('button', { ref: close, onClick: onClose, title: 'Exit immersive view (Esc)', 'aria-label': 'Exit immersive view', className: 'fixed top-3 right-4 z-10 w-9 h-9 rounded-full text-lg text-white', style: { backgroundColor: '#0008' } }, '✕'),
    h('div', { className: 'mx-auto w-full max-w-3xl px-4 py-12' }, children));
}

export default function NoteEditor({ note, colors, onSave, onBack }) {
  const ed = useRef(), sel = useRef(), timer = useRef(), pending = useRef({}), paint = useRef(), save = useRef(onSave);
  save.current = onSave;
  const [zoom, setZoom] = useState(100), [size, setSize] = useState(11), [spell, setSpell] = useState(true);
  const [bg, setBg] = useState(note.bgColor || '#ffffff');
  const [menu, setMenu] = useState(null), [reading, setReading] = useState(null);
  const [fore, setFore] = useState('#000000'), [hilite, setHilite] = useState('#ffff00');
  const root = useRef();
  useEffect(() => {
    if (!menu) return;
    const away = (e) => { if (!e.target.closest('[data-fd-color]')) setMenu(null); };
    const esc = (e) => { if (e.key === 'Escape') setMenu(null); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [menu]);
  // Stops typing or tabbing into the editor hidden behind the immersive view.
  useEffect(() => { root.current.inert = reading !== null; }, [reading]);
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
  const colorButton = (id, label, title, value) => h('button', { key: id, title, 'aria-label': title, 'aria-expanded': menu === id, 'data-fd-color': true, onMouseDown: (e) => e.preventDefault(), onClick: () => setMenu(menu === id ? null : id) },
    h('span', { style: { display: 'block', lineHeight: '18px', borderBottom: '4px solid ' + value } }, label));
  const palettes = {
    fore: { title: 'Text color', value: fore, reset: ['Default', '#000000'], apply: (v) => { setFore(v); run('foreColor', v); } },
    hilite: { title: 'Highlight', value: hilite, reset: ['None', 'transparent'], apply: (v) => { setHilite(v); run('hiliteColor', v); } },
    page: { title: 'Page color', value: bg, reset: ['Default', '#ffffff'], apply: (v) => { setBg(v); change({ bgColor: v }); } },
  };
  const palette = () => {
    const p = palettes[menu];
    const choose = (v) => { p.apply(v); setMenu(null); };
    return h('div', { 'data-fd-color': true, className: 'absolute left-0 top-full z-20 mt-1 rounded-lg border p-2 shadow-xl', style: rule },
      h('div', { className: 'mb-1 flex items-center justify-between gap-2' }, h('span', { className: 'font-bold' }, p.title),
        btn(p.reset[0], p.reset[0], () => choose(p.reset[1]))),
      h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(10, 22px)', gap: 3 } },
        PALETTE.map((c) => h('button', { key: c, title: c, 'aria-label': c, onMouseDown: (e) => e.preventDefault(), onClick: () => choose(c),
          style: { width: 22, height: 22, minWidth: 22, padding: 0, borderRadius: 11, backgroundColor: c, border: c === p.value ? '3px solid #00747C' : '1px solid #8886' } }))),
      h('label', { className: 'mt-2 flex items-center gap-2' }, 'Custom',
        h('input', { key: menu, type: 'color', defaultValue: p.value, onChange: (e) => p.apply(e.target.value), style: { width: 28, height: 22 } })));
  };
  const plainPage = bg.toLowerCase() === '#ffffff';
  const pageBg = plainPage ? colors.card : bg;
  const textOn = plainPage ? colors.ink : parseInt(bg.slice(1, 3), 16) * 0.3 + parseInt(bg.slice(3, 5), 16) * 0.59 + parseInt(bg.slice(5), 16) * 0.11 > 128 ? '#000' : '#fff';
  const openReading = () => { setMenu(null); setReading(clean(ed.current.innerHTML)); };
  const openLink = (e) => { const a = e.target.closest('a'); if (a) { e.preventDefault(); window.open(a.href, '_blank', 'noopener'); } };
  const ink = colors.ink, rule = { borderColor: colors.rule, backgroundColor: colors.card, color: ink };
  return h(React.Fragment, null, h('div', { ref: root, className: 'flex flex-col gap-2' }, h('style', null, CSS),
    h('div', { className: 'flex flex-wrap gap-2 items-center' }, btn('‹ Notes', 'Back', onBack, { color: ink }),
      h('input', { defaultValue: note.title, 'aria-label': 'Title', onChange: (e) => change({ title: e.target.value.trim() || 'Untitled note' }), className: 'flex-1 min-w-[8rem] rounded border px-2 py-1 font-bold', style: rule }),
      // [AI notes] Study With AI + Ask AI, just left of Immersive.
      h(NoteAI, { colors, editor: ed, getHtml: () => ed.current.innerHTML, onApply: (html) => { ed.current.innerHTML = html; input(); }, onChange: input }),
      h('button', { onClick: openReading, title: 'Read-only, full screen', className: 'shrink-0 rounded border px-2 py-1 text-sm font-bold', style: rule }, '⛶ Immersive')),
    h('div', { className: 'fd-bar sticky top-0 z-10 flex flex-wrap items-center gap-1 rounded-lg border p-1 text-sm', style: rule },
      btn('↶', 'Undo (Ctrl+Z)', () => run('undo')), btn('↷', 'Redo (Ctrl+Y)', () => run('redo')), btn('🖨', 'Print', () => window.print()),
      btn('A✓', 'Spell check', () => setSpell(!spell), { opacity: spell ? 1 : 0.4 }), btn('🖌', 'Copy format', copyFormat), btn('🖌↓', 'Apply format', pasteFormat),
      pick('Zoom ' + zoom + '%', [50, 75, 90, 100, 125, 150, 200].map((z) => [z, z + '%']), (z) => setZoom(+z)),
      pick('Style', [['p', 'Normal text'], ...[1, 2, 3, 4, 5, 6].map((n) => ['h' + n, 'Heading ' + n])], (v) => run('formatBlock', v)),
      pick('Font', ['Arial', 'Calibri', 'Courier New', 'Georgia', 'Times New Roman', 'Verdana'].map((f) => [f, f]), (v) => run('fontName', v)),
      btn('−', 'Smaller', () => fontSize(size - 1)), h('span', null, size), btn('+', 'Larger', () => fontSize(size + 1)),
      btn('B', 'Bold (Ctrl+B)', () => run('bold'), { fontWeight: 700 }), btn('I', 'Italic (Ctrl+I)', () => run('italic'), { fontStyle: 'italic' }), btn('U', 'Underline (Ctrl+U)', () => run('underline'), { textDecoration: 'underline' }),
      colorButton('fore', 'A', 'Text color', fore), colorButton('hilite', '🖍', 'Highlight', hilite),
      btn('🔗', 'Link (Ctrl+K)', link), h('label', { key: 'img', title: 'Image', className: 'flex items-center cursor-pointer' }, '🖼', h('input', { type: 'file', accept: 'image/*', onChange: image, className: 'hidden' })),
      pick('Align', [['Left', 'Left'], ['Center', 'Center'], ['Right', 'Right'], ['Full', 'Justify']], (v) => run('justify' + v)),
      pick('Spacing', [['1', 'Single'], ['1.15', '1.15'], ['1.5', '1.5'], ['2', 'Double']], spacing),
      btn('☑', 'Checklist', checklist), btn('•', 'Bulleted list', () => run('insertUnorderedList')), btn('1.', 'Numbered list', () => run('insertOrderedList')),
      btn('⇤', 'Decrease indent', () => run('outdent')), btn('⇥', 'Increase indent', () => run('indent')), btn('T̶ₓ', 'Clear formatting', () => run('removeFormat')),
      colorButton('page', 'Page', 'Note background color', bg), menu && palette()),
    h('div', { className: 'fd-page rounded shadow', style: { backgroundColor: pageBg, color: textOn } },
      h('div', { ref: ed, className: 'fd-doc', style: { zoom: zoom / 100 }, contentEditable: true, suppressContentEditableWarning: true, spellCheck: spell, onInput: input, onKeyDown: keys, onClick: click, onMouseUp: () => { if (paint.current) { pasteFormat(); paint.current = null; } } }))),
    reading !== null && h(ImmersiveView, { background: pageBg, color: textOn, onClose: () => setReading(null) },
      h('div', { className: 'fd-doc fd-read', style: { zoom: zoom / 100 }, onClick: openLink, dangerouslySetInnerHTML: { __html: reading } })));
}
