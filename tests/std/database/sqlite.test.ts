import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { expect, test } from "vitest";
import { build, compiler, run, write_files } from "../../heron.ts";

const query_file = (name: string) => Effect.runSync(Effect.try(() => readFileSync(join("tests/std/database/sqlite", name + ".sql"), "utf8").trim()));
const schema = query_file("schema");
const select = query_file("select");
const reader = `use std/database/field
use std/database/sqlite
use std/format/sqlite_file (Value)
use "schema.sql" as schema

reader sqlite = checked_query schema

`;
const records = `Note = Note {id : ℤ, title : Text, body : Maybe (Array Byte), price : F64}
Row = Row {id : ℤ, tag : Maybe Text}
Stats = Stats {amount : ℤ, top : Maybe ℤ, mean : Maybe F64}

use sqlite "read.sql" as notes

`;
const source = (body: string, sql = select, ddl = schema) => {
  const root = write_files({ "schema.sql": ddl, "read.sql": sql, "main.heron": reader + records + body });
  return join(root, "main.heron");
};

test("file and inline SQLite plans preserve values, order and absence", () => {
  const main = source(`insert : Text × Maybe (Array Byte) → Plan Note
  title, blob ↦ sqlite⟦Note | insert into notes (title, body) values (⟨title⟩, ⟨blob⟩) returning id, title, body, price⟧

stats : Plan Stats = sqlite⟦Stats | select count(*) as amount, sum(id) as top, avg(id) as mean from notes⟧
edits : Plan Row = sqlite⟦Row | select id, tag from notes join edits on id = note⟧

result : Text → Text ✗ FieldError
  title ↦ decoded (notes title 7) [Whole 9, Letters title, Blob [0,255], Real 1.5] ▷ (
      row ↦ ((request (insert row.title row.body)).args, (request (notes title 7)).args, (request (insert title None)).args) ▷ (
          [Letters t, Blob b], [Letters x, Whole 7], [Letters y, Null] ↦ t ⧺ decimal (#b) ⧺ (request (insert t None)).sql when b = [0,255] ∧ t = x ∧ t = y;
          _, _, _ ✗ InvalidField "bad args") when (decoded stats [Whole 0, Null, Null]).top = None ∧ (decoded edits [Whole 9, Null]).tag = None;
      _ ✗ InvalidField "bad row")

main : Text → Text
  title ↦ result title ▷ (answer ↦ answer; ✗ why ↦ explain_field why)
`);
  const program = build(main, "build");
  for (const value of ["' or 1 = 1", "a\0b", "𝛑?", "$1"]) {
    expect(run(program, value)).toMatchObject({ status: 0, stdout: value + "2insert into notes (title, body) values ($1, $2) returning id, title, body, price" });
  }
});

test("coalesce widens integer results and stays optional when every alternative can be null", () => {
  const main = source(`main : Text → Text
  _ ↦ decoded notes [Whole 0, Null, Null] ▷ (Stats n None None ↦ decimal n; _ ↦ "unexpected"; ✗ why ↦ explain_field why)
`, query_file("sums"));
  expect(run(build(main, "build"))).toMatchObject({ status: 0, stdout: "0" });
});

test("decimal literals work as values and on either side of a real column", () => {
  const query = query_file("discount");
  const body = `prices : Plan Note = sqlite⟦${query_file("prices")}⟧

main : Text → Text
  title ↦ (request (notes title)).sql ⧺ "\\n" ⧺ (request prices).sql
`;
  const program = build(source(body, query), "build");
  expect(run(program, "buy")).toMatchObject({
    status: 0,
    stdout: "insert into notes (title, price) values (?1, -12.50)\nselect id, title, body, price from notes where -1.25 < price and price <= 1.50",
  });
});

test("dynamic cells never pass a row decoder with the wrong width or storage class", () => {
  const main = source(`read : List Value → Text
  cells ↦ decoded (notes "name" 9) cells ▷ (_ ↦ "ok"; ✗ why ↦ explain_field why)

main : Text → Text
  _ ↦ join [read [Whole 0], read [Whole 0, Null, Null, Real 1.5], read [Whole 0, Letters "", Letters "", Whole 2], read [Whole 1, Letters "", Blob [], Whole 2]] "\\n"
`);
  expect(run(build(main, "build"))).toMatchObject({ status: 0, stdout: "the row has the wrong number of columns\nexpected non-null SQLite text\nexpected a non-null SQLite blob\nok" });
});

const use_notes = `main : Text → Text
  title ↦ (request (notes title 2)).sql
`;

test.each([
  [select + " offset 1 . 5", /outside the checked/u],
  [select.replace("title,", "titel,"), /titel.*notes.*title/u],
  [select.replace("?1", "$1"), /either .*1 or .*1/u],
  [select.replace("?1", "?2"), /both .* and/u],
  [select.replace("?2", "?0"), /number parameters/u],
  [select.replace("price", "price::int4"), /outside the checked/u],
  [select + "; delete from notes", /one statement/u],
  [query_file("mixed"), /mixed coalesce types/u],
  [query_file("missing"), /needs column .title/u],
  [query_file("unknown"), /compare this parameter/u],
] as const)("SQLite errors point once into the query in %s", (sql, message) => {
  const error = run(compiler(), "", "check", source(use_notes, sql)).stderr;
  expect(error).toMatch(message);
  expect(error.match(/read\.sql:1:/gu)).toHaveLength(1);
  expect(error).not.toMatch(/PostgreSQL|refresh|main\.heron:/u);
});

test.each([
  ["integer primary key", "", true],
  ["integer", ", primary key(id)", true],
  ["integer primary key desc", "", false],
  ["int primary key", "", false],
  ["integer", ", primary key(id, title)", false],
] as const)("only a rowid alias supplies a missing %s %s", (key, constraint, automatic) => {
  const ddl = `create table notes(id ${key}, title text not null${constraint}) strict;`;
  const sql = query_file("insert");
  const result = run(compiler(), "", "check", source(use_notes.replace("title 2", "title"), sql, ddl));
  expect(result.stderr).toMatch(automatic ? /^$/u : /needs column `id`/u);
});
