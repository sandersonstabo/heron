import { join } from "node:path";
import { expect, test } from "vitest";
import { build, watched, write_files } from "../heron.ts";

test("a server answers with pages, JSON and queries that keep values apart from code", async () => {
  const root = write_files({
    "page.html": `<html><body><h1>⟨title : Text⟩</h1><ul>⟨names : List Text ↦ map names row⟩</ul></body></html>`,
    "app.heron": `use std/language/html
use html "page.html" as page
use std/protocol/http
use std/format/json
use std/language/sql

main : List Text ⇝¹ 𝟙 ✗ Text needs listen, accept, receive, send, close, print
  _ ⇒
    door ← ("127.0.0.1", 18241) @ listen ▷ (✗ e ✗ net_explained e)
    ← "open\\n" @ print
    ← (serving door given respond = answered) ▷ (✗ e ✗ net_explained e)

answered : Request ⇝¹ Response
  request ⇒ ! routed request.path request

routed : Text × Request → Response
  "/", _           ↦ html_response 200 (page "Guests" ["Ada <3", "Bo"])
  "/echo", request  ↦ json_response 200 json⟦{"query": ⟨map request.query (k, v ↦ json⟦[⟨k⟩, ⟨v⟩]⟧)⟩, "body": ⟨request.body⟩}⟧
  "/sql", request  ↦ text_response 200 (join [t, decimal (#values)] ";")   where (t, values) = sql_text (named (header request.query "name") [1, 2])
  _, _             ↦ not_found

named : Maybe Text × List ℤ → Query
  name, ids ↦ sql⟦select id from users where ⟨name ▷ (Some n ↦ sql⟦name = ⟨n⟩⟧; None ↦ sql⟦true⟧)⟩ and id in ⟨ids⟩⟧

row : Text → Html
  name ↦ html⟦<li>⟨name⟩</li>⟧
`,
  });
  const server = watched(build(join(root, "app.heron"), "build"), []);
  await server.until("open");
  const get = (path: string, body?: string) => fetch(`http://127.0.0.1:18241${path}`, body === undefined ? {} : { method: "POST", body }).then(async (answer) => [answer.status, await answer.text()]);
  expect(await get("/")).toEqual([200, "<!doctype html><html><body><h1>Guests</h1><ul><li>Ada &lt;3</li><li>Bo</li></ul></body></html>"]);
  const long = "é".repeat(40_000);
  expect(await get("/echo?a=1&b=%C3%A9+x", long)).toEqual([200, JSON.stringify({ query: [["a", "1"], ["b", "é x"]], body: long })]);
  expect(await get("/sql?name=x'--")).toEqual([200, "select id from users where (name = $1) and id in ($2, $3);3"]);
  expect((await Promise.all(Array.from({ length: 50 }, () => get("/nope")))).every(([status]) => status === 404)).toBe(true);
});
