import { execFile } from "node:child_process";
import { createSocket } from "node:dgram";
import { once } from "node:events";
import { createServer as plain_server } from "node:http";
import { createServer } from "node:https";
import { type AddressInfo, createServer as tcp_server } from "node:net";
import { join } from "node:path";
import { createServer as tls_server } from "node:tls";
import { Effect } from "effect";
import { expect, onTestFinished, test } from "vitest";
import { build, write_files } from "../../heron.ts";

const cert = `-----BEGIN CERTIFICATE-----
MIIBpDCCAUmgAwIBAgIUCvqIooB6TnRZRemGsyeLMMnka9MwCgYIKoZIzj0EAwIw
FDESMBAGA1UEAwwJbG9jYWxob3N0MCAXDTI2MTIyNzAxMjgxNloYDzIxMjYxMjAz
MDEyODE2WjAUMRIwEAYDVQQDDAlsb2NhbGhvc3QwWTATBgcqhkjOPQIBBggqhkjO
PQMBBwNCAAS9ZD4InryVA40aBeBRD0AoWfrTWT6QM61JABixsstNX6skgGX0qNoE
SLJ9nea8aMqcGa7yh6zFMi9tojumHKAto3cwdTAdBgNVHQ4EFgQUV152zxdbzCN/
zKYogoGhNk0DgNcwHwYDVR0jBBgwFoAUV152zxdbzCN/zKYogoGhNk0DgNcwDwYD
VR0TAQH/BAUwAwEB/zAiBgNVHREEGzAZgglsb2NhbGhvc3SCDGV4YW1wbGUudGVz
dDAKBggqhkjOPQQDAgNJADBGAiEA8K+b4dn72ttm+rUKSZZCR4ppDTSrTsL0nhxT
XzQMxWcCIQC2s+9skLhlPtqTwblkovFOPMBBbHNVdEJZ+7Qa8n8+OQ==
-----END CERTIFICATE-----
`;
const key = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQgkacpPgAzwvU7dpsy
p4o8PCqNlNF4K14trA08AweGwjShRANCAAS9ZD4InryVA40aBeBRD0AoWfrTWT6Q
M61JABixsstNX6skgGX0qNoESLJ9nea8aMqcGa7yh6zFMi9tojumHKAt
-----END PRIVATE KEY-----
`;

const ports = `use std/protocol/ip
use std/system/clock
use std/system/entropy
use std/system/environment
use std/system/tcp
use std/system/udp
`;
const lookup_needs = "open_udp, send_to, receive_from_within, close_socket, connect_to, send_bytes, receive_within, close, steady_time, entropy";

const spoken = (program: string, words: ReadonlyArray<string>, env: Readonly<Record<string, string>> = {}): Promise<string> =>
  new Promise((resolve) => execFile(program, words, { env: { ...process.env, ...env }, timeout: 20_000 }, (_, stdout, stderr) => resolve(stdout + stderr)));

const port_of = (server: { address(): AddressInfo | string | null }): number => (server.address() as AddressInfo).port;

test("a client asks over TLS and without it, and trusts only the roots it was given", { timeout: 60_000 }, async () => {
  const root = write_files({
    "root.pem": cert,
    "app.heron": `use std/encoding/hex
use std/protocol/http
${ports}
main : List Text → Task 𝟙 ✗ Text needs print, wall_time, secret_entropy, environment, read, read_bytes, ${lookup_needs}
  method ∷ url ∷ body ∷ _ ⇒
    Answer status headers content ← ask_bytes method url [("x-sent", "yes")] (from_hex body ▷ (b ↦ b; ✗ _ ↦ [])) ▷ (✗ why ✗ explain_http why)
    ← (decimal status ⧺ " " ⧺ (header headers "x-said" ▷ (Some w ↦ w; None ↦ "-")) ⧺ " " ⧺ to_hex content) @ print
  _ ⇒ ! ()
