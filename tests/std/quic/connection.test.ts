import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../../heron.ts";

const secret_hex = "0de2ed92d4fa47d7d6c60ad85ae458a788bb5b7361d1c8cd5bcdd7d3390c5a49";
const public_hex = "044dba0a9ca48f49bf698e7e6c8e53b12becdc8171424e33e8bb60ce55ed2b2487b9a512317d22a3e7e5702e2175aa783a12f6c43fe8e317254cf283ce32ea8c85";
const certificate_hex =
  "3082019f30820144a00302010202145269478fd5a863b05108c55ea8f7b9388bbd1799300a06082a8648ce3d04030230173115301306035504030c0c6578616d706c652e746573743020170d3236313232363233323234305a180f32313236313230323233323234305a30173115301306035504030c0c6578616d706c652e746573743059301306072a8648ce3d020106082a8648ce3d030107034200044dba0a9ca48f49bf698e7e6c8e53b12becdc8171424e33e8bb60ce55ed2b2487b9a512317d22a3e7e5702e2175aa783a12f6c43fe8e317254cf283ce32ea8c85a36c306a301d0603551d0e0416041438d83f6187e00566a5ba1f6d1881f7b086d17863301f0603551d2304183016801438d83f6187e00566a5ba1f6d1881f7b086d17863300f0603551d130101ff040530030101ff30170603551d110410300e820c6578616d706c652e74657374300a06082a8648ce3d0403020349003046022100adbcab823625eda3a5ba391d7dfa1a752c66c90f88b3fe676e720c3b4b70bf83022100e35dab54950a5fd7f95663bf83c80656ef4b531fa9289cfb0112b24ccb6380f5";

