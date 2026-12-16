'use strict';

/* =========================================================
   STATE
   ========================================================= */
let DATA = [];
let hasRendered = false;

const state = { q: '', type: 'all', stack: null, expanded: new Set(), view: 'comfortable', sort: 'default' };
const CHIP_LIMIT = 6;

/* =========================================================
   UTILITIES
   ========================================================= */
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

/* =========================================================
   ELEMENTS
   ========================================================= */
const listEl = $('#list');
const emptyEl = $('#empty');
const countEl = $('#resultCount');
const searchEl = $('#search');
const typeWrap = $('#typeFilters');
const stackWrap = $('#stackFilter');
const toastEl = $('#toast');
const toastMsg = $('#toastMsg');
const sortSelect = $('#sortSelect');
const viewBtns = $$('.seg [data-view]');
const siteHeader = $('#siteHeader');
const progressEl = $('#scrollProgress');
const backToTop = $('#backToTop');
const menuBtn = $('#menuBtn');
const mobileMenu = $('#mobileMenu');

/* =========================================================
   DATA
   ========================================================= */
async function refreshData() {
  const res = await fetch('/api/entries');
  if (!res.ok) throw new Error(`Failed to load entries (${res.status})`);
  DATA = await res.json();
}

/* =========================================================
   THEME
   ========================================================= */
const themeBtn = $('#themeBtn');
function syncThemeIcons() {
  const dark = document.documentElement.classList.contains('dark');
  themeBtn.querySelector('[data-icon="sun"]').style.display = dark ? '' : 'none';
  themeBtn.querySelector('[data-icon="moon"]').style.display = dark ? 'none' : '';
  themeBtn.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
}
themeBtn.addEventListener('click', () => {
  const dark = !document.documentElement.classList.contains('dark');
  document.documentElement.classList.toggle('dark', dark);
  try { localStorage.setItem('inv-theme', dark ? 'dark' : 'light'); } catch {}
  syncThemeIcons();
});
syncThemeIcons();

/* =========================================================
   TOAST
   ========================================================= */
let toastTimer;
function showToast(msg) {
  toastMsg.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2000);
}

/* =========================================================
   STATS
   ========================================================= */
function animateCount(el, target) {
  if (!el) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || target === 0) { el.textContent = target; return; }
  const start = performance.now(), dur = 700;
  (function tick(now) {
    const p = Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(target * e);
    if (p < 1) requestAnimationFrame(tick);
  })(start);
}
function renderStats() {
  const allTech = new Set();
  DATA.forEach((d) => d.stack.forEach((s) => allTech.add(s)));
  const nextCount = DATA.filter((d) => d.stack.some((s) => s.startsWith('Next.js'))).length;
  const tsCount = DATA.filter((d) => d.stack.some((s) => /typescript/i.test(s))).length;
  animateCount($('[data-stat="apps"]'), DATA.length);
  animateCount($('[data-stat="tech"]'), allTech.size);
  animateCount($('[data-stat="next"]'), nextCount);
  animateCount($('[data-stat="ts"]'), tsCount);
  $$('[data-chip="apps"]').forEach((el) => { el.textContent = DATA.length; });
}

/* =========================================================
   FILTERS
   ========================================================= */
function getTypes() { return ['all', ...Array.from(new Set(DATA.map((d) => d.type)))]; }

function renderTypeFilters() {
  typeWrap.innerHTML = getTypes().map((t) => {
    const label = t === 'all' ? 'All types' : t;
    return `<button type="button" data-type="${esc(t)}" class="type-chip">${esc(label)}</button>`;
  }).join('');
  syncTypeFilters();
}
function syncTypeFilters() {
  typeWrap.querySelectorAll('.type-chip').forEach((btn) => btn.classList.toggle('chip-active', btn.dataset.type === state.type));
}
typeWrap.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-type]');
  if (!btn) return;
  state.type = btn.dataset.type;
  render();
});

function renderStackFilter() {
  if (!state.stack) { stackWrap.hidden = true; stackWrap.innerHTML = ''; return; }
  stackWrap.hidden = false;
  stackWrap.innerHTML = `
    <span class="eyebrow">Stack</span>
    <button type="button" id="clearStack" class="stack-pill chip-active">
      ${esc(state.stack)} <svg class="icon"><use href="#i-x"/></svg>
    </button>`;
  $('#clearStack').addEventListener('click', () => { state.stack = null; renderStackFilter(); render(); });
}

/* =========================================================
   SORT + MATCH + RENDER
   ========================================================= */
