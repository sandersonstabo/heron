import { readFileSync, existsSync } from "node:fs";
import { once } from "node:events";
import { connect, createServer } from "node:net";
import { join } from "node:path";
import { expect, test } from "vitest";
import { build, run, run_beside, write_files } from "../../heron.ts";
import { built, profiles } from "../built.ts";

const startup = "5200000008000000005a0000000549";
const begin = "430000000a424547494e005a0000000554";
const commit = "430000000b434f4d4d4954005a0000000549";
const parsed = "3100000004740000000a00010000001754000000330002696400000040000001000000170004ffffffff00006c6162656c0000004007000200000019ffffffffffff00005a0000000554";
const first = "320000000454000000330002696400000040000001000000170004ffffffff00016c6162656c0000004007000200000019ffffffffffff000144000000160002000000040000000100000004676f6c64440000001200020000000400000002ffffffff430000000d53454c4543542032005a0000000554";
const second = "320000000454000000330002696400000040000001000000170004ffffffff00016c6162656c0000004007000200000019ffffffffffff0001440000001200020000000400000002ffffffff430000000d53454c4543542031005a0000000554";
const rollback = "430000000d524f4c4c4241434b005a0000000549";

const read = `use std/protocol/postgres as wire
use std/encoding/hex as hex

main : Text → Text
  input ↦ hex.from_hex input ▷ (b ↦ compared b; ✗ _ ↦ "bad transcript")

compared : Array Byte → Text
  b ↦ wire.read_more (wire.reader 2147483647) b ▷ (_, expected ↦ splits b (#b) expected; ✗ _ ↦ "bad reply")

splits : Array Byte × ℤ × List wire.Said → Text
  trust finishes
  b, cut, expected ↦ cut < 0 ▷ (True ↦ "ok"; False ↦
    split b cut ▷ (actual ↦ splits b (cut - 1) expected when actual = expected; _ ↦ decimal cut; ✗ _ ↦ decimal cut))

split : Array Byte × ℤ → List wire.Said ✗ wire.BadMessage
  b, cut ↦ wire.read_more (wire.reader 2147483647) (part b 0 cut) ▷ (r, before ↦ wire.read_more r (part b cut (#b - cut)) ▷ (_, after ↦ before ⧺ after))
`;

test.each(profiles)("PostgreSQL 17 replies give the same messages at every split in %s", (profile) => {
  const transcript = startup + begin + parsed + first + commit + begin + second + commit;
  expect(run(built(read, profile), transcript)).toMatchObject({ status: 0, stdout: "ok" });
});

const client = `use std/database/postgres
use std/data/bytes (lossy_text)
use std/database/pg
use std/system/tcp (connect_to, receive_within)
use std/system/unix (connect_unix, listen_unix)
use std/protocol/ip (place_from)
use std/system/clock (wall_time)
use std/system/environment (environment)
use std/system/entropy

use std/format/json (encode)
use "schema.sql" as schema

reader pg = checked_query schema ""

BadgeRow = BadgeRow {id : ℤ, label : Maybe Text}

use pg "named.sql" as named

badges : ℤ → Plan BadgeRow
  minimum ↦ pg⟦BadgeRow | select p.id, b.label from person p left join badge b on b.owner = p.id where p.id >= ⟨minimum⟩ order by p.id⟧

main : List Text → Task 𝟙 ✗ Text needs accept, print, listen_unix, connect_unix, connect_to, send_bytes, receive_within, close, entropy, secret_entropy, wall_time, environment, read_bytes
  [address] ⇒
    place = place_from address ▷ (value ↦ value; ✗ _ ✗ "invalid address")
    _ ← open_database (Config (Verified place "localhost") "postgres" "postgres" (secret_bytes (bytes "")) 5000) ▷ (✗ e ✗ problem e)
    ✗ "TLS was refused"
  [path, mode] ⇒
    p ← pool (Config (UnixSocket path) "postgres" "postgres" (secret_bytes (bytes "")) 5000) 1 ▷ (✗ e ✗ explain e)
    ← first p mode path
    second ← execute p (badges 2) ▷ (✗ e ✗ explain e)
    ← encode second shape @ print
    ← shutdown p
    closed ← execute p (badges 1) ▷ (✗ ClosedPool ↦ []; ✗ e ✗ explain e)
    ! closed ▷ ([] ↦ (); _ ✗ "a closed pool lent a connection")
  _ ⇒ ✗ "provide a socket and a test mode"

first : Pool × Text × Text → Task 𝟙 ✗ Text needs accept, print, listen_unix, connect_unix, connect_to, send_bytes, receive_within, close, entropy, secret_entropy, wall_time, environment, read_bytes
  db, "cancel", path ⇒
    signal ← (path ⧺ "c") @ listen_unix ▷ (✗ e ✗ net_explained e)
    current ← start (execute db (badges 1))
    conn ← signal @ accept ▷ (✗ e ✗ net_explained e)
    ← stop current
    ← conn @ close
  db, mode, _ ⇒
    result ← run_first db mode ▷ (✗ e ↦ problem e)
    ← (result ⧺ "\\n") @ print

run_first : Pool × Text → Task Text ✗ Error needs connect_unix, connect_to, send_bytes, receive_within, close, entropy, secret_entropy, wall_time, environment, read_bytes
  db, "bad input" ⇒
    result ← execute db (named 1 (lossy_text [97, 0, 98]))
    ! encode result shape
  db, mode ⇒
    plan = badges 1
    work = mode ▷ (
        "abort" ↦ and_then plan (_ ↦ abort "undo");
        "bad next" ↦ and_then plan (_ ↦ rows (named 1 (lossy_text [0])));
        _ ↦ rows plan)
    first ← transaction db work
    ! encode first shape

problem : Error → Text
  Server state _ _ _ ↦ state
  Aborted why ↦ why
  InvalidParameter n why ↦ decimal n ⧺ " " ⧺ why
  InvalidValue _ ↦ "invalid"
  CommitUnknown ↦ "uncertain"
  Changed _ ↦ "changed"
  Protocol _ ↦ "protocol"
  Authentication _ ↦ "authentication"
  Network _ ↦ "network"
  ClosedPool ↦ "closed"`;

