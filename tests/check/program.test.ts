import { describe, expect, test } from "vitest";
import { problems as mistakes } from "../heron.ts";

const door = (rules: string) => `Event = Push ⊎ Lock ℤ\n\ndoor : Event ⇝ Text\n  Open\n${rules}`;

describe("types", () => {
  test("a value of the wrong type names both types", () => {
    expect(mistakes("f : ℤ → List Text\n  n ↦ [n]\n")).toEqual(["this is List ℤ, but List Text is needed here"]);
  });

  test("a type variable cannot become a concrete type", () => {
    expect(mistakes("f : ∀ A. A → A\n  x ↦ 1\n")).toEqual(["this is ℤ, but A is needed here"]);
  });

  test("a value cannot contain itself", () => {
    expect(mistakes("f : ℤ → ℤ\n  n ↦ (x ↦ x x) n\n")).not.toEqual([]);
  });

  test("a hidden failure is reported, even inside a pipeline", () => {
    expect(mistakes("f : Text → ℤ\n  t ↦ t ▷ digits\n\ndigits : Char ⇝¹ ℤ ✗ NotHex\n  Go\n  Go ? ⊣  ! 0\n  Go ? c  ✗ NotHex c\n")).toEqual([
      "this can fail with NotHex, which the type of `f` does not say",
    ]);
  });

  test("a function that can fail cannot be passed where failure is not expected", () => {
    expect(mistakes("f : List Text → List ℤ\n  ts ↦ map ts from_hex\n")).toHaveLength(1);
  });

  test("machines only connect when their types meet", () => {
    const source = "f : Text → List ℤ\n  t ↦ t ▷ one ⨟ two\n\none : Char ⇝ Text\n  Go\n  Go ? ⊣ ⇒ ⊣\n  Go ? c ! text c ⇒ Go\n\ntwo : ℤ ⇝ ℤ\n  Go\n  Go ? ⊣ ⇒ ⊣\n  Go ? n ! n ⇒ Go\n";
    expect(mistakes(source)).toEqual(["this is Text, but ℤ is needed here"]);
  });
});

describe("missing rules", () => {
  test("a function names the shape it forgot", () => {
    expect(mistakes("f : List Bool × Bool → ℤ\n  [], _ ↦ 0\n  _, True ↦ 1\n  True ∷ _, _ ↦ 2\n")).toEqual([
      "`f` has no rule for (False ∷ _, False)",
    ]);
  });

  test("a function over numbers needs a rule for the rest", () => {
    expect(mistakes("f : ℤ → ℤ\n  1 ↦ 1\n")).toEqual(["`f` has no rule for _"]);
  });

  test("a guarded rule does not count as covering its case", () => {
    expect(mistakes("f : Bool → ℤ\n  True ↦ 1\n  False ↦ 0 when 1 < 2\n")).toEqual(["`f` has no rule for False"]);
  });

  test("a machine names the state and input it forgot", () => {
    expect(mistakes(door("  Open ? ⊣ ⇒ ⊣\n  Open ? Push ⇒ Shut 1\n  Open ? Lock n ⇒ Shut n\n  Shut _ ? ⊣ ⇒ ⊣\n  Shut 1 ? Lock _ ⇒ Open\n  Shut _ ? Push ⇒ Open\n"))).toEqual([
      "`door` has no rule for `Shut _ ? Lock _`",
    ]);
  });

  test("a machine must handle the end of its input", () => {
    expect(mistakes(door("  Open ? Push ⇒ Open\n  Open ? Lock _ ⇒ Open\n"))).toEqual(["`door` has no rule for `Open ? ⊣`"]);
  });
});

describe("local names", () => {
  test("a later name can use an earlier one, but not the other way round", () => {
    expect(mistakes("f : ℤ → ℤ\n  n ↦ b where a = n + 1, b = a * 2\n")).toEqual([]);
    expect(mistakes("f : ℤ → ℤ\n  n ↦ b where b = a * 2, a = n + 1\n")).toEqual(["there is no value called `a`"]);
  });

  test("a pattern must cover its value", () => {
    expect(mistakes("f : List ℤ → ℤ\n  xs ↦ x where x ∷ _ = xs\n")).toEqual(["this pattern does not cover []"]);
  });

  test("a hidden failure is still reported", () => {
    expect(mistakes("f : Text → ℤ\n  t ↦ n where n = from_hex t\n")).toHaveLength(1);
  });
});