function sorted(list) {
  const arr = list.slice();
  if (state.sort === 'name') arr.sort((a, b) => a.name.localeCompare(b.name));
  else if (state.sort === 'type') arr.sort((a, b) => a.type.localeCompare(b.type) || a.name.localeCompare(b.name));
  else if (state.sort === 'stack') arr.sort((a, b) => b.stack.length - a.stack.length);
  return arr;
}

function matches(entry) {
  if (state.type !== 'all' && entry.type !== state.type) return false;
  if (state.stack && !entry.stack.includes(state.stack)) return false;
  if (!state.q) return true;
  const q = state.q.toLowerCase();
  return (entry.name + ' ' + entry.type + ' ' + entry.purpose + ' ' + entry.stack.join(' ')).toLowerCase().includes(q);
}

function cardHTML(entry, index) {
  const expanded = state.expanded.has(entry.id);
  const showAll = expanded || entry.stack.length <= CHIP_LIMIT;
  const visible = showAll ? entry.stack : entry.stack.slice(0, CHIP_LIMIT);
  const hidden = entry.stack.length - visible.length;

  const chips = visible.map((s) => `<button type="button" data-stack="${esc(s)}" class="stack-chip">${esc(s)}</button>`).join('');

  const toggle = entry.stack.length > CHIP_LIMIT ? `
    <button type="button" data-expand="${esc(entry.id)}" class="stack-toggle${expanded ? ' open' : ''}">
      ${expanded ? 'Show less' : '+' + hidden + ' more'}
      <svg class="icon"><use href="#i-chevron"/></svg>
    </button>` : '';

  const badge = entry.custom ? `<span class="badge-custom"><svg class="icon"><use href="#i-spark"/></svg>custom</span>` : '';

  const del = entry.custom ? `
    <button type="button" data-del="${esc(entry.id)}" class="iconbtn danger" title="Delete entry" aria-label="Delete ${esc(entry.name)}">
      <svg class="icon"><use href="#i-trash"/></svg>
    </button>` : '';

  return `
  <article class="card">
    <div class="card-inner">
      <div class="card-index">${String(index + 1).padStart(2, '0')}</div>
      <div class="card-body">
        <div class="card-head">
          <div class="card-title">
            <h3>${esc(entry.name)}</h3>
            ${badge}
          </div>
          <div class="card-actions">
            ${del}
            <button type="button" data-copy="${esc(entry.id)}" class="iconbtn" title="Copy as Markdown row" aria-label="Copy ${esc(entry.name)}">
              <svg class="icon"><use href="#i-copy"/></svg>
            </button>
          </div>
        </div>
        <span class="type-tag"><svg class="icon"><use href="#i-window"/></svg> ${esc(entry.type)}</span>
        <p class="card-purpose">${esc(entry.purpose)}</p>
        <div class="card-stack">
          <div class="stack-head">
            <svg class="icon"><use href="#i-layers"/></svg>
            <span class="eyebrow">Stack</span>
            <span class="eyebrow">· ${entry.stack.length}</span>
          </div>
          <div class="stack-tags">${chips}${toggle}</div>
        </div>
      </div>
    </div>
  </article>`;
}

function render({ revealFirst = false } = {}) {
  const results = sorted(DATA.filter(matches));
  listEl.innerHTML = results.map((e, i) => cardHTML(e, i)).join('');

  const hasResults = results.length > 0;
  emptyEl.hidden = hasResults;
  listEl.hidden = !hasResults;
  countEl.textContent = results.length + (results.length === 1 ? ' result' : ' results');
  syncTypeFilters();

  if (revealFirst) {
    listEl.querySelectorAll('.card').forEach((c) => c.classList.add('reveal'));
    revealNow(listEl);
    hasRendered = true;
  }
}

/* =========================================================
   VIEW + SORT CONTROLS
   ========================================================= */
function setView(v) {
  state.view = v;
  listEl.classList.toggle('compact', v === 'compact');
  viewBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
}
viewBtns.forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

sortSelect.addEventListener('change', () => { state.sort = sortSelect.value; render(); });

/* =========================================================
   LIST EVENTS
   ========================================================= */