`,
  });
  const program = build(join(root, "app.heron"), "build");
  const trusting = { SSL_CERT_FILE: join(root, "root.pem") };
  const answering = (request: import("node:http").IncomingMessage, response: import("node:http").ServerResponse): void => {
    const parts: Array<Buffer> = [];
    request.on("data", (part: Buffer) => parts.push(part));
    request.on("end", () => {
      response.writeEarlyHints({ link: "</a>; rel=preload" });
      response.setHeader("x-said", `${request.method}${request.url}${String(request.headers["x-sent"])}`);
      response.write(Buffer.concat(parts));
      response.end(Buffer.from([0, 255]));
    });
  };
  const sealed = createServer({ cert, key }, answering).listen(0, "127.0.0.1");
  const open = plain_server(answering).listen(0, "127.0.0.1");
  const cutting = tls_server({ cert, key }, (socket) => socket.once("data", () => socket.write("HTTP/1.1 200 OK\r\n\r\nhalf", () => setTimeout(() => (socket as unknown as { _handle: { close(): void } })._handle.close(), 100)))).listen(0, "127.0.0.1");
  onTestFinished(() => [sealed, open, cutting].forEach((server) => void server.close()));
  await Promise.all([sealed, open, cutting].map((server) => once(server, "listening")));
  const large = Buffer.alloc(100_000, 7).toString("hex").slice(0, 60_000);
  const [post, head, bare, stranger, half] = await Promise.all([
    spoken(program, ["POST", `https://localhost:${port_of(sealed)}/a?b=c#d`, large], trusting),
    spoken(program, ["HEAD", `https://localhost:${port_of(sealed)}/`, ""], trusting),
    spoken(program, ["PUT", `http://localhost:${port_of(open)}/`, "c3a9"], trusting),
    spoken(program, ["GET", `https://localhost:${port_of(sealed)}/`, ""]),
    spoken(program, ["GET", `https://localhost:${port_of(cutting)}/`, ""], trusting),
  ]);
  expect(post).toBe(`200 POST/a?b=cyes ${large}00ff`);
  expect(head).toBe("200 HEAD/yes ");
  expect(bare).toBe("200 PUT/yes c3a900ff");
  expect(stranger).toContain("no trusted issuer was found");
  expect(half).toContain("[STREAM_CUT]");
});

type Told = Readonly<{ code?: number; records?: ReadonlyArray<readonly [type: number, data: Buffer]>; cut?: boolean }>;

const label_bytes = (name: string): Buffer => Buffer.concat([...name.split(".").map((label) => Buffer.from([label.length, ...Buffer.from(label)])), Buffer.from([0])]);

const asked_name = (question: Buffer): string => {
  const labels = (at: number): ReadonlyArray<string> => (question[at] === 0 ? [] : [question.toString("latin1", at + 1, at + 1 + (question[at] ?? 0)), ...labels(at + 1 + (question[at] ?? 0))]);
  return labels(12).join(".");
};

const only_question = (packet: Buffer): Buffer => {
  const question = Buffer.from(packet.subarray(0, 17 + asked_name(packet).length + 1));
  question.writeUInt16BE(0, 10);
  return question;
};

const reply_to = (packet: Buffer, { code = 0, records = [], cut = false }: Told): Buffer => {
  const reply = only_question(packet);
  reply.writeUInt16BE(0x8180 | code | (cut ? 0x200 : 0), 2);
  reply.writeUInt16BE(records.length, 6);
  return Buffer.concat([
    reply,
    ...records.map(([type, data]) => {
      const row = Buffer.from([0xc0, 12, 0, type, 0, 1, 0, 0, 0, 60, 0, data.length]);
      return Buffer.concat([row, data]);
    }),
  ]);
};

