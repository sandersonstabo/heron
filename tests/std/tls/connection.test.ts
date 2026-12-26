import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { type ConnectionOptions, connect, createServer, type TLSSocket } from "node:tls";
import { describe, expect, onTestFinished, test } from "vitest";
import { compiler, run, watched, write_files } from "../../heron.ts";

const secret_hex = "0de2ed92d4fa47d7d6c60ad85ae458a788bb5b7361d1c8cd5bcdd7d3390c5a49";
const public_hex = "044dba0a9ca48f49bf698e7e6c8e53b12becdc8171424e33e8bb60ce55ed2b2487b9a512317d22a3e7e5702e2175aa783a12f6c43fe8e317254cf283ce32ea8c85";
const certificate_hex =
  "3082019f30820144a00302010202145269478fd5a863b05108c55ea8f7b9388bbd1799300a06082a8648ce3d04030230173115301306035504030c0c6578616d706c652e746573743020170d3236313232363233323234305a180f32313236313230323233323234305a30173115301306035504030c0c6578616d706c652e746573743059301306072a8648ce3d020106082a8648ce3d030107034200044dba0a9ca48f49bf698e7e6c8e53b12becdc8171424e33e8bb60ce55ed2b2487b9a512317d22a3e7e5702e2175aa783a12f6c43fe8e317254cf283ce32ea8c85a36c306a301d0603551d0e0416041438d83f6187e00566a5ba1f6d1881f7b086d17863301f0603551d2304183016801438d83f6187e00566a5ba1f6d1881f7b086d17863300f0603551d130101ff040530030101ff30170603551d110410300e820c6578616d706c652e74657374300a06082a8648ce3d0403020349003046022100adbcab823625eda3a5ba391d7dfa1a752c66c90f88b3fe676e720c3b4b70bf83022100e35dab54950a5fd7f95663bf83c80656ef4b531fa9289cfb0112b24ccb6380f5";
const certificate = `-----BEGIN CERTIFICATE-----\n${Buffer.from(certificate_hex, "hex").toString("base64")}\n-----END CERTIFICATE-----\n`;
const secret = `-----BEGIN EC PRIVATE KEY-----
MHcCAQEEIA3i7ZLU+kfX1sYK2FrkWKeIu1tzYdHIzVvN19M5DFpJoAoGCCqGSM49
AwEHoUQDQgAETboKnKSPSb9pjn5sjlOxK+zcgXFCTjPou2DOVe0rJIe5pRIxfSKj
5+VwLiF1qng6EvbEP+jjFyVM8oPOMuqMhQ==
-----END EC PRIVATE KEY-----\n`;

const shared = `use std/crypto/p256 as p256
use std/encoding/hex
use std/hash/blocks (Hidden)
use std/protocol/ip
use std/system/entropy
use std/system/tcp
use std/tls/connection as tls
use std/tls/handshake as shake
use std/tls/schedule (Suite)

raw : Text → Array Byte
  t ↦ from_hex t ▷ (b ↦ b; ✗ _ ↦ [])

key : shake.Key = shake.Key {schemes = [0x0403], verify = (scheme, content, signature ↦ scheme = 0x0403 ∧ (p256.raw_of signature ▷ (s ↦ p256.verify (raw "${public_hex}") content s; ✗ _ ↦ False)))}

identity : shake.Identity = shake.Identity {fits = (name ↦ name = "example.test"), chain = [raw "${certificate_hex}"], schemes = [0x0403], sign = (_, content, _ ↦ p256.der_of (p256.sign (secret_bytes (raw "${secret_hex}")) content))}

settings : Array Hidden × List shake.Group → shake.Config
  seed, groups ↦ shake.Config {suites = [ChaCha, Aes256, Aes128], groups, schemes = [0x0403], protocols = ["h2", "echo"], extras = [], identities = [identity], asking = shake.Never,
      judge = (chain, name ↦ chain = [raw "${certificate_hex}"] ∧ name = "example.test" ▷ (True ↦ key; False ✗ shake.NotTrusted 48 "a stranger")), tickets = Some (secret_bytes (freeze (array 32 7))), ticket_lasts = 60, early = 0, now = 5000, seed, over_records = True, older = True}
`;

