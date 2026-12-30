import { Data } from "effect";

export type Example = Data.TaggedEnum<{
  Equals: { readonly code: string; readonly gives: string };
  Definition: { readonly code: string };
}>;

export const Example = Data.taggedEnum<Example>();

export interface Entry {
  readonly symbols: ReadonlyArray<string>;
  readonly plain?: string;
  readonly name: string;
  readonly meaning: string;
  readonly example: Example;
}

export interface Section {
  readonly id: string;
  readonly title: string;
  readonly intro: string;
  readonly entries: ReadonlyArray<Entry>;
}

const equals = (code: string, gives: string) => Example.Equals({ code, gives });
const definition = (...lines: ReadonlyArray<string>) => Example.Definition({ code: lines.join("\n") });

const greeter = definition(
  "main : List Text → Task 𝟙 needs print",
  "  names ⇒",
  "    line = \"Hello, \" ⧺ join names \" and \"",
  "    ← line ⧺ \"\\n\" @ print",
);

const turnstile = definition(
  "Event = Coin ⊎ Push",
  "Gate  = Locked ⊎ Unlocked",
  "",
  "turnstile : Event ⇝ Text",
  "  Locked",
  "  Locked   ? Coin  ! \"thanks\"     ⇒ Unlocked",
  "  Locked   ? Push  ! \"pay first\"  ⇒ Locked",
  "  Unlocked ? Push  ! \"go on\"      ⇒ Locked",
  "  Unlocked ? Coin  ⇒ Unlocked",
  "  _        ? ⊣     ⇒ ⊣",
);

