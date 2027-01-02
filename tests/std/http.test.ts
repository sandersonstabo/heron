import { createHash } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { createServer as create_sealed_server } from "node:https";
import { connect } from "node:net";
import type { TLSSocket } from "node:tls";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { expect, test } from "vitest";
import { build, run_beside, watched, write_files } from "../heron.ts";

const certificate_hex =
  "3082019f30820144a00302010202145269478fd5a863b05108c55ea8f7b9388bbd1799300a06082a8648ce3d04030230173115301306035504030c0c6578616d706c652e746573743020170d3236313232363233323234305a180f32313236313230323233323234305a30173115301306035504030c0c6578616d706c652e746573743059301306072a8648ce3d020106082a8648ce3d030107034200044dba0a9ca48f49bf698e7e6c8e53b12becdc8171424e33e8bb60ce55ed2b2487b9a512317d22a3e7e5702e2175aa783a12f6c43fe8e317254cf283ce32ea8c85a36c306a301d0603551d0e0416041438d83f6187e00566a5ba1f6d1881f7b086d17863301f0603551d2304183016801438d83f6187e00566a5ba1f6d1881f7b086d17863300f0603551d130101ff040530030101ff30170603551d110410300e820c6578616d706c652e74657374300a06082a8648ce3d0403020349003046022100adbcab823625eda3a5ba391d7dfa1a752c66c90f88b3fe676e720c3b4b70bf83022100e35dab54950a5fd7f95663bf83c80656ef4b531fa9289cfb0112b24ccb6380f5";
const certificate = `-----BEGIN CERTIFICATE-----\n${Buffer.from(certificate_hex, "hex").toString("base64")}\n-----END CERTIFICATE-----\n`;
const secret = `-----BEGIN EC PRIVATE KEY-----
MHcCAQEEIA3i7ZLU+kfX1sYK2FrkWKeIu1tzYdHIzVvN19M5DFpJoAoGCCqGSM49
AwEHoUQDQgAETboKnKSPSb9pjn5sjlOxK+zcgXFCTjPou2DOVe0rJIe5pRIxfSKj
5+VwLiF1qng6EvbEP+jjFyVM8oPOMuqMhQ==
-----END EC PRIVATE KEY-----\n`;

const quoted = (text: string): string => text.replaceAll("\n", "\\n");

