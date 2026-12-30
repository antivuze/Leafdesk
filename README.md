# Leafdesk

A small, offline PDF editor in a single HTML file. Open it in a current desktop browser, drop in a document and export a copy. No account, upload step, server or installation.

## New in 0.2

- Choose Merge, Split, Compress or Sign on the welcome screen to open files directly into that workflow.
- Drag page thumbnails to reorder them on desktop. Use the sidebar arrows on smaller screens.
- Drag the blue handle to resize a shape, crop, redaction, image or signature. Signatures are trimmed to the ink and keep their proportions.
- On compact screens, open Tools to see every markup option. The page and zoom controls float above the bottom edge.
- Edits update the current thumbnail without rebuilding the entire sidebar.

## Try it

Download **Leafdesk.html** from this repository and open the downloaded file in Chrome or Edge. Choose **Explore a sample PDF** to try editing a three-page illustrated document. If you see source code on GitHub, use Download raw file.

## What you can do

| Task | Where to start |
| --- | --- |
| Merge PDF files and photos | Open several files together or choose Merge files in the document menu. PNG, JPEG and WebP images become pages. |
| Organize pages | Use the sidebar to move, rotate, duplicate, delete or insert a page. |
| Fill out paperwork | Open the document menu and choose Fill PDF form before adding marks. Text fields, checkboxes, dropdowns and radio buttons are supported for standard forms. Applying changes flattens fields in the current source file. |
| Add notes | Use Text, Draw, Highlight, Box, Circle or Arrow. Drag a mark with Select. Double-click your added text to revise it. |
| Replace printed words | Choose Edit and click a horizontal text run. Review the white patch and font fit closely. |
| Sign | Draw a visual signature, then drag to size it on the page. Use Image to insert a stamp or photo. |
| Crop or redact | Drag over the area to keep with Crop or the area to cover with Redact. Check the exported copy before sharing. |
| Pull out pages | Enter a range such as `1, 4-6` in Export. Choose separate PDFs for a ZIP archive. |
| Convert or compress | Choose PNG, JPEG, flattened PDF or lower-resolution JPEG compression. Multiple images download as a ZIP. |
| Number or watermark pages | Use the options in Export. Numbers follow the exported order. |
| Find text | Search original text or extract it from the document menu. Extraction is disabled after cropping, redaction or line replacement. |

Use Command on macOS or Control on Windows/Linux with Z for undo, Shift + Z for redo, F for search and S for export. The history holds up to 50 actions.

## Privacy and limitations

Leafdesk runs in the current tab. The build embeds its libraries and sets a content security policy blocking network connections. No analytics, storage service or remote fonts. Closing or refreshing discards the editing session. Save a copy first. Exported marks cannot be individually edited after reopening.

- **Redaction** rebuilds the entire export from rendered pixels. The original, undo history and source search still contain the original text in the open session. Check every sensitive area at high zoom in a separate viewer. This is an early release without an independent security audit.
- **Edit** covers and replaces a text run on white and rasterizes that page. It does not reflow paragraphs or reproduce embedded fonts. Crop also rasterizes its page. Flat exports lose selectable text, forms, bookmarks and links. Normal export rebuilds the PDF, so interactive elements and signatures may break.
- No OCR, native Office conversion, password handling, certificate signing or XFA support. Standard form fonts may reject some characters. Drawn signatures are visual marks only.
- Page rendering has pixel limits. Large documents can run out of browser memory. Compression works best on scans and may enlarge text-only PDFs. Check fonts, annotations, page order and file size before sharing.
- The desktop Chromium path is tested. Mobile browsers and Safari are experimental. Use a current browser and trusted input files.

## Build from source

Use Node.js 22 or later. Run these commands in the repository root.

```sh
npm ci --ignore-scripts --omit=optional
npm run build
```

The build produces Leafdesk.html and NOTICES.txt. Keep both in the distribution. Library licenses are also embedded in the HTML.

## Verify

The smoke tests run the application offline in Chromium, export real files and inspect them using PyMuPDF. They use generated fixtures and the built-in sample.

```sh
python3 -m pip install playwright pymupdf
python3 -m playwright install chromium
npm test
```

To use an existing Chromium executable, set CHROME_BIN to its full path. The Python packages are only needed for development.

## Contributing

Please include your browser version, a minimal reproduction and the expected result. Use synthetic documents in issue reports. Never post private records or signatures. Run the tests after changing the build and include a regression check when fixing a bug.

## License

MIT for Leafdesk code. PDF.js renders pages, pdf-lib builds PDFs, fflate packages exports and Lucide supplies icons. See NOTICES.txt for third-party terms.