export const sections: ReadonlyArray<Section> = [
  {
    id: "definitions",
    title: "Definitions",
    intro: "A file is a list of definitions. Each one starts in column one, and every indented line below belongs to it. There are no comments: names say what a thing is for, and laws say what it does.",
    entries: [
      {
        symbols: [":"],
        name: "has type",
        meaning: "Gives a name its type. A function always has its type on the first line. For a plain value the type is optional.",
        example: definition(
          "double : ℤ → ℤ",
          "  n ↦ n * 2",
        ),
      },
      {
        symbols: ["="],
        name: "is defined as",
        meaning: "Defines a value, a type or a local name. Inside an expression the same mark compares two values.",
        example: definition(
          "limit = 40",
          "",
          "Row = List ℤ",
        ),
      },
      {
        symbols: ["⊎"],
        name: "or, between tags",
        meaning: "Separates the tags a data type can have. A value holds exactly one of them, and a function that takes the type must cover them all. After `✗` it joins the failures that can happen.",
        example: definition(
          "Shape = Circle ℤ ⊎ Square ℤ ⊎ Empty",
        ),
      },
      {
        symbols: ["{", "}"],
        name: "named fields",
        meaning: "Names the fields of a tag. The same braces build a value, make a changed copy, and match some of the fields in a pattern. `{name}` is short for `{name = name}`.",
        example: definition(
          "Bird = Bird {name : Text, age : ℤ}",
          "",
          "older : Bird → Bird",
          "  b ↦ b {age = b.age + 1}",
          "",
          "name_of : Bird → Text",
          "  Bird {name} ↦ name",
        ),
      },
      {
        symbols: ["use", "as", "type"],
        name: "bring in a module",
        meaning: "`use` brings in what a file gives. List names in parentheses to take only those. `as` puts everything behind a name, and `type` takes a type without its tags. A quoted path reads a file into the program while it is compiled.",
        example: definition(
          "use std/text/text as t",
          "use std/data/list (sorted)",
          "",
          "tidy : Text → List Text",
          "  line ↦ sorted (t.words line)",
        ),
      },
      {
        symbols: ["gives"],
        name: "make public",
        meaning: "Lists the names other files can use. Everything else is private. A type listed alone keeps its tags to itself, so only this file can build one. Add `⊎` after it to give the tags too.",
        example: definition(
          "gives Even, even_from",
          "",
          "Even = Even ℤ",
          "",
          "even_from : ℤ → Even",
          "  n ↦ Even (n * 2)",
        ),
      },
      {
        symbols: ["law", "∀", "."],
        name: "for all",
        meaning: "A `law` states what a function does for every input. The names after `∀` are the inputs, and a full stop ends the list. `heron test` proves the law, tries every input, or tries many and says so. In a type, `∀ A.` introduces a type that can be anything.",
        example: definition(
          "size : ℤ → ℤ",
          "  n  ↦ -n   when n < 0",
          "  n  ↦ n",
          "",
          "law size",
          "  ∀ n. size n ≥ 0",
        ),
      },
      {
        symbols: ["test", "from"],
        name: "answers from a source",
        meaning: "Lists inputs with answers that somebody else decided. `from` names the standard, book or page. Everything you decide yourself is a law.",
        example: definition(
          "is_leap : ℤ → Bool",
          "  y ↦ y mod 4 = 0 ∧ (y mod 100 ≠ 0 ∨ y mod 400 = 0)",
          "",
          "test is_leap from \"the Gregorian calendar\"",
          "  1900  ↦ False",
          "  2000  ↦ True",
        ),
      },
      {
        symbols: ["port"],
        name: "a question to the outside",
        meaning: "Declares something a script can ask the world outside. Files, clocks and connections are all ports. One without rules needs an answer through `given` before the program can run.",
        example: definition(
          "port price : Text → ℤ",
          "",
          "cost : Text × ℤ → Task ℤ needs price",
          "  name, n ⇒",
          "    each ← name @ price",
          "    ! each * n",
        ),
      },
      {
        symbols: ["ports"],
        name: "a group of ports",
        meaning: "Gives several ports one name, so a signature can stay short. Use the name after `needs` or in another group.",
        example: definition(
          "ports Copying = read, write",
          "",
          "copy : Text × Text → Task 𝟙 ✗ FileError needs Copying",
          "  from, to ⇒",
          "    t ← from @ read",
          "    ← (to, t) @ write",
        ),
      },
      {
        symbols: ["reader"],
        name: "set up a language",
        meaning: "Gives a guest language its first arguments, here the schema that queries are checked against.",
        example: definition(
          "use std/database/sqlite",
          "",
          "reader birds = checked_query \"create table bird(id integer primary key, name text not null);\"",
        ),
      },
    ],
  },
  {
    id: "types",
    title: "Types",
    intro: "Names that start with a capital are types or tags. Everything else is a value.",
    entries: [
      { symbols: ["ℤ", "ℕ", "ℤ64"], name: "whole numbers", meaning: "`ℤ` has no largest or smallest number. `ℕ` starts at 0. `ℤ64` fits in 64 bits, and its arithmetic has to be shown to stay there.", example: equals("2 ^ 70", "1180591620717411303424") },
      { symbols: ["F64", "F32"], name: "floating point numbers", meaning: "IEEE 754 numbers of 64 and 32 bits. They never mix with `ℤ` by themselves: `float n` goes one way and `whole_part x` the other. They have an order but no `=`.", example: equals("whole_part (float 7 / 2.0 + 0.5)", "Some 4") },
      { symbols: ["Text", "Char"], name: "text and characters", meaning: "`Text` is a sequence of Unicode scalar values, and `Char` is one of them. Ask for the size you mean: `scalars`, or `#(bytes t)`.", example: equals("scalars \"Åse\"", "3") },
      { symbols: ["List", "Array"], name: "lists and arrays", meaning: "A `List` is taken apart from the front. An `Array` has its items side by side in memory, so any item can be read at once.", example: definition(
        "third : Array ℤ → Maybe ℤ",
        "  a  ↦ Some (item_at a 2)   when #a > 2",
        "  _  ↦ None",
      ) },
      { symbols: ["Secret"], name: "a hidden number", meaning: "A number that can be worked with but never compared, printed or used to choose a rule. `secret` hides it, and `revealed` is the only way back.", example: definition(
        "masked : Secret (ℤ mod 2^32) × ℤ mod 2^32 → Secret (ℤ mod 2^32)",
        "  key, n ↦ key ⊕ secret n",
      ) },
      { symbols: ["Task"], name: "something to do", meaning: "A value that says what to do. It does nothing until a script runs it with `←`. Its failures and ports follow it.", example: definition(
        "ask : 𝟙 → Task (Maybe Text) ✗ FileError needs print, line",
        "  _ ⇒",
        "    ← \"name? \" @ print",
        "    ⇒ () @ line",
      ) },
      { symbols: ["Service"], name: "a running machine", meaning: "What `start` gives for a machine that answers every input once. Send it a value with `@` and wait for the answer. It takes one question at a time.", example: definition(
        "Counter = Counter ℤ",
        "",
        "adder : ℤ ⇝ ℤ",
        "  Counter 0",
        "  Counter n ? k  ! n + k  ⇒ Counter (n + k)",
        "  _         ? ⊣  ⇒ ⊣",
        "",
        "add_twice : Service ℤ ℤ × ℤ → Task ℤ",
        "  s, k ⇒",
        "    _ ← k @ s",
        "    ⇒ k @ s",
      ) },
      { symbols: ["𝟙", "𝟘"], name: "one value, no value", meaning: "`𝟙` has the single value `()`, for when there is nothing to tell. `𝟘` has no values at all.", example: definition(
        "nothing : 𝟙 → ℤ",
        "  () ↦ 0",
      ) },
      { symbols: ["→"], plain: "->", name: "total function", meaning: "Takes the left side and gives the right side. It always finishes, and the compiler checks that.", example: definition(
        "next : ℤ → ℤ",
        "  n ↦ n + 1",
      ) },
      { symbols: ["⇀"], plain: "-/>", name: "partial function", meaning: "A function that may run forever. A function with `→` cannot call one.", example: definition(
        "collatz : ℤ × ℤ ⇀ ℤ",
        "  1, steps  ↦ steps",
        "  n, steps  ↦ collatz (n / 2) (steps + 1)   when n mod 2 = 0",
        "  n, steps  ↦ collatz (3 * n + 1) (steps + 1)",
      ) },
      { symbols: ["⇝"], plain: "~>", name: "machine", meaning: "Receives values of the left type one at a time and sends values of the right type. Apply it to a list, compose it with `⨟`, or `start` it.", example: turnstile },
      { symbols: ["⇝¹"], plain: "~>1", name: "machine with one answer", meaning: "A machine that sends exactly one value over its whole run. Applied to a list it gives that value, not a list.", example: definition(
        "Sum = Sum ℤ",
        "",
        "total : ℤ ⇝¹ ℤ",
        "  Sum 0",
        "  Sum n ? k  ⇒ Sum (n + k)",
        "  Sum n ? ⊣  ! n",
      ) },
      { symbols: ["×"], name: "and", meaning: "Joins types into a tuple. A function with several inputs takes them this way, and its rules separate them with commas.", example: definition(
        "swap : ℤ × Text → Text × ℤ",
        "  n, t ↦ (t, n)",
      ) },
      { symbols: ["✗"], name: "can fail", meaning: "In a type, lists the failures that can happen. In a rule, fails with a value. In a choice, handles a failure.", example: definition(
        "half : ℤ → ℤ ✗ Text",
        "  n  ✗ \"odd\"   when n mod 2 = 1",
        "  n  ↦ n / 2",
        "",
        "half_or_zero : ℤ → ℤ",
        "  n ↦ half n ▷ (h ↦ h; ✗ _ ↦ 0)",
      ) },
      { symbols: ["needs"], name: "reaches outside through", meaning: "Lists every port something can ask, also through what it calls. A signature without `needs` promises that nothing outside is touched.", example: definition(
        "shout : Text → Task 𝟙 needs print",
        "  t ⇒ ← t ⧺ \"!\\n\" @ print",
      ) },
      { symbols: ["¹"], plain: "~1", name: "used exactly once", meaning: "A value that has to be used once on every path, no more and no less. It lets an array be filled in place without anyone seeing it change.", example: definition(
        "filled : ℤ → Array ℤ",
        "  n ↦ freeze (put_at (array 3 0) 1 n)",
      ) },
    ],
  },
  {
    id: "rules",
    title: "Rules and patterns",
    intro: "A function is a list of rules, tried from top to bottom. Together they have to cover every input, and a rule that can never be reached is an error.",
    entries: [
      { symbols: ["↦"], plain: "|->", name: "gives", meaning: "Separates what a rule matches from what it gives.", example: definition(
        "is_zero : ℤ → Bool",
        "  0  ↦ True",
        "  _  ↦ False",
      ) },
      { symbols: ["_"], name: "anything", meaning: "Matches every value and gives it no name. In a number or a name it is an ordinary character.", example: definition(
        "first_of : ℤ × ℤ → ℤ",
        "  a, _ ↦ a",
      ) },
      { symbols: ["when"], name: "only if", meaning: "Limits a rule to the inputs for which the test is true. A guard never counts towards covering a case, so a rule without one has to follow.", example: definition(
        "smaller : ℤ × ℤ → ℤ",
        "  a, b  ↦ a   when a < b",
        "  _, b  ↦ b",
      ) },
      { symbols: ["where", ","], name: "with these names", meaning: "Names values for the rule above it. Commas separate them, and each can use the ones before it. Commas also separate inputs, items and fields.", example: definition(
        "area : ℤ × ℤ → ℤ",
        "  side, border ↦ inner * inner   where edges = border * 2, inner = side - edges",
      ) },
      { symbols: ["∷"], plain: "::", name: "first and rest", meaning: "In a pattern, takes a list apart into its first item and the rest. In an expression, puts an item in front.", example: equals("1 ∷ [2, 3]", "[1, 2, 3]") },
      { symbols: ["[", "]"], name: "list", meaning: "Holds the items of a list, or of an array where one is asked for. As a pattern it matches that exact number of items.", example: definition(
        "pair_sum : List ℤ → ℤ",
        "  [a, b]  ↦ a + b",
        "  _       ↦ 0",
      ) },
      { symbols: ["∈", "∉"], name: "is in, is not in", meaning: "Tests whether a number or character is in a set. In a pattern it applies to everything before it, and the compiler then knows the range.", example: definition(
        "is_vowel : Char → Bool",
        "  c ∈ \"aeiou\"  ↦ True",
        "  _            ↦ False",
      ) },
      { symbols: ["‥"], plain: "..", name: "from, to", meaning: "All whole numbers or characters from the left to the right, ends included. Leave out an end for no limit. As a type it holds only those numbers.", example: definition(
        "Percent = 0‥100",
        "",
        "is_digit : Char → Bool",
        "  c ↦ c ∈ '0'‥'9'",
      ) },
      { symbols: ["∪"], name: "either set", meaning: "Joins two sets to the right of `∈`.", example: definition(
        "is_hex : Char → Bool",
        "  c ↦ c ∈ '0'‥'9' ∪ 'a'‥'f'",
      ) },
      { symbols: ["(", ")", ";"], name: "group, tuple or choice", meaning: "Groups an expression or holds a tuple. When it contains `↦` it is a function without a name, and semicolons separate its rules.", example: equals("map [1, 0] (0 ↦ \"none\"; _ ↦ \"some\")", "[\"some\", \"none\"]") },
      { symbols: ["shrinks"], name: "gets smaller", meaning: "Names what goes down at every recursive call, directly below the type. Only needed when the compiler cannot see for itself that the function finishes.", example: definition(
        "count_up : ℤ × ℤ → List ℤ",
        "  shrinks from, to ↦ to - from + 1",
        "  from, to  ↦ []   when from > to",
        "  from, to  ↦ from ∷ count_up (from + 1) to",
      ) },
      { symbols: ["trust", "finishes"], name: "take my word", meaning: "Says that a function finishes without a proof. `heron proof` lists each one. If it is wrong, the program can run forever.", example: definition(
        "halvings : ℤ → ℤ",
        "  trust finishes",
        "  n  ↦ 0   when n ≤ 1",
        "  n  ↦ 1 + halvings (n / 2)",
      ) },
    ],
  },
  {
    id: "machines",
    title: "Machines",
    intro: "A machine starts in the state on its first line. Each rule names a state and an input, what to send, and where to go next.",
    entries: [
      { symbols: ["?"], name: "receives", meaning: "Separates the state from the input. Every pair of state and input needs a rule, and a missing pair is a compile error that names it.", example: turnstile },
      { symbols: ["!"], name: "sends", meaning: "Sends a value out of a machine. A rule can send several, or none. In a script it ends the script and gives the value.", example: definition(
        "Idle = Idle",
        "",
        "twice : ℤ ⇝ ℤ",
        "  Idle",
        "  Idle ? n  ! n  ! n  ⇒ Idle",
        "  _    ? ⊣  ⇒ ⊣",
      ) },
      { symbols: ["⇒"], plain: "=>", name: "goes on to", meaning: "Leads on: to the next state of a machine, to the steps of a script, or to the task that ends a script.", example: turnstile },
      { symbols: ["⊣"], plain: "-|", name: "the end", meaning: "Matches the end of the input. `⇒ ⊣` stops the machine.", example: definition(
        "Seen = Seen ℤ",
        "",
        "count_all : ℤ ⇝¹ ℤ",
        "  Seen 0",
        "  Seen n ? ⊣  ! n",
        "  Seen n ? _  ⇒ Seen (n + 1)",
      ) },
      { symbols: ["↩"], plain: "<~", name: "same input again", meaning: "Moves to another state and handles the same input there. The compiler rejects a circle of these, so a machine cannot get stuck.", example: definition(
        "Mode = Start ⊎ Rest",
        "",
        "after_first : ℤ ⇝ ℤ",
        "  Start",
        "  Start ? _  ! 0  ⇒ Rest ↩",
        "  Rest  ? n  ! n  ⇒ Rest",
        "  _     ? ⊣  ⇒ ⊣",
      ) },
      { symbols: ["□"], name: "always", meaning: "States what holds in every state the machine can reach. The compiler checks it at the start and across every rule.", example: definition(
        "Go = Go ℤ",
        "",
        "countdown : 𝟙 ⇝ ℤ",
        "  □ Go n ⊃ n ≥ 0",
        "  Go 3",
        "  Go n ? ()  ! n  ⇒ Go (n - 1)   when n > 0",
        "  _    ? _   ⇒ ⊣",
      ) },
      { symbols: ["⨟"], plain: ">>", name: "then", meaning: "Joins two machines, or two functions, so that what the first sends goes into the second.", example: equals("3 ▷ ((n ↦ n + 1) ⨟ (n ↦ n * 2))", "8") },
    ],
  },
  {
    id: "scripts",
    title: "Scripts",
    intro: "A script does things in order. Its rules use `⇒`, followed by one step on each line.",
    entries: [
      { symbols: ["←"], plain: "|<", name: "do and take", meaning: "Does the task on the right and matches what it gives with the pattern on the left. Leave out the pattern when it gives `()`.", example: greeter },
      { symbols: ["@"], name: "ask", meaning: "Sends the value on the left to the port or service on the right. That makes a task. `←` does it.", example: greeter },
      { symbols: ["given"], name: "answered by", meaning: "Runs a task with your own script answering a port. Use it to choose a handler, or to test without touching the outside.", example: definition(
        "port dice : 𝟙 → ℤ",
        "",
        "roll_two : 𝟙 → Task ℤ needs dice",
        "  _ ⇒",
        "    a ← () @ dice",
        "    b ← () @ dice",
        "    ! a + b",
        "",
        "loaded : 𝟙 → Task ℤ",
        "  _ ⇒ ⇒ roll_two () given dice = (_ ↦ answer 6)",
      ) },
    ],
  },
  {
    id: "operators",
    title: "Operators",
    intro: "Listed by what they do. The order in which they bind is under [reading order](#precedence).",
    entries: [
      { symbols: ["▷"], plain: "|>", name: "into", meaning: "Hands the value on the left to the function, machine or choice on the right.", example: equals("5 ▷ (0 ↦ \"zero\"; _ ↦ \"more\")", "\"more\"") },
      { symbols: ["+", "-", "*"], name: "plus, minus, times", meaning: "Arithmetic on numbers of the same type. Whole numbers never overflow. Numbers in `ℤ mod n` go round.", example: equals("2 + 3 * 4 - 1", "13") },
      { symbols: ["/", "mod"], name: "divided by, remainder", meaning: "On whole numbers `/` rounds down, and `mod` is what is left. The remainder takes the sign of the divisor, so with a positive divisor it is never negative. Zero as divisor is a fault. In a `use`, the slash separates folders.", example: equals("(-7 / 2, -7 mod 2)", "(-4, 1)") },
      { symbols: ["^"], name: "to the power", meaning: "Raises to a power and groups to the right. After a type it gives an array a fixed size, as in `Byte^32`.", example: equals("2 ^ 3 ^ 2", "512") },
      { symbols: ["#"], name: "how many", meaning: "The number of items in a list or an array. It does not work on text, which has more than one kind of length.", example: equals("#[4, 5, 6]", "3") },
      { symbols: ["⧺"], plain: "++", name: "joined with", meaning: "Puts two texts, lists or arrays one after the other.", example: equals("\"he\" ⧺ \"ron\"", "\"heron\"") },
      { symbols: ["≠"], plain: "/=", name: "is not equal to", meaning: "The opposite of `=`. Both work on data made of numbers, characters and text, and not on functions or floats.", example: equals("[1, 2] ≠ [2, 1]", "True") },
      { symbols: ["<", "≤", ">", "≥"], plain: "< <= > >=", name: "order", meaning: "Compares two values of the same type. Text goes by its scalar values, tuples and lists by the first item that differs, and tags by the order they are written in.", example: equals("(1, \"b\") < (1, \"c\")", "True") },
      { symbols: ["∧", "∨", "¬"], name: "and, or, not", meaning: "Combine truths. On whole numbers they work on the bits. `¬` covers a whole comparison, so `¬ x = y` means `¬ (x = y)`.", example: equals("(True ∧ ¬ False, 12 ∧ 10)", "(True, 8)") },
      { symbols: ["⊃"], name: "implies", meaning: "False only when the left side is true and the right side is false. Mostly used in claims and laws.", example: equals("False ⊃ False", "True") },
      { symbols: ["⊕"], plain: "<+>", name: "exclusive or", meaning: "Bits that are set on exactly one side.", example: equals("12 ⊕ 10", "6") },
      { symbols: ["≪", "≫"], plain: "<< ~>>", name: "shift", meaning: "Moves the bits left or right. On whole numbers, `x ≪ k` is `x * 2^k` and `x ≫ k` rounds down.", example: equals("(1 ≪ 5, 40 ≫ 3)", "(32, 5)") },
      { symbols: ["⋘", "⋙"], plain: "<<< >>>", name: "turn", meaning: "Turns the bits round, so what leaves on one side comes back on the other. Only for numbers modulo a power of 2.", example: definition(
        "turned : ℤ mod 2^32 → ℤ mod 2^32",
        "  x ↦ x ⋘ 7",
      ) },
    ],
  },
  {
    id: "literals",
    title: "Literals and guests",
    intro: "Values that are written out, and other languages written inside Heron.",
    entries: [
      { symbols: ["0x"], name: "number", meaning: "Whole numbers in tens, or in sixteens after `0x`. A number with a point or an exponent is a float.", example: equals("0xff", "255") },
      { symbols: ["\"", "\\"], name: "text", meaning: "Text stands between double quotes, on one line. The escapes are `\\n`, `\\r`, `\\t`, `\\b`, `\\f`, `\\0`, `\\\\`, `\\\"`, `\\'` and `\\u{…}` with the number of a character.", example: equals("\"\\u{e5}\"", "\"å\"") },
      { symbols: ["'"], name: "character", meaning: "A single character stands between single quotes and takes the same escapes.", example: equals("'a' < 'b'", "True") },
      { symbols: ["⟦", "⟧"], name: "guest language", meaning: "The name before the bracket is a reader for another language. It reads the text while the program is compiled, so a mistake inside is a compile error.", example: definition(
        "use std/format/json",
        "",
        "empty_order : Json = json⟦{\"items\": [], \"paid\": false}⟧",
      ) },
      { symbols: ["⟨", "⟩"], name: "hole", meaning: "Puts a Heron value inside a guest language. It stays a value: text in HTML is escaped, and a value in SQL becomes a parameter.", example: definition(
        "use std/language/html",
        "",
        "title : Text → Html",
        "  t ↦ html⟦<h1>⟨t⟩</h1>⟧",
      ) },
      { symbols: ["∥"], plain: "||", name: "on every core", meaning: "Part of a name, not an operator. `map∥` gives exactly what `map` gives, and shares the work between the cores.", example: equals("map∥ [1, 2, 3] (n ↦ n * n)", "[1, 4, 9]") },
    ],
  },
];

