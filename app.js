(function () {
  'use strict';

  const PDFLib = window.PDFLib;
  const pdfjsLib = window.pdfjsLib;
  const Engine = window.PDFEngine;
  const I18N = window.PDFToolsI18n;

  if (pdfjsLib && pdfjsLib.GlobalWorkerOptions) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = './lib/pdf.worker.min.js';
  }

  // ---------- DevTools Shell (Sidebar, Search, Theme Sync) ----------
  function initDevToolsShell() {
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebar-overlay');
    const menuToggle = document.getElementById('menu-toggle');
    const sidebarMenu = document.getElementById('sidebar-menu');
    const searchInput = document.getElementById('sidebar-search');

    const setSidebar = (open) => {
      if (sidebar) sidebar.classList.toggle('active', open);
      if (overlay) overlay.classList.toggle('active', open);
      if (menuToggle) menuToggle.setAttribute('aria-expanded', String(open));
    };

    if (menuToggle) {
      menuToggle.addEventListener('click', () => {
        setSidebar(!(sidebar && sidebar.classList.contains('active')));
      });
    }
    if (overlay) {
      overlay.addEventListener('click', () => setSidebar(false));
    }
    if (sidebarMenu) {
      sidebarMenu.addEventListener('click', (e) => {
        if (e.target.closest('.menu-item')) setSidebar(false);
      });
    }

    const setDesktopCollapsed = (collapsed) => {
      document.documentElement.classList.toggle('sidebar-collapsed', collapsed);
      try { localStorage.setItem('sidebar_collapsed', collapsed ? '1' : '0'); } catch (_) {}
    };
    document.getElementById('sidebar-collapse-btn')?.addEventListener('click', () => setDesktopCollapsed(true));
    document.getElementById('sidebar-expand-btn')?.addEventListener('click', () => setDesktopCollapsed(false));

    // Ctrl+K / Cmd+K quick search
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (window.innerWidth <= 768) {
          setSidebar(true);
        } else if (document.documentElement.classList.contains('sidebar-collapsed')) {
          setDesktopCollapsed(false);
        }
        if (searchInput) {
          searchInput.focus();
          searchInput.select();
        }
      }
    });

    // Resizable sidebar
    const resizer = document.getElementById('sidebar-resizer');
    if (resizer && sidebar) {
      const DEFAULT_W = 310;
      const MIN_W = 180;
      const MAX_W = 480;
      const clampWidth = (w) => {
        const maxAllowed = Math.max(MIN_W, Math.min(MAX_W, window.innerWidth - 320));
        return Math.round(Math.min(maxAllowed, Math.max(MIN_W, w)));
      };
      const applySidebarWidth = (w, persist) => {
        const clamped = clampWidth(w);
        document.documentElement.style.setProperty('--sidebar-w', clamped + 'px');
        if (persist) {
          try { localStorage.setItem('sidebar_width', String(clamped)); } catch (_) {}
        }
        return clamped;
      };

      let dragging = false;
      let lastWidth = DEFAULT_W;
      resizer.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || window.innerWidth <= 768) return;
        e.preventDefault();
        dragging = true;
        lastWidth = sidebar.getBoundingClientRect().width;
        document.body.classList.add('sidebar-resizing');
        resizer.setPointerCapture?.(e.pointerId);
      });
      resizer.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        lastWidth = applySidebarWidth(e.clientX, false);
      });
      const stopDrag = (e) => {
        if (!dragging) return;
        dragging = false;
        document.body.classList.remove('sidebar-resizing');
        resizer.releasePointerCapture?.(e.pointerId);
        applySidebarWidth(lastWidth, true);
      };
      resizer.addEventListener('pointerup', stopDrag);
      resizer.addEventListener('pointercancel', stopDrag);
      resizer.addEventListener('dblclick', () => applySidebarWidth(DEFAULT_W, true));
    }

    // Sidebar filter
    const normalize = (s) => String(s || '').toLowerCase().normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

    const filterMenu = () => {
      if (!sidebarMenu || !searchInput) return;
      const q = normalize(searchInput.value.trim());
      let visible = 0;
      sidebarMenu.querySelectorAll('.menu-group').forEach((group) => {
        let groupVisible = 0;
        group.querySelectorAll('.menu-item').forEach((item) => {
          const show = !q || (item.dataset.search || '').includes(q);
          item.hidden = !show;
          if (show) groupVisible++;
        });
        group.hidden = groupVisible === 0;
        visible += groupVisible;
      });
      const empty = sidebarMenu.querySelector('.menu-empty');
      if (empty) empty.hidden = visible > 0;
    };

    if (searchInput && sidebarMenu) {
      searchInput.addEventListener('input', filterMenu);
      searchInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          const first = [...sidebarMenu.querySelectorAll('.menu-group .menu-item')]
            .find((item) => !item.hidden && !item.closest('.menu-group').hidden);
          if (first) {
            e.preventDefault();
            window.location.href = first.getAttribute('href');
          }
        } else if (e.key === 'Escape') {
          searchInput.value = '';
          filterMenu();
        }
      });
    }

    // Light / Dark theme toggle synced with hotroso.github.io
    const themeBtn = document.getElementById('theme-toggle');
    const syncThemeBtn = () => {
      if (!themeBtn) return;
      const isDark = document.documentElement.dataset.theme === 'dark';
      themeBtn.textContent = isDark ? '☀️' : '🌙';
      const label = isDark ? 'Switch to light mode' : 'Switch to dark mode';
      themeBtn.setAttribute('aria-label', label);
      themeBtn.setAttribute('title', label);
    };
    syncThemeBtn();
    themeBtn?.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem('theme', next); } catch (_) {}
      syncThemeBtn();
    });
  }

  // ---------- PDF Application State ----------
  const state = {
    lang: detectInitialLang(),
    activeMode: 'merge', // 'merge' | 'split' | 'organize'

    mergeFiles: [],
    mergeView: 'files', // 'files' | 'pages'
    mergePages: [],

    splitDoc: null,
    splitSubMode: 'extract', // 'extract' | 'groups' | 'everyn'
    splitSelected: new Set(),

    orgDoc: null,
    orgPages: [],

    i2pImages: [], // [{ uid, name, size, file, previewUrl, width, height, rotateDelta }]
    p2iDoc: null,
    proDoc: null,

    thumbCache: new Map(),
    renderQueue: [],
    renderingActive: false,
    observer: null,
    thumbSize: detectInitialThumbSize(),

    results: [],
    zipResult: null,
  };

  function detectInitialThumbSize() {
    try {
      const saved = localStorage.getItem('pdf_tools_thumb_size');
      if (saved === 'sm' || saved === 'md' || saved === 'lg') return saved;
    } catch (_) {}
    return 'md';
  }

  function applyThumbSizeClasses() {
    const cls = `thumb-${state.thumbSize}`;
    ['mergePageGrid', 'splitPageGrid', 'orgPageGrid', 'i2pGrid'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.classList.remove('thumb-sm', 'thumb-md', 'thumb-lg');
      el.classList.add(cls);
    });
    document.querySelectorAll('.thumb-size-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-thumb-size') === state.thumbSize);
    });
  }

  let idCounter = 1;
  const nextId = (prefix) => `${prefix}_${idCounter++}`;
  const thumbCanvas = document.createElement('canvas');

  // Default language is English ('en'), matching hotroso.github.io
  function detectInitialLang() {
    try {
      const saved = localStorage.getItem('pdf_tools_lang');
      if (saved === 'en' || saved === 'vi') return saved;
    } catch (_) {}
    return 'en';
  }

  // ---------- i18n Helpers ----------
  function t(key, vars) {
    const dict = I18N[state.lang] || I18N.en;
    let str = dict[key] !== undefined ? dict[key] : (I18N.en[key] || key);
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
      }
    }
    return str;
  }

  function applyTranslations() {
    document.documentElement.lang = state.lang;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      el.textContent = t(key);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      el.setAttribute('placeholder', t(key));
    });
    const langBtn = document.getElementById('langToggleBtn');
    if (langBtn) {
      langBtn.setAttribute('aria-label', t('langTitle'));
      langBtn.setAttribute('title', t('langTitle'));
    }

    renderMergeUI();
    renderSplitMeta();
    updateSplitActionLabel();
    renderSplitGrid();
    renderOrgMeta();
    updateOrgSummaryAndAction();
    renderOrgGrid();
    renderI2pUI();
    renderP2iMeta();
    renderProMeta();
  }

  // ---------- Formatting & Download Helpers ----------
  function formatBytes(bytes) {
    if (!bytes) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    let val = bytes;
    let idx = 0;
    while (val >= 1024 && idx < units.length - 1) {
      val /= 1024;
      idx++;
    }
    return `${val < 10 && idx > 0 ? val.toFixed(1) : Math.round(val)} ${units[idx]}`;
  }

  function formatCompactRanges(nums) {
    if (!nums || nums.length === 0) return '';
    const sorted = Array.from(new Set(nums)).sort((a, b) => a - b);
    const parts = [];
    let start = sorted[0];
    let prev = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] === prev + 1) {
        prev = sorted[i];
      } else {
        parts.push(start === prev ? `${start}` : `${start}-${prev}`);
        start = prev = sorted[i];
      }
    }
    parts.push(start === prev ? `${start}` : `${start}-${prev}`);
    return parts.join(', ');
  }

  function sanitizePdfFilename(name, fallback) {
    let clean = (name || '').trim().replace(/[\\/:*?"<>|]/g, '_');
    if (!clean) clean = fallback || 'output.pdf';
    if (!/\.pdf$/i.test(clean)) clean += '.pdf';
    return clean;
  }

  function baseNameWithoutExt(name) {
    return (name || 'document').replace(/\.pdf$/i, '');
  }

  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  }

  function canShareFileObject(filename, blob) {
    try {
      if (typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
        return false;
      }
      const file = new File([blob], filename, { type: blob.type || 'application/pdf' });
      return navigator.canShare({ files: [file] });
    } catch (_) {
      return false;
    }
  }

  async function shareFileObject(filename, blob) {
    try {
      const file = new File([blob], filename, { type: blob.type || 'application/pdf' });
      await navigator.share({ files: [file], title: filename });
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      triggerBlobDownload(blob, filename);
    }
  }

  // ---------- Alerts & Loading ----------
  function showAlert(msg) {
    const banner = document.getElementById('alertBanner');
    document.getElementById('alertText').textContent = msg;
    banner.classList.remove('hidden');
    banner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function hideAlert() {
    document.getElementById('alertBanner').classList.add('hidden');
  }

  function setLoading(visible, msg) {
    const overlay = document.getElementById('loadingOverlay');
    const label = document.getElementById('loadingText');
    if (visible) {
      label.textContent = msg || t('processing');
      overlay.classList.remove('hidden');
    } else {
      overlay.classList.add('hidden');
    }
  }

  function mapEngineError(err, filename, totalPages) {
    const code = err && err.code;
    if (code === 'PDF_ENCRYPTED') return t('errEncrypted', { name: filename || '' });
    if (code === 'PDF_INVALID') return t('errCorrupt', { name: filename || '' });
    if (code === 'SYNTAX_ERROR' || code === 'EMPTY_RANGE') {
      return t('errRangeSyntax', { detail: err.detail || '' });
    }
    if (code === 'OUT_OF_RANGE') {
      return t('errRangeBounds', { detail: err.detail || '', total: totalPages || '' });
    }
    return t('errGeneric', { msg: err && err.message ? err.message : String(err) });
  }

  // ---------- PDF Reading & Thumbnail Engine ----------
  async function loadPdfFromBytes(name, bytes) {
    let pdfLibDoc;
    try {
      pdfLibDoc = await Engine.loadPdfDocument(PDFLib, bytes);
    } catch (err) {
      err.customMsg = mapEngineError(err, name);
      throw err;
    }

    const pageCount = pdfLibDoc.getPageCount();
    if (pageCount < 1) {
      const err = new Error('Empty PDF');
      err.customMsg = t('errCorrupt', { name });
      throw err;
    }

    // Pass a copy to pdf.js because worker transfer can detach the buffer
    let pdfJsDoc = null;
    try {
      const task = pdfjsLib.getDocument({ data: bytes.slice() });
      pdfJsDoc = await task.promise;
    } catch (_) {
      pdfJsDoc = null;
    }

    return {
      id: nextId('doc'),
      name,
      size: bytes.byteLength,
      bytes,
      pageCount,
      pdfJsDoc,
    };
  }

  async function readAndValidatePdf(file) {
    const isPdfMime = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (!isPdfMime) {
      const err = new Error('Not a PDF');
      err.customMsg = t('errNotPdf', { name: file.name });
      throw err;
    }

    const buffer = await file.arrayBuffer();
    return await loadPdfFromBytes(file.name, new Uint8Array(buffer));
  }

  function disposeDocument(doc) {
    if (!doc) return;
    const prefix = `${doc.id}:`;
    for (const key of state.thumbCache.keys()) {
      if (key.startsWith(prefix)) state.thumbCache.delete(key);
    }
    state.renderQueue = state.renderQueue.filter((item) => item.docId !== doc.id);
    if (doc.pdfJsDoc && typeof doc.pdfJsDoc.destroy === 'function') {
      try { doc.pdfJsDoc.destroy(); } catch (_) {}
    }
  }

  function ensureObserver() {
    if (state.observer) return state.observer;
    if (typeof IntersectionObserver === 'undefined') return null;

    state.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const container = entry.target;
          const img = container.querySelector('img');
          if (!img) continue;
          const docId = container.getAttribute('data-doc-id');
          const pageNum = Number(container.getAttribute('data-page-num'));
          state.observer.unobserve(container);
          enqueueThumbRender(docId, pageNum, img);
        }
      },
      { root: null, rootMargin: '360px 0px', threshold: 0.01 }
    );
    return state.observer;
  }

  function findDocById(docId) {
    if (state.splitDoc && state.splitDoc.id === docId) return state.splitDoc;
    if (state.orgDoc && state.orgDoc.id === docId) return state.orgDoc;
    return state.mergeFiles.find((d) => d.id === docId) || null;
  }

  function attachLazyThumb(containerEl, imgEl, placeholderEl, docId, pageNum) {
    const key = `${docId}:${pageNum}`;
    const cached = state.thumbCache.get(key);
    if (cached) {
      imgEl.src = cached;
      imgEl.classList.remove('hidden');
      if (placeholderEl) placeholderEl.classList.add('hidden');
      return;
    }

    // Observe the visible containerEl (never the hidden imgEl whose display:none prevents IntersectionObserver from firing)
    containerEl.setAttribute('data-doc-id', docId);
    containerEl.setAttribute('data-page-num', String(pageNum));

    const obs = ensureObserver();
    if (obs) obs.observe(containerEl);
    else enqueueThumbRender(docId, pageNum, imgEl);
  }

  function enqueueThumbRender(docId, pageNum, imgEl) {
    const key = `${docId}:${pageNum}`;
    if (state.thumbCache.has(key)) {
      applyThumbToImg(imgEl, state.thumbCache.get(key));
      return;
    }
    if (!state.renderQueue.some((q) => q.key === key && q.imgEl === imgEl)) {
      state.renderQueue.push({ key, docId, pageNum, imgEl });
    }
    if (!state.renderingActive) {
      processRenderQueue();
    }
  }

  function applyThumbToImg(imgEl, dataUrl) {
    if (!imgEl || !imgEl.isConnected) return;
    imgEl.src = dataUrl;
    imgEl.classList.remove('hidden');
    const placeholder = imgEl.parentElement && imgEl.parentElement.querySelector('.thumb-placeholder');
    if (placeholder) placeholder.classList.add('hidden');
  }

  async function processRenderQueue() {
    state.renderingActive = true;
    try {
      while (state.renderQueue.length > 0) {
        const job = state.renderQueue.shift();
        if (!job.imgEl || !job.imgEl.isConnected) continue;

        if (state.thumbCache.has(job.key)) {
          applyThumbToImg(job.imgEl, state.thumbCache.get(job.key));
          continue;
        }

        const doc = findDocById(job.docId);
        if (!doc || !doc.pdfJsDoc) continue;

        try {
          const page = await doc.pdfJsDoc.getPage(job.pageNum);
          const unscaled = page.getViewport({ scale: 1 });
          const targetPx = window.innerWidth > 768 ? 360 : 240;
          const scale = Math.min(1.8, Math.max(0.25, targetPx / Math.max(unscaled.width, 1)));
          const viewport = page.getViewport({ scale });

          thumbCanvas.width = Math.max(1, Math.floor(viewport.width));
          thumbCanvas.height = Math.max(1, Math.floor(viewport.height));
          const ctx = thumbCanvas.getContext('2d', { alpha: false });
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, thumbCanvas.width, thumbCanvas.height);

          await page.render({ canvasContext: ctx, viewport }).promise;
          const dataUrl = thumbCanvas.toDataURL('image/jpeg', 0.78);
          state.thumbCache.set(job.key, dataUrl);
          applyThumbToImg(job.imgEl, dataUrl);
          if (typeof page.cleanup === 'function') page.cleanup();
        } catch (_) {}

        await new Promise((r) => setTimeout(r, 0));
      }
    } finally {
      thumbCanvas.width = 1;
      thumbCanvas.height = 1;
      state.renderingActive = false;
    }
  }

  // ---------- High-Res Page Preview Modal ----------
  async function openPagePreview(docId, pageNum, extraRotation) {
    const doc = findDocById(docId);
    if (!doc || !doc.pdfJsDoc) return;

    const modal = document.getElementById('previewModal');
    const title = document.getElementById('previewModalTitle');
    const canvas = document.getElementById('previewCanvas');

    title.textContent = t('previewTitle', { n: pageNum });
    modal.classList.remove('hidden');

    try {
      const page = await doc.pdfJsDoc.getPage(pageNum);
      const rot = (page.rotate + (extraRotation || 0)) % 360;
      const unscaled = page.getViewport({ scale: 1, rotation: rot });
      const maxWidth = Math.min(720, window.innerWidth - 64) * Math.min(window.devicePixelRatio || 1, 2);
      const scale = Math.min(2.2, Math.max(0.5, maxWidth / Math.max(unscaled.width, 1)));
      const viewport = page.getViewport({ scale, rotation: rot });

      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport }).promise;
      if (typeof page.cleanup === 'function') page.cleanup();
    } catch (_) {}
  }

  function closePagePreview() {
    const modal = document.getElementById('previewModal');
    const canvas = document.getElementById('previewCanvas');
    modal.classList.add('hidden');
    canvas.width = 1;
    canvas.height = 1;
  }

  // ---------- Pointer-Based Touch & Desktop Reorder ----------
  function attachPointerReorder(handleEl, itemEl, containerEl, itemSelector, onCommit, options) {
    const opts = options || {};

    const startTracking = (ev, immediate) => {
      if (ev.button !== 0 && ev.pointerType === 'mouse') return;
      if (immediate) ev.preventDefault();

      const items = Array.from(containerEl.querySelectorAll(itemSelector));
      const fromIndex = items.indexOf(itemEl);
      if (fromIndex === -1) return;

      const startX = ev.clientX;
      const startY = ev.clientY;
      let active = immediate;
      let currentIndex = fromIndex;
      const scrollHost = document.getElementById('content');

      if (active) itemEl.classList.add('dragging');

      const onMove = (moveEv) => {
        if (!active) {
          const dist = Math.hypot(moveEv.clientX - startX, moveEv.clientY - startY);
          if (dist < 6) return;
          active = true;
          itemEl.classList.add('dragging');
          containerEl.dataset.justDragged = '1';
        }

        // Auto-scroll desktop container when dragging near top/bottom edge
        if (scrollHost) {
          const rect = scrollHost.getBoundingClientRect();
          if (moveEv.clientY < rect.top + 64) scrollHost.scrollTop -= 18;
          else if (moveEv.clientY > rect.bottom - 64) scrollHost.scrollTop += 18;
        }

        const target = document.elementFromPoint(moveEv.clientX, moveEv.clientY);
        if (!target) return;
        const overItem = target.closest(itemSelector);
        if (!overItem || overItem.parentElement !== containerEl || overItem === itemEl) return;

        const siblings = Array.from(containerEl.querySelectorAll(itemSelector));
        const overIndex = siblings.indexOf(overItem);
        if (overIndex === -1) return;

        if (overIndex < currentIndex) {
          containerEl.insertBefore(itemEl, overItem);
        } else {
          containerEl.insertBefore(itemEl, overItem.nextSibling);
        }
        currentIndex = Array.from(containerEl.querySelectorAll(itemSelector)).indexOf(itemEl);
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
        itemEl.classList.remove('dragging');
        if (active) {
          setTimeout(() => { delete containerEl.dataset.justDragged; }, 60);
          if (currentIndex !== fromIndex) {
            onCommit(fromIndex, currentIndex);
          }
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    };

    handleEl.addEventListener('pointerdown', (ev) => startTracking(ev, true));

    if (opts.allowCardMouseDrag) {
      itemEl.addEventListener('pointerdown', (ev) => {
        if (ev.pointerType !== 'mouse') return;
        if (ev.target.closest('button, input, select, a, .drag-handle')) return;
        startTracking(ev, false);
      });
    }
  }

  function moveArrayItem(arr, fromIdx, toIdx) {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= arr.length || toIdx >= arr.length) return;
    const [item] = arr.splice(fromIdx, 1);
    arr.splice(toIdx, 0, item);
  }

  function bindDropZone(zoneEl, inputEl, onFiles) {
    zoneEl.addEventListener('dragover', (e) => {
      e.preventDefault();
      zoneEl.classList.add('drag-over');
    });
    zoneEl.addEventListener('dragleave', () => {
      zoneEl.classList.remove('drag-over');
    });
    zoneEl.addEventListener('drop', (e) => {
      e.preventDefault();
      zoneEl.classList.remove('drag-over');
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        onFiles(e.dataTransfer.files);
      }
    });
    inputEl.addEventListener('change', () => {
      if (inputEl.files && inputEl.files.length > 0) {
        onFiles(inputEl.files);
        inputEl.value = '';
      }
    });
  }

  function switchMode(mode) {
    state.activeMode = mode;
    hideAlert();

    document.querySelectorAll('.mode-tab').forEach((btn) => {
      const isActive = btn.getAttribute('data-mode') === mode;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });

    document.querySelectorAll('.tool-panel').forEach((panel) => {
      panel.classList.toggle('hidden', panel.id !== `panel-${mode}`);
      panel.classList.toggle('active', panel.id === `panel-${mode}`);
    });
  }

  // ---------- MERGE MODE ----------
  async function handleMergeFilesAdded(fileList) {
    hideAlert();
    setLoading(true);
    try {
      for (const file of Array.from(fileList)) {
        try {
          const doc = await readAndValidatePdf(file);
          doc.rangeExpr = '';
          state.mergeFiles.push(doc);
          for (let i = 0; i < doc.pageCount; i++) {
            state.mergePages.push({
              uid: nextId('mp'),
              docId: doc.id,
              docName: doc.name,
              pageIndex: i,
              rotateDelta: 0,
            });
          }
        } catch (err) {
          showAlert(err.customMsg || mapEngineError(err, file.name));
        }
      }
    } finally {
      setLoading(false);
      renderMergeUI();
    }
  }

  function syncMergePagesFromFiles() {
    const pages = [];
    for (const doc of state.mergeFiles) {
      const parsed = Engine.parsePageRange(doc.rangeExpr, doc.pageCount, { dedupe: false });
      const target = !parsed.errorCode ? parsed.pages : Array.from({ length: doc.pageCount }, (_, i) => i + 1);
      for (const p of target) {
        pages.push({
          uid: nextId('mp'),
          docId: doc.id,
          docName: doc.name,
          pageIndex: p - 1,
          rotateDelta: 0,
        });
      }
    }
    state.mergePages = pages;
  }

  function renderMergeUI() {
    const dropZone = document.getElementById('mergeDropZone');
    const workspace = document.getElementById('mergeWorkspace');
    const fileListEl = document.getElementById('mergeFileList');
    const pageGridEl = document.getElementById('mergePageGrid');
    const statsEl = document.getElementById('mergeStatsBar');
    const byFileBtn = document.getElementById('mergeViewByFileBtn');
    const byPageBtn = document.getElementById('mergeViewByPageBtn');

    if (state.mergeFiles.length === 0) {
      dropZone.classList.remove('hidden');
      workspace.classList.add('hidden');
      fileListEl.innerHTML = '';
      pageGridEl.innerHTML = '';
      return;
    }

    dropZone.classList.add('hidden');
    workspace.classList.remove('hidden');

    byFileBtn.classList.toggle('active', state.mergeView === 'files');
    byPageBtn.classList.toggle('active', state.mergeView === 'pages');
    fileListEl.classList.toggle('hidden', state.mergeView !== 'files');
    pageGridEl.classList.toggle('hidden', state.mergeView !== 'pages');
    document.getElementById('mergeThumbSizeGroup')?.classList.toggle('hidden', state.mergeView !== 'pages');

    const totalPages = state.mergeView === 'pages'
      ? state.mergePages.length
      : state.mergeFiles.reduce((acc, d) => acc + d.pageCount, 0);
    statsEl.textContent = t('mergeStats', { files: state.mergeFiles.length, pages: totalPages });

    if (state.mergeView === 'files') {
      renderMergeFileRows(fileListEl);
    } else {
      renderMergePageCards(pageGridEl);
    }
  }

  function renderMergeFileRows(container) {
    container.innerHTML = '';
    state.mergeFiles.forEach((doc, idx) => {
      const row = document.createElement('div');
      row.className = 'file-row';

      const handle = document.createElement('span');
      handle.className = 'drag-handle';
      handle.title = 'Drag';
      handle.textContent = '⋮⋮';

      const thumbBox = document.createElement('div');
      thumbBox.className = 'file-thumb-mini';
      const ph = document.createElement('span');
      ph.className = 'thumb-placeholder';
      ph.textContent = 'PDF';
      const img = document.createElement('img');
      img.alt = doc.name;
      img.draggable = false;
      img.className = 'hidden';
      thumbBox.append(ph, img);
      attachLazyThumb(thumbBox, img, ph, doc.id, 1);

      const info = document.createElement('div');
      info.className = 'file-row-info';

      const title = document.createElement('div');
      title.className = 'file-row-title';
      title.textContent = `${idx + 1}. ${doc.name}`;

      const meta = document.createElement('div');
      meta.className = 'file-row-meta';
      meta.textContent = t('fileInfo', { pages: doc.pageCount, size: formatBytes(doc.size) });

      const rangeWrap = document.createElement('div');
      rangeWrap.className = 'file-range-wrap';
      const rangeLabel = document.createElement('label');
      rangeLabel.textContent = t('mergeRangeLabel');
      const rangeInput = document.createElement('input');
      rangeInput.type = 'text';
      rangeInput.value = doc.rangeExpr || '';
      rangeInput.placeholder = t('mergeRangePlaceholder');
      rangeInput.addEventListener('input', () => {
        doc.rangeExpr = rangeInput.value;
      });
      rangeWrap.append(rangeLabel, rangeInput);

      info.append(title, meta, rangeWrap);

      const actions = document.createElement('div');
      actions.className = 'file-row-actions';

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'icon-btn';
      upBtn.textContent = '▲';
      upBtn.title = t('moveEarlier');
      upBtn.disabled = idx === 0;
      upBtn.addEventListener('click', () => {
        moveArrayItem(state.mergeFiles, idx, idx - 1);
        syncMergePagesFromFiles();
        renderMergeUI();
      });

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'icon-btn';
      downBtn.textContent = '▼';
      downBtn.title = t('moveLater');
      downBtn.disabled = idx === state.mergeFiles.length - 1;
      downBtn.addEventListener('click', () => {
        moveArrayItem(state.mergeFiles, idx, idx + 1);
        syncMergePagesFromFiles();
        renderMergeUI();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-btn icon-btn-danger';
      delBtn.textContent = '✕';
      delBtn.title = t('removeFile');
      delBtn.addEventListener('click', () => {
        const [removed] = state.mergeFiles.splice(idx, 1);
        disposeDocument(removed);
        state.mergePages = state.mergePages.filter((p) => p.docId !== removed.id);
        renderMergeUI();
      });

      actions.append(upBtn, downBtn, delBtn);
      row.append(handle, thumbBox, info, actions);
      attachPointerReorder(handle, row, container, '.file-row', (from, to) => {
        moveArrayItem(state.mergeFiles, from, to);
        syncMergePagesFromFiles();
        renderMergeUI();
      });

      container.appendChild(row);
    });
  }

  function renderMergePageCards(container) {
    container.innerHTML = '';
    state.mergePages.forEach((spec, idx) => {
      const card = document.createElement('div');
      card.className = 'page-card reorderable';

      const thumbBox = createThumbBox(spec.docId, spec.pageIndex + 1, spec.rotateDelta, idx + 1);

      const srcLabel = document.createElement('div');
      srcLabel.className = 'page-card-source';
      srcLabel.textContent = `${spec.docName} • p.${spec.pageIndex + 1}`;

      const controls = document.createElement('div');
      controls.className = 'page-card-controls';

      const handle = document.createElement('span');
      handle.className = 'drag-handle';
      handle.textContent = '⋮⋮';

      const prevBtn = makeIconBtn('◀', t('moveEarlier'), idx === 0, () => {
        moveArrayItem(state.mergePages, idx, idx - 1);
        renderMergeUI();
      });
      const nextBtn = makeIconBtn('▶', t('moveLater'), idx === state.mergePages.length - 1, () => {
        moveArrayItem(state.mergePages, idx, idx + 1);
        renderMergeUI();
      });
      const rotBtn = makeIconBtn('↻', t('rotateRight'), false, () => {
        spec.rotateDelta = (spec.rotateDelta + 90) % 360;
        renderMergeUI();
      });
      const delBtn = makeIconBtn('✕', t('orgRemovePage'), false, () => {
        state.mergePages.splice(idx, 1);
        renderMergeUI();
      }, true);

      controls.append(handle, prevBtn, nextBtn, rotBtn, delBtn);
      card.append(thumbBox, srcLabel, controls);

      attachPointerReorder(handle, card, container, '.page-card', (from, to) => {
        moveArrayItem(state.mergePages, from, to);
        renderMergeUI();
      }, { allowCardMouseDrag: true });

      container.appendChild(card);
    });
  }

  async function runMerge() {
    hideAlert();
    if (state.mergeFiles.length === 0) {
      showAlert(t('mergeEmptyHint'));
      return;
    }

    const outName = sanitizePdfFilename(document.getElementById('mergeOutputName').value, 'merged.pdf');
    setLoading(true);

    try {
      let outBytes;
      let pageCount;

      if (state.mergeView === 'pages') {
        if (state.mergePages.length === 0) {
          showAlert(t('errNoPagesSelected'));
          return;
        }
        const sourceMap = new Map(state.mergeFiles.map((d) => [d.id, d.bytes]));
        outBytes = await Engine.buildOrganizedPdf(PDFLib, sourceMap, state.mergePages);
        pageCount = state.mergePages.length;
      } else {
        const sources = [];
        let total = 0;
        for (const doc of state.mergeFiles) {
          const parsed = Engine.parsePageRange(doc.rangeExpr, doc.pageCount, { dedupe: false });
          if (parsed.errorCode) {
            showAlert(mapEngineError({ code: parsed.errorCode, detail: parsed.detail }, doc.name, doc.pageCount));
            return;
          }
          sources.push({ bytes: doc.bytes, pages: parsed.pages });
          total += parsed.pages.length;
        }
        outBytes = await Engine.mergePdfDocuments(PDFLib, sources);
        pageCount = total;
      }

      presentSingleResult(outName, outBytes, pageCount);
    } catch (err) {
      showAlert(mapEngineError(err, 'PDF'));
    } finally {
      setLoading(false);
    }
  }

  // ---------- SPLIT / CUT MODE ----------
  async function handleSplitFilePicked(fileList) {
    const file = fileList[0];
    if (!file) return;
    hideAlert();
    setLoading(true);
    try {
      const doc = await readAndValidatePdf(file);
      disposeDocument(state.splitDoc);
      state.splitDoc = doc;
      state.splitSelected = new Set(Array.from({ length: doc.pageCount }, (_, i) => i + 1));
      document.getElementById('splitRangeInput').value = `1-${doc.pageCount}`;
      document.getElementById('splitGroupsInput').value = doc.pageCount > 1 ? `1-${Math.ceil(doc.pageCount / 2)}; ${Math.ceil(doc.pageCount / 2) + 1}-${doc.pageCount}` : '1';
      document.getElementById('splitEveryNInput').value = '1';

      renderSplitMeta();
      renderSplitGrid();
      updateSplitActionLabel();
    } catch (err) {
      showAlert(err.customMsg || mapEngineError(err, file.name));
    } finally {
      setLoading(false);
    }
  }

  function renderSplitMeta() {
    const drop = document.getElementById('splitDropZone');
    const ws = document.getElementById('splitWorkspace');
    if (!state.splitDoc) {
      drop.classList.remove('hidden');
      ws.classList.add('hidden');
      return;
    }
    drop.classList.add('hidden');
    ws.classList.remove('hidden');
    document.getElementById('splitFileName').textContent = state.splitDoc.name;
    document.getElementById('splitFileMeta').textContent = t('fileInfo', {
      pages: state.splitDoc.pageCount,
      size: formatBytes(state.splitDoc.size),
    });

    const notice = document.getElementById('splitLiteNotice');
    if (state.splitDoc.pageCount > 30) {
      notice.textContent = t('liteModeNotice', { pages: state.splitDoc.pageCount });
      notice.classList.remove('hidden');
    } else {
      notice.classList.add('hidden');
    }
  }

  function renderSplitGrid() {
    const grid = document.getElementById('splitPageGrid');
    const infoEl = document.getElementById('splitSelectedInfo');
    if (!state.splitDoc) {
      grid.innerHTML = '';
      return;
    }

    const total = state.splitDoc.pageCount;
    infoEl.textContent = t('splitSelectedInfo', { selected: state.splitSelected.size, total });
    grid.innerHTML = '';

    for (let p = 1; p <= total; p++) {
      const isSelected = state.splitSubMode === 'extract' && state.splitSelected.has(p);
      const card = document.createElement('div');
      card.className = 'page-card' + (state.splitSubMode === 'extract' ? ' selectable' : '') + (isSelected ? ' selected' : '');

      const thumbBox = createThumbBox(state.splitDoc.id, p, 0, p);
      if (state.splitSubMode === 'extract' && isSelected) {
        const status = document.createElement('span');
        status.className = 'page-status-badge badge-selected';
        status.textContent = '✓';
        thumbBox.appendChild(status);
      }

      if (state.splitSubMode === 'extract') {
        card.addEventListener('click', (e) => {
          if (e.target.closest('.page-zoom-btn')) return;
          if (state.splitSelected.has(p)) state.splitSelected.delete(p);
          else state.splitSelected.add(p);
          document.getElementById('splitRangeInput').value = formatCompactRanges(Array.from(state.splitSelected));
          renderSplitGrid();
          updateSplitActionLabel();
        });
      }

      card.appendChild(thumbBox);
      grid.appendChild(card);
    }
  }

  function updateSplitActionLabel() {
    const btn = document.getElementById('splitRunBtn');
    if (!state.splitDoc) return;
    const total = state.splitDoc.pageCount;

    if (state.splitSubMode === 'extract') {
      btn.textContent = t('splitActionExtract', { count: state.splitSelected.size });
    } else if (state.splitSubMode === 'groups') {
      const parsed = Engine.parseSplitGroups(document.getElementById('splitGroupsInput').value, total);
      const count = !parsed.errorCode ? parsed.groups.length : 0;
      btn.textContent = t('splitActionMulti', { count });
    } else {
      const n = Math.max(1, parseInt(document.getElementById('splitEveryNInput').value, 10) || 1);
      const count = Math.ceil(total / n);
      btn.textContent = t('splitActionMulti', { count });
    }
  }

  async function runSplit() {
    hideAlert();
    if (!state.splitDoc) return;
    const doc = state.splitDoc;
    const base = baseNameWithoutExt(doc.name);

    setLoading(true);
    try {
      if (state.splitSubMode === 'extract') {
        const rangeExpr = document.getElementById('splitRangeInput').value.trim();
        const parsed = Engine.parsePageRange(rangeExpr, doc.pageCount, { dedupe: false });
        if (parsed.errorCode || parsed.pages.length === 0) {
          if (state.splitSelected.size === 0) {
            showAlert(t('errNoPagesSelected'));
            return;
          }
          showAlert(mapEngineError({ code: parsed.errorCode || 'EMPTY_RANGE', detail: parsed.detail }, doc.name, doc.pageCount));
          return;
        }
        const parts = await Engine.splitPdfByGroups(PDFLib, doc.bytes, [parsed.pages]);
        presentSingleResult(`${base}_extracted.pdf`, parts[0].bytes, parts[0].pages.length);
        return;
      }

      let groups;
      if (state.splitSubMode === 'groups') {
        const parsed = Engine.parseSplitGroups(document.getElementById('splitGroupsInput').value, doc.pageCount);
        if (parsed.errorCode || parsed.groups.length === 0) {
          showAlert(mapEngineError({ code: parsed.errorCode || 'EMPTY_RANGE', detail: parsed.detail }, doc.name, doc.pageCount));
          return;
        }
        groups = parsed.groups;
      } else {
        const n = Math.max(1, parseInt(document.getElementById('splitEveryNInput').value, 10) || 1);
        groups = Engine.buildEveryNChunks(doc.pageCount, n);
      }

      const outputs = await Engine.splitPdfByGroups(PDFLib, doc.bytes, groups);
      const namedOutputs = outputs.map((item, idx) => {
        const pLabel = item.pages.length === 1
          ? `p${item.pages[0]}`
          : `p${item.pages[0]}-${item.pages[item.pages.length - 1]}`;
        return {
          name: `${base}_part${idx + 1}_${pLabel}.pdf`,
          bytes: item.bytes,
          pageCount: item.pages.length,
        };
      });

      if (namedOutputs.length === 1) {
        presentSingleResult(namedOutputs[0].name, namedOutputs[0].bytes, namedOutputs[0].pageCount);
      } else {
        presentMultiResults(`${base}_split.zip`, namedOutputs);
      }
    } catch (err) {
      showAlert(mapEngineError(err, doc.name, doc.pageCount));
    } finally {
      setLoading(false);
    }
  }

  // ---------- ORGANIZE / REMOVE MODE ----------
  async function handleOrgFilePicked(fileList) {
    const file = fileList[0];
    if (!file) return;
    hideAlert();
    setLoading(true);
    try {
      const doc = await readAndValidatePdf(file);
      disposeDocument(state.orgDoc);
      state.orgDoc = doc;
      state.orgPages = Array.from({ length: doc.pageCount }, (_, idx) => ({
        uid: nextId('op'),
        pageIndex: idx,
        origPageNum: idx + 1,
        removed: false,
        rotateDelta: 0,
      }));
      document.getElementById('orgRemoveInput').value = '';
      renderOrgMeta();
      updateOrgSummaryAndAction();
      renderOrgGrid();
    } catch (err) {
      showAlert(err.customMsg || mapEngineError(err, file.name));
    } finally {
      setLoading(false);
    }
  }

  function renderOrgMeta() {
    const drop = document.getElementById('orgDropZone');
    const ws = document.getElementById('orgWorkspace');
    if (!state.orgDoc) {
      drop.classList.remove('hidden');
      ws.classList.add('hidden');
      return;
    }
    drop.classList.add('hidden');
    ws.classList.remove('hidden');
    document.getElementById('orgFileName').textContent = state.orgDoc.name;
    document.getElementById('orgFileMeta').textContent = t('fileInfo', {
      pages: state.orgDoc.pageCount,
      size: formatBytes(state.orgDoc.size),
    });

    const notice = document.getElementById('orgLiteNotice');
    if (state.orgDoc.pageCount > 30) {
      notice.textContent = t('liteModeNotice', { pages: state.orgDoc.pageCount });
      notice.classList.remove('hidden');
    } else {
      notice.classList.add('hidden');
    }
  }

  function updateOrgSummaryAndAction() {
    if (!state.orgDoc) return;
    const total = state.orgPages.length;
    const kept = state.orgPages.filter((p) => !p.removed).length;
    const removed = total - kept;
    document.getElementById('orgRemainingInfo').textContent = t('orgRemainingInfo', { kept, total, removed });
    document.getElementById('orgRunBtn').textContent = t('orgActionBtn', { count: kept });
  }

  function renderOrgGrid() {
    const grid = document.getElementById('orgPageGrid');
    if (!state.orgDoc) {
      grid.innerHTML = '';
      return;
    }
    grid.innerHTML = '';

    state.orgPages.forEach((spec, idx) => {
      const card = document.createElement('div');
      card.className = 'page-card reorderable' + (spec.removed ? ' removed' : '');

      const thumbBox = createThumbBox(state.orgDoc.id, spec.origPageNum, spec.rotateDelta, spec.origPageNum);
      if (spec.removed) {
        const badge = document.createElement('span');
        badge.className = 'page-status-badge badge-removed';
        badge.textContent = t('orgMarkedRemove');
        thumbBox.appendChild(badge);
      }

      thumbBox.addEventListener('click', (e) => {
        if (grid.dataset.justDragged || e.target.closest('.page-zoom-btn')) return;
        spec.removed = !spec.removed;
        updateOrgSummaryAndAction();
        renderOrgGrid();
      });

      const controls = document.createElement('div');
      controls.className = 'page-card-controls';

      const handle = document.createElement('span');
      handle.className = 'drag-handle';
      handle.textContent = '⋮⋮';

      const prevBtn = makeIconBtn('◀', t('moveEarlier'), idx === 0, () => {
        moveArrayItem(state.orgPages, idx, idx - 1);
        renderOrgGrid();
      });
      const nextBtn = makeIconBtn('▶', t('moveLater'), idx === state.orgPages.length - 1, () => {
        moveArrayItem(state.orgPages, idx, idx + 1);
        renderOrgGrid();
      });
      const rotBtn = makeIconBtn('↻', t('rotateRight'), false, () => {
        spec.rotateDelta = (spec.rotateDelta + 90) % 360;
        renderOrgGrid();
      });
      const toggleBtn = makeIconBtn(
        spec.removed ? '↩' : '🗑️',
        spec.removed ? t('orgRestorePage') : t('orgRemovePage'),
        false,
        () => {
          spec.removed = !spec.removed;
          updateOrgSummaryAndAction();
          renderOrgGrid();
        },
        !spec.removed
      );

      controls.append(handle, prevBtn, nextBtn, rotBtn, toggleBtn);
      card.append(thumbBox, controls);

      attachPointerReorder(handle, card, grid, '.page-card', (from, to) => {
        moveArrayItem(state.orgPages, from, to);
        renderOrgGrid();
      }, { allowCardMouseDrag: true });

      grid.appendChild(card);
    });
  }

  async function runOrganize() {
    hideAlert();
    if (!state.orgDoc) return;
    const kept = state.orgPages.filter((p) => !p.removed);
    if (kept.length === 0) {
      showAlert(t('errAllPagesRemoved'));
      return;
    }

    setLoading(true);
    try {
      const sourceMap = new Map([[state.orgDoc.id, state.orgDoc.bytes]]);
      const pageSpecs = kept.map((p) => ({
        docId: state.orgDoc.id,
        pageIndex: p.pageIndex,
        rotateDelta: p.rotateDelta,
      }));
      const outBytes = await Engine.buildOrganizedPdf(PDFLib, sourceMap, pageSpecs);
      const base = baseNameWithoutExt(state.orgDoc.name);
      presentSingleResult(`${base}_edited.pdf`, outBytes, kept.length);
    } catch (err) {
      showAlert(mapEngineError(err, state.orgDoc.name, state.orgDoc.pageCount));
    } finally {
      setLoading(false);
    }
  }

  // ---------- Shared Card Builder Helpers ----------
  function createThumbBox(docId, origPageNum, rotateDelta, badgeNum) {
    const thumbBox = document.createElement('div');
    thumbBox.className = 'page-thumb-box';

    const badge = document.createElement('span');
    badge.className = 'page-badge';
    badge.textContent = String(badgeNum);

    const ph = document.createElement('span');
    ph.className = 'thumb-placeholder';
    ph.textContent = `P.${origPageNum}`;

    const img = document.createElement('img');
    img.alt = t('pageLabel', { n: origPageNum });
    img.draggable = false;
    img.className = 'hidden';
    if (rotateDelta) {
      img.style.transform = `rotate(${rotateDelta}deg)`;
    }

    const zoomBtn = document.createElement('button');
    zoomBtn.type = 'button';
    zoomBtn.className = 'page-zoom-btn';
    zoomBtn.textContent = '🔍';
    zoomBtn.title = t('previewPage');
    zoomBtn.setAttribute('aria-label', t('previewPage'));
    zoomBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openPagePreview(docId, origPageNum, rotateDelta);
    });

    thumbBox.append(badge, ph, img, zoomBtn);
    attachLazyThumb(thumbBox, img, ph, docId, origPageNum);
    return thumbBox;
  }

  function makeIconBtn(label, title, disabled, onClick, isDanger) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'icon-btn' + (isDanger ? ' icon-btn-danger' : '');
    btn.textContent = label;
    btn.title = title;
    btn.setAttribute('aria-label', title);
    btn.disabled = !!disabled;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick();
    });
    return btn;
  }

  // ---------- IMAGES -> PDF MODE ----------
  function decodeImageElement(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => resolve({ img, url });
      img.onerror = (e) => {
        URL.revokeObjectURL(url);
        reject(e);
      };
      img.src = url;
    });
  }

  function canvasToBlobAsync(canvas, mime, quality) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Canvas export failed'))),
        mime,
        quality
      );
    });
  }

  async function handleI2pFilesAdded(fileList) {
    hideAlert();
    setLoading(true);
    try {
      for (const file of Array.from(fileList)) {
        const isImg = /^image\//i.test(file.type) || /\.(jpe?g|png|webp|gif|bmp|heic)$/i.test(file.name);
        if (!isImg) {
          showAlert(t('errNotImage', { name: file.name }));
          continue;
        }
        try {
          const previewUrl = URL.createObjectURL(file);
          let width = 0;
          let height = 0;
          if (typeof createImageBitmap === 'function') {
            try {
              const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
              width = bmp.width;
              height = bmp.height;
              bmp.close();
            } catch (_) {}
          }
          if (!width) {
            const decoded = await decodeImageElement(file);
            width = decoded.img.naturalWidth;
            height = decoded.img.naturalHeight;
            URL.revokeObjectURL(decoded.url);
          }
          state.i2pImages.push({
            uid: nextId('img'),
            name: file.name,
            size: file.size,
            file,
            previewUrl,
            width,
            height,
            rotateDelta: 0,
          });
        } catch (_) {
          showAlert(t('errNotImage', { name: file.name }));
        }
      }
    } finally {
      setLoading(false);
      renderI2pUI();
    }
  }

  function renderI2pUI() {
    const drop = document.getElementById('i2pDropZone');
    const ws = document.getElementById('i2pWorkspace');
    const grid = document.getElementById('i2pGrid');
    const stats = document.getElementById('i2pStatsBar');
    const runBtn = document.getElementById('i2pRunBtn');
    if (!drop || !ws) return;

    if (state.i2pImages.length === 0) {
      drop.classList.remove('hidden');
      ws.classList.add('hidden');
      grid.innerHTML = '';
      return;
    }

    drop.classList.add('hidden');
    ws.classList.remove('hidden');
    stats.textContent = t('i2pStats', { count: state.i2pImages.length });
    runBtn.textContent = t('i2pActionBtn', { count: state.i2pImages.length });
    grid.innerHTML = '';

    state.i2pImages.forEach((item, idx) => {
      const card = document.createElement('div');
      card.className = 'page-card reorderable';

      const thumbBox = document.createElement('div');
      thumbBox.className = 'page-thumb-box';
      const badge = document.createElement('span');
      badge.className = 'page-badge';
      badge.textContent = String(idx + 1);
      const img = document.createElement('img');
      img.src = item.previewUrl;
      img.alt = item.name;
      img.draggable = false;
      if (item.rotateDelta) img.style.transform = `rotate(${item.rotateDelta}deg)`;
      thumbBox.append(badge, img);

      const srcLabel = document.createElement('div');
      srcLabel.className = 'page-card-source';
      srcLabel.textContent = item.name;

      const controls = document.createElement('div');
      controls.className = 'page-card-controls';

      const handle = document.createElement('span');
      handle.className = 'drag-handle';
      handle.textContent = '⋮⋮';

      const prevBtn = makeIconBtn('◀', t('moveEarlier'), idx === 0, () => {
        moveArrayItem(state.i2pImages, idx, idx - 1);
        renderI2pUI();
      });
      const nextBtn = makeIconBtn('▶', t('moveLater'), idx === state.i2pImages.length - 1, () => {
        moveArrayItem(state.i2pImages, idx, idx + 1);
        renderI2pUI();
      });
      const rotBtn = makeIconBtn('↻', t('rotateRight'), false, () => {
        item.rotateDelta = (item.rotateDelta + 90) % 360;
        renderI2pUI();
      });
      const delBtn = makeIconBtn('✕', t('removeFile'), false, () => {
        const [removed] = state.i2pImages.splice(idx, 1);
        if (removed && removed.previewUrl) URL.revokeObjectURL(removed.previewUrl);
        renderI2pUI();
      }, true);

      controls.append(handle, prevBtn, nextBtn, rotBtn, delBtn);
      card.append(thumbBox, srcLabel, controls);

      attachPointerReorder(handle, card, grid, '.page-card', (from, to) => {
        moveArrayItem(state.i2pImages, from, to);
        renderI2pUI();
      }, { allowCardMouseDrag: true });

      grid.appendChild(card);
    });
  }

  async function encodeNormalizedImage(item, quality) {
    const workCanvas = document.createElement('canvas');
    let source = null;
    let objUrl = null;
    try {
      if (typeof createImageBitmap === 'function') {
        try {
          source = await createImageBitmap(item.file, { imageOrientation: 'from-image' });
        } catch (_) {
          source = null;
        }
      }
      if (!source) {
        const decoded = await decodeImageElement(item.file);
        source = decoded.img;
        objUrl = decoded.url;
      }

      const rawW = source.width || source.naturalWidth;
      const rawH = source.height || source.naturalHeight;
      // Cap extreme camera dimensions for mobile RAM safety (max 2400px longest side)
      const maxDim = 2400;
      const scale = Math.min(1, maxDim / Math.max(rawW, rawH, 1));
      const w = Math.max(1, Math.round(rawW * scale));
      const h = Math.max(1, Math.round(rawH * scale));

      const rot = ((item.rotateDelta || 0) % 360 + 360) % 360;
      const swap = rot === 90 || rot === 270;
      workCanvas.width = swap ? h : w;
      workCanvas.height = swap ? w : h;

      const ctx = workCanvas.getContext('2d');
      const isPng = item.file.type === 'image/png';
      if (!isPng) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, workCanvas.width, workCanvas.height);
      }

      ctx.save();
      ctx.translate(workCanvas.width / 2, workCanvas.height / 2);
      ctx.rotate((rot * Math.PI) / 180);
      ctx.drawImage(source, -w / 2, -h / 2, w, h);
      ctx.restore();

      const outMime = isPng ? 'image/png' : 'image/jpeg';
      const blob = await canvasToBlobAsync(workCanvas, outMime, quality);
      return { bytes: new Uint8Array(await blob.arrayBuffer()), mime: outMime };
    } finally {
      if (source && typeof source.close === 'function') source.close();
      if (objUrl) URL.revokeObjectURL(objUrl);
      workCanvas.width = 1;
      workCanvas.height = 1;
    }
  }

  async function runImg2Pdf() {
    hideAlert();
    if (state.i2pImages.length === 0) return;

    const pageSize = document.getElementById('i2pPageSize').value;
    const orientation = document.getElementById('i2pOrientation').value;
    const marginPt = Number(document.getElementById('i2pMargin').value) || 0;
    const quality = Number(document.getElementById('i2pQuality').value) || 0.8;
    const outName = sanitizePdfFilename(document.getElementById('i2pOutputName').value, 'images.pdf');

    setLoading(true);
    try {
      const encoded = [];
      for (let i = 0; i < state.i2pImages.length; i++) {
        setLoading(true, `${t('processing')} (${i + 1}/${state.i2pImages.length})`);
        encoded.push(await encodeNormalizedImage(state.i2pImages[i], quality));
      }
      const pdfBytes = await Engine.imagesToPdf(PDFLib, encoded, {
        pageSize,
        orientation,
        marginPt,
      });
      presentSingleResult(outName, pdfBytes, encoded.length);
    } catch (err) {
      showAlert(mapEngineError(err, outName));
    } finally {
      setLoading(false);
    }
  }

  // ---------- PDF -> IMAGES MODE ----------
  async function loadP2iFromBytes(name, bytes) {
    const doc = await loadPdfFromBytes(name, bytes);
    disposeDocument(state.p2iDoc);
    state.p2iDoc = doc;
    document.getElementById('p2iRangeInput').value = `1-${doc.pageCount}`;
    renderP2iMeta();
  }

  async function handleP2iFilePicked(fileList) {
    const file = fileList[0];
    if (!file) return;
    hideAlert();
    setLoading(true);
    try {
      const buffer = await file.arrayBuffer();
      await loadP2iFromBytes(file.name, new Uint8Array(buffer));
    } catch (err) {
      showAlert(err.customMsg || mapEngineError(err, file.name));
    } finally {
      setLoading(false);
    }
  }

  function renderP2iMeta() {
    const drop = document.getElementById('p2iDropZone');
    const ws = document.getElementById('p2iWorkspace');
    if (!drop || !ws) return;
    if (!state.p2iDoc) {
      drop.classList.remove('hidden');
      ws.classList.add('hidden');
      return;
    }
    drop.classList.add('hidden');
    ws.classList.remove('hidden');
    document.getElementById('p2iFileName').textContent = state.p2iDoc.name;
    document.getElementById('p2iFileMeta').textContent = t('fileInfo', {
      pages: state.p2iDoc.pageCount,
      size: formatBytes(state.p2iDoc.size),
    });
  }

  async function runPdf2Img() {
    hideAlert();
    if (!state.p2iDoc || !state.p2iDoc.pdfJsDoc) return;
    const doc = state.p2iDoc;

    const rangeExpr = document.getElementById('p2iRangeInput').value.trim();
    const parsed = Engine.parsePageRange(rangeExpr, doc.pageCount, { dedupe: true });
    if (parsed.errorCode || parsed.pages.length === 0) {
      showAlert(mapEngineError({ code: parsed.errorCode || 'EMPTY_RANGE', detail: parsed.detail }, doc.name, doc.pageCount));
      return;
    }

    const mime = document.getElementById('p2iFormat').value;
    const ext = mime === 'image/png' ? 'png' : 'jpg';
    const scale = Number(document.getElementById('p2iScale').value) || 2;
    const base = baseNameWithoutExt(doc.name);

    const exportCanvas = document.createElement('canvas');
    setLoading(true);
    try {
      const outputs = [];
      for (let i = 0; i < parsed.pages.length; i++) {
        const pageNum = parsed.pages[i];
        setLoading(true, t('p2iProgress', { current: i + 1, total: parsed.pages.length }));
        const page = await doc.pdfJsDoc.getPage(pageNum);
        const viewport = page.getViewport({ scale });
        exportCanvas.width = Math.max(1, Math.floor(viewport.width));
        exportCanvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = exportCanvas.getContext('2d', { alpha: false });
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        if (typeof page.cleanup === 'function') page.cleanup();

        const blob = await canvasToBlobAsync(exportCanvas, mime, 0.9);
        outputs.push({
          name: `${base}_page_${pageNum}.${ext}`,
          bytes: new Uint8Array(await blob.arrayBuffer()),
          mime,
          pageCount: 1,
          labelText: `${t('pageLabel', { n: pageNum })} • ${exportCanvas.width}×${exportCanvas.height}px`,
        });
      }

      if (outputs.length === 1) {
        presentSingleFileResult(outputs[0].name, outputs[0].bytes, mime, outputs[0].labelText, false);
      } else {
        presentMultiResults(`${base}_images.zip`, outputs);
      }
    } catch (err) {
      showAlert(mapEngineError(err, doc.name, doc.pageCount));
    } finally {
      exportCanvas.width = 1;
      exportCanvas.height = 1;
      setLoading(false);
    }
  }

  // ---------- WATERMARK, PAGE NUMBERS, COMPRESS & METADATA MODE ----------
  async function loadProFromBytes(name, bytes) {
    const doc = await loadPdfFromBytes(name, bytes);
    const meta = await Engine.readPdfMetadata(PDFLib, bytes);
    disposeDocument(state.proDoc);
    state.proDoc = doc;

    document.getElementById('proMetaTitleInput').value = meta.title || '';
    document.getElementById('proMetaAuthorInput').value = meta.author || '';
    document.getElementById('proMetaSubjectInput').value = meta.subject || '';
    document.getElementById('proMetaKeywordsInput').value = meta.keywords || '';
    renderProMeta();
  }

  async function handleProFilePicked(fileList) {
    const file = fileList[0];
    if (!file) return;
    hideAlert();
    setLoading(true);
    try {
      const buffer = await file.arrayBuffer();
      await loadProFromBytes(file.name, new Uint8Array(buffer));
    } catch (err) {
      showAlert(err.customMsg || mapEngineError(err, file.name));
    } finally {
      setLoading(false);
    }
  }

  function renderProMeta() {
    const drop = document.getElementById('proDropZone');
    const ws = document.getElementById('proWorkspace');
    if (!drop || !ws) return;
    if (!state.proDoc) {
      drop.classList.remove('hidden');
      ws.classList.add('hidden');
      return;
    }
    drop.classList.add('hidden');
    ws.classList.remove('hidden');
    document.getElementById('proFileName').textContent = state.proDoc.name;
    document.getElementById('proFileMeta').textContent = t('fileInfo', {
      pages: state.proDoc.pageCount,
      size: formatBytes(state.proDoc.size),
    });
  }

  async function renderWatermarkPngBytes(text, colorHex) {
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    const fontSpec = '700 72px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.font = fontSpec;
    const metrics = ctx.measureText(text);
    const pad = 28;
    c.width = Math.min(2400, Math.max(120, Math.ceil(metrics.width + pad * 2)));
    c.height = 120;

    ctx.font = fontSpec;
    ctx.fillStyle = colorHex || '#dc2626';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, c.width / 2, c.height / 2);

    const blob = await canvasToBlobAsync(c, 'image/png', 1);
    c.width = 1;
    c.height = 1;
    return new Uint8Array(await blob.arrayBuffer());
  }

  async function rasterCompressPdfBytes(doc, preset) {
    const PRESETS = {
      high: { scale: 150 / 72, quality: 0.84 },
      med: { scale: 120 / 72, quality: 0.72 },
      low: { scale: 96 / 72, quality: 0.55 },
    };
    const cfg = PRESETS[preset] || PRESETS.med;
    const c = document.createElement('canvas');
    try {
      const items = [];
      for (let p = 1; p <= doc.pageCount; p++) {
        setLoading(true, t('p2iProgress', { current: p, total: doc.pageCount }));
        const page = await doc.pdfJsDoc.getPage(p);
        const viewport = page.getViewport({ scale: cfg.scale });
        c.width = Math.max(1, Math.floor(viewport.width));
        c.height = Math.max(1, Math.floor(viewport.height));
        const ctx = c.getContext('2d', { alpha: false });
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        if (typeof page.cleanup === 'function') page.cleanup();

        const blob = await canvasToBlobAsync(c, 'image/jpeg', cfg.quality);
        items.push({ bytes: new Uint8Array(await blob.arrayBuffer()), mime: 'image/jpeg' });
      }
      return await Engine.imagesToPdf(PDFLib, items, { pageSize: 'fit', marginPt: 0 });
    } finally {
      c.width = 1;
      c.height = 1;
    }
  }

  async function runProTools() {
    hideAlert();
    if (!state.proDoc) return;
    const doc = state.proDoc;

    const wmEnabled = document.getElementById('proWmEnable').checked;
    const wmText = document.getElementById('proWmText').value.trim();
    if (wmEnabled && !wmText) {
      showAlert(t('errWmEmpty'));
      return;
    }

    const pnEnabled = document.getElementById('proPnEnable').checked;
    const optMode = document.getElementById('proOptMode').value;
    const metaMode = document.getElementById('proMetaMode').value;

    setLoading(true);
    try {
      let baseBytes = doc.bytes;
      if (optMode === 'raster' && doc.pdfJsDoc) {
        baseBytes = await rasterCompressPdfBytes(doc, document.getElementById('proRasterQuality').value);
      }

      let wmImageBytes = null;
      if (wmEnabled) {
        wmImageBytes = await renderWatermarkPngBytes(wmText, document.getElementById('proWmColor').value);
      }

      const outBytes = await Engine.stampAndProcessPdf(PDFLib, baseBytes, {
        losslessOptimize: optMode === 'lossless',
        watermark: wmEnabled ? {
          enabled: true,
          imageBytes: wmImageBytes,
          opacity: Number(document.getElementById('proWmOpacity').value) / 100,
          angleDeg: Number(document.getElementById('proWmAngle').value),
          position: document.getElementById('proWmPos').value,
          scaleRatio: 0.56,
        } : null,
        pageNumbers: pnEnabled ? {
          enabled: true,
          position: document.getElementById('proPnPos').value,
          format: document.getElementById('proPnFmt').value,
          startFrom: parseInt(document.getElementById('proPnStart').value, 10) || 1,
          fontSize: parseInt(document.getElementById('proPnSize').value, 10) || 11,
        } : null,
        metadata: {
          mode: metaMode,
          title: document.getElementById('proMetaTitleInput').value,
          author: document.getElementById('proMetaAuthorInput').value,
          subject: document.getElementById('proMetaSubjectInput').value,
          keywords: document.getElementById('proMetaKeywordsInput').value,
        },
      });

      const base = baseNameWithoutExt(doc.name);
      const pct = Math.round(((outBytes.byteLength - doc.size) / Math.max(1, doc.size)) * 100);
      const deltaStr = pct <= 0 ? `${pct}%` : `+${pct}%`;
      presentSingleResult(`${base}_pro.pdf`, outBytes, doc.pageCount, deltaStr);
    } catch (err) {
      showAlert(mapEngineError(err, doc.name, doc.pageCount));
    } finally {
      setLoading(false);
    }
  }

  // ---------- Result Presentation (iOS Safari Friendly + Chaining) ----------
  function clearResults() {
    for (const item of state.results) {
      if (item.url) URL.revokeObjectURL(item.url);
    }
    if (state.zipResult && state.zipResult.url) {
      URL.revokeObjectURL(state.zipResult.url);
    }
    state.results = [];
    state.zipResult = null;
    document.getElementById('resultSection').classList.add('hidden');
    document.getElementById('resultChainBar').classList.add('hidden');
  }

  async function chainPdfToMode(targetMode, name, bytes) {
    hideAlert();
    setLoading(true);
    try {
      if (targetMode === 'split') {
        const doc = await loadPdfFromBytes(name, bytes);
        disposeDocument(state.splitDoc);
        state.splitDoc = doc;
        state.splitSelected = new Set(Array.from({ length: doc.pageCount }, (_, i) => i + 1));
        document.getElementById('splitRangeInput').value = `1-${doc.pageCount}`;
        document.getElementById('splitGroupsInput').value = doc.pageCount > 1 ? `1-${Math.ceil(doc.pageCount / 2)}; ${Math.ceil(doc.pageCount / 2) + 1}-${doc.pageCount}` : '1';
        renderSplitMeta();
        renderSplitGrid();
        updateSplitActionLabel();
      } else if (targetMode === 'organize') {
        const doc = await loadPdfFromBytes(name, bytes);
        disposeDocument(state.orgDoc);
        state.orgDoc = doc;
        state.orgPages = Array.from({ length: doc.pageCount }, (_, idx) => ({
          uid: nextId('op'),
          pageIndex: idx,
          origPageNum: idx + 1,
          removed: false,
          rotateDelta: 0,
        }));
        renderOrgMeta();
        updateOrgSummaryAndAction();
        renderOrgGrid();
      } else if (targetMode === 'pro') {
        await loadProFromBytes(name, bytes);
      } else if (targetMode === 'pdf2img') {
        await loadP2iFromBytes(name, bytes);
      }
      clearResults();
      switchMode(targetMode);
      document.getElementById('content').scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      showAlert(err.customMsg || mapEngineError(err, name));
    } finally {
      setLoading(false);
    }
  }

  function presentSingleResult(filename, bytes, pageCount, deltaStr) {
    const desc = t('resultSingleDesc', {
      name: filename,
      pages: pageCount,
      size: formatBytes(bytes.byteLength),
    }) + (deltaStr ? t('resultSizeDelta', { delta: deltaStr }) : '');
    presentSingleFileResult(filename, bytes, 'application/pdf', desc, true);
  }

  function presentSingleFileResult(filename, bytes, mime, summaryText, allowChain) {
    clearResults();
    const blob = new Blob([bytes], { type: mime });
    const url = URL.createObjectURL(blob);
    state.results = [{ name: filename, bytes, size: blob.size, blob, url }];

    const section = document.getElementById('resultSection');
    const summary = document.getElementById('resultSummary');
    const actions = document.getElementById('resultActions');
    const list = document.getElementById('resultFileList');
    const chainBar = document.getElementById('resultChainBar');
    const chainBtns = document.getElementById('resultChainBtns');

    summary.textContent = summaryText;
    actions.innerHTML = '';
    list.classList.add('hidden');
    list.innerHTML = '';

    const dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.className = 'btn btn-success';
    dlBtn.textContent = t('downloadBtn');
    dlBtn.addEventListener('click', () => triggerBlobDownload(blob, filename));
    actions.appendChild(dlBtn);

    if (canShareFileObject(filename, blob)) {
      const shareBtn = document.createElement('button');
      shareBtn.type = 'button';
      shareBtn.className = 'btn';
      shareBtn.textContent = t('shareBtn');
      shareBtn.addEventListener('click', () => shareFileObject(filename, blob));
      actions.appendChild(shareBtn);
    }

    const openBtn = document.createElement('a');
    openBtn.className = 'btn btn-outline';
    openBtn.href = url;
    openBtn.target = '_blank';
    openBtn.rel = 'noopener';
    openBtn.textContent = t('previewOutBtn');
    actions.appendChild(openBtn);

    if (allowChain) {
      chainBtns.innerHTML = '';
      const targets = [
        { mode: 'split', label: t('chainSplit') },
        { mode: 'organize', label: t('chainOrganize') },
        { mode: 'pro', label: t('chainPro') },
        { mode: 'pdf2img', label: t('chainPdf2Img') },
      ].filter((item) => item.mode !== state.activeMode);

      for (const item of targets) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-sm btn-outline';
        b.textContent = item.label;
        b.addEventListener('click', () => chainPdfToMode(item.mode, filename, bytes));
        chainBtns.appendChild(b);
      }
      chainBar.classList.remove('hidden');
    } else {
      chainBar.classList.add('hidden');
    }

    section.classList.remove('hidden');
    section.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function presentMultiResults(zipName, items) {
    clearResults();
    const zipEntries = items.map((item) => ({ name: item.name, bytes: item.bytes }));
    const zipBytes = Engine.buildZipBytes(zipEntries);
    const zipBlob = new Blob([zipBytes], { type: 'application/zip' });
    const zipUrl = URL.createObjectURL(zipBlob);
    state.zipResult = { name: zipName, size: zipBlob.size, blob: zipBlob, url: zipUrl };

    state.results = items.map((item) => {
      const blob = new Blob([item.bytes], { type: item.mime || 'application/pdf' });
      return {
        name: item.name,
        pageCount: item.pageCount,
        labelText: item.labelText,
        size: blob.size,
        blob,
        url: URL.createObjectURL(blob),
      };
    });

    const section = document.getElementById('resultSection');
    const summary = document.getElementById('resultSummary');
    const actions = document.getElementById('resultActions');
    const list = document.getElementById('resultFileList');

    summary.textContent = t('resultMultiDesc', { count: items.length });
    actions.innerHTML = '';
    document.getElementById('resultChainBar').classList.add('hidden');

    const zipBtn = document.createElement('button');
    zipBtn.type = 'button';
    zipBtn.className = 'btn btn-success';
    zipBtn.textContent = `${t('downloadZipBtn')} (${formatBytes(zipBlob.size)})`;
    zipBtn.addEventListener('click', () => triggerBlobDownload(zipBlob, zipName));
    actions.appendChild(zipBtn);

    if (canShareFileObject(zipName, zipBlob)) {
      const shareZipBtn = document.createElement('button');
      shareZipBtn.type = 'button';
      shareZipBtn.className = 'btn';
      shareZipBtn.textContent = t('shareBtn');
      shareZipBtn.addEventListener('click', () => shareFileObject(zipName, zipBlob));
      actions.appendChild(shareZipBtn);
    }

    list.innerHTML = '';
    list.classList.remove('hidden');
    for (const item of state.results) {
      const row = document.createElement('div');
      row.className = 'result-file-row';

      const info = document.createElement('div');
      info.className = 'result-file-row-info';
      const metaLabel = item.labelText || t('pagesCount', { n: item.pageCount });
      info.innerHTML = `<strong>${escapeHtml(item.name)}</strong> <span class="result-file-row-meta">(${escapeHtml(metaLabel)} • ${formatBytes(item.size)})</span>`;

      const btns = document.createElement('div');
      btns.className = 'result-file-row-btns';

      const dl = document.createElement('button');
      dl.type = 'button';
      dl.className = 'btn btn-sm btn-outline';
      dl.textContent = t('downloadBtn');
      dl.addEventListener('click', () => triggerBlobDownload(item.blob, item.name));
      btns.appendChild(dl);

      if (canShareFileObject(item.name, item.blob)) {
        const sh = document.createElement('button');
        sh.type = 'button';
        sh.className = 'btn btn-sm btn-outline';
        sh.textContent = '↑';
        sh.title = t('shareBtn');
        sh.addEventListener('click', () => shareFileObject(item.name, item.blob));
        btns.appendChild(sh);
      }

      row.append(info, btns);
      list.appendChild(row);
    }

    section.classList.remove('hidden');
    section.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ---------- Event Wiring ----------
  function init() {
    initDevToolsShell();

    document.getElementById('langToggleBtn').addEventListener('click', () => {
      state.lang = state.lang === 'en' ? 'vi' : 'en';
      try { localStorage.setItem('pdf_tools_lang', state.lang); } catch (_) {}
      applyTranslations();
    });

    document.querySelectorAll('.mode-tab').forEach((tab) => {
      tab.addEventListener('click', () => switchMode(tab.getAttribute('data-mode')));
    });

    document.getElementById('alertCloseBtn').addEventListener('click', hideAlert);
    document.getElementById('resultCloseBtn').addEventListener('click', clearResults);

    document.getElementById('previewCloseBtn').addEventListener('click', closePagePreview);
    document.getElementById('previewBackdrop').addEventListener('click', closePagePreview);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closePagePreview();
    });

    // ---- Merge wiring ----
    const mergeInput = document.getElementById('mergeFileInput');
    bindDropZone(document.getElementById('mergeDropZone'), mergeInput, handleMergeFilesAdded);
    document.getElementById('mergePickBtn').addEventListener('click', () => mergeInput.click());
    document.getElementById('mergeAddMoreBtn').addEventListener('click', () => mergeInput.click());
    document.getElementById('mergeClearBtn').addEventListener('click', () => {
      state.mergeFiles.forEach(disposeDocument);
      state.mergeFiles = [];
      state.mergePages = [];
      clearResults();
      renderMergeUI();
    });
    document.getElementById('mergeViewByFileBtn').addEventListener('click', () => {
      state.mergeView = 'files';
      renderMergeUI();
    });
    document.getElementById('mergeViewByPageBtn').addEventListener('click', () => {
      state.mergeView = 'pages';
      syncMergePagesFromFiles();
      renderMergeUI();
    });
    document.getElementById('mergeRunBtn').addEventListener('click', runMerge);

    // ---- Split wiring ----
    const splitInput = document.getElementById('splitFileInput');
    bindDropZone(document.getElementById('splitDropZone'), splitInput, handleSplitFilePicked);
    document.getElementById('splitPickBtn').addEventListener('click', () => splitInput.click());
    document.getElementById('splitChangeBtn').addEventListener('click', () => splitInput.click());

    document.querySelectorAll('[data-split-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.splitSubMode = btn.getAttribute('data-split-mode');
        document.querySelectorAll('[data-split-mode]').forEach((b) => b.classList.toggle('active', b === btn));
        document.getElementById('splitExtractBox').classList.toggle('hidden', state.splitSubMode !== 'extract');
        document.getElementById('splitGroupsBox').classList.toggle('hidden', state.splitSubMode !== 'groups');
        document.getElementById('splitEveryNBox').classList.toggle('hidden', state.splitSubMode !== 'everyn');
        renderSplitGrid();
        updateSplitActionLabel();
      });
    });

    document.getElementById('splitRangeInput').addEventListener('input', (e) => {
      if (!state.splitDoc) return;
      const parsed = Engine.parsePageRange(e.target.value, state.splitDoc.pageCount, { dedupe: true });
      if (!parsed.errorCode && e.target.value.trim() !== '') {
        state.splitSelected = new Set(parsed.pages);
        renderSplitGrid();
        updateSplitActionLabel();
      } else if (e.target.value.trim() === '') {
        state.splitSelected = new Set();
        renderSplitGrid();
        updateSplitActionLabel();
      }
    });

    document.getElementById('splitGroupsInput').addEventListener('input', updateSplitActionLabel);
    document.getElementById('splitEveryNInput').addEventListener('input', updateSplitActionLabel);

    const setSplitSelection = (fn) => {
      if (!state.splitDoc) return;
      const total = state.splitDoc.pageCount;
      state.splitSelected = fn(total, state.splitSelected);
      document.getElementById('splitRangeInput').value = formatCompactRanges(Array.from(state.splitSelected));
      renderSplitGrid();
      updateSplitActionLabel();
    };

    document.getElementById('splitSelAll').addEventListener('click', () => {
      setSplitSelection((total) => new Set(Array.from({ length: total }, (_, i) => i + 1)));
    });
    document.getElementById('splitSelNone').addEventListener('click', () => {
      setSplitSelection(() => new Set());
    });
    document.getElementById('splitSelOdd').addEventListener('click', () => {
      setSplitSelection((total) => {
        const s = new Set();
        for (let i = 1; i <= total; i += 2) s.add(i);
        return s;
      });
    });
    document.getElementById('splitSelEven').addEventListener('click', () => {
      setSplitSelection((total) => {
        const s = new Set();
        for (let i = 2; i <= total; i += 2) s.add(i);
        return s;
      });
    });
    document.getElementById('splitSelInvert').addEventListener('click', () => {
      setSplitSelection((total, cur) => {
        const s = new Set();
        for (let i = 1; i <= total; i++) {
          if (!cur.has(i)) s.add(i);
        }
        return s;
      });
    });

    document.getElementById('splitRunBtn').addEventListener('click', runSplit);

    // ---- Organize / Remove wiring ----
    const orgInput = document.getElementById('orgFileInput');
    bindDropZone(document.getElementById('orgDropZone'), orgInput, handleOrgFilePicked);
    document.getElementById('orgPickBtn').addEventListener('click', () => orgInput.click());
    document.getElementById('orgChangeBtn').addEventListener('click', () => orgInput.click());

    document.getElementById('orgApplyRemoveBtn').addEventListener('click', () => {
      hideAlert();
      if (!state.orgDoc) return;
      const expr = document.getElementById('orgRemoveInput').value.trim();
      if (!expr) return;
      const parsed = Engine.parsePageRange(expr, state.orgDoc.pageCount, { dedupe: true });
      if (parsed.errorCode) {
        showAlert(mapEngineError({ code: parsed.errorCode, detail: parsed.detail }, state.orgDoc.name, state.orgDoc.pageCount));
        return;
      }
      const removeSet = new Set(parsed.pages);
      for (const spec of state.orgPages) {
        if (removeSet.has(spec.origPageNum)) spec.removed = true;
      }
      updateOrgSummaryAndAction();
      renderOrgGrid();
    });

    document.getElementById('orgRestoreAllBtn').addEventListener('click', () => {
      for (const spec of state.orgPages) spec.removed = false;
      updateOrgSummaryAndAction();
      renderOrgGrid();
    });

    document.getElementById('orgRunBtn').addEventListener('click', runOrganize);

    // ---- Images -> PDF wiring ----
    const i2pInput = document.getElementById('i2pFileInput');
    bindDropZone(document.getElementById('i2pDropZone'), i2pInput, handleI2pFilesAdded);
    document.getElementById('i2pPickBtn').addEventListener('click', () => i2pInput.click());
    document.getElementById('i2pAddMoreBtn').addEventListener('click', () => i2pInput.click());
    document.getElementById('i2pClearBtn').addEventListener('click', () => {
      state.i2pImages.forEach((item) => item.previewUrl && URL.revokeObjectURL(item.previewUrl));
      state.i2pImages = [];
      clearResults();
      renderI2pUI();
    });
    document.getElementById('i2pRunBtn').addEventListener('click', runImg2Pdf);

    // ---- PDF -> Images wiring ----
    const p2iInput = document.getElementById('p2iFileInput');
    bindDropZone(document.getElementById('p2iDropZone'), p2iInput, handleP2iFilePicked);
    document.getElementById('p2iPickBtn').addEventListener('click', () => p2iInput.click());
    document.getElementById('p2iChangeBtn').addEventListener('click', () => p2iInput.click());
    document.getElementById('p2iRunBtn').addEventListener('click', runPdf2Img);

    // ---- Watermark & Pro wiring ----
    const proInput = document.getElementById('proFileInput');
    bindDropZone(document.getElementById('proDropZone'), proInput, handleProFilePicked);
    document.getElementById('proPickBtn').addEventListener('click', () => proInput.click());
    document.getElementById('proChangeBtn').addEventListener('click', () => proInput.click());

    const wmEnable = document.getElementById('proWmEnable');
    wmEnable.addEventListener('change', () => {
      document.getElementById('proWmFields').classList.toggle('disabled-fields', !wmEnable.checked);
    });
    const wmOpacity = document.getElementById('proWmOpacity');
    wmOpacity.addEventListener('input', () => {
      document.getElementById('proWmOpacityVal').textContent = `${wmOpacity.value}%`;
    });

    const pnEnable = document.getElementById('proPnEnable');
    pnEnable.addEventListener('change', () => {
      document.getElementById('proPnFields').classList.toggle('disabled-fields', !pnEnable.checked);
    });

    document.getElementById('proOptMode').addEventListener('change', (e) => {
      document.getElementById('proRasterBox').classList.toggle('hidden', e.target.value !== 'raster');
    });
    document.getElementById('proMetaMode').addEventListener('change', (e) => {
      document.getElementById('proMetaEditBox').classList.toggle('hidden', e.target.value !== 'edit');
    });

    document.getElementById('proRunBtn').addEventListener('click', runProTools);

    document.querySelectorAll('.thumb-size-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const size = btn.getAttribute('data-thumb-size');
        if (size === 'sm' || size === 'md' || size === 'lg') {
          state.thumbSize = size;
          try { localStorage.setItem('pdf_tools_thumb_size', size); } catch (_) {}
          applyThumbSizeClasses();
        }
      });
    });

    applyThumbSizeClasses();
    applyTranslations();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
