/**
 * Core client-side PDF manipulation & ZIP packaging engine.
 * Works in browsers (attaches window.PDFEngine) and Node.js (module.exports) for testing.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PDFEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * Parse a single page-range expression (e.g. "1-3, 5, 9-7") into 1-based page numbers.
   * Empty or "all" returns all pages [1..totalPages].
   */
  function parsePageRange(expr, totalPages, options) {
    const opts = options || {};
    const dedupe = opts.dedupe !== false;
    const raw = (expr || '').trim();

    if (!totalPages || totalPages < 1) {
      return { pages: [], errorCode: 'INVALID_TOTAL_PAGES' };
    }
    if (!raw || /^all$/i.test(raw)) {
      const all = [];
      for (let i = 1; i <= totalPages; i++) all.push(i);
      return { pages: all, errorCode: null };
    }

    const tokens = raw.split(',').map((s) => s.trim()).filter(Boolean);
    if (tokens.length === 0) {
      return { pages: [], errorCode: 'EMPTY_RANGE' };
    }

    const result = [];
    const seen = new Set();

    const pushPage = (p) => {
      if (dedupe) {
        if (seen.has(p)) return;
        seen.add(p);
      }
      result.push(p);
    };

    for (const token of tokens) {
      const singleMatch = /^(\d+)$/.exec(token);
      if (singleMatch) {
        const page = Number(singleMatch[1]);
        if (page < 1 || page > totalPages) {
          return { pages: [], errorCode: 'OUT_OF_RANGE', detail: token };
        }
        pushPage(page);
        continue;
      }

      const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(token);
      if (rangeMatch) {
        const start = Number(rangeMatch[1]);
        const end = Number(rangeMatch[2]);
        if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
          return { pages: [], errorCode: 'OUT_OF_RANGE', detail: token };
        }
        const step = start <= end ? 1 : -1;
        for (let p = start; step > 0 ? p <= end : p >= end; p += step) {
          pushPage(p);
        }
        continue;
      }

      return { pages: [], errorCode: 'SYNTAX_ERROR', detail: token };
    }

    return { pages: result, errorCode: null };
  }

  /**
   * Parse semicolon/newline-separated page groups (e.g. "1-3; 4-6; 7").
   */
  function parseSplitGroups(expr, totalPages) {
    const raw = (expr || '').trim();
    if (!raw) {
      return { groups: [], errorCode: 'EMPTY_RANGE' };
    }
    const parts = raw.split(/[;\n]+/).map((s) => s.trim()).filter(Boolean);
    if (parts.length === 0) {
      return { groups: [], errorCode: 'EMPTY_RANGE' };
    }
    const groups = [];
    for (const part of parts) {
      const parsed = parsePageRange(part, totalPages, { dedupe: true });
      if (parsed.errorCode) {
        return { groups: [], errorCode: parsed.errorCode, detail: parsed.detail || part };
      }
      if (parsed.pages.length > 0) {
        groups.push(parsed.pages);
      }
    }
    return { groups, errorCode: null };
  }

  /**
   * Split 1..totalPages into consecutive chunks of size chunkSize.
   */
  function buildEveryNChunks(totalPages, chunkSize) {
    const size = Math.max(1, Math.floor(Number(chunkSize) || 1));
    const groups = [];
    for (let start = 1; start <= totalPages; start += size) {
      const chunk = [];
      const end = Math.min(totalPages, start + size - 1);
      for (let p = start; p <= end; p++) {
        chunk.push(p);
      }
      groups.push(chunk);
    }
    return groups;
  }

  /**
   * Load a PDFDocument via pdf-lib with friendly encrypted/corrupt error classification.
   */
  async function loadPdfDocument(PDFLib, bytes) {
    try {
      return await PDFLib.PDFDocument.load(bytes, {
        ignoreEncryption: false,
        updateMetadata: false,
      });
    } catch (err) {
      const msg = String(err && err.message ? err.message : err);
      if (/encrypted/i.test(msg)) {
        // Retry with ignoreEncryption for owner-only permissions PDFs;
        // if user password is required, pdf-lib still fails or yields blank streams.
        try {
          const doc = await PDFLib.PDFDocument.load(bytes, {
            ignoreEncryption: true,
            updateMetadata: false,
          });
          if (doc.isEncrypted) {
            const error = new Error('PDF is password protected');
            error.code = 'PDF_ENCRYPTED';
            throw error;
          }
          return doc;
        } catch (innerErr) {
          const error = new Error('PDF is password protected');
          error.code = 'PDF_ENCRYPTED';
          throw error;
        }
      }
      const error = new Error(msg || 'Failed to parse PDF');
      error.code = 'PDF_INVALID';
      throw error;
    }
  }

  /**
   * Build a new PDF from an ordered list of page specifications across one or more source docs.
   * sourceMap: Map<string, Uint8Array> (or plain object)
   * pageSpecs: Array<{ docId: string, pageIndex: number, rotateDelta?: number }>
   */
  async function buildOrganizedPdf(PDFLib, sourceMap, pageSpecs) {
    if (!Array.isArray(pageSpecs) || pageSpecs.length === 0) {
      const error = new Error('No pages selected');
      error.code = 'NO_PAGES';
      throw error;
    }

    const outDoc = await PDFLib.PDFDocument.create();
    const loadedDocs = new Map();

    const getBytes = (docId) => {
      if (sourceMap instanceof Map) return sourceMap.get(docId);
      return sourceMap[docId];
    };

    // Load each referenced document once and group copy batches while preserving exact output order
    for (const spec of pageSpecs) {
      if (!loadedDocs.has(spec.docId)) {
        const bytes = getBytes(spec.docId);
        if (!bytes) {
          const error = new Error(`Missing source document: ${spec.docId}`);
          error.code = 'MISSING_SOURCE';
          throw error;
        }
        loadedDocs.set(spec.docId, await loadPdfDocument(PDFLib, bytes));
      }
    }

    // Batch consecutive pages from the same source document to avoid redundant font/object duplication
    let cursor = 0;
    while (cursor < pageSpecs.length) {
      const docId = pageSpecs[cursor].docId;
      const batch = [];
      while (cursor < pageSpecs.length && pageSpecs[cursor].docId === docId) {
        batch.push(pageSpecs[cursor]);
        cursor++;
      }

      const srcDoc = loadedDocs.get(docId);
      const indices = batch.map((item) => item.pageIndex);
      const copiedPages = await outDoc.copyPages(srcDoc, indices);

      for (let i = 0; i < copiedPages.length; i++) {
        const page = copiedPages[i];
        const delta = ((batch[i].rotateDelta || 0) % 360 + 360) % 360;
        if (delta !== 0) {
          const currentAngle = page.getRotation().angle || 0;
          page.setRotation(PDFLib.degrees((currentAngle + delta) % 360));
        }
        outDoc.addPage(page);
      }
    }

    return await outDoc.save({ useObjectStreams: true });
  }

  /**
   * Merge multiple PDF sources in order.
   * sources: Array<{ bytes: Uint8Array, pages?: number[] }> (1-based page numbers)
   */
  async function mergePdfDocuments(PDFLib, sources) {
    if (!Array.isArray(sources) || sources.length === 0) {
      const error = new Error('No source files provided');
      error.code = 'NO_SOURCES';
      throw error;
    }

    const sourceMap = new Map();
    const pageSpecs = [];

    for (let idx = 0; idx < sources.length; idx++) {
      const src = sources[idx];
      const docId = `doc_${idx}`;
      sourceMap.set(docId, src.bytes);
      const doc = await loadPdfDocument(PDFLib, src.bytes);
      const total = doc.getPageCount();
      const targetPages = Array.isArray(src.pages) && src.pages.length > 0
        ? src.pages
        : Array.from({ length: total }, (_, i) => i + 1);

      for (const p of targetPages) {
        if (p >= 1 && p <= total) {
          pageSpecs.push({ docId, pageIndex: p - 1, rotateDelta: 0 });
        }
      }
    }

    return buildOrganizedPdf(PDFLib, sourceMap, pageSpecs);
  }

  /**
   * Split one PDF into multiple PDFs based on 1-based page groups.
   * groups: Array<number[]>
   */
  async function splitPdfByGroups(PDFLib, bytes, groups) {
    if (!Array.isArray(groups) || groups.length === 0) {
      const error = new Error('No split groups provided');
      error.code = 'NO_GROUPS';
      throw error;
    }

    const srcDoc = await loadPdfDocument(PDFLib, bytes);
    const total = srcDoc.getPageCount();
    const outputs = [];

    for (const group of groups) {
      const indices = group
        .filter((p) => p >= 1 && p <= total)
        .map((p) => p - 1);

      if (indices.length === 0) continue;

      const outDoc = await PDFLib.PDFDocument.create();
      const copied = await outDoc.copyPages(srcDoc, indices);
      for (const page of copied) {
        outDoc.addPage(page);
      }
      const outBytes = await outDoc.save({ useObjectStreams: true });
      outputs.push({
        pages: indices.map((i) => i + 1),
        bytes: outBytes,
      });
    }

    return outputs;
  }

  // ---- Pure-JS Stored ZIP builder (method 0, UTF-8 filenames, CRC32) ----
  const CRC_TABLE = (function () {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function encodeUtf8(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str);
    }
    return Buffer.from(str, 'utf8');
  }

  /**
   * Build a valid .zip archive (Uint8Array) from [{ name: string, bytes: Uint8Array }].
   */
  function buildZipBytes(entries) {
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    const now = new Date();
    const dosTime = ((now.getHours() & 0x1f) << 11) |
                    ((now.getMinutes() & 0x3f) << 5) |
                    ((now.getSeconds() >> 1) & 0x1f);
    const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
                    (((now.getMonth() + 1) & 0x0f) << 5) |
                    (now.getDate() & 0x1f);

    for (const entry of entries) {
      const nameBytes = encodeUtf8(entry.name);
      const data = entry.bytes instanceof Uint8Array ? entry.bytes : new Uint8Array(entry.bytes);
      const crc = crc32(data);
      const size = data.length;

      // Local file header (30 bytes + name)
      const localHeader = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(localHeader.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);          // version needed
      lv.setUint16(6, 0x0800, true);      // UTF-8 flag
      lv.setUint16(8, 0, true);           // method 0 (store)
      lv.setUint16(10, dosTime, true);
      lv.setUint16(12, dosDate, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      localHeader.set(nameBytes, 30);

      localParts.push(localHeader, data);

      // Central directory header (46 bytes + name)
      const centralHeader = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(centralHeader.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);      // UTF-8 flag
      cv.setUint16(10, 0, true);
      cv.setUint16(12, dosTime, true);
      cv.setUint16(14, dosDate, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      centralHeader.set(nameBytes, 46);

      centralParts.push(centralHeader);
      offset += localHeader.length + data.length;
    }

    let centralSize = 0;
    for (const part of centralParts) centralSize += part.length;

    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    const totalLen = offset + centralSize + eocd.length;
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const p of localParts) { out.set(p, pos); pos += p.length; }
    for (const p of centralParts) { out.set(p, pos); pos += p.length; }
    out.set(eocd, pos);
    return out;
  }

  /**
   * Build a PDF document from an ordered list of PNG/JPEG images.
   * imageItems: Array<{ bytes: Uint8Array, mime: 'image/jpeg' | 'image/png' }>
   * options: { pageSize?: 'fit' | 'a4' | 'letter', orientation?: 'auto' | 'portrait' | 'landscape', marginPt?: number }
   */
  async function imagesToPdf(PDFLib, imageItems, options) {
    if (!Array.isArray(imageItems) || imageItems.length === 0) {
      const error = new Error('No images provided');
      error.code = 'NO_IMAGES';
      throw error;
    }

    const opts = options || {};
    const pageSize = opts.pageSize || 'a4';
    const orientation = opts.orientation || 'auto';
    const marginPt = Math.max(0, Number(opts.marginPt) || 0);

    const PRESETS = {
      a4: [595.28, 841.89],
      letter: [612, 792],
    };

    const outDoc = await PDFLib.PDFDocument.create();

    for (const item of imageItems) {
      const isPng = item.mime === 'image/png';
      const embedded = isPng
        ? await outDoc.embedPng(item.bytes)
        : await outDoc.embedJpg(item.bytes);

      const imgW = embedded.width;
      const imgH = embedded.height;

      let pageW;
      let pageH;

      if (pageSize === 'fit' || !PRESETS[pageSize]) {
        pageW = imgW + marginPt * 2;
        pageH = imgH + marginPt * 2;
      } else {
        const [baseW, baseH] = PRESETS[pageSize];
        const useLandscape =
          orientation === 'landscape' ||
          (orientation === 'auto' && imgW > imgH);
        pageW = useLandscape ? baseH : baseW;
        pageH = useLandscape ? baseW : baseH;
      }

      const page = outDoc.addPage([pageW, pageH]);
      const maxW = Math.max(1, pageW - marginPt * 2);
      const maxH = Math.max(1, pageH - marginPt * 2);
      const scale = Math.min(maxW / imgW, maxH / imgH);
      const drawW = imgW * scale;
      const drawH = imgH * scale;
      const x = (pageW - drawW) / 2;
      const y = (pageH - drawH) / 2;

      page.drawImage(embedded, { x, y, width: drawW, height: drawH });
    }

    return await outDoc.save({ useObjectStreams: true });
  }

  /**
   * Read PDF metadata fields safely.
   */
  async function readPdfMetadata(PDFLib, bytes) {
    const doc = await loadPdfDocument(PDFLib, bytes);
    return {
      pageCount: doc.getPageCount(),
      title: doc.getTitle() || '',
      author: doc.getAuthor() || '',
      subject: doc.getSubject() || '',
      keywords: doc.getKeywords() || '',
      creator: doc.getCreator() || '',
      producer: doc.getProducer() || '',
    };
  }

  /**
   * Apply watermark, page numbers, metadata editing/stripping, and lossless object-stream optimization.
   */
  async function stampAndProcessPdf(PDFLib, bytes, options) {
    const opts = options || {};
    const srcDoc = await loadPdfDocument(PDFLib, bytes);

    // When losslessOptimize is enabled, copy pages into a clean PDFDocument to discard orphaned objects
    let doc = srcDoc;
    if (opts.losslessOptimize) {
      const cleanDoc = await PDFLib.PDFDocument.create();
      const indices = Array.from({ length: srcDoc.getPageCount() }, (_, i) => i);
      const copied = await cleanDoc.copyPages(srcDoc, indices);
      for (const p of copied) cleanDoc.addPage(p);
      doc = cleanDoc;
    }

    const pages = doc.getPages();
    const total = pages.length;

    // 1. Watermark (supports PNG bytes from Canvas for full Unicode/Vietnamese, or ASCII text fallback)
    const wm = opts.watermark;
    if (wm && wm.enabled && (wm.imageBytes || wm.asciiText)) {
      const opacity = Math.min(1, Math.max(0.05, Number(wm.opacity) || 0.25));
      const angleDeg = Number.isFinite(wm.angleDeg) ? wm.angleDeg : -35;
      const pos = wm.position || 'center';

      let embeddedPng = null;
      let font = null;
      if (wm.imageBytes) {
        embeddedPng = await doc.embedPng(wm.imageBytes);
      } else {
        font = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
      }

      for (const page of pages) {
        const { width, height } = page.getSize();
        if (embeddedPng) {
          const targetW = Math.min(width * (wm.scaleRatio || 0.55), width * 0.9);
          const ratio = targetW / Math.max(1, embeddedPng.width);
          const drawW = embeddedPng.width * ratio;
          const drawH = embeddedPng.height * ratio;

          if (pos === 'tiled') {
            const stepX = Math.max(drawW * 1.45, 160);
            const stepY = Math.max(drawH * 2.4, 140);
            for (let gx = 30; gx < width; gx += stepX) {
              for (let gy = 40; gy < height; gy += stepY) {
                page.drawImage(embeddedPng, {
                  x: gx,
                  y: gy,
                  width: drawW * 0.65,
                  height: drawH * 0.65,
                  opacity,
                  rotate: PDFLib.degrees(angleDeg),
                });
              }
            }
          } else {
            const rad = (angleDeg * Math.PI) / 180;
            const cx = width / 2;
            const cy = pos === 'top' ? height * 0.82 : pos === 'bottom' ? height * 0.18 : height / 2;
            // Offset origin around center so rotated watermark stays centered
            const dx = (drawW / 2) * Math.cos(rad) - (drawH / 2) * Math.sin(rad);
            const dy = (drawW / 2) * Math.sin(rad) + (drawH / 2) * Math.cos(rad);
            page.drawImage(embeddedPng, {
              x: cx - dx,
              y: cy - dy,
              width: drawW,
              height: drawH,
              opacity,
              rotate: PDFLib.degrees(angleDeg),
            });
          }
        } else if (font && wm.asciiText) {
          const fontSize = Math.max(12, Number(wm.fontSize) || 44);
          const color = wm.colorRgb || [0.8, 0.15, 0.15];
          const textW = font.widthOfTextAtSize(wm.asciiText, fontSize);
          page.drawText(wm.asciiText, {
            x: Math.max(20, (width - textW) / 2),
            y: height / 2,
            size: fontSize,
            font,
            color: PDFLib.rgb(color[0], color[1], color[2]),
            opacity,
            rotate: PDFLib.degrees(angleDeg),
          });
        }
      }
    }

    // 2. Page Numbers
    const pn = opts.pageNumbers;
    if (pn && pn.enabled) {
      const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
      const fontSize = Math.max(8, Math.min(36, Number(pn.fontSize) || 11));
      const margin = Math.max(8, Number(pn.marginPt) || 24);
      const startFrom = Number.isFinite(pn.startFrom) ? pn.startFrom : 1;
      const color = pn.colorRgb || [0.25, 0.29, 0.36];
      const pos = pn.position || 'bottom-center';
      const fmt = pn.format || 'n-of-total';

      for (let i = 0; i < total; i++) {
        const page = pages[i];
        const { width, height } = page.getSize();
        const num = startFrom + i;
        const totalDisplay = startFrom + total - 1;

        let label = `${num}`;
        if (fmt === 'n-of-total') label = `${num} / ${totalDisplay}`;
        else if (fmt === 'page-n-of-total') label = `Page ${num} of ${totalDisplay}`;

        const textW = font.widthOfTextAtSize(label, fontSize);
        let x = (width - textW) / 2;
        if (pos.endsWith('left')) x = margin;
        else if (pos.endsWith('right')) x = Math.max(margin, width - textW - margin);

        const y = pos.startsWith('top') ? Math.max(margin, height - margin - fontSize) : margin;

        page.drawText(label, {
          x,
          y,
          size: fontSize,
          font,
          color: PDFLib.rgb(color[0], color[1], color[2]),
        });
      }
    }

    // 3. Metadata edit or strip
    const meta = opts.metadata;
    if (meta && meta.mode === 'strip') {
      doc.setTitle('');
      doc.setAuthor('');
      doc.setSubject('');
      doc.setKeywords([]);
      doc.setCreator('');
      doc.setProducer('');
    } else if (meta && meta.mode === 'edit') {
      if (meta.title !== undefined) doc.setTitle(meta.title);
      if (meta.author !== undefined) doc.setAuthor(meta.author);
      if (meta.subject !== undefined) doc.setSubject(meta.subject);
      if (meta.keywords !== undefined) {
        const kw = String(meta.keywords).split(',').map((s) => s.trim()).filter(Boolean);
        doc.setKeywords(kw);
      }
    } else if (!opts.losslessOptimize && meta && meta.mode === 'keep') {
      // keep existing
    }

    return await doc.save({ useObjectStreams: true });
  }

  return {
    parsePageRange,
    parseSplitGroups,
    buildEveryNChunks,
    loadPdfDocument,
    buildOrganizedPdf,
    mergePdfDocuments,
    splitPdfByGroups,
    imagesToPdf,
    readPdfMetadata,
    stampAndProcessPdf,
    buildZipBytes,
  };
});
