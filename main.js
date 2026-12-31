const $ = (id) => document.getElementById(id),
  { PDFDocument, degrees } = PDFLib;
const blobModule = (b) =>
  URL.createObjectURL(
    new Blob([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], {
      type: "text/javascript",
    }),
  );
const pdf = await import(blobModule(pdfSource));
pdf.GlobalWorkerOptions.workerSrc = blobModule(workerSource);
const narrow = matchMedia("(max-width:850px)");
let pages = [],
  index = 0,
  history = [],
  future = [],
  zoom = 1,
  tool = "Select",
  draft,
  selection = -1,
  start,
  old,
  renderId = 0,
  thumbId = 0,
  timer,
  dirty = false,
  filename = "Untitled",
  stamp,
  ink = "#175bd6",
  size = 16,
  width = 2,
  loaded = false;
const active = () => pages[index],
  docs = [],
  images = [];
function tell(s) {
  $("toast").hidden = false;
  $("toast").textContent = s;
  clearTimeout(timer);
  timer = setTimeout(() => ($("toast").hidden = true), 4400);
}
async function job(task) {
  $("busy").hidden = false;
  $("busy").textContent = "Working on your device…";
  try {
    await task();
  } catch (e) {
    console.error(e.name);
    tell(e.message || "Unable to process this document.");
  } finally {
    $("busy").hidden = true;
  }
}
function bind(el, icon, label, fn, show = false) {
  if (typeof el === "string") el = $(el);
  el.title = label;
  el.setAttribute("aria-label", label);
  el.innerHTML = (icons[icon] || "") + (show ? label : "");
  el.onclick = fn;
  return el;
}
function button(parent, ...opts) {
  let b = bind(document.createElement("button"), ...opts);
  $(parent).append(b);
  return b;
}
function modal(title, html, ok, fn) {
  $("modal").querySelector("h2").textContent = title;
  $("fields").innerHTML = html;
  $("foot").replaceChildren();
  if (ok) button("foot", "", ok, fn, true).className = "blue";
  if (!$("modal").open) $("modal").showModal();
  $("modal").scrollTop = 0;
}
const close = () => $("modal").close();
bind("close", "X", "Close", close);
function theme(dark) {
  document.documentElement.classList.toggle("dark", dark);
  bind("theme", dark ? "Sun" : "Moon", dark ? "Light mode" : "Dark mode", () =>
    theme(!dark),
  );
}
theme(matchMedia("(prefers-color-scheme:dark)").matches);
$("privacy").innerHTML = icons.LockKeyhole + " Files stay on this device";
function snapshot() {
  return { pages: structuredClone(pages), index };
}
function save(state = snapshot()) {
  history.push(state);
  if (history.length > 50) history.shift();
  future = [];
  dirty = true;
}
function restore(from, to) {
  if (!from.length) return;
  to.push(snapshot());
  ({ pages, index } = from.pop());
  dirty = true;
  refresh();
}
bind("undo", "Undo2", "Undo", () => restore(history, future));
bind("redo", "Redo2", "Redo", () => restore(future, history));
bind("panel", "PanelLeft", "Toggle pages", () => {
  $("panel").classList.toggle("on", document.querySelector("aside").hidden);
  document.querySelector("aside").hidden =
    !document.querySelector("aside").hidden;
  fit();
});
function canvas(w, h) {
  let c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}
async function imageFile(f) {
  let img = new Image(),
    url = URL.createObjectURL(f);
  img.src = url;
  try {
    await img.decode();
  } finally {
    URL.revokeObjectURL(url);
  }
  return img;
}
async function add(bytes) {
  const lib = await PDFDocument.load(bytes, { updateMetadata: false }),
    source = await pdf.getDocument({
      data: bytes.slice(),
      isEvalSupported: false,
      useSystemFonts: true,
    }).promise;
  const id = docs.push({ lib, source }) - 1;
  return Array.from({ length: source.numPages }, (_, n) => ({
    id,
    n,
    rot: 0,
    marks: [],
  }));
}
async function append(files, name) {
  let added = [];
  for (const f of files) {
    if (/\.pdf$/i.test(f.name) || f.type === "application/pdf") {
      let raw = new Uint8Array(await f.arrayBuffer());
      try {
        added.push(...(await add(raw)));
      } catch (error) {
        if (/encrypted|password/i.test(error.message)) {
          const pw = await requestPassword();
          if (!pw) throw Error("Opening cancelled.");
          added.push(
            ...(await add(
              await processPDF(raw, ["--password=" + pw, "--decrypt"]),
            )),
          );
        } else {
          const fixed = await processPDF(raw, ["--object-streams=generate"]);
          added.push(...(await add(fixed)));
          tell("Recovered a damaged PDF. Check all pages before saving.");
        }
      }
    } else if (/\.(docx|xlsx|pptx|txt|csv|html?)$/i.test(f.name)) {
      added.push(...(await importText(f)));
    } else {
      let img = await imageFile(f),
        c = canvas(img.width, img.height);
      c.getContext("2d").drawImage(img, 0, 0);
      let d = await PDFDocument.create(),
        pic = await d.embedPng(c.toDataURL()),
        scale = Math.min(1, 1440 / Math.max(img.width, img.height));
      d.addPage([img.width * scale, img.height * scale]).drawImage(pic, {
        width: img.width * scale,
        height: img.height * scale,
      });
      added.push(...(await add(await d.save())));
    }
  }
  if (!added.length) throw Error("No pages found.");
  insert(added, name || files[0].name.replace(/\.[^.]*$/, ""), pages.length);
  if (files.length > 1 || !/\.pdf$/i.test(files[0].name)) dirty = true;
}
function insert(items, name, pos) {
  if (pages.length) save();
  else {
    filename = name;
    history = [];
    future = [];
    document.querySelector("aside").hidden = narrow.matches;
  }
  pages.splice(pos, 0, ...items);
  index = pos;
  zoom = 1;
  refresh();
}
async function blank() {
  const d = await PDFDocument.create();
  d.addPage([595, 842]);
  insert(await add(await d.save()), "Untitled", pages.length ? index + 1 : 0);
}
async function sample() {
  const d = await PDFDocument.create(),
    font = await d.embedFont("Times-Roman"),
    bold = await d.embedFont("Helvetica-Bold");
  for (let i = 0; i < 3; i++) {
    let p = d.addPage([595, 790]),
      color = PDFLib.rgb(0.085, 0.18, 0.28);
    const write = (text, y, size, f = font, x = 48) =>
      p.drawText(text, { x, y, size, font: f, color });
    write("LEAFDESK     /     FIELD NOTES", 736, 10, bold);
    write("0" + (i + 1), 736, 10, bold, 524);
    write(
      ["The Pacific coast", "Along the ridge", "The last light"][i],
      633,
      61,
    );
    let svg = document.querySelector(".front svg").cloneNode(true);
    svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    svg.setAttribute("width", 1200);
    svg.setAttribute("height", 706);
    let img = await imageFile(
        new Blob([svg.outerHTML], { type: "image/svg+xml" }),
      ),
      c = canvas(1200, 706),
      g = c.getContext("2d");
    g.filter = "hue-rotate(" + [0, -45, 162][i] + "deg)";
    g.drawImage(img, 0, 0);
    p.drawImage(await d.embedPng(c.toDataURL()), {
      x: 48,
      y: 302,
      width: 499,
      height: 294,
    });
    write(
      ["01    /    ARRIVAL", "02    /    ON FOOT", "03    /    DUSK"][i],
      263,
      11,
      bold,
    );
    write(
      [
        "Beyond the headland, the water was still.",
        "We took the narrow path above the bay.",
        "For a moment, the entire bay turned gold.",
      ][i],
      216,
      24,
    );
    write("Notes", 151, 12, bold);
    for (let y of [114, 76])
      p.drawLine({
        start: { x: 48, y },
        end: { x: 547, y },
        thickness: 0.5,
        color,
        opacity: 0.35,
      });
  }
  insert(await add(await d.save()), "Pacific field notes", 0);
}
bind("open", "FolderOpen", "Open files", () => pickFiles(), true).disabled =
  false;
