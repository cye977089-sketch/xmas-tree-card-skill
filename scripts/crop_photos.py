#!/usr/bin/env python3
"""Crop photos into square ornament images for xmas-tree-card.

Usage:
  python scripts/crop_photos.py --out ./cropped photo1.jpg photo2.jpg ...
  python scripts/crop_photos.py --out ./cropped \
      --specs "0.48,0.36,0.64;0.45,0.60,0.66" photo1.jpg photo2.jpg

--specs is optional and uses one "cx,cy,frac" per photo, where cx/cy are the
crop center as 0-1 fractions of the image width/height and frac is the square
crop size as a fraction of the shorter image side. Default: "0.5,0.5,1.0".
Requires: pip install pillow
"""
import argparse
import os
from PIL import Image, ImageOps


def parse_specs(raw, count):
    if not raw:
        return [(0.5, 0.5, 1.0)] * count
    parts = [p.strip() for p in raw.split(';') if p.strip()]
    if len(parts) != count:
        raise SystemExit(f'--specs needs {count} entries separated by ";", got {len(parts)}')
    specs = []
    for p in parts:
        vals = [float(x) for x in p.split(',')]
        if len(vals) != 3:
            raise SystemExit(f'Bad spec "{p}", expected cx,cy,frac')
        cx, cy, frac = vals
        specs.append((cx, cy, max(0.05, min(1.0, frac))))
    return specs


def main():
    ap = argparse.ArgumentParser(description='Square-crop photos for xmas-tree-card photo ornaments')
    ap.add_argument('--out', default='cropped_photos', help='output directory')
    ap.add_argument('--size', type=int, default=360, help='output square size in pixels (default 360)')
    ap.add_argument('--quality', type=int, default=82, help='JPEG quality (default 82)')
    ap.add_argument('--specs', default='', help='optional "cx,cy,frac;..." per photo')
    ap.add_argument('photos', nargs='+', help='input photo files')
    args = ap.parse_args()

    os.makedirs(args.out, exist_ok=True)
    specs = parse_specs(args.specs, len(args.photos))
    outs = []
    for i, (path, (cx, cy, frac)) in enumerate(zip(args.photos, specs), 1):
        im = ImageOps.exif_transpose(Image.open(path)).convert('RGB')
        w, h = im.size
        s = max(1, int(min(w, h) * frac))
        x = max(0, min(w - s, int(cx * w - s / 2)))
        y = max(0, min(h - s, int(cy * h - s / 2)))
        im = im.crop((x, y, x + s, y + s)).resize((args.size, args.size), Image.LANCZOS)
        out = os.path.join(args.out, f'photo{i}.jpg')
        im.save(out, 'JPEG', quality=args.quality, optimize=True, progressive=True)
        outs.append(os.path.abspath(out))
        print(out, os.path.getsize(out))
    print('OUTPUTS=' + ','.join(outs))


if __name__ == '__main__':
    main()