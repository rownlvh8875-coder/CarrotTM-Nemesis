#!/usr/bin/env python3
"""Add NGII A2 LaneNo metadata to a matching HLT1 manifest using the original ZIP."""

import argparse
import json
from pathlib import Path
import struct
from zipfile import ZipFile


def read_links(source):
    with ZipFile(source) as archive:
        (name,) = [name for name in archive.namelist() if Path(name).name.upper() == "A2_LINK.DBF"]
        dbf = archive.read(name)
    count, header, size = struct.unpack_from("<IHH", dbf, 4)
    if header + count * size > len(dbf):
        raise ValueError("Truncated A2 DBF")
    fields, start = {}, 1
    for offset in range(32, header - 1, 32):
        field = dbf[offset:offset + 11].split(b"\0", 1)[0].decode("ascii")
        width = dbf[offset + 16]
        fields[field] = slice(start, start + width)
        start += width
    if start != size:
        raise ValueError("Unexpected A2 DBF row size")
    links = {}
    for offset in range(header, header + count * size, size):
        row = dbf[offset:offset + size]
        if row[:1] == b"*":
            continue
        ident, right, left, number = (
            row[fields[field]].decode("ascii").strip() for field in ("ID", "R_LinkID", "L_LinkID", "LaneNo")
        )
        if not ident or ident in links:
            raise ValueError("Missing or repeated A2 ID")
        lane_no = int(number) if number.isdecimal() else 0
        links[ident] = (right, left, lane_no if 1 <= lane_no <= 20 else 0)
    return links


def add_numbers(source, path):
    links = read_links(source)
    manifest = json.loads(path.read_text(encoding="utf-8"))
    if manifest["format"] != "HLT1" or len(links) != manifest["layers"]["A2_LINK"]["features"]:
        raise ValueError("A2 source does not match the HLT1 feature count")
    ids = {key: index for index, key in enumerate(sorted(links), 1)}
    seen = set()
    numbers = [0] * (len(ids) + 1)
    adjacency = {}
    for key, (right, left, number) in links.items():
        fid = ids[key]
        numbers[fid] = number
        adjacency[fid] = (ids.get(right, 0), ids.get(left, 0))
    for filename, size in manifest["tiles"].items():
        data = (path.parent / filename).read_bytes()
        magic, count = struct.unpack_from(">4sI", data)
        if magic != b"HLT1" or len(data) != size:
            raise ValueError(f"Unexpected HLT1 tile {filename}")
        offset = 8
        for _ in range(count):
            fid, right, left, type_code, kind, points = struct.unpack_from(">iiiHHH", data, offset)
            offset += 18 + points * 8
            if type_code == kind == 0:
                if adjacency.get(fid) != (right, left):
                    raise ValueError(f"A2 source does not match tile feature {fid} in {filename}")
                seen.add(fid)
        if offset != size:
            raise ValueError(f"Unexpected HLT1 tile length {filename}")
    if len(seen) != len(ids):
        raise ValueError("A2 source and tiles contain different links")

    # Keep the large index compact, leaving the rest of the existing manifest readable.
    manifest.pop("a2LaneNumbers", None)
    text = json.dumps(manifest, ensure_ascii=False, indent=2).rstrip()[:-2]
    path.write_text(text + ',\n  "a2LaneNumbers": ' + json.dumps(numbers, separators=(",", ":")) + '\n}\n',
                    encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("manifest", type=Path)
    args = parser.parse_args()
    add_numbers(args.source, args.manifest)


if __name__ == "__main__":
    main()