bind("blank", "Plus", "Blank page", () => job(blank), true);
$("sample").onclick = () => job(sample);
bind("append", "Files", "Add files", () => pickFiles());
bind("insert", "FilePlus2", "Insert blank page", () => job(blank));

let pendingAction = "";
function pickFiles(action = "") {
  pendingAction = action;
  $("files").click();
}
for (const [label, icon] of [
  ["Merge", "Combine"],
  ["Split", "Scissors"],
  ["Compress", "Minimize2"],
  ["Sign", "Signature"],
]) {
  const b = button("quick", icon, label, () => pickFiles(label), true);
  b.title = label + " PDF";
}
$("files").onchange = (e) => {
  let files = [...e.target.files];
  e.target.value = "";
  const action = pendingAction;
  pendingAction = "";
  if (files.length)
    job(async () => {
      if (action === "Repair") {
        if (files.length !== 1 || !/\.pdf$/i.test(files[0].name))
          throw Error("Choose one PDF to repair.");
        const fixed = await processPDF(
          new Uint8Array(await files[0].arrayBuffer()),
          ["--object-streams=generate"],
        );
        insert(await add(fixed), "Recovered", pages.length);
        dirty = true;
        return tell("Rebuilt PDF structure. Inspect the pages before export.");
      }
      await append(files);
      if (action === "OCR") return ocrDialog();
      if (action === "Compare") return compareDialog();
      if (action === "Protect") {
        exportBox();
        $("secure").click();
        return;
      }
      if (["docx", "xlsx", "pptx", "jpg"].includes(action)) {
        exportBox();
        $("format").value = action;
        $("format").onchange();
        return;
      }
      if (action === "Forms") return forms();
      if (action === "Redact") return choose("Redact");
      if (action === "Arrange") return organize();
      if (action === "Watermark") {
        exportBox();
        $("water").focus();
        return;
      }
      if (action === "Sign") signature();
      if (action === "Merge")
        tell(
          files.length > 1
            ? "Merged · Drag pages to reorder"
            : "Add another file using the Pages sidebar",
        );
      if (action === "Split" || action === "Compress") {
        exportBox();
        if (action === "Split") $("format").value = "split";
        else $("mode").value = "small";
        $("mode").onchange();
      }
    });
};
document.ondragover = (e) => {
  e.preventDefault();
  if (e.dataTransfer.types.includes("Files"))
    document.body.classList.add("drag");
};
document.ondragleave = () => document.body.classList.remove("drag");
document.ondrop = (e) => {
  e.preventDefault();
  document.body.classList.remove("drag");
  let files = [...e.dataTransfer.files];
  if (files.length && !$("modal").open && $("busy").hidden)
    job(() => append(files));
};
$("shade").onclick = () => $("panel").click();
function go(i) {
  if (Number.isInteger(i) && i >= 0 && i < pages.length) {
    index = i;
    refresh(false);
  }
}
bind("next", "ChevronRight", "Next page", () => go(index + 1));
bind("prev", "ChevronLeft", "Previous page", () => go(index - 1));
$("current").onchange = (e) => {
  const n = Number(e.target.value);
  if (!Number.isInteger(n) || n < 1 || n > pages.length) {
    e.target.value = index + 1;
    tell("Choose a page from 1 to " + pages.length);
    return;
  }
  go(n - 1);
};
bind("minus", "Minus", "Zoom out", () => {
  zoom = Math.max(0.4, zoom - 0.2);
  fit();
});
bind("plus", "Plus", "Zoom in", () => {
  zoom = Math.min(4, zoom + 0.2);
  fit();
});
bind("fit", "Maximize2", "Fit width", () => {
  zoom = 1;
  fit();
});
function move(delta) {
  let j = index + delta;
  if (!pages[j]) return;
  save();
  pages.splice(j, 0, ...pages.splice(index, 1));
  index = j;
  refresh();
}
button("organize", "ChevronUp", "Move earlier", () => move(-1));
button("organize", "ChevronDown", "Move later", () => move(1));
function rotate() {
  save();
  active().rot = (active().rot + 90) % 360;
  refresh();
}
button("organize", "RotateCw", "Rotate 90°", rotate);
button("organize", "Copy", "Duplicate page", () => {
  save();
  pages.splice(index, 0, structuredClone(active()));
  index++;
  refresh();
});
button("organize", "Trash2", "Delete page", () => {
  if (pages.length === 1) return tell("Keep at least one page.");
  save();
  pages.splice(index, 1);
  index = Math.min(index, pages.length - 1);
  refresh();
});
async function sourcePage(p) {
  return docs[p.id].source.getPage(p.n + 1);
}
async function raster(p, scale, limit = 12000000) {
  let page = await sourcePage(p),
    rotation = (page.rotate + p.rot) % 360,
    base = page.getViewport({ scale: 1, rotation });
  scale = Math.min(
    scale,
    Math.sqrt(limit / (base.width * base.height)),
    8192 / Math.max(base.width, base.height),
  );
  const viewport = page.getViewport({ scale, rotation }),
    c = canvas(viewport.width, viewport.height);
  await page.render({ canvasContext: c.getContext("2d"), viewport }).promise;
  return c;
}
function fit() {
  let p = active();
  if (!p?.w) return;
  let w = Math.max(60, Math.min(850, $("view").clientWidth - 36) * zoom);
  $("paper").style.width = w + "px";
  $("paper").style.height = (w * p.h) / p.w + "px";
  $("fit").textContent = Math.round(zoom * 100) + "%";
}
window.onresize = fit;
narrow.onchange = () => {
  document.querySelector("aside").hidden = narrow.matches;
  fit();
};
async function render() {
  const p = active(),
    id = ++renderId;
  loaded = false;
  $("paper").style.visibility = "hidden";
  let pg = await sourcePage(p),
    v = pg.getViewport({ scale: 1, rotation: (pg.rotate + p.rot) % 360 });
  if (id !== renderId) return;
  p.w = v.width;
  p.h = v.height;
  fit();
  let c = await raster(p, Math.max(1, 1800 / p.w), 6500000);
  if (id !== renderId) return;
  for (let k of ["page", "layer"]) {
    $(k).width = c.width;
    $(k).height = c.height;
  }
  $("page").getContext("2d").drawImage(c, 0, 0);
  draw();
  $("paper").style.visibility = "visible";
  $("view").scrollTop = 0;
  loaded = true;
  updateThumbnail();
}
let dragPage = null,
  thumbnailObserver;
