"""Rozmycie ruchu: uśrednia podklatki z render.cjs w świetle liniowym (ze stdin: nr klatki, ile podklatek, kolejne PNG)."""
import io
import os
import struct
import sys

import numpy as np
from PIL import Image

OUT = os.path.join(os.environ.get('KATALOG') or os.path.join(os.path.dirname(os.path.abspath(__file__)), 'wynik'), 'f')
LINEAR = ((np.arange(256) / 255) ** 2.2 * 65535 / 16).astype(np.uint32)
BACK = (np.clip((np.arange(4097) * 16 / 65535), 0, 1) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)
read = sys.stdin.buffer.read
while head := read(8):
    frame, count = struct.unpack('<II', head)
    total = None
    for _ in range(count):
        size, = struct.unpack('<I', read(4))
        img = LINEAR[np.asarray(Image.open(io.BytesIO(read(size))).convert('RGB'))]
        total = img if total is None else total + img
    out = Image.fromarray(BACK[np.minimum(total // count, 4096)])
    part = os.path.join(OUT, f'{frame}.part')
    out.save(part, 'JPEG', quality=97, subsampling=0)
    os.replace(part, os.path.join(OUT, f'{frame}.jpg'))
