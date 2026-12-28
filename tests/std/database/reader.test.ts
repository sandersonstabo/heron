import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { build, compiler, run, write_files } from "../../heron.ts";

const schema = "create table person(id integer primary key, name text not null); create table badge(owner integer primary key references person(id), label text not null);";
const reader = `use std/database/pg
use "schema.sql" as schema
use "queries.pg" as saved

reader pg = checked_query schema saved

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

test.each([
  ["left", "ℤ", "Maybe Text"],
  ["right", "Maybe ℤ", "Text"],
  ["full", "Maybe ℤ", "Maybe Text"],
  ["inner", "ℤ", "Text"],
] as const)("only the missing side of a %s join needs Maybe", (kind, id, label) => {
  const body = badge.replace("id : ℤ", `id : ${id}`).replace("label : Maybe Text", `label : ${label}`);
  expect(check(query.replace("left", kind), body).status).toBe(0);
});

test("unknown columns point into SQL and suggest a column from the same table", () => {
  const typo = check(query.replace("b.label", "b.lable")).stderr;
  expect(typo).toMatch(/lable.*badge.*label/u);
  expect(typo).toContain("badges.sql:1:27");
});

test("a required field on the missing side of a join names the field and explains its absence", () => {
  const absent = check(query, badge.replace("Maybe Text", "Text")).stderr;
  expect(absent).toMatch(/Maybe Text.*Text/u);
  expect(absent).toContain("field `label` of `BadgeRow`");
  expect(absent).toContain("can be absent");
});

test("a missing row field points to its selection and suggests the corresponding field", () => {
  const unknown = check(query, badge.replace("label :", "lable :")).stderr;
  expect(unknown).toContain("badges.sql:1:25");
  expect(unknown).toMatch(/did you mean .lable/u);
});

test("a row field missing from the selection is named", () => {
  expect(check(query, badge.replace("id : ℤ", "age : ℤ, id : ℤ")).stderr).toMatch(/FIELD_MISSING.*age/u);
});

test("file and inline queries both check parameter types", () => {
  expect(check(query, badge.replace("badges 7", 'badges "7"')).stderr).toMatch(/TYPE_MISMATCH/u);
  const inline = badge.replace('use pg "badges.sql" as badges', `badges : Text → Plan BadgeRow\n  n ↦ pg⟦${query.replace("$1", "⟨n⟩")}⟧`).replace("badges 7", 'badges "7"');
  expect(check(query, inline).stderr).toMatch(/parameter \$1.*int4.*ℤ.*Text/u);
});

test.each(["p.id = $2", "p.id = $1 and p.name = $1", "p.id = $1; commit", "p.id = $1 and p.unknown = 3"])("rejects an invalid condition or statement boundary in %s", (bad) => {
  expect(check(query.replace("p.id >= $1", bad)).status).toBe(1);
});

test.each([
  "create table ticket (id integer primary key)",
  "-- select a migration\n  AlTeR table ticket add title text",
  "DROP index \"ticket_by_time\"",
  "comment on table ticket is 'notes'",
])("a migration gets instructions for applying the SQL in %s", (statement) => {
  const { status, stderr } = check("Command | " + statement);
  expect(status).toBe(1);
  expect(stderr).toMatch(/after `\|` in a migration.*psql.*checked_query/u);
  expect(stderr).not.toContain("refresh");
  expect(stderr).toContain("badges.sql:");
});

test("a comment containing a migration does not send a query to psql", () => {
  const { stderr } = check("BadgeRow | -- create table person\nselect id from public.person where id >= $1");
  expect(stderr).toContain("a schema-qualified table");
  expect(stderr).not.toMatch(/psql|migration/u);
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
    "select id from public.person where id >= $1 -- create table person",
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

describe("SQL holes", () => {
  const body = `Person = Person {id : ℤ, name : Text}

find : Maybe Text × List (Maybe ℤ) × ℤ → Plan Person
  filter, ids, fixed ↦ pg⟦Person | select p.id, p.name from person p where p.name = coalesce(⟨filter⟩, p.name) and (p.id = any(⟨ids⟩) or not p.id in (⟨fixed⟩, 1))⟧

main : Text → Text
  _ ↦ (request (find None [] 2)).sql
`;
  test("holes keep their own position and type in expressions", () => {
    const result = check("", body);
    expect(result.status, result.stderr).toBe(0);
  });

  test.each(["⟨fixed⟩1", "p.id⟨fixed⟩", "⟨fixed⟩⟨fixed⟩", "'⟨fixed⟩'", "$1"])("rejects a hole merged with SQL tokens or mixed with a numbered parameter in %s", (invalid) => {
    expect(check("", body.replace("⟨fixed⟩", invalid)).status).toBe(1);
  });
});

test("a self join needs qualified columns", () => {
  const self = query.replace("badge b", "person b").replace("b.label", "b.name as label").replace("b.owner", "b.id");
  expect(check(self).status).toBe(0);
  expect(check(self.replace("p.id,", "id,")).stderr).toMatch(/more than one/u);
});
