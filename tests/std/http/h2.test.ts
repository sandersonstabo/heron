import { once } from "node:events";
import { connect, constants, type ClientHttp2Session, type ClientHttp2Stream, type IncomingHttpHeaders } from "node:http2";
import { describe, expect, onTestFinished, test } from "vitest";
import { compiler, run, watched, write_files } from "../../heron.ts";

const echo = `use std/data/bytes (joined)
use std/data/map as m
use std/http/fields
use std/protocol/options
use std/http/h2 as h2
use std/http/message
use std/protocol/ip
use std/system/tcp

Server = Server {h : h2.H2, bodies : m.Map ℤ (List (Array Byte)), asks : m.Map ℤ Ask, out : List (Array Byte)}

main : List Text → Task 𝟙 ✗ Text needs listen_at, listening_place, accept, receive_bytes, send_bytes, print
  _ ⇒
    ← opened () ▷ (✗ e ✗ net_explained e)

opened : 𝟙 → Task 𝟙 ✗ NetError needs listen_at, listening_place, accept, receive_bytes, send_bytes, print
  _ ⇒
    door  ← Place loopback_v4 0 @ listen_at
    place ← door @ listening_place
    ← ("port " ⧺ (place ▷ (Some p ↦ decimal p.port; None ↦ "?")) ⧺ "\\n") @ print
    near  ← door @ accept
    ← served near (greeted (h2.h2_server (h2.usual_settings {window = 70000, total = 100000})))

greeted : h2.H2 × Array Byte → Server
  h, b ↦ Server {h, bodies = m.empty, asks = m.empty, out = [b]}

served : Connection × Server → Task 𝟙 ✗ NetError needs receive_bytes, send_bytes
  near, server ⇒
    ← (near, joined (reverse server.out)) @ send_bytes
    more ← near @ receive_bytes
    ← answered near (server {out = []}) more

answered : Connection × Server × Maybe (Array Byte) → Task 𝟙 ✗ NetError needs receive_bytes, send_bytes
  _, _, None             ⇒ ! ()
  near, server, Some b  ⇒
    ⇒ served near (h2.read_more server.h b ▷ (h, events, out ↦ fold events (server {h, out = [out]}) heard))

heard : Server × h2.Event → Server
  server, h2.Requested id ask  ↦ server {asks = m.put server.asks id ask, bodies = m.put server.bodies id []}
  server, h2.Content id b      ↦ with_bytes (server {bodies = m.changed server.bodies id [] (bs ↦ b ∷ bs)}) (h2.consumed server.h id (#b))
  server, h2.Done id           ↦ m.find server.asks id ▷ (Some ask ↦ replied server id ask (joined (reverse (m.find server.bodies id ▷ (Some bs ↦ bs; None ↦ [])))); None ↦ server)
  server, _                    ↦ server

with_bytes : Server × (h2.H2 × Array Byte) → Server
  server, (h, b) ↦ server {h, out = b ∷ server.out}

replied : Server × ℤ × Ask × Array Byte → Server
  server, id, ask, body ↦ ask.path ▷ (
      "/stop" ↦ with_bytes server (h2.reset server.h id 11);
      "/push" ↦ h2.promise server.h id (ask {path = "/pushed", method = "GET"}) ▷ (h, other, b ↦ whole (whole (server {h, out = b ∷ server.out}) other (bytes "pushed")) id (bytes "asked"); ✗ h2.NotNow why ↦ whole server id (bytes why));
      _ ↦ echoed server id ask body ▷ (server ↦ server; ✗ h2.NotNow _ ↦ server))

whole : Server × ℤ × Array Byte → Server
  server, id, b ↦ (h2.send_head server.h id (Response {status = 200, fields = []}) MoreComing ▷ (h, head ↦ h2.send_content h id b FinalPiece ▷ (h, rest ↦ server {h, out = rest ∷ head ∷ server.out}))) ▷ (server ↦ server; ✗ h2.NotNow _ ↦ server)

echoed : Server × ℤ × Ask × Array Byte → Server ✗ h2.NotNow
  server, id, ask, body ↦
      with_bytes server (h2.send_head server.h id (Response {status = 200, fields = [("x-path", ask.path), ("Connection", "gone")]}) MoreComing) ▷ (server ↦
      with_bytes server (h2.send_content server.h id body MoreComing) ▷ (server ↦
      with_bytes server (h2.send_trailers server.h id [("x-size", decimal (#body))])))
`;

