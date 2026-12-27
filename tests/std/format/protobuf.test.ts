import { describe, expect, test } from "vitest";
import { profiles, ran } from "./ran.ts";

const source = `use std/format/protobuf
use std/format/protobuf/schema
use std/format/json (json_text, plain_json)
use std/format/plain
use std/format/scan
use std/encoding/hex
use std/text/text (split)

Line  = Line {name : Text, amount : ℤ}
Order = Order {id : ℤ, line : List Line, colour : Text, note : Maybe Text, stock : List (Text × ℤ)}

main : Text → Text
  t ↦ split t "\\u{1}" ▷ ([proto, contents] ↦ read_with proto (split contents " "); _ ↦ "")

read_with : Text × List Text → Text
  proto, contents ↦ schema proto ▷ (s ↦ join (map contents (w ↦ answered s w)) "\\n"; ✗ UnknownType w ↦ "no " ⧺ w; ✗ BadText {line, column, reason} ↦ decimal line ⧺ ":" ⧺ decimal column ⧺ " " ⧺ reason)

answered : Schema × Text → Text
  s, w ↦ message_plain s "shop.Order" (from_hex w ▷ (b ↦ b; ✗ _ ↦ [])) ▷ (p ↦ json_text (plain_json p) ⧺ " " ⧺ again s w; ✗ BadData at why ↦ decimal at ⧺ " " ⧺ why; ✗ UnknownType w ↦ w)

again : Schema × Text → Text
  s, w ↦ typed s (from_hex w ▷ (b ↦ b; ✗ _ ↦ [])) ▷ (o ↦ encode s "shop.Order" o shape ▷ (b ↦ to_hex b; ✗ Unfit path why ↦ join path "." ⧺ " " ⧺ why; ✗ UnknownType w ↦ w); ✗ _ ↦ "not read")

typed : Schema × Array Byte → Order ✗ BadData ⊎ UnknownType ⊎ Unfit
  s, b ↦ decode s "shop.Order" b shape
`;

const proto = `syntax = "proto3";
package shop;
message Order {
  sint64 id = 1;
  repeated Line line = 2; // one for each thing
  Colour colour = 3;
  optional string note = 4;
  map<string, uint32> stock = 5;
  repeated int32 marks = 6;
  message Line { string name = 1; int32 amount = 2; }
}
enum Colour { RED = 0; BLUE = 2; }
`;

const read = (profile: string, schema: string, ...contents: ReadonlyArray<string>): ReadonlyArray<string> =>
  ran(profile, source, `${schema}\u0001${contents.join(" ")}`).split("\n");

describe.each(profiles)("Protocol buffers in a %s build", (profile) => {
  test("reads messages by a schema into a type, and writes them back", () => {
    const content = "08031207" + "0a0370656e1002" + "12050a03696e6b" + "1802" + "2200" + "2a050a01611005" + "2a050a01611007";
    expect(read(profile, proto, content, "3202ac023203010203", "120210", "0a00")).toEqual([
      `{"id":-2,"line":[{"name":"pen","amount":2},{"name":"ink","amount":0}],"colour":"BLUE","note":"","stock":[["a",7]],"marks":[]} 080312070a0370656e100212050a03696e6b180222002a050a01611007`,
      `{"id":0,"line":[],"colour":"RED","stock":[],"marks":[300,1,2,3]} `,
      "0 the content ends too early",
      `{"id":0,"line":[],"colour":"RED","stock":[],"marks":[]} `,
    ]);
  });

  test("shows what is wrong in a schema", () => {
    expect(read(profile, proto.replace("= 2; // one", "= 1; // one"))).toEqual(["5:17 the number 1 is already taken"]);
    expect(read(profile, proto.replace("Colour colour", "Color colour"))).toEqual(["no Color"]);
  });
});
