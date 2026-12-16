const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const os = require('node:os');

const PDFLib = require('../lib/pdf-lib.min.js');
const Engine = require('../pdf-engine.js');

async function makeSamplePdf(pageSizes) {
  const doc = await PDFLib.PDFDocument.create();
  for (let i = 0; i < pageSizes.length; i++) {
    const [w, h] = pageSizes[i];
    const page = doc.addPage([w, h]);
    page.drawText(`Page ${i + 1}`, { x: 20, y: h - 40, size: 16 });
  }
  return await doc.save();
}

test('parsePageRange handles standard, reverse, all, and invalid ranges', () => {
  assert.deepEqual(Engine.parsePageRange('', 4).pages, [1, 2, 3, 4]);
  assert.deepEqual(Engine.parsePageRange('all', 3).pages, [1, 2, 3]);
  assert.deepEqual(Engine.parsePageRange('1-3, 5, 4-3', 5, { dedupe: true }).pages, [1, 2, 3, 5, 4]);
  assert.deepEqual(Engine.parsePageRange('2, 2, 3-2', 4, { dedupe: false }).pages, [2, 2, 3, 2]);
  assert.equal(Engine.parsePageRange('1-6', 5).errorCode, 'OUT_OF_RANGE');
  assert.equal(Engine.parsePageRange('1-a', 5).errorCode, 'SYNTAX_ERROR');
});

test('parseSplitGroups and buildEveryNChunks produce accurate groups', () => {
  const g = Engine.parseSplitGroups('1-2; 3; 4-5', 5);
  assert.equal(g.errorCode, null);
  assert.deepEqual(g.groups, [[1, 2], [3], [4, 5]]);
  assert.deepEqual(Engine.buildEveryNChunks(5, 2), [[1, 2], [3, 4], [5]]);
});

test('mergePdfDocuments merges full and subset pages preserving dimensions', async () => {
  const pdfA = await makeSamplePdf([[200, 300], [210, 310], [220, 320]]);
  const pdfB = await makeSamplePdf([[400, 500], [410, 510]]);

  const mergedBytes = await Engine.mergePdfDocuments(PDFLib, [
    { bytes: pdfA, pages: [1, 3] },
    { bytes: pdfB },
  ]);

  const outDoc = await PDFLib.PDFDocument.load(mergedBytes);
  assert.equal(outDoc.getPageCount(), 4);
  assert.deepEqual(outDoc.getPage(0).getSize(), { width: 200, height: 300 });
  assert.deepEqual(outDoc.getPage(1).getSize(), { width: 220, height: 320 });
  assert.deepEqual(outDoc.getPage(2).getSize(), { width: 400, height: 500 });
  assert.deepEqual(outDoc.getPage(3).getSize(), { width: 410, height: 510 });
});

test('splitPdfByGroups splits PDF into multiple valid PDFs', async () => {
  const pdf = await makeSamplePdf([[100, 100], [200, 200], [300, 300], [400, 400]]);
  const outputs = await Engine.splitPdfByGroups(PDFLib, pdf, [[1, 4], [2, 3]]);

  assert.equal(outputs.length, 2);
  const doc0 = await PDFLib.PDFDocument.load(outputs[0].bytes);
  const doc1 = await PDFLib.PDFDocument.load(outputs[1].bytes);
  assert.equal(doc0.getPageCount(), 2);
  assert.deepEqual(doc0.getPage(0).getSize(), { width: 100, height: 100 });
  assert.deepEqual(doc0.getPage(1).getSize(), { width: 400, height: 400 });
  assert.equal(doc1.getPageCount(), 2);
  assert.deepEqual(doc1.getPage(0).getSize(), { width: 200, height: 200 });
  assert.deepEqual(doc1.getPage(1).getSize(), { width: 300, height: 300 });
});

test('buildOrganizedPdf supports removing, reordering, and rotating pages', async () => {
  const pdf = await makeSamplePdf([[100, 100], [200, 200], [300, 300]]);
  const outBytes = await Engine.buildOrganizedPdf(
    PDFLib,
    { doc1: pdf },
    [
      { docId: 'doc1', pageIndex: 2, rotateDelta: 90 },
      { docId: 'doc1', pageIndex: 0, rotateDelta: 180 },
    ]
  );

  const outDoc = await PDFLib.PDFDocument.load(outBytes);
  assert.equal(outDoc.getPageCount(), 2);
  assert.deepEqual(outDoc.getPage(0).getSize(), { width: 300, height: 300 });
  assert.equal(outDoc.getPage(0).getRotation().angle, 90);
  assert.deepEqual(outDoc.getPage(1).getSize(), { width: 100, height: 100 });
  assert.equal(outDoc.getPage(1).getRotation().angle, 180);
});

