"""Contact sheet: python3 tools/contact.py <dir> <out.png> [cols] [width]"""
import sys, glob, os
from PIL import Image, ImageDraw
d, out = sys.argv[1], sys.argv[2]; cols = int(sys.argv[3]) if len(sys.argv) > 3 else 7; w = int(sys.argv[4]) if len(sys.argv) > 4 else 270
fs = sorted(glob.glob(os.path.join(d, "t*.png")), key=lambda f: float(os.path.basename(f)[1:-4]))
h = w * 16 // 9; rows = (len(fs) + cols - 1) // cols; S = Image.new("RGB", (cols * w, rows * h), "black"); dr = ImageDraw.Draw(S)
for i, f in enumerate(fs):
    S.paste(Image.open(f).convert("RGB").resize((w, h)), ((i % cols) * w, (i // cols) * h)); dr.text(((i % cols) * w + 6, (i // cols) * h + 6), os.path.basename(f)[1:-4], fill="yellow")
S.save(out); print(out, len(fs))
