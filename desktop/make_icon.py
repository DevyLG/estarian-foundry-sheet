"""Generates a crisp multi-size Windows .ico icon for Estarian_Foundry_Sheet.exe from SVG via PyMuPDF."""
import struct
from pathlib import Path
import pymupdf

SVG = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
  <defs>
    <radialGradient id="bg" cx="50%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#351922"/>
      <stop offset="100%" stop-color="#111319"/>
    </radialGradient>
    <linearGradient id="gold" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#f3d692"/>
      <stop offset="100%" stop-color="#a87c31"/>
    </linearGradient>
    <linearGradient id="crim" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ee5f70"/>
      <stop offset="100%" stop-color="#8b1e2b"/>
    </linearGradient>
  </defs>
  <rect x="8" y="8" width="240" height="240" rx="44" fill="url(#bg)" stroke="url(#gold)" stroke-width="10"/>
  <circle cx="128" cy="128" r="88" fill="none" stroke="url(#gold)" stroke-width="7" stroke-dasharray="18 11"/>
  <circle cx="128" cy="128" r="68" fill="rgba(207,70,85,0.16)" stroke="url(#gold)" stroke-width="4.5"/>
  <path d="M52 152 L82 118 L104 136 M204 152 L174 118 L152 136 M44 118 L78 102 L104 118 M212 118 L178 102 L152 118"
        stroke="url(#crim)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <path d="M128 34 L148 80 L128 94 L108 80 Z" fill="url(#crim)" stroke="url(#gold)" stroke-width="3.5"/>
  <line x1="128" y1="88" x2="128" y2="212" stroke="url(#gold)" stroke-width="9" stroke-linecap="round"/>
  <circle cx="128" cy="128" r="20" fill="#14131a" stroke="url(#gold)" stroke-width="5"/>
  <circle cx="128" cy="128" r="9" fill="url(#crim)"/>
</svg>"""


def build_ico(out_path: Path) -> None:
    sizes = [256, 64, 48, 32, 16]
    pngs: list[tuple[int, bytes]] = []
    doc = pymupdf.open(stream=SVG.encode("utf-8"), filetype="svg")
    page = doc[0]
    for sz in sizes:
        zoom = sz / page.rect.width
        pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=True)
        pngs.append((sz, pix.tobytes("png")))
    doc.close()

    # Standard ICO header + PNG-encoded frames (supported since Windows Vista+)
    header = struct.pack("<HHH", 0, 1, len(pngs))
    entries = bytearray()
    offset = 6 + 16 * len(pngs)
    blobs = bytearray()
    for sz, data in pngs:
        dim = 0 if sz >= 256 else sz
        entries.extend(struct.pack("<BBBBHHII", dim, dim, 0, 0, 1, 32, len(data), offset))
        blobs.extend(data)
        offset += len(data)
    out_path.write_bytes(header + entries + blobs)
    print(f"Wrote {out_path} ({out_path.stat().st_size:,} bytes)")


if __name__ == "__main__":
    build_ico(Path(__file__).resolve().parent / "app.ico")