async function thumbs() {
  const id = ++thumbId;
  thumbnailObserver?.disconnect();
  const waiting = new Set();
  let drawing = false;
  async function drain() {
    if (drawing) return;
    drawing = true;
    try {
      while (waiting.size && id === thumbId) {
        const b = waiting.values().next().value;
        waiting.delete(b);
        try {
          await renderThumb(+b.dataset.page, b);
          if (id === thumbId) thumbnailObserver.unobserve(b);
        } catch (e) {
          if (id === thumbId)
            b.title = "Preview unavailable. Open page " + (+b.dataset.page + 1);
        }
      }
    } finally {
      drawing = false;
    }
  }
  thumbnailObserver = new IntersectionObserver(
    (entries) => {
      if (id !== thumbId) return;
      for (const entry of entries) {
        if (entry.isIntersecting) waiting.add(entry.target);
        else waiting.delete(entry.target);
      }
      drain();
    },
    { root: $("thumbs"), rootMargin: "300px 0px" },
  );
  $("thumbs").replaceChildren();
  pages.forEach((p, i) => {
    const b = button("thumbs", "", "Page " + (i + 1), () => {
      if (narrow.matches) $("panel").click();
      go(i);
    });
    b.append(canvas(10, 13), String(i + 1));
    b.dataset.page = i;
    thumbnailObserver.observe(b);
    b.draggable = true;
    b.ondragstart = (e) => {
      dragPage = i;
      e.dataTransfer.setData("text/plain", String(i + 1));
      e.dataTransfer.effectAllowed = "move";
    };
    b.ondragover = (e) => {
      if (dragPage == null) return;
      e.preventDefault();
      e.stopPropagation();
      b.classList.add("over");
    };
    b.ondragleave = () => b.classList.remove("over");
    b.ondragend = () => {
      dragPage = null;
      b.classList.remove("over");
    };
    b.ondrop = (e) => {
      if (dragPage == null) return;
      e.preventDefault();
      e.stopPropagation();
      b.classList.remove("over");
      const from = dragPage;
      dragPage = null;
      if (i === from) return;
      save();
      pages.splice(i, 0, ...pages.splice(from, 1));
      index = i;
      refresh();
    };
  });
  highlight();
  async function renderThumb(i, b) {
    let p = pages[i],
      pg = await sourcePage(p),
      v = pg.getViewport({ scale: 1, rotation: pg.rotate + p.rot });
    if (id !== thumbId) return;
    let c = await raster(p, 190 / v.width, 130000);
    if (id !== thumbId) return;
    if (active() === p && loaded) {
      updateThumbnail();
      return;
    }
    paint(c, { ...p, w: v.width, h: v.height });
    b.firstChild.replaceWith(c);
  }
}
function highlight() {
  [...$("thumbs").children].forEach((b, i) =>
    b.classList.toggle("on", i === index),
  );
  $("thumbs").children[index]?.scrollIntoView({ block: "nearest" });
}
function controls() {
  $("undo").disabled = !history.length;
  $("redo").disabled = !future.length;
  $("prev").disabled = !index;
  $("next").disabled = index === pages.length - 1;
  $("current").value = index + 1;
  $("current").max = pages.length;
  $("total").textContent = "of " + pages.length;
  $("count").textContent = pages.length;
}
function refresh(rebuild = true) {
  $("home").hidden = true;
  for (let k of ["editor", "actions", "panel"]) $(k).hidden = false;
  $("title").textContent = filename + ".pdf";
  controls();
  selection = -1;
  draft = null;
  start = null;
  props();
  if (rebuild) thumbs().catch((e) => tell(e.message));
  else highlight();
  render().catch((e) => tell(e.message));
}
const tools = {
  Select: "MousePointer2",
  Text: "Type",
  Edit: "FileText",
  Draw: "Pencil",
  Highlight: "Highlighter",
  Box: "Square",
  Circle: "Circle",
  Arrow: "ArrowUpRight",
  Sign: "Signature",
  Image: "Image",
  Redact: "RectangleHorizontal",
  Crop: "Crop",
};
const hints = {
  Select: "Drag a mark to move it. Use the blue handle to resize.",
  Text: "Click to add text",
  Edit: "Click a printed text line to replace it on white",
  Draw: "Draw on the page",
  Highlight: "Drag across text",
  Box: "Drag to draw",
  Circle: "Drag to draw",
  Arrow: "Drag to point",
  Sign: "Drag to place your signature",
  Image: "Drag to place the image",
  Redact: "Drag to cover. Redaction flattens the whole export.",
  Crop: "Drag to keep an area. Export flattens this page.",
};
for (let [name, icon] of Object.entries(tools))
  button(
    "tools",
    icon,
    name,
    () => {
      if (name === "Sign") signature();
      else if (name === "Image") $("picture").click();
      else choose(name);
    },
    true,
  );