test("a server answers with pages, JSON and queries that keep values apart from code", async () => {
  const root = write_files({
    "page.html": `<html><body><h1>⟨title : Text⟩</h1><ul>⟨names : List Text ↦ map names row⟩</ul></body></html>`,
    "app.heron": `use std/encoding/hex (to_hex)
use std/language/html
use html "page.html" as page
use std/protocol/http
use std/data/bytes (lossy_text)
use std/protocol/ip
use std/system/tcp
use std/format/json
use std/language/sql
use std/number/integer (whole)

Post = Post {title : Text, size : ℤ}

main : List Text → Task 𝟙 ✗ Text needs listen_at, listening_place, Server, print
  _ ⇒
    door  ← Place loopback_v4 0 @ listen_at ▷ (✗ e ✗ net_explained e)
    place ← door @ listening_place
    ← ((place ▷ (Some p ↦ decimal p.port; None ↦ "?")) ⧺ "\\n") @ print
    ← (((serving_within door 1500 given respond = answered) given body_policy = policy) given accept_piece = accumulated) ▷ (✗ e ✗ net_explained e)

policy : Request → Task BodyPolicy
  r ⇒ ! r.path ▷ ("/tiny" ↦ Buffered 3; "/stream" ↦ InPieces 2000000 []; _ ↦ Buffered 1000000)

accumulated : Request × Array Byte → Task (Array Byte) ✗ Response
  r, part ⇒ ! bytes (decimal ((whole (lossy_text r.content) ▷ (n ↦ n; ✗ _ ↦ 0)) + #part))

answered : Request → Task Response
  request ⇒ ! routed request.path request

routed : Text × Request → Response
  "/", _           ↦ html_response 200 (page "Guests" ["Ada <3", "Bo"])
  "/stream", request ↦ text_response 200 (lossy_text request.content)
  "/bytes", request ↦ text_response 200 (to_hex request.content)
  "/empty", _  ↦ text_response 204 "body"
  "/cached", _ ↦ ByteResponse 304 [("Content-Length", "3")] [0, 128, 255]
  "/raw", request ↦ bytes_response 200 "application/octet-stream" request.content
  "/json", request ↦ typed_json_response 201 [Post (lossy_text request.content) (#request.content)] shape
  "/echo", request  ↦ json_response 200 json⟦{"query": ⟨map request.query (k, v ↦ json⟦[⟨k⟩, ⟨v⟩]⟧)⟩, "body": ⟨lossy_text request.content⟩}⟧
  "/sql", request  ↦ text_response 200 (join [t, decimal (#values)] ";")   where (t, values) = sql_text (named (header request.query "name") [1, 2])
  _, _             ↦ not_found

named : Maybe Text × List ℤ → Query
  name, ids ↦ sql⟦select id from users where ⟨name ▷ (Some n ↦ sql⟦name = ⟨n⟩⟧; None ↦ sql⟦true⟧)⟩ and id in ⟨ids⟩⟧

row : Text → Html
  name ↦ html⟦<li>⟨name⟩</li>⟧
`,
  });
  const port = Number(await watched(build(join(root, "app.heron"), "build"), []).until("\n"));
  const base = `http://127.0.0.1:${port}`;
  const get = (path: string, body?: string) => fetch(base + path, body === undefined ? {} : { method: "POST", body }).then(async (answer) => [answer.status, await answer.text()]);
  expect(await get("/")).toEqual([200, "<!doctype html><html><body><h1>Guests</h1><ul><li>Ada &lt;3</li><li>Bo</li></ul></body></html>"]);
  const long = "é".repeat(40_000);
  expect(await get("/echo?a=1&b=%C3%A9+x", long)).toEqual([200, JSON.stringify({ query: [["a", "1"], ["b", "é x"]], body: long })]);
  expect(await get("/sql?name=x'--")).toEqual([200, "select id from users where (name = $1) and id in ($2, $3);3"]);
  expect((await Promise.all(Array.from({ length: 50 }, () => get("/nope")))).every(([status]) => status === 404)).toBe(true);

  const body = Buffer.from(Array.from({ length: 256 }, (_, n) => n));
  const title = 'NUL \0 é 🦀 "quoted"';
  expect(await get("/json", title)).toEqual([201, JSON.stringify([{ title, size: Buffer.byteLength(title) }])]);
  const raw = await fetch(base + "/raw", { method: "POST", body });
  expect(raw.headers.get("content-type")).toBe("application/octet-stream");
  expect(raw.headers.get("content-length")).toBe("256");
  expect(Buffer.from(await raw.arrayBuffer())).toEqual(body);
  const text = await fetch(base + "/json", { method: "POST", body });
  expect(await text.json()).toEqual([{ title: body.toString(), size: body.length }]);
  const response = "HTTP/1.1 200 OK\r\ncontent-type: application/octet-stream\r\ncontent-length: 256\r\n";
  const request = (method: string, last: boolean) =>
    Buffer.from(`${method} /raw HTTP/1.1\r\nHost: localhost\r\nContent-Length: 256\r\n${last ? "Connection: close\r\n" : ""}\r\n`);
  const pipeline = await exchange(port, [request("HEAD", false), body, request("POST", false), body, request("POST", true), body]);
  expect(pipeline).toBe(response + "\r\n" + response + "\r\n" + body.toString("latin1") + response + "connection: close\r\n\r\n" + body.toString("latin1"));
  for (const method of ["GET", "HEAD"]) {
    const first = (path: string) => Buffer.from(`${method} /${path} HTTP/1.1\r\nHost: localhost\r\n\r\n`);
    const three = await exchange(port, [first("empty"), first("cached"), request("POST", true), body]);
    expect(three).toBe(
      "HTTP/1.1 204 No Content\r\ncontent-type: text/plain; charset=utf-8\r\n\r\nHTTP/1.1 304 Not Modified\r\n\r\n" +
        response + "connection: close\r\n\r\n" + body.toString("latin1"),
    );
  }
  const head = Buffer.from("POST /bytes HTTP/1.1\r\nHost: localhost\r\nContent-Length: 256\r\n\r\n");
  const last = Buffer.from("POST /bytes HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\nTransfer-Encoding: chunked\r\n\r\n2\r\nab\r\n0\r\n\r\n");
  const rejected = /^HTTP\/1.1 413 [^]*connection: close\r\n\r\n/u;
  const oversized = Buffer.from("POST /tiny HTTP/1.1\r\nHost: localhost\r\nContent-Length: 2000000\r\nExpect: 100-continue\r\n\r\n");
  expect(await exchange(port, [oversized])).toMatch(rejected);
  expect(await exchange(port, [oversized, Buffer.alloc(2_000_000)])).toMatch(rejected);
  const pieces = (path: string) => Buffer.from(`POST /${path} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\nTransfer-Encoding: chunked\r\n\r\n2\r\nab\r\n2\r\ncd\r\n0\r\n\r\n`);
  expect(await exchange(port, [pieces("tiny")])).toMatch(rejected);
  expect(await exchange(port, [pieces("stream")])).toMatch(/\r\n\r\n4$/u);
  const upload = await fetch(base + "/stream", { method: "POST", body: Buffer.alloc(1_500_000) });
  expect(await upload.text()).toBe("1500000");
  const stalled = exchange(port, [head, body.subarray(0, 1)]);
  for (const n of [0, 1, 127, 255, 256]) {
    const result = await exchange(port, [head, body.subarray(0, n), body.subarray(n), last]);
    expect(result).toContain("\r\n\r\n" + body.toString("hex") + "HTTP/1.1 200");
    expect(result.endsWith("\r\n\r\n6162")).toBe(true);
  }
  expect(await stalled).toMatch(/^HTTP\/1.1 408/u);
});

