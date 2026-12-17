import zlib, struct, os

def rr(x, y, x0, y0, x1, y1, r):
    if x < x0 or x > x1 or y < y0 or y > y1:
        return False
    cx = min(max(x, x0 + r), x1 - r)
    cy = min(max(y, y0 + r), y1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r

def pixel(u, v):
    # u,v in 0..1 -> (r,g,b,a) ; returns None if transparent
    if not rr(u, v, 0.03, 0.03, 0.97, 0.97, 0.22):
        return None
    t = (u + v) / 2
    r = int(226 + (242 - 226) * t); g = int(152 + (190 - 152) * t); b = int(40 + (92 - 40) * t)
    # three stacked cards (white, decreasing opacity going back)
    layers = [(0.22, 0.78, 0.22, 0.38, 0.55), (0.17, 0.83, 0.42, 0.58, 0.8), (0.12, 0.88, 0.62, 0.82, 1.0)]
    for x0, x1, y0, y1, a in layers[::-1]:
        pass
    out = (r, g, b)
    for x0, x1, y0, y1, a in layers:
        if rr(u, v, x0, y0, x1, y1, 0.05):
            out = tuple(int(c * (1 - a) + 255 * a) for c in (r, g, b))
            break
    return out

def png(size, ss=4):
    rows = []
    for j in range(size):
        row = bytearray([0])
        for i in range(size):
            acc = [0, 0, 0, 0]
            for sj in range(ss):
                for si in range(ss):
                    p = pixel((i + (si + .5) / ss) / size, (j + (sj + .5) / ss) / size)
                    if p:
                        acc[0] += p[0]; acc[1] += p[1]; acc[2] += p[2]; acc[3] += 1
            n = ss * ss
            if acc[3]:
                row += bytes([acc[0] // acc[3], acc[1] // acc[3], acc[2] // acc[3], 255 * acc[3] // n])
            else:
                row += bytes(4)
        rows.append(bytes(row))
    raw = b"".join(rows)
    def chunk(t, d):
        c = struct.pack(">I", len(d)) + t + d
        return c + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")

os.makedirs("icons", exist_ok=True)
for s in (16, 32, 48, 128):
    open(f"icons/icon{s}.png", "wb").write(png(s))