bind(
  "allTools",
  "LayoutGrid",
  "Tools",
  () => {
    modal("All tools", '<div id="grid"></div>');
    for (const b of $("tools").children) {
      const entry = button(
        "grid",
        tools[b.title],
        b.title,
        () => {
          close();
          b.click();
        },
        true,
      );
      entry.classList.toggle("on", b.title === tool);
    }
  },
  true,
);
function choose(name) {
  tool = name;
  selection = -1;
  draft = null;
  start = null;
  props();
  draw();
}
function props() {
  for (let b of $("tools").children) {
    b.classList.toggle("on", b.title === tool);
    b.setAttribute("aria-pressed", b.title === tool);
  }
  $("allTools").classList.toggle(
    "on",
    !["Select", "Text", "Draw", "Sign"].includes(tool),
  );
  $("layer").style.cursor = tool === "Select" ? "default" : "crosshair";
  const bar = $("props");
  bar.replaceChildren();
  const m = active()?.marks[selection];
  layer.style.touchAction = tool === "Select" && !m ? "pan-x pan-y" : "none";
  if (m) {
    if (m.text !== undefined)
      button("props", "Type", "Edit text", () => textBox(m, selection), true);
    button("props", "Trash2", "Remove " + m.kind, remove, true);
    button("props", "Check", "Done", () => choose("Select"), true);
    return;
  }
  let label = document.createElement("span");
  label.textContent = hints[tool];
  bar.append(label);
  if (["Text", "Draw", "Box", "Circle", "Arrow", "Highlight"].includes(tool)) {
    let color = document.createElement("input");
    color.type = "color";
    color.title = "Color";
    color.value = tool === "Highlight" ? highlightColor : ink;
    color.oninput = () => {
      if (tool === "Highlight") highlightColor = color.value;
      else ink = color.value;
    };
    bar.append(color);
    if (!["Highlight", "Text"].includes(tool)) {
      let input = document.createElement("input");
      input.type = "number";
      input.title = "Line width";
      input.min = 1;
      input.max = 40;
      input.value = width;
      input.onchange = () => (width = Math.min(40, Math.max(1, +input.value)));
      bar.append(input);
    }
  }
}
let highlightColor = "#ffda00";
function updateThumbnail() {
  const thumb = $("thumbs").children[index];
  if (!thumb || !loaded) return;
  const p = active(),
    c = canvas(190, Math.min(850, (190 * p.h) / p.w));
  c.getContext("2d").drawImage($("page"), 0, 0, c.width, c.height);
  paint(c, p);
  thumb.firstChild.replaceWith(c);
}
function changed() {
  controls();
  draw();
  props();
  updateThumbnail();
}
function remove() {
  if (selection < 0) return;
  save();
  active().marks.splice(selection, 1);
  selection = -1;
  changed();
}
function keepInside(m, p = active()) {
  const [W, H] = rotation(p, m) % 180 ? [p.h, p.w] : [p.w, p.h];
  if (m.img !== undefined) {
    const scale = Math.min(1, W / Math.abs(m.w), H / Math.abs(m.h));
    m.w *= scale;
    m.h *= scale;
  }
  const [x, y, w, h] = rect(m);
  const dx = Math.max(0, Math.min(W - w, x)) - x,
    dy = Math.max(0, Math.min(H - h, y)) - y;
  m.x += dx;
  m.y += dy;
  if (m.points) m.points = m.points.map(([a, b]) => [a + dx, b + dy]);
}
function commit(m, replace = -1) {
  if (m.kind === "Text" || m.img !== undefined) keepInside(m);
  save();
  if (m.kind === "Crop")
    active().marks = active().marks.filter((a) => a.kind !== "Crop");
  if (replace >= 0) active().marks[replace] = m;
  else active().marks.push(m);
  if (!["Draw", "Highlight", "Redact"].includes(m.kind)) tool = "Select";
  selection = tool === "Select" ? active().marks.indexOf(m) : -1;
  changed();
}
let resizing = false;
function sizable(m) {
  return (
    m &&
    ["Image", "Sign", "Box", "Circle", "Highlight", "Redact", "Crop"].includes(
      m.kind,
    )
  );
}
function gripSize(p) {
  return Math.max(2, (6 * p.w) / Math.max(1, $("paper").clientWidth));
}
function rect(m) {
  return [
    Math.min(m.x, m.x + m.w),
    Math.min(m.y, m.y + m.h),
    Math.abs(m.w),
    Math.abs(m.h),
  ];
}
function rotation(p, m) {
  return (p.rot - m.angle + 360) % 360;
}
function transform(g, p, m) {
  let r = rotation(p, m);
  if (r === 90) g.translate(p.w, 0);
  if (r === 180) g.translate(p.w, p.h);
  if (r === 270) g.translate(0, p.h);
  g.rotate((r * Math.PI) / 180);
}
function local(p, m, x, y) {
  return {
    0: [x, y],
    90: [y, p.w - x],
    180: [p.w - x, p.h - y],
    270: [p.h - y, x],
  }[rotation(p, m)];
}
function paint(c, p, interactive = false) {
  let g = c.getContext("2d");
  g.save();
  g.scale(c.width / p.w, c.height / p.h);
  const marks = interactive && draft ? [...p.marks, draft] : p.marks;
  for (let m of marks) {
    g.save();
    transform(g, p, m);
    g.strokeStyle = g.fillStyle = m.color;
    g.lineWidth = m.width;
    g.lineCap = g.lineJoin = "round";
    let [x, y, w, h] = rect(m);
    g.beginPath();
    switch (m.kind) {
      case "Draw":
        for (let [a, b] of m.points) g.lineTo(a, b);
        g.stroke();
        break;
      case "Highlight":
        g.globalAlpha = 0.38;
        g.fillRect(x, y, w, h);
        break;
      case "Redact":
        g.fillStyle = "black";
        g.fillRect(x, y, w, h);
        break;
      case "Crop":
        if (interactive) {
          g.fillStyle = "#13294c70";
          g.rect(-20000, -20000, 40000, 40000);
          g.rect(x, y, w, h);
          g.fill("evenodd");
          g.strokeStyle = "#0084ff";
          g.strokeRect(x, y, w, h);
        }
        break;
      case "Arrow": {
        let a = m.x + m.w,
          b = m.y + m.h,
          t = Math.atan2(m.h, m.w);
        g.moveTo(m.x, m.y);
        g.lineTo(a, b);
        for (let sign of [1, -1]) {
          g.moveTo(a, b);
          g.lineTo(
            a - 12 * Math.cos(t + sign * 0.5),
            b - 12 * Math.sin(t + sign * 0.5),
          );
        }
        g.stroke();
        break;
      }
      case "Box":
        g.strokeRect(x, y, w, h);
        break;
      case "Circle":
        g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
        g.stroke();
        break;
      case "Image":
      case "Sign":
        g.drawImage(images[m.img], x, y, w, h);
        break;
      case "Edit":
        g.fillStyle = "white";
        g.fillRect(...m.cover);
        g.fillStyle = m.color;
      case "Text":
        g.font = m.font;
        g.textBaseline = "top";
        m.text
          .split("\n")
          .forEach((line, i) => g.fillText(line, x, y + i * m.size * 1.22));
        break;
    }
    if (interactive && p.marks[selection] === m) {
      g.globalAlpha = 1;
      g.setLineDash([4, 3]);
      g.lineWidth = 1;
      g.strokeStyle = "#087fff";
      g.strokeRect(x - 3, y - 3, w + 6, h + 6);
      if (sizable(m)) {
        g.setLineDash([]);
        g.beginPath();
        g.arc(x + w, y + h, gripSize(p), 0, 2 * Math.PI);
        g.fillStyle = "#0672ed";
        g.fill();
        g.strokeStyle = "white";
        g.lineWidth = gripSize(p) / 3;
        g.stroke();
      }
    }
    g.restore();
  }
  g.restore();
}
function draw() {
  if (!active()?.w) return;
  let c = $("layer");
  c.getContext("2d").clearRect(0, 0, c.width, c.height);
  paint(c, active(), true);
}
function textBox(m, i = -1) {
  modal(
    m.kind === "Edit" ? "Replace line" : "Text",
    '<textarea id="words" aria-label="Text" placeholder="Type here"></textarea><div class="row"><select id="font" aria-label="Typeface"><option>Arial</option><option>Georgia</option><option>monospace</option></select><input id="pt" aria-label="Point size" type="number" min="4" max="240"><input id="color" aria-label="Text color" type="color"><label><input id="bold" type="checkbox">Bold</label></div>' +
      (m.kind === "Edit"
        ? "<p>Replaces this line on a white background. This page becomes an image on export. Check the fit before saving.</p>"
        : ""),
    "Apply",
    () => {
      let text = $("words").value;
      if (!text.trim()) return;
      size = Math.min(240, Math.max(4, +$("pt").value));
      ink = $("color").value;
      let family = $("font").value,
        bold = $("bold").checked,
        font = (bold ? "bold " : "") + size + "px " + family,
        g = canvas(1, 1).getContext("2d");
      g.font = font;
      let lines = text.split("\n"),
        w = lines.reduce((v, s) => Math.max(v, g.measureText(s).width), 1);
      close();
      commit(
        {
          ...m,
          text,
          size,
          bold,
          family,
          font,
          color: ink,
          w,
          h: size * lines.length * 1.22,
        },
        i,
      );
    },
  );
  $("words").value = m.text || "";
  $("font").value = m.family || "Arial";
  $("bold").checked = !!m.bold;
  $("pt").value = m.size || size;
  $("color").value = m.color;
  $("words").focus();
  $("words").select();
  $("words").onkeydown = (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      $("foot").firstChild.click();
    }
  };
}
async function editAt(m) {
  let p = active(),
    pg = await sourcePage(p),
    v = pg.getViewport({ scale: 1, rotation: pg.rotate + p.rot }),
    items = (await pg.getTextContent()).items;
  if (active() !== p) return;
  for (let a of items) {
    if (!a.str?.trim()) continue;
    let t = pdf.Util.transform(v.transform, a.transform),
      h = Math.hypot(t[2], t[3]),
      x = t[4],
      y = t[5] - 0.86 * h;
    if (Math.abs(t[1]) > 0.1 || t[0] <= 0) continue;
    if (
      m.x >= x - 2 &&
      m.x <= x + a.width + 2 &&
      m.y >= y - 3 &&
      m.y <= y + h * 1.2 + 3
    )
      return textBox({
        ...m,
        x,
        y,
        text: a.str,
        color: "#16181e",
        size: Math.round(h),
        cover: [x - 1, y - 1, a.width + 2, h * 1.2 + 2],
      });
  }
  tell("No horizontal text found there. Try Text for a scan.");
}
$("picture").onchange = (e) => {
  let f = e.target.files[0];
  e.target.value = "";
  if (f)
    job(async () => {
      stamp = images.push(await imageFile(f)) - 1;
      choose("Image");
    });
};
function signature() {
  modal(
    "Draw your signature",
    '<canvas id="sign" width="900" height="360"></canvas><p>Use a finger, stylus or mouse. This creates a visual signature.</p>',
    "Use signature",
    () => {
      if (!hasInk) return;
      const bounds = g.getImageData(0, 0, c.width, c.height).data;
      let l = c.width,
        r = 0,
        t = c.height,
        b = 0;
      for (let y = 0; y < c.height; y++)
        for (let x = 0; x < c.width; x++)
          if (bounds[(y * c.width + x) * 4 + 3]) {
            l = Math.min(l, x);
            r = Math.max(r, x);
            t = Math.min(t, y);
            b = Math.max(b, y);
          }
      if (l > r) return;
      const trimmed = canvas(r - l + 13, b - t + 13);
      trimmed.getContext("2d").drawImage(c, 6 - l, 6 - t);
      stamp = images.push(trimmed) - 1;
      close();
      choose("Sign");
    },
  );
  let c = $("sign"),
    g = c.getContext("2d"),
    hasInk = false;
  g.lineWidth = 5;
  g.lineCap = "round";
  g.strokeStyle = "#12213a";
  const point = (e) => [
    (e.offsetX * c.width) / c.clientWidth,
    (e.offsetY * c.height) / c.clientHeight,
  ];
  c.onpointerdown = (e) => {
    c.setPointerCapture(e.pointerId);
    g.beginPath();
    g.moveTo(...point(e));
  };
  c.onpointermove = (e) => {
    if (c.hasPointerCapture(e.pointerId)) {
      g.lineTo(...point(e));
      g.stroke();
      hasInk = true;
    }
  };
  button(
    "fields",
    "Eraser",
    "Clear",
    () => {
      g.clearRect(0, 0, c.width, c.height);
      hasInk = false;
    },
    true,
  );
}
const layer = $("layer");
function point(e) {
  let r = layer.getBoundingClientRect();
  return [
    ((e.clientX - r.left) * active().w) / r.width,
    ((e.clientY - r.top) * active().h) / r.height,
  ];
}
layer.onpointerdown = (e) => {
  if (start || !loaded || !e.isPrimary || e.button !== 0) return;
  let [x, y] = point(e),
    p = active();
  let m = {
    x,
    y,
    w: 0,
    h: 0,
    kind: tool,
    color: tool === "Highlight" ? highlightColor : ink,
    width,
    angle: p.rot,
  };
  if (tool === "Text") return textBox(m);
  if (tool === "Edit") return editAt(m);
  layer.setPointerCapture(e.pointerId);
  start = [x, y];
  if (tool === "Select") {
    resizing = false;
    const hit = p.marks[selection];
    if (sizable(hit)) {
      const [u, v] = local(p, hit, x, y),
        [l, t, w, h] = rect(hit);
      resizing = Math.hypot(u - l - w, v - t - h) < gripSize(p) * 2.2;
    }
    if (!resizing)
      selection = p.marks.findLastIndex((a) => {
        let [u, v] = local(p, a, x, y),
          [l, t, w, h] = rect(a);
        return u >= l - 4 && u <= l + w + 4 && v >= t - 4 && v <= t + h + 4;
      });
    if (selection >= 0) old = snapshot();
    else start = null;
    props();
    draw();
    return;
  }
  draft = m;
  if (tool === "Draw") m.points = [[x, y]];
  if (["Sign", "Image"].includes(tool)) m.img = stamp;
};
layer.onpointermove = (e) => {
  if (!start || !e.isPrimary) return;
  let [x, y] = point(e);
  if (tool === "Select") {
    let m = active().marks[selection],
      prev = old.pages[index].marks[selection],
      [a, b] = local(active(), m, ...start),
      [u, v] = local(active(), m, x, y);
    if (resizing) {
      const [left, top, w, h] = rect(prev);
      m.x = left;
      m.y = top;
      m.w = Math.max(5, w + u - a);
      m.h = m.img !== undefined ? (m.w * h) / w : Math.max(5, h + v - b);
      keepInside(m);
      draw();
      return;
    }
    m.x = prev.x + u - a;
    m.y = prev.y + v - b;
    if (m.points)
      m.points = prev.points.map(([i, j]) => [i + u - a, j + v - b]);
    keepInside(m);
  } else if (draft) {
    let m = draft;
    m.w = x - start[0];
    m.h = y - start[1];
    if (m.points) {
      m.points.push([x, y]);
      let r = Math.max(m.x + (m.bw || 0), x),
        b = Math.max(m.y + (m.bh || 0), y);
      m.x = Math.min(m.x, x);
      m.y = Math.min(m.y, y);
      m.w = m.bw = r - m.x;
      m.h = m.bh = b - m.y;
    }
    if (m.img !== undefined)
      m.h = (Math.abs(m.w) * images[m.img].height) / images[m.img].width;
  }
  draw();
};
layer.onpointerup = (e) => {
  if (!start || !e.isPrimary) return;
  layer.onpointermove(e);
  const [x, y] = point(e),
    m = draft;
  draft = null;
  if (tool === "Select") {
    if (x !== start[0] || y !== start[1]) {
      save(old);
      changed();
    }
  } else if (m) {
    if (m.img !== undefined && Math.abs(m.w) < 4) {
      m.w = active().w * 0.28;
      m.h = (m.w * images[m.img].height) / images[m.img].width;
    }
    if (
      Math.max(Math.abs(m.w), Math.abs(m.h)) > 1 &&
      (["Arrow", "Draw"].includes(m.kind) ||
        Math.min(Math.abs(m.w), Math.abs(m.h)) > 1)
    )
      commit(m);
    else draw();
  }
  start = null;
};
layer.onlostpointercapture = layer.onpointercancel = () => {
  if (!start) return;
  if (start && tool === "Select") pages = old.pages;
  start = null;
  draft = null;
  draw();
};
layer.ondblclick = () => {
  let m = active().marks[selection];
  if (m?.text) textBox(m, selection);
};
function range(s) {
  const out = [];
  if (/^(even|odd)$/i.test(s.trim())) {
    let r = pages
      .map((_, i) => i)
      .filter((i) => i % 2 === Number(s.trim().toLowerCase() === "even"));
    if (!r.length) throw Error("No matching pages.");
    return r;
  }
  if (!s.trim() || /^all$/i.test(s.trim())) return pages.map((_, i) => i);
  for (let token of s.split(",")) {
    let m = token.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) throw Error("Use page numbers or ranges like 1, 3-5.");
    let a = +m[1],
      b = +(m[2] || m[1]);
    if (Math.min(a, b) < 1 || Math.max(a, b) > pages.length)
      throw Error("Check the page range.");
    for (let i = a; ; i += a < b ? 1 : -1) {
      if (out.length >= 5000) throw Error("Select fewer pages.");
      out.push(i - 1);
      if (i === b) break;
    }
  }
  return out;
}
function cropped(c, p) {
  let m = p.marks.find((a) => a.kind === "Crop");
  if (!m) return c;
  let g = c.getContext("2d");
  g.save();
  g.scale(c.width / p.w, c.height / p.h);
  transform(g, p, m);
  let t = g.getTransform();
  g.restore();
  let a = t.transformPoint({ x: m.x, y: m.y }),
    b = t.transformPoint({ x: m.x + m.w, y: m.y + m.h });
  let x = Math.max(0, Math.min(a.x, b.x)),
    y = Math.max(0, Math.min(a.y, b.y)),
    w = Math.min(c.width, Math.max(a.x, b.x)) - x,
    h = Math.min(c.height, Math.max(a.y, b.y)) - y;
  if (w <= 0 || h <= 0) throw Error("Crop falls outside the page.");
  let cut = canvas(w, h);
  cut.getContext("2d").drawImage(c, x, y, w, h, 0, 0, w, h);
  return cut;
}
function decorate(c, opt, num) {
  let g = c.getContext("2d");
  g.save();
  g.textAlign = "center";
  g.fillStyle = "#192e48";
  if (opt.numbers) {
    g.font = "600 " + Math.max(10, c.width * 0.018) + "px Arial";
    g.fillText(String(num), c.width / 2, c.height * 0.975);
  }
  if (opt.water) {
    g.translate(c.width / 2, c.height / 2);
    g.rotate(-0.53);
    g.globalAlpha = 0.19;
    g.font = "bold " + c.width * 0.12 + "px Arial";
    g.fillText(opt.water, 0, 0, c.width * 0.85);
  }
  g.restore();
}
const bytes = (c, type = "image/png", q = 0.88) =>
  new Promise((resolve, reject) =>
    c.toBlob(
      (b) =>
        b ? resolve(b.arrayBuffer()) : reject(Error("Image export failed.")),
      type,
      q,
    ),
  );
