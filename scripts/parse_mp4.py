import struct

with open("frontend/public/anime_walk.mp4", "rb") as f:
    data = f.read(100000)

# Search for 'tkhd' box
idx = data.find(b'tkhd')
if idx != -1:
    version = data[idx + 4]
    if version == 0:
        # width and height are at offset 76 and 80 after tkhd header
        w_offset = idx + 4 + 76
        h_offset = idx + 4 + 80
    else:
        w_offset = idx + 4 + 88
        h_offset = idx + 4 + 92
    w_fixed, h_fixed = struct.unpack(">II", data[w_offset:w_offset+8])
    print(f"Width: {w_fixed >> 16}, Height: {h_fixed >> 16}")
else:
    print("tkhd not found in first 100kb")