test('buildZipBytes creates a valid ZIP archive readable by standard unzip/python zipfile', async () => {
  const pdfA = await makeSamplePdf([[150, 200]]);
  const pdfB = await makeSamplePdf([[250, 300]]);
  const zipBytes = Engine.buildZipBytes([
    { name: 'part_1.pdf', bytes: pdfA },
    { name: 'tài_liệu_2.pdf', bytes: pdfB },
  ]);

  const tmpZip = path.join(os.tmpdir(), `pdf-helpers-test-${Date.now()}.zip`);
  fs.writeFileSync(tmpZip, zipBytes);
  try {
    const names = execFileSync('python3', [
      '-c',
      'import zipfile, sys; z = zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(len(z.namelist()))',
      tmpZip,
    ], { encoding: 'utf8' }).trim();
    assert.equal(names, '2');
  } finally {
    fs.unlinkSync(tmpZip);
  }
});

// Valid 1x1 red RGBA PNG generated cleanly for Node tests
const SAMPLE_PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
  'base64'
);

test('imagesToPdf creates A4, Letter, and Fit-to-Image PDFs from PNG images', async () => {
  const a4Bytes = await Engine.imagesToPdf(
    PDFLib,
    [
      { bytes: SAMPLE_PNG_1X1, mime: 'image/png' },
      { bytes: SAMPLE_PNG_1X1, mime: 'image/png' },
    ],
    { pageSize: 'a4', orientation: 'portrait', marginPt: 16 }
  );
  const a4Doc = await PDFLib.PDFDocument.load(a4Bytes);
  assert.equal(a4Doc.getPageCount(), 2);
  const size0 = a4Doc.getPage(0).getSize();
  assert.ok(Math.abs(size0.width - 595.28) < 0.1);
  assert.ok(Math.abs(size0.height - 841.89) < 0.1);

  const fitBytes = await Engine.imagesToPdf(
    PDFLib,
    [{ bytes: SAMPLE_PNG_1X1, mime: 'image/png' }],
    { pageSize: 'fit', marginPt: 10 }
  );
  const fitDoc = await PDFLib.PDFDocument.load(fitBytes);
  assert.deepEqual(fitDoc.getPage(0).getSize(), { width: 21, height: 21 });
});

test('stampAndProcessPdf applies watermark, page numbers, metadata edit/strip, and lossless optimize', async () => {
  const basePdf = await makeSamplePdf([[595, 842], [595, 842], [595, 842]]);

  const stampedBytes = await Engine.stampAndProcessPdf(PDFLib, basePdf, {
    losslessOptimize: false,
    watermark: {
      enabled: true,
      imageBytes: SAMPLE_PNG_1X1,
      opacity: 0.3,
      angleDeg: -45,
      position: 'tiled',
    },
    pageNumbers: {
      enabled: true,
      position: 'bottom-center',
      format: 'n-of-total',
      startFrom: 1,
      fontSize: 11,
    },
    metadata: {
      mode: 'edit',
      title: 'Annual Report',
      author: 'Digital Solutions Support',
      subject: 'Finance',
      keywords: 'pdf, report',
    },
  });

  const meta = await Engine.readPdfMetadata(PDFLib, stampedBytes);
  assert.equal(meta.pageCount, 3);
  assert.equal(meta.title, 'Annual Report');
  assert.equal(meta.author, 'Digital Solutions Support');
  assert.equal(meta.subject, 'Finance');

  const strippedBytes = await Engine.stampAndProcessPdf(PDFLib, stampedBytes, {
    losslessOptimize: true,
    metadata: { mode: 'strip' },
  });
  const cleanMeta = await Engine.readPdfMetadata(PDFLib, strippedBytes);
  assert.equal(cleanMeta.pageCount, 3);
  assert.equal(cleanMeta.title, '');
  assert.equal(cleanMeta.author, '');
  assert.equal(cleanMeta.subject, '');
});
