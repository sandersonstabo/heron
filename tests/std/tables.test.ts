import { inflateSync } from "node:zlib";
import { describe, expect, test } from "vitest";
import { asked, built, damaged, profiles } from "./built.ts";

const shown = `shown : Columns → Text
  t ↦ join (lists.zip_with t.fields t.cells (f, c ↦ f.name ⧺ "=" ⧺ cells_shown c)) ";"

cells_shown : Cells → Text
  trust finishes
  c ↦ join (map (list_of (array_by c.size (i ↦ i))) (i ↦ is_there c i ▷ (True ↦ value_shown c.values i; False ↦ "-"))) ","

rows_shown : Cells × ℤ × ℤ → Text
  trust finishes
  c, from, size ↦ cut c from size ▷ (c ↦ cells_shown c; ✗ _ ↦ "not there")

value_shown : Values × ℤ → Text
  trust finishes
  Flags a, i                ↦ item_at a i ▷ (True ↦ "yes"; False ↦ "no")
  Wholes a, i               ↦ decimal (item_at a i)
  Fractions a, i            ↦ show_float (item_at a i)
  Texts a, i                ↦ "'" ⧺ item_at a i ⧺ "'"
  Blobs a, i                ↦ to_hex (item_at a i)
  Lists starts items, i     ↦ "[" ⧺ rows_shown items (item_at starts i) (item_at starts (i + 1) - item_at starts i) ⧺ "]"
  Records parts, i          ↦ "{" ⧺ join (map parts (p ↦ rows_shown p i 1)) "," ⧺ "}"
  Chosen which at parts, i  ↦ decimal (item_at which i) ⧺ ":" ⧺ (lists.item parts (item_at which i) ▷ (Some p ↦ rows_shown p (item_at at i) 1; None ↦ "?"))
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

const parquet_program = `use std/format/parquet as parquet
use std/format/parquet (Style, Packing, Way)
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
  "read", b      ↦ shown (parquet.read b 100000)
  "little", b    ↦ shown (parquet.read b 100)
  "one", b       ↦ parquet.open b ▷ (p ↦ shown (parquet.group_columns p 1 ["w", "n"] 100000))
  "groups", b    ↦ join (map (parquet.row_groups (parquet.open b)) (g ↦ decimal g.rows)) ","
  "usual", _     ↦ to_hex (parquet.write (sample ()))
  "direct", _    ↦ to_hex (styled GzipPages Direct)
  "deltas", _    ↦ to_hex (styled ZstdPages Deltas)
  "split", _     ↦ to_hex (styled BrotliPages SplitBytes)
  "decimals", _  ↦ to_hex (styled Lz4Pages Decimals)
  "choice", _    ↦ to_hex (parquet.write (columns [(field "c" (Choice [(0, field "a" Letters)]), cells (Chosen {which = [0], places = [0], choices = [cells (Texts ["x"])]}))]))
  _, _           ↦ "?"

styled : Packing × Way → Array Byte ✗ BadPack
  packing, way ↦ sample () ▷ (t ↦ parquet.write_with t (Style {packing, group_rows = 2, page_size = 1, ways = map t.fields (f ↦ (f.name, way))}))