const complaint = (code: string) => {
  const fields = Buffer.from(`C${code}\0Mfailed\0\0`);
  const head = Buffer.alloc(5);
  head[0] = 69;
  head.writeUInt32BE(fields.length + 4, 1);
  return Buffer.concat([head, fields]).toString("hex") + "5a0000000545";
};

const notice = "4e000000084d780000";
const encoding = "5300000019636c69656e745f656e636f64696e67005554463800";
const normal = [startup, begin, parsed, first, commit];
const repeat = [begin, second, commit];
const again = [startup, begin, parsed, second, commit];
const results = '[{"id":2,"label":null}]';
const cases: ReadonlyArray<readonly [string, string, ReadonlyArray<string>]> = [
  ["reuse", '[{"id":1,"label":"gold"},{"id":2,"label":null}]', normal],
  ["bad input", "2 PostgreSQL text cannot contain a zero byte", []],
  ["bad next", "2 PostgreSQL text cannot contain a zero byte", [startup, begin, parsed, first, rollback]],
  ["abort", "undo", [startup, begin, parsed, first, rollback]],
  ["portal failure", "42804", [startup, begin, parsed, "3200000004" + complaint("42804"), rollback]],
  ["failed", "23505", [startup, begin, parsed, complaint("23505"), rollback]],
  ["parse failure", "42703", [startup, begin, complaint("42703"), rollback]],
  ["wrong parameter", "changed", [startup, begin, parsed.replace("000100000017", "000100000014"), rollback]],
  ["changed column", "changed", [startup, begin, parsed.replace("696400", "696500"), rollback]],
  ["wrong format", "changed", [startup, begin, parsed, first.replace("ffff00016c", "ffff00006c"), rollback]],
  ["null id", "invalid", [startup, begin, parsed, first.replace("1600020000000400000001", "120002ffffffff"), rollback]],
  ["wrong state", "protocol", [startup, begin.replace(/54$/u, "49")]],
  ["truncated", "network", [startup, begin, parsed, "partial"]],
  ["bad null length", "protocol", [startup, begin, parsed, first.replace("ffffffff43", "fffffffe43")]],
  ["bad format", "protocol", [startup, begin, parsed, first.replace("ffff00016c", "ffff00026c")]],
  ["encoding change", "protocol", [encoding.replace("55544638", "41534349") + startup]],
  ["interleaved", '[{"id":1,"label":"gold"},{"id":2,"label":null}]', [encoding + startup, notice + begin, parsed + notice, first, notice + commit]],
  ["rollback lost", "23505", [startup, begin, parsed, complaint("23505"), "disconnect"]],
  ["commit failed", "40001", [startup, begin, parsed, first, complaint("40001").replace(/45$/u, "49")]],
  ["commit lost", "uncertain", [startup, begin, parsed, first, "disconnect"]],
  ["auth order", "authentication", ["52000000080000000c"]],
  ["unsupported authentication", "authentication", ["520000000c0000000500000000"]],
  ["plaintext", "authentication", ["520000000800000003"]],
  ["bad length", "protocol", ["5200000003"]],
  ...normal.map((_, index) => ["cancel", "", [...normal.slice(0, index), "cancel"]] as const),
];