const server = `${shared}
main : List Text ⇝¹ 𝟙 ✗ Text needs listen_at, listening_place, accept, receive_bytes, send_bytes, secret_entropy, print
  _ ⇒
    ← opened () ▷ (✗ e ✗ net_explained e)

opened : 𝟙 ⇝¹ 𝟙 ✗ NetError needs listen_at, listening_place, accept, receive_bytes, send_bytes, secret_entropy, print
  _ ⇒
    door  ← Place loopback_v4 0 @ listen_at
    place ← door @ listening_place
    ← ((place ▷ (Some p ↦ decimal p.port; None ↦ "?")) ⧺ "\\n") @ print
    ← each_guest door 2

each_guest : Listener × ℤ ⇝¹ 𝟙 ✗ NetError needs accept, receive_bytes, send_bytes, secret_entropy
  _, 0     ⇒ ! ()
  door, n  ⇒
    near ← door @ accept
    seed ← 32 @ secret_entropy
    ← talked near (tls.serve (settings seed [shake.P384, shake.X25519]))
    ⇒ each_guest door (n - 1)

talked : Connection × tls.Connection ⇝¹ 𝟙 ✗ NetError needs receive_bytes, send_bytes
  near, talk ⇒
    more ← near @ receive_bytes
    ← answered near talk more

answered : Connection × tls.Connection × Maybe (Array Byte) ⇝¹ 𝟙 ✗ NetError needs receive_bytes, send_bytes
  _, _, None           ⇒ ! ()
  near, talk, Some b  ⇒
    (talk, events, out) = tls.read_more talk b
    (talk, out) = fold events (talk, out) heard
    ← (near, out) @ send_bytes
    ⇒ talked near talk

heard : (tls.Connection × Array Byte) × tls.Event → tls.Connection × Array Byte
  (talk, out), tls.Got b  ↦ tls.send talk b ▷ (talk, more ↦ (talk, out ⧺ more); ✗ tls.NotNow _ ↦ (talk, out))
  (talk, out), tls.Ended  ↦ tls.close talk ▷ (talk, more ↦ (talk, out ⧺ more))
  state, _                 ↦ state
`;

const client = `${shared}use std/number/integer (whole)

main : List Text ⇝¹ 𝟙 ✗ Text needs connect_to, receive_bytes, send_bytes, secret_entropy, print
  [port, name] ⇒
    ← asked (whole port ▷ (n ↦ n mod 65536; ✗ _ ↦ 0)) name ▷ (✗ e ✗ net_explained e)
  _ ⇒ ! ()

asked : 0‥65535 × Text ⇝¹ 𝟙 ✗ NetError needs connect_to, receive_bytes, send_bytes, secret_entropy, print
  port, name ⇒
    near ← (Place loopback_v4 port, 5000) @ connect_to
    seed ← 32 @ secret_entropy
    ← tls.connect (settings seed [shake.X25519, shake.P256]) name None False ▷ (talk, b ↦ Some (talk, b); ✗ shake.Alert _ _ ↦ None) ▷ (start ↦ begun near start)

begun : Connection × Maybe (tls.Connection × Array Byte) ⇝¹ 𝟙 ✗ NetError needs receive_bytes, send_bytes, print
  _, None                ⇒ ! ()
  near, Some (talk, b)  ⇒
    ← (near, b) @ send_bytes
    ⇒ talked near talk

talked : Connection × tls.Connection ⇝¹ 𝟙 ✗ NetError needs receive_bytes, send_bytes, print
  near, talk ⇒
    more ← near @ receive_bytes
    ← answered near talk more

answered : Connection × tls.Connection × Maybe (Array Byte) ⇝¹ 𝟙 ✗ NetError needs receive_bytes, send_bytes, print
  _, _, None           ⇒ ! ()
  near, talk, Some b  ⇒
    (talk, events, out) = tls.read_more talk b
    (talk, out, text) = fold events (talk, out, "") heard
    ← text @ print
    ← (near, out) @ send_bytes
    ⇒ talked near talk

heard : (tls.Connection × Array Byte × Text) × tls.Event → tls.Connection × Array Byte × Text
  (talk, out, text), e ↦ e ▷ (
      tls.Ready m ↦ tls.send talk (bytes "hello") ▷ (talk, more ↦ (talk, out ⧺ more, text ⧺ (m.protocol ▷ (Some p ↦ p; None ↦ "none")) ⧺ (m.older ▷ (True ↦ " older\\n"; False ↦ " newest\\n"))); ✗ tls.NotNow why ↦ (talk, out, why));
      tls.Got b ↦ tls.close talk ▷ (talk, more ↦ (talk, out ⧺ more, text ⧺ (text_of_bytes b ▷ (Some t ↦ t; None ↦ "?")) ⧺ "\\n"));
      tls.Broken code why ↦ (talk, out, text ⧺ decimal code ⧺ " " ⧺ why ⧺ "\\n");
      _ ↦ (talk, out, text))
`;

