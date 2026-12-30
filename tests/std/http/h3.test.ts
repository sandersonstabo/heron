import { describe, expect, test } from "vitest";
import { compiler, run, watched, write_files } from "../../heron.ts";

const secret_hex = "0de2ed92d4fa47d7d6c60ad85ae458a788bb5b7361d1c8cd5bcdd7d3390c5a49";
const public_hex = "044dba0a9ca48f49bf698e7e6c8e53b12becdc8171424e33e8bb60ce55ed2b2487b9a512317d22a3e7e5702e2175aa783a12f6c43fe8e317254cf283ce32ea8c85";
const certificate_hex =
  "3082019f30820144a00302010202145269478fd5a863b05108c55ea8f7b9388bbd1799300a06082a8648ce3d04030230173115301306035504030c0c6578616d706c652e746573743020170d3236313232363233323234305a180f32313236313230323233323234305a30173115301306035504030c0c6578616d706c652e746573743059301306072a8648ce3d020106082a8648ce3d030107034200044dba0a9ca48f49bf698e7e6c8e53b12becdc8171424e33e8bb60ce55ed2b2487b9a512317d22a3e7e5702e2175aa783a12f6c43fe8e317254cf283ce32ea8c85a36c306a301d0603551d0e0416041438d83f6187e00566a5ba1f6d1881f7b086d17863301f0603551d2304183016801438d83f6187e00566a5ba1f6d1881f7b086d17863300f0603551d130101ff040530030101ff30170603551d110410300e820c6578616d706c652e74657374300a06082a8648ce3d0403020349003046022100adbcab823625eda3a5ba391d7dfa1a752c66c90f88b3fe676e720c3b4b70bf83022100e35dab54950a5fd7f95663bf83c80656ef4b531fa9289cfb0112b24ccb6380f5";

