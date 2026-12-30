import { once } from "node:events";
import { describe, expect, onTestFinished, test } from "vitest";
import { compiler, run, watched, write_files } from "../../heron.ts";

const echo = `use std/http/h1 as h1
use std/protocol/ip
use std/protocol/websocket as ws
use std/system/tcp

Talk = Asking h1.Reader ⊎ Open ws.Socket ⊎ Over

main : List Text → Task 𝟙 ✗ Text needs listen_at, listening_place, accept, receive_bytes, send_bytes, print
  _ ⇒
    ← opened () ▷ (✗ e ✗ net_explained e)

opened : 𝟙 → Task 𝟙 ✗ NetError needs listen_at, listening_place, accept, receive_bytes, send_bytes, print
  _ ⇒
    door  ← Place loopback_v4 0 @ listen_at
    place ← door @ listening_place
    ← ((place ▷ (Some p ↦ decimal p.port; None ↦ "?")) ⧺ "\\n") @ print
    near  ← door @ accept
    ← talked near (Asking (h1.request_reader h1.usual_limits))

talked : Connection × Talk → Task 𝟙 ✗ NetError needs receive_bytes, send_bytes
  _, Over ⇒ ! ()
  near, talk ⇒
    more ← near @ receive_bytes
    ← answered near talk more

answered : Connection × Talk × Maybe (Array Byte) → Task 𝟙 ✗ NetError needs receive_bytes, send_bytes
  _, _, None           ⇒ ! ()
  near, talk, Some b  ⇒
    (talk, out) = turned talk b
    ← (near, out) @ send_bytes
    ⇒ talked near talk

turned : Talk × Array Byte → Talk × Array Byte
  Asking reader, b  ↦ h1.read_more reader b ▷ (
      reader, h1.RequestHead request _ _ ∷ _ ↦ ws.wanted_by request ▷ (
          wanted ↦ ws.answer_to wanted (Some "echo") ws.NegotiateCompression ▷ (response, packing ↦ (Open (ws.web_server ws.usual_limits packing), h1.response_bytes response ▷ (b ↦ b; ✗ _ ↦ [])));
          ✗ ws.NotWebSocket _ ↦ (Over, []));
      reader, _ ↦ (Asking reader, []))
  Open socket, b    ↦ ws.read_more socket b ▷ (socket, events, out ↦ fold events (Open socket, out) heard)
  Over, _           ↦ (Over, [])

heard : (Talk × Array Byte) × ws.Event → Talk × Array Byte
  (Open socket, out), ws.Said "close"  ↦ sent socket out (ws.close socket 3000 "as asked" ▷ (r ↦ Some r; ✗ ws.NotNow _ ↦ None))
  (Open socket, out), ws.Said t        ↦ sent socket out (ws.send_text socket t ▷ (r ↦ Some r; ✗ ws.NotNow _ ↦ None))
  (Open socket, out), ws.Sent b        ↦ sent socket out (ws.send_bytes socket b ▷ (r ↦ Some r; ✗ ws.NotNow _ ↦ None))
  (_, out), ws.Closed _ _               ↦ (Over, out)
  (_, out), ws.Broken _ _               ↦ (Over, out)
  state, _                             ↦ state

sent : ws.Socket × Array Byte × Maybe (ws.Socket × Array Byte) → Talk × Array Byte
  _, out, Some (socket, b)  ↦ (Open socket, out ⧺ b)
  socket, out, None         ↦ (Open socket, out)
`;

describe.each(["debug", "release"])("a WebSocket server for Node's client in a %s build", (profile) => {
  test("texts and bytes come back whole and packed, and both sides close", async () => {
    const root = write_files({ "main.heron": echo });
    expect(run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`)).toMatchObject({ status: 0, stderr: "" });
    const port = await watched(`${root}/program`, []).until("\n");
    const socket = new WebSocket(`ws://127.0.0.1:${port}`, ["echo"]);
    socket.binaryType = "arraybuffer";
    onTestFinished(() => socket.close());
    await once(socket, "open");
    expect([socket.protocol, socket.extensions]).toEqual(["echo", expect.stringContaining("permessage-deflate")]);
    const texts = ["", "é😀", "again and again ".repeat(20_000), "again and again"];
    const numbers = Uint8Array.from({ length: 70_001 }, (_, index) => (index * index) % 251);
    const seen: Array<unknown> = [];
    const all = new Promise<void>((resolve) => {
      socket.addEventListener("message", ({ data }) => {
        seen.push(data);
        if (seen.length === texts.length + 1) resolve();
      });
    });
    texts.forEach((text) => socket.send(text));
    socket.send(numbers);
    await all;
    expect(seen.slice(0, -1)).toEqual(texts);
    expect(Buffer.from(seen.at(-1) as ArrayBuffer).equals(Buffer.from(numbers))).toBe(true);
    socket.send("close");
    const [closed] = await once(socket, "close");
    expect(closed).toMatchObject({ code: 3000, reason: "as asked", wasClean: true });
  });
});