describe("machines", () => {
  test("handing input back in a circle is rejected", () => {
    expect(mistakes(door("  Open ? _ ⇒ Shut ↩\n  Shut ? _ ⇒ Open ↩\n"))).toEqual([
      "`door` can hand input back forever, starting from `Open`",
    ]);
  });

  test("a machine that sends once must halt when it sends", () => {
    expect(mistakes("f : Char ⇝¹ ℤ\n  Go\n  Go ? ⊣ ! 1\n  Go ? _ ! 2 ⇒ Go\n")).toEqual([
      "`f` is `⇝¹`, so it must halt exactly when it sends",
    ]);
  });

  test("two machines can use the same state name differently", () => {
    const machine = (name: string, state: string, start: string) => `${name} : Char ⇝¹ ℤ\n  ${start}\n  ${state} ? ⊣ ! 1\n  ${state} ? _ ⇒ ${start}\n`;
    expect(mistakes(`${machine("f", "Go", "Go")}\n${machine("g", "Go _", "Go 1")}`)).toEqual([]);
  });

  test("handing input back in a circle is found without a state name", () => {
    expect(mistakes("f : Char ⇝ ℤ\n  Go\n  ? _ ⇒ Go ↩\n")).toEqual(["`f` can hand input back forever, starting from `Go`"]);
  });

  test("a variable never stands for the end of input", () => {
    expect(mistakes("f : Text ⇝¹ ℤ\n  Go\n  Go ? x ! scalars x\n")).toEqual(["`f` has no rule for `Go ? ⊣`"]);
  });

  test("a machine must halt once its input has ended", () => {
    const rest = "\n  Go ? _ ⇒ Go\n";
    expect(mistakes(`f : Char ⇝¹ ℤ\n  Go\n  Go ? 'a' ! 1${rest}`)).toEqual(["`f` must halt after `⊣`, because no more input comes"]);
    expect(mistakes(`f : Char ⇝¹ ℤ\n  Go\n  Go ? ⊣ ! 1${rest}`)).toEqual([]);
  });

  test("a rule ends in one way", () => {
    const ending = "a rule sends first, and then continues with `⇒`, halts or fails, once";
    const with_actions = (actions: string) => mistakes(`f : Char ⇝ ℤ ✗ Text\n  Go\n  Go ? ⊣ ⇒ ⊣\n  Go ? _ ${actions}\n`);
    expect(with_actions("⇒ ⊣ ⇒ Go")).toEqual([ending]);
    expect(with_actions("⇒ Go ! 1")).toEqual([ending]);
    expect(with_actions("↩")).toEqual([ending]);
    expect(with_actions("! 1 ! 2 ✗ \"late\"")).toEqual([]);
  });

  test("a machine that sends once cannot send and then fail", () => {
    expect(mistakes("f : Char ⇝¹ ℤ ✗ Text\n  Go\n  Go ? _ ! 1 ✗ \"late\"\n")).toHaveLength(1);
  });

  test("a rule for a state that nothing enters is reported", () => {
    expect(mistakes(door("  _ ? ⊣ ⇒ ⊣\n  Open ? _ ⇒ Open\n  Dead ? _ ⇒ Open\n"))).toEqual(["`door` never enters the state `Dead`"]);
  });

  test("a state keeps the same field types everywhere", () => {
    expect(mistakes(door("  Open ? ⊣ ⇒ ⊣\n  Open ? Push ⇒ Shut 1\n  Open ? _ ⇒ Shut \"a\"\n  Shut _ ? _ ⇒ ⊣\n"))).toEqual([
      "this is Text, but ℤ is needed here",
    ]);
  });
});