const program = `use std/crypto/p256 as p256
use std/encoding/hex
use std/number/integer (whole)
use std/protocol/ip
use std/protocol/options
use std/quic/connection as quic
use std/quic/settings (Control, usual_parameters)
use std/quic/header as wire
use std/tls/config as shake
use std/tls/schedule (Suite)

Side = Side {quic : quic.Quic, due : Maybe ℤ, said : ℤ, heard : ℤ, wrong : ℤ, ended : Bool, text : Text, memory : Maybe quic.Memory}
Net  = Net {now : ℤ, sent : ℤ, drops : ℤ, wire : List (ℤ × Bool × Array Byte), client : Side, server : Maybe Side}

raw : Text → Array Byte
  t ↦ from_hex t ▷ (b ↦ b; ✗ _ ↦ [])

key : shake.Key = shake.Key {schemes = [0x0403], verify = (scheme, content, signature ↦ scheme = 0x0403 ∧ (p256.raw_of signature ▷ (s ↦ p256.verify (raw "${public_hex}") content s; ✗ _ ↦ False)))}

identity : shake.Identity = shake.Identity {fits = (name ↦ name = "example.test"), chain = [raw "${certificate_hex}"], schemes = [0x0403], sign = (_, content, _ ↦ p256.der_of (p256.sign (secret_bytes (raw "${secret_hex}")) content))}

settings : ℤ → quic.Settings
  seed ↦ quic.Settings {limits = quic.usual_limits {stream_near = 20000, stream_far = 20000, data = 50000}, control = Cubic, datagram = 1200, first_guess = 100000, reset_key = None, early = True,
      tls = shake.Config {suites = [Aes128], groups = [shake.X25519], schemes = [0x0403], protocols = ["test"], extras = [], identities = [identity], asking = shake.Never, judge = (_, _ ↦ key), tickets = Some (secret_bytes (freeze (array 32 7))), ticket_lasts = 60, early = 0, now = 5000,
          seed = secret_bytes (freeze (array 32 (seed mod 256))), over_records = False, older = False}}

here = Place loopback_v4 1

size = 150000

side : quic.Quic → Side
  c ↦ Side {quic = c, due = Some 0, said = 0, heard = 0, wrong = 0, ended = False, text = "", memory = None}

content : ℤ × ℤ → Array Byte
  at, count ↦ freeze (each_byte (array count 0) at 0 count)

each_byte : (Array Byte)¹ × ℤ × ℤ × ℤ → (Array Byte)¹
  made, _, i, count   ↦ made   when i ≥ count
  made, at, i, count  ↦ each_byte (put_at made i ((at + i) * 7 mod 251)) at (i + 1) count

main : List Text → Task 𝟙 needs print
  drops ∷ _ ⇒
    drops = whole drops ▷ (n ↦ n; ✗ _ ↦ 0)
    (first, memory) = talked 1 drops None
    (again, _) = talked 2 drops memory
    ← (first ⧺ again) @ print
  _ ⇒ ! ()

talked : ℤ × ℤ × Maybe quic.Memory → Text × Maybe quic.Memory
  seed, drops, memory ↦ (memory ▷ (Some m ↦ (m, True); None ↦ (quic.Memory {resumption = None, limits = usual_parameters, token = []}, False))) ▷ (known, early ↦ quic.connect (settings seed) wire.One "example.test" known (early ▷ (True ↦ TryEarly; False ↦ WaitForHandshake)) here 0 ▷ (
      c ↦ (early ▷ (True ↦ asked c; False ↦ c)) ▷ (c ↦ turned (Net {now = 0, sent = 0, drops, wire = [], client = side c, server = None}) 20000) ▷ (net ↦ (report "client" net.client ⧺ (net.server ▷ (Some s ↦ report "server" s; None ↦ "no server\\n")), net.client.memory));
      ✗ shake.Alert _ why ↦ (why, None)))

report : Text × Side → Text
  name, s ↦ name ⧺ " " ⧺ s.text ⧺ "heard " ⧺ decimal s.heard ⧺ " wrong " ⧺ decimal s.wrong ⧺ (s.ended ▷ (True ↦ " ended"; False ↦ " open")) ⧺ "\\n"

asked : quic.Quic → quic.Quic
  c ↦ quic.open_stream c quic.TwoWay ▷ (c, id ↦ quic.send c id (content 0 size) FinalPiece ▷ (c ↦ c; ✗ quic.NotNow _ ↦ c); ✗ quic.NotNow _ ↦ c)

turned : Net × ℤ → Net
  net, left  ↦ net   when left ≤ 0
  net, left  ↦ flushed net ▷ (net ↦ is_finished net ▷ (True ↦ net; False ↦ (net.wire, soonest net) ▷ (
      (at, to_server, b) ∷ rest, due ↦ (due ▷ (Some t ↦ t < at; None ↦ False)) ▷ (True ↦ turned (passed (net {now = later net.now due})) (left - 1); False ↦ turned (arrived (net {now = later net.now (Some at), wire = rest}) to_server b) (left - 1));
      [], None ↦ net;
      [], due ↦ turned (passed (net {now = later net.now due})) (left - 1))))

later : ℤ × Maybe ℤ → ℤ
  now, Some t  ↦ t > now ▷ (True ↦ t; False ↦ now)
  now, None    ↦ now

soonest : Net → Maybe ℤ
  net ↦ (net.client.due, net.server ▷ (Some s ↦ s.due; None ↦ None)) ▷ (Some a, Some b ↦ (a < b ▷ (True ↦ Some a; False ↦ Some b)); None, b ↦ b; a, None ↦ a)

is_finished : Net → Bool
  net ↦ net.client.ended ∧ (net.server ▷ (Some s ↦ s.ended; None ↦ False))

passed : Net → Net
  net ↦ net {client = net.client {quic = quic.pass_time net.client.quic net.now}, server = net.server ▷ (Some s ↦ Some (s {quic = quic.pass_time s.quic net.now}); None ↦ None)}

arrived : Net × Bool × Array Byte → Net
  net, True, b   ↦ net.server ▷ (
      Some s ↦ net {server = Some (s {quic = quic.hear s.quic here b net.now})};
      None ↦ wire.packet_at b 0 8 ▷ (packet ↦ quic.accept (settings 9) packet None here net.now ▷ (c ↦ net {server = Some (side (quic.hear c here b net.now))}; ✗ quic.NotNow _ ↦ net); ✗ wire.NotQuic ↦ net))
  net, False, b  ↦ net {client = net.client {quic = quic.hear net.client.quic here b net.now}}

flushed : Net → Net
  net ↦ each_flush net.client net.now [] ▷ (client, out ↦ carried (net {client}) True out) ▷ (net ↦ net.server ▷ (Some s ↦ each_flush s net.now [] ▷ (s, out ↦ carried (net {server = Some s}) False out); None ↦ net))

each_flush : Side × ℤ × List (Array Byte) → Side × List (Array Byte)
  trust finishes
  s, now, sent ↦ quic.outcome s.quic now ▷ (c, events, out, due ↦ (sent ⧺ map out (o ↦ o.content)) ▷ (sent ↦ #events = 0 ▷ (True ↦ (s {quic = c, due}, sent); False ↦ each_flush (fold events (s {quic = c}) heard) now sent)))

carried : Net × Bool × List (Array Byte) → Net
  net, to_server, out ↦ fold out net (net, b ↦ net {sent = net.sent + 1} ▷ (net ↦ net.drops > 0 ∧ net.sent mod net.drops = 2 ▷ (True ↦ net; False ↦ net {wire = net.wire ⧺ [(net.now + 10000, to_server, b)]})))

heard : Side × quic.Event → Side
  s, e ↦ e ▷ (
      quic.Ready m ↦ m.name = "example.test" ∧ (m.early ∨ s.heard > 0 ∨ s.said > 0) ▷ (True ↦ s {text = "early "}; False ↦ s {text = "ready ", quic = m.chain = [] ▷ (True ↦ s.quic; False ↦ asked s.quic)});
      quic.Remember m ↦ s {memory = Some m};
      quic.Got id b ends ↦ quic.consumed s.quic id (#b) ▷ (c ↦ s {heard = s.heard + #b, wrong = b = content s.heard (#b) ▷ (True ↦ s.wrong; False ↦ s.wrong + 1), ended = ends} ▷ (s ↦ s {said = s.said + #b, quic = is_server s ▷ (True ↦ quic.send c id b (ends ▷ (True ↦ FinalPiece; False ↦ MoreComing)) ▷ (c ↦ c; ✗ quic.NotNow _ ↦ c); False ↦ c)}));
      quic.Broken _ why ↦ s {text = s.text ⧺ why ⧺ " "};
      _ ↦ s)

is_server : Side → Bool
  s ↦ quic.is_server s.quic
`;

describe.each(["debug", "release"])("QUIC in a %s build", (profile) => {
  const built = { path: "" };
  test("the program builds", () => {
    const root = write_files({ "main.heron": program });
    expect(run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`)).toMatchObject({ status: 0, stderr: "" });
    built.path = `${root}/program`;
  });
  test.each(["0", "7", "4"])("two sides echo a stream, and again with early content, when one datagram in %s is lost", (drops) => {
    const line = (name: string, start: string) => `${name} ${start} heard 150000 wrong 0 ended\n`;
    expect(run(built.path, "", drops).stdout).toBe([line("client", "ready"), line("server", "ready"), line("client", "early"), line("server", "early")].join(""));
  });
});
