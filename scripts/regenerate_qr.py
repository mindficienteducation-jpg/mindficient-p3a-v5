"""
Regenerate the 300 DPI Mindficient Education Logo QR Code if you bind a custom domain
Usage: python3 scripts/regenerate_qr.py https://drill.mindficient.hk/today
"""
import sys
from PIL import Image, ImageDraw
from reportlab.graphics.barcode import qr

target_url = sys.argv[1] if len(sys.argv) > 1 else "https://mindficient-p3a.vercel.app/today"
qrw = qr.QrCodeWidget(target_url, barLevel='H')
qrw.draw()
modules = qrw.qr.modules
n_mod = len(modules)

quiet, scale = 4, 28
img_px = (n_mod + quiet * 2) * scale
qr_img = Image.new("RGBA", (img_px, img_px), (255, 255, 255, 255))
qdraw = ImageDraw.Draw(qr_img)

NAVY = (15, 23, 42, 255)
CRIMSON = (185, 28, 59, 255)

def is_eye(r, c, n):
    return (r < 7 and c < 7) or (r < 7 and c >= n - 7) or (r >= n - 7 and c < 7)

for r in range(n_mod):
    for c in range(n_mod):
        if modules[r][c]:
            x0, y0 = (c + quiet) * scale, (r + quiet) * scale
            if is_eye(r, c, n_mod):
                qdraw.rectangle([x0, y0, x0 + scale, y0 + scale], fill=CRIMSON)
            else:
                qdraw.rounded_rectangle([x0 + 2, y0 + 2, x0 + scale - 2, y0 + scale - 2], radius=6, fill=NAVY)

logo = Image.open("public/logo.png").convert("RGBA")
box = int(img_px * 0.21)
cx, cy = (img_px - box) // 2, (img_px - box) // 2
qdraw.rounded_rectangle([cx - 10, cy - 10, cx + box + 10, cy + box + 10], radius=28, fill=(255, 255, 255, 255), outline=CRIMSON, width=6)
logo_r = logo.resize((box - 12, box - 12), Image.LANCZOS)
qr_img.paste(logo_r, (cx + 6, cy + 6), logo_r)
qr_img.convert("RGB").save("public/qr_daily_drill_300dpi.png", dpi=(300, 300))
print(f"Saved updated 300 DPI QR code for: {target_url}")
