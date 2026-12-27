import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { build, compiler, run, write_files } from "../../heron.ts";

const schema = "create table person(id integer primary key, name text not null); create table badge(owner integer primary key references person(id), label text not null);";
const reader = `use std/database/pg
use std/language/code
use "schema.sql" as schema
use "queries.pg" as saved

pg : List Part → Code ✗ Flaw
  parts ↦ checked_query schema saved parts

`;

const query = "BadgeRow | select p.id, b.label from person p left join badge b on b.owner = p.id where p.id >= $1 order by p.id";
const badge = `BadgeRow = BadgeRow {id : ℤ, label : Maybe Text}

use pg "badges.sql" as badges

main : Text → Text
  _ ↦ (request (badges 7)).sql
`;
const check = (sql: string, body = badge, catalog = "", ddl = schema) => {
  const root = write_files({ "schema.sql": ddl, "queries.pg": catalog, "badges.sql": sql, "main.heron": reader + body });
  return run(compiler(), "", "check", join(root, "main.heron"));
};

test("checked plans keep values separate even when a string looks like SQL", () => {
  const root = write_files({
    "schema.sql": schema,
    "queries.pg": "",
    "badges.sql": query,
    "main.heron": reader + `BadgeRow = BadgeRow {id : ℤ, label : Maybe Text}
Person = Person {id : ℤ, name : Text}
Totals = Totals {amount : ℤ, highest : Maybe ℤ, combined : Maybe ℤ}

use pg "badges.sql" as badges

inserted : ℤ × Text → Plan Person
  key, name ↦ pg⟦Person | insert into person (id, name) values (⟨key⟩, ⟨name⟩) returning id, name⟧

changed : Text × ℤ → Plan Person
  name, key ↦ pg⟦Person | update person set name = ⟨name⟩ where id = ⟨key⟩ returning id, name⟧

removed : ℤ → Plan 𝟙
  key ↦ pg⟦Command | delete from person where id = ⟨key⟩⟧

total : Plan Totals = pg⟦Totals | select count(*) as amount, max(id) as highest, sum(id) as combined from person⟧

main : Text → Text
  name ↦ join [(request (badges 7)).sql, (request (inserted 2 name)).sql, (request (changed name 3)).sql, (request (removed 1)).sql, (request total).sql] "\\n"
`,
  });
  const program = build(join(root, "main.heron"), "build");
  const expected = [
    query.split(" | ")[1],
    "insert into person (id, name) values ($1, $2) returning id, name",
    "update person set name = $1 where id = $2 returning id, name",
    "delete from person where id = $1",
    "select count(*) as amount, max(id) as highest, sum(id) as combined from person",
  ].join("\n");
  for (const value of ["x'; rollback; select '", "$1", "⟨sql⟩"]) {
    expect(run(program, value)).toMatchObject({ status: 0, stdout: expected });
  }
});

test("the missing side of an outer join always needs Maybe and diagnostics point into SQL", () => {
  for (const join of ["left", "right", "full", "inner"]) {
    const body = badge.replace("id : ℤ", join === "right" || join === "full" ? "id : Maybe ℤ" : "id : ℤ").replace("label : Maybe Text", join === "right" || join === "inner" ? "label : Text" : "label : Maybe Text");
    expect(check(query.replace("left", join), body).status, join).toBe(0);
  }
  const typo = check(query.replace("b.label", "b.lable")).stderr;
  expect(typo).toMatch(/lable.*badge.*label/u);
  expect(typo).toContain("badges.sql:1:27");
  const absent = check(query, badge.replace("Maybe Text", "Text")).stderr;
  expect(absent).toMatch(/Maybe Text.*Text/u);
  expect(absent).toContain("field `label` of `BadgeRow`");
  expect(absent).toContain("can be absent");
  const unknown = check(query, badge.replace("label :", "lable :")).stderr;
  expect(unknown).toContain("badges.sql:1:25");
  expect(unknown).toMatch(/did you mean .lable/u);
  expect(check(query, badge.replace("id : ℤ", "age : ℤ, id : ℤ")).stderr).toMatch(/FIELD_MISSING.*age/u);
  expect(check(query, badge.replace("badges 7", 'badges "7"')).stderr).toMatch(/TYPE_MISMATCH/u);
  const inline = badge.replace('use pg "badges.sql" as badges', `badges : Text → Plan BadgeRow\n  n ↦ pg⟦${query.replace("$1", "⟨n⟩")}⟧`).replace("badges 7", 'badges "7"');
  expect(check(query, inline).stderr).toMatch(/parameter \$1.*int4.*ℤ.*Text/u);
  for (const bad of ["p.id = $2", "p.id = $1 and p.name = $1", "p.id = $1; commit", "p.id = $1 and p.unknown = 3"]) {
    expect(check(query.replace("p.id >= $1", bad)).status, bad).toBe(1);
  }
});

describe("an unsupported query needs a matching description, schema, parameters and supported codecs", () => {
  const sql = "with chosen as (select id from person where id >= $1) select id from chosen";
  const text = "BadgeRow | " + sql;
  const body = badge.replace("id : ℤ, label : Maybe Text", "id : Maybe ℤ");
  const hex = (value: string) => Buffer.from(value).toString("hex");
  const entry = `${hex(sql)}\t23\tid:23\n`;
  const saved = `postgres-1\t${hex(schema)}\n${entry}`;

  test.each([
    sql,
    "select id from (select id from person where id >= $1) as x",
    "select distinct on (id) id from person where id >= $1",
    "select id from public.person where id >= $1",
  ])("requires the saved description for %s", (statement) => {
    const source = "BadgeRow | " + statement;
    expect(check(source, body).stderr).toMatch(/outside.*refresh/u);
    expect(check(source, body, saved.replace(hex(sql), hex(statement))).status).toBe(0);
  });

  test("rejects a changed schema", () => {
    expect(check(text, body, saved, schema + " ").stderr).toMatch(/schema.sql changed/u);
  });

  test("rejects a missing codec", () => {
    expect(check(text, body, saved.replace("id:23", "id:999999")).stderr).toMatch(/no binary codec/u);
  });

  test.each([
    ["a changed query", text.replace(">=", ">"), body, saved],
    ["a repeated description", text, body, saved + entry],
    ["a required field", text, body.replace("Maybe ℤ", "ℤ"), saved],
  ] as const)("rejects %s", (_, source, program, descriptions) => {
    expect(check(source, program, descriptions).status).toBe(1);
  });
});

test("holes keep their own position and type in expressions and do not merge with SQL tokens", () => {
  const body = `Person = Person {id : ℤ, name : Text}

find : Maybe Text × List (Maybe ℤ) × ℤ → Plan Person
  filter, ids, fixed ↦ pg⟦Person | select p.id, p.name from person p where p.name = coalesce(⟨filter⟩, p.name) and (p.id = any(⟨ids⟩) or not p.id in (⟨fixed⟩, 1))⟧

main : Text → Text
  _ ↦ (request (find None [] 2)).sql
`;
  const result = check("", body);
  expect(result.status, result.stderr).toBe(0);
  for (const invalid of ["⟨fixed⟩1", "p.id⟨fixed⟩", "⟨fixed⟩⟨fixed⟩", "'⟨fixed⟩'", "$1"]) {
    expect(check("", body.replace("⟨fixed⟩", invalid)).status, invalid).toBe(1);
  }
  const self = query.replace("badge b", "person b").replace("b.label", "b.name as label").replace("b.owner", "b.id");
  expect(check(self).status).toBe(0);
  expect(check(self.replace("p.id,", "id,")).stderr).toMatch(/more than one/u);
});
