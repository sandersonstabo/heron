import { describe, expect, test } from "vitest";
import { problems } from "../heron.ts";

const inside = (steps: string, needs = "needs print, read, sleep") => problems(`E = E ℤ

f : ℤ → Task ℤ ✗ E ⊎ FileError ${needs}
  n ⇒
${steps}
`);

describe("a script", () => {
  test("may bind, replace names, handle failures and go on in another script", () => {
    expect(inside(`    t ← "a" @ read
    t = t ⧺ "b"
    k ← "c" @ read ▷ (✗ NoFile _ ↦ ""; ✗ e ✗ e)
    ← t ⧺ k @ print
    ⇒ n > 3 ▷ (True ↦ answer n; False ↦ f (n + 1))`)).toEqual([]);
  });

  test("must say which failures and ports it has", () => {
    expect(problems("f : 𝟙 → Task Text needs read\n  () ⇒\n    t ← \"a\" @ read\n    ! t\n")).toEqual([
      "this can fail with FileError, which the type of `f` does not say",
    ]);
    expect(inside(`    ← "a" @ print
    ! n`, "needs read")).toEqual(["`f` can reach `print`, so its type must say `needs print`"]);
    expect(problems("f : ℤ → Task 𝟙 needs print\n  n ⇒ ⇒ decimal n @ print\n\ng : ℤ → Task 𝟙\n  n ⇒ ⇒ f n\n")).toEqual([
      "`g` can reach `print`, so its type must say `needs print`",
    ]);
  });

  test("does not count a port that is replaced", () => {
    expect(problems("f : ℤ → Task 𝟙 needs print\n  n ⇒ ⇒ decimal n @ print\n\ng : ℤ → Task 𝟙\n  n ⇒ ⇒ f n given print = (_ ↦ answer ())\n")).toEqual([]);
  });

  test("cannot be used where a value is needed, or the other way round", () => {
    expect(inside("    x ← n + 1\n    ! x")).toEqual(["`←` waits for a task, but this gives ℤ"]);
    expect(inside("    x = f n\n    ! x")).toEqual(["this is (Task ℤ ✗ E ⊎ FileError), but ℤ is needed here"]);
    expect(inside("    ← f n\n    ! 1")).toEqual(["this step gives ℤ, so name it before `←`, or write `_ ←` to drop it"]);
    expect(inside("    x ← 1 @ n\n    ! 1")).toEqual(["after `@` comes a port or a started machine, and this is ℤ"]);
    expect(inside("    x = read\n    ! 1")).toEqual(["`read` is a port, so ask it with `@`"]);
  });

  test("a success continuation needs no failure, but an actual failure rule does", () => {
    expect(inside("    a ← answer n ▷ (k ⇒ answer (k + 1))\n    ⇒ answer a ▷ (k ⇒ answer k)")).toEqual([]);
    expect(inside("    ⇒ answer n ▷ (✗ _ ↦ 0)")).toEqual(["nothing here can fail, so there is no failure to handle"]);
  });

  test("ends once, and says what it gives", () => {
    expect(inside("    ! n\n    ! n")).toEqual(["nothing can follow the step that ends a script"]);
    expect(inside("    ← \"a\" @ print")).toEqual(["this is 𝟙, but ℤ is needed here"]);
  });

  test("must reach a step that waits before it calls itself", () => {
    expect(inside("    ⇒ f (n + 1)")).toEqual(["`f` promises to finish, but nothing is known to get smaller each time it comes back here"]);
    expect(inside("    x ← f (n + 1)\n    ! x")).toEqual(["`f` promises to finish, but nothing is known to get smaller each time it comes back here"]);
    expect(inside("    ← 5 @ sleep\n    ⇒ f (n + 1)")).toEqual([]);
  });

  test("covers every input, and only has steps when its arrow says so", () => {
    expect(problems("f : Bool → Task ℤ\n  True ⇒ ! 1\n")).toEqual(["`f` has no rule for False"]);
    expect(problems("f : ℤ → ℤ\n  n ⇒ ! n\n")).toEqual(["only a script has steps, and its type has the form `A → Task B`"]);
    expect(problems("f : ℤ → Task ℤ\n  n ↦ n\n  n ⇒ ! n\n")).toEqual(["only a function has rules with `↦`"]);
  });

  test("uses a value that must be used once in exactly one step", () => {
    const once = (steps: string) => problems(`T = T ℤ\n\nf : T¹ → Task ℤ needs sleep\n  t ⇒\n${steps}\n`);
    expect(once("    ← 1 @ sleep\n    T n = spent t\n    ! n")).toEqual([]);
    expect(once("    ← 1 @ sleep\n    ! 2")).toEqual(["`t` must be used exactly once, and nothing uses it"]);
    expect(once("    T n = spent t\n    T m = spent t\n    ! n + m")).toEqual(["`t` must be used exactly once, and it is used again"]);
    expect(once("    kept = f t\n    n ← kept\n    ! n")).toEqual(["`f` promises to finish, but nothing is known to get smaller each time it comes back here"]);
    const again = "\n\ng : T¹ → Task ℤ\n  t ⇒\n    T n = spent t\n    ! n";
    expect(once(`    kept = g t\n    n ← kept\n    ! n${again}`)).toEqual([]);
    expect(once(`    kept = g t\n    n ← kept\n    m ← kept\n    ! n + m${again}`)).toEqual(["`kept` must be used exactly once, and it is used again"]);
    const port = "\n\nport take : T¹ → ℤ";
    const asked = (source: string) => problems(`T = T ℤ\n\nf : T¹ → Task ℤ needs take\n  t ⇒\n    kept = ${source}\n    n ← kept\n    m ← kept\n    ! n + m${port}\n`);
    expect(asked("t @ take")).toEqual(["`kept` must be used exactly once, and it is used again"]);
    expect(asked("t @ take given take = (t ↦ t @ take)")).toEqual(["`kept` must be used exactly once, and it is used again"]);
    expect(once(`    r ← start (answer t)\n    a ← wait r ▷ (✗ Fault _ ↦ once (T 1))\n    b ← wait r ▷ (✗ Fault _ ↦ once (T 1))\n    ← stop r\n    ! 1`)).toContain("`r` must be used exactly once, and it is used again");
  });
});

