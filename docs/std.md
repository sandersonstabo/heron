# The standard library

The library is written in Heron and lives inside the compiler, so there is nothing to install and no version to choose. `use std/format/json` brings in everything the module gives, `use std/format/json (read_json)` only the names listed, and `use std/text/text as t` puts them behind a name, as in `t.split`.

Use `heron show decode` to find modules that give a name in your project, its packages and the standard library. `heron show std/format/csv` lists the public declarations. Give a second name for the signature and the order of named arguments. For instance, `heron show std/text/text split` shows `split input separator`. After `heron add sqlite`, try `heron show sqlite` and `heron show sqlite execute_many`. `heron show prelude` lists the declarations available in every program. A group such as `heron show std/protocol/http Client` also lists every port it includes, down to the individual operations.

Name searches start at the nearest folder with a regular `main.heron` or `heron.packages`, up to the root of the Git checkout. Outside a project they look only in the current folder and the standard library. They skip unreadable files and folders, symbolic links and special files.

When a tag clashes with another name, use `use std/language/code (type Code)` to import the type alone. You can then name a different tag `Local` in the same file.

A program contains only the functions it reaches. The prelude, with lists, text, files, processes and connections, needs no `use`. The library asks for the outside through ports like any other code, so a signature shows what it can touch.

Use the library’s port groups to name those effects. With `use std/protocol/http as http`, a client that fetches a document needs `http.Client`. To serve requests with `http.serve "127.0.0.1" 8080 given http.respond = route`, list `needs listen, http.Server` and the ports of `route`.

For a server with a connection limit and a shutdown deadline, give `http.start_server` a listener, the maximum number of clients and a request read timeout in milliseconds. It returns a `ServerHandle` while the server runs. As with `http.serve`, clients can make more requests on the same connection. An idle connection still counts against the limit. When full, the server replies with 503 and closes without waiting for a request.

```heron
server ← (http.start_server door 128 5000 given http.respond = route)
_ ← signal @ next_signal
drained ← http.stop_server server 30000
```

Start and stop the server from its owning script. Starting needs `http.Server`, `sleep` and the route’s ports. Stopping needs `http.stop_listening` and `steady_time`. It shuts down the listener, closes idle connections and stops reading incomplete heads. Once the head has arrived, the handler can finish reading the body and sending its response before the connection closes. The result is `True` when all connections have closed or `False` when time ran out and the remaining handlers were stopped. Give it zero milliseconds to stop immediately. See [links](../examples/links/main.heron) for the full signal handling.

| Group | What it allows |
|---|---|
| `protocol/http.Server` | Accepting connections, reading requests with a deadline, sending replies and closing connections |
| `protocol/http.Client` | Reading resolver settings, looking up names and using a plain or secure stream |
| `database/postgres.Postgres` | Connecting over Unix sockets or TCP, sending and receiving, using randomness and TLS, and closing connections |
| `system/process.Processes` | Starting and waiting for a child, reading and writing its pipes and closing them |
| `system/names.Lookup` | DNS over UDP and TCP, including time limits and random IDs |
| `system/stream.StreamIo` | Sending bytes and receiving with a deadline |
| `system/stream.SecureStream` | Stream I/O, the wall clock, secret randomness, environment variables and certificate files |

## Starting a program

Use `map`, `keep`, `fold`, `reverse` and `join` directly. Import `sorted` and `sorted_by` from `std/data/list`. A type annotation on a decoding function tells `shape` which record to build.

| Run from the repository | Input and result |
|---|---|
| [`heron run examples/index.heron examples`](../examples/index.heron) | List regular files in name order with byte counts and SHA-256 hashes as JSON. `folder_entries` includes hidden names and distinguishes directories and links. The prelude port `folder` skips hidden names and puts a slash after directory names. |
| [`heron run examples/client.heron http://127.0.0.1:8080/notes`](../examples/client.heron) | Fetch the notes served by the PostgreSQL example. Check the status before decoding the body as a list. |
| [`heron run examples/chat.heron`](../examples/chat.heron) | Send `{"author":"Bo","text":"Hi"}` to `POST /messages` on 127.0.0.1 port 8081. `GET /messages` reads the history held by one running machine. |
| [`heron run examples/config.heron server.toml`](../examples/config.heron) | Check `workers` and the `host` and `port` fields in the `[server]` table. Integer ranges in the type reject invalid settings. |
| [`heron run examples/report.heron sales.csv`](../examples/report.heron) | Read `region,quantity,cents` columns and write one CSV row per region with total units and revenue in cents. |

When a script reports errors as text, use `decode_at` from `std/format/toml`, `std/format/yaml`, `std/format/csv` or `std/format/json`. Give the file name or a label such as `"response"`. A syntax error points into the source. A value of the wrong type gives the path to the field and the expected type.

```heron
use std/format/toml (decode_at)

Settings = Settings {workers : 1‥}

checked : Text × Text → Settings ✗ Text
  path, source ↦ decode_at path source shape
```

Use `decode` to handle the failures separately. `explain_misfit` from `std/format/plain` explains an `Unfit`. For syntax errors, use `explain_text` from `std/format/scan` for TOML, YAML and CSV, or `explain_json` for JSON.

### Options and flags

Compiler options can follow the input, as in
`heron test examples/usage --profile=release`. With `heron run` and `heron dev`,
every word after the file belongs to your program. For instance,
`heron run examples/usage/main.heron --depth 1` passes `--depth` and `1`.

Give `checked_arguments` the words, flag names and names that take a value.
Write `--output FILE` or `--output=FILE`. Use the second form for a value
starting with a dash. A lone `-` is a value. After `--`, every word is a path
or other positional argument.

```heron
use std/system/arguments

Settings = Settings {input : Text, output : Maybe Text, quiet : Bool}

settings_from : List Text → Settings ✗ Text
  words ↦ checked_arguments words ["quiet"] ["output"] ▷ (
      ✗ e ✗ explain_argument e;
      a ↦ a.rest ▷ (
          [input] ↦ Settings input (option a "output") (has_flag a "quiet");
          _ ✗ "usage: program [--quiet] [--output=FILE] INPUT"))
```

Handle `MissingValue`, `UnknownOption`, `DuplicateOption` and `UnexpectedValue`
separately or print the message from `explain_argument`. For a reader that
accepts repeated and undeclared options, use `arguments_from words ["output"]`.
`unknown_names` can check the result afterwards.

Use `declared_arguments words specs` for aliases, clusters and repeats.
An `Option` gives the long name without dashes, an optional short character,
`Switch` or `Valued`, and `Once` or `Repeated`. With these declarations,

```heron
use std/system/arguments

specs = [
    Option "quiet" (Some 'q') Switch Once,
    Option "glob" (Some 'g') Valued Repeated]

read_options : List Text → Arguments ✗ ArgumentError
  words ↦ declared_arguments words specs
```

`-qg*.c --glob=*.h` gives the flag `quiet` and the two `glob` values in
order. A valued short option takes the rest of its cluster or the next
word. `-q --quiet` repeats the same option and gives `DuplicateOption`.
As with `checked_arguments`, a separate value starting with a dash must
be attached instead. A lone `-` is allowed.

## Packages

These five packages have their own versions. Use the module names below with
`use`. The examples stay in the checkout.

| Package | Status | Modules |
|---|---|---|
| `fonts` | Font reading and rasterization, separately versioned | `curves`, `fonts`, `outlines`, `raster` |
| `paint` | Drawing and typography, separately versioned | `atlas`, `cursor`, `lettering`, `paint`, `paragraph`, `proof`, `stamps`, `viewer` |
| `sqlite` | Embedded database, separately versioned | `sqlite` |
| `vulkan` | Rendering and shaders, separately versioned | `drawing`, `scene`, `screen`, `shader` |
| `wayland` | Windows and input, separately versioned | `events`, `picture`, `window` |

## Modules

The following paths start with `std/`. See the [naming rules](contributing.md) when adding a module.

