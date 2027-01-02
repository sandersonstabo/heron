import { readFileSync } from "node:fs";
import { createConnection } from "node:net";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { build_text, run, watched, write_files, without_folders } from "./heron.ts";
import { run_measured } from "./platform.ts";

const ran = (source: string, input = "", ...words: ReadonlyArray<string>) => run(build_text(source, "build"), input, ...words);
const tested = (source: string) => run(build_text(source, "test"));

describe("a script", () => {
  test("does its steps in order and gives its exit status", () => {
    expect(
      ran(`main : List Text → Task ℤ needs print
  words ⇒ ⇒ shown words 0

shown : List Text × ℤ → Task ℤ needs print
  [], n ⇒ ! n
  w ∷ words, n when w ≠ "skip" ⇒
    ← decimal n ⧺ w ⧺ "\\n" @ print
    ⇒ shown words (n + 1)
  _ ∷ words, n ⇒ ⇒ shown words n
`, "", "a", "skip", "b"),
    ).toEqual({ status: 2, stdout: "0a\n1b\n", stderr: "", bytes: Buffer.from("0a\n1b\n") });
  });

  test("does the first work of a started script in that script", () => {
    const divided = "[DIVISION_BY_ZERO]: a number was divided by zero\n";
    const { status, stdout, stderr } = ran(`main : List Text → Task 𝟙 needs print
  _ ⇒
    a ← start (shared (12, 0) 1)
    b ← start (shared (12, 3) 1)
    c ← start (asked 0 given limit = (() ↦ answer 0))
    _ ← start (shared (1, 0) 1)
    ← answer ()
    ← shown a
    ← shown b
    ← shown c

shown : Running ℤ → Task 𝟙 needs print
  r ⇒
    t ← wait r ▷ (n ↦ decimal n ⧺ "\\n"; ✗ Fault t ↦ t)
    ← t @ print

port limit : 𝟙 → ℤ
  _ ⇒ ! 4

shared : (ℤ × ℤ) × ℤ → Task ℤ
  (a, b), c when a / b > c ⇒ ! a / b
  _, _ ⇒ ! 0

asked : ℤ → Task ℤ needs limit
  n ⇒
    m ← () @ limit
    ! 8 / (n + m)
`);
    expect({ status, stdout, stderr: without_folders(stderr) }).toEqual({ status: 0, stdout: `${divided}4\n${divided}`, stderr: `${divided}\n  shared  a.heron:20\n  main    a.heron:1\n` });
  });

  test("reads and writes files and says what is wrong with them", () => {
    const root = write_files({ "a.txt": "één" });
    const program = `main : List Text → Task 𝟙 ✗ Text needs read, write, print
  [from, to] ⇒
    t ← from @ read ▷ (✗ e ✗ explained e)
    ← (to, t ⧺ t) @ write ▷ (✗ e ✗ explained e)
  _ ⇒ ✗ "two names\\n"
`;
    expect(ran(program, "", join(root, "a.txt"), join(root, "b.txt"))).toMatchObject({ status: 0, stderr: "" });
    expect(readFileSync(join(root, "b.txt"), "utf8")).toBe("éénéén");
    expect(ran(program, "", "/none", "/b")).toMatchObject({ status: 1, stderr: "[FILE_MISSING]: there is no `/none`\n" });
    expect(ran(program, "", process.execPath, "/b")).toMatchObject({ status: 1, stderr: expect.stringContaining("[FILE_NOT_TEXT]") });
    expect(ran(program)).toMatchObject({ status: 1, stderr: "two names\n" });
  });

  test("reads its input line by line", () => {
    const long = "é".repeat(50_000);
    expect(
      ran(`main : List Text → Task 𝟙 ✗ Text needs line, print
  _ ⇒
    found ← () @ line ▷ (✗ e ✗ explained e)
    ⇒ found ▷ (Some t ↦ counted t; None ↦ answer ())

counted : Text → Task 𝟙 ✗ Text needs line, print
  t ⇒
    ← decimal (scalars t) ⧺ "\\n" @ print
    ⇒ main []
`, `a\n\n${long}\nbc`).stdout,
    ).toBe("1\n0\n50000\n2\n");
  });

  test("keeps only what it still needs in memory", () => {
    const program = build_text(`main : List Text → Task 𝟙 needs print
  _ ⇒ ⇒ loop 400000 ["a", "b"] (n ↦ n)

loop : ℤ × List Text × (ℤ → ℤ) → Task 𝟙 needs print
  0, words, f ⇒ ⇒ fold words "" (a, b ↦ a ⧺ b) ⧺ decimal (f 1) ⧺ "\\n" @ print
  n, words, f ⇒
    ← answer ()
    used = #(numbers 40 [])
    ⇒ loop (n - 1) (words ▷ (a ∷ b ∷ _ ↦ ["" ⧺ b, "" ⧺ a]; _ ↦ [])) (n mod 1000 = 0 ▷ (True ↦ (k ↦ f k + used); False ↦ f))

numbers : ℤ × List ℤ → List ℤ
  n, ns  ↦ ns   when n ≤ 0
  n, ns  ↦ numbers (n - 1) (n ∷ ns)
`, "build");
    const measured = run_measured(program);
    expect(measured).toMatchObject({ status: 0, stdout: "ab16001\n", stderr: "" });
    expect(measured.memory).toBeLessThan(33_554_432);
  });
});

