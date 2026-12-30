const fs = require("fs"),
  read = (p) => fs.readFileSync(p, "utf8"),
  mod = (p) => "node_modules/" + p,
  icons = require("lucide").icons;
function svg([tag, attrs, kids = []]) {
  return (
    "<" +
    tag +
    " " +
    Object.entries(attrs)
      .map(([k, v]) => k + '="' + v + '"')
      .join(" ") +
    ">" +
    kids.map(svg).join("") +
    "</" +
    tag +
    ">"
  );
}
const glyphs = Object.fromEntries(
  "PanelLeft Undo2 Redo2 Download Plus Minus ChevronLeft ChevronRight LockKeyhole FilePlus2 FolderOpen Files MousePointer2 Type Pencil Highlighter Square Circle ArrowUpRight Signature Image Crop RotateCw Copy Trash2 ChevronUp ChevronDown Search X ZoomIn Maximize2 Check RectangleHorizontal Eraser Moon Sun FileText Printer Ellipsis ShieldCheck FileDown ScanLine MoveRight Settings2 Bold Italic LayoutGrid Scissors Minimize2 Combine ChevronsUpDown Camera PanelsTopLeft FileSpreadsheet Lock Monitor ArrowLeftRight BookOpen Keyboard FolderDown"
    .split(" ")
    .map((k) => [k, svg(icons[k])]),
);
const bundle = [
  "pdf-lib/dist/pdf-lib.min.js",
  "fflate/umd/index.js",
  "pptxgenjs/dist/pptxgen.bundle.js",
  "@jspawn/qpdf-wasm/qpdf.js",
  "tesseract.js-core/tesseract-core-lstm.js",
]
  .map((p) => read(mod(p)))
  .join("\n;\n");
const encode = (p) =>
  fs
    .readFileSync(mod("pdfjs-dist/build/pdf." + p + "min.mjs"))
    .toString("base64");
const notices =
  "Includes English traineddata distributed by @tesseract.js-data/eng, Balearica (MIT), based on Tesseract English data (Apache 2.0).\n" +
  read("LICENSE").replace("2026 Serghei Topal", "Balearica") +
  "\n" +
  [
    "lucide/LICENSE",
    "@jspawn/qpdf-wasm/LICENSE",
    "pptxgenjs/LICENSE",
    "jszip/LICENSE.markdown",
    "tesseract.js-core/LICENSE",
    "pdf-lib/LICENSE.md",
    "pdfjs-dist/LICENSE",
    "fflate/LICENSE",
    "tslib/LICENSE.txt",
    "pako/LICENSE",
    "@pdf-lib/upng/LICENSE",
    "@pdf-lib/standard-fonts/LICENSE.md",
  ]
    .map((p) => p + "\n" + read(mod(p)))
    .join("\n\n");
fs.writeFileSync("NOTICES.txt", notices);
const app =
  "const icons=" +
  JSON.stringify(glyphs) +
  ',pdfSource="' +
  encode("") +
  '",workerSource="' +
  encode("worker.") +
  '";\n' +
  "const embedded=" +
  JSON.stringify(
    Object.fromEntries(
      Object.entries({
        tess: "tesseract.js-core/tesseract-core-lstm.wasm",
        eng: "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
        qpdf: "@jspawn/qpdf-wasm/qpdf.wasm",
      }).map(([k, p]) => [
        k,
        (k === "eng"
          ? fs.readFileSync(mod(p))
          : require("zlib").gzipSync(fs.readFileSync(mod(p)))
        ).toString("base64"),
      ]),
    ),
  ) +
  ";\n" +
  read("main.js") +
  "\n" +
  read("workbench.js");
fs.writeFileSync(
  "Leafdesk.html",
  read("template.html")
    .replace("/*STYLE*/", () => read("style.css"))
    .replace(
      "<!--CODE-->",
      () =>
        "<script>" +
        bundle.replace(/<\/script/gi, "<\\/script") +
        '\n</script><script type="module">' +
        app +
        "</script><template>" +
        notices.replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
        "</template>",
    ),
);
