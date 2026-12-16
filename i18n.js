/**
 * Bilingual translations (Vietnamese & English) for PDF Helpers.
 */
(function (root) {
  'use strict';

  const I18N = {
    vi: {
      brandName: 'PDF Helpers',
      brandTagline: 'Ghép, Cắt & Xóa trang PDF trên trình duyệt',
      privacyBadge: '100% trên thiết bị • Không tải lên máy chủ',
      langToggle: 'EN',
      langAria: 'Switch language to English',

      heroTitle: 'Xử lý PDF an toàn ngay trên trình duyệt',
      heroDesc: 'Ghép nhiều file PDF, cắt tách trang hoặc xóa, xoay và sắp xếp lại trang nhanh chóng trên iPhone, Android và máy tính — dữ liệu không bao giờ rời khỏi thiết bị của bạn.',

      tabMerge: 'Ghép PDF',
      tabSplit: 'Cắt / Tách PDF',
      tabOrganize: 'Xóa & Sắp xếp',

      // Merge mode
      mergeDropTitle: 'Chọn hoặc kéo thả các file PDF cần ghép',
      mergeDropSub: 'Hỗ trợ nhiều file cùng lúc • Chọn từ Tệp (Files) trên iPhone',
      mergeAddBtn: '+ Thêm file PDF',
      mergeClearBtn: 'Xóa danh sách',
      mergeSubByFile: 'Sắp xếp theo File',
      mergeSubByPage: 'Tổ chức từng trang',
      mergeRangeLabel: 'Trang lấy (tùy chọn)',
      mergeRangePlaceholder: 'Tất cả (VD: 1-3, 5)',
      mergeOutputName: 'Tên file đầu ra',
      mergeActionBtn: 'Ghép PDF ngay',
      mergeEmptyHint: 'Thêm ít nhất 1 file PDF để bắt đầu ghép hoặc lọc trang.',
      mergeStats: '{files} file • {pages} trang',

      // Split mode
      splitDropTitle: 'Chọn file PDF để cắt / tách trang',
      splitDropSub: 'Chạm vào trang để chọn hoặc nhập khoảng trang • Hoạt động mượt trên Safari iPhone',
      splitPickBtn: 'Chọn file PDF',
      splitChangeBtn: 'Đổi file khác',
      splitModeExtract: 'Trích xuất thành 1 PDF',
      splitModeGroups: 'Cắt thành nhiều file theo khoảng',
      splitModeEveryN: 'Tách mỗi N trang',
      splitRangeLabel: 'Trang muốn trích xuất',
      splitRangePlaceholder: 'VD: 1-3, 5, 8-10',
      splitGroupsLabel: 'Các khoảng tách (ngăn cách bằng dấu ; )',
      splitGroupsPlaceholder: 'VD: 1-3; 4-6; 7-10',
      splitEveryNLabel: 'Số trang mỗi file',
      splitSelectAll: 'Chọn tất cả',
      splitSelectNone: 'Bỏ chọn',
      splitSelectOdd: 'Trang lẻ',
      splitSelectEven: 'Trang chẵn',
      splitInvert: 'Đảo chọn',
      splitActionExtract: 'Tạo PDF trích xuất ({count} trang)',
      splitActionMulti: 'Tách thành {count} file PDF',
      splitSelectedInfo: 'Đã chọn {selected} / {total} trang',

      // Organize / Remove mode
      orgDropTitle: 'Chọn file PDF để xóa, xoay hoặc đổi thứ tự trang',
      orgDropSub: 'Chạm nút xóa trên trang cần bỏ, xoay 90° hoặc di chuyển vị trí trang',
      orgPickBtn: 'Chọn file PDF',
      orgChangeBtn: 'Đổi file khác',
      orgRemoveInputLabel: 'Xóa nhanh theo số trang',
      orgRemoveInputPlaceholder: 'VD: 2, 4-6 (nhấn Áp dụng)',
      orgApplyRemoveBtn: 'Áp dụng xóa',
      orgRestoreAllBtn: 'Khôi phục tất cả',
      orgRemainingInfo: 'Còn lại {kept} / {total} trang (đã đánh dấu xóa {removed})',
      orgActionBtn: 'Xuất PDF mới ({count} trang)',
      orgMarkedRemove: 'Sẽ xóa',
      orgRestorePage: 'Khôi phục',
      orgRemovePage: 'Xóa trang',

      // Common page card & controls
      pageLabel: 'Trang {n}',
      pagesCount: '{n} trang',
      moveEarlier: 'Đưa lên trước',
      moveLater: 'Đưa ra sau',
      rotateLeft: 'Xoay trái 90°',
      rotateRight: 'Xoay phải 90°',
      previewPage: 'Xem lớn',
      removeFile: 'Xóa file',
      fileInfo: '{pages} trang • {size}',
      loadingThumbs: 'Đang tạo ảnh xem trước trang...',
      liteModeNotice: 'File có {pages} trang — ảnh xem trước được tải dần khi bạn cuộn để tiết kiệm bộ nhớ trên điện thoại.',

      // Result card
      resultTitle: 'Xử lý hoàn tất!',
      resultSingleDesc: '{name} • {pages} trang • {size}',
      resultMultiDesc: 'Đã tách thành {count} file PDF riêng biệt',
      downloadBtn: 'Tải xuống PDF',
      shareBtn: 'Lưu vào Tệp / Chia sẻ',
      previewOutBtn: 'Mở xem thử',
      downloadZipBtn: 'Tải tất cả (.ZIP)',
      closeResult: 'Đóng',
      processing: 'Đang xử lý PDF trên trình duyệt...',

      // Preview modal
      previewTitle: 'Xem trước trang {n}',
      closeModal: 'Đóng',

      // Errors
      errNotPdf: 'File "{name}" không phải định dạng PDF hợp lệ.',
      errEncrypted: 'File "{name}" đang có mật khẩu bảo vệ. Vui lòng mở khóa trước khi tải lên.',
      errCorrupt: 'Không thể đọc file "{name}". File có thể bị hỏng.',
      errRangeSyntax: 'Cú pháp khoảng trang không hợp lệ: "{detail}". Ví dụ đúng: 1-3, 5.',
      errRangeBounds: 'Số trang "{detail}" vượt quá tổng số trang ({total}).',
      errNoPagesSelected: 'Chưa có trang nào được chọn để xuất.',
      errAllPagesRemoved: 'Bạn đã xóa toàn bộ trang. Cần giữ lại ít nhất 1 trang.',
      errGeneric: 'Có lỗi xảy ra: {msg}',

      // SEO & FAQ
      featuresHeading: 'Tính năng nổi bật — An toàn tuyệt đối trên trình duyệt',
      feat1Title: 'Không tải file lên máy chủ',
      feat1Desc: 'Mọi thao tác ghép, cắt, xóa và xoay trang PDF chạy 100% bằng JavaScript ngay trên RAM trình duyệt của bạn.',
      feat2Title: 'Tối ưu cho Safari iPhone & Mobile',
      feat2Desc: 'Hỗ trợ nút "Lưu vào Tệp / Chia sẻ" gốc của iOS, thao tác chạm lớn rõ ràng và tối ưu bộ nhớ khi xem nhiều trang.',
      feat3Title: 'Ghép, cắt & sắp xếp linh hoạt',
      feat3Desc: 'Ghép nhiều file theo thứ tự, chọn riêng từng khoảng trang, tách hàng loạt tải về dạng ZIP hoặc xóa trang chỉ với 1 chạm.',
      faqHeading: 'Câu hỏi thường gặp',
      faq1Q: 'File PDF của tôi có được gửi lên internet không?',
      faq1A: 'Không. Toàn bộ quá trình đọc và tạo file PDF diễn ra hoàn toàn ngoại tuyến trong trình duyệt bằng thư viện pdf-lib và PDF.js. Sau khi tải trang xong, bạn thậm chí có thể tắt mạng mà vẫn dùng bình thường.',
      faq2Q: 'Trên iPhone (Safari) lưu file kết quả ở đâu?',
      faq2A: 'Bạn có thể nhấn "Lưu vào Tệp / Chia sẻ" để lưu trực tiếp vào ứng dụng Tệp (Files) / iCloud Drive, hoặc nhấn "Tải xuống PDF" để lưu vào thư mục Tải về (Downloads) của Safari.',
      faq3Q: 'Chất lượng chữ và hình ảnh trong PDF có bị giảm không?',
      faq3A: 'Không. Công cụ sao chép trực tiếp cấu trúc vector, font chữ và ảnh gốc của từng trang PDF nên giữ nguyên độ nét 100%.',

      footerNote: '© 2026 Hỗ Trợ Giải Pháp Số (hotroso.github.io) • Xử lý 100% phía trình duyệt.',
    },

    en: {
      brandName: 'PDF Helpers',
      brandTagline: 'Merge, Split & Remove PDF Pages in Your Browser',
      privacyBadge: '100% Client-Side • Zero Server Uploads',
      langToggle: 'VI',
      langAria: 'Chuyển sang tiếng Việt',

      heroTitle: 'Private PDF Tools Right in Your Browser',
      heroDesc: 'Merge multiple PDFs, cut or split pages, remove, rotate and reorder pages directly on iPhone, Android, and desktop — your files never leave your device.',

      tabMerge: 'Merge PDF',
      tabSplit: 'Cut / Split PDF',
      tabOrganize: 'Remove & Reorder',

      // Merge mode
      mergeDropTitle: 'Select or drop PDF files to merge',
      mergeDropSub: 'Add multiple files • Works seamlessly with iPhone Files app',
      mergeAddBtn: '+ Add PDF Files',
      mergeClearBtn: 'Clear All',
      mergeSubByFile: 'Order by File',
      mergeSubByPage: 'Organize All Pages',
      mergeRangeLabel: 'Pages to include (optional)',
      mergeRangePlaceholder: 'All (e.g. 1-3, 5)',
      mergeOutputName: 'Output filename',
      mergeActionBtn: 'Merge PDF Now',
      mergeEmptyHint: 'Add at least 1 PDF file to start merging or extracting.',
      mergeStats: '{files} files • {pages} pages',

      // Split mode
      splitDropTitle: 'Choose a PDF file to cut or split',
      splitDropSub: 'Tap pages visually or enter page ranges • Optimized for iOS Safari',
      splitPickBtn: 'Choose PDF File',
      splitChangeBtn: 'Change File',
      splitModeExtract: 'Extract into 1 PDF',
      splitModeGroups: 'Split by Custom Ranges',
      splitModeEveryN: 'Split Every N Pages',
      splitRangeLabel: 'Pages to extract',
      splitRangePlaceholder: 'e.g. 1-3, 5, 8-10',
      splitGroupsLabel: 'Page ranges (separated by ; )',
      splitGroupsPlaceholder: 'e.g. 1-3; 4-6; 7-10',
      splitEveryNLabel: 'Pages per output file',
      splitSelectAll: 'Select All',
      splitSelectNone: 'Clear',
      splitSelectOdd: 'Odd',
      splitSelectEven: 'Even',
      splitInvert: 'Invert',
      splitActionExtract: 'Create Extracted PDF ({count} pages)',
      splitActionMulti: 'Split into {count} PDFs',
      splitSelectedInfo: '{selected} / {total} pages selected',

      // Organize / Remove mode
      orgDropTitle: 'Choose a PDF to remove, rotate, or reorder pages',
      orgDropSub: 'Tap a page to mark for removal, rotate 90°, or reorder',
      orgPickBtn: 'Choose PDF File',
      orgChangeBtn: 'Change File',
      orgRemoveInputLabel: 'Quick remove by page numbers',
      orgRemoveInputPlaceholder: 'e.g. 2, 4-6 (tap Apply)',
      orgApplyRemoveBtn: 'Apply Remove',
      orgRestoreAllBtn: 'Restore All',
      orgRemainingInfo: '{kept} / {total} pages kept ({removed} marked to remove)',
      orgActionBtn: 'Export New PDF ({count} pages)',
      orgMarkedRemove: 'Removing',
      orgRestorePage: 'Restore',
      orgRemovePage: 'Remove',

      // Common page card & controls
      pageLabel: 'Page {n}',
      pagesCount: '{n} pages',
      moveEarlier: 'Move earlier',
      moveLater: 'Move later',
      rotateLeft: 'Rotate left 90°',
      rotateRight: 'Rotate right 90°',
      previewPage: 'Zoom preview',
      removeFile: 'Remove file',
      fileInfo: '{pages} pages • {size}',
      loadingThumbs: 'Rendering page previews...',
      liteModeNotice: 'This PDF has {pages} pages — previews render lazily as you scroll to keep mobile memory fast.',

      // Result card
      resultTitle: 'Done!',
      resultSingleDesc: '{name} • {pages} pages • {size}',
      resultMultiDesc: 'Split into {count} separate PDF files',
      downloadBtn: 'Download PDF',
      shareBtn: 'Save to Files / Share',
      previewOutBtn: 'Preview',
      downloadZipBtn: 'Download All (.ZIP)',
      closeResult: 'Close',
      processing: 'Processing PDF in your browser...',

      // Preview modal
      previewTitle: 'Page {n} Preview',
      closeModal: 'Close',

      // Errors
      errNotPdf: '"{name}" is not a valid PDF file.',
      errEncrypted: '"{name}" is password-protected. Please unlock it first.',
      errCorrupt: 'Could not read "{name}". The file may be corrupted.',
      errRangeSyntax: 'Invalid page range syntax: "{detail}". Example: 1-3, 5.',
      errRangeBounds: 'Page "{detail}" is outside the document range (1-{total}).',
      errNoPagesSelected: 'Please select at least 1 page to export.',
      errAllPagesRemoved: 'All pages are marked for removal. Keep at least 1 page.',
      errGeneric: 'Error: {msg}',

      // SEO & FAQ
      featuresHeading: 'Key Features — Private by Design',
      feat1Title: 'Zero Server Uploads',
      feat1Desc: 'All merging, splitting, deleting, and rotating happens 100% locally inside your browser memory.',
      feat2Title: 'Built for iPhone Safari & Mobile',
      feat2Desc: 'Includes native iOS "Save to Files / Share" support, large touch controls, and memory-safe lazy previews.',
      feat3Title: 'Flexible Merge, Split & Organize',
      feat3Desc: 'Reorder files or individual pages, extract ranges, batch-split to ZIP, or remove unwanted pages in one tap.',
      faqHeading: 'Frequently Asked Questions',
      faq1Q: 'Are my PDF files uploaded to any server?',
      faq1A: 'No. Every operation runs completely locally in your browser using pdf-lib and PDF.js. Even if you go offline after loading the page, it continues working.',
      faq2Q: 'How do I save the output PDF on iPhone Safari?',
      faq2A: 'Tap "Save to Files / Share" to open the native iOS Share Sheet and save directly to Files or iCloud Drive, or tap "Download PDF" to save to Safari Downloads.',
      faq3Q: 'Does it reduce PDF text or image quality?',
      faq3A: 'No. Pages are copied directly at the PDF object level without re-rasterizing, preserving 100% original vector text and image quality.',

      footerNote: '© 2026 Digital Solutions Support (hotroso.github.io) • 100% Browser-Based.',
    },
  };

  root.PDFHelpersI18n = I18N;
})(typeof globalThis !== 'undefined' ? globalThis : this);
