import struct, zlib

def create_png(size, filename):
    pixels = []
    for y in range(size):
        row = []
        for x in range(size):
            cx, cy = size//2, size//2
            r = size * 0.4
            dx, dy = x - cx, y - cy
            if dx*dx + dy*dy < r*r:
                row.extend([74, 144, 217, 255])
            else:
                row.extend([240, 242, 245, 255])
        pixels.append(bytes([0] + row))

    raw = b''.join(pixels)

    def chunk(ctype, data):
        c = ctype + data
        return struct.pack('>I', len(data)) + c + struct.pack('>I', zlib.crc32(c) & 0xffffffff)

    ihdr = struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)

    with open(filename, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n')
        f.write(chunk(b'IHDR', ihdr))
        f.write(chunk(b'IDAT', zlib.compress(raw)))
        f.write(chunk(b'IEND', b''))

create_png(128, 'icon.png')
print('Done')
