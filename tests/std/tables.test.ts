import { inflateSync } from "node:zlib";
import { describe, expect, test } from "vitest";
import { asked, built, damaged, profiles } from "./built.ts";

const shown = `shown : Columns → Text
  t ↦ join (lists.zip_with t.fields t.cells (f, c ↦ f.name ⧺ "=" ⧺ cells_shown c)) ";"

cells_shown : Cells → Text
  trust finishes
  c ↦ join (map (list_of (array_by c.size (i ↦ i))) (i ↦ is_there c i ▷ (True ↦ value_shown c.values i; False ↦ "-"))) ","

value_shown : Values × ℤ → Text
  trust finishes
  Flags a, i                ↦ item_at a i ▷ (True ↦ "yes"; False ↦ "no")
  Wholes a, i               ↦ decimal (item_at a i)
  Fractions a, i            ↦ show_float (item_at a i)
  Texts a, i                ↦ "'" ⧺ item_at a i ⧺ "'"
  Blobs a, i                ↦ to_hex (item_at a i)
  Lists starts items, i     ↦ "[" ⧺ cells_shown (cut items (item_at starts i) (item_at starts (i + 1) - item_at starts i)) ⧺ "]"
  Records parts, i          ↦ "{" ⧺ join (map parts (p ↦ cells_shown (cut p i 1))) "," ⧺ "}"
  Chosen which at parts, i  ↦ decimal (item_at which i) ⧺ ":" ⧺ (lists.item parts (item_at which i) ▷ (Some p ↦ cells_shown (cut p (item_at at i) 1); None ↦ "?"))
  _, _                      ↦ "?"
`;

const sample = `
sample : 𝟙 → Columns ✗ BadPack
  _ ↦ columns [
      (field "n" (Whole {bits = 64, signed = True}), with_gaps (cells (Wholes [1, 0, -9223372036854775808])) [True, False, True]),
      (field "x" (Fraction 16), cells (Fractions [0.5, -2, 65504])),
      (field "d" (Decimal {digits = 40, places = 2}), cells (Wholes [10^39, -1, 0])),
      (field "l" (Rows (field "item" Letters)), with_gaps (cells (Lists {starts = [0, 2, 2, 3], items = with_gaps (cells (Texts ["a", "", "ø"])) [True, False, True]})) [True, False, True]),
      (field "r" (Record [field "p" Flag, field "q" (Fixed 2)]), cells (Records [cells (Flags [True, False, True]), cells (Blobs [[1, 2], [3, 4], [5, 6]])]))]
`;

const arrow_program = `use std/format/arrow as arrow
use std/format/arrow (Style, Codec)
use std/format/columns
use std/compress/output
use std/data/array
use std/data/list as lists
use std/encoding/hex
use std/number/float
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

answered : Text → Text
  line ↦ split line " " ▷ ([name, a] ↦ from_hex a ▷ (b ↦ told name b ▷ (x ↦ x; ✗ TooLarge _ ↦ "too large"; ✗ _ ↦ "refused"); ✗ _ ↦ "?"); _ ↦ "?")

told : Text × Array Byte → Text ✗ BadPack
  "read", b     ↦ shown (arrow.read b 10000)
  "little", b   ↦ shown (arrow.read b 100)
  "file", _     ↦ to_hex (arrow.write_file (sample ()))
  "stream", _   ↦ to_hex (arrow.write_stream (sample ()))
  "packed", _   ↦ to_hex (sample () ▷ (t ↦ arrow.write_stream_with [t, t] (Style {codec = Zstd, coded = []})))
  "coded", _    ↦ to_hex (arrow.write_file_with [words ["b", "a"], words ["a", "c", "b"]] (Style {codec = Lz4, coded = ["w"]}))
  "choice", _   ↦ to_hex (arrow.write_file (columns [(field "c" (Choice [(3, field "a" (Whole {bits = 8, signed = True})), (9, field "b" Letters)]), cells (Chosen {which = [1, 0, 1], places = [1, 0, 0], choices = [cells (Wholes [7]), cells (Texts ["x", "y"])]}))]))
  "small", _    ↦ to_hex (arrow.write_file (columns [(field "n" (Whole {bits = 8, signed = True}), cells (Wholes [128]))]))
  "gaps", _     ↦ to_hex (arrow.write_file (columns [((field "n" Letters) {optional = False}, with_gaps (cells (Texts ["a", ""])) [True, False])]))
  _, _          ↦ "?"

words : List Text → Columns ✗ BadPack
  found ↦ columns [(field "w" Letters, cells (Texts (array_of found)))]
${sample}
${shown}`;

