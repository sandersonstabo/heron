# Heron grammar

The grammar is `heron.ebnf`, in Extended Backus-Naur Form. The tests read that file and check it against every Heron program here, and against programs with one word changed, where it must accept exactly what the parser accepts.

## Layout

Source is UTF-8. A definition starts in column one and continues over every following indented or blank line. A file can therefore be split into definitions by looking at line starts alone. Only the raw text of a guest language contains line breaks.

Inside a definition, a line indented by two spaces starts a rule, and a line under a rule indented by four spaces starts a step, unless a bracket is still open. Every other indented line continues the one before it. Indent with spaces.

There are no comments. The name of a definition says what it is for, and a law says what it does.

## Coming from another language

[Five first programs](first-programs.md) use files, JSON, CSV and HTTP. In a type, `->` is the ASCII spelling of `→`. In a rule, `|->` gives `↦` and `=>` gives `⇒`. Run `heron fmt` to see the symbols.

| Elsewhere | In Heron |
|---|---|
| `if a then b else c` | `a ▷ (True ↦ b; False ↦ c)`, or a rule that ends with `when a` |
| `a == b`, `a != b`, `a && b`, `a \|\| b` | `a = b`, `a ≠ b`, `a ∧ b`, `a ∨ b` |
| `length xs`, `length text` | `#xs`, and `scalars t` or `#(bytes t)` |
| `f(x)` | This works. Write `f x` or group an expression with `f (x + 1)` |
| `x[0]` | For a list, `item x 0` from `std/data/list` gives `Some value` or `None` |
| `"a" + "b"` | `"a" ⧺ "b"`. The same sign joins lists |
| `def double(x):` | Write `double : ℤ → ℤ`, then `x ↦ x + x` two spaces in on the next line |
| `return x` | Write `x` after `↦` or end a script with `! x` |
| `let x = value` | `x = value` in a script or `where x = value` below a rule |
| `// note`, `# note` | Leave comments out. `#xs` counts items |
| `f(a, b)` | `f a b`. A tuple also works, as in `f (a, b)` |
| `x -> x + 1` | `(x ↦ x + 1)` |
| `[first, ...rest]` | `first ∷ rest` |
| `filter`, `reduce` | `keep xs f`, `fold xs start f` |
| `str(n)`, `int(text)` | `decimal n`, and `whole t` from `std/number/integer` |
| `null` | `None`, with `Some x` for a value |
| `print("hello")` | `← "hello\n" @ print` in a script that `needs print` |
| `a: A, b: B` in a function | `f : A × B → C`, with names in the rule `a, b ↦ …` |
| Local variables | `where x = 1, y = x + 1` below a rule, with commas, or `x = 1` on a line of a script |

## Measures

A rule can use its own `where` names in `when`. For example, `xs ↦ labels when #labels ≤ 12 where labels = reverse xs`. First the patterns must match. The guard then needs only the bindings it mentions and their earlier dependencies, in written order. A binding used only by the result waits until the guard succeeds. If the guard fails its test, the next rule starts with its own bindings. A trailing `where` belongs to one rule, even among several guarded rules.

The guard and result see the same names. If the guard uses a `where` name that already means something outside the binding, Heron reports `GUARD_SHADOWED`. This includes parameters, machine state fields, enclosing bindings, definitions, imports and the prelude. Choose a distinct name. A binding may still hide an outer name if the guard does not use that name. Each binding sees only earlier bindings.

Bindings needed by the guard are evaluated **before the guard starts**. In `when b ≠ 0 ∧ q > 1 where q = a / b`, division happens even when `b = 0`. Neither `∧` nor `∨` delays a binding. Write `when b ≠ 0 ∧ a / b > 1` to short-circuit the division, or handle zero with an earlier rule and share the quotient. Calls needed by the guard must finish without assuming the guard is true.

`shrinks` is a keyword. A function or script can have one `shrinks` rule, directly below its type. It takes the ordinary parameter patterns, `↦`, an expression and an optional `where`. For example, `shrinks b, at ↦ left where left = #b - at` gives one whole number. A tuple such as `(left, count)` gives several parts. The patterns have to cover every input. A measure has no `when` or `✗` and cannot occur together with `trust finishes`.

