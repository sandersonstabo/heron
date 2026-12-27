import { describe, expect, test } from "vitest";
import { profiles, ran } from "./ran.ts";

const source = `use std/format/avro
use std/format/avro/schema
use std/format/json (json_text, plain_json)
use std/format/plain
use std/format/scan
use std/encoding/hex
use std/number/integer (hex)
use std/text/text (split)

Line  = Line {name : Text, amount : ℤ}
Order = Order {id : ℤ, note : Maybe Text, colour : Text, lines : List Line}

main : Text → Text
  t ↦ join (map (split t "\\n") (line ↦ answered (split line "\\t"))) "\\n"

raw : Text → Array Byte
  w ↦ from_hex w ▷ (b ↦ b; ✗ _ ↦ [])

answered : List Text → Text
  t ↦ told t ▷ (made ↦ made; ✗ BadSchema why ↦ why; ✗ BadData at why ↦ decimal at ⧺ " " ⧺ why; ✗ Unfit path why ↦ join path "." ⧺ " " ⧺ why)

told : List Text → Text ✗ BadSchema ⊎ BadData ⊎ Unfit
  ["canonical", s] ↦ avro_schema s ▷ (s ↦ canonical_text s ⧺ " " ⧺ hex (fingerprint s))
  ["typed", s, b] ↦ avro_schema s ▷ (s ↦ order s (raw b) ▷ (o ↦ decimal o.id ⧺ o.colour ⧺ " " ⧺ to_hex (encode s o shape)))
  ["value", s, b] ↦ value_at (avro_schema s) (raw b) 0 ▷ (p, _ ↦ json_text (plain_json p))
  ["file", s, b] ↦ rows_of (open_avro_as (avro_schema s) (raw b)) ▷ (rows ↦ json_text (plain_json (Row rows)))
  ["packed", codec, b] ↦ open_avro (raw b) ▷ (f ↦ read_avro (avro_bytes f.schema (read_avro (raw b)) codec) ▷ (rows ↦ json_text (plain_json (Row rows))))
  _ ↦ "?"

order : AvroSchema × Array Byte → Order ✗ BadData ⊎ Unfit
  s, b ↦ decode s b shape

rows_of : AvroFile → List Plain ✗ BadData
  f ↦ next_rows f ▷ (Some (rows, _) ↦ rows; None ↦ [])
`;

const schema = JSON.stringify({
  type: "record", name: "Order", namespace: "shop", doc: "One order",
  fields: [
    { name: "id", type: "long" },
    { name: "note", type: ["null", "string"], default: null },
    { name: "colour", type: { type: "enum", name: "Colour", symbols: ["RED", "BLUE"] } },
    { name: "lines", type: { type: "array", items: { type: "record", name: "Line", fields: [{ name: "name", type: "string" }, { name: "amount", type: "int" }] } } },
  ],
});

const header = `4f626a0104146176726f2e636f6465630c736e61707079166176726f2e736368656d61${(() => {
  const size = Buffer.byteLength(schema) * 2;
  return Buffer.from([(size % 128) + 128, size >> 7]).toString("hex");
})()}${Buffer.from(schema).toString("hex")}00`;

const file = `${header}${"00".repeat(16)}042e1140050204c3a902020670656e040012000000715ed45a${"00".repeat(16)}`;
const rows = `[{"id":-3,"note":"é","colour":"BLUE","lines":[{"name":"pen","amount":2}]},{"id":9,"note":null,"colour":"RED","lines":[]}]`;

const answers = (profile: string, ...asked: ReadonlyArray<ReadonlyArray<string>>): ReadonlyArray<string> =>
  ran(profile, source, asked.map((parts) => parts.join("\t")).join("\n")).split("\n");

describe.each(profiles)("Avro in a %s build", (profile) => {
  test("reads values by their schema into a type, and writes them back", () => {
    expect(answers(profile, ["canonical", schema], ["canonical", '{"type":"int"}'], ["typed", schema, "050204c3a902020670656e0400"])).toEqual([
      `{"name":"shop.Order","type":"record","fields":[{"name":"id","type":"long"},{"name":"note","type":["null","string"]},{"name":"colour","type":{"name":"shop.Colour","type":"enum","symbols":["RED","BLUE"]}},{"name":"lines","type":{"type":"array","items":{"name":"shop.Line","type":"record","fields":[{"name":"name","type":"string"},{"name":"amount","type":"int"}]}}}]} f5266148d63423d0`,
      '"int" 7275d51a3f395c8f',
      "-3BLUE 050204c3a902020670656e0400",
    ]);
  });

  test("reads a packed file, also as another schema wants it, and writes every packing", () => {
    const wanted = JSON.stringify({
      type: "record", name: "Order",
      fields: [{ name: "number", aliases: ["id"], type: "double" }, { name: "colour", type: { type: "enum", name: "Colour", symbols: ["OTHER", "RED"], default: "OTHER" } }, { name: "paid", type: "boolean", default: true }],
    });
    expect(answers(profile, ["file", wanted, file], ...["null", "deflate", "snappy", "zstandard"].map((codec) => ["packed", codec, file]))).toEqual([
      '[{"number":-3.0,"colour":"OTHER","paid":true},{"number":9.0,"colour":"RED","paid":true}]',
      rows, rows, rows, rows,
    ]);
  });

  test("refuses what does not fit, and counts that no input can back", () => {
    const nulls = '{"type":"array","items":"null"}';
    expect(answers(profile, ["value", nulls, "feffffffffffffffff0100"], ["value", '["null","int"]', "04"], ["value", '["int","int"]', "00"], ["value", '{"type":"array","items":"Order"}', "00"], ["file", '"string"', file], ["packed", "null", file.replace("715ed45a", "715ed45b")])).toEqual([
      "0 this block says that it holds more than there are bytes",
      "0 this union has no such branch",
      "a union cannot hold `int` twice",
      "there is no type `Order`",
      expect.stringMatching(/^\d+ the wanted schema has another type here, in this block$/u),
      expect.stringMatching(/^\d+ the check sum of this block is wrong$/u),
    ]);
  });
});
