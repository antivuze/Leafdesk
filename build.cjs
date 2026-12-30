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
  "PanelLeft Undo2 Redo2 Download Plus Minus ChevronLeft ChevronRight LockKeyhole FilePlus2 FolderOpen Files MousePointer2 Type Pencil Highlighter Square Circle ArrowUpRight Signature Image Crop RotateCw Copy Trash2 ChevronUp ChevronDown Search X ZoomIn Maximize2 Check RectangleHorizontal Eraser Moon Sun FileText Printer Ellipsis ShieldCheck FileDown ScanLine MoveRight Settings2 Bold Italic LayoutGrid Scissors Minimize2 Combine ChevronsUpDown"
    .split(" ")
    .map((k) => [k, svg(icons[k])]),
);
const bundle = ["pdf-lib/dist/pdf-lib.min.js", "fflate/umd/index.js"]
  .map((p) => read(mod(p)))
  .join("\n;\n");
const encode = (p) =>
  fs
    .readFileSync(mod("pdfjs-dist/build/pdf." + p + "min.mjs"))
    .toString("base64");
const notices = [
  "lucide/LICENSE",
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
  read("main.js");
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
