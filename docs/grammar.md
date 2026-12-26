# Heron grammar

The grammar is `heron.ebnf`, in Extended Backus-Naur Form. The tests read that file and check it against every Heron program here, and against programs with one word changed, where it must accept exactly what the parser accepts.

## Layout

Source is UTF-8. A definition starts in column one and continues over every following indented or blank line. A file can therefore be split into definitions by looking at line starts alone. Only the raw text of a guest language contains line breaks.

Inside a definition, a line indented by two spaces starts a rule, and a line under a rule indented by four spaces starts a step, unless a bracket is still open. Every other indented line continues the one before it.

## Names

Names that start with a capital are types or tags. All other names are values. In type position a capital name is a type, and elsewhere it is a tag.

A name is private to its file unless `gives` lists it. A type is given together with its tags. `use ./file` brings in everything the file gives, and `use ./file (a, B)` only the names listed. A file's own names win over used ones, and used ones win over the prelude. Two used files that give the same name are an error.

## Reading order

- A parenthesis holds a choice when `↦` or `✗` appears in it outside any inner bracket. Otherwise it holds a value or a tuple.
- `.` and `{` bind tightest, so `f p.name` gives `f` the name, and `f p {age = 1}` gives it the changed `p`.
- `¬` covers a whole comparison, so `¬ x = y` is `¬ (x = y)`.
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
| `^1` | `¹` | | |

A name may end in `∥`, also written `||`, as in `map∥`. In a path the symbol `‥` still means the folder above.

## Guest languages

`html⟦ … ⟨hole⟩ … ⟧` writes another language inside Heron. The name before `⟦` is a reader: an ordinary total function from `List Part` to the data it reads, which may fail with a `Flaw`.

```text
Part = Raw Text ⊎ Hole ℤ Text
Flaw = Flaw ℤ ℤ Text
```

The compiler runs the reader while it checks the program. `Raw` is the text as written. `Hole` has a number and the name of the type of the hole, never the code in it. The reader puts `hole n` where the value of hole `n` belongs, and the data it gives is checked again as an ordinary expression, so a reader can make neither an ill-typed program nor one that hides a call. A `Flaw` has the index of a part, a place in it and a sentence, and the error points at exactly that place.

The holes are evaluated once each, from left to right. `⟨`, `⟩` and `⟧` cannot be written in raw text; use a hole that holds a text. Because the reader is an ordinary function, a program can define its own languages, and `heron test` can test them. The function a reader uses may not use a guest language itself.

A whole file can be read the same way:

```text
use html "page.html" as page
```

A hole `⟨title : Text⟩` in the file names a parameter with its type and shows it. `⟨users : List User ↦ map users row⟩` names one and shows something made from it. Every other hole is an expression that may use the parameters. Here `page` is a function of the typed holes in the order they are written, or a plain value when there are none.