async function output(ids, opt) {
  if (["docx", "xlsx", "pptx"].includes(opt.format))
    return [await officeExport(ids, opt), opt.format];
  let out = await PDFDocument.create({ updateMetadata: false }),
    zip = {},
    split = opt.format === "split",
    pics = ["jpg", "png"].includes(opt.format);
  const safe = pages.some((p) => p.marks.some((m) => m.kind === "Redact"));
  let last;
  for (let [j, i] of ids.entries()) {
    $("busy").textContent =
      "Exporting page " + (j + 1) + " of " + ids.length + "…";
    let p = pages[i],
      pg = await sourcePage(p),
      rot = (pg.rotate + p.rot) % 360,
      v = pg.getViewport({ scale: 1, rotation: rot });
    p.w = v.width;
    p.h = v.height;
    let flat =
      pics ||
      safe ||
      opt.mode !== "standard" ||
      p.marks.some((a) => ["Crop", "Edit"].includes(a.kind));
    if (split) out = await PDFDocument.create({ updateMetadata: false });
    const key = "page-" + String(j + 1).padStart(3, "0");
    if (flat) {
      let c = await raster(p, opt.mode === "small" ? 1.45 : 2.5, 18000000),
        scale = c.width / p.w;
      paint(c, p);
      c = cropped(c, p);
      decorate(c, opt, j + 1);
      if (pics) {
        last = new Uint8Array(
          await bytes(c, "image/" + (opt.format === "jpg" ? "jpeg" : "png")),
        );
        zip[key + "." + opt.format] = last;
        continue;
      }
      let w = c.width / scale,
        h = c.height / scale;
      let img =
        opt.mode === "small"
          ? await out.embedJpg(await bytes(c, "image/jpeg", 0.68))
          : await out.embedPng(await bytes(c));
      out.addPage([w, h]).drawImage(img, { width: w, height: h });
    } else {
      let [page] = await out.copyPages(docs[p.id].lib, [p.n]);
      out.addPage(page);
      page.setRotation(degrees(rot));
      if (p.marks.length || opt.numbers || opt.water) {
        let scale = Math.min(
            2.5,
            Math.sqrt(15000000 / (p.w * p.h)),
            8192 / Math.max(p.w, p.h),
          ),
          overlay = canvas(p.w * scale, p.h * scale);
        paint(overlay, p);
        decorate(overlay, opt, j + 1);
        let [x, y] = v.convertToPdfPoint(0, v.height);
        page.drawImage(await out.embedPng(await bytes(overlay)), {
          x,
          y,
          width: p.w / v.scale / (pg.userUnit || 1),
          height: p.h / v.scale / (pg.userUnit || 1),
          rotate: degrees(rot),
        });
      }
    }
    if (split) zip[key + ".pdf"] = await out.save();
  }
  if (pics && ids.length === 1) return [last, opt.format];
  if (pics || split) return [fflate.zipSync(zip, { level: 0 }), "zip"];
  return [await out.save(), "pdf"];
}
function download(data, name) {
  const url = URL.createObjectURL(
      new Blob([data], {
        type: name.endsWith(".pdf")
          ? "application/pdf"
          : "application/octet-stream",
      }),
    ),
    a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function exportBox() {
  modal(
    "Export a copy",
    '<label>File name<input id="name"></label><label>Format<select id="format"><option value="pdf">PDF document</option><option value="split">Separate PDFs · ZIP</option><option value="png">PNG images</option><option value="jpg">JPEG images</option><option value="docx">Word · original text</option><option value="xlsx">Excel · original text rows</option><option value="pptx">PowerPoint · visual slides</option></select></label><label>Pages<input id="range" placeholder="All pages or a range like 1, 3-5" aria-describedby="rangeInfo"></label><div id="presets" role="group" aria-label="Page selection"></div><output id="rangeInfo" role="status"></output><label>Quality<select id="mode"><option value="standard">Original quality</option><option value="flat">Flatten · image only</option><option value="small">Compress · lower resolution JPEG</option></select></label><label>Watermark<input placeholder="Optional" id="water"></label><div class="row"><input type="checkbox" id="numbers"><label for="numbers">Add page numbers</label></div><div id="protection"><div class="row"><input type="checkbox" id="secure"><label for="secure">Protect PDF with a password</label></div><div id="passfields" hidden><input id="pass1" type="password" placeholder="Password (8+ characters)" autocomplete="new-password"><input id="pass2" type="password" placeholder="Repeat password" autocomplete="new-password"></div></div><p id="note"></p>',
    "Save copy",
    () => {
      let ids;
      try {
        ids = range($("range").value);
        if (
          $("secure").checked &&
          ($("pass1").value.length < 8 || $("pass1").value !== $("pass2").value)
        )
          throw Error(
            "Use at least eight characters and enter the same password twice.",
          );
      } catch (e) {
        $("note").textContent = e.message;
        return;
      }
      let name =
        $("name")
          .value.trim()
          .replace(/[\\/:*?"<>|]/g, "-")
          .replace(/\.(pdf|docx|xlsx|pptx|zip|png|jpe?g)$/i, "")
          .slice(0, 160)
          .replace(/[. ]+$/, "") || "Edited";
      if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name))
        name = "_" + name;
      const opt = {
        format: $("format").value,
        mode: $("mode").value,
        numbers: $("numbers").checked,
        water: $("water").value.trim(),
      };
      const password = $("secure").checked ? $("pass1").value : "";
      $("pass1").value = $("pass2").value = "";
      close();
      job(async () => {
        let [data, ext] = await output(ids, opt);
        if (password)
          data = await processPDF(data, [
            "--encrypt",
            password,
            password,
            "256",
            "--",
          ]);
        download(data, name + "." + ext);
        if (
          ext === "pdf" &&
          ids.length === pages.length &&
          ids.every((n, i) => n === i)
        )
          dirty = false;
        tell(
          "Download started · " +
            (data.byteLength > 1048576
              ? (data.byteLength / 1048576).toFixed(1) + " MB"
              : Math.ceil(data.byteLength / 1024) + " KB") +
            " · " +
            ids.length +
            (ids.length === 1 ? " page" : " pages"),
        );
      });
    },
  );
  $("name").value = filename + " edited";
  $("modal").addEventListener(
    "close",
    () => {
      for (const id of ["pass1", "pass2"]) if ($(id)) $(id).value = "";
    },
    { once: true },
  );
  $("secure").onchange = () => {
    $("passfields").hidden = !$("secure").checked;
    if ($("secure").checked) $("pass1").focus();
  };
  function note() {
    const fmt = $("format").value,
      textOnly = ["docx", "xlsx"].includes(fmt);
    $("protection").hidden = fmt !== "pdf";
    if (fmt !== "pdf") {
      $("secure").checked = false;
      $("secure").onchange();
    }
    $("mode").parentElement.hidden = textOnly || fmt === "pptx";
    $("water").parentElement.hidden = $("numbers").parentElement.hidden =
      textOnly;
    if (textOnly) {
      $("note").textContent =
        "Exports original selectable text only. Added marks and formatting are omitted. Use OCR for scans. Unavailable after redaction, crop or replacement.";
      return;
    }
    if (fmt === "pptx") {
      $("note").textContent = "Each slide is an image of the edited page.";
      return;
    }
    let pics = ["png", "jpg"].includes($("format").value),
      redacted = pages.some((p) => p.marks.some((m) => m.kind === "Redact"));
    $("note").textContent = redacted
      ? "Redaction flattens the entire export. Inspect the result before sharing."
      : pics
        ? "Multiple images download together in a ZIP file."
        : $("mode").value === "standard"
          ? "Replaced text and crops flatten affected pages. Other pages keep original content. Interactive forms and digital signatures may break."
          : "Flattening removes selectable text, interactive elements and source metadata. Compression can increase size for text PDFs.";
  }
  function countPages() {
    const input = $("range"),
      info = $("rangeInfo");
    for (const b of $("presets").children)
      b.setAttribute(
        "aria-pressed",
        (input.value.trim().toLowerCase() || "all") === b.value,
      );
    try {
      const ids = range(input.value);
      info.textContent =
        ids.length + (ids.length === 1 ? " page" : " pages") + " selected";
      input.removeAttribute("aria-invalid");
      $("foot").firstChild.disabled = false;
    } catch (err) {
      info.textContent = err.message;
      input.setAttribute("aria-invalid", "true");
      $("foot").firstChild.disabled = true;
    }
  }
  for (const [label, value] of [
    ["All", "all"],
    ["Current", String(index + 1)],
    ["Odd", "odd"],
    ["Even", "even"],
  ]) {
    const b = button(
      "presets",
      "",
      label,
      () => {
        $("range").value = value === "all" ? "" : value;
        countPages();
      },
      true,
    );
    b.value = value;
    if (value === "even" && pages.length === 1) b.disabled = true;
  }
  $("range").oninput = countPages;
  countPages();
  $("format").onchange = $("mode").onchange = note;
  note();
}
bind("export", "Download", "Export", exportBox, true);
bind("search", "Search", "Find text", () => {
  let run = 0;
  modal(
    "Find text",
    '<input id="query" aria-label="Find text" type="search" placeholder="Search PDF"><p id="searchInfo" role="status">Searches original and added text. Skips pages with redactions, crops or replacements.</p><div id="results"></div>',
    "Search",
    async () => {
      const ticket = ++run,
        q = $("query").value.trim().toLowerCase(),
        results = $("results"),
        info = $("searchInfo");
      const stale = () =>
        ticket !== run || !results.isConnected || !$("modal").open;
      results.replaceChildren();
      info.textContent = q ? "Searching…" : "Enter a word or phrase.";
      if (!q) return;
      let skipped = 0;
      for (const [n, p] of pages.entries()) {
        if (stale()) return;
        if (p.marks.some((m) => ["Redact", "Crop", "Edit"].includes(m.kind))) {
          skipped++;
          continue;
        }
        try {
          const content = await (await sourcePage(p)).getTextContent();
          if (stale()) return;
          const txt = [
            ...content.items.map((a) => a.str),
            ...p.marks.map((m) => m.text),
          ]
            .filter(Boolean)
            .join(" ")
            .replace(/\s+/g, " ");
          const i = txt.toLowerCase().indexOf(q);
          if (i < 0) continue;
          const b = button(
            "results",
            "FileText",
            "Page " + (n + 1),
            () => {
              close();
              go(n);
            },
            true,
          );
          b.append(
            document.createTextNode(
              " · " + txt.slice(Math.max(0, i - 12), i + 35),
            ),
          );
        } catch {
          skipped++;
        }
      }
      if (stale()) return;
      const count = results.children.length;
      info.textContent =
        (count
          ? count + (count === 1 ? " matching page" : " matching pages")
          : "No matches") +
        (skipped
          ? " · " +
            skipped +
            " skipped to avoid showing hidden or unreadable text."
          : "");
    },
  );
  $("query").oninput = () => {
    run++;
    $("results").replaceChildren();
    $("searchInfo").textContent = "Press Enter to search.";
  };
  $("query").onkeydown = (e) => {
    if (e.key === "Enter") $("foot").firstChild.click();
  };
  $("query").focus();
});
function reset() {
  if (dirty && !confirm("Close this document? Unsaved edits will be lost."))
    return;
  dirty = false;
  if (location.hash)
    window.history.replaceState(null, "", location.href.split("#")[0]);
  location.reload();
}
bind("more", "Ellipsis", "Document menu", () => {
  modal("Document", "");
  for (let [icon, label, fn] of [
    ["LayoutGrid", "Organize pages", organize],
    ["ScanLine", "Recognize text (OCR)", ocrDialog],
    ["ArrowLeftRight", "Compare pages", compareDialog],
    ["Camera", "Scan or add a photo", () => $("scan").click()],
    ["FileText", "Fill PDF form", () => job(forms)],
    ["Files", "Merge files", () => pickFiles()],
    ["FilePlus2", "Insert blank page", () => job(blank)],
    ["RotateCw", "Rotate page", rotate],
    ["Download", "Split, compress or convert", exportBox],
    ["Search", "Find text", () => $("search").click()],
    ["FileDown", "Extract original text", () => job(extract)],
    ["Settings2", "Help & shortcuts", help],
    ["X", "Close document", reset],
  ])
    button(
      "fields",
      icon,
      label,
      () => {
        close();
        fn();
      },
      true,
    );
});
function help() {
  modal(
    "Using Leafdesk",
    "<p>Open several files to merge them. Use the sidebar to move, rotate, duplicate or delete a page. Select a mark to move or remove it.</p><p>Text adds new words. Edit replaces a horizontal text run on white and flattens the page. Use OCR for English scans. For sensitive content use Redact, then inspect the exported copy.</p><p>⌘ / Ctrl + Z to undo, Shift + Z with the same modifier to redo. Use ⌘ / Ctrl + S to export and ⌘ / Ctrl + F to find text.</p><p>Changes live in this tab only. Export before closing. Reopening an export won’t restore editable marks.</p><p>Use arrow keys to move a selected mark, or Shift and arrows for larger steps. Apply text with Ctrl or ⌘ and Enter.</p><p>Leafdesk 0.3.2 · MIT license · Offline</p>",
  );
}
document.onkeydown = (e) => {
  if (
    !pages.length ||
    !$("busy").hidden ||
    $("modal").open ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)
  )
    return;
  if (start) {
    if (e.key === "Escape") layer.onpointercancel();
    if (e.ctrlKey || e.metaKey || e.key.startsWith("Arrow")) e.preventDefault();
    return;
  }
  const selected = active().marks[selection];
  if (selected && e.key.startsWith("Arrow") && !e.metaKey && !e.ctrlKey) {
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    const dx = step * ((e.key === "ArrowRight") - (e.key === "ArrowLeft")),
      dy = step * ((e.key === "ArrowDown") - (e.key === "ArrowUp"));
    const [x, y] = local(active(), selected, 0, 0),
      [a, b] = local(active(), selected, dx, dy);
    if (!e.repeat) save();
    selected.x += a - x;
    selected.y += b - y;
    if (selected.points)
      selected.points = selected.points.map(([u, v]) => [u + a - x, v + b - y]);
    keepInside(selected);
    changed();
    return;
  }
  if (e.metaKey || e.ctrlKey) {
    let k = {
      z: e.shiftKey ? "redo" : "undo",
      y: "redo",
      s: "export",
      f: "search",
      o: "append",
    }[e.key.toLowerCase()];
    if (k) {
      e.preventDefault();
      $(k).click();
    }
    return;
  }
  if (["Delete", "Backspace"].includes(e.key)) remove();
  if (e.key === "Escape") {
    if (narrow.matches && !document.querySelector("aside").hidden)
      $("panel").click();
    else choose("Select");
  }
  if (e.key === "ArrowRight") go(index + 1);
  if (e.key === "ArrowLeft") go(index - 1);
};