describe("a started script or machine", () => {
  test("can fail with what it says, or with a fault", () => {
    expect(inside("    ← 1 @ sleep\n    r ← start (f 1)\n    x ← wait r ▷ (✗ Fault _ ↦ 0)\n    ! x")).toEqual([]);
    expect(inside("    ← 1 @ sleep\n    r ← start (f 1)\n    ⇒ wait r")).toEqual(["this can fail with Fault, which the type of `f` does not say"]);
  });

  test("answers every question once when it is a machine", () => {
    const started = (rules: string) => problems(`m : ℤ ⇝ ℤ\n  S\n  S ? ⊣ ⇒ ⊣\n${rules}\n\nf : ℤ → Task ℤ\n  n ⇒\n    h ← start m\n    ⇒ n @ h\n`);
    expect(started("  S ? n ! n ⇒ S")).toEqual([]);
    const sentence = "`m` can only be started when every rule sends one answer and goes on with `⇒`, or fails";
    expect(started("  S ? n ! n ! n ⇒ S")).toEqual([sentence]);
    expect(started("  S ? n ⇒ S")).toEqual([sentence]);
    expect(started("  S ? n ! n ⇒ ⊣")).toEqual([sentence]);
  });
});

describe("a port", () => {
  test("is known, declared and answered", () => {
    expect(problems("f : ℤ → Task ℤ needs price\n  n ⇒ ! n\n")).toEqual(["there is no port `price`"]);
    expect(problems("port price : Text → ℤ\n\nmain : List Text → Task ℤ needs price\n  _ ⇒ ⇒ \"a\" @ price\n")).toEqual([
      "nothing answers the port `price`, so give it rules, or replace it with `given`",
    ]);
    expect(problems("port price : Text → ℤ needs sleep\n  t ⇒\n    ← 1 @ sleep\n    ! scalars t\n\nmain : List Text → Task ℤ needs price\n  _ ⇒ ⇒ \"a\" @ price\n")).toEqual([]);
  });

  test("is replaced by something of its own type", () => {
    const given = (with_: string) => problems(`port price : Text → ℤ\n\nf : 𝟙 → Task ℤ needs price\n  () ⇒ ⇒ "a" @ price\n\ng : 𝟙 → Task ℤ\n  () ⇒ ⇒ f () given price = ${with_}\n`);
    expect(given("(t ↦ answer (scalars t))")).toEqual([]);
    expect(given("(t ↦ answer t)")).toEqual(["this is (Text → Task Text), but (Text → Task ℤ) is needed here"]);
  });

  test("never reaches the outside from a test", () => {
    const tested = (more: string) => problems(`f : Text → Task 𝟙 needs print\n  t ⇒ ⇒ t @ print\n\ntest f from "docs/core.md"\n  "a"${more} ↦ ()\n`);
    expect(tested("")).toEqual(["a test never reaches the outside, so say what answers `print` with `given`"]);
    expect(tested(" given print = (_ ↦ answer ())")).toEqual([]);
  });
});

describe("running a task in a handler", () => {
  const recovery = (arm: string, type = "ℤ", effects = "") => problems(`Retry = Retry
Gone = Gone
Token = Token Text

work : 𝟙 → Task ℤ ✗ Retry
  () ⇒ ✗ Retry

close_it : Token¹ → Task ℤ ✗ Gone needs print
  t ⇒
    Token name = spent t
    ← name @ print
    ✗ Gone

checked : Token¹ → Task ${type} ${effects}
  t ⇒ ⇒ work () ▷ (${arm})
`);

  test("the handler contributes its ports, result and failures and consumes ownership only on its own path", () => {
    const arms = "n ⇒ close_it t; ✗ e ⇒ close_it t";
    expect(recovery(arms, "ℤ", "✗ Gone needs print")).toEqual([]);
    expect(recovery(arms, "ℤ", "needs print").join()).toContain("can fail with Gone");
    expect(recovery(arms, "ℤ", "✗ Gone").join()).toContain("print");
    expect(recovery(arms, "Text", "✗ Gone needs print").join()).toContain("Text");
    expect(recovery("✗ e ⇒ close_it t", "ℤ", "✗ Gone needs print").join()).toContain("exactly once");
    expect(recovery("✗ e ⇒ 5").join()).toContain("`⇒` runs a task in this rule");
  });

  test("a pure handler cannot run a task", () => {
    expect(problems("f : ℤ → ℤ ✗ Text\n  n ✗ decimal n\n\ng : ℤ → ℤ\n  n ↦ f n ▷ (✗ e ⇒ answer 5)\n").join()).toContain("only a step");
  });
});
