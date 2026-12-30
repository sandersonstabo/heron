import { join } from "node:path";
import { expect, test } from "vitest";
import { build, compiler, run, write_files } from "../../heron.ts";

const types = [
  ["boolean", "Bool", "True"],
  ["bytea", "Array Byte", "[0, 255, 1]"],
  ["int8", "ℤ", "9223372036854775807"],
  ["int2", "ℤ", "-32768"],
  ["int4", "ℤ", "-2147483648"],
  ["text", "Text", "\"Æ猫\""],
  ["varchar", "Text", "\"ok\""],
  ["float8", "F64", "3.125"],
  ["date", "Day", "Day 2024 2 29"],
  ["timestamptz", "Instant", "Instant 1700000000123456000"],
  ["numeric", "Decimal", "Decimal (-123456789012345678901234567890) 7"],
  ["uuid", "Uuid", "Uuid 305419896"],
  ["jsonb", "Json", "Flag True"],
] as const;

test("scalar and array parameters decode back into their corresponding result fields", () => {
  const columns = [...types, ...types.map(([db, host, value]) => [db + "[]", `List (Maybe (${host}))`, `[Some (${value}), None]`] as const)];
  const names = columns.map((_, i) => `v${i}`).join(", ");
  const root = write_files({
    "schema.sql": `create table sample (${columns.map(([db], i) => `v${i} ${db} not null`).join(", ")});`,
    "sample.sql": `Sample | insert into sample (${names}) values (${columns.map((_, i) => "$" + (i + 1)).join(", ")}) returning ${names}`,
    "main.heron": `use std/database/field
use std/database/pg
use std/database/binary (encoded)
use std/data/list (try_map)
use std/language/code
use std/format/json (Json, encode)
use std/id/uuid (Uuid)
use std/time/instant (Instant)
use std/time/calendar (Day)
use std/number/decimal (Decimal)
use "schema.sql" as schema

pg : List Part → Code ✗ Flaw
  parts ↦ checked_query schema "" parts

Sample = Sample {${columns.map(([, host], i) => `v${i} : ${host}`).join(", ")}}

use pg "sample.sql" as insert

sample : Sample = Sample {${columns.map(([, , value], i) => `v${i} = ${value}`).join(", ")}}

main : Text → Text
  _ ↦ compared (insert ${columns.map((_, i) => `sample.v${i}`).join(" ")}) ▷ (v ↦ v; ✗ why ↦ explain_field why)

compared : Plan Sample → Text ✗ FieldError
  plan ↦ try_map (request plan).args encoded ▷ (args ↦ decoded plan (map args (b, _ ↦ b)) ▷ (actual ↦ encode actual shape = encode sample shape ▷ (True ↦ "ok"; False ↦ "different")))
`,
  });
  expect(run(build(join(root, "main.heron"), "build"), "")).toMatchObject({ status: 0, stdout: "ok" });
});

test("nullable array elements round-trip and malformed binary values fail", () => {
  const root = write_files({
    "laws.heron": `use std/database/binary
use std/data/bytes (place_of)

roundtrip : List (Maybe (-2147483648‥2147483647)) → Bool
  xs ↦ encoded (parameter (array (int4 ())) widened) ▷ (b, _ ↦ field (array (int4 ())) [b] 0 ▷ (actual ↦ actual = widened; ✗ _ ↦ False); ✗ _ ↦ False)
      where widened = map xs (None ↦ None; Some n ↦ Some (n + 0))

law roundtrip
  ∀ xs. roundtrip xs

accepted : Array Byte → Bool
  b ↦ field (int4 ()) [Some b] 0 ▷ (_ ↦ True; ✗ _ ↦ False)

law accepted
  ∀ b. accepted b = (#b = 4)

boolean_ok : Array Byte → Bool
  b ↦ field (boolean ()) [Some b] 0 ▷ (_ ↦ True; ✗ _ ↦ False)

law boolean_ok
  ∀ b. boolean_ok b = (b = [0] ∨ b = [1])

fits_small : ℤ → Bool
  n ↦ encoded (parameter (int2 ()) n) ▷ (_, _ ↦ True; ✗ _ ↦ False)

law fits_small
  ∀ n. fits_small n = (n ∈ -32768‥32767)

text_ok : Text → Bool
  t ↦ encoded (parameter (array (varchar ())) [None, Some "", Some t]) ▷ (_, _ ↦ True; ✗ _ ↦ False)

law text_ok
  ∀ t. text_ok t = (place_of (bytes t) 0 0 = None)

utf8 : Array Byte → Bool
  b ↦ field (string ()) [Some b] 0 ▷ (_ ↦ True; ✗ _ ↦ False)

test utf8 from "PostgreSQL text"
  [255] ↦ False
  [0] ↦ False
  [195, 169] ↦ True

list_ok : Array Byte → Bool
  b ↦ field (array (int4 ())) [Some b] 0 ▷ (_ ↦ True; ✗ _ ↦ False)

test list_ok from "PostgreSQL binary array"
  [0,0,0,1,0,0,0,1,0,0,0,23,0,0,0,1,0,0,0,0,255,255,255,255] ↦ False
  [0,0,0,1,0,0,0,1,0,0,0,23,0,0,0,1,0,0,0,1,255,255,255,255] ↦ True
  [0,0,0,1,0,0,0,1,0,0,0,23,0,0,0,1,0,0,0,1,255,255,255,254] ↦ False
`,
  });
  for (const profile of ["debug", "release"]) {
    expect(run(compiler(), "", "test", "--profile=" + profile, join(root, "laws.heron"))).toMatchObject({ status: 0, stderr: "" });
  }
});
