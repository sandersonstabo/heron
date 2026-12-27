# The standard library

The library is written in Heron and lives inside the compiler, so there is nothing to install and no version to choose. `use std/format/json` brings in everything the module gives, `use std/format/json (parse_json)` only the names listed, and `use std/text/text as t` puts them behind a name, as in `t.split`.

A program contains only the functions it reaches. The prelude, with lists, text, files, processes and connections, needs no `use`. The library asks for the outside through ports like any other code, so a signature shows what it can touch.

## Modules

| Module | What it is for |
|---|---|
| `compress/deflate`, `compress/gzip`, `compress/zlib` | `pack` and `unpack`, `pack_with` for the effort from 0 to 9, and `unpack_from` for content inside other content, with a largest size. `pack_part` and `unpack_part` of `deflate` do one part of a longer stream |
| `compress/zstd` | Zstandard: `pack` and `unpack`, `pack_with` for the effort from 0 to 9, and `unpack_up_to` with a largest size |
| `compress/brotli` | Brotli: `pack` and `unpack`, `pack_with` for the effort from 0 to 9, and `unpack_up_to` with a largest size |
| `compress/lz4`, `compress/snappy` | The framed forms with `pack` and `unpack`, and single blocks |
| `compress/matches`, `compress/huffman`, `compress/fse`, `compress/bits`, `compress/output` | What a compressor of your own needs: repeats in the content, Huffman and FSE codes, bits in a row, and output that grows |
| `compress/common_words` | The 13,504 words Brotli has built in, and the 121 ways to change them |
| `crypto/secret` | Comparing, choosing and looking up with secret numbers, in the same steps for every value |
| `crypto/hmac`, `crypto/hkdf`, `crypto/pbkdf2` | Keys from keys and passwords, over any hash |
| `crypto/scram` | SCRAM for both sides: proving a password without sending it, over any hash |
| `crypto/argon2`, `crypto/scrypt` | Keys from passwords that also cost memory, with the cost as an argument |
| `crypto/chacha20_poly1305` | `sealed` and `opened` with a nonce of 12 bytes, `sealed_long` and `opened_long` with one of 24 bytes that may be picked at random |
| `crypto/aes_gcm` | `sealed` and `opened` with a key of 16, 24 or 32 bytes |
| `crypto/aes` | The cipher by itself without tables, and counter mode |
| `crypto/x25519` | `public_key`, and `shared` for the secret two keys agree on |
| `crypto/ed25519` | `public_key`, `sign` and `verify` |
| `crypto/p256`, `crypto/p384` | `public_key`, `shared`, `sign` with a nonce made from the key and content, `sign_with` that mixes in random bytes, `verify`, and signatures to and from DER |
| `crypto/weierstrass` | The curves below them, for any curve of the same shape |
| `crypto/rsa` | Signatures in the PKCS#1 v1.5 and PSS forms, and `sealed_oaep` and `opened_oaep`, with keys from 1,024 to 16,384 bits |
| `crypto/ml_kem` | A shared secret that also withstands quantum computers: `keys` from a seed, `wrapped` for the other side and `unwrapped`, in the sizes 512, 768 and 1024 |
| `crypto/ml_dsa` | Signatures that also withstand quantum computers: `keys` from a seed, `sign` and `verify` with a context, in the sizes 44, 65 and 87 |
| `crypto/lattice` | Packing of the polynomials that the lattice schemes send |
| `crypto/signing` | One type for the keys and one for the schemes of RSA, ECDSA, Ed25519 and ML-DSA, with `sign`, `verify` and `public_of` |
| `crypto/x509` | Certificates and PEM: `certificate` reads one, `trusted` finds a path to a root and checks times, host, purpose and limits on names, and `private_key_from` and `public_key_from` read keys |
| `crypto/field25519`, `crypto/montgomery` | What a curve of your own needs: numbers modulo 2^255 - 19, and modulo any odd number, in the same steps for every value |
| `crypto/chacha20`, `crypto/poly1305` | The two parts by themselves, for protocols that ask for them |
| `crypto/refused` | Why a key, nonce, seal, point or signature was not taken |
| `data/array` | Arrays from lists and from a function, and back to a list |
| `data/arriving` | Bytes that come in pieces, put together once enough are there |
| `data/bytes` | Finding, joining and comparing bytes, and bytes as text or as a number |
| `data/list` | Sorting, grouping, searching, cutting and joining lists |
| `data/map` | A map from any keys that can be compared to values, with its entries in order |
| `data/ranges` | Whole numbers kept as ranges, for what has arrived out of many |
| `data/set` | A set of any values that can be compared, in order |
| `data/table` | A table from text to values. `entries` gives them in no useful order |
| `data/words` | Numbers of 2, 4 and 8 bytes at any place in an array, in either byte order |
| `encoding/base64` | Bytes to Base64 and back, also the form for URLs |
| `encoding/hex`, `encoding/base32`, `encoding/base58` | Bytes to text and back |
| `encoding/percent`, `encoding/punycode`, `encoding/utf16` | Text in addresses and forms, in domain names, and in two-byte units |
| `encoding/varint` | LEB128 numbers of any size, with and without a sign, and zigzag |
| `format/arrow` | Apache Arrow: `read` for files and streams with a largest size, `batches` for the parts one by one, `write_file` and `write_stream`, packed with LZ4 or Zstandard and with dictionaries |
| `format/binary` | What a reader of a binary format of your own needs: numbers in either byte order, pieces and texts, all checked against the end |
| `format/column_bytes`, `format/column_codes`, `format/decimal_fractions` | What the formats with columns are made of: numbers side by side, runs, differences between numbers, and fractions kept as whole numbers |
| `format/columns` | The table that `format/arrow` and `format/parquet` share: fields with their kinds, cells with gaps, rows inside rows, and `cut`, `picked` and `together` |
| `format/elf` | `read` gives the segments, sections, symbols and relocations of a program or library in either width and byte order, and `write` puts them back. `object_file` and `executable` make new ones |
| `format/flac` | `decode` for samples of up to 32 bits, `encode` and `encode_with` names and values, and `tags` |
| `format/flatbuffers` | Reading the parts of a FlatBuffers table, and writing one |
| `format/gif` | `decode` for the first picture and `decode_all` for an animation, `encode` and `encode_all`. More than 256 colours are brought down to the nearest 256 |
| `format/high_bits` | Bits in a row that start with the highest one, read and written |
| `format/jpeg` | `decode` for baseline and stepwise pictures, `encode`, and `encode_with` for the quality from 1 to 100 and halved colours |
| `format/json` | `decode` to a type of your own and `encode` from one, reading and writing without a type, `json⟦ … ⟧` and questions such as `text_in v "name"` |
| `format/layout` | `layout⟦ … ⟧` describes a binary format once, and `pack` and `unpack` write and read it |
| `format/parquet` | Apache Parquet: `read` with a largest size, `open`, `group` and `group_columns` for a part of a file, `write`, and `write_with` for the packing, the size of the groups and the way each column is written |
| `format/pdf` | `open` reads the objects of a file, however they are kept, and finds them again when its table is broken. `pages`, `field` and `stream_content` go through them, and `pdf_file` writes objects |
| `format/pdf_draw` | `document` makes pages of words, boxes, lines, pictures and photos with the standard fonts, `text_width` and `broken_lines` fit text |
| `format/pdf_letters` | The letters and widths of the standard fonts, and the names of letters |
| `format/pdf_objects` | One PDF object, read and written |
| `format/pdf_text` | `file_text` and `page_text`, and `page_runs` with the place and size of each piece of text |
| `format/picture` | The picture all picture formats read and write, and changing its channels |
| `format/plain` | The tree between a type of your own and a format: numbers, text, bytes, rows and fields. Every format's `decode` and `encode` go through it |
| `format/png` | `decode` with a largest number of pixels, and `encode`. Reads every kind, depth and interlacing, and `chunks` gives the rest of the file |
| `format/sound` | The sound all sound formats read and write, with whole or fractional samples, changing their size, and taking channels apart and together |
| `format/sqlite_file` | Reading an SQLite database file without SQLite: `open`, `open_with_log` for a file with its write-ahead log, `schema`, `rows` and `fold_rows` for the rows of a table, `row_at` for one row, and `records` for the content of an index |
| `format/tar` | `unpack` and `pack` for ustar, pax and GNU archives |
| `format/thrift` | Values in the compact form of Apache Thrift, read and written |
| `format/vp8` | The lossy picture inside a WebP file, read |
| `format/vp8l` | The lossless picture inside a WebP file, read and written |
| `format/wasm` | WebAssembly modules: `read` and `write` with types, imports, functions as lists of instructions, tables, memories, globals, tags, elements, data and custom sections, and the names of functions |
| `format/wav` | `decode` for whole and fractional samples, both byte orders, the A and mu laws and RF64, and `encode` |
| `format/webp` | `decode` for lossless and lossy pictures and `decode_all` for an animation, `encode` and `encode_all` without loss, and `chunks` for the rest of the file |
| `format/zip` | `members` lists the files, `content` unpacks one up to a largest size, and `pack` writes an archive with stored, DEFLATE or Zstandard files. Reads and writes zip64 |
| `hash/sha256`, `hash/sha512`, `hash/sha224`, `hash/sha384`, `hash/sha512_256`, `hash/sha1`, `hash/md5` | The SHA-2 family, and SHA-1 and MD5 for formats that still ask for them |
| `hash/sha3_224` to `hash/sha3_512`, `hash/shake128`, `hash/shake256`, `hash/keccak` | SHA-3, hashes of any size, and the sponge below them |
| `hash/blake2b`, `hash/blake2s`, `hash/blake3` | BLAKE2 with a key, a salt and a size of your own, and BLAKE3 with keys, derived keys and any size |
| `hash/crc16`, `hash/crc32`, `hash/crc32c`, `hash/crc64`, `hash/crc`, `hash/adler32` | Checksums. `hash/crc` makes the table for any other polynomial |
| `hash/xxh32`, `hash/xxh64`, `hash/siphash` | Fast hashes for tables, SipHash with a secret key |
| `hash/blocks` | What a hash of your own needs: feeding pieces of any size to a step that takes whole blocks |
| `http/cache` | Which answers may be kept, how old they are, when to ask again, and what a new answer changes |
| `http/cookie` | Reading and writing cookies, which ones a client keeps, and where it sends them |
| `http/h1` | HTTP/1.0 and 1.1 as a state machine for both sides: bytes in, heads, content and trailers out |
| `http/h2` | HTTP/2 as a state machine for both sides: many streams, room for content in both directions, trailers, promises and resets |
| `http/h3` | HTTP/3 for both sides as a state machine over streams: requests, answers, trailers, pushes, messages and shutting down. `hear` and `carry` tie it to `quic/connection` |
| `http/fields` | Requests and answers as the fields HTTP/2 and HTTP/3 send, with their rules |
| `http/hpack`, `http/huffman` | The packed fields of HTTP/2, with their table, and the Huffman code below them |
| `http/message` | What every version of HTTP shares: requests, responses, fields, media types, preferences, ranges, tags and dates |
| `http/qpack` | The packed fields of HTTP/3, with a table that both sides fill and streams that wait for it |
| `language/code` | What a reader gives when it writes code instead of data, as `layout` does |
| `language/guest` | Helpers for writing a reader for a language of your own |
| `language/html` | `html⟦ … ⟧` and pages from files |
| `language/sql` | `sql⟦ … ⟧` for PostgreSQL, with every value kept apart from the text |
| `number/float` | Reading and writing floats in the fewest digits that read back the same, and the comparisons IEEE 754 leaves open |
| `number/half` | Numbers with 16 bits: `half_bits` and `float_of_half` |
| `number/ieee` | The bits of a float, worked out exactly from whole numbers |
| `number/integer` | Reading numbers, other bases, powers and roots |
| `protocol/dns` | DNS messages with every common kind of record, names, EDNS, and what a DNSSEC signature covers |
| `protocol/http` | A server, and a client for `http://` |
| `protocol/sse` | Server-sent events in both directions |
| `protocol/url` | Addresses on the web by RFC 3986: reading, writing, and following one from another |
| `protocol/websocket` | WebSocket for both sides over HTTP/1 and HTTP/2, with compression, and its frames by themselves |
| `quic/connection` | QUIC 1 and 2 for both sides without sockets or clocks: datagrams and the time go in, and events, datagrams and the next deadline come out. Streams, messages, early content, new keys, and moving to another address |
| `quic/packet`, `quic/frame`, `quic/varint` | The bytes of QUIC: protected packets, retry and version answers, frames and transport parameters |
| `quic/recovery`, `quic/stream` | What was lost, how fast to send with Reno or Cubic, and streams put together from pieces |
| `system/arguments` | The words after a program's name: options, flags and the rest |
| `protocol/ip` | Addresses, places with a port, and networks, for IPv4 and IPv6 |
| `protocol/mqtt` | MQTT 3.1.1 and 5: packets, topics, and delivery at each level |
| `protocol/mysql` | MySQL as a state machine: login, queries, prepared statements, and values as text and as bytes |
| `protocol/postgres` | PostgreSQL: login, simple and prepared queries, copying, notices, and values as text and as bytes |
| `protocol/redis` | Redis: commands, and replies in RESP2 and RESP3 |
| `protocol/smtp` | SMTP for both sides: commands, replies and the content of mail |
| `ssh/connection` | SSH 2 for both sides over any stream: `connect`, `serve`, `read_more`, logging in with keys, passwords and questions, channels with windows, requests, tunnels and new keys. Whom to trust and whom to let in is up to you |
| `ssh/keys` | OpenSSH keys: reading and writing the files, lines and fingerprints, signing and checking |
| `ssh/sftp` | The messages of SFTP 3 for both sides, as values and as bytes |
| `ssh/cipher`, `ssh/wire` | The parts below: sealed packets, and fields as bytes |
| `system/clock`, `system/entropy`, `system/environment` | Nanoseconds since 1970, since the computer started and of work; random bytes from the system; the variables a program was started with |
| `system/file` | Open files that are read and written at any place, locks, links, modes, and what the system knows about a path |
| `system/path` | File paths as text |
| `system/process`, `system/pipe` | Other programs with their input, output, folder and environment |
| `system/signal` | Waiting for signals and sending them |
| `system/tcp`, `system/udp`, `system/unix`, `system/socket` | Connections and parcels over IPv4, IPv6 and Unix sockets, with a time to wait |
| `system/terminal` | Keys, sizes, colours and raw input |
| `text/regex` | `regex⟦ … ⟧`, matches with groups, and replacing |
| `text/text` | Splitting, trimming, padding, replacing and cases |
| `tls/certified` | Usual settings for TLS, judging the other side by X.509 certificates, and your own identity from PEM |
| `tls/connection` | TLS 1.3 and 1.2 for both sides over any stream: `connect`, `serve`, `read_more`, `send`, `close`, new keys, and keys to `export` |
| `tls/handshake` | The TLS 1.3 handshake without records, as QUIC needs it: certificates of both sides, ALPN, tickets and early content. Who is trusted is a function you give |
| `tls/older`, `tls/message`, `tls/schedule` | The parts below: the TLS 1.2 handshake, the messages as bytes, and how keys come from one another |
| `time/date` | Moments, dates and ISO 8601 |