interface Answer {
  readonly status: number | undefined;
  readonly headers: IncomingHttpHeaders;
  readonly body: Buffer;
  readonly trailers: IncomingHttpHeaders;
}

const answer_of = async (stream: ClientHttp2Stream): Promise<Answer> => {
  const pieces: Array<Buffer> = [];
  const seen: { headers: IncomingHttpHeaders; trailers: IncomingHttpHeaders } = { headers: {}, trailers: {} };
  stream.on("response", (headers) => (seen.headers = headers));
  stream.on("push", (headers) => (seen.headers = headers));
  stream.on("trailers", (trailers) => (seen.trailers = trailers));
  stream.on("data", (piece: Buffer) => pieces.push(piece));
  await once(stream, "end");
  const status = seen.headers[":status"];
  return { status: Number(status), headers: seen.headers, body: Buffer.concat(pieces), trailers: seen.trailers };
};

const ask = (session: ClientHttp2Session, path: string, body: Buffer): ClientHttp2Stream => {
  const stream = session.request({ ":path": path, ":method": "POST" });
  stream.end(body);
  return stream;
};

describe.each(["debug", "release"])("an HTTP/2 server for Node's client in a %s build", (profile) => {
  const root = write_files({ "main.heron": echo });
  const opened = async (): Promise<ClientHttp2Session> => {
    expect(run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`)).toMatchObject({ status: 0, stderr: "" });
    const port = await watched(`${root}/program`, []).until("\n");
    const session = connect(`http://127.0.0.1:${port.replaceAll(/\D/g, "")}`);
    onTestFinished(() => session.destroy());
    return session;
  };

  test("many large bodies at once come back whole, through windows smaller than they are", async () => {
    const session = await opened();
    const bodies = Array.from({ length: 12 }, (_, index) => Buffer.alloc(index * 30_011, `${index}-`));
    const answers = await Promise.all(bodies.map((body, index) => answer_of(ask(session, `/${index}`, body))));
    answers.forEach((answer, index) => {
      expect(answer).toMatchObject({ status: 200, headers: { "x-path": `/${index}` }, trailers: { "x-size": `${index * 30_011}` } });
      expect(answer.headers).not.toHaveProperty("connection");
      expect(answer.body.equals(bodies[index] ?? Buffer.alloc(0))).toBe(true);
    });
  });

  test("a stream that is reset leaves the others alone", async () => {
    const session = await opened();
    const stopped = ask(session, "/stop", Buffer.from("x"));
    const other = answer_of(ask(session, "/other", Buffer.from("y")));
    await once(stopped, "error").catch(() => undefined);
    expect(stopped.rstCode).toBe(constants.NGHTTP2_ENHANCE_YOUR_CALM);
    expect((await other).body.toString()).toBe("y");
  });

  test("a promised answer comes on a stream of its own", async () => {
    const session = await opened();
    const pushed = new Promise<readonly [string | undefined, Answer]>((resolve) => {
      session.once("stream", (stream, headers) => {
        void answer_of(stream).then((answer) => resolve([headers[":path"], answer]));
      });
    });
    const asked = await answer_of(ask(session, "/push", Buffer.alloc(0)));
    const [path, answer] = await pushed;
    expect([asked.body.toString(), path, answer.body.toString()]).toEqual(["asked", "/pushed", "pushed"]);
  });
});