| Module | What it is for |
|---|---|
| `algorithm/components` | Connected and strongly connected parts, bridges, cut points, and groups that grow together |
| `algorithm/edit_distance` | Edit distances with your own costs, the longest common part, and the fewest edits (Myers) |
| `algorithm/flow` | The largest flow, the smallest cut, and the cheapest flow of an amount |
| `algorithm/geometry` | Points with whole coordinates and answers without rounding: hulls, crossings, inside or outside, closest and farthest pairs, and simpler lines |
| `algorithm/matching` | The most pairs between two sides or in any graph, the cheapest assignment, and stable pairs. Tables with rows of different lengths and wishes that leave somebody out are refused |
| `algorithm/search` | Places in a sorted array, and the first or last number for which something holds |
| `algorithm/select` | The nth smallest, the smallest or largest few and the median, without sorting everything |
| `algorithm/shortest_path` | The cheapest ways: Dijkstra, Bellman-Ford with negative costs, A* over a graph or over states of your own, and between all pairs |
| `algorithm/sort` | `merge_sorted` keeps equal items in their order, `radix_sorted` sorts by a key of 64 bits, `order_of` gives the places instead of the items |
| `algorithm/spanning_tree` | The cheapest and the dearest tree that joins all points |
| `algorithm/string_search` | One pattern (KMP) or many at once (Aho-Corasick) in any array, borders and Z sizes |
| `algorithm/suffix_array` | Every ending of an array in order, what neighbours share, where a pattern stands and the longest repeat. `suffix_array` gives `Suffixes`, which keep the array and the `places` of its endings together |
| `algorithm/topological` | An order, or layers, for things that wait for each other, or the circle that stops it |
| `check/bench` | How long a piece of work takes, measured until it is certain, and how the time grows with the size of the input |
| `compress/brotli` | Brotli: `pack` and `unpack`, `pack_with` for the effort from 0 to 9, and `unpack_up_to` with a largest size |
| `compress/common_words` | The 13,504 words Brotli has built in, and the 121 ways to change them |
| `compress/deflate`, `compress/gzip`, `compress/zlib` | `pack` and `unpack`, `pack_with` for the effort from 0 to 9, and `unpack_from` for content inside other content, with a largest size. `pack_part` and `unpack_part` of `deflate` do one part of a longer stream. `unpacking` and `next_piece` of `deflate` and `gzip` give the content about a megabyte at a time, for content too large to hold, and `unread` shrinks with every piece |
| `compress/lz4`, `compress/snappy` | The framed forms with `pack` and `unpack`, and single blocks. `pack_block` fails with `TooLarge` above 2³¹ − 1 bytes. Use the framed writer for larger inputs |
| `compress/huffman`, `compress/bits`, `compress/output` | What a compressor of your own needs: Huffman codes, bits in a row that are read or written into output that grows, and the failures of unpacking |
| `compress/zstd` | Zstandard: `pack` and `unpack`, `pack_with` for the effort from 0 to 9, and `unpack_up_to` with a largest size. Inputs of 2³¹ bytes or more use raw blocks in one frame |
| `crypto/aes` | The cipher by itself without tables, and counter mode |
| `crypto/aes_gcm` | `sealed` and `opened` with a key of 16, 24 or 32 bytes |
| `crypto/argon2`, `crypto/scrypt` | Keys from passwords that also cost memory, with the cost as an argument |
| `crypto/bcrypt` | Password hashes as `$2b$` text, and the keys OpenSSH locks its files with |
| `crypto/chacha20`, `crypto/poly1305` | The two parts by themselves, for protocols that ask for them. Keys, nonces and tags are arrays of their exact size |
| `crypto/chacha20_poly1305` | `sealed` and `opened` with a nonce of 12 bytes, `sealed_long` and `opened_long` with one of 24 bytes that may be picked at random |
| `crypto/ed25519` | `public_key`, `sign` and `verify` |
| `crypto/field25519`, `crypto/montgomery` | What a curve of your own needs: numbers modulo 2^255 - 19, and modulo any odd number, in the same steps for every value. A `Residue` remembers its modulus, and `plus` and `times` refuse two that do not belong together |
| `crypto/hmac`, `crypto/hkdf`, `crypto/pbkdf2` | Keys from keys and passwords, over any hash |
| `crypto/jose` | Signed tokens: `token` and `claims_in` for JWT, `signed` and `opened` for any content, and JWK keys with their thumbprints. The caller says which algorithms are allowed |
| `crypto/ml_dsa` | Signatures that also withstand quantum computers: `keys` from a seed, `sign` and `verify` with a context, in the sizes 44, 65 and 87 |
| `crypto/ml_kem` | A shared secret that also withstands quantum computers: `keys` from a seed, `wrapped` for the other side and `unwrapped`, in the sizes 512, 768 and 1024 |
| `crypto/p256`, `crypto/p384` | `public_key`, `shared`, `sign` with a nonce made from the key and content, `sign_with` that mixes in random bytes, `verify`, `point_from` for a point that may be compressed, and signatures to and from DER |
| `crypto/processor` | Whether the processor has instructions for AES and SHA-256. `crypto/aes`, `crypto/aes_gcm` and `hash/sha256` use them by themselves, and otherwise take the same steps in software |
| `crypto/refused` | Why a key, nonce, seal, point or signature was not taken |
| `crypto/rsa` | Signatures in the PKCS#1 v1.5 and PSS forms, and `sealed_oaep` and `opened_oaep`, with keys from 1,024 to 16,384 bits. `bit_count`, `modulus_bytes` and `exponent_bytes` tell about a key |
| `crypto/scram` | SCRAM for both sides: proving a password without sending it, over any hash; the password is prepared with SASLprep, and used as it is when that refuses it |
| `crypto/secret` | Comparing, choosing and looking up with secret numbers, in the same steps for every value |
| `crypto/signing` | One type for the keys and one for the schemes of RSA, ECDSA, Ed25519 and ML-DSA, with `sign`, `verify` and `public_of` |
| `crypto/weierstrass` | The curves below them, for any curve of the same shape. `curve` refuses numbers that do not make a sound curve |
| `crypto/x25519` | `public_key`, and `shared` for the secret two keys agree on |
| `crypto/x509` | Certificates and PEM: `certificate` reads one, `trusted` finds a path to a root and checks times, host, purpose and limits on names, and `private_key_from` and `public_key_from` read keys |
| `data/array` | Arrays from lists and functions, `mapped`, `folded`, `kept`, `sorted`, `windows`, `chunks` and the rest. `exchanged` fails with `Outside` for a place that is not in the array |
| `data/arriving` | Bytes that come in pieces, put together once enough are there |
| `data/bits` | Counting, finding, turning around, spreading and gathering the bits of a number, and Gray codes |
| `data/bitset` | A set of small whole numbers, one bit each, with counts and the next member |
| `data/blocks` | Reading, writing and rearranging [64 bytes at a time](#byte-blocks) |
| `data/bloom` | A Bloom filter: "certainly not" or "probably", in about 10 bits for each value |
| `data/bytes` | Finding, joining and comparing bytes, and bytes as text or as a number: `big_number` and `little_number` read all the bytes they are given. `big_exact` and `little_exact` write a number into a size and fail with `DoesNotFit` when it needs more, where `big_bytes` and `little_bytes` keep only its lowest bytes |
| `data/deque` | A queue that takes and gives at both ends |
| `data/graph` | Points and edges with costs in packed arrays: the ways from a point, the steps to every other, and what can be reached. `graph_from` fails with `NoPoint` when an edge names a point that is not there |
| `data/heap` | The smallest first: `put`, `first`, `rest`, and two heaps `united` |
| `data/interval` | Ranges with a value each, found by a place inside them or by what they touch |
| `data/largest` | [Keep the best entries as they arrive](#largest-entries) |
| `data/list` | Sorting, grouping, searching, cutting and joining lists |
| `data/map` | A map from any keys that can be compared to values, with its entries in order, the nth entry and the nearest one `above` or `below` a key |
| `data/ranges` | Whole numbers kept as ranges, for what has arrived out of many |
| `data/ring` | The newest so many items |
| `data/rope` | Long text that is cut, joined and changed in the middle, by character or by line |
| `data/set` | A set of any values that can be compared, in order, with the nth and the nearest |
| `data/table` | A table from text to values. `entries` gives them in no useful order |
| `data/trie` | Keys that are lists: everything that starts alike, and the longest key at the start of a list |
| `data/words` | Numbers of 2, 4 and 8 bytes at any place in an array, in either byte order, and runs of bytes copied or repeated. A place that is not all inside the array gives `✗ OutsideBytes` |
| `database/field` | `FieldError` for PostgreSQL and SQLite, and `explain_field` |
| `database/pg` | Check queries against a project schema and build typed plans |
| `database/postgres` | Connect, execute plans and manage transactions and pools |
| `database/sqlite` | Check SQLite queries against a project schema and decode typed rows |
| `database/binary` | PostgreSQL parameter and row codecs |
| `encoding/base64` | Bytes to Base64 and back, also the form for URLs |
| `encoding/hex`, `encoding/base32`, `encoding/base58` | Bytes to text and back |
| `encoding/percent`, `encoding/punycode`, `encoding/utf16` | Text in addresses and forms, in domain names, and in two-byte units |
| `encoding/quoted_printable` | Quoted-printable text, strict or forgiving |
| `encoding/varint` | LEB128 numbers of any size, with and without a sign, and zigzag |
| `format/arrow` | Apache Arrow: `read` for files and streams with a largest size, `batches` for the parts one by one, `write_file` and `write_stream`, packed with LZ4 or Zstandard and with dictionaries |
| `format/asn1` | ASN.1 as in certificates and keys: `read_der`, `read_ber` and `der_bytes`, `as_kind` for values with tags of their own, `moment_in` for times and `has_bit` for flags |
| `format/avro` | Avro: `decode` and `encode` by a schema, `value_as` to read what another schema wrote, and files with `open_avro`, `next_rows` and `avro_bytes`, plain or packed |
| `format/avro/schema` | `avro_schema` reads a schema, `canonical_text` and `fingerprint` tell two apart |
| `format/binary` | What a reader of a binary format of your own needs: numbers in either byte order, pieces and texts, all checked against the end |
| `format/cbor` | CBOR (RFC 8949): `decode` and `encode` for a type of your own, `read_cbor` and `cbor_bytes` for a tree, `ordered_cbor_bytes` for signing, and `token_at` for reading piece by piece |
| `format/columns` | The table that `format/arrow` and `format/parquet` share: fields with their kinds, cells with gaps, rows inside rows, and `cut`, `picked` and `together` |
| `format/csv` | Tables: `decode` and `encode` for a list of records with a first line of names, `read_csv` and `csv_text` for rows of text, other separators, and `row_at` for one row at a time |
| `format/elf` | `read` gives the segments, sections, symbols and relocations of a program or library in either width and byte order, and `write` puts them back. `object_file` and `executable` make new ones |
| `format/flac` | `decode` for samples of up to 32 bits, `encode` and `encode_with` names and values, and `tags` |
| `format/flatbuffers` | Reading the parts of a FlatBuffers table, and writing one |
| `format/gif` | `decode` for the first picture and `decode_all` for an animation, `encode` and `encode_all` up to 65,535 pixels wide and high. More than 256 colours are brought down to the nearest 256 |
| `format/ini` | Settings in sections: `decode` and `encode`, `read_ini` and `ini_text`, and `value_in` |
| `format/jpeg` | `decode` for baseline and stepwise pictures, and up to 65,535 pixels wide and high `encode`, and `encode_with` for the quality from 1 to 100 and halved colours |
| `format/json` | `decode` to a type of your own and `encode` from one, reading and writing without a type, `json⟦ … ⟧` and questions such as `text_in v "name"` |
| `format/layout` | `layout⟦ … ⟧` describes a binary format once, and `pack` and `unpack` write and read it |
| `format/messagepack` | MessagePack, with the same functions, and times |
| `format/mime` | Mail as headers and parts, read and written: encoded words, addresses, dates, parameters, character sets and transfer encodings |
| `format/multipart` | Form uploads: reading them piece by piece as they arrive, and writing them |
| `format/orientation` | `orientation_of` tells how a camera held a JPEG, PNG or WebP, from 1 to 8. `turned` in `format/scaling` sets it upright |
| `format/parquet` | Apache Parquet: `read` with a largest size, `open`, `group` and `group_columns` for a part of a file, `write`, and `write_with` for the packing, the size of the groups and the way each column is written |
| `format/pdf` | `open` reads the objects of a file, however they are kept, and finds them again when its table is broken. `pages`, `field` and `stream_content` go through them, and `pdf_file` writes objects |
| `format/pdf_draw` | `document` makes pages of words, boxes, lines, pictures and photos with the standard fonts, `text_width` and `broken_lines` fit text |
| `format/pdf_objects` | One PDF object, read and written |
| `format/pdf_text` | `file_text` and `page_text`, and `page_runs` with the place and size of each piece of text |
| `format/pem` | Keys and certificates as text: `read_pem`, `content_of` and `pem_text` |
| `format/picture` | The picture all picture formats read and write, whose pixels always fill it. `picture` and `picture_from` make one, `raster` gives its size and pixels, `with_channels` and `with_eight_bits` change it |
| `format/plain` | The tree between a type of your own and a format: numbers, text, bytes, rows and fields. Every format's `decode` and `encode` go through it. `from_words` reads numbers and answers out of text, for formats that only have text, and `from_members` also takes fields of the same name as a list |
| `format/png` | `decode` with a largest number of pixels, and `encode`. Reads every kind, depth and interlacing, and `chunks` gives the rest of the file |
| `format/protobuf` | Protocol buffers: `schema` reads a `.proto` file, `decode` and `encode` read and write its messages, `message_plain` and `message_bytes` do so without a type, `delimited_at` for many in a row, and `wire_at` without a schema |
| `format/protobuf/schema` | What a `.proto` file says, and `linked` for more than one file |
| `format/scaling` | Pictures in another size: `resized` with smooth curves, `averaged` for a small copy, and `fitted` for the largest size inside a box. `turned` turns and mirrors |
| `format/scan` | What a reader of your own needs: numbers in either byte order, places in a text, and refusals that show the place |
| `format/sound` | The sound all sound formats read and write, with whole or fractional samples, changing their size, and taking channels apart and together |
| `format/sqlite_file` | Reading an SQLite database file without SQLite: `open`, `open_with_log` for a file with its write-ahead log, `schema`, `rows` and `fold_rows` for the rows of a table, `row_at` for one row, and `records` for the content of an index |
| `format/tar` | `unpack` and `pack` for ustar, pax and GNU archives. `take` reads an archive that arrives in parts: it tells of each entry with its size as it is `Opened`, its `Content` as it comes, and when it is `Closed`. `ended` refuses an archive that stops in the middle |
| `format/thrift` | Values in the compact form of Apache Thrift, read and written |
| `format/toml` | TOML 1.1: `decode` and `encode`, `read_toml` and `toml_text` for a tree with days and times in it |
| `format/wasm` | WebAssembly modules: `read` and `write` with types, imports, functions as lists of instructions, tables, memories, globals, tags, elements, data and custom sections, and the names of functions |
| `format/wav` | `decode` for whole and fractional samples, both byte orders, the A and mu laws and RF64, and `encode` |
| `format/webp` | `size_of`, `decode` for lossless and lossy pictures and `decode_all` for an animation, `encode` and `encode_all` without loss up to 16,384 pixels wide and high, `encode_with` with loss for the quality from 0 to 100, which keeps clearness exactly, and `chunks` for the rest of the file |
| `format/xml` | XML 1.0: `decode` and `encode`, `read_xml` and `xml_text` for a tree, `child`, `children`, `attribute` and `text_inside`, and `with_namespaces`. Other files are never read |
| `format/xml/document` | The `Doctype` of an XML document |
| `format/xml/tokens` | XML piece by piece, for texts too large for a tree |
| `format/yaml` | YAML 1.2: `decode`, `decode_at` and `encode`, `read_yaml` and `yaml_text` for a tree, `read_documents` for more than one, and `merged` for `<<` |
| `format/yaml/nodes` | YAML as it is written, with styles, names and tags, for tools |
| `format/zip` | `members` lists the files, `content` unpacks one up to a largest size, and `pack` writes an archive with stored, DEFLATE or Zstandard files. Reads and writes zip64 |
| `hash/blake2b`, `hash/blake2s`, `hash/blake3` | BLAKE2 with a key, a salt and a size of your own, and BLAKE3 with keys, derived keys and any size |
| `hash/blocks` | What a hash of your own needs: `feeding` and `feed` give pieces of any size to a step that takes whole blocks, `closed_big` and `closed_little` add the end and the length, and `hash_of` makes a hash that HMAC, HKDF and PBKDF2 can use. For variable-length output, `hash_from` takes a `Method` with a block of at least 64 bytes. It takes the first `size` bytes of the result and pads short results on the right with zero bytes |
| `hash/crc16`, `hash/crc32`, `hash/crc32c`, `hash/crc64`, `hash/crc`, `hash/adler32` | Checksums. `hash/crc` makes the table for any other polynomial |
| `hash/sha256`, `hash/sha512`, `hash/sha224`, `hash/sha384`, `hash/sha512_256`, `hash/sha1`, `hash/md5` | The SHA-2 family, and SHA-1 and MD5 for formats that still ask for them |
| `hash/sha3_224`, `hash/sha3_256`, `hash/sha3_384`, `hash/sha3_512`, `hash/shake128`, `hash/shake256`, `hash/keccak` | SHA-3, hashes of any size, and the sponge below them |
| `hash/xxh32`, `hash/xxh64`, `hash/siphash` | Fast hashes for tables, SipHash with a secret key |
| `http/cache` | Which answers may be kept, how old they are, when to ask again, and what a new answer changes |
| `http/cookie` | Reading and writing cookies, which ones a client keeps, and where it sends them |
| `http/fields` | Requests and answers as the fields HTTP/2 and HTTP/3 send, with their rules |
| `http/h1` | HTTP/1.0 and 1.1 as a state machine for both sides: bytes in, heads, content and trailers out |
| `http/h2` | HTTP/2 as a state machine for both sides: many streams, room for content in both directions, trailers, promises and resets |
| `http/h3` | HTTP/3 for both sides as a state machine over streams: requests, answers, trailers, pushes, messages and shutting down. `hear` and `carry` tie it to `quic/connection` |
| `http/message` | What every version of HTTP shares: requests, responses, fields, media types, preferences, ranges, tags and dates |
| `id/snowflake` | 64-bit ids. Give one writer exclusive use of a machine number and keep the layout fixed. Use `maker layout machine None` only for a new machine. Durably reserve each id from `Made` **before** sharing it, then use the returned maker. Restart with `maker layout machine (Some last)` using the highest reserved id, even after a crash. If the record is lost, retire the machine number. An invalid machine gives `NoMachine`, a mismatched id gives `WrongMachine`, and `TooEarly` tells you when to retry after a clock rollback or an exhausted sequence |
| `id/ulid` | ULIDs, also in strict order within a millisecond. A time that does not fit fails with `UlidTime` |
| `id/uuid` | UUIDs from chance (4), from names (3 and 5), from the time and in order (7) and of your own (8), and the time inside one. A time that does not fit fails with `UuidTime` |
| `language/c` | **Unstable.** Bind [reviewed C packages](native.md) to ports with `c⟦…⟧`, `Handle`, `NativeError` and `Refused` |
| `language/code` | What a reader gives when it writes code instead of data, as `layout` does |
| `language/css` | CSS: `read_css` and `css_text` for a tree of rules, `read_contents` for a `style` attribute, `css_values` for a value, `token_at` for tokens one by one, and `nth` and `character_ranges` for the two notations that need care |
| `language/entities` | `named_character` for the names in `&name;` |
| `language/graphql` | GraphQL: `read_graphql` and `graphql_text` for documents of either kind, requests and schemas, with the place of every part for messages of your own, and `value_plain` for a value with its variables filled in |
| `language/guest` | Helpers for writing a reader and a layout for a language of your own |
| `language/lines` | `lines_of` breaks nested text into lines of at most a given width, for the layout of a guest language |
| `language/html` | `html⟦ … ⟧` and pages from files |
| `language/html/encoding` | `html_text_of` reads bytes with an optional HTTP Content-Type |
| `language/html/tokens` | `tokens` for text, `tokenizer` for a stream of pieces, `attribute` for a start tag |
| `language/html/tree` | `read_html` for documents, `read_fragment` for an element’s contents, `html_of` to write a tree |
| `language/markdown/html` | `markdown_html`, and `safe_markdown_html` for text from others, which leaves out raw HTML and links that run code |
| `language/markdown/text` | `markdown_text` writes the tree as Markdown again |
| `language/markdown/tree` | Markdown as a tree: `read_markdown` with GitHub's tables, strikethrough, task lists and bare links, `read_commonmark` without them, and `plain_words` |
| `language/sql` | `sql⟦ … ⟧` for PostgreSQL, with every value kept apart from the text |
| `number/decimal` | [Exact decimals](#exact-decimals) with seven rounding modes. Compare without expanding the scale. `with_digits` needs a positive precision. `over` fails with `DividedByZero` for a zero divisor |
| `number/elementary` | `exp`, `log`, `sin`, `cos`, `tan`, `pow`, `hypotenuse` and their relatives, rounded to the nearest float |
| `number/exact_matrix` | Matrices of fractions and whole numbers without rounding: determinants, reduced rows, equations, null spaces, characteristic polynomials and the Hermite form. Rows of different lengths and sizes that do not fit fail with `WrongShape` |
| `number/float` | Reading and writing floats in the fewest digits that read back the same, the comparisons IEEE 754 leaves open, the next float up or down, powers of two and exact remainders |
| `number/fourier` | Fourier transforms of any length, over floats and modulo a prime, and exact products of long rows of whole numbers. `real_back` gives `None` when there are too few waves for the size |
| `number/half` | Numbers with 16 bits: `half_bits` and `float_of_half` |
| `number/ieee` | The bits of a float, worked out exactly from whole numbers |
| `number/integer` | Reading numbers, other bases, powers and roots |
| `number/matrix` | Matrices of floats: products, equations, inverses, Cholesky, QR, least squares, eigenvalues and singular values. Sizes that do not fit and equations without one answer fail with `NoAnswer`, and `item`, `row` and `column` give `None` outside the matrix |
| `number/modular` | Inverses, powers and square roots modulo a number, remainders together, primes, factors, orders and logarithms |
| `number/precise` | Whole-number arithmetic with a known error, for π, roots, exponentials, logarithms and angles to as many bits as asked |
| `number/random` | xoshiro256++, PCG and ChaCha20 behind one type, from a seed: whole numbers without bias, floats, nine distributions, shuffles, samples and weighted choices |
| `number/rational` | Fractions in lowest terms: `rational` with a bottom of at least 1, and `fraction` with any, which fails with `DividedByZero` for 0. Continued fractions, and the nearest fraction with a small bottom |
| `number/special` | The error function, the normal distribution, gamma and beta, and the shares of gamma and beta that tests in statistics need |
| `number/statistics` | Sums and means that round once, spread, quantiles, ranks, correlation, a fitted line, running summaries that can be joined, and the shares below a value for five distributions |
| `number/tables` | Constants in two floats each, for the functions above |
| `number/twofold` | A number as the sum of two floats, about 32 digits |
| `protocol/dns` | DNS messages with every common kind of record, names, EDNS, and what a DNSSEC signature covers |
| `protocol/http` | A server with a request deadline (`serving_within` in milliseconds) and raw `Request.content` alongside UTF-8 `body`, and a client for `http://` and `https://`: `fetch` and `ask_for` for text, `ask_bytes` for bytes, `ask_with` for a deadline, body limit, redirect and destination rules and a connection pool |
| `protocol/ip` | Addresses, places with a port, and networks, for IPv4 and IPv6 |
| `protocol/mqtt` | MQTT 3.1.1 and 5: packets, topics, and delivery at each level. Start with `session` for MQTT 3 or `session_for V5` for MQTT 5. MQTT 3 answers unknown packet ids without a reason code. Its `send` returns `None` for an invalid topic, an oversized message or properties. Its writer refuses properties, including wills, with `BadPacket` |
| `protocol/mysql` | MySQL as a state machine: login, also with the password sealed by the server's key (`seal`), queries, prepared statements, and values as text and as bytes |
| `protocol/oauth` | OAuth 2 and OpenID Connect for both sides: asking with PKCE, every grant, tokens, devices, discovery and proofs of a key |
| `protocol/options` | Choices shared across protocols for passwords, stream endings and early data |
| `protocol/postgres` | PostgreSQL: login, simple and prepared queries, copying, notices, and values as text and as bytes |
| `protocol/redis` | Redis: commands, and replies in RESP2 and RESP3 |
| `protocol/smtp` | SMTP for both sides: commands, replies and the content of mail |
| `protocol/sse` | Server-sent events in both directions |
| `protocol/url` | Addresses on the web by RFC 3986: reading, writing, and following one from another |
| `protocol/webauthn` | Passkeys: the options for the browser, and checking new keys and logins |
| `protocol/websocket` | WebSocket for both sides over HTTP/1 and HTTP/2, with compression, and its frames by themselves |
| `quic/header` | Read packet headers to route datagrams to connections |
| `quic/settings` | Transport parameters, their defaults and congestion control |
| `quic/connection` | QUIC 1 and 2 for both sides without sockets or clocks: datagrams and the time go in, and events, datagrams and the next deadline come out. Streams, messages, early content, new keys, and moving to another address. `unsent` tells how many bytes of a stream still wait for room, so a program can stop adding more |
| `ssh/algorithms` | Choose ciphers and message authentication codes for SSH |
| `ssh/connection` | SSH 2 for both sides over any stream: `connect`, `serve`, `read_more`, logging in with keys, passwords and questions, channels with windows, requests, tunnels and new keys. Whom to trust and whom to let in is up to you |
| `ssh/keys` | OpenSSH keys: reading and writing the files, also locked with a password, lines and fingerprints, signing and checking |
| `ssh/sftp` | The messages of SFTP 3 for both sides, as values and as bytes |
| `system/arguments` | The words after a program's name: options, flags and the rest, with [an example](#options-and-flags) |
| `system/clock`, `system/entropy`, `system/environment` | Nanoseconds since 1970, since the computer started and of work; random bytes from the system; the variables a program was started with |
| `system/file` | Read and write at an offset. Handle `FileError` from `write_at`, `sync` and `close_file`. Use `map_file` and `map_at` to view bytes without a copy. `write_executable` follows links and replaces a regular file after writing and closing a temporary file in the same folder. It keeps the old access bits and adds execute permission where reading is allowed, subject to the umask. Other hard links keep their old contents. In a protected folder it may have to write the existing file in place. Use `sync` when you need to wait for storage. `make_folders` makes a folder and every missing one above it, and accepts one that is already there. `disk_entry` opens a byte path and returns an `OpenFile` and a `DiskEntry`. It follows leading links and keeps a final link unless the path ends in a slash. Opening can fail with an errno. `disk_folders` takes the handle and a list of relative byte paths (use `.` for the starting folder). It reads them in parallel in order, refusing links and paths that escape the folder. Close the handle with `close_file`. On Linux both ports need version 5.6 or newer (`openat2`). `OnDisk` gives the raw name, kind, allocated 512-byte blocks, modification time in nanoseconds, device, inode and link count. `Unreadable name errno` with an empty name reports a folder read error. `real_path` follows every link in a path and gives the absolute path of what is really there, which must exist. `working_folder` gives the folder that relative paths start from. `free_space` gives how many bytes the program may still write to the disk a folder is on. `clone_file` makes a new file that shares its bytes with an open one until either changes. It gives `False` and leaves nothing behind when the disk can't do that. The module also has locks, links, modes and facts about paths. |
| `system/interfaces` | `interfaces` lists the addresses of this computer, each with the name of its network interface |
| `system/names` | The addresses of a name, asked as `/etc/resolv.conf` and `/etc/hosts` say, or with settings of your own |
| `system/path` | File paths as text |
| `system/process`, `system/pipe` | With `use std/system/process as process`, a script that calls `process.output_of (process.command words) content` needs `process.Processes`. It feeds input and collects both outputs concurrently. `Same` becomes `Piped` for this call. `Nowhere` discards that stream. A child such as `head -1` may stop reading early. Its output and exit status still come back. Other write errors fail the call. Use `start_process` for inherited streams and `write_pipe` to require an exact write, including an error for a closed reader. A `Command` also says how the child starts. `group = OwnGroup` lets it lead a process group and `GroupOf child` puts it in the group another child leads. `signal_group` reaches everyone in the group a child leads, also processes that child started itself, until `process_ended` has waited for it. `niceness` is added to that of the caller. The child writes the texts in `writes` to existing files itself before the program starts, as in `[("/proc/self/oom_score_adj", "500")]`. If that fails, nothing starts and the failure names the file. A child is asked to end when the script that started it ends, unless `process_ended` has waited for it. On Linux that also happens when the whole program is killed. `outlives = True` lets the child go on in both cases. On Windows, where a child cannot run anything before its program, the caller writes them. A stream can also be something already open: `HandedFile file` or `HandedListener listener`. The child gets its own handle, so the caller can close its copy, and a lock on the file stays held until both have closed it. The started program gets them back with `take_listener` from `system/tcp` and `take_output` from `system/file`. This is how a server hands its port to a newer version without refusing a guest. It works on Linux and Macs. `stay_in_memory` asks Linux to keep the program's own code in memory, also when the system drops files it has cached, so the program stays quick on a busy machine. It fails where the system doesn't allow that, such as above the limit for locked memory. |
| `system/processor` | `cpu_registers` reads twelve little-endian 32-bit words. They hold the vendor (EBX, EDX, ECX), signature, leaf 1 ECX, leaf 7.0 EBX, ECX and EDX, leaf 7.1 EAX and EDX, extended leaf 0x80000001 ECX and the low word of XCR0. Unavailable fields are zero. |
| `system/roots` | The certificates the system trusts |
| `system/signal` | Waiting for signals and sending them |
| `system/stream` | A connection that may be sealed with TLS: `reach` a host by name, `sealed` and `sealed_guest`, then `say`, `hear` and `leave` |
| `system/tcp`, `system/udp`, `system/unix`, `system/socket` | Connections and parcels over IPv4, IPv6, Unix sockets and the named pipes of Windows, with a time to wait. `peer_owner` tells who runs the other end of a Unix socket or pipe |
| `system/terminal` | Keys, sizes, colours and raw input |
| `text/collate` | The order people expect of words, by the Unicode algorithm: sorting, comparing on fewer levels, and keys to store |
| `text/diff` | The fewest changed lines between two texts, as hunks or a unified patch, and patches read, applied and turned back |
| `text/distance` | How far or how alike two words are, and the closest of the known ones for "did you mean" |
| `text/glob` | Patterns for paths: `*`, `?`, `[a-z]`, `{a,b}` and `**`, which also stands for no folder at all |
| `text/graphemes` | Characters and [terminal cells](#terminal-cells) |
| `text/line_breaks` | Where a line may or must break, and text wrapped to a width |
| `text/normalize` | The four normal forms of Unicode, and whether two texts are the same however they are written, with or without case |
| `text/regex` | `regex⟦ … ⟧`, matches with groups, and replacing |
| `text/saslprep` | SASLprep (RFC 4013): the one form of a user name or password, or nothing when it has characters that are not allowed |
| `text/sentences` | The sentences of a text |
| `text/tables/stages` | Pack and look up Unicode properties in stages, also used by paint |
| `text/template` | Mustache templates over JSON values, with partials, other delimiters and parents with blocks |
| `text/text` | Splitting, trimming, padding, replacing and cases |
| `text/unicode` | Category, script, width, number and other properties of a character, and upper, lower, title and folded case of a text, also for Turkic languages |
| `text/words` | `word_pieces` splits the words of a text by the rules of Unicode, with or without what stands between them |
| `time/calendar` | Days as numbers and back, weekdays, ISO weeks, the nth weekday of a month, Easter, and adding months, days and time |
| `time/cron` | Schedules of five fields and the next time they are due, also when the clocks change |
| `time/date` | Moments, dates and ISO 8601 |
| `time/duration` | Exact lengths of time in nanoseconds, written like `1h30m` |
| `time/instant` | Moments that are the same everywhere, in nanoseconds from 1970, rounded down to a step above zero, and the seconds added to the clocks of the world |
| `time/iso8601` | Days, moments, periods and spans read and written by ISO 8601 and RFC 3339 |
| `time/zone` | Time zones from the files of the system or from a rule: the offset at a moment, local times that come twice or never, and the next change |
| `tls/certified` | Usual settings for TLS, judging the other side by X.509 certificates, and your own identity from PEM |
| `tls/config` | TLS identities, key exchange, resumption and negotiated settings |
| `tls/connection` | TLS 1.3 and 1.2 for both sides over any stream: `connect`, `serve`, `read_more`, `send`, `close`, new keys, and keys to `export` |
| `tls/schedule` | TLS cipher suites and the key schedule |

The first line of each file in `src/std` lists what it gives, and the laws in it say what each function does.

## Writing to standard output

Use `content @ write_stdout` from `std/system/terminal` to write an array
of bytes and handle a `FileError`, including a full device or a pipe whose
reader has closed. It leaves standard output open. Use `print_bytes` when
the caller does not need to know whether the output arrived.

## Searching text

`decoded_at buffer offset` in `std/data/bytes` returns a character and the
number of bytes consumed, or `None` outside the buffer. It replaces each
malformed UTF-8 subpart just as `lossy_text` does.

Use `fold_matching_lines buffer needle initial step` in `std/data/bytes`
to scan bytes without turning each line into text. The step receives the
accumulator, line number starting at one and line bytes without LF. The
result pairs the final accumulator with the number of lines scanned.
`count_matching_lines buffer needle` just counts matching lines. An empty
needle selects every line. A needle containing LF selects none. The last
line can end at the end of the buffer. A final LF adds no extra line.

Counted repeats accept bounds through 1000. To prevent nested counts from
exhausting memory, `regex_from` returns `RegexWrong` above 100,000 expanded
steps. Each repeated copy counts, including optional branches and group
markers. A literal pattern made with `literal` needs no such expansion.

`literal t` in `std/text/regex` treats every character as itself. Use
`regex_from t` for a pattern. Apply `ignoring_case` to either for single
character case comparisons. Matches and captures keep the original spelling.
`whole_words` requires that neither neighbour is a word character. This
includes Unicode letters, marks, decimal digits, connector punctuation and
join controls. It can choose a longer alternative if the shorter one ends
inside a word. The existing `\w` and `\b` expressions still use ASCII.

`required_text pattern` gives a literal that every match must contain, or
empty text when no such shortcut is known. Use it to select candidate lines
before decoding them. If decoding can insert replacement characters, skip
the filter when the literal includes one.

`required_any r` returns up to eight alternatives. When that list is
nonempty, every match contains at least one of them. For example,
`one|two` gives `["one", "two"]`.

When checking many separate lines, start with `line_reader r`. Pass it
and the bytes to `next_line` for a Boolean or `count_lines` for a count
of matching LF-separated lines. Both return the reader for the next call
first. Keep it to reuse the transition cache. Each input starts fresh,
including the meaning of `^` and `$`.

For raw bytes, `matches_bytes r buffer` answers yes or no. Use
`count_matches r buffer` to count non-overlapping matches, including
empty matches. Both interpret malformed UTF-8 as `lossy_text` does.

For a pattern that spans reads, start with `cursor r`, pass each block to
`feed cursor block` and call `finished cursor` at end of input. Blocks may
split a character. The cursor retains at most three trailing bytes. A
chunk boundary is neither a word boundary nor an end anchor.

Search caches transitions between ordered sets of instructions. The cache
is local to a search, holds up to 126 states and 512 non-ASCII transitions
and resets without losing the live state. After three consecutive resets
with fewer than four bytes per state, the search continues directly with
the live threads. Forward search chooses the end,
reverse search the earliest compatible start. Only captures need the
original thread matcher inside the span. If repeated searches would scan
long overlapping suffixes, one backward pass records their winning ends.
For a fixed expression this keeps the time linear in input length. That
fallback uses space proportional to the number of possible starts.

## Opening a file below a folder

Use `disk_entry` from `std/system/file` to open the starting folder. Pass
`(root, entry.name) @ open_below` a relative byte path to a regular file.
It opens the file for reading or fails with an error number, which means the same on every system. As with
`disk_folders`, the lookup stays below the handle and refuses symbolic links,
even if a folder changed since the listing. Close both handles with
`close_file`. On Linux this needs version 5.6 or newer.

## Terminal cells

Use `columns` from `std/text/graphemes` on plain text before adding colour.
`clip t (Some n)` fits whole graphemes into `n` cells, reserving one cell for
`…` when the text is too long. A single cell turns `猫` into `…`. Zero cells
give empty text. `clip t None` leaves the text alone. `pad_left t n` and
`pad_right t n` add spaces up to a minimum width and never shorten the text.

## Largest entries

Start with `largest_by n before` from `std/data/largest`. Pass each item to
`offer` and read the current `winners` at any time. This gives the first `n`
items of `sorted_by items before`, keeping earlier arrivals first on ties.
For example, to keep the five highest scores, use
`fold scores (largest_by 5 (a, b ↦ a > b)) offer`. The selection holds at most
two batches of `n` items. You can keep raw records and format only the winners.

## Exact decimals

`Decimal 125 2` is 1.25. The second number counts places after the decimal point.
A negative count shifts the point to the right. Arithmetic keeps the exact
answer unless you ask for rounding. As with whole numbers, a result can be
too large to fit in memory. Use `show_scientific` for compact output.

For a scale supplied by a user, `checked_decimal digits places low high`
returns `Some` with the decimal if the scale is in the inclusive range, or
`None` otherwise. For instance, `checked_decimal 125 2 0 2` accepts 1.25.
Choose the bounds before reading the input.

- `read_decimal` checks both the written exponent and the final scale against
  −6,176 through 6,176. For example, `1.1e-6176` needs 6,177 places and
  gives `NotDecimal`. Typed record decoders such as `json.decode` apply the
  same scale limit to a `Decimal` anywhere in the record and give `Unfit`.
- `from_float` returns an exact decimal with at most 1,074 places for a
  finite double and `None` for infinities and NaNs.
- PostgreSQL accepts 0 through 16,383 places and MySQL accepts 0 through 30.
  SQLite has no decimal storage class. Use `read_decimal` on text to keep
  all the digits.
- Arrow accepts scales from −6,176 through 6,176. Parquet requires a
  nonnegative scale no greater than the precision, up to 76 digits.

## Byte blocks

`use std/data/blocks` brings in five operations on `Byte^64`. Lane zero is the first byte. `loaded src at count` reads up to `count` bytes starting at `at` and fills unused lanes with zeros. `stored dst at count block` writes the first `count` lanes into a unique array, leaving the rest of the array alone. Both stop at the end of the array and accept counts from 0 through 64. A start outside the array reads or writes nothing.

`permuted table indices` picks one byte per lane using the low six bits of the index. `selected low high indices` uses seven bits, with indices 0 through 63 in `low` and 64 through 127 in `high`. `windows data offsets` treats each consecutive group of eight data bytes as a little-endian word. Each lane takes eight bits from its own word, starting at bit `offset mod 64` and wrapping within the word. Bit zero is the least significant bit.

In this lookup, the zero indices left by `loaded` select the first entry of `table`.

```heron
use std/data/blocks (loaded, permuted)

lookup : Byte^64 × Array Byte → Byte^64
  table, indices ↦ permuted table (loaded indices 0 64)
```

### Choosing an algorithm

`block_instructions ()` is a compile-time choice. It is true in a release build when the target supports instructions for all five operations (AVX-512 VBMI on x86-64). It follows `--features`, including when building for another machine. Debug builds and other targets take the plain branch. All five operations work in both branches.

Use the choice only to save work. Both algorithms must give the same answer, including failures and their positions. Keep it out of saved data, iteration order and numerical decisions. Here zero padding lets the same comparison handle a short final group. Both branches stop at the first group or byte that fails.

```heron
use std/data/blocks (block_instructions, loaded)
use std/data/array (every_item)

zeroes : Byte^64 = freeze (array 64 0)

all_zero : Array Byte → Bool
  b  ↦ zero_groups b 0   when block_instructions ()
  b  ↦ every_item b (x ↦ x = 0)

zero_groups : Array Byte × ℕ → Bool
  b, i  ↦ loaded b i 64 = zeroes ∧ zero_groups b (i + 64)   when i + 64 ≤ #b
  b, i  ↦ i = #b ∨ loaded b i 64 = zeroes

law all_zero
  ∀ b. all_zero b = every_item b (x ↦ x = 0)

law zero_groups
  ∀ c : Byte, i : 0‥128. zero_groups (freeze (put_at (array 129 0) i c)) 0 = (c = 0)
```

When your code or one of your packages uses `block_instructions`, `heron test` and `heron fuzz` replay the same cases with each branch selected. If only the standard library uses it, your tests run once per profile. Testing the library’s own sources still exercises both choices. On a machine without the instructions, the block algorithm uses the scalar definitions. Give the two implementations a law comparing their results directly, including short inputs and partial final blocks. Replaying a sample can catch a difference but cannot prove equality for every input.

## Hashes and keys

Every hash has the same shape. `digest` takes all the bytes at once, and `start`, `add` and `finish` take them in pieces of any size:

```
use std/hash/sha256 as sha256
use std/crypto/hmac

whole    = sha256.digest (bytes "abc")
pieces   = sha256.finish (sha256.add (sha256.add sha256.start (bytes "a")) (bytes "bc"))
answer   = hmac sha256.method (bytes "key") (bytes "content")
```

`method` is the hash as a value, for everything that works over any hash. `add_secret` and `finish_secret` do the same with secret bytes. SHAKE and BLAKE3 also take the size of the answer, and a CRC, xxHash or SipHash gives a number. `expand` of `crypto/hkdf` fails with `TooLong` when a hash cannot give that many bytes, and `expand_short` gives up to 255 bytes with every hash.

## Languages inside Heron

`html`, `json`, `layout`, `sql` and `regex` are readers of guest languages. What stands between `⟦` and `⟧` is read while the program is compiled, and a mistake in it is an ordinary error that points into it. The result is data, never a text that is put together:

- In `html`, a hole that holds `Text` is always escaped, and a hole that holds `Html` is an element. `Html` is given without its tags, so a text becomes markup only through `html⟦ … ⟧` or `trusted_html`.
- In `sql`, a hole is a parameter such as `$1`, so a value can never become part of a statement. `Query` is given without its tags too, so a query cannot be put together from text. A hole that holds a `Query` puts that query there and renumbers its parameters. `in ⟨ids⟩` takes a list.
- In `json`, a hole is a whole value.
- In `regex`, a pattern that is wrong is found before the program runs. Matching never goes back, so the time grows in proportion to the text and there is no pattern that hangs a server.

A page can be a file of its own, with the types of its holes in it:

```html
<h1>⟨title : Text⟩</h1>
<ul>⟨names : List Text ↦ map names guest_row⟩</ul>
```

`trusted_html` takes a text that is HTML already and puts it in a page unchanged. Give it only text you made yourself. For Markdown from others use `safe_markdown_html`, which leaves out raw HTML and links that run code.

```heron
use std/language/html
use std/language/markdown/html (safe_markdown_html)
use std/language/markdown/tree (read_markdown)

article : Text × Text → Html
  title, markdown ↦ html⟦<article><h1>⟨title⟩</h1>⟨trusted_html (safe_markdown_html (read_markdown markdown))⟩</article>⟧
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

`heron fmt` lays out the text of these languages too. In `html`, elements nest and no space that shows is added or removed, so what stands in `<pre>`, `<textarea>`, `<style>` and `<script>` is left as it is. In `sql`, keywords are in lower case, and a query that does not fit on one line gets a line for every clause. `checked_query` of `std/database/pg` and `std/database/sqlite` is laid out like `sql`, `json` and `layout` have their usual form, and the lines of a C binding stand below each other. In a `regex` every space counts, so it stays as it was written.

A reader is an ordinary function, so a program can have its own. `grammar.md` says how one works, and how its text is laid out.

## HTTP requests

`url_decoded` and `query_from` follow the permissive WHATWG rule for percent
escapes. An incomplete or invalid escape stays literal. If the resulting bytes
are not UTF-8, `url_decoded` returns its input. Only `query_from` treats a
plus sign as a space before decoding each key and value.

`http.fetch url` gets a text response over HTTP or HTTPS. Like `ask_for` and `ask_bytes`, it uses `http.defaults`. The whole exchange gets 30 seconds, the response body at most 10 MiB. There is no shared pool. Redirects come back as responses. All destinations, including local addresses, are allowed. For user-supplied URLs, set a rule that checks both the URL and the actual address.

`ask_stream` gives the answer as soon as its head has arrived, for event streams and large downloads. `answer_head` gives the status and headers. Each `next_piece answering time` waits up to `time` milliseconds and gives the next bytes, or `None` after the last. `policy.timeout` covers the time until the head, and `policy.most` the whole body. It does not follow redirects or use a pool. End it with `close_answer`.

```heron
policy = http.defaults {
    timeout = 6000,
    most = 524288,
    redirects = 2,
    allowed = (target, place ↦ target.scheme = "https" ∧ place.port = 443 ∧ public place.address)}
reply ← http.ask_with policy "GET" url [("accept", "text/html")] []
```

Supply your own `public` predicate. The client tests each candidate before connecting and tests the peer again before reusing a connection. With a positive redirect allowance it follows 301, 302, 303, 307 and 308, resolving relative locations and dropping caller headers on a change of origin. A redirect can still forward a request body. The byte limit applies to each reply. One deadline in milliseconds covers waiting for a pool slot, name lookup, connection, TLS, headers and body across the chain. `HttpWrong` distinguishes a deadline (408), oversized reply (413), exhausted redirects (310) and denied destination (403) from a received `Answer` with the same status.

`terms` changes the TLS settings of every `https://` connection, such as the client's own certificate, or a `judge` that trusts one server certificate only:

```heron
policy = http.defaults {terms = (usual ↦ usual {identities = [me], judge = pinned})}
```

A connection in a pool keeps the settings it was opened with, so give policies with other terms a pool of their own.

For repeated calls, create `pool ← http.connection_pool 8` once and pass `policy {pool = Some pool}` to each call. This bounds active and idle connections together. A completed persistent response can leave a connection ready for the same origin. The client does not automatically replay a failed request. Call `http.close_pool pool` when the callers are done.

## Reading HTML from outside

Use the reader for a page from the network or a browser bookmark export. It accepts broken markup. The result can still contain scripts, event handlers and unsafe URLs. Keep escaping text and checking links when you build a page from it.

```heron
use std/data/list (flatten)
use std/language/html/tokens
use std/language/html/tree
use std/language/html/encoding

parts = flatten (tokenizer ["<p>A &am", "p; B</p>"])

page : Array Byte × Maybe Text → List Node ✗ EncodingError
  content, header ↦ read_html (html_text_of content header)
```

Here `parts` is `[Start "p" [] False, Chars "A & B", End "p"]`. The last field of a start tag records a self-closing slash. Names are folded to ASCII lowercase. For repeated attributes the first value wins. Text in `title` and `textarea` has character references decoded. Text in `script` and `style` stays literal. The other tokens are `Doctype` (name, public ID, system ID, whether the token allows standards mode), `Comment` and `Instruction`.

`tokens source` reads one text. The machine sends a list per piece and one last list at end of input. Flattening these lists gives the same tokens however you split the text, including inside a reference, a tag or a CRLF. A long run may give several adjacent `Chars` tokens. To drive the reader yourself, start with `reader`, call `feed state piece` for the next state and list, then call `finish state` once. `starting Data` selects the standalone tokenizer without automatic changes for raw text. The [HTML parsing rules](https://html.spec.whatwg.org/multipage/parsing.html) define recovery. The reader emits tokens without a log of parse errors.

Pass the whole Content-Type value to `html_text_of`, or `None`. A byte order mark wins, then the header, then a complete `meta charset` or `meta http-equiv=content-type` declaration in the first 1024 bytes. The default is UTF-8 with replacement for malformed sequences. UTF-16LE and UTF-16BE are available by header or byte order mark. A UTF-16 label in a meta tag means UTF-8. Latin-1 and ASCII labels use Windows-1252. Other labels give `UnsupportedCharset`. Malformed UTF-16 gives `InvalidUtf16`.

### Documents and fragments

`read_html` returns the nodes of a document in order. It reads with scripting disabled. The doctype selects quirks, limited quirks or standards mode. For example, a table can stay inside a paragraph in quirks mode. Missing tags, crossed formatting, text misplaced in tables and transitions between HTML, SVG and MathML follow the [tree construction rules](https://html.spec.whatwg.org/multipage/parsing.html#tree-construction).

Use `read_fragment context source` for the children of an element. Only the context name, namespace and attributes matter. The context stands alone in a standards-mode document. It has no ancestors, so an outer form is unknown. A non-element context defaults to `body`.

```heron
use std/language/html/tree

rows = read_fragment (Element "table" [] []) "<td>A &amp; B"
markup = html_of rows
```

Here `markup` is `<tbody><tr><td>A &amp; B</td></tr></tbody>`. With `Element "textarea" [] []` the same input gives a single text node containing `<td>A & B`.

`Template` holds the template contents. `Foreign` records the namespace and corrected local name. Attributes keep their qualified spelling. For a foreign element, `foreign_attribute "xlink:href"` gives `Some (Xlink, "href")`. Unnamespaced attributes give `None`. An `Order` is a processing instruction. The tree has no live DOM, script execution, shadow roots, patch targets or log of parse errors.

The stack of open elements holds up to 512 frames, including the document elements. At that depth a new element closes the current one first. The list of active formatting elements also keeps at most 512 entries since the last marker. Trees past those limits can differ from an unlimited parse. Use `tokens` for source order.

### Writing HTML

`html_of nodes` writes the nodes themselves. It escapes text and quoted attributes, preserves raw script and style text, skips end tags for void elements and writes only the name of a doctype. It is not a sanitizer.

The [serialization rules](https://html.spec.whatwg.org/multipage/parsing.html#serialising-html-fragments) do not promise a round trip for every tree. For example, the reader drops the first newline after `<pre>`, and a literal `</script>` closes a script. The law beside `html_of` checks whole documents with normalized text in a title, a paragraph and an attribute.

## HTTP bodies

The server calls `http.body_policy` with the request head and empty content before collecting the body or sending 100 Continue. The default is `Buffered 10485760`. To set a limit per route, bind the port alongside `respond`. For example, with `use std/protocol/http` and a handler named `route`, use `((serve host port given respond = route) given body_policy = limits)`.

```heron
limits : Request → Task BodyPolicy
  r ⇒ ! r.path ▷ ("/upload" ↦ InPieces 50000000 []; _ ↦ Buffered 65536)
```

For `InPieces limit initial`, also bind `accept_piece` to a script of type `Request × Array Byte → Task (Array Byte) ✗ Response`. Each call gets the previous state in `request.content` and the next bytes separately. Return the next state, or fail with a response to end the upload. On completion `respond` receives the final state in place of the original bytes. Keep the state small and arrange cleanup for interrupted uploads. Both modes reject an oversized declared length or a piece that crosses the limit with 413 and `Connection: close`.

`request.content` holds the original bytes. Decode with `text_of_bytes request.content`. Choose `lossy_text` only when replacement is intended. `url_decoded` and `query_from` deliberately recover malformed input, following the permissive WHATWG URL rules.

`bytes_response 200 "image/png" image` sends the exact bytes of an `Array Byte`. `typed_json_response 200 notes shape` sends a list of records as JSON, encoded once. Use `json_response` for a `Json` value. The server computes the length in bytes. A `HEAD` request gets the same length as a `GET` and no body. For 1xx, 204, 304 and successful `CONNECT` replies the server omits both the body and the length, following [RFC 9112 §6.3](https://www.rfc-editor.org/rfc/rfc9112.html#section-6.3) and [RFC 9110 §8.6](https://www.rfc-editor.org/rfc/rfc9110.html#section-8.6).

A `Response` carries text or bytes. `body_text`, `fetch` and `ask_for` fail with `BadUtf8` on malformed UTF-8. `lossy_body_text` replaces malformed sequences. `body_bytes` and `ask_bytes` preserve the bytes. Use `response_bytes` for the full response and `std/http/h1.request_bytes` for an HTTP/1 request.

## SQLite

Use `std/database/sqlite` to check a query against a file while compiling. A plan contains SQL, separate argument values and a row decoder. Constructing or testing one needs no database or native package.

```sql
create table notes(id integer primary key, title text not null, body blob) strict;
```

```heron
use std/database/sqlite
use "schema.sql" as schema

reader sqlite = checked_query schema

Note = Note {id : ℤ, title : Text, body : Maybe (Array Byte)}

insert : Text × Maybe (Array Byte) → Plan Note
  title, body ↦ sqlite⟦Note | insert into notes (title, body) values (⟨title⟩, ⟨body⟩) returning id, title, body⟧
```

For a separate query file write `Note | select id, title, body from notes where id > ?1 order by id`. Then `use sqlite "notes.sql" as notes` gives `notes : ℤ → Plan Note`. Parameter numbers start at 1. Reuse and reorder them freely. Use only one of `?1`, `$1` and holes per statement. For a mutation without returned rows, use `Command |` and expect `Plan 𝟙`.

A query can be any `SELECT`, `INSERT`, `REPLACE`, `UPDATE` or `DELETE` of SQLite: `WITH` and `WITH RECURSIVE`, `UNION`, `INTERSECT` and `EXCEPT`, `VALUES`, subqueries, every kind of join, `GROUP BY`, `HAVING`, windows, `CASE`, `CAST`, row values, upserts, `INSERT … SELECT`, `UPDATE … FROM` and `RETURNING`. It knows the built-in functions for text, numbers, dates and JSON, `json_each`, `json_tree` and full-text search with FTS5.

Give each column a name, using `AS` for calculated fields, and name columns instead of writing `*` for a row. Order by a name instead of a position. A decimal literal needs digits on both sides of the point, as in `-1.25`. Quote a name that is also a keyword, such as `"order"`.

A parameter takes its type from what it is compared with or stored in. Values from JSON can have any type, so say which one you expect. `cast(json_extract(body, '$.name') as text)` gives `Maybe Text`, and `cast(?1 as text)` gives a parameter its type. The reader works out where a value can be missing. `coalesce(body, '')` is never missing, and a column is not missing in the rows of a query with `where body is not null`. A parameter tested with `?1 is null` is a `Maybe`.

The schema can have tables, views, FTS5 tables, `ALTER TABLE … ADD COLUMN`, indexes and triggers. Tables can be `IF NOT EXISTS`, `STRICT` and `WITHOUT ROWID`. SQLite checks the remaining constraints when it executes the statement. A single `INTEGER PRIMARY KEY` usually supplies its own value through the rowid. This does not apply to `INT`, an inline `PRIMARY KEY DESC` or a table without rowids. In ordinary tables other primary keys can still be null.

Use ℤ for SQLite integers, F64 for real values, Text for text and `Array Byte` for blobs. Use `Maybe` for nullable results, including the optional side of a join. A non-strict `BOOLEAN` column maps to Bool and accepts 0 or 1. `request plan` exposes SQL, arguments and column names. `decoded plan cells` checks row width, storage classes and nulls using the same five values as `std/format/sqlite_file`. SQLite can store a value of a different type in a non-strict column. A mismatch fails the decoder.

## PostgreSQL

Start with [the notes service](../examples/postgres/main.heron). It uses the PostgreSQL wire protocol directly. The schema and queries are ordinary project files. Checking and building never open a socket.

```heron
use std/database/pg
use "schema.sql" as schema

reader pg = checked_query schema ""

BadgeRow = BadgeRow {id : ℤ, label : Maybe Text}

badges : ℤ → Plan BadgeRow
  minimum ↦ pg⟦BadgeRow | select p.id, b.label from person p left join badge b on b.owner = p.id where p.id >= ⟨minimum⟩ order by p.id⟧
```

A hole binds a value. For a separate file, put the same row name and bar in the file, replace the hole with `$1`, and write `use pg "badges.sql" as badges`. Consecutive parameter numbers give a function in parameter order. Use one style per statement. Add `as name` for calculated fields. For a mutation without returned rows, write `Command |` and expect `Plan 𝟙`.

The reader understands `create table`, aliases, inner, outer and cross joins, projections, boolean and arithmetic expressions, comparisons, grouping by columns, ordering, limits, `count`, `min`, `max`, `avg`, `sum`, `coalesce`, `insert into … (…) values …`, `update`, `delete` and `returning`. PostgreSQL row locks (`FOR UPDATE`, `FOR NO KEY UPDATE`, `FOR SHARE`, `FOR KEY SHARE`, optional `OF` and `NOWAIT` or `SKIP LOCKED`) preserve the projection types. An update or delete can compare a column with a single-column subquery of the same type, as in the [Links queue](../examples/links/queries/claim.sql). A primary key or `not null` proves a required field until an outer join can remove its row. An aggregate over an empty input can give null, except for `count`. Use `Maybe` for nullable fields. SQL integer widths all use ℤ with range checking before binding. Use F64 for float8, Bool for boolean, Text for text and varchar, Array Byte for bytea, Uuid for uuid, Day for date, Instant for timestamptz at whole microseconds, Decimal for finite numeric and Json for jsonb. One-dimensional arrays use `List (Maybe A)`. Name each column explicitly.

### Apply a PostgreSQL migration

Put schema changes in SQL files without a row name or `Command |`. Apply them with your migration tool or run a migration once with `psql -v ON_ERROR_STOP=1 -f migrations/001-tickets.sql` against the intended database. If that file contains the table definitions, use it for checking too.

```heron
use "migrations/001-tickets.sql" as schema

reader pg = checked_query schema ""
```

After later migrations, keep the schema input up to date with the resulting `create table` definitions. The reader checks queries against those definitions offline. Refreshing query descriptions does not migrate your database.

### Refresh a query

For an expression outside this subset, save the numbered query with its row name in a file. Point the tool at a local database already migrated to match the schema file. It reads `PGDATABASE` (default `postgres`) and `PGPASSWORD`. It sends Parse and Describe, never the schema or an Execute. The role needs no permission to create a database.

```sh
PGDATABASE=notes heron run tools/refresh_postgres.heron /run/postgresql/.s.PGSQL.5432 notes schema.sql queries.pg picked.sql
```

Supply one or more query files. A matching entry needs no connection. Each successful refresh is saved before the next file, preserving other entries for the same schema. Entries are keyed by SQL, so older versions can coexist. A schema change invalidates the entire cache. Supply all queries that need descriptions again.

Check in `queries.pg` and add `use "queries.pg" as saved`. Change the binding to `reader pg = checked_query schema saved`. The file identifies the schema and statement text byte for byte after trimming the statement's outer whitespace. Changed SQL or a changed schema needs another refresh. Server descriptions give column names and types, but cannot prove non-nullability. Use `Maybe` for every described field. Apply `converted plan convert` to check each decoded row. Inside `convert`, `required "label" row.label` returns the value or fails with the column name. A failed conversion aborts the transaction. The driver verifies names, order and type numbers before execution and checks the binary portal before decoding. A changed database can still reject a statement, or send a null where the checked schema promised a value.

### Connections and transactions

`std/database/postgres` takes a Config with a UnixSocket path, a Tcp address or a Verified address and certificate hostname, followed by database, user, secret password bytes and a wait in milliseconds for connecting or receiving. Tcp is cleartext. Verified requires TLS, checks the chain and hostname, and uses the system trust store or SSL_CERT_FILE. A password challenge requires SCRAM. `open_database config` checks a single connection. `pool config size` opens connections on demand. Share the pool between scripts. Run `shutdown db` to stop new work and close idle sessions. Borrowers in progress finish and close their own sessions.

```heron
use std/database/postgres

transfer : Plan Account × Plan Account → Transaction (List Account)
  debit, credit ↦ and_then debit ([_] ↦ rows credit; _ ↦ abort "expected one debit")
```

Use `execute db plan` for a single statement and `transaction db work` for a sequence. A transaction is data, so its continuation cannot keep a connection. `finish value` commits and `abort why` rolls back. Match `Server state message detail constraint` for SQLSTATE. A broken socket is discarded. When the connection fails during commit, `CommitUnknown` means the write might have succeeded. Check the outcome before retrying. Stopping a script closes the checked-out socket. If the server has already received COMMIT, stopping the script cannot undo it.

Match `InvalidParameter number why` for a value the client cannot send. The number starts at 1, as in `$1`. For example, PostgreSQL text cannot contain a zero byte. Send binary data as `bytea`. The driver checks the first statement before taking a connection, and rolls back if a later statement has a bad parameter. `InvalidValue why` covers a result the client cannot read.

Apply [the example schema](../examples/postgres/schema.sql) to an empty database and run the service with the socket, database, role and connection count. GET lists notes. POST accepts a JSON object with a nonempty title and returns the inserted row in a JSON array.

```sh
heron run examples/postgres/main.heron /run/postgresql/.s.PGSQL.5432 notes postgres 2
```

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

- `sql` checks the form of a statement, not whether its tables and columns exist. Use `database/pg` or `database/sqlite` to check a query against schema.sql.
- JSON keeps a number that is not whole as the text it was written as. `number/decimal` and `number/rational` read it without loss.
