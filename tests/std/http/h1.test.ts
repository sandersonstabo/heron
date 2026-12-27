import { describe, expect, test } from "vitest";
import { compiler, run, write_files } from "../../heron.ts";

const program = `use std/http/h1
use std/http/message
use std/encoding/hex
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

answered : Text → Text
  line ↦ split line " " ▷ (kind ∷ parts ↦ told (started kind) (map parts pieces) ""; _ ↦ "?")

started : Text → Reader
  "req"  ↦ request_reader usual_limits
  w      ↦ expecting (expecting (response_reader usual_limits) w) "GET"

pieces : Text → Array Byte
  t ↦ from_hex t ▷ (b ↦ b; ✗ _ ↦ [])

told : Reader × List (Array Byte) × Text → Text
  r, [], found         ↦ found ⧺ join (map (read_end r) shown) ""
  r, b ∷ rest, found  ↦ read_more r b ▷ (r, events ↦ told r rest (found ⧺ join (map events shown) ""))

shown : Event → Text
  RequestHead (Request m t fields) _ v  ↦ "R|" ⧺ m ⧺ "|" ⧺ t ⧺ "|" ⧺ decimal v ⧺ shown_fields fields ⧺ ";"
  ResponseHead (Response s fields) _ v  ↦ "A|" ⧺ decimal s ⧺ "|" ⧺ decimal v ⧺ shown_fields fields ⧺ ";"
  Content b                             ↦ "C" ⧺ to_hex b ⧺ ";"
  Trailers fields                       ↦ "T" ⧺ shown_fields fields ⧺ ";"
  Done                                  ↦ "D;"
  Broken n why ↦ "!" ⧺ decimal n ⧺ " " ⧺ why
  Passed b                              ↦ "P" ⧺ to_hex b ⧺ ";"

shown_fields : List Field → Text
  fields ↦ join (map fields (a, b ↦ "|" ⧺ a ⧺ "=" ⧺ b)) ""
`;

const hex = (text: string): string => Buffer.from(text, "latin1").toString("hex");

const joined_content = (events: string): string =>
  events.replaceAll(/(?:C[0-9a-f]+;)+/g, (run) => `C${run.replaceAll(/[C;]/g, "")};`);

const head = (...lines: ReadonlyArray<string>): string => `${lines.join("\r\n")}\r\n\r\n`;

const messages: ReadonlyArray<readonly [string, string, string]> = [
  [
    "req",
    `${head("POST /a HTTP/1.1", "Host: x", "Content-Length: 5")}hello${head("GET /b HTTP/1.1", "Host:y")}`,
    `R|POST|/a|1|Host=x|Content-Length=5;C${hex("hello")};D;R|GET|/b|1|Host=y;D;`,
  ],
  [
    "req",
    `${head("PUT / HTTP/1.1", "Host: x", "Transfer-Encoding: chunked")}4;a=b\r\nwiki\r\nA\r\n0123456789\r\n0\r\nX-Sum:  7 \r\n\r\n`,
    `R|PUT|/|1|Host=x|Transfer-Encoding=chunked;C${hex("wiki0123456789")};T|X-Sum=7;D;`,
  ],
  [
    "HEAD",
    `${head("HTTP/1.1 100 Continue")}${head("HTTP/1.1 200 OK", "Content-Length: 9")}${head("HTTP/1.1 200 OK")}to the end`,
    `A|100|1;D;A|200|1|Content-Length=9;D;A|200|1;C${hex("to the end")};D;`,
  ],
];

const refused: ReadonlyArray<readonly [string, string]> = [
  [
    head("POST / HTTP/1.1", "Host: x", "Content-Length: 5", "Transfer-Encoding: chunked"),
    "400 the size of the body is said in two ways",
  ],
  [
    head("POST / HTTP/1.1", "Host: x", "Content-Length: 5", "Content-Length: 6"),
    "400 the size of the body is not a number",
  ],
  [
    head("POST / HTTP/1.1", "Host: x", "Content-Length: +5"),
    "400 the size of the body is not a number",
  ],
  [
    head("GET / HTTP/1.1", "Host : x"),
    "400 the name of a field is not allowed",
  ],
  [
    head("GET / HTTP/1.1", "Host: x", "A: b", " folded"),
    "400 a field has no `:`",
  ],
  [head("GET / HTTP/1.1"), "400 a request has one `Host`"],
];

describe.each(["debug", "release"])("HTTP/1 messages in a %s build", (profile) => {
  const root = write_files({ "main.heron": program });
  const answered = (lines: ReadonlyArray<string>): ReadonlyArray<string> => {
    expect(
      run(compiler(), "", "build", `--profile=${profile}`, `${root}/main.heron`, `${root}/program`),
    ).toMatchObject({ status: 0, stderr: "" });
    return run(`${root}/program`, lines.join("\n")).stdout.split("\n");
  };

  test("a message gives the same events wherever the network cuts it", () => {
    const cuts = messages.flatMap(([kind, sent, events]) =>
      Array.from({ length: sent.length + 1 }, (_, at) => ({
        line: `${kind} ${hex(sent.slice(0, at))} ${hex(sent.slice(at))}`,
        events,
      })),
    );
    expect(answered(cuts.map((cut) => cut.line)).map(joined_content)).toEqual(
      cuts.map((cut) => cut.events),
    );
  });

  test("a message that two readers could cut in different ways is refused", () => {
    expect(answered(refused.map(([sent]) => `req ${hex(sent)}`))).toEqual(
      refused.map(([, why]) => `!${why}`),
    );
  });
});