export interface Level {
  readonly operators: ReadonlyArray<string>;
  readonly groups: string;
}

export const precedence: ReadonlyArray<Level> = [
  { operators: ["f x", "x.name", "x {a = 1}"], groups: "to the left" },
  { operators: ["^"], groups: "to the right" },
  { operators: ["#", "- before a value"], groups: "to the right" },
  { operators: ["*", "/", "mod"], groups: "to the left" },
  { operators: ["+", "-"], groups: "to the left" },
  { operators: ["≪", "≫", "⋘", "⋙"], groups: "to the left" },
  { operators: ["⊕"], groups: "to the left" },
  { operators: ["‥"], groups: "does not chain" },
  { operators: ["∪"], groups: "to the left" },
  { operators: ["∷", "⧺"], groups: "to the right" },
  { operators: ["=", "≠", "<", "≤", ">", "≥", "∈", "∉"], groups: "does not chain" },
  { operators: ["¬"], groups: "to the right" },
  { operators: ["∧"], groups: "to the left" },
  { operators: ["∨"], groups: "to the left" },
  { operators: ["⊃"], groups: "to the right" },
  { operators: ["⨟"], groups: "to the left" },
  { operators: ["▷", "@"], groups: "to the left" },
  { operators: ["given"], groups: "to the left" },
];