## Names

Names that start with a capital are types, tags or groups of ports. A group is declared with `ports Files = read, write` and used after `needs` or in another group. Both `needs` and `given` accept qualified port names such as `http.respond`. All other names are values. In type position a capital name is a type, and elsewhere it is a tag.

Casing is part of the grammar. A type or tag is written `PascalCase` and has no `_`. A value, a field, a file and a folder are written `snake_case`.

A name is private to its file unless `gives` lists it. `use orders` brings in everything the file gives, `use orders (total, Order)` only the names listed, and `use orders as o` puts everything behind a name, as in `o.total`, `o.Order` and `✗ o.Unpaid why`. Two modules with the same names, such as two protocols, are used side by side that way. A file's own names win over used ones, and used ones win over the prelude. Two used files that give the same name are an error.

A selected type brings the tags its file gives. Write `use orders (type Order, total)` to bring in just the type and the function. With `use orders as o (type Order)`, the type is available as `Order` and the tags still have qualified names such as `o.Unpaid`.

`gives Email` gives the type without its tags: others can hold an `Email`, pass it on and compare it, and only this file can build one or look inside. `gives Shape ⊎` gives the tags and fields too.

## Files, folders and modules

A project is the folder with `main.heron` and everything below it. Every path in a `use` starts there and goes down, so it means the same in every file:

```text
main.heron             use orders
import.heron           another program, with a `main` of its own
orders.heron           use orders/price
orders/price.heron
orders/stock.heron     use orders/price
pages/cart.html        use html "pages/cart.html" as cart
```

- A project has one `main.heron`. The compiler looks for it from the file upwards, as far as the folder that holds `.git`. A file with no `main.heron` above it is a small program by itself, and its paths start in its own folder.
- `heron check` and `heron lint` group their input files by project. For example, `heron lint packages/fonts packages/sqlite` uses each project’s own libraries and native target. Files linked into one program still need compatible targets.
- [Libraries](packages.md) give their modules to `use` as if they stood in the project folder. When several give a module with the same name, put the name of the library first, as in `use colours/palette`. `heron.packages` belongs beside `main.heron`.
- A folder with a file of the same name beside it is a module. Only the module's own files can use what is in `orders/`, and `orders.heron` decides what the others get. It may give what the files inside it give, as if it were its own.
- A folder without such a file is only a folder.
- Modules can stand inside modules.
- A folder called `inner` belongs to the files beside it and below it, so several modules can share it: `orders/inner/rounding` is for everything in `orders/`. `heron test` does not try its functions with every input, because only those files call them.
- Two modules cannot use each other, also not through a third file.
- `use std/format/json` brings in a module of the standard library, so a folder of your own cannot be called `std`.

## Tasks and machines

In `A → Task B ✗ E needs p` the function returns a task, `✗ E` belongs to that task and `needs p` belongs to the signature. Join failures with `⊎` after one `✗`. A task inside another type is in parentheses, as in `(Task B ✗ E) × A`. A type with several parts used as the argument of `Task` or `Service` is also in parentheses, as in `Task (List B)` and `Service A (B × C)`.