const exchange = async (port: number, fragments: readonly Buffer[]) =>
  new Promise<string>((resolve, reject) => {
    const parts: Buffer[] = [];
    const socket = connect(port, "127.0.0.1", () => fragments.forEach((part) => socket.write(part)));
    socket.on("data", (chunk: Buffer) => parts.push(chunk));
    socket.once("error", reject);
    socket.once("end", () => resolve(Buffer.concat(parts).toString("latin1")));
  });

const bounded = `use std/protocol/http
use std/protocol/ip
use std/system/tcp

door : 𝟙 → Task Listener ✗ Text needs listen_at, listening_place, print
  () ⇒
    listener ← Place loopback_v4 0 @ listen_at ▷ (✗ e ✗ net_explained e)
    place ← listener @ listening_place
    ← ((place ▷ (Some p ↦ decimal p.port; None ↦ "?")) ⧺ "\\n") @ print
    ! listener

delayed : Listener × Request → Task Response needs accept, close, print
  _, request when request.path = "/quick" ⇒ ! text_response 200 "quick"
  release, _ ⇒
    ← "handling\\n" @ print
    line ← release @ accept ▷ (x ↦ Some x; ✗ _ ↦ None)
    ← (line ▷ (Some c ↦ c @ close; None ↦ answer ()))
    ! text_response 200 "complete"

announced : Listener → Task 𝟙 needs stop_listening, print
  listener ⇒
    ← listener @ stop_listening
    ← "stopping\\n" @ print

main : List Text → Task 𝟙 ✗ Text needs listen_at, listening_place, Server, stop_listening, sleep, print
  words ⇒
    listener ← door ()
    trigger ← door ()
    release ← door ()
    server ← (start_server listener 2 30000 given respond = (r ↦ delayed release r))
    line ← trigger @ accept ▷ (✗ e ✗ net_explained e)
    ← line @ close
    finished ← (stop_server server (words = [] ▷ (True ↦ 5000; False ↦ 0)) given stop_listening = announced)
    ← (finished ▷ (True ↦ "finished\\n"; False ↦ "expired\\n")) @ print
`;

