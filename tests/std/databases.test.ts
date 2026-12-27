import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, test } from "vitest";
import { asked, built, damaged, profiles } from "./built.ts";

const program = `use std/format/sqlite_file as sqlite
use std/format/sqlite_file (Value, Database)
use std/compress/output
use std/data/list as lists
use std/encoding/hex
use std/number/float
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\n") answered) "\\n"

answered : Text → Text
  line ↦ split line " " ▷ ([name, a] ↦ from_hex a ▷ (b ↦ told name b ▷ (x ↦ x; ✗ TooLarge _ ↦ "too large"; ✗ _ ↦ "refused"); ✗ _ ↦ "?"); _ ↦ "?")

told : Text × Array Byte → Text ✗ BadPack
  "all", b     ↦ every_table (sqlite.open b) 1000000
  "little", b  ↦ every_table (sqlite.open b) 2000
  "log", b     ↦ every_table (sqlite.open_with_log [] b) 1000000
  "seven", b   ↦ sqlite.open b ▷ (db ↦ sqlite.row_at db (sqlite.table db "T" 1000000) 7 1000000 ▷ (Some values ↦ row_shown values; None ↦ "none"))
  "eight", b   ↦ sqlite.open b ▷ (db ↦ sqlite.row_at db (sqlite.table db "t" 1000000) 8 1000000 ▷ (Some values ↦ row_shown values; None ↦ "none"))
  _, _         ↦ "?"

every_table : Database × ℤ → Text ✗ BadPack
  db, limit ↦ join (lists.try_map (keep (sqlite.schema db limit) (e ↦ e.kind = "table")) (e ↦ e.name ⧺ ":" ⧺ join (map (sqlite.rows db e.name limit) row_shown) "/")) ";"

row_shown : List Value → Text
  values ↦ join (map values shown) ","

shown : Value → Text
  Null       ↦ "-"
  Whole n    ↦ decimal n
  Real x     ↦ show_float x
  Letters t  ↦ "'" ⧺ t ⧺ "'"
  Blob b     ↦ to_hex b
`;

const file_of = (setup: string, suffix = ""): Buffer => {
  const path = join(mkdtempSync(join(tmpdir(), "heron-")), "made.db");
  const database = new DatabaseSync(path);
  database.exec(setup);
  const content = readFileSync(`${path}${suffix}`);
  database.close();
  return content;
};

describe.each(profiles)("SQLite files in a %s build", (profile) => {
  const ask = (name: string, content: Buffer): string => asked(built(program, profile), [[name, content]])[0] ?? "";

  test("values of every size keep their kind, and the number of a row stands in its key", () => {
    const file = file_of(`create table t(id integer primary key, a, b real, c text);
      insert into t values(7, 127, 3, 'ø'), (-2, -9223372036854775808, 0.5, null), (300, x'00ff', null, ''), (301, 1099511627776, -1, '1')`);
    expect(ask("all", file)).toBe("t:-2,-9223372036854775808,0.5,-/7,127,3.0,'ø'/300,00ff,-,''/301,1099511627776,-1.0,'1'");
    expect([ask("seven", file), ask("eight", file)]).toEqual(["7,127,3.0,'ø'", "none"]);
  });

  test("rows on many pages and values that flow over into further pages come back whole", () => {
    const file = file_of(`pragma page_size=512; create table t(a, b); with recursive n(i) as (select 1 union all select i+1 from n where i<400) insert into t select i, substr(hex(zeroblob(i*5)), 1, i*7) from n`);
    expect(ask("all", file)).toBe(`t:${Array.from({ length: 400 }, (_, at) => `${at + 1},'${"0".repeat((at + 1) * 7)}'`).join("/")}`);
    expect(ask("little", file)).toBe("too large");
  });

  test("a table kept by its key gives its columns in the order they were declared", () => {
    const file = file_of(`create table k(a text, "b""x" int, [c d], primary key("b""x", a)) without rowid; insert into k values('p', 2, 'x'), ('q', 1, 'y')`);
    expect(ask("all", file)).toBe("k:'q',1,'y'/'p',2,'x'");
  });

  test("columns added later give their defaults for the rows before them", () => {
    const file = file_of(`create table t(a /* first, (really */); insert into t values(1);
      alter table t add column b int default '12'; alter table t add column c text default -2.5; alter table t add column d real default 3;
      alter table t add column e default 'it''s'; insert into t(a) values(2)`);
    expect(ask("all", file)).toBe("t:1,12,'-2.5',3.0,'it''s'/2,12,'-2.5',3.0,'it''s'".replaceAll("''", "'"));
  });

  test("text in UTF-16 is read in both orders", () => {
    const texts = ["le", "be"].map((order) => ask("all", file_of(`pragma encoding='UTF-16${order}'; create table t(a); insert into t values('aø😀')`)));
    expect(texts).toEqual(["t:'aø😀'", "t:'aø😀'"]);
  });

  test("the log gives the last change that was finished, and ignores what follows", () => {
    const log = file_of("pragma journal_mode=wal; create table t(a); insert into t values(1); update t set a=2; insert into t values(3)", "-wal");
    const frame = 24 + 4096;
    expect(ask("log", log)).toBe("t:2/3");
    expect(ask("log", log.subarray(0, log.length - 1))).toBe("t:2");
    expect(ask("log", Buffer.concat([log, log.subarray(32, 32 + frame)]))).toBe("t:2/3");
  });

  test("damaged files are refused or read, and never stop the program", () => {
    const file = file_of(`pragma page_size=512; create table t(a, b); with recursive n(i) as (select 1 union all select i+1 from n where i<30) insert into t select i, hex(zeroblob(i*9)) from n; create index i on t(b)`);
    const questions = damaged(file).map((part) => ["all", part] as const);
    expect(asked(built(program, profile), questions)).toHaveLength(questions.length);
  });
});
