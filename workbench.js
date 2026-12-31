// Local processing. These modules start only when their tools are used.
function asset(key) {
  const s = atob(embedded[key]),
    buf = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) buf[i] = s.charCodeAt(i);
  return fflate.gunzipSync(buf);
}
async function processPDF(data, args) {
  const compiled = await WebAssembly.compile(asset("qpdf"));
  const engine = await Module({
    instantiateWasm(imports, ready) {
      const instance = new WebAssembly.Instance(compiled, imports);
      ready(instance, compiled);
      return instance.exports;
    },
    print: () => {},
    printErr: () => {},
  });
  engine.FS.writeFile("/input.pdf", data);
  try {
    const code = engine.callMain([...args, "/input.pdf", "/out.pdf"]);
    if (code && code !== 3) throw Error();
    const result = engine.FS.readFile("/out.pdf");
    if (result.length < 10) throw Error();
    return result;
  } catch {
    throw Error(
      args[0].startsWith("--password")
        ? "Unable to open the PDF. Check the password."
        : "PDF processing failed. Try another document.",
    );
  }
}
function requestPassword() {
  return new Promise((resolve) => {
    modal(
      "Protected document",
      '<p>Enter the password to open this PDF locally. To keep your exported copy protected, set a password in Export.</p><input type="password" id="unlock" placeholder="Document password" autocomplete="off">',
      "Open",
      () => {
        const value = $("unlock").value;
        $("unlock").value = "";
        resolve(value);
        close();
      },
    );
    $("modal").addEventListener(
      "close",
      () => {
        if ($("unlock")) $("unlock").value = "";
        resolve(null);
      },
      { once: true },
    );
    $("unlock").onkeydown = (e) => {
      if (e.key === "Enter") $("foot").firstChild.click();
    };
    $("unlock").focus();
  });
}
function organize() {
  modal(
    "Organize pages",
    '<label>Pages<input id="subset" placeholder="All pages, 5-1, 3, odd or even"></label><p>Enter pages in the order you want. Repeat a number to duplicate a page.</p><select id="operation" aria-label="Operation"><option value="keep">Keep in this order</option><option value="reverse">Reverse the selection in place</option><option value="rotate">Rotate selected pages 90°</option><option value="remove">Remove selected pages</option></select><p id="countLabel"></p>',
    "Apply",
    () => {
      try {
        const idx = range($("subset").value),
          op = $("operation").value,
          unique = [...new Set(idx)];
        if (op === "remove" && unique.length === pages.length)
          throw Error("Keep at least one page.");
        save();
        if (op === "keep") pages = idx.map((i) => structuredClone(pages[i]));
        if (op === "reverse") {
          const sequence = unique.map((i) => pages[i]).reverse();
          unique.forEach((v, k) => (pages[v] = sequence[k]));
        }
        if (op === "rotate")
          unique.forEach((i) => (pages[i].rot = (pages[i].rot + 90) % 360));
        if (op === "remove") {
          const remove = new Set(unique);
          pages = pages.filter((_, i) => !remove.has(i));
        }
        index = 0;
        close();
        refresh();
      } catch (e) {
        $("countLabel").textContent = e.message;
      }
    },
  );
  $("subset").oninput = () => {
    try {
      $("countLabel").textContent =
        range($("subset").value).length + " pages selected";
    } catch (e) {
      $("countLabel").textContent = e.message;
    }
  };
  $("subset").oninput();
}
async function previewPage(p, scale = 2, limit = 9000000) {
  const pg = await sourcePage(p),
    v = pg.getViewport({ scale: 1, rotation: pg.rotate + p.rot });
  const copy = { ...p, w: v.width, h: v.height },
    c = await raster(copy, scale, limit);
  paint(c, copy);
  return cropped(c, copy);
}
function compareDialog() {
  if (pages.length < 2)
    return modal(
      "Compare pages",
      "<p>Add another PDF to compare it with this page. Added pages join the current document.</p>",
      "Add file",
      () => {
        close();
        pickFiles("Compare");
      },
    );
  modal(
    "Compare pages",
    '<div class="row"><label>First<input id="leftPage" type="number" min="1"></label><label>Second<input id="rightPage" type="number" min="1"></label></div><p>Pink marks changed pixels. Pages are scaled to the same size.</p><div id="diffView"></div><p id="diffResult"></p>',
    "Compare",
    async () => {
      const a = pages[+$("leftPage").value - 1],
        b = pages[+$("rightPage").value - 1],
        view = $("diffView"),
        label = $("diffResult");
      if (!a || !b) {
        label.textContent = "Select two valid page numbers.";
        return;
      }
      label.textContent = "Comparing…";
      try {
        const l = await previewPage(a, 1.8, 2800000),
          r = await previewPage(b, 1.8, 2800000),
          c = canvas(l.width, l.height),
          g = c.getContext("2d");
        g.drawImage(r, 0, 0, c.width, c.height);
        const u = l.getContext("2d").getImageData(0, 0, c.width, c.height),
          v = g.getImageData(0, 0, c.width, c.height);
        let n = 0;
        for (let i = 0; i < u.data.length; i += 4) {
          const x = u.data,
            y = v.data;
          if (
            Math.max(...[0, 1, 2].map((j) => Math.abs(x[i + j] - y[i + j]))) >
            36
          ) {
            n++;
            x[i] = 245;
            x[i + 1] = 20;
            x[i + 2] = 92;
          } else
            for (let j = 0; j < 3; j++)
              x[i + j] = Math.round(115 + x[i + j] * 0.55);
        }
        g.putImageData(u, 0, 0);
        view.replaceChildren(c);
        label.textContent = n
          ? ((100 * n) / (c.width * c.height)).toFixed(2) +
            "% of pixels differ."
          : "No visible differences at this resolution.";
        const controls = document.createElement("div");
        controls.className = "row center";
        for (const [name, img] of [
          ["First", l],
          ["Changes", c],
          ["Second", r],
        ]) {
          const b = document.createElement("button");
          b.textContent = name;
          b.onclick = () => view.firstChild.replaceWith(img);
          controls.append(b);
        }
        view.append(controls);
      } catch {
        label.textContent = "Could not compare these pages.";
      }
    },
  );
  $("leftPage").value = index === 0 ? 1 : index;
  $("rightPage").value = index === 0 ? 2 : index + 1;
}
function ocrDialog() {
  modal(
    "Recognize text",
    '<p>English OCR reads visible text from scans, photos and marked pages. Check spelling and numbers before using the result.</p><label>Pages<input id="ocrRange"></label><p id="ocrInfo"></p>',
    "Read text",
    async () => {
      const info = $("ocrInfo"),
        btn = $("foot").firstChild,
        dlg = $("modal");
      let api, engine;
      try {
        const ids = range($("ocrRange").value);
        btn.disabled = true;
        info.textContent = "Preparing English OCR…";
        engine = await TesseractCore({
          wasmBinary: asset("tess"),
          print: () => {},
          printErr: () => {},
          TesseractProgress: () => {},
        });
        engine.FS.writeFile("/eng.traineddata", asset("eng"));
        api = new engine.TessBaseAPI();
        if (api.Init(null, "eng", 1) !== 0)
          throw Error("Unable to initialize OCR.");
        const result = [];
        for (const [k, i] of ids.entries()) {
          if (!dlg.open || !info.isConnected) return;
          info.textContent =
            "Reading page " + (k + 1) + " of " + ids.length + "…";
          const c = await previewPage(pages[i], 2.65, 6500000);
          engine.FS.writeFile("/input", new Uint8Array(await bytes(c)));
          if (api.SetImageFile(1, 0) === 1)
            throw Error("Cannot read this page.");
          api.SetPageSegMode(3);
          result.push(api.GetUTF8Text().trim());
        }
        if (!dlg.open || !info.isConnected) return;
        modal(
          "Recognized text",
          '<textarea id="recognized" aria-label="Recognized text" placeholder="No text found"></textarea><p>Review and correct the text before saving.</p>',
          "Save text",
          () => {
            download($("recognized").value, filename + " OCR.txt");
            close();
          },
        );
        $("recognized").value = result.join("\n\n");
      } catch (e) {
        info.textContent = e.message;
        btn.disabled = false;
      } finally {
        if (api) {
          api.End();
          engine.destroy(api);
        }
      }
    },
  );
  $("ocrRange").value = String(index + 1);
}
const xml = (s) =>
  String(s)
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const officeNS =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const rels = (rows) =>
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  rows
    .map(
      ([t, path], i) =>
        '<Relationship Id="rId' +
        (i + 1) +
        '" Type="' +
        officeNS +
        "/" +
        t +
        '" Target="' +
        path +
        '"/>',
    )
    .join("") +
  "</Relationships>";
