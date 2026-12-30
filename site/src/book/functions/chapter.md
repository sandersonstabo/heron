A function turns a value into another. In Heron you write one as a list of rules, and the compiler makes sure that the rules leave nothing out.

## Rules, not steps

```heron run fizz
main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map [3, 10, 15, 7] fizz) " " ⧺ "\n" @ print

fizz : ℤ → Text
  n ↦ "FizzBuzz"   when n mod 15 = 0
  n ↦ "Fizz"       when n mod 3 = 0
  n ↦ "Buzz"       when n mod 5 = 0
  n ↦ decimal n
```

The first line is the **signature**: `fizz` takes a whole number and gives a text. Below it stand the rules, tried from top to bottom. The first one that fits decides.

A rule has a **pattern** on the left of `↦` and an answer on the right. `when` adds a condition, called a guard.

To call a function, write its name and the values after it, with spaces: `clamp 300 0 255`. Use parentheses when a value needs working out first: `fizz (3 + 4)`.

## Patterns look inside

A pattern can be a name, a value, or the shape of something larger:

```heron run shapes
main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map [[], [4], [4, 5], [4, 5, 6, 7]] described) "" @ print

described : List ℤ → Text
  []             ↦ "nothing\n"
  [x]            ↦ "only " ⧺ decimal x ⧺ "\n"
  x ∷ y ∷ []     ↦ decimal x ⧺ " and " ⧺ decimal y ⧺ "\n"
  first ∷ others ↦ decimal first ⧺ " and " ⧺ decimal (#others) ⧺ " more\n"
```

`first ∷ others` takes a list apart into its first item and the rest. `#` counts.

## Every case, or no program

Remove the rule for the empty list and the program is gone:

```heron wrong gap
first_of : List ℤ → ℤ
  x ∷ _ ↦ x
```

A rule that can never be reached is a mistake too, because it means that you believed something that is not so:

```heron wrong unreachable
sign : ℤ → Text
  0 ↦ "zero"
  n ↦ "something"
  1 ↦ "one"
```

> [!WHY]
> The case that nobody thought of is where programs break, usually years later. A person finds it by being careful. A compiler finds it every time.

A guard does not count towards covering a case. The compiler cannot always know whether a condition holds, so after rules with `when` there must be one without.

## Naming parts of an answer

`where` gives names to values that the rule above it needs:

```heron run receipt
main : List Text → Task 𝟙 needs print
  _ ⇒ ← receipt [250, 999, 1] @ print

receipt : List ℤ → Text
  prices ↦ "sum " ⧺ decimal total ⧺ ", tax " ⧺ decimal tax ⧺ "\n"
      where total = fold prices 0 (sum, price ↦ sum + price),
            tax   = total / 4
```

`tax` uses `total`, so it stands after it.

## Functions without a name

`(sum, price ↦ sum + price)` is a function too, written right where it is used. It can have several rules, separated by semicolons:

```heron run choice
main : List Text → Task 𝟙 needs print
  names ⇒ ← (#names ▷ (0 ↦ "nobody"; 1 ↦ "one name"; _ ↦ "many names")) ⧺ "\n" @ print
```

`▷` hands the value on its left to the function on its right. There is no `if` in Heron. A choice is always a function applied to a value, and it follows the same rules: every case, tried in order.

`▷` also makes a chain of calls readable. `x ▷ f ▷ g` means `g (f x)`, in the order that things happen.

> [!TRY]
> Write `days_in : ℤ → ℤ` for the length of a month, with `n ∈ [4, 6, 9, 11]` in mind. The compiler will refuse that pattern. Its message tells you what may stand after `∈`.