test.each(["finished", "expired"])("a bounded server stops accepting before the last request has %s", async (result) => {
  const root = write_files({ "server.heron": bounded });
  const server = watched(build(join(root, "server.heron"), "build"), result === "expired" ? ["expire"] : []);
  const port = Number(await server.until("\n"));
  const trigger = Number(await server.until("\n"));
  const release = Number(await server.until("\n"));
  const idle = connect(port, "127.0.0.1");
  const closed = new Promise<void>((resolve, reject) => {
    idle.once("end", resolve);
    idle.once("error", reject);
  });
  const replies = await new Promise<string>((resolve, reject) => {
    let text = "";
    idle.on("data", (part: Buffer) => {
      text += part.toString();
      if (text.split("quick").length === 3) resolve(text);
    });
    idle.once("end", () => reject(new Error("closed before both responses")));
    idle.write("GET /quick HTTP/1.1\r\nHost: localhost\r\n\r\n".repeat(2));
  });
  expect(replies.match(/HTTP\/1.1 200/gu)).toHaveLength(2);
  expect(replies).not.toContain("connection: close");
  const active = exchange(port, [Buffer.from("GET / HTTP/1.1\r\nHost: localhost\r\n\r\n")]);
  expect(await server.until("\n")).toBe("handling");
  expect(await exchange(port, [])).toMatch(/^HTTP\/1.1 503/u);
  if (result === "finished") {
    const request = Buffer.from("GET / HTTP/1.1\r\nHost: localhost\r\n\r\n");
    for (let attempt = 0; attempt < 200; attempt++) expect(await exchange(port, [request])).toMatch(/^HTTP\/1.1 503/u);
  }
  await exchange(trigger, []);
  expect(await server.until("\n")).toBe("stopping");
  await expect(exchange(port, [])).rejects.toMatchObject({ code: "ECONNREFUSED" });
  await closed;
  if (result === "finished") await exchange(release, []);
  expect(await active).toEqual(result === "finished" ? expect.stringMatching(/connection: close\r\n\r\ncomplete$/u) : "");
  expect(await server.until("\n")).toBe(result);
});

test("a full server's refusal survives a request that arrives after it", async () => {
  const root = write_files({ "server.heron": bounded });
  const server = watched(build(join(root, "server.heron"), "build"), []);
  const port = Number(await server.until("\n"));
  await server.until("\n");
  const release = Number(await server.until("\n"));
  const request = Buffer.from("GET / HTTP/1.1\r\nHost: localhost\r\n\r\n");
  const active = exchange(port, [Buffer.from("GET / HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n")]);
  expect(await server.until("\n")).toBe("handling");
  const idle = connect(port, "127.0.0.1");
  idle.write("GET /quick HTTP/1.1\r\nHost: localhost\r\n\r\n");
  expect(String(await once(idle, "data"))).toMatch(/^HTTP\/1.1 200/u);
  const guest = connect({ port, host: "127.0.0.1", allowHalfOpen: true });
  guest.pause();
  await once(guest, "connect");
  await pause(50);
  guest.write(request);
  await pause(20);
  guest.write(request);
  await pause(20);
  let reply = "";
  guest.on("data", (part: Buffer) => { reply += part.toString(); });
  guest.resume();
  await once(guest, "end");
  expect(reply).toMatch(/^HTTP\/1.1 503/u);
  guest.destroy();
  idle.destroy();
  await exchange(release, []);
  expect(await active).toMatch(/complete$/u);
});

test("a bounded server that stops lets an upload in progress finish", async () => {
  const root = write_files({ "server.heron": bounded });
  const server = watched(build(join(root, "server.heron"), "build"), []);
  const port = Number(await server.until("\n"));
  const trigger = Number(await server.until("\n"));
  await server.until("\n");
  const upload = connect(port, "127.0.0.1");
  const parts: Buffer[] = [];
  const ended = new Promise<string>((resolve, reject) => {
    upload.on("data", (part: Buffer) => parts.push(part));
    upload.once("end", () => resolve(Buffer.concat(parts).toString("latin1")));
    upload.once("error", reject);
  });
  const invited = new Promise<void>((resolve) => upload.once("data", () => resolve()));
  upload.write("POST /quick HTTP/1.1\r\nHost: localhost\r\nExpect: 100-continue\r\nContent-Length: 5\r\n\r\nhe");
  await invited;
  await exchange(trigger, []);
  expect(await server.until("\n")).toBe("stopping");
  upload.write("llo");
  expect(await ended).toMatch(/100 Continue\r\n\r\nHTTP\/1.1 200 [^]*connection: close\r\n\r\nquick$/u);
  expect(await server.until("\n")).toBe("finished");
});