function wordOrSheet(pages, word) {
  const zip = {},
    put = (key, value) =>
      (zip[key] = fflate.strToU8(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + value,
      ));
  const root = word ? "word/document.xml" : "xl/workbook.xml",
    content = word ? "wordprocessingml.document" : "spreadsheetml.sheet";
  put("_rels/.rels", rels([["officeDocument", root]]));
  put(
    "[Content_Types].xml",
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/' +
      root +
      '" ContentType="application/vnd.openxmlformats-officedocument.' +
      content +
      '.main+xml"/>' +
      (word
        ? ""
        : '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>') +
      "</Types>",
  );
  if (word) {
    put(
      root,
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
        pages
          .map((lines) =>
            lines
              .map(
                (cells) =>
                  '<w:p><w:r><w:t xml:space="preserve">' +
                  xml(cells.join(" ")) +
                  "</w:t></w:r></w:p>",
              )
              .join(""),
          )
          .join('<w:p><w:r><w:br w:type="page"/></w:r></w:p>') +
        "</w:body></w:document>",
    );
  } else {
    const ns = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    put(
      root,
      '<workbook xmlns="' +
        ns +
        '" xmlns:r="' +
        officeNS +
        '"><sheets><sheet name="Extracted rows" sheetId="1" r:id="rId1"/></sheets></workbook>',
    );
    put(
      "xl/_rels/workbook.xml.rels",
      rels([["worksheet", "worksheets/sheet1.xml"]]),
    );
    const rows = [
      ["Page", "Text"],
      ...pages.flatMap((lines, i) => lines.map((l) => [i + 1, ...l])),
    ];
    put(
      "xl/worksheets/sheet1.xml",
      '<worksheet xmlns="' +
        ns +
        '"><cols><col min="1" max="1" width="9" customWidth="1"/><col min="2" max="30" width="28" customWidth="1"/></cols><sheetData>' +
        rows
          .map(
            (r, i) =>
              '<row r="' +
              (i + 1) +
              '">' +
              r
                .map(
                  (v) =>
                    '<c t="inlineStr"><is><t xml:space="preserve">' +
                    xml(v) +
                    "</t></is></c>",
                )
                .join("") +
              "</row>",
          )
          .join("") +
        "</sheetData></worksheet>",
    );
  }
  return fflate.zipSync(zip);
}
async function officeExport(ids, opt) {
  if (opt.format === "pptx") {
    const deck = new PptxGenJS();
    deck.author = "";
    deck.company = "";
    deck.title = filename;
    let w, h;
    for (let [k, i] of ids.entries()) {
      const c = await previewPage(pages[i]);
      decorate(c, opt, k + 1);
      if (!k) {
        w = c.width >= c.height ? 12 : 8;
        h = Math.min(20, Math.max(3, (w * c.height) / c.width));
        deck.defineLayout({ name: "Pages", width: w, height: h });
        deck.layout = "Pages";
      }
      const f = Math.min(w / c.width, h / c.height),
        sw = c.width * f,
        sh = c.height * f;
      deck
        .addSlide()
        .addImage({
          data: c.toDataURL("image/jpeg", 0.92),
          x: (w - sw) / 2,
          y: (h - sh) / 2,
          w: sw,
          h: sh,
        });
    }
    return new Uint8Array(await deck.write({ outputType: "arraybuffer" }));
  }
  if (
    pages.some((p) =>
      p.marks.some((m) => ["Redact", "Crop", "Edit"].includes(m.kind)),
    )
  )
    throw Error(
      "Original text export disabled for covered, replaced or cropped content.",
    );
  const all = [];
  for (let i of ids) {
    const pg = await sourcePage(pages[i]),
      items = (await pg.getTextContent()).items;
    const lines = [];
    let row = [],
      y;
    for (const item of items) {
      if (!item.str?.trim()) continue;
      if (
        y !== undefined &&
        Math.abs(item.transform[5] - y) > 3 &&
        row.length
      ) {
        lines.push(row);
        row = [];
      }
      y = item.transform[5];
      row.push(item.str.trim());
      if (item.hasEOL) {
        lines.push(row);
        row = [];
      }
    }
    if (row.length) lines.push(row);
    all.push(lines);
  }
  if (!all.some((a) => a.length))
    throw Error("No selectable text found. Try OCR.");
  return wordOrSheet(all, opt.format === "docx");
}
async function importText(f) {
  const ext = f.name.split(".").pop().toLowerCase(),
    parts = [];
  if (f.size > 24000000) throw Error("Text import is limited to 24 MB.");
  if (["txt", "csv"].includes(ext)) parts.push(await f.text());
  else if (["html", "htm"].includes(ext)) {
    const doc = document.createElement("template");
    doc.innerHTML = await f.text();
    doc.content
      .querySelectorAll("script,style,noscript,svg,iframe")
      .forEach((el) => el.remove());
    doc.content
      .querySelectorAll("p,br,li,div,tr,h1,h2,h3")
      .forEach((el) => el.after("\n"));
    parts.push(doc.content.textContent);
  } else {
    let size = 0;
    const files = fflate.unzipSync(new Uint8Array(await f.arrayBuffer()), {
      filter(e) {
        if (
          !/^(word\/document|ppt\/slides\/slide\d+|xl\/(sharedStrings|worksheets\/sheet\d+))\.xml$/.test(
            e.name,
          )
        )
          return false;
        size += e.originalSize;
        if (size > 30000000) throw Error("File is too large for text import.");
        return true;
      },
    });
    const parse = (k) =>
      new DOMParser().parseFromString(
        fflate.strFromU8(files[k]),
        "application/xml",
      );
    const nodes = (n, t) => Array.from(n.getElementsByTagNameNS("*", t));
    const strings = files["xl/sharedStrings.xml"]
      ? nodes(parse("xl/sharedStrings.xml"), "si").map((t) => t.textContent)
      : [];
    for (let k of Object.keys(files).sort((a, b) =>
      a.localeCompare(b, "en", { numeric: true }),
    )) {
      if (k.includes("sharedStrings")) continue;
      const doc = parse(k);
      if (ext === "xlsx")
        parts.push(
          nodes(doc, "row")
            .map((row) =>
              nodes(row, "c")
                .map((c) =>
                  c.getAttribute("t") === "s"
                    ? strings[Number(c.textContent)]
                    : c.textContent,
                )
                .join("     "),
            )
            .join("\n"),
        );
      else
        parts.push(
          nodes(doc, "p")
            .map((n) =>
              nodes(n, "t")
                .map((t) => t.textContent)
                .join(""),
            )
            .join("\n"),
        );
    }
  }
  if (!parts.some((v) => v.trim()))
    throw Error("No readable text in this document.");
  if (parts.join("").length > 180000)
    throw Error("Please import a shorter document.");
  const doc = await PDFDocument.create({ updateMetadata: false });
  for (const part of parts) {
    let c, g, y;
    const fresh = () => {
      c = canvas(1240, 1754);
      g = c.getContext("2d");
      g.fillStyle = "white";
      g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = "#181b24";
      g.font = "25px Arial";
      y = 95;
    };
    const push = async () => {
      if (doc.getPageCount() >= 90)
        throw Error("Text import limited to 90 pages.");
      const pic = await doc.embedPng(await bytes(c));
      doc.addPage([595, 842]).drawImage(pic, { width: 595, height: 842 });
    };
    fresh();
    for (let line of part.replaceAll("\r", "").split("\n")) {
      while (line.length > 0) {
        if (y > 1660) {
          await push();
          fresh();
        }
        let n = Math.min(line.length, 150);
        while (n > 1 && g.measureText(line.slice(0, n)).width > 1070) n--;
        if (n < line.length && line.lastIndexOf(" ", n) > n * 0.6)
          n = line.lastIndexOf(" ", n) + 1;
        g.fillText(line.slice(0, n), 84, y);
        line = line.slice(n);
        y += 36;
      }
      y += 9;
    }
    await push();
  }
  tell("Imported as plain text on image pages. Check layout and values.");
  return add(await doc.save());
}
$("scan").onchange = (e) => {
  const f = e.target.files[0];
  e.target.value = "";
  if (f) job(() => append([f]));
};
function toolCatalog() {
  modal(
    "PDF tools",
    '<div id="catalogGrid"></div><p>Choose a tool, then select your files. Office and HTML imports use plain text. OCR supports English.</p>',
  );
  for (const [label, icon, action] of [
    ["Merge", "Combine", "Merge"],
    ["Split", "Scissors", "Split"],
    ["Organize", "LayoutGrid", "Arrange"],
    ["Compress", "Minimize2", "Compress"],
    ["Repair", "Settings2", "Repair"],
    ["Compare", "ArrowLeftRight", "Compare"],
    ["Scan", "Camera", "Scan"],
    ["OCR", "ScanLine", "OCR"],
    ["Forms", "FileText", "Forms"],
    ["Sign", "Signature", "Sign"],
    ["Protect", "Lock", "Protect"],
    ["Redact", "RectangleHorizontal", "Redact"],
    ["To Word", "FileText", "docx"],
    ["To Excel", "FileSpreadsheet", "xlsx"],
    ["To slides", "PanelsTopLeft", "pptx"],
    ["To JPEG", "Image", "jpg"],
    ["Watermark", "Type", "Watermark"],
    ["Import text", "BookOpen", "Import"],
  ])
    button(
      "catalogGrid",
      icon,
      label,
      () => {
        close();
        if (action === "Scan") $("scan").click();
        else pickFiles(action);
      },
      true,
    );
}
bind("catalog", "LayoutGrid", "All tools", toolCatalog, true);
$("quick").before(
  Object.assign(document.createElement("div"), { id: "divider" }),
);
window.addEventListener("beforeunload", (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
});
if (location.protocol !== "file:") {
  const manifest = document.createElement("link");
  manifest.rel = "manifest";
  manifest.href = "./app.webmanifest";
  document.head.append(manifest);
  let promptInstall;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    promptInstall = e;
  });
  if ("serviceWorker" in navigator)
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  $("getApp").hidden = false;
  bind(
    "getApp",
    "Download",
    "Download",
    () => {
      modal(
        "Use Leafdesk offline",
        '<p>On Windows or macOS, extract the downloaded ZIP and open Leafdesk.html in a current desktop browser. It works without a connection.</p><a id="portable" class="blue" href="https://github.com/antivuze/Leafdesk/releases/download/v0.3.2/Leafdesk-0.3.2-portable.zip">Download offline editor</a><p>For an app window, use Install in Chrome or Edge, or Add to Dock in Safari if available. Keep the downloaded file as an offline backup.</p>',
      );
      if (promptInstall)
        button(
          "fields",
          "Monitor",
          "Install web app",
          async () => {
            await promptInstall.prompt();
            promptInstall = null;
            close();
          },
          true,
        );
    },
    true,
  );
}
if (location.hash === "#sample") job(sample);