test("names are looked up as the settings say, over UDP and then TCP", { timeout: 60_000 }, async () => {
  const root = write_files({
    "app.heron": `use std/number/integer (whole)
use std/system/names
${ports}
main : List Text → Task 𝟙 ✗ Text needs print, ${lookup_needs}
  [dead, live, name] ⇒
    settings = resolving_from "search near.test\\noptions timeout:1 attempts:1" "10.9.8.7 fixed"
    found ← addresses_of (settings {time = 300, servers = [Place loopback_v4 (number dead), Place loopback_v4 (number live)]}) name ▷ (✗ why ✗ explain_name why)
    ← (join (map found address_text) " ") @ print
  _ ⇒ ! ()

number : Text → 0‥0xffff
  t ↦ whole t ▷ (n ↦ n mod 65536; ✗ _ ↦ 0)
`,
  });
  const program = build(join(root, "app.heron"), "build");
  const four = [1, Buffer.from([10, 0, 0, 1])] as const;
  const six = [28, Buffer.from([0xfd, ...Array(14).fill(0), 1])] as const;
  const alias = [5, label_bytes("real.test")] as const;
  const told = (name: string, type: number, streamed: boolean, extended: boolean): Told => {
    const wanted = type === 1 ? [four] : [six];
    return name === "short.near.test" ? { records: wanted } : name === "big.test" ? (streamed ? { records: wanted } : { cut: true }) : name === "aliased.test" ? { records: [alias] } : name === "old.test" ? (extended ? { code: 1 } : { records: wanted }) : name === "silent.test" ? { code: 2 } : { code: 3 };
  };
  const answer = (question: Buffer, streamed: boolean): Buffer => reply_to(question, told(asked_name(question), only_question(question).readUInt16BE(only_question(question).length - 4), streamed, question.readUInt16BE(10) > 0));
  const streams = tcp_server((socket) =>
    socket.once("data", (part: Buffer) => {
      const reply = answer(part.subarray(2), true);
      const size = Buffer.alloc(2);
      size.writeUInt16BE(reply.length);
      socket.write(size);
      setTimeout(() => socket.end(reply), 20);
    }),
  );
  const bind_pair = Effect.gen(function* () {
    const socket = createSocket("udp4");
    yield* Effect.tryPromise(() => once(socket.bind(0, "127.0.0.1"), "listening"));
    yield* Effect.tryPromise(() => once(streams.listen(socket.address().port, "127.0.0.1"), "listening")).pipe(
      Effect.onError(() => Effect.sync(() => socket.close())),
    );
    return socket;
  });
  const live = await Effect.runPromise(bind_pair.pipe(Effect.retry({
    while: ({ cause }) => cause instanceof Error && "code" in cause && cause.code === "EADDRINUSE",
  })));
  onTestFinished(() => {
    live.close();
    streams.close();
  });
  const dead = createSocket("udp4");
  await once(dead.bind(0, "127.0.0.1"), "listening");
  onTestFinished(() => void dead.close());
  live.on("message", (question, from) => {
    const forged = reply_to(question, { records: [[1, Buffer.from([6, 6, 6, 6])]] });
    forged.writeUInt16BE((question.readUInt16BE(0) + 1) % 65536, 0);
    live.send(forged, from.port, from.address);
    live.send(answer(question, false), from.port, from.address);
  });
  const ask = (name: string): Promise<string> => spoken(program, [String(dead.address().port), String(live.address().port), name]);
  const names = ["short", "big.test", "FIXED", "nowhere.test", "silent.test", "aliased.test", "[::1]", "old.test"];
  expect(await Promise.all(names.map(ask))).toEqual([
    "fd00::1 10.0.0.1",
    "fd00::1 10.0.0.1",
    "10.9.8.7",
    "[HOST_UNKNOWN]: `nowhere.test` has no address\n",
    "[HOST_UNANSWERED]: no name server answered about `silent.test`\n",
    "[HOST_UNKNOWN]: `aliased.test` has no address\n",
    "::1",
    "fd00::1 10.0.0.1",
  ]);
});
