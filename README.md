# Leafdesk 0.3.1

[Open Leafdesk](https://leafdesk-pdf.greatmoth32.chatgpt.site/) · [Try the sample](https://leafdesk-pdf.greatmoth32.chatgpt.site/Leafdesk#sample) · [Download the offline editor](https://leafdesk-pdf.greatmoth32.chatgpt.site/Leafdesk-0.3.1-portable.zip)

Leafdesk is a free PDF editor for your browser. Open a file, make changes and export a copy. No sign-in, document upload or subscription.

## Windows and macOS

1. Visit the link above and choose **Download**. Extract the ZIP and keep Leafdesk.html.
2. Double-click it to open it in a current desktop browser. If needed, use Open With and choose Chrome or Edge.
3. Pick **Try a sample** to explore the editor. Choose **All tools** to start a specific task.
4. Save your changes with **Export** before closing the tab.

The same standalone HTML file runs on both platforms. This is a portable browser application. No EXE or DMG installer is required. The hosted editor also offers a web app manifest and offline caching. Where available, use your browser’s Install option or Add to Dock. Keep the file for reliable offline access because browsers may clear caches.

## Editing shortcuts

Move a selected mark with the arrow keys. Hold Shift to move ten points at a time. Press Escape to cancel a drag. Apply text with Ctrl or Command and Enter. Find includes added notes and skips pages with crops, replacements or redactions. Export shows the selected page count before downloading.

## Tools

| Goal | How it works |
| --- | --- |
| Merge documents | Open several PDFs, PNGs, JPEGs or WebP images. Use the sidebar to append more. |
| Organize pages | Drag thumbnails on desktop or use the sidebar arrows. Insert blank pages, rotate, duplicate or delete. In the document menu, Organize pages can keep, rotate, reverse or remove a selection. |
| Split and extract | Export selected pages as one PDF or a ZIP of separate files. Try 3-1, 1,3-5, odd or even. |
| Add notes | Place text, highlighter, pen strokes, arrows and shapes. Move marks with Select. Drag blue handles on resizable marks. |
| Edit a text run | Choose Edit and click horizontal text. Review the white patch and font fit closely. |
| Fill and sign | Fill standard PDF text fields, checkboxes, radio buttons or dropdowns before markup. Draw a visual signature, or insert a stamp or photo. |
| Scan and read | Capture a photo on supported mobile devices, or pick an image. OCR reads English from rendered pages and lets you correct and save the text. |
| Compare | Add two documents and select any two pages. View the first, the second or a pink overlay of changed pixels. |
| Protect | Set a password on a PDF export. To open a protected file, enter its existing password. New copies are unprotected unless you explicitly select protection again. |
| Crop and redact | Drag over the area to retain or cover. Inspect the exported copy carefully. |
| Repair | Rebuild one readable PDF with qpdf. Recovery depends on the damage. |
| Convert | Export JPEG, PNG, Word, Excel or PowerPoint. Import text from DOCX, XLSX, PPTX, TXT, CSV and HTML. |
| Compress and finish | Choose lower-resolution JPEG compression or flattening. Add page numbers and a watermark. |
| Search | Search original embedded text. Text extraction is blocked after redaction, cropping or replacement. |

Use Command on macOS or Control on Windows/Linux with Z for undo, Shift + Z for redo, F for search and S to export. The history holds up to 50 actions.

## Privacy and limitations

Leafdesk processes documents in the current tab. The web version requests application files from the same origin. The service worker caches only the application assets. No analytics, cloud document storage or remote fonts. Your session is lost when the page closes. Reopening an export does not restore editable marks.

- Redaction rebuilds every exported page from rendered pixels. Original text remains in the workspace, source search and undo history. Review sensitive areas at high zoom in a separate viewer. This release has not undergone an independent security audit.
- Replacing text covers it on white and rasterizes that page. It does not reflow paragraphs. Crops also flatten the page. Flattening loses selectable text, interactive elements and links. Normal export can break forms, bookmarks and signatures. Drawn signatures are visual marks.
- Office imports render plain text into image pages. Charts, formulas, layout, graphics and fonts are not preserved. Word and Excel exports use original selectable text, omit annotations and cannot reconstruct every table. PowerPoint exports contain page images. English OCR produces text, not a searchable PDF. Verify recognized numbers and spelling.
- Pixel comparison scales the pages together and can miss subtle differences. Large documents can run out of memory. Compression can enlarge text-only PDFs. No PDF/A validation, certificate signing, AI translation, AI summarization, XFA or full Office layout conversion.
- Tested in Chromium on Linux. Safari, Windows, macOS and real mobile hardware still need hands-on testing. Use current browsers and trusted files.

## Build and verify

Use Node.js 22 or later. Run from the repository root.

```sh
npm ci --ignore-scripts --omit=optional
npm run build
python3 -m pip install playwright pymupdf python-docx openpyxl python-pptx
python3 -m playwright install chromium
npm test
python3 advanced.py
python3 regression.py
python3 portable.py build --web
```

Set CHROME_BIN to an existing Chromium executable if needed. The Python dependencies are for tests only. Serve this directory at localhost to exercise the web version. Bump the cache name in sw.js with each release. The generated editor embeds the PDF, OCR and conversion libraries and their notices.

## Contributing

Include your browser version, a minimal reproduction and the expected result. Use synthetic documents. Never post private records or signatures. Add a regression check when fixing a bug.

## License

MIT for Leafdesk code. PDF.js renders pages, pdf-lib builds PDFs, fflate handles archives and Lucide supplies icons. Tesseract and its English language data power OCR, qpdf handles PDF protection and repair, and PptxGenJS generates slides. See NOTICES.txt for third-party terms.