describe("what a script starts", () => {
  test("runs beside it, and a machine keeps its state when a question fails", () => {
    expect(
      ran(`Asked = Add ℤ ⊎ Bad
Wrong = Wrong ℤ

counter : Asked ⇝ ℤ ✗ Wrong
  Count 0
  Count n ? Add k  ! n + k  ⇒ Count (n + k)
  Count n ? Bad    ✗ Wrong n
  _       ? ⊣      ⇒ ⊣

adds : (Service Asked ℤ ✗ Wrong) × ℤ × ℤ → Task ℤ ✗ Wrong needs sleep
  c, k, 0 ⇒ ⇒ Add k @ c
  c, k, times ⇒
    _ ← Add k @ c
    ← 1 @ sleep
    ⇒ adds c k (times - 1)

main : List Text → Task ℤ needs sleep
  _ ⇒
    c ← start counter
    a ← start (adds c 1 9)
    b ← start (adds c 10 4)
    _ ← wait a ▷ (✗ _ ↦ 0)
    _ ← wait b ▷ (✗ _ ↦ 0)
    n ← Bad @ c ▷ (✗ Wrong n ↦ n)
    m ← Add 1 @ c ▷ (✗ _ ↦ 0)
    ! n * 2 + m
`),
    ).toMatchObject({ status: 181, stderr: "" });
  });

  const started = (steps: string) =>
    ran(`Odd = Odd ℤ

divided : ℤ × ℤ → Task ℤ ✗ Odd needs sleep
  by, time ⇒
    ← time @ sleep
    ⇒ by = 7 ▷ (True ↦ odd by; False ↦ answer (100 / by))

odd : ℤ → Task ℤ ✗ Odd
  n ⇒ ✗ Odd n

deep : ℤ → ℤ
  trust finishes
  n ↦ 1 + deep (n + 1)

outer : 𝟙 → Task 𝟙 needs sleep, print
  () ⇒
    _ ← start (late ())
    ← 5 @ sleep

late : 𝟙 → Task 𝟙 needs sleep, print
  () ⇒
    ← 20 @ sleep
    ← "too late\\n" @ print

sunk : 𝟙 → Task ℤ
  () ⇒
    ← answer ()
    ! deep 0

main : List Text → Task 𝟙 needs sleep, print
  _ ⇒
${steps}
`);

  test("can give, fail, or break without breaking its owner", () => {
    expect(
      started(`    a ← start (divided 5 3)
    b ← start (divided 7 1)
    c ← start (divided 0 1)
    d ← start (sunk ())
    x ← wait a ▷ (✗ _ ↦ 0)
    y ← wait b ▷ (✗ Odd n ↦ n; ✗ Fault _ ↦ 0)
    z ← wait c ▷ (✗ Odd _ ↦ ""; ✗ Fault t ↦ t; n ↦ decimal n)
    w ← wait d ▷ (✗ Fault t ↦ t; n ↦ decimal n)
    ← decimal x ⧺ " " ⧺ decimal y ⧺ "\\n" ⧺ z ⧺ w @ print`),
    ).toMatchObject({
      status: 0,
      stdout: "20 7\n[DIVISION_BY_ZERO]: a number was divided by zero\n[STACK_EXHAUSTED]: a function called itself too many times before finishing\n",
      stderr: "",
    });
  });

  test("borrowers get a connection in the order they asked, also those who ask again", () => {
    expect(
      ran(`main : List Text → Task 𝟙 ✗ Text needs print
  _ ⇒
    pool ← reservoir 1
    first ← borrow_connection pool
    ⇒ first ▷ (Some (ticket, _) ↦ queued pool ticket; None ↦ missing ())

missing : 𝟙 → Task 𝟙 ✗ Text
  () ⇒ ✗ "No checkout"

queued : Reservoir ℤ × Checkout ℤ → Task 𝟙 ✗ Text needs print
  pool, ticket ⇒
    a ← start (turns pool 0 3)
    b ← start (turns pool 1 3)
    c ← start (turns pool 2 3)
    d ← start (turns pool 3 3)
    _ ← return_connection ticket None
    ← wait a ▷ (✗ Fault t ✗ t)
    ← wait b ▷ (✗ Fault t ✗ t)
    ← wait c ▷ (✗ Fault t ✗ t)
    ← wait d ▷ (✗ Fault t ✗ t)

turns : Reservoir ℤ × ℤ × ℤ → Task 𝟙 needs print
  _, _, 0 ⇒ ! ()
  pool, n, left ⇒
    found ← borrow_connection pool
    ← found ▷ (Some (ticket, _) ↦ used ticket n; None ↦ answer ())
    ⇒ turns pool n (left - 1)

used : Checkout ℤ × ℤ → Task 𝟙 needs print
  ticket, n ⇒
    ← decimal n @ print
    _ ← return_connection ticket None
    ! ()
`),
    ).toMatchObject({ status: 0, stdout: "012301230123" });
  });

  test("no borrower is left waiting, and timers go on while a connection changes hands", () => {
    expect(
      ran(`main : List Text → Task 𝟙 needs sleep, print
  _ ⇒
    a    ← reservoir 1
    b    ← reservoir 3
    many ← all_started [a, b, a, b, b, a, b, b, b, a, b, a]
    ok   ← all_end many
    ← said "several stores" ok
    ok   ← stopped_first 300
    ← said "the first one stopped" ok
    ok   ← late_first 20
    ← said "the first one late" ok
    ok   ← kept_until_stopped ()
    ← said "a holder that ends or is stopped" ok
    ok   ← sleeps_beside 10
    ← said "a sleep beside them" ok

said : Text × Bool → Task 𝟙 needs print
  what, ok ⇒ ⇒ what ⧺ (ok ▷ (True ↦ " goes on\\n"; False ↦ " waits\\n")) @ print

all_started : List (Reservoir ℤ) → Task (List (Running 𝟙)) needs sleep
  []             ⇒ ! []
  pool ∷ pools  ⇒
    r    ← start (turns pool 1 3 0)
    more ← all_started pools
    ! r ∷ more

all_end : List (Running 𝟙) → Task Bool needs sleep
  []       ⇒ ! True
  r ∷ rs  ⇒
    ended ← ended_within r 3000
    ⇒ ended ▷ (True ↦ all_end rs; False ↦ answer False)

turns : Reservoir ℤ × ℤ × ℤ × ℤ → Task 𝟙 needs sleep
  _, _, 0, _              ⇒ ! ()
  pool, time, left, idle  ⇒
    found ← borrow_connection pool
    ← time ▷ (0 ↦ answer (); _ ↦ time @ sleep)
    ← found ▷ (Some (ticket, _) ↦ returned ticket; None ↦ answer ())
    ← idles idle
    ⇒ turns pool time (left - 1) idle

returned : Checkout ℤ → Task 𝟙
  ticket ⇒
    _ ← return_connection ticket None
    ! ()

idles : ℤ → Task 𝟙
  0 ⇒ ! ()
  n ⇒
    ← answer ()
    ⇒ idles (n - 1)

stopped_first : ℤ → Task Bool needs sleep
  0 ⇒ ! True
  n ⇒
    pool  ← reservoir 1
    found ← borrow_connection pool
    first ← start (turns pool 0 1 0)
    ← idles 5
    next  ← start (turns pool 0 1 0)
    _     ← start (idles 600)
    ← idles 5
    ← found ▷ (Some (ticket, _) ↦ returned ticket; None ↦ answer ())
    ← idles n
    ← stop first
    ok    ← all_end [next]
    ⇒ ok ▷ (True ↦ stopped_first (n - 1); False ↦ answer False)

late_first : ℤ → Task Bool needs sleep
  0 ⇒ ! True
  n ⇒
    pool   ← reservoir 1
    holder ← start (turns pool (n mod 5 + 1) 1 0)
    ← idles 5
    first  ← start (turns pool 1 1 0)
    ← idles 5
    next   ← start (turns pool 1 1 0)
    _      ← ended_within first (n mod 7)
    ← stop first
    ok     ← all_end [holder, next]
    ⇒ ok ▷ (True ↦ late_first (n - 1); False ↦ answer False)

keeps : Reservoir ℤ × ℤ → Task 𝟙 needs sleep
  pool, time ⇒
    _ ← borrow_connection pool
    ← time @ sleep

kept_until_stopped : 𝟙 → Task Bool needs sleep
  () ⇒
    pool   ← reservoir 1
    ends   ← start (keeps pool 5)
    ← idles 5
    holder ← start (keeps pool 9000)
    ← idles 5
    next   ← start (turns pool 1 1 0)
    ok     ← all_end [ends]
    ← 5 @ sleep
    ← stop holder
    more   ← all_end [next]
    ! ok ∧ more

sleeps_beside : ℤ → Task Bool needs sleep
  0 ⇒ ! True
  n ⇒
    pool  ← reservoir 1
    a     ← start (turns pool 0 60000 (n - 1))
    b     ← start (turns pool 0 60000 (n - 1))
    ← 2 @ sleep
    ended ← ended_within a 0
    ← stop a
    ← stop b
    ⇒ ended ▷ (True ↦ answer False; False ↦ sleeps_beside (n - 1))
`),
    ).toMatchObject({
      status: 0,
      stdout: ["several stores", "the first one stopped", "the first one late", "a holder that ends or is stopped", "a sleep beside them"].map((what) => `${what} goes on\n`).join(""),
    });
  });

  test("first_ended gives the first of the scripts in the list that is over, however it ended", () => {
    expect(
      ran(`main : List Text → Task 𝟙 ✗ Text needs sleep, print
  words ⇒
    slow    ← start (after 5000 "slow")
    quick   ← start (after 20 "quick")
    failing ← start (divided 60 (#words - 1))
    a       ← first_ended [slow, quick, failing]
    b       ← first_ended [slow, failing]
    why     ← wait failing ▷ (_ ↦ "fine"; ✗ Fault _ ↦ "broken")
    c       ← first_ended [slow, quick, failing]
    stopper ← start (stopping slow)
    d       ← first_ended [slow]
    ← wait stopper ▷ (✗ Fault _ ↦ ())
    e       ← first_ended (keep [quick] (_ ↦ False))
    ← join (map [a, b, c, d, e] placed) " " ⧺ " " ⧺ why ⧺ "\\n" @ print

placed : Maybe ℤ → Text
  Some n ↦ decimal n
  None   ↦ "none"

after : ℤ × Text → Task Text needs sleep
  time, said ⇒
    ← time @ sleep
    ! said

divided : ℤ × ℤ → Task Text needs sleep
  time, n ⇒
    ← time @ sleep
    ! decimal (7 / n)

stopping : ∀ A. Running A → Task 𝟙 needs sleep
  r ⇒
    ← 20 @ sleep
    ← stop r
`, "", "one"),
    ).toMatchObject({ status: 0, stdout: "1 1 1 0 none broken\n", stderr: "" });
  });

  test("a loop over first_ended loses nothing while several scripts keep ending", () => {
    expect(
      ran(`main : List Text → Task 𝟙 needs sleep, print
  _ ⇒
    a     ← start (ticks 1 0)
    b     ← start (ticks 2 0)
    c     ← start (ticks 3 0)
    total ← heard [(1, 0, a), (2, 0, b), (3, 0, c)] 0 ▷ (✗ Fault _ ↦ 0)
    ← decimal total ⧺ "\\n" @ print

ticks : ℤ × ℤ → Task ℤ needs sleep
  who, n ⇒
    ← (n * who) mod 3 @ sleep
    ! who * 1000 + n

heard : List (ℤ × ℤ × Running ℤ) × ℤ → Task ℤ ✗ Fault needs sleep
  running, total ⇒
    first ← first_ended (map running (_, _, r ↦ r))
    ⇒ first ▷ (None ↦ answer total; Some at ↦ taken running at [] total)

taken : List (ℤ × ℤ × Running ℤ) × ℤ × List (ℤ × ℤ × Running ℤ) × ℤ → Task ℤ ✗ Fault needs sleep
  [], _, _, total ⇒ ! total
  (who, n, r) ∷ rest, 0, before, total ⇒
    value ← wait r
    ⇒ n < 200 ▷ (
        True  ↦ next_tick who (n + 1) (reverse before) rest (total + value);
        False ↦ heard (reverse before ⧺ rest) (total + value))
  row ∷ rest, at, before, total ⇒
    ← 0 @ sleep
    ⇒ taken rest (at - 1) (row ∷ before) total

next_tick : ℤ × ℤ × List (ℤ × ℤ × Running ℤ) × List (ℤ × ℤ × Running ℤ) × ℤ → Task ℤ ✗ Fault needs sleep
  who, n, before, rest, total ⇒
    r ← start (ticks who n)
    ⇒ heard (before ⧺ rest ⧺ [(who, n, r)]) total
`),
    ).toMatchObject({ status: 0, stdout: `${201 * 6000 + 3 * 20100}\n`, stderr: "" });
  });

  test("a mailbox keeps every letter in order, wakes its reader and loses nothing when a reader is stopped", () => {
    expect(ran(`main : List Text → Task 𝟙 ✗ Text needs sleep, print
  _ ⇒
    box     ← mailbox ()
    ← post box 1
    ← post box 2
    early   ← letters box
    _       ← start (senders_to box 3)
    total   ← heard box 0 0
    late    ← start (letters box)
    idle    ← ended_within late 20
    ← post box 9
    all     ← wait late ▷ (✗ Fault _ ↦ [])
    stopped ← start (letters box)
    _       ← ended_within stopped 1
    ← stop stopped
    ← post box 7
    kept    ← letters box
    none    ← letters_within box 20
    waiting ← start (letters_within box 5000)
    _       ← ended_within waiting 1
    ← post box 4
    some    ← wait waiting ▷ (✗ Fault _ ↦ [])
    ← shown early ⧺ " " ⧺ decimal total ⧺ " " ⧺ (idle ▷ (True ↦ "early"; False ↦ "waited")) ⧺ " " ⧺ shown all ⧺ " " ⧺ shown kept ⧺ " [" ⧺ shown none ⧺ "] " ⧺ shown some ⧺ "\\n" @ print

shown : List ℤ → Text
  ns ↦ join (map ns decimal) ","

senders_to : Mailbox ℤ × ℤ → Task 𝟙 needs sleep
  box, 0 ⇒ ! ()
  box, n ⇒
    one ← start (sending box n 1000)
    ← senders_to box (n - 1)
    ⇒ wait one ▷ (✗ _ ↦ ())

sending : Mailbox ℤ × ℤ × ℤ → Task 𝟙 needs sleep
  _, _, 0 ⇒ ! ()
  box, who, left ⇒
    ← post box who
    ← left mod 100 = 0 ▷ (True ↦ who @ sleep; False ↦ answer ())
    ⇒ sending box who (left - 1)

heard : Mailbox ℤ × ℤ × ℤ → Task ℤ
  _, 3000, total ⇒ ! total
  box, count, total ⇒
    found ← letters box
    ⇒ heard box (count + #found) (fold found total (a, b ↦ a + b))
`)).toMatchObject({ status: 0, stdout: "1,2 6000 waited 9 7 [] 4\n", stderr: "" });
  });

  test("a cancelled checkout frees its place and closing a reservoir wakes waiters", () => {
    expect(
      ran(`main : List Text → Task 𝟙 needs sleep, print
  _ ⇒
    pool ← reservoir 1
    borrower ← start (holding pool)
    ← 10 @ sleep
    next ← start (holding pool)
    ← stop borrower
    ← 10 @ sleep
    waiting ← start (holding pool)
    _ ← drain_reservoir pool
    ← wait waiting ▷ (✗ _ ↦ ())
    ← stop next

holding : Reservoir Text → Task 𝟙 needs sleep, print
  pool ⇒
    result ← borrow_connection pool
    ⇒ result ▷ (Some _ ↦ holding_on (); None ↦ "closed" @ print)

holding_on : 𝟙 → Task 𝟙 needs sleep, print
  () ⇒
    ← "borrowed " @ print
    ← 1000 @ sleep
`),
    ).toMatchObject({ status: 0, stdout: "borrowed borrowed closed" });
  });

  test("ends with its owner or when it is stopped", () => {
    expect(
      started(`    a ← start (outer ())
    ← wait a ▷ (✗ _ ↦ ())
    b ← start (late ())
    ← stop b
    t ← wait b ▷ (✗ Fault t ↦ t; () ↦ "")
    ← 30 @ sleep
    ← t @ print`),
    ).toMatchObject({ status: 0, stdout: "[SCRIPT_STOPPED]: this script was stopped before it finished\n" });
  });

  test("is reported when it fails and nothing waits for it", () => {
    const report = "[SCRIPT_FAILED]: a started script failed, and nothing was waiting for it\n";
    expect(started("    _ ← start (divided 7 1)\n    ← 200 @ sleep")).toMatchObject({ status: 0, stderr: report });
    expect(started("    r ← start (forgets ())\n    ← wait r ▷ (✗ _ ↦ ())\n\nforgets : 𝟙 → Task 𝟙 needs sleep\n  () ⇒\n    r ← start (divided 7 1)\n    ← 200 @ sleep")).toMatchObject({ status: 0, stderr: report });
  });

  test("is reported when `main` ends, whose exit status stays", () => {
    const program = build_text(`main : List Text → Task ℤ ✗ Text needs sleep
  words ⇒
    a ← start (late "first" 1)
    b ← start (late "waited for" 1)
    c ← start (outer ())
    d ← start (late "still running" 9000)
    ← wait b ▷ (✗ _ ↦ ())
    ← 100 @ sleep
    ! words ▷ ([] ↦ 3; _ ✗ "main failed")

late : Text × ℤ → Task 𝟙 ✗ Text needs sleep
  why, time ⇒
    ← time @ sleep
    ✗ why

outer : 𝟙 → Task 𝟙 needs sleep
  () ⇒
    r ← start (late "inner" 20)
    ← 9000 @ sleep
`, "build");
    const failures = ["first", "inner"].map((why) => `[SCRIPT_FAILED]: a started script failed, and nothing was waiting for it. It said: ${why}\n`).join("");
    expect(run(program, "")).toMatchObject({ status: 3, stderr: failures });
    expect(run(program, "", "fail")).toMatchObject({ status: 1, stderr: `${failures}main failed\n` });
  });
});