const sample_shown = "n=1,-,-9223372036854775808;x=0.5,-2.0,65504.0;d=1000000000000000000000000000000000000000,-1,0;l=['a',-],-,['ø'];r={yes,0102},{no,0304},{yes,0506}";

const from_pyarrow = inflateSync(Buffer.from("eNp1U81OwkAQnoUWKlZsYmOKNrFBDxy5euPgwYuJR29SQyMmBEwp4LHhKTx79gF8CI8eeAwPnq0z22ndbmCT7deZne+bn26zLMueBYADtFpgQwNMsPANlzDAQNj8ZhlhHfcP7j5ust+Ri0EecT32AePyKVrR+zdyv/K4Y4rx+byGe4Q7YN14MQUf4xxwMXsDmlgJVZXXJWp6jgblCCeLaA4wlvogHMkgPmh8kHxf4Vt5zvtoOppD2QuIQLK8sgbS4xpMF59XXLPa62oWj3JNS3roaUvbxt2UdqFtQD5TTJd9ILqsY2POfPK25ELNkP1ew/9S9R3J8RGNknPHPbo8XyhrzHPWYfc6Z+wxdpQzoekB9ye1uzfecLBGM90aWqvGoZk+hMo5zWEo1DmcVOdQN+S8LaGqttHncucOWgCffC97PBtDq19smcee4vM0vGAcaH0X9hnjUDsv7FPGVNN9Zbxk3DD2FQ1TqV8o92zbXHfZOl9UvwOa6QFA8d+XfvIdYXAqND2rGodmWlfLMqrnaKZNkL/Uzvz76jzZ38XXN+p/Pp7FCbLWdBHDIInacGhC61a/t50qH82Uol+SYDKbPkZxkIzDaZCsoskyKu4b4R9V5GnS", "base64"));

describe.each(profiles)("Arrow in a %s build", (profile) => {
  const nothing = Buffer.from("00", "hex");
  const ask = (name: string, content: Buffer): string => asked(built(arrow_program, profile), [[name, content]])[0] ?? "";
  const made = (name: string): Buffer => Buffer.from(ask(name, nothing), "hex");

  test("files and streams give back what was written", () => {
    expect(ask("read", made("file"))).toBe(sample_shown);
    expect(ask("read", made("stream"))).toBe(sample_shown);
  });

  test("batches are joined, with the starts of their rows moved", () => {
    const doubled = sample_shown.split(";").map((column) => `${column},${column.slice(2)}`).join(";");
    expect(ask("read", made("packed"))).toBe(doubled);
  });

  test("words from a dictionary come back as words", () => {
    expect(ask("read", made("coded"))).toBe("w='b','a','a','c','b'");
  });

  test("the places of a choice are written in turn", () => {
    expect(ask("read", made("choice"))).toBe("c=1:'y',0:7,1:'x'");
  });

  test("a stream of pyarrow with a dictionary, runs, views and packed buffers is read", () => {
    expect(ask("read", from_pyarrow)).toBe("word='b',-,'a','b';run=7,7,7,-1;view='short','a text longer than twelve',-,''");
    expect(ask("little", from_pyarrow)).toBe("too large");
  });

  test("values that do not suit their kind are not written", () => {
    expect([ask("small", nothing), ask("gaps", nothing)]).toEqual(["refused", "refused"]);
  });

  test("damaged content is refused or read, and never stops the program", () => {
    const questions = [...damaged(made("file")), ...damaged(from_pyarrow)].map((part) => ["read", part] as const);
    expect(asked(built(arrow_program, profile), questions)).toHaveLength(questions.length);
  });
});