// Fill supported AcroForm fields in a fresh document so Undo can restore the source.
async function forms() {
  const id = active().id,
    original = docs[id].lib;
  if (pages.some((p) => p.id === id && p.marks.length))
    return tell("Fill the form before marking up this file.");
  const copy = await PDFDocument.load(
    await original.save({ updateFieldAppearances: false }),
    { updateMetadata: false },
  );
  const form = copy.getForm(),
    items = form
      .getFields()
      .filter(
        (f) =>
          !f.isReadOnly() &&
          (f instanceof PDFLib.PDFTextField ||
            f instanceof PDFLib.PDFCheckBox ||
            f instanceof PDFLib.PDFDropdown ||
            f instanceof PDFLib.PDFRadioGroup),
      );
  if (!items.length)
    return tell("No editable standard form fields found in this file.");
  const inputs = [];
  modal(
    "Fill form",
    "<p>Fills the current source file and flattens its fields. Export a copy to save. Check the result before sharing.</p>",
    "Apply to file",
    () => {
      close();
      job(async () => {
        for (const [f, input] of inputs) {
          if (f instanceof PDFLib.PDFTextField) f.setText(input.value);
          else if (f instanceof PDFLib.PDFCheckBox)
            input.checked ? f.check() : f.uncheck();
          else if (input.value) f.select(input.value);
          else f.clear();
        }
        form.flatten();
        let replacements = await add(await copy.save());
        save();
        for (let p of pages) if (p.id === id) p.id = replacements[p.n].id;
        refresh();
      });
    },
  );
  for (const f of items) {
    const label = document.createElement("label");
    label.textContent = f.getName();
    let input = document.createElement("input");
    if (f instanceof PDFLib.PDFTextField) {
      if (f.isMultiline()) input = document.createElement("textarea");
      input.value = f.getText() || "";
      if (f.getMaxLength()) input.maxLength = f.getMaxLength();
    } else if (f instanceof PDFLib.PDFCheckBox) {
      input.type = "checkbox";
      input.checked = f.isChecked();
    } else {
      input = document.createElement("select");
      input.add(new Option("Choose…", ""));
      for (let item of f.getOptions()) input.add(new Option(item, item));
      input.value =
        (f instanceof PDFLib.PDFDropdown
          ? f.getSelected()[0]
          : f.getSelected()) || "";
    }
    inputs.push([f, input]);
    label.append(input);
    $("fields").append(label);
  }
}
async function extract() {
  if (
    pages.some((p) =>
      p.marks.some((m) => ["Redact", "Crop", "Edit"].includes(m.kind)),
    )
  )
    return tell(
      "Text extraction is disabled for covered or cropped documents.",
    );
  const parts = [];
  for (const p of pages) {
    const page = await sourcePage(p);
    parts.push(
      (await page.getTextContent()).items
        .map((a) => (a.str || "") + (a.hasEOL ? "\n" : " "))
        .join("")
        .trim(),
    );
  }
  if (!parts.some(Boolean))
    return tell("No embedded text found. Scans require OCR.");
  download(parts.join("\n\n"), filename + " original text.txt");
}