${sample}
${shown}`;

const parquet_from_pyarrow = inflateSync(Buffer.from("eNqlV0tsE0cYnhlvNovrhGDY0W5loRzwyoiAA21CqBap49jBaU0bp8WQKFJlO64DcciTOEQceqg4ca56QBXqqUKoQpUqVRXHqlJ76KHnHjhyqCp66wXR/5/ZXa8fuI1YrXdn/sf3vz6Pkzkxf9bUTcu0luDF4BM1NZPEE5YxQNRlGS9eqouzVA/pkSOwjQx8xjQWPYwqAIiaiQKgkTghqe/TL0YHThJCQVWRAaJ+rBEVa5KlaMWiFYUUoRoB3THz2JJpwEI3Cbw1SElDCPXkeiq0U44s8rGKAi7c5B3ek3qK7ll0r8N2DyxOmCf8jIhf/U+H/Dr/8ErG6rulXs7+1jcAqClzqhN1CDTsuP30lx+/exdAhl6GrvuA31fvRWqTtdn7TdMhGsbUZdlaiq5adFV66yQSl1WvgjJuxrttO5sKHkf9ng6bw0s4VPgEJDECOvgrTlI9pBKMUSAJHenDj7LPDxXG5wdJ0bJFyx4IZZiNYRpoxqSpJtNnqCYs4jdCgfhakmK39y34KBgCfIX37f1ua1kZCWogocq6pV5S/hbQjpvHO9GGSOtiTzq2gNtX3xFByvz5dZZINy266RcofTb79oqZmv3nBLH07epKba1sxkCfZBa9ScwYvptJUkiA6QSsG8jlgos7zdIa17d3TIaKwVqjtla7uWPC95ahU9lzrnjOCnInGS/cO5JIqDYNm2+aIFxOIpXcsSV8enHWMNHCmIpzaLV2+5PdcuNWDeFjSWJFQOIDY7gBqU3ywqOjRhzHZNhj9j2HJKC0pB61oRgzxnX+gMLtGO6BTjY7AR2LQp3uSd12mAZ6RI7ZE0QfAeimhN7hd6nzlDrf0PBZZo/h9MEXHiMIwTU7DMIgPWLnaUP20u8ihSFwg9/hd5xvmdv3zJPJEZmcozO7xBhMNMiwJ3hFgi/yRedhxA0diS0ozuwuME2CwQhltY8o3M7nmnugUzKUbLgJwx70soR+RuF2Hg+4r31UviKcassUXWvxCvkkg1/j15wvB93QidnRFWJPYlfC02tDUkyUWBVecZ5LrD4jI/aM12T+g8F1x+C/GqSbuox/QeF2fkfuHuDAbeduiBkh7jLF3QdR59mh8DnbzV1mh0H6cJdxl7vOX1EXzphwubAryUPnvxnK+BJfch6+4bYd2qFpaLYP15OjjN+ncDt3Y+6BDvJ20gTQYY4y/huF2/l6yH3tU/0V4V7NUcZLvOQ8H3ZDJ307R6Erk4T8H46qMf18uMeYZrwp8a8GOQPa8ceDYGLFxPz8h1ffUb8U1j96Gq8JMS2EKAp1vS9EU2TqYkaIupiuS1kmI8RlXIDhrBS03nAt4GMbzMWUyAmRK4I4O4XCPalH6OxU+tN0Gl1y88XASfnnRBAfn5fGcbWe3k2n1+cgvyZux6X9bGAkcxZXJYjc5/GxeHVivLrWaFSbmQX0L82dV/7F2ZZRUKrnml9cqeRLDUxpWibTCgWbK9gH5dpUzpnAfSbXip8LpLJVma3Fa6tiF+Ofv3EqncZ25PLKvtlhj8vMqlfUZQzh9zlf91PJbmM9aDi9Ip2qrf6JYLksl3WRhS7K+fnaooo3jaFzpbPVtQvNxY8uzFXP7e2KbDbt5Xd5RiLVW/kVgyDyWZFV74P9hQWkDsqz83UVNDCVqcv5z7RANpYvlXaUGv1Pzfr+mXkpvdKrngVELWB+p7Z9e7HSxx5Dvbfv1SMyMpMPbvj1efOq9+r/Wx5IzuNHEec6LftYxX76Sq+fvfmk+Pu214Qm+ue91rSYIi5eJNboRnlr81Zt53R1Y+N0eWtrvTm6W9vavr5+c/Tc+TPjZ8bte/DnUc+b/A0/znPwX9+/mPltyQ==", "base64"));

describe.each(profiles)("Parquet in a %s build", (profile) => {
  const nothing = Buffer.from("00", "hex");
  const ask = (name: string, content: Buffer): string => asked(built(parquet_program, profile), [[name, content]])[0] ?? "";
  const made = (name: string): Buffer => Buffer.from(ask(name, nothing), "hex");

  test.each(["usual", "direct", "deltas", "split", "decimals"])("a file written in the %s way gives back its rows", (name) => {
    expect(ask("read", made(name))).toBe(sample_shown);
  });

  test("rows go into groups that can be read alone, with only the columns asked for", () => {
    expect(ask("groups", made("direct"))).toBe("2,1");
    expect(ask("one", made("direct"))).toBe("n=-9223372036854775808");
  });

  test("a file of pyarrow with differences, a dictionary, rows of records and maps is read", () => {
    expect(ask("read", parquet_from_pyarrow)).toBe(
      "n=5,-,-3,8;w='b','b',-,'a';l=[{1,'x'},-],[],-,[{-,'yz'}];t=1500,2500,-,0;d=-100,10000000000000000000000,-,700;m=[{'k',1}],-,[],[{'q',-}]",
    );
    expect(ask("one", parquet_from_pyarrow)).toBe("n=8;w='a'");
    expect(ask("little", parquet_from_pyarrow)).toBe("too large");
  });

  test("a table with choices is not written", () => {
    expect(ask("choice", nothing)).toBe("refused");
  });

  test("damaged content is refused or read, and never stops the program", () => {
    const questions = [...damaged(made("deltas")), ...damaged(parquet_from_pyarrow)].map((part) => ["read", part] as const);
    expect(asked(built(parquet_program, profile), questions)).toHaveLength(questions.length);
  });
});