describe("soundness", () => {
  test("a type variable is not the type that shares its name", () => {
    expect(mistakes("A = Wrong\n\nf : ∀ A. A → A\n  _ ↦ Wrong\n")).toContain("the type variable `A` is also the name of a type");
  });

  test("failures of different types stay apart", () => {
    expect(mistakes("f : ℤ → Text ✗ Text\n  _ ↦ (True, a, _ ✗ a; False, _, b ✗ b) False \"oops\" 7\n")).toEqual([
      "this can fail with ℤ, which the type of `f` does not say",
    ]);
  });

  test("a function may fail less than its type allows, but never more", () => {
    const start = "One = One\nTwo = Two\n\nsafe : ℤ → ℤ\n  n ↦ n\n\nboth : ℤ → ℤ ✗ One ⊎ Two\n  _ ✗ Two\n\nrun : (ℤ → ℤ ✗ One) → ℤ ✗ One\n  g ↦ g 0\n\n";
    expect(mistakes(`${start}f : ℤ → ℤ ✗ One\n  _ ↦ run safe\n`)).toEqual([]);
    expect(mistakes(`${start}f : ℤ → ℤ ✗ One\n  _ ↦ run both\n`)).toHaveLength(1);
  });

  test("failures joined in a type can be told apart", () => {
    expect(mistakes("f : ℤ → Text ✗ ℤ ⊎ Bool\n  0 ✗ 1\n  _ ✗ True\n")).toEqual([
      "failures joined with `⊎` must be different data types",
    ]);
  });

  test("a function that may never return is not total", () => {
    const partial = "loop : ℤ ⇀ ℤ\n  n ↦ loop n\n\n";
    expect(mistakes(`${partial}f : ℤ → ℤ\n  n ↦ loop n\n`)).toEqual(["this may never return, but `f` promises to"]);
    expect(mistakes(`${partial}f : ℤ → List ℤ\n  n ↦ map [n] loop\n`)).toHaveLength(1);
    expect(mistakes(`${partial}f : ℤ ⇀ ℤ\n  n ↦ loop n\n`)).toEqual([]);
  });

  test("data cannot hold a function that takes the same data", () => {
    const refused = "`D` holds a function that takes `D`, so totality could not be promised";
    expect(mistakes("D = Pack (D → 𝟘)\n")).toEqual([refused]);
    expect(mistakes("Take A = Take (A → 𝟘)\nD = Pack (Take D)\n")).toEqual([refused]);
    expect(mistakes("D = Leaf ⊎ Grow (ℤ → D)\n")).toEqual([]);
  });

  test("only values that have an equality can be compared", () => {
    expect(mistakes("f : (ℤ → ℤ) → Bool\n  g ↦ g = g\n")).toEqual(["`=` cannot compare (ℤ → ℤ)"]);
    expect(mistakes("Held = Held (ℤ → ℤ)\n\nf : Held → Bool\n  h ↦ [h] = []\n")).toEqual(["`=` cannot compare List Held"]);
    expect(mistakes("f : ∀ A. A → Bool\n  x ↦ x ≠ x\n")).toEqual(["`≠` cannot compare A"]);
  });

  test("order is checked even when the type is found later", () => {
    expect(mistakes("f : (ℤ → ℤ) → Bool\n  g ↦ (x, y ↦ x < y) g g\n")).toEqual(["`<` cannot compare (ℤ → ℤ)"]);
  });

  test("a value nobody uses is still checked, and cannot define itself", () => {
    expect(mistakes("bad = 1 + \"oops\"\n")).toEqual(["this is Text, but ℤ is needed here"]);
    expect(mistakes("x = x\n")).toEqual(["the value `x` is defined by itself"]);
  });

  test("a rule that cannot apply or has the wrong form is reported", () => {
    const never = "this rule can never apply, because earlier rules cover everything it matches";
    expect(mistakes("f : Bool → ℤ\n  True ↦ 1\n  _ ↦ 2\n  False ↦ 3\n")).toEqual([never]);
    expect(mistakes(door("  _ ? ⊣ ⇒ ⊣\n  Open ? _ ⇒ Open\n  Open ? Push ⇒ Open\n"))).toEqual([never]);
    expect(mistakes("f : ℤ → ℤ\n  0 100\n  n ↦ n\n")).toEqual(["a function rule needs `↦` or `✗`"]);
    expect(mistakes("f : ℤ × ℤ → ℤ\n  x, x ↦ x\n")).toEqual(["`x` is bound twice in one pattern"]);
  });
});

