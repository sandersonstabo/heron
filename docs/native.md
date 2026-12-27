# Calling C

## Resource lifetime

A resource belongs to one pthread. Opening it, using it, running its release function and reporting errors all happen on that thread. A successful open transfers a new handle to the caller. A failed open releases any partially created value. A close consumes the handle even if release reports an error.

Each use consumes its input handle and returns a successor, including on a C error or a refused Heron callback. A wrapper must keep the resource valid on these paths. It must never free or replace the borrowed pointer. A callback refusal returns zero to C, refuses further callbacks for that call, and reports failure to Heron. A later call can use callbacks again.

The native reply starts with two little-endian 64-bit words for kind and ticket. Kind 0 carries the returned data. Kind 1 adds a signed 64-bit status followed by the error message. Kind 2 carries the callback context in the ticket word and the callback arguments after it. The ticket on a completed call is zero when there is no longer a resource to use. A previous ticket cannot be reused.

Stopping a script abandons its pending result. The owner releases the resource once the running call and its callbacks have returned. **The optional interrupt function runs on the cancelling thread with the runtime lock held.** It must return promptly. It must never wait for the owner or a callback, call back into Heron, or take a lock whose holder might be waiting for Heron. It may signal a cancellation flag or invoke a thread-safe, nonblocking interrupt API. A call that does not respond can delay shutdown.

## Static musl tests

The hosted tests use `crt1.o`, `libc.a` and the matching headers when a musl development sysroot is available. Debian-style installations under `/usr` are detected automatically. For an extracted installation, set `HERON_MUSL` to the directory containing `usr/include/x86_64-linux-musl` and `usr/lib/x86_64-linux-musl`. An explicitly selected sysroot must work.

```sh
HERON_MUSL="$MUSL" npx vp test run --project tests tests/native/host.test.ts
```