describe("a port", () => {
  test("is answered by what `given` says, only inside it", () => {
    expect(
      tested(`port price : Text → ℤ ✗ Unknown
Unknown = Unknown Text

total : List Text × ℤ → Task ℤ ✗ Unknown needs price
  [], sum ⇒ ! sum
  w ∷ words, sum ⇒
    n ← w @ price
    ⇒ total words (sum + n)

twice : List Text → Task ℤ ✗ Unknown needs price
  words ⇒
    a ← total words 0 given price = (w ↦ doubled w)
    b ← total words 0
    ! a * 100 + b

doubled : Text → Task ℤ ✗ Unknown needs price
  w ⇒
    n ← w @ price
    ! n * 2

test twice from "docs/core.md"
  ["a", "b"] given price = ("a" ↦ answer 1; _ ↦ answer 2)  ↦ 603
  ["a", "b"] given price = ("a" ↦ answer 1; w ✗ Unknown w)  ✗ Unknown "b"
`),
    ).toMatchObject({ status: 0, stdout: "2 passed\n" });
  });

  test("answers many network guests at the same time", async () => {
    const server = watched(build_text(`main : List Text → Task 𝟙 ✗ Text needs listen, accept, receive, send, print
  _ ⇒
    door ← ("127.0.0.1", 18231) @ listen ▷ (✗ e ✗ net_explained e)
    ← "open\\n" @ print
    ⇒ serving door

serving : Listener → Task 𝟙 ✗ Text needs accept, receive, send
  door ⇒
    guest ← door @ accept ▷ (✗ e ✗ net_explained e)
    _ ← start (echoed guest)
    ⇒ serving door

echoed : Connection → Task 𝟙 ✗ NetError needs receive, send
  guest ⇒
    found ← guest @ receive
    ⇒ found ▷ (Some t ↦ replied guest t; None ↦ answer ())

replied : Connection × Text → Task 𝟙 ✗ NetError needs receive, send
  guest, t ⇒
    ← (guest, "<" ⧺ t ⧺ ">") @ send
    ⇒ echoed guest
`, "build"), []);
    await server.until("open");
    const talk = (words: string) =>
      new Promise<string>((resolve, reject) => {
        const socket = createConnection({ host: "127.0.0.1", port: 18231 }, () => socket.write(words));
        const seen = { text: "" };
        socket.setTimeout(4000, () => reject(new Error(`no answer to ${words}`)));
        socket.on("error", reject);
        socket.on("end", () => resolve(seen.text));
        socket.on("data", (part) => {
          seen.text += part.toString();
          if (seen.text.endsWith(">")) socket.end();
        });
      });
    const guests = Array.from({ length: 60 }, (_, n) => `guest é ${n}`);
    expect(await Promise.all(guests.map(talk))).toEqual(guests.map((words) => `<${words}>`));
  });

  test("keeps a connection open for whoever gets it, and closes it with the last one", () => {
    expect(
      ran(`main : List Text → Task 𝟙 ✗ Text needs listen, connect, accept, send, receive, print
  _ ⇒
    door  ← ("127.0.0.1", 18232) @ listen ▷ (✗ e ✗ net_explained e)
    asked ← start (reached 0)
    found ← wait asked ▷ (some ↦ some; ✗ _ ↦ [])
    guest ← door @ accept ▷ (✗ e ✗ net_explained e)
    sent  ← start (greeted found)
    ← wait sent ▷ (✗ _ ↦ ())
    first ← guest @ receive ▷ (✗ e ✗ net_explained e)
    last  ← guest @ receive ▷ (✗ e ✗ net_explained e)
    ← shown first ⧺ shown last @ print

shown : Maybe Text → Text
  Some t  ↦ t ⧺ ";"
  None    ↦ "end\\n"

reached : ℤ → Task (List (ℤ × Connection)) ✗ NetError needs connect
  n ⇒
    guest ← ("127.0.0.1", 18232) @ connect
    ! [(n, guest)]

greeted : List (ℤ × Connection) → Task 𝟙 needs send
  (_, guest) ∷ _ ⇒
    ← (guest, "hello") @ send ▷ (✗ _ ↦ ())
  [] ⇒ ! ()
`),
    ).toMatchObject({ status: 0, stdout: "hello;end\n", stderr: "" });
  });

  test("runs another program without stopping the rest", () => {
    expect(
      ran(`main : List Text → Task ℤ needs run, sleep, print
  _ ⇒
    r ← start (["/bin/sh", "-c", "sleep 0.05; exit 3"] @ run)
    ← 5 @ sleep
    ← "first\\n" @ print
    ⇒ wait r ▷ (n ↦ n; ✗ _ ↦ 9)
`),
    ).toMatchObject({ status: 3, stdout: "first\n" });
  });
});

