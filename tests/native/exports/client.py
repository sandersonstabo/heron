import concurrent.futures
import ctypes as c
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