test("HTTP policies bound a redirect chain, check reused destinations and free a timed out slot", async () => {
  const root = write_files({ "client.heron": `use std/protocol/http

show : Policy × Text → Task 𝟙 needs Client, print
  policy, url ⇒
    status ← ask_with policy "GET" url [] [] ▷ (Answer n _ _ ↦ n; ✗ HttpWrong n _ ↦ n)
    ← decimal status ⧺ " " @ print

main : List Text → Task 𝟙 needs Client, print
  words ⇒
    base = join words ""
    pool ← connection_pool 1
    policy = defaults {pool = Some pool, most = 4, redirects = 1, allowed = (url, _ ↦ url.path ≠ "/blocked")}
    ← show (policy {redirects = 0}) (base ⧺ "/redirect")
    ← show policy (base ⧺ "/redirect")
    ← show policy (base ⧺ "/denied")
    ← show policy (base ⧺ "/loop")
    ← show policy (base ⧺ "/large")
    ← show (policy {timeout = 150, most = 1000}) (base ⧺ "/slow")
    ← show policy (base ⧺ "/ok")
    ← close_pool pool
` });
  const bin = build(join(root, "client.heron"), "build");
  const paths: string[] = [];
  const peers: number[] = [];
  const server = createServer((request, response) => {
    const path = request.url ?? "";
    paths.push(path);
    peers.push(request.socket.remotePort ?? 0);
    if (path === "/slow") {
      const interval = setInterval(() => response.write("x"), 15);
      response.once("close", () => clearInterval(interval));
    } else if (path === "/large") response.end("12345");
    else if (path === "/ok") response.end("1234");
    else response.writeHead(302, { location: path === "/denied" ? "/blocked" : path === "/loop" ? "/loop" : "/ok" }).end();
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  const result = await run_beside(bin, "http://127.0.0.1:" + (address && typeof address === "object" ? address.port : 0));
  server.close();
  expect(result).toEqual({ status: 0, text: "302 200 403 310 413 408 200 " });
  expect(paths).toEqual(["/redirect", "/redirect", "/ok", "/denied", "/loop", "/loop", "/large", "/slow", "/ok"]);
  expect(new Set(peers.slice(0, 4)).size).toBe(1);
});

test("an answer arrives piece by piece, and waiting for a quiet server ends in time", async () => {
  const root = write_files({ "client.heron": `use std/data/bytes (lossy_text)
use std/protocol/http
use std/system/stream (StreamIo)

Heard = Piece AnswerStream (Maybe (Array Byte)) ⊎ Trouble ℤ

heard : AnswerStream × ℤ → Task 𝟙 needs Client, print
  answering, time ⇒
    got ← next_piece answering time ▷ (answering, piece ↦ Piece answering piece; ✗ HttpWrong n _ ↦ Trouble n)
    ⇒ got ▷ (
        Piece answering (Some piece) ↦ told answering time (lossy_text piece);
        Piece answering None         ↦ ended answering "end";
        Trouble n                    ↦ ended answering (decimal n))

told : AnswerStream × ℤ × Text → Task 𝟙 needs Client, print
  answering, time, words ⇒
    ← words ⧺ " " @ print
    ⇒ heard answering time

ended : AnswerStream × Text → Task 𝟙 needs Client, print
  answering, words ⇒
    ← words ⧺ "\\n" @ print
    ⇒ close_answer answering

show : Policy × Text × ℤ → Task 𝟙 needs Client, print
  policy, url, time ⇒
    begun ← ask_stream policy "GET" url [] [] ▷ (answering ↦ Ok answering; ✗ HttpWrong n _ ↦ Err n)
    ⇒ begun ▷ (Ok answering ↦ headed answering time; Err n ↦ (decimal n ⧺ "\\n") @ print)

Begun = Ok AnswerStream ⊎ Err ℤ

headed : AnswerStream × ℤ → Task 𝟙 needs Client, print
  answering, time ⇒
    (status, _) = answer_head answering
    ← decimal status ⧺ " " @ print
    ⇒ heard answering time

main : List Text → Task 𝟙 needs Client, print
  words ⇒
    base = join words ""
    ← show defaults (base ⧺ "/steps") 20000
    ← show defaults (base ⧺ "/quiet") 100
    ← show (defaults {timeout = 100}) (base ⧺ "/never") 20000
    ← show (defaults {most = 4}) (base ⧺ "/steps") 20000
    ← show defaults (base ⧺ "/cut") 20000
` });
  const bin = build(join(root, "client.heron"), "build");
  const closed: string[] = [];
  const server = createServer(async (request, response) => {
    const path = request.url ?? "";
    response.once("close", () => closed.push(path));
    if (path === "/never") return;
    response.writeHead(path === "/quiet" ? 201 : 200);
    response.write("one");
    if (path === "/quiet") return;
    await pause(60);
    if (path === "/cut") return void response.destroy();
    response.write("two");
    await pause(60);
    response.end("three");
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  const result = await run_beside(bin, "http://127.0.0.1:" + (address && typeof address === "object" ? address.port : 0));
  server.close();
  expect(result).toEqual({ status: 0, text: "200 one two three end\n201 one 408\n408\n200 one 413\n200 one 0\n" });
  expect(closed).toEqual(["/steps", "/quiet", "/never", "/steps", "/cut"]);
});

test("TLS terms show the client's own certificate and trust one server certificate only", async () => {
  const root = write_files({ "client.heron": `use std/crypto/x509 (certificate)
use std/encoding/hex (to_hex)
use std/hash/sha256 (digest)
use std/protocol/http
use std/tls/certified (identity_in, key_for)
use std/tls/config (Config, Identity, Key, NotTrusted)

me : List Identity = identity_in "${quoted(certificate)}" "${quoted(secret)}" ▷ (one ↦ [one]; ✗ _ ↦ [])

pinned : Text × List (Array Byte) → Key ✗ NotTrusted
  wanted, leaf ∷ _  ↦ certificate leaf ▷ (✗ _ ✗ NotTrusted 42 "unreadable") ▷ (known ↦ known.key ▷ (
      Some key ↦ key_for key when to_hex (digest leaf) = wanted;
      _        ✗ NotTrusted 42 "another certificate"))
  _, []             ✗ NotTrusted 42 "no certificate"

main : List Text → Task 𝟙 needs Client, print
  [url, wanted]  ⇒
    policy = defaults {terms = (usual ↦ usual {identities = me, judge = (chain, _ ↦ pinned wanted chain)})}
    answer ← ask_with policy "GET" url [] [] ▷ (Answer n _ content ↦ decimal n ⧺ " " ⧺ to_hex content; ✗ HttpWrong _ why ↦ why)
    ⇒ answer @ print
  _              ⇒ ! ()
` });
  const bin = build(join(root, "client.heron"), "build");
  const server = create_sealed_server({ key: secret, cert: certificate, requestCert: true, rejectUnauthorized: false }, (request, response) => {
    response.end((request.socket as TLSSocket).getPeerCertificate().raw);
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  const url = `https://127.0.0.1:${address !== null && typeof address === "object" ? address.port : 0}/`;
  const print = createHash("sha256").update(Buffer.from(certificate_hex, "hex")).digest("hex");
  const trusted = await run_beside(bin, url, print);
  const refused = await run_beside(bin, url, "00".repeat(32));
  server.close();
  expect(trusted).toEqual({ status: 0, text: `200 ${certificate_hex}` });
  expect(refused.text).toContain("another certificate");
});