const versions = ["TLSv1.2", "TLSv1.3"] as const;

const built = (source: string, profile: string): string => {
  const root = write_files({ "main.heron": source });
  expect(run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`)).toMatchObject({ status: 0, stderr: "" });
  return `${root}/program`;
};

const echoed = async (socket: TLSSocket, content: Buffer): Promise<Buffer> => {
  const parts: Array<Buffer> = [];
  const all = new Promise<void>((resolve, reject) => {
    socket.on("error", reject);
    socket.on("data", (part: Buffer) => {
      parts.push(part);
      if (parts.reduce((size, { length }) => size + length, 0) >= content.length) resolve();
    });
  });
  socket.write(content);
  await all;
  return Buffer.concat(parts);
};

describe.each(["debug", "release"])("TLS in a %s build", (profile) => {
  const programs = { server: "", client: "" };
  test("the programs build", () => {
    programs.server = built(server, profile);
    programs.client = built(client, profile);
  });

  test.each(versions)("a server gives Node's client its content back and takes its ticket over %s", async (version) => {
    const port = Number(await watched(programs.server, []).until("\n"));
    const content = Buffer.from(Uint8Array.from({ length: 50_001 }, (_, index) => (index * index) % 251));
    const visited = async (session?: Buffer) => {
      const options: ConnectionOptions = { port, host: "127.0.0.1", servername: "example.test", ca: certificate, ALPNProtocols: ["echo"], minVersion: version, maxVersion: version, ...(session === undefined ? {} : { session }) };
      const socket = connect(options);
      onTestFinished(() => void socket.destroy());
      const ticket = once(socket, "session");
      await once(socket, "secureConnect");
      expect([socket.authorized, socket.alpnProtocol, socket.getProtocol()]).toEqual([true, "echo", version]);
      expect((await echoed(socket, content)).equals(content)).toBe(true);
      const reused = socket.isSessionReused();
      const [next] = session === undefined ? await ticket : [session];
      socket.end();
      await once(socket, "close");
      return { reused, next: next as Buffer };
    };
    const first = await visited();
    const second = await visited(first.next);
    expect([first.reused, second.reused]).toEqual([false, true]);
  });

  test.each(versions)("a client talks with Node's server over %s and turns a wrong name away", async (version) => {
    const door = createServer({ key: secret, cert: certificate, ALPNProtocols: ["echo"], minVersion: version, maxVersion: version, ecdhCurve: "P-256" }, (socket) => {
      socket.on("error", () => undefined);
      socket.pipe(socket);
    });
    door.on("tlsClientError", () => undefined);
    onTestFinished(() => void door.close());
    door.listen(0, "127.0.0.1");
    await once(door, "listening");
    const { port } = door.address() as AddressInfo;
    expect(await watched(programs.client, [String(port), "example.test"]).until("hello\n")).toBe(`echo ${version === "TLSv1.3" ? "newest" : "older"}\n`);
    expect(await watched(programs.client, [String(port), "other.test"]).until("\n")).toBe("48 a stranger");
  });
});