test("only the selected task runs, and cleanup failures pass through the original handler", () => {
  const program = build_text(`Cause = Missing Text ⊎ Damaged

work : Text → Task ℤ ✗ Cause
  "" ⇒ ! 42
  "lost" ⇒ ✗ Missing "file"
  _ ⇒ ✗ Damaged

clean : Text → Task Text ✗ Cause needs print
  why ⇒
    ← "clean/" @ print
    ⇒ why ▷ ("bad" ↦ broken (); _ ↦ answer why)

broken : 𝟙 → Task Text ✗ Cause
  () ⇒ ✗ Missing "again"

attempt : Text → Task Text ✗ Cause needs print
  input ⇒
    result ← work input ▷ (n ↦ decimal n; ✗ Missing what ⇒ clean what; ✗ Damaged ⇒ clean "bad")
    ! "result/" ⧺ result

main : List Text → Task 𝟙 needs print
  args ⇒
    result ← attempt (join args "") ▷ (✗ Missing t ↦ "outer/" ⧺ t; ✗ Damaged ↦ "unexpected")
    ⇒ result @ print
`, "build");
  for (const [input, stdout] of [["", "result/42"], ["lost", "clean/result/file"], ["bad", "clean/outer/again"]] as const) {
    expect(run(program, "", input)).toMatchObject({ status: 0, stdout, stderr: "" });
  }
});