const program = `use std/crypto/p256 as p256
use std/data/table (Table, empty, find, put)
use std/encoding/hex
use std/hash/blocks (Hidden)
use std/http/fields (ask_from)
use std/http/h3 as h3
use std/http/message
use std/number/integer (whole)
use std/protocol/ip
use std/protocol/options
use std/quic/connection as quic
use std/quic/settings (Control, usual_parameters)
use std/quic/header as wire
use std/system/clock
use std/system/entropy
use std/system/udp
use std/tls/config as shake
use std/tls/schedule (Suite)

Peer = Peer {quic : quic.Quic, web : h3.H3, later : List h3.Act, due : ℤ, bodies : Table (Array Byte), lines : Text, waits : ℤ}

raw : Text → Array Byte
  t ↦ from_hex t ▷ (b ↦ b; ✗ _ ↦ [])

key : shake.Key = shake.Key {schemes = [0x0403], verify = (scheme, content, signature ↦ scheme = 0x0403 ∧ (p256.raw_of signature ▷ (s ↦ p256.verify (raw "${public_hex}") content s; ✗ _ ↦ False)))}

identity : shake.Identity = shake.Identity {fits = (name ↦ name = "example.test"), chain = [raw "${certificate_hex}"], schemes = [0x0403], sign = (_, content, _ ↦ p256.der_of (p256.sign (secret_bytes (raw "${secret_hex}")) content))}

settings : Array Hidden → quic.Settings
  seed ↦ quic.Settings {limits = quic.usual_limits, control = Cubic, datagram = 1200, first_guess = 100000, reset_key = Some (secret_bytes (freeze (array 32 3))), early = False,
      tls = shake.Config {suites = [Aes128, ChaCha], groups = [shake.X25519], schemes = [0x0403], protocols = ["h3"], extras = [], identities = [identity], asking = shake.Never, judge = (_, _ ↦ key), tickets = None, ticket_lasts = 60, early = 0, now = 5000, seed, over_records = False, older = False}}

main : List Text → Task 𝟙 ✗ Text needs open_udp, socket_place, send_to, receive_from_within, steady_time, secret_entropy, print
  ["serve", count] ⇒
    ← served (whole count ▷ (n ↦ n; ✗ _ ↦ 1)) ▷ (✗ e ✗ net_explained e)
  ["ask", port, size] ⇒
    ← asked (whole port ▷ (n ↦ n mod 65536; ✗ _ ↦ 0)) (whole size ▷ (n ↦ n; ✗ _ ↦ 0)) ▷ (✗ e ✗ net_explained e)
  _ ⇒ ! ()

served : ℤ → Task 𝟙 ✗ NetError needs open_udp, socket_place, send_to, receive_from_within, steady_time, secret_entropy, print
  count ⇒
    door  ← Place loopback_v4 0 @ open_udp
    place ← door @ socket_place
    ← ((place ▷ (Some p ↦ decimal p.port; None ↦ "?")) ⧺ "\\n") @ print
    ⇒ each_guest door count []

each_guest : Socket × ℤ × List Peer → Task 𝟙 ✗ NetError needs send_to, receive_from_within, steady_time, secret_entropy, print
  door, left, peers ⇒
    time ← () @ steady_time
    now  = time / 1000
    got  ← (door, waiting peers now) @ receive_from_within
    time ← () @ steady_time
    now  = time / 1000
    seed ← 32 @ secret_entropy
    (peers, out) = flushed (routed peers got seed now) now
    ← sent door out
    ← fold peers "" (t, p ↦ t ⧺ p.lines) @ print
    ⇒ over door left (map peers (p ↦ p {lines = ""}))

over : Socket × ℤ × List Peer → Task 𝟙 ✗ NetError needs send_to, receive_from_within, steady_time, secret_entropy, print
  door, left, peers ⇒
    done = #(keep peers (p ↦ quic.is_done p.quic))
    ← more (left > done) door (left - done) (keep peers (p ↦ ¬ quic.is_done p.quic))

more : Bool × Socket × ℤ × List Peer → Task 𝟙 ✗ NetError needs send_to, receive_from_within, steady_time, secret_entropy, print
  False, _, _, _           ⇒ ! ()
  True, door, left, peers  ⇒
    ⇒ each_guest door left peers

waiting : List Peer × ℤ → ℤ
  peers, now ↦ fold peers 1000 (least, p ↦ (p.due - now) / 1000 + 1 ▷ (wait ↦ wait < 0 ▷ (True ↦ 0; False ↦ wait < least ▷ (True ↦ wait; False ↦ least))))

routed : List Peer × Maybe Parcel × Array Hidden × ℤ → List Peer
  peers, got, seed, now ↦ map peers (p ↦ p.due ≤ now ▷ (True ↦ p {quic = quic.pass_time p.quic now}; False ↦ p)) ▷ (peers ↦ got ▷ (
      None ↦ peers;
      Some parcel ↦ wire.packet_at parcel.content 0 8 ▷ (
          packet ↦ is_known peers packet.to ▷ (
              True ↦ map peers (p ↦ owns p packet.to ▷ (True ↦ p {quic = quic.hear p.quic parcel.from parcel.content now}; False ↦ p));
              False ↦ packet.kind = wire.Initial ▷ (
                  False ↦ peers;
                  True ↦ quic.accept (settings seed) packet None parcel.from now ▷ (c ↦ h3.h3_server h3.usual_settings ▷ (web, acts ↦ Peer {quic = quic.hear c parcel.from parcel.content now, web, later = acts, due = now, bodies = empty, lines = "", waits = 0} ∷ peers); ✗ quic.NotNow _ ↦ peers)));
          ✗ wire.NotQuic ↦ peers)))

is_known : List Peer × Array Byte → Bool
  peers, id ↦ #(keep peers (p ↦ owns p id)) > 0

owns : Peer × Array Byte → Bool
  p, id ↦ keep (quic.own_ids p.quic) (i ↦ i = id) ≠ []

flushed : List Peer × ℤ → List Peer × List quic.Outgoing
  peers, now ↦ fold peers ([], []) (state, p ↦ state ▷ (done, out ↦ each_flush p now [] ▷ (p, more ↦ (p ∷ done, out ⧺ more))))

each_flush : Peer × ℤ × List quic.Outgoing → Peer × List quic.Outgoing
  trust finishes
  p, now, sent ↦ quic.outcome p.quic now ▷ (c, events, out, due ↦ (p {quic = c, due = due ▷ (Some t ↦ t; None ↦ now + 1000000)}, sent ⧺ out) ▷ (p, sent ↦ #events = 0 ▷ (True ↦ (p, sent); False ↦ each_flush (fold events p (p, e ↦ happened p e now)) now sent)))

happened : Peer × quic.Event × ℤ → Peer
  p, e, now ↦ e ▷ (
      quic.Ready _ ↦ done p [] now;
      quic.MayOpen _ ↦ done p [] now;
      quic.Got id b _ ↦ read (p {quic = quic.consumed p.quic id (#b)}) e now;
      quic.Broken _ why ↦ p {lines = p.lines ⧺ why ⧺ "\\n"};
      _ ↦ read p e now)

read : Peer × quic.Event × ℤ → Peer
  p, e, now ↦ h3.hear p.web e ▷ (web, events, acts ↦ fold events (done (p {web}) acts now) (p, e ↦ answered p e now))

done : Peer × List h3.Act × ℤ → Peer
  p, acts, now ↦ h3.carry p.quic (p.later ⧺ acts) now ▷ (c, later ↦ p {quic = c, later})

key_of : ℤ → Text
  id ↦ decimal id

body : Peer × ℤ → Array Byte
  p, id ↦ find p.bodies (key_of id) ▷ (Some b ↦ b; None ↦ [])

answered : Peer × h3.Event × ℤ → Peer
  p, e, now ↦ e ▷ (
      h3.Requested id ask ↦ p {bodies = put p.bodies (key_of id) [], lines = p.lines ⧺ ask.method ⧺ " " ⧺ ask.path ⧺ "\\n"};
      h3.Answered _ r ↦ p {lines = p.lines ⧺ decimal r.status ⧺ " " ⧺ (field r.fields "content-type" ▷ (Some t ↦ t; None ↦ "")) ⧺ "\\n"};
      h3.Content id b ↦ p {bodies = put p.bodies (key_of id) (body p id ⧺ b)};
      h3.Done id ↦ quic.is_server p.quic ▷ (True ↦ replied p id now; False ↦ p {lines = p.lines ⧺ decimal (#(body p id)) ⧺ (body p id = content (#(body p id)) ▷ (True ↦ " right\\n"; False ↦ " wrong\\n")), waits = p.waits - 1} ▷ (p ↦ p.waits = 0 ▷ (True ↦ p {quic = quic.close p.quic 256 "" now}; False ↦ p)));
      h3.Broken _ why ↦ p {lines = p.lines ⧺ why ⧺ "\\n"};
      _ ↦ p)

replied : Peer × ℤ × ℤ → Peer
  p, id, now ↦ h3.send_head p.web id (Response {status = 200, fields = [("content-type", "text/plain")]}) MoreComing ▷ (
      web, acts ↦ done (p {web}) acts now ▷ (p ↦ h3.send_content p.web id (body p id) FinalPiece ▷ (web, acts ↦ done (p {web}) acts now; ✗ h3.NotNow why ↦ p {lines = why}));
      ✗ h3.NotNow why ↦ p {lines = why})

content : ℤ → Array Byte
  size ↦ freeze (each_byte (array size 0) 0 size)

each_byte : (Array Byte)¹ × ℤ × ℤ → (Array Byte)¹
  made, i, size  ↦ made   when i ≥ size
  made, i, size  ↦ each_byte (put_at made i (i * i mod 251)) (i + 1) size

asked : 0‥65535 × ℤ → Task 𝟙 ✗ NetError needs open_udp, send_to, receive_from_within, steady_time, secret_entropy, print
  port, size ⇒
    door ← Place loopback_v4 0 @ open_udp
    seed ← 32 @ secret_entropy
    time ← () @ steady_time
    now  = time / 1000
    peers = begun (settings seed) (Place loopback_v4 port) size now
    (peers, out) = flushed peers now
    ← sent door out
    ⇒ each_guest door 1 peers

begun : quic.Settings × Place × ℤ × ℤ → List Peer
  settings, place, size, now ↦ quic.connect settings wire.One "example.test" (quic.Memory {resumption = None, limits = usual_parameters, token = []}) WaitForHandshake place now ▷ (
      c ↦ h3.h3_client h3.usual_settings ▷ (web, acts ↦ [asking (asking (Peer {quic = c, web, later = acts, due = now, bodies = empty, lines = "", waits = 2}) size) 0]);
      ✗ shake.Alert _ _ ↦ [])

asking : Peer × ℤ → Peer
  p, size ↦ h3.open_request p.web (ask_from (Request {method = "POST", target = "/" ⧺ decimal size, fields = [("host", "example.test")]}) "https") MoreComing ▷ (
      web, id, acts ↦ h3.send_content web id (content size) FinalPiece ▷ (web, more ↦ p {web, later = p.later ⧺ acts ⧺ more}; ✗ h3.NotNow _ ↦ p);
      ✗ h3.NotNow _ ↦ p)

sent : Socket × List quic.Outgoing → Task 𝟙 ✗ NetError needs send_to
  _, []            ⇒ ! ()
  door, o ∷ rest  ⇒
    ← (door, o.to, o.content) @ send_to
    ⇒ sent door rest
`;

describe.each(["debug", "release"])("HTTP/3 over UDP in a %s build", (profile) => {
  test("a client sends large content on one of two requests, and gets it back whole", async () => {
    const root = write_files({ "main.heron": program });
    expect(run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`)).toMatchObject({ status: 0, stderr: "" });
    const server = watched(`${root}/program`, ["serve", "1"]);
    const port = await server.until("\n");
    const lines = run(`${root}/program`, "", "ask", port, "300000").stdout.trim().split("\n");
    expect(lines.toSorted()).toEqual(["0 right", "200 text/plain", "200 text/plain", "300000 right"]);
  });
});
