"""Compile GetLab's single-line singular PO entries to LuCI LMO without an SDK."""
import json
import struct
import sys
from pathlib import Path


def key_id(key):
    # LuCI sfh_hash (Paul Hsieh's SuperFastHash).
    data = key.encode('utf-8')
    mask = 0xffffffff
    h = len(data)
    end = len(data) & ~3
    for pos in range(0, end, 4):
        a, b = struct.unpack_from('<HH', data, pos)
        h = (h + a) & mask
        h = ((h << 16) ^ (b << 11) ^ h) & mask
        h = (h + (h >> 11)) & mask
    tail = data[end:]
    if tail:
        h = (h + int.from_bytes(tail[:2], 'little', signed=len(tail)==1)) & mask
        left, right = [(10, 1), (11, 17), (16, 11)][len(tail)-1]
        h ^= (h << left) & mask
        if len(tail) == 3:
            h ^= (int.from_bytes(tail[2:], 'little', signed=True) << 18) & mask
        h = (h + (h >> right)) & mask
    for left, right in [(3, 5), (4, 17), (25, 6)]:
        h ^= (h << left) & mask
        h = (h + (h >> right)) & mask
    return h


def compile_catalog(source, domain='getlab'):
    index = {}
    body = bytearray()
    header, *entries = source.strip().split('\n\n')
    if not header.startswith('msgid ""\nmsgstr ""') or not entries:
        raise ValueError('Missing PO header or translations')
    for block in entries:
        context, first, second = block.splitlines()
        if context != 'msgctxt "' + domain + '"':
            raise ValueError('Expected getlab context')
        if not first.startswith('msgid ') or not second.startswith('msgstr '):
            raise ValueError(block)
        key = json.loads(first[6:])
        value = json.loads(second[7:]).encode('utf-8')
        ident = key_id(domain + '\x01' + key)
        if not key or not value or ident in index:
            raise ValueError(key)
        index[ident] = struct.pack('>IIII', ident, 1, len(body), len(value))
        body.extend(value)
        body.extend(bytes(-len(value) % 4))
    return body + b''.join(index[i] for i in sorted(index)) + struct.pack('>I', len(body))


if __name__ == '__main__':
    Path(sys.argv[2]).write_bytes(compile_catalog(Path(sys.argv[1]).read_text('utf-8'), Path(sys.argv[1]).stem))