describe("handled failures", () => {
  test("may name a failure that has one tag and leave the rest to one rule", () => {
    const source = (rest: string): string => `A = A Text ⊎ B\nC = C Text\n\nf : ℤ → ℤ ✗ A ⊎ C\n  1  ✗ A "a"\n  2  ✗ C "c"\n  3  ✗ B\n  n  ↦ n\n\ng : ℤ → Text\n  n ↦ f n ▷ (m ↦ decimal m; ✗ C t ↦ t; ${rest})\n`;
    expect(mistakes(source('✗ _ ↦ "other"'))).toEqual([]);
    expect(mistakes(source('✗ A t ↦ t'))).toEqual(["this choice has no rule for B"]);
    expect(mistakes(source('✗ _ ↦ "other"; ✗ _ ↦ "never"'))).toEqual(["this rule can never apply, because earlier rules cover everything it matches"]);
  });

  const start = "One = One\nTwo = Two ℤ\n\nrisky : ℤ → ℤ ✗ One ⊎ Two\n  0 ✗ One\n  1 ✗ Two 1\n  n ↦ n\n\n";

  test("a handled failure leaves the type and the others stay", () => {
    expect(mistakes(`${start}f : ℤ → ℤ ✗ Two\n  n ↦ risky n ▷ (x ↦ x; ✗ One ↦ 0)\n`)).toEqual([]);
    expect(mistakes(`${start}f : ℤ → ℤ\n  n ↦ risky n ▷ (x ↦ x; ✗ One ↦ 0)\n`)).toEqual([
      "this can fail with Two, which the type of `f` does not say",
    ]);
    expect(mistakes(`${start}f : ℤ → ℤ\n  n ↦ risky n ▷ (x ↦ x; ✗ _ ↦ 0)\n`)).toEqual([]);
  });

  test("a failure must be handled completely", () => {
    expect(mistakes(`${start}f : ℤ → ℤ ✗ One\n  n ↦ risky n ▷ (x ↦ x; ✗ Two 1 ↦ 0)\n`)).toEqual(["this choice has no rule for Two _"]);
  });

  test("there must be a failure to handle", () => {
    expect(mistakes("f : ℤ → ℤ\n  n ↦ n ▷ (x ↦ x; ✗ _ ↦ 0)\n")).toEqual([
      "nothing here can fail, so there is no failure to handle",
    ]);
  });
});

describe("the last unhandled failure", () => {
  const source = (choice: string) => `A = Up ⊎ Down
B = Lost ℤ

read_it : ℤ → ℤ ✗ A ⊎ B
  1 ✗ Up
  2 ✗ Down
  3 ✗ Lost 30
  n ↦ n

decode : B → ℤ
  Lost n ↦ n

recover : ℤ → ℤ
  n ↦ read_it n ▷ (${choice})
`;

  test("a final name belongs to the remaining type only after all earlier types are covered", () => {
    expect(mistakes(source("✗ Up ↦ 1; ✗ Down ↦ 2; ✗ e ↦ decode e"))).toEqual([]);
    expect(mistakes(source("✗ Up ↦ 1; ✗ e ↦ decode e"))).toEqual(["this choice has no rule for Down"]);
    expect(mistakes(source("✗ Up ↦ 1 when n > 0; ✗ Down ↦ 2; ✗ e ↦ decode e"))).toEqual(["this choice has no rule for Up"]);
    expect(mistakes(source("✗ e ↦ decode e"))).toEqual(["this pattern must name one of the failures or use `_`"]);
    expect(mistakes(source("✗ Up ↦ 1; ✗ e ↦ decode e; ✗ Down ↦ 2"))).toEqual(["this pattern must name one of the failures or use `_`"]);
  });
});

test.each(["Other ⊎ Lost", "Lost ⊎ Other"])("a wildcard in %s cannot drop a reachable once failure", (failures) => {
  const source = (arms: string) => `Ticket = Ticket ℤ
Lost = Lost (Ticket¹)
Other = Other

risky : ℤ → ℤ ✗ ${failures}
  0 ✗ Other
  1 ✗ Lost (once (Ticket 1))
  n ↦ n

recover : ℤ → ℤ
  n ↦ risky n ▷ (${arms})
`;
  const message = "this is Lost, which must be used exactly once, so `_` cannot drop it";
  expect(mistakes(source("✗ _ ↦ 0"))).toEqual([message]);
  expect(mistakes(source("✗ Lost x ↦ spent x ▷ (Ticket v ↦ v) when n > 0; ✗ _ ↦ 0"))).toEqual([message]);
  expect(mistakes(source("✗ Lost x ↦ spent x ▷ (Ticket v ↦ v); ✗ _ ↦ 0"))).toEqual([]);
});

test("a single wildcard can ignore failures whose runtime representations overlap", () => {
  const source = (arms: string) => `Bad = Bad

number : Text → ℤ ✗ Text
  "bad" ✗ "bad"
  name ↦ scalars name

checked : ℤ → ℤ ✗ Bad
  0 ✗ Bad
  n ↦ n

total : Text → ℤ
  name ↦ checked (number name) ▷ (${arms})
`;
  expect(mistakes(source("✗ _ ↦ 0"))).toEqual([]);
  expect(mistakes(source("✗ Bad ↦ 1; ✗ _ ↦ 0"))).toEqual(["these failures cannot be told apart, because they are not different data types"]);
  expect(mistakes(source("✗ e ↦ 0"))).toEqual(["these failures cannot be told apart, because they are not different data types"]);
});