const exchange = (path: string, seen: string[], replies: string[]) =>
  createServer((socket) => {
    let pending = Buffer.alloc(0);
    let starting = true;
    socket.on("error", () => socket.destroy());
    socket.on("data", (chunk: Buffer) => {
      pending = Buffer.concat([pending, chunk]);
      while (pending.length >= 5) {
        const size = starting ? pending.readUInt32BE() : pending.readUInt32BE(1) + 1;
        if (pending.length < size) return;
        const tag = starting ? "startup" : String.fromCharCode(pending[0] ?? 0);
        seen.push(tag === "Q" ? pending.toString("utf8", 5, size - 1) : tag);
        pending = pending.subarray(size);
        starting = false;
        if (!["startup", "S", "Q"].includes(tag)) continue;
        const reply = replies.shift();
        if (reply === "cancel") connect(path + "c").end();
        else if (reply === "partial") socket.end(Buffer.from(first.slice(0, -4), "hex"));
        else if (reply === "disconnect" || !reply) socket.end();
        else socket.write(Buffer.from(reply, "hex"));
      }
    });
  });

test("a failed or cancelled borrower never strands a waiter or lends a dirty session", async () => {
  const root = write_files({
    "main.heron": client,
    "named.sql": readFileSync(new URL("./postgres/named.sql", import.meta.url), "utf8"),
    "schema.sql": "create table person(id integer primary key, name text not null); create table badge(owner integer primary key references person(id), label text not null);",
  });
  const program = build(join(root, "main.heron"), "build");
  const requests: Buffer[] = [];
  const refusing = createServer((socket) => {
    socket.on("data", (chunk: Buffer) => {
      requests.push(chunk);
      if (Buffer.concat(requests).length === 8) socket.write("N");
    });
  });
  refusing.listen(0, "127.0.0.1");
  await once(refusing, "listening");
  const address = refusing.address();
  if (address === null || typeof address === "string") throw new Error("expected TCP");
  const denied = await run_beside(program, `127.0.0.1:${address.port}`);
  refusing.close();
  expect(denied).toEqual({ status: 1, text: "authentication\n" });
  expect(Buffer.concat(requests).toString("hex")).toBe("0000000804d2162f");
  for (const [index, [mode, outcome, prefix]] of cases.entries()) {
    const path = join(root, String(index));
    const reusable = mode === "reuse" || mode === "interleaved";
    const replies = [...prefix, ...(reusable ? repeat : again)];
    const seen: string[] = [];
    const server = exchange(path, seen, replies);
    server.listen(path);
    await once(server, "listening");
    const got = await run_beside(program, path, mode);
    server.close();
    expect(got, mode).toEqual({ status: 0, text: (outcome ? outcome + "\n" : "") + results });
    expect(replies, mode).toEqual([]);
    expect(seen.at(-1), mode).toBe("X");
    expect(seen.filter((tag) => tag === "startup"), mode).toHaveLength(reusable || mode === "bad input" ? 1 : 2);
    if (mode === "bad next") expect(seen.filter((tag) => tag === "P")).toHaveLength(2);
    if (reusable) expect(seen.filter((tag) => tag === "P")).toHaveLength(1);
    if (prefix.includes(rollback)) expect(seen).toContain("ROLLBACK");
  }
}, 60000);

const completed = (command: string) => {
  const text = Buffer.from(command + "\0");
  const head = Buffer.alloc(5);
  head[0] = 67;
  head.writeUInt32BE(text.length + 4, 1);
  return Buffer.concat([head, text]).toString("hex") + "5a0000000549";
};

test("refresh drops the temporary database on success and error and never executes a described query", async () => {
  const program = build("tools/refresh_postgres.heron", "build");
  const schema = "create table person(id integer, label text);";
  const sql = "with x as (select id, label from person where id = $1) select id, label from x";
  for (const succeeds of [true, false]) {
    const root = write_files({ "schema.sql": schema, "picked.sql": "Person | " + sql });
    const path = join(root, "server");
    const saved = join(root, "queries.pg");
    const replies = [
      startup,
      completed("CREATE DATABASE"),
      startup,
      completed("CREATE TABLE"),
      (succeeds ? parsed : complaint("42703")).replace(/..$/u, "49"),
      completed("DROP DATABASE"),
    ];
    const seen: string[] = [];
    const server = exchange(path, seen, replies);
    server.listen(path);
    await once(server, "listening");
    const got = await run_beside(program, path, "postgres", join(root, "schema.sql"), saved, join(root, "picked.sql"));
    server.close();
    const database = seen[1]?.split(" ")[2];
    expect(database).toMatch(/^describe_[0-9a-f]{32}$/u);
    expect(seen).toContain(`DROP DATABASE ${database} WITH (FORCE)`);
    expect(seen).toContain(schema);
    expect(seen).toContain("D");
    expect(seen).not.toContain("E");
    expect(replies).toEqual([]);
    if (succeeds) {
      expect(got.status, got.text).toBe(0);
      const hex = (text: string) => Buffer.from(text).toString("hex");
      expect(readFileSync(saved, "utf8")).toBe(`postgres-1\t${hex(schema)}\n${hex(sql)}\t23\tid:23\tlabel:25\n`);
    } else {
      expect(got.status).toBe(1);
      expect(got.text).toContain("42703");
      expect(existsSync(saved)).toBe(false);
    }
  }
});
