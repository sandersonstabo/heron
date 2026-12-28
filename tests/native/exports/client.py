import concurrent.futures
import ctypes as c
import random
import sys
from _ctypes import dlclose
from pathlib import Path


class Text(c.Structure):
    _fields_ = [("data", c.c_void_p), ("size", c.c_size_t)]


def load(name):
    library = c.CDLL(str(Path(sys.argv[1]) / ("lib" + name + ".so")), mode=c.RTLD_GLOBAL)
    label, drop = library[name + "_label"], library[name + "_drop"]
    label.argtypes = [c.c_char_p, c.c_size_t, c.POINTER(Text), c.POINTER(Text)]
    drop.argtypes, drop.restype = [c.POINTER(Text)], None

    def call(data):
        out, error = Text(), Text()
        status = label(data, len(data), c.byref(out), c.byref(error))
        assert status == (0 if data else 1)
        value = error if status else out
        result = c.string_at(value.data, value.size)
        drop(c.byref(value))
        return result

    return library._handle, call


a, first = load("labels")
b, second = load("notes")


def check(i):
    data = ("ø\0" + str(i)).encode()
    assert first(b"") == b"empty label"
    assert second(first(data)) == b"!#" + data


with concurrent.futures.ThreadPoolExecutor(max_workers=4) as workers:
    list(workers.map(check, range(100)))
dlclose(a)
assert second(b"still here") == b"!still here"
dlclose(b)
for i in range(1100):
    handle, invoke = load("labels")
    assert invoke(b"again") == b"#again"
    dlclose(handle)


def documents():
    lib = c.CDLL(str(Path(sys.argv[1]) / "libpaper.so"))
    doc = c.c_void_p()
    out, error = Text(), Text()
    lib.paper_parse.argtypes = [c.c_char_p, c.c_size_t, c.POINTER(c.c_void_p), c.POINTER(Text)]
    lib.paper_line.argtypes = [c.c_void_p, c.c_uint32, c.POINTER(Text), c.POINTER(Text)]
    lib.paper_drop_document.argtypes, lib.paper_drop_document.restype = [c.POINTER(c.c_void_p)], None
    lib.paper_drop.argtypes, lib.paper_drop.restype = [c.POINTER(Text)], None
    rng = random.Random(241)
    for rows in [1, 16, 17, 256, 8191, 65536]:
        lines = [("λ\0" + str(rng.randrange(2**53))).encode() for _ in range(rows)]
        source = c.create_string_buffer(b"\n".join(lines))
        assert not lib.paper_parse(source, len(source) - 1, c.byref(doc), c.byref(error))
        c.memset(source, 0, len(source))
        for n in [0, rows - 1, *rng.choices(range(rows), k=64)]:
            assert not lib.paper_line(doc, n, c.byref(out), c.byref(error))
            assert c.string_at(out.data, out.size) == lines[n]
            lib.paper_drop(c.byref(out))
        lib.paper_drop_document(c.byref(doc))
        assert not doc.value
    dlclose(lib._handle)


def constants():
    lib = c.CDLL(str(Path(sys.argv[1]) / "libtables.so"))
    lib.tables_lookup.argtypes = [c.c_uint32, c.c_uint8, c.POINTER(c.c_uint32)]

    def expected(n):
        return (n * n * 7919 + 13) % 100003

    def check_row(n):
        value = c.c_uint32()
        assert not lib.tables_lookup(n, 2, c.byref(value))
        assert value.value == expected(n) + expected(2 * n)

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as workers:
        list(workers.map(check_row, range(0, 30000, 191)))
    check_row(29999)
    dlclose(lib._handle)


documents()
for _ in range(4):
    constants()