listEl.addEventListener('click', async (e) => {
  const stackBtn = e.target.closest('[data-stack]');
  if (stackBtn) { state.stack = stackBtn.dataset.stack; renderStackFilter(); render(); return; }

  const expandBtn = e.target.closest('[data-expand]');
  if (expandBtn) {
    const id = expandBtn.dataset.expand;
    state.expanded.has(id) ? state.expanded.delete(id) : state.expanded.add(id);
    render(); return;
  }

  const copyBtn = e.target.closest('[data-copy]');
  if (copyBtn) {
    const index = DATA.findIndex((d) => d.id === copyBtn.dataset.copy);
    const entry = DATA[index];
    if (entry) {
      const row = `| ${index + 1} | ${entry.name} | ${entry.type} | ${entry.purpose} | ${entry.stack.join(', ')} |`;
      copyText(row, 'Row copied as Markdown');
    }
    return;
  }

  const delBtn = e.target.closest('[data-del]');
  if (delBtn) {
    const entry = DATA.find((d) => d.id === delBtn.dataset.del);
    if (!entry || !entry.custom) return;
    if (!confirm(`Delete "${entry.name}" from the inventory?`)) return;
    try {
      const res = await fetch(`/api/entries/${encodeURIComponent(delBtn.dataset.del)}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 404) throw new Error(`Delete failed (${res.status})`);
      await refreshData();
      renderTypeFilters();
      renderStackFilter();
      render();
      renderStats();
      showToast('Entry deleted');
    } catch (err) {
      console.error('[delete] failed:', err);
      showToast('Delete failed — entry kept');
    }
  }
});

/* =========================================================
   SEARCH
   ========================================================= */
searchEl.addEventListener('input', (e) => { state.q = e.target.value.trim(); render(); });

$('#resetBtn').addEventListener('click', () => {
  state.q = ''; state.type = 'all'; state.stack = null;
  searchEl.value = '';
  renderStackFilter(); render();
});

/* =========================================================
   CLIPBOARD — robust, with off-screen visible textarea fallback
   ========================================================= */
async function copyText(text, msg) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(msg);
      return;
    } catch (err) {
      console.warn('[copyText] Clipboard API failed, falling back:', err);
    }
  }

  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:0;left:-9999px;width:1px;height:1px;opacity:1;font-size:16px;padding:0;border:0;outline:none';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  ta.setSelectionRange(0, ta.value.length);

  let ok = false;
  try { ok = document.execCommand('copy'); } catch (err) { console.error('[copyText] execCommand threw:', err); }
  document.body.removeChild(ta);

  showToast(ok ? msg : 'Copy failed — press Ctrl/Cmd+C');
}

/* ---- Copy whole table ---- */
$('#copyAllBtn').addEventListener('click', () => {
  const header = '| # | Name | Type | Purpose | Stack |';
  const divider = '|---|---|---|---|---|';
  const rows = sorted(DATA).map((d, i) => `| ${i + 1} | ${d.name} | ${d.type} | ${d.purpose} | ${d.stack.join(', ')} |`);
  copyText([header, divider, ...rows].join('\n'), 'Inventory table copied');
});

/* =========================================================
   PRINT
   ========================================================= */
$('#printBtn').addEventListener('click', () => {
  try {
    if (typeof window.print !== 'function') throw new Error('window.print is not a function');
    window.print();
  } catch (err) {
    console.error('[printBtn] print failed:', err);
    showToast('Print blocked here — use Ctrl/Cmd+P');
  }
});

/* =========================================================
   RESET CUSTOM
   ========================================================= */
$('#resetCustomBtn').addEventListener('click', async () => {
  const custom = DATA.filter((e) => e.custom);
  if (custom.length === 0) { showToast('No custom entries'); return; }
  if (!confirm(`Remove all ${custom.length} custom entries? Built-in records will remain.`)) return;
  try {
    await Promise.all(custom.map((e) => fetch(`/api/entries/${encodeURIComponent(e.id)}`, { method: 'DELETE' })));
    await refreshData();
    renderTypeFilters(); renderStackFilter(); render(); renderStats();
    showToast('Custom entries cleared');
  } catch (err) {
    console.error('[resetCustom] failed:', err);
    showToast('Reset failed — entries kept');
  }
});

/* =========================================================
   OPEN ADD MODAL (nav + hero + shortcut)
   ========================================================= */
$('#heroAdd').addEventListener('click', openCms);

/* =========================================================
   KEYBOARD SHORTCUTS
   ========================================================= */
document.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  const typing = tag === 'INPUT' || tag === 'TEXTAREA';
  if (e.key === '/' && !typing && !cmsModal.open) { e.preventDefault(); searchEl.focus(); searchEl.select(); }
  if (e.key === 'Escape') {
    if (document.activeElement === searchEl) { searchEl.value = ''; state.q = ''; searchEl.blur(); render(); }
    if (mobileMenu.classList.contains('open')) { mobileMenu.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); }
  }
  if (e.key === 'n' && !typing && !e.metaKey && !e.ctrlKey && !cmsModal.open) { e.preventDefault(); openCms(); }
});

/* =========================================================
   MARKDOWN PARSER (best-effort)
   ========================================================= */
function cleanInline(s) {
  return s.replace(/[`*_]/g, '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
}

function parseMarkdown(text) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');

  let name = '';
  for (const line of lines) {
    const m = line.match(/^#\s+(.+)/);
    if (m) { name = cleanInline(m[1]); break; }
  }

  let purpose = '';
  let inOverview = false;
  let buf = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const h = line.match(/^(#{1,6})\s+(.+)/);
    if (h) {
      const lvl = h[1].length;
      const title = h[2].toLowerCase();
      inOverview = lvl >= 2 && lvl <= 3 && /overview|about|introduction|description|summary/.test(title);
      continue;
    }
    if (!inOverview) continue;
    const t = line.trim();
    if (!t) { if (buf.length) break; continue; }
    if (/^[>|\-*#]/.test(t) || /^---/.test(t)) continue;
    buf.push(t);
    if (buf.join(' ').length > 600) break;
  }
  if (buf.length) purpose = cleanInline(buf.join(' '));
  else {
    let started = false; buf = [];
    for (const line of lines) {
      if (/^#\s+/.test(line)) { started = true; continue; }
      if (!started) continue;
      if (/^#{2,6}\s+/.test(line)) break;
      const t = line.trim();
      if (!t) { if (buf.length) break; continue; }
      if (/^[>|]/.test(t) || /^[-*]/.test(t)) continue;
      buf.push(t);
    }
    purpose = cleanInline(buf.join(' '));
  }

  const lower = text.toLowerCase();
  let type = 'Web app';
  if (/conference|summit|forum/.test(lower) && /single-page|spa|multi-route/.test(lower)) type = 'Conference SPA';
  else if (/multi-route single-page|single-page web application|single-page app|spa/.test(lower)) type = 'SPA';
  else if (/(android|kotlin|jetpack compose)/.test(lower)) type = 'Android collaborative app';
  else if (/boardroom|advisory board|board of directors/.test(lower) && /local-first|indexeddb/.test(lower)) type = 'Local-first executive advisory boardroom';
  else if (/white[- ]label/.test(lower) && /single[- ]file/.test(lower)) type = 'Single-file white-label AI studio';
  else if (/full-stack|express|server-side/.test(lower) && /image|creative|ad /.test(lower)) type = 'Full-stack ad localizer';
  else if (/qr code|qr generator|print[- ]ready sign/.test(lower)) type = 'QR generator & print sign engine';
  else if (/multi-agent|workbench|agent (system|architecture)/.test(lower)) type = 'Multi-agent workbench';
  else if (/local-first|indexeddb|browser(-| )persisted|client-side persistence/.test(lower)) type = 'Local-first web app';
  else if (/single[- ]file/.test(lower) && /vanilla javascript|zero dependenc/.test(lower)) type = 'Single-file app';
  else if (/portal/.test(lower)) type = 'Portal';
  else if (/dashboard/.test(lower)) type = 'Dashboard';
  else if (/api|server/.test(lower)) type = 'API';
  else if (/web application|web app|website|marketing site/.test(lower)) type = 'Web app';

  const stack = [];
  let inStack = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const h = line.match(/^#{1,5}\s+(.+)/);
    if (h) { inStack = /tech(nology)?\s*stack|stack|built with|technologies|tools|dependencies|framework/i.test(h[1]); continue; }
    if (!inStack) continue;

    if (line.trim().startsWith('|')) {
      const cells = line.split('|').map((c) => c.trim());
      if (cells.length < 3) continue;
      const col1 = cells[1], col2 = cells[2];
      if (!col1 || !col2) continue;
      if (/^[-: \s]+$/.test(col1)) continue;
      if (/^(layer|category|tool|technology|tech|name)$/i.test(cleanInline(col1))) continue;
      const clean = cleanInline(col2);
      if (clean && clean.length < 120) stack.push(clean);
      continue;
    }

    if (line.includes('\t')) {
      const cells = line.split('\t').map((c) => c.trim()).filter(Boolean);
      if (cells.length >= 2 && cells[0].length < 30 && cells[1].length < 200) {
        if (/^(layer|category|tool|technology|tech|name)$/i.test(cleanInline(cells[0]))) continue;
        const clean = cleanInline(cells[1]);
        if (clean && !/^[-: \s]+$/.test(clean)) stack.push(clean);
      }
      continue;
    }

    const bullet = line.match(/^\s*[-*]\s+\*\*([^*]+)\*\*\s*[:\-—]\s*(.+)/);
    if (bullet) {
      const clean = cleanInline(bullet[2]);
      if (clean && clean.length < 100) stack.push(clean);
      continue;
    }
  }

  const uniqueStack = [...new Set(stack)];
  return { name: name || 'Untitled entry', type, purpose, stack: uniqueStack };
}

/* =========================================================
   CMS MODAL
   ========================================================= */
const cmsModal = $('#cmsModal');
const cmsTabs = $$('.cms-tab');
const cmsPanels = { paste: $('[data-panel="paste"]'), file: $('[data-panel="file"]') };
const cmsPaste = $('#cmsPaste');
const cmsDrop = $('#cmsDrop');
const cmsFileInput = $('#cmsFile');
const cmsFileName = $('#cmsFileName');
const cmsPreview = $('#cmsPreview');
const cmsName = $('#cmsName');
const cmsType = $('#cmsType');
const cmsPurpose = $('#cmsPurpose');
const cmsStack = $('#cmsStack');
const cmsStackCount = $('#cmsStackCount');
const cmsSubmit = $('#cmsSubmit');
const cmsHint = $('#cmsHint');
let cmsInputText = '';

function openCms() {
  cmsInputText = '';
  cmsPaste.value = '';
  cmsFileName.hidden = true;
  cmsFileName.textContent = '';
  cmsPreview.hidden = true;
  cmsName.value = ''; cmsType.value = ''; cmsPurpose.value = ''; cmsStack.value = '';
  updateSubmitState();
  updateStackCount();
  cmsHint.textContent = 'Paste or drop a file, then parse.';
  setCmsTab('paste');
  cmsModal.showModal();
  setTimeout(() => cmsPaste.focus(), 50);
}

function closeCms() { cmsModal.close(); }

function setCmsTab(name) {
  cmsTabs.forEach((t) => { t.dataset.active = (t.dataset.tab === name) ? 'true' : 'false'; });
  Object.entries(cmsPanels).forEach(([k, el]) => { el.hidden = (k !== name); });
}

cmsTabs.forEach((t) => t.addEventListener('click', () => setCmsTab(t.dataset.tab)));

$('#addBtn').addEventListener('click', openCms);
$('#cmsClose').addEventListener('click', closeCms);
$('#cmsCancel').addEventListener('click', closeCms);
cmsModal.addEventListener('click', (e) => { if (e.target === cmsModal) closeCms(); });

$('#cmsBrowse').addEventListener('click', () => cmsFileInput.click());
cmsFileInput.addEventListener('change', async (e) => {
  const f = e.target.files?.[0];
  if (f) await handleFile(f);
  cmsFileInput.value = '';
});
['dragenter', 'dragover'].forEach((ev) => cmsDrop.addEventListener(ev, (e) => {
  e.preventDefault(); cmsDrop.classList.add('dragover');
}));
['dragleave', 'drop'].forEach((ev) => cmsDrop.addEventListener(ev, (e) => {
  e.preventDefault(); cmsDrop.classList.remove('dragover');
}));
cmsDrop.addEventListener('drop', async (e) => {
  const f = e.dataTransfer?.files?.[0];
  if (f) await handleFile(f);
});

async function handleFile(file) {
  if (!/\.(md|markdown)$/i.test(file.name) && !/markdown|text\/plain/.test(file.type)) {
    showToast('Please drop a .md file');
    return;
  }
  try {
    const text = await file.text();
    cmsInputText = text;
    cmsPaste.value = text;
    cmsFileName.textContent = file.name + ' · ' + (file.size / 1024).toFixed(1) + ' KB';
    cmsFileName.hidden = false;
    cmsHint.textContent = 'File loaded. Click Parse.';
  } catch { showToast('Could not read file'); }
}

$('#cmsParse').addEventListener('click', doParse);
$('#cmsReparse').addEventListener('click', doParse);

function doParse() {
  const text = (cmsPaste.value || cmsInputText || '').trim();
  if (!text) { showToast('Paste or upload some text first'); return; }
  const parsed = parseMarkdown(text);
  cmsName.value = parsed.name;
  cmsType.value = parsed.type;
  cmsPurpose.value = parsed.purpose;
  cmsStack.value = parsed.stack.join('\n');
  cmsPreview.hidden = false;
  updateStackCount();
  updateSubmitState();
  cmsHint.textContent = parsed.stack.length
    ? `Parsed ${parsed.stack.length} stack item${parsed.stack.length === 1 ? '' : 's'}. Review & edit.`
    : 'Parsed. No stack items found — add them manually.';
  setTimeout(() => cmsPreview.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 30);
}

function updateStackCount() {
  const count = cmsStack.value.split('\n').map((s) => s.trim()).filter(Boolean).length;
  cmsStackCount.textContent = count;
}
cmsStack.addEventListener('input', updateStackCount);

function updateSubmitState() {
  const ok = Boolean(cmsName.value.trim() && cmsType.value.trim() && cmsPurpose.value.trim());
  cmsSubmit.disabled = !ok;
  cmsSubmit.style.opacity = ok ? '1' : '.5';
  cmsSubmit.style.cursor = ok ? 'pointer' : 'not-allowed';
}
[cmsName, cmsType, cmsPurpose].forEach((el) => el.addEventListener('input', updateSubmitState));

cmsSubmit.addEventListener('click', async () => {
  const entry = {
    name: cmsName.value.trim(),
    type: cmsType.value.trim(),
    purpose: cmsPurpose.value.trim(),
    stack: cmsStack.value.split('\n').map((s) => s.trim()).filter(Boolean)
  };
  if (!entry.name || !entry.type || !entry.purpose) return;

  cmsSubmit.disabled = true;
  try {
    const res = await fetch('/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry)
    });
    if (!res.ok) throw new Error(`Save failed (${res.status})`);
    await refreshData();

    state.q = ''; state.type = 'all'; state.stack = null;
    searchEl.value = '';
    renderTypeFilters();
    renderStackFilter();
    render();
    renderStats();

    closeCms();
    showToast('Entry added to inventory');
  } catch (err) {
    console.error('[addEntry] failed:', err);
    showToast('Could not save entry');
    updateSubmitState();
  }
});

/* =========================================================
   SCROLL-DRIVEN UI — progress, sticky header, back-to-top, nav
   ========================================================= */
const navSections = ['insights', 'register', 'guide']
  .map((id) => document.getElementById(id))
  .filter(Boolean);

function updateActiveNav() {
  const y = window.scrollY + 130;
  let current = '';
  for (const sec of navSections) if (sec.offsetTop <= y) current = '#' + sec.id;
  $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.getAttribute('href') === current));
}

let ticking = false;
function onScroll() {
  const y = window.scrollY;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  progressEl.style.width = (max > 0 ? Math.min(100, (y / max) * 100) : 0) + '%';
  siteHeader.classList.toggle('scrolled', y > 8);
  backToTop.classList.toggle('show', y > 520);
  updateActiveNav();
}
window.addEventListener('scroll', () => {
  if (!ticking) { ticking = true; requestAnimationFrame(() => { onScroll(); ticking = false; }); }
}, { passive: true });

/* ---- Back to top (FAB + footer link) ---- */
[backToTop, $('#footerTop')].forEach((btn) => btn.addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
}));

/* =========================================================
   MOBILE MENU
   ========================================================= */
menuBtn.addEventListener('click', () => {
  const open = mobileMenu.classList.toggle('open');
  menuBtn.setAttribute('aria-expanded', String(open));
});
mobileMenu.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => {
  mobileMenu.classList.remove('open');
  menuBtn.setAttribute('aria-expanded', 'false');
}));

/* =========================================================
   SCROLL REVEAL
   ========================================================= */
const revealIO = 'IntersectionObserver' in window
  ? new IntersectionObserver((entries, obs) => {
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add('in'); obs.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 })
  : null;

function revealNow(scope) {
  const nodes = (scope || document).querySelectorAll('.reveal:not(.in)');
  if (!revealIO) { nodes.forEach((n) => n.classList.add('in')); return; }
  nodes.forEach((n) => revealIO.observe(n));
}

/* =========================================================
   INIT
   ========================================================= */
setView('comfortable');
revealNow(document);

refreshData()
  .then(() => {
    renderTypeFilters();
    renderStackFilter();
    render({ revealFirst: true });
    renderStats();
    onScroll();
  })
  .catch((err) => {
    console.error('[init] failed to load entries:', err);
    countEl.textContent = 'Could not load inventory';
    showToast('Failed to load inventory — is the server running?');
  });