The first line of each file in `src/std` lists what it gives, and the tests in it show how each function is used.

## Hashes and keys

Every hash has the same shape. `digest` takes all the bytes at once, and `start`, `add` and `finish` take them in pieces of any size:

```
use std/hash/sha256 as sha256
use std/crypto/hmac

whole    = sha256.digest (bytes "abc")
pieces   = sha256.finish (sha256.add (sha256.add sha256.start (bytes "a")) (bytes "bc"))
answer   = hmac sha256.method (bytes "key") (bytes "content")
```

`method` is the hash as a value, for everything that works over any hash. `add_secret` and `finish_secret` do the same with secret bytes. SHAKE and BLAKE3 also take the size of the answer, and a CRC, xxHash or SipHash gives a number.

## Languages inside Heron

`html`, `json`, `layout`, `sql` and `regex` are readers of guest languages. What stands between `⟦` and `⟧` is read while the program is compiled, and a mistake in it is an ordinary error that points into it. The result is data, never a text that is put together:

- In `html`, a hole that holds `Text` is always escaped, and a hole that holds `Html` is an element. `Html` is given without its tags, so only `html⟦ … ⟧` can make raw markup.
- In `sql`, a hole is a parameter such as `$1`, so a value can never become part of a statement. `Query` is given without its tags too, so a query cannot be put together from text. A hole that holds a `Query` puts that query there and renumbers its parameters. `in ⟨ids⟩` takes a list.
- In `json`, a hole is a whole value.
- In `regex`, a pattern that is wrong is found before the program runs. Matching never goes back, so the time grows in proportion to the text and there is no pattern that hangs a server.