test("a success arm can continue a task without catching any of its failures", () => {
  const program = build_text(`next : ℤ → Task ℤ ✗ Text
  0 ⇒ ✗ "zero"
  n ⇒ ! n + 1

twice : ℤ → Task ℤ ✗ Text
  n ⇒
    a ← next n ▷ (x ⇒ next x)
    ⇒ next a ▷ (x ⇒ next x)

main : List Text → Task 𝟙 ✗ Text needs print
  args ⇒
    value ← twice (#args)
    ⇒ decimal value @ print
`, "build");
  expect(run(program, "", "one")).toMatchObject({ status: 0, stdout: "5", stderr: "" });
  expect(run(program)).toMatchObject({ status: 1, stdout: "", stderr: expect.stringContaining("zero") });
});

test("a wildcard handles either a text or tagged failure without trying to read the failure as a tag", () => {
  const program = build_text(`Missing = Missing

selected : Text → Text ✗ Text
  "" ✗ "empty"
  other ↦ other

named : Text → Text ✗ Missing
  "?" ✗ Missing
  name ↦ name

main : Text → Text
  input ↦ named (selected input) ▷ (✗ _ ↦ "absent")
`, "build");
  for (const [input, expected] of [["", "absent"], ["?", "absent"], ["name", "name"]] as const) {
    expect(run(program, input)).toMatchObject({ status: 0, stdout: expected });
  }
});