A script can use `⇒` and steps. The arrows `⇝` and `⇝¹` go with machine rules containing `?` and with compositions of machines. Starting a machine of type `A ⇝ B` gives a `Service A B`. If the machine can fail with `E`, the service has type `(Service A B ✗ E)`. See [Starting](core.md#starting) for examples.

## Reading order

- A parenthesis holds a choice when `↦`, `✗` or `⇒` appears in it outside any inner bracket. When a step handles a task, a rule in its choice may use `⇒` to run another task. Otherwise it holds a value or a tuple.
- In `⇒ e ▷ (…)` and `x ← e ▷ (…)`, a task on the left runs first. Its rules handle the result. If `e` has a known ordinary type, even one that can fail, a choice with `↦` rules can instead give a task. Only the selected task runs. For example, `⇒ whole key ▷ (n ↦ answer n; ✗ _ ↦ answer 0)`. An arrow `⇒` inside a rule still requires a task on the left.
- `.` and `{` bind tightest, so `f p.name` gives `f` the name, and `f p {age = 1}` gives it the changed `p`.
- `¬` covers a whole comparison, so `¬ x = y` is `¬ (x = y)`.
- `^` binds tighter than `-` before it, so `-x^2` is `-(x^2)`. It groups to the right.
- `⊕` is looser than the shifts, and the shifts are looser than `+`, so `x ⋙ 7 ⊕ x ≫ 3` needs no parentheses and `x + y ⋘ 7` turns the sum.
- `‥` is looser than arithmetic, so `0‥n - 1` ends at `n - 1`.
- `∈` in a pattern applies to the whole pattern before it.
- `▷` and `@` have the same strength, so `x ▷ f @ print` asks `print` with `f x`.
- `given` is looser than everything, and `a given p = f given q = g` gives both.
- `+`, `*`, `∧`, `∨`, `⨟`, `∪`, `▷` and `@` group to the left. `∷`, `⧺`, `⊃` and `¬` group to the right. Comparisons and `‥` do not chain.

## One mark, several places

`✗` always concerns failure: in a type the failures that can happen, at the end of a rule the failure it makes, and at the start of a rule in a choice the failure it handles. `=` defines, names or compares, depending on where it stands. `⊣` is the end of input, and `⇒ ⊣` goes to that end. `⇒` always leads on: to the next state, to the steps of a rule, or to the task that ends a script.

## Plain spellings

The formatter rewrites the plain spelling to the symbol.

| Plain | Symbol | Plain | Symbol |
|---|---|---|---|
| `->` | `→` | `-/>` | `⇀` |
| `~>` | `⇝` | `\|->` | `↦` |
| `=>` | `⇒` | `<~` | `↩` |
| `\|>` | `▷` | `>>` | `⨟` |
| `\|<` | `←` | `::` | `∷` |
| `++` | `⧺` | `..` | `‥` |
| `/=` | `≠` | `<=`, `>=` | `≤`, `≥` |
| `~>1` | `⇝¹` | `-\|` | `⊣` |
| `~1` | `¹` | `<+>` | `⊕` |
| `<<` | `≪` | `~>>` | `≫` |
| `<<<` | `⋘` | `>>>` | `⋙` |

A name may end in `∥`, also written `||`, as in `map∥`. In a path the symbol `‥` still means the folder above.

## Guest languages

`html⟦ … ⟨hole⟩ … ⟧` writes another language inside Heron. The name before `⟦` is a reader: an ordinary total function from `List Part` to the data it reads, which may fail with a `Flaw`.

```text
Part = Raw Text ⊎ Hole ℤ Text
Flaw = Flaw ℤ ℤ Text
```

The compiler runs the reader while it checks the program. `Raw` is the text as written. `Hole` has a number and the name of the type of the hole, never the code in it. The reader puts `hole n` where the value of hole `n` belongs, and the data it gives is checked again as an ordinary expression, so a reader can make neither an ill-typed program nor one that hides a call. A `Flaw` has the index of a part, a place in it and a sentence, and the error points at exactly that place.

Return holes inside data, for example `[prefix, hole n, suffix]`. Use `join` on that list at run time. Concatenating `prefix ⧺ hole n` inside the reader asks for a value before it exists.

The holes are evaluated once each, from left to right. `⟨`, `⟩` and `⟧` cannot be written in raw text; use a hole that holds a text. Because the reader is an ordinary function, a program can define its own languages, and laws can check them. The function a reader uses may not use a guest language itself.

Give a reader ordinary inputs before its final `List Part` argument with a `reader` declaration.

```heron
use std/database/pg (checked_query)
use "schema.sql" as schema

reader pg = checked_query schema ""
use pg "notes.sql" as notes
```

The compiler checks the inputs as it would for a function call. Literals, files, data constructors and calls of total functions all work. The compiler supplies the last argument from the file or from `pg⟦…⟧`. The reader can be given to other files. After `use queries as q`, both `q.pg⟦…⟧` and `use q.pg "notes.sql" as notes` use that same schema.

A reader whose type is `List Part → Code` writes code. `std/language/code` has the pieces: names, calls, cases and tags, and `At` says which place in the raw text an error in a piece belongs to. A function of the reader's own file goes in as `Known (carried f)`. The code is checked where it is placed, like code written by hand, and a tag in it means the tag that can be seen from there.

A whole file can be read the same way:

```text
use html "page.html" as page
```

A hole `⟨title : Text⟩` in the file names a parameter with its type and shows it. `⟨users : List User ↦ map users row⟩` names one and shows something made from it. Every other hole is an expression that may use the parameters. Here `page` is a function of the typed holes in the order they are written, or a plain value when there are none.

`heron fmt page.html` lays such a file out. It looks in the project for the `use` that reads the file, and that line says which language it is.

## The standard layout

`heron fmt` decides where lines break, so the breaks in the source do not matter. It keeps one blank line where there were some, because groups are the author's choice. It never changes a token: a formatted program is the same program.

- A line has at most 100 columns, so that two files fit beside each other on a screen. Only a text or a name that is longer by itself goes over it.
- What fits on one line stands on one line. Otherwise the outermost place breaks first, and each part gets a line of its own only when it has to.
- When a list, record, tuple or choice breaks, every element gets its own line. A list of plain names or numbers is filled instead.
- A continued line stands four columns deeper than what it belongs to.
- A chain of `▷`, `∧`, `∨`, `⧺` or `⊎` breaks before the operator.
- `where` starts a line when it does not fit after the rule. Then each name has its own line.
- The arrows of neighbouring rules and the `=` of neighbouring names stand below each other. A line whose left side is much longer than the others does not push them away.

## The layout of a guest language

A language says how its text is laid out in the same file as its reader. For a reader `poem` that is the function `poem_layout`:

```text
poem        : List Part → Poem ✗ Flaw
poem_layout : List Part × ℤ → List Line
```

It gets the parts and the number of columns there are. Here the text in `Hole n t` is the source of the expression in the hole, already formatted, so that its width is known. `Line` comes from `std/language/guest`: `Line step parts` is one line that stands `2 * step` columns deeper than the line with `⟦`. The first line follows `⟦` directly, and `⟧` follows the last one. An empty list means that the text stays as it is.

The formatter does not trust a layout. It runs the reader on the text before and after, and uses the new text only when both are equal and the holes stand in the same order. When the reader does not accept the text, or its project does not load, the text stays as it was written, and `heron fmt` says how many such texts there are and where the first one is. A language without a layout stays as it was written too, and that is not a problem.

Some data also holds places or spaces that mean nothing. Then `poem_meaning` says what has to stay the same. It takes what the reader gives and leaves out the rest.

```heron
use std/language/guest (Line)
use std/text/text (split, words)

poem : List Part → List Text ✗ Flaw
  [Raw t]  ↦ split t "\n"
  _        ✗ Flaw 1 0 "a poem has no holes"

poem_meaning : List Text → List (List Text)
  verses ↦ keep (map verses words) (verse ↦ verse ≠ [])

poem_layout : List Part × ℤ → List Line
  [Raw t], _  ↦ [Line 0 []] ⧺ map (poem_meaning (split t "\n")) indented ⧺ [Line 0 []]
  _, _        ↦ []

indented : List Text → Line
  verse ↦ Line 1 [Raw (join verse " ")]
```

A reader made with `reader pg = checked_query schema ""` uses `checked_query_layout` and `checked_query_meaning`.

`std/language/lines` helps with languages that nest. A layout there is a list of `Doc`: words, a `Space`, a `Fold` where a line may break without a space, `inside` for what stands deeper, and `group` for what stays on one line when it fits. `lines_of` turns it into lines. `is_settled` and `is_within` are for laws: laying out twice changes nothing, and no line is too wide where it could break.