A page can be a file of its own, with the types of its holes in it:

```html
<h1>⟨title : Text⟩</h1>
<ul>⟨names : List Text ↦ map names guest_row⟩</ul>
```

`use html "page.html" as page` makes that the function `page : Text × List Text → Html`. The program in `examples/guests` uses all of this in one small server:

```
routed : Text × Request → Response
  "/", _           ↦ html_response 200 (page "Guests" names)
  "/api", request  ↦ json_response 200 json⟦{"asked": ⟨request.path⟩, "guests": ⟨map names (name ↦ Str name)⟩}⟧
  "/sql", request  ↦ text_response 200 (shown (guests_named (header request.query "name") [1, 2]))
  _, _             ↦ not_found

guests_named : Maybe Text × List ℤ → Query
  name, ids ↦ sql⟦select id, name from guests where ⟨by_name name⟩ and id in ⟨ids⟩ limit ⟨10⟩⟧
```

A reader is an ordinary function, so a program can have its own. `grammar.md` says how one works.

## Binary formats

A layout says once how a value stands in bytes. The compiler turns it into an ordinary function that writes and one that reads, so both always agree, and nothing is interpreted while the program runs:

```
use std/format/layout

Message = Hello {version : 0‥0xffff, names : List Text} ⊎ Data {content : Array Byte} ⊎ Bye

message : Layout Message = layout⟦u8 in u24
  1 = Hello
    version : u16
    names   : list (text in u8) in u16
  2 = Data
    content : bytes
  3 = Bye
⟧
```

