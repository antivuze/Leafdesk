"""Package the built editor for offline use and optional extensionless hosting."""
from pathlib import Path
import argparse
import json
import zipfile

parser = argparse.ArgumentParser()
parser.add_argument('destination', type=Path)
parser.add_argument('--web', action='store_true', help='Also build the extensionless web version')
args = parser.parse_args()
out = args.destination
out.mkdir(parents=True, exist_ok=True)
version = json.loads(Path("package.json").read_text())["version"]
name = f"Leafdesk-{version}-portable.zip"
with zipfile.ZipFile(out/name, 'w', compression=zipfile.ZIP_DEFLATED) as z:
    z.writestr("START-HERE.txt", f"""Leafdesk {version} | Serghei Topal

Windows: Right-click the ZIP and choose Extract All.
macOS: Double-click the ZIP to extract it.

Open Leafdesk.html in a current desktop browser. Try a sample or choose a PDF.
You can disconnect from the internet before opening a file.
Export a copy before closing. Check your Downloads folder and review the result.
Keep your original file. Reopening an export does not restore editable marks.
""")
    for item in ["Leafdesk.html", "LICENSE", "NOTICES.txt", "README.md"]:
        z.write(item)
if args.web:
    for item in ["Leafdesk.html","index.html","app.webmanifest","sw.js","icon-192.png","icon-512.png","icon.svg"]:
        data=Path(item).read_bytes()
        if item.endswith(".html"):
            data=data.replace(b'./Leafdesk.html" download="Leafdesk.html"',f'./{name}" download="{name}"'.encode())
            data=data.replace(b"download the editor once",b"extract the downloaded ZIP")
            data=data.replace(b"One offline HTML file",b"Portable ZIP")
            data=data.replace(b"Download Leafdesk.html and double-click the file", b"Extract the ZIP and double-click Leafdesk.html")
        if item in ("index.html","app.webmanifest","sw.js"):
            data=data.replace(b"./Leafdesk.html",b"./Leafdesk").replace(b'  "./index.html",',b'')
        (out/item).write_bytes(data)
