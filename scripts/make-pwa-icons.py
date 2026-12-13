"""Generates crisp PNG icons for the Estarian Foundry Sheet PWA from the Crimsonite crest SVG."""
from pathlib import Path
import pymupdf

SVG_CREST = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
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

# Maskable icon uses full-bleed #111319 background with the crest inset into the 80% safe zone.
SVG_MASKABLE = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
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
  <rect x="0" y="0" width="256" height="256" fill="#111319"/>
  <g transform="translate(128,128) scale(0.76) translate(-128,-128)">
    <rect x="8" y="8" width="240" height="240" rx="44" fill="url(#bg)" stroke="url(#gold)" stroke-width="10"/>
    <circle cx="128" cy="128" r="88" fill="none" stroke="url(#gold)" stroke-width="7" stroke-dasharray="18 11"/>
    <circle cx="128" cy="128" r="68" fill="rgba(207,70,85,0.16)" stroke="url(#gold)" stroke-width="4.5"/>
    <path d="M52 152 L82 118 L104 136 M204 152 L174 118 L152 136 M44 118 L78 102 L104 118 M212 118 L178 102 L152 118"
          stroke="url(#crim)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
    <path d="M128 34 L148 80 L128 94 L108 80 Z" fill="url(#crim)" stroke="url(#gold)" stroke-width="3.5"/>
    <line x1="128" y1="88" x2="128" y2="212" stroke="url(#gold)" stroke-width="9" stroke-linecap="round"/>
    <circle cx="128" cy="128" r="20" fill="#14131a" stroke="url(#gold)" stroke-width="5"/>
    <circle cx="128" cy="128" r="9" fill="url(#crim)"/>
  </g>
</svg>"""


def render_svg_png(svg: str, size: int, out_path: Path, alpha: bool = True) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    doc = pymupdf.open(stream=svg.encode("utf-8"), filetype="svg")
    page = doc[0]
    zoom = size / page.rect.width
    pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), alpha=alpha)
    out_path.write_bytes(pix.tobytes("png"))
    doc.close()
    print(f"Wrote {out_path} ({size}x{size}, {out_path.stat().st_size:,} bytes)")


def main() -> None:
    public_dir = Path(__file__).resolve().parent.parent / "public"
    render_svg_png(SVG_CREST, 32, public_dir / "favicon.png", alpha=True)
    render_svg_png(SVG_CREST, 192, public_dir / "icons" / "icon-192.png", alpha=True)
    render_svg_png(SVG_CREST, 512, public_dir / "icons" / "icon-512.png", alpha=True)
    render_svg_png(SVG_MASKABLE, 512, public_dir / "icons" / "icon-maskable-512.png", alpha=False)


if __name__ == "__main__":
    main()