`pack x message` gives the bytes and `unpack b message` the value. `unpack_from b at message` also gives the place after it. They fail with `TooShort n` when at least `n` more bytes have to arrive first, and with `BadBytes at why` when more bytes would not help.

A layout is a tag with its fields, or a number form and one case for each tag. `name = Tag` is the case for every other number. `pack` refuses a number there that belongs to another case, because it would be read back as that one. The fields stand in the order of the bytes, on lines of their own or with commas between them:

| Form | Holds |
| --- | --- |
| `u4`, `u16`, `u24 little` | A whole number from 0 up, of any number of bits. The first bit is the highest, and bytes are big-endian unless `little` follows |
| `i8`, `i32 little` | A whole number that can be negative |
| `w8`, `w16`, `w32`, `w64` | A number modulo 2^n, such as `ℤ mod 2^32` |
| `f32`, `f64` | A float |
| `bit` | A `Bool` |
| `bytes 4`, `bytes (words * 4 - 20)` | An `Array Byte` of that size. A size can use the numbers before it |
| `bytes in u16` | An `Array Byte` after its size |
| `bytes` | Every byte that is left |
| `text`, `text 8`, `text in u8`, `text to 0` | A `Text` in UTF-8, by the same rules, or up to a zero byte |
| `list u16`, `list u16 3`, `list u16 in u24`, `list u16 of u8` | A `List`, up to the end, of 3 items, in a space of so many bytes, or after the number of items |
| `varint`, `quic_int` | A whole number in the variable sizes of LEB128 or of QUIC |
| `⟨other⟩`, `⟨other⟩ in u16`, `⟨other⟩ (kind, size)` | Another layout, in a space of its own, or chosen by the numbers before it |
| `_ : u3 = 0`, `_ : "PNG"`, `_ : pad 4` | What always stands there, and zeros up to a multiple of 4 |

A field has to hold exactly what its form can. `n : u16` for a field of type `Byte` is an error, because the bytes can say 300. A layout that holds itself is a function, and stands in its own hole as `⟨later tree⟩`.

## What is missing

- `sql` checks the form of a statement, not whether its tables and columns exist.
- `protocol/http` does not use `tls/connection` yet, so it fetches only `http://`.
- `protocol/http` wants an IP address or `localhost`; looking a name up is `protocol/dns` in the hands of the program.
- JSON keeps a number that is not whole as the text it was written as.
