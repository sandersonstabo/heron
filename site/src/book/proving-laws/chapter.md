`heron test` says that a law holds. Sometimes it means *I tried a lot*, and sometimes *I know*. This chapter is about both.

## Four laws, no examples

```heron proof joining
gives joined, size

joined : List ℤ × List ℤ → List ℤ
  [], ys        ↦ ys
  x ∷ rest, ys  ↦ x ∷ joined rest ys

size : List ℤ → ℤ
  []        ↦ 0
  _ ∷ rest  ↦ 1 + size rest

law joined
  ∀ xs. joined xs [] = xs
  ∀ xs, ys, zs. joined (joined xs ys) zs = joined xs (joined ys zs)
  ∀ xs, ys. size (joined xs ys) = size xs + size ys

law size
  ∀ xs. size xs ≥ 0
```

*Proved for every input.* There are infinitely many lists, and nobody tried them all. So how?

## Induction

Take the first law, `joined xs [] = xs`. A list is empty or it has a first item. So look at both.

**Empty.** `joined [] []`. The first rule applies and gives `[]`. That is what the law wants.

**With a first item.** `joined (x ∷ rest) []`. The second rule applies and gives `x ∷ joined rest []`. Now, `rest` is shorter than the list we started with. *Suppose the law already holds for it.* Then `joined rest []` is `rest`, and we have `x ∷ rest`. That is the list we started with. Done.

It looks like cheating to use the law while proving it. It is not. If the law were wrong for some list, take the shortest such list. It is not the empty one. So it has a rest, which is shorter, and for which the law is right. But then the step above shows it is right for this one too.

The compiler does just that. It splits on the form of an input, runs the rules on both sides as far as they go, uses the law itself for smaller parts, and looks whether the two sides are the same. For numbers it adds linear arithmetic: sums, comparisons, and multiplication by constants.

> [!WHY]
> Remember that a function is a list of rules and nothing else. No variable can change between two lines, and nothing depends on the time of day. So a rule may be used like an equation in school. In a language where a function can also do something else on the side, this simple method is wrong.

## When it does not find a proof

Then the law is tried. Where do the inputs come from? Nobody writes a generator. They are made from the types:

- the ends of a range, and the numbers next to them,
- small numbers, and numbers around 2⁶¹, where the machine code changes,
- every tag of your data,
- numbers and texts that stand in the same file, because those are the interesting ones,
- functions, as small tables of inputs and answers.

If there are at most 2000 possible inputs, all of them are tried. That is a proof as well.

An input that reaches a rule which no earlier one had reached is kept, and changed a little further. That way the search digs deeper where there is something to find. When a law says `when low ≤ high`, the numbers are moved until that is true, and not thrown away.

## Small counterexamples

An input is made from a row of numbers, called the tape. The generator reads the tape and builds a value. When a law breaks, Heron does not shrink the *value*. It shrinks the *tape*, by removing pieces and making numbers smaller, and builds the value anew each time.

That is why a counterexample always fits its type and the condition of the law. And it is why you do not have to explain how your own data gets smaller.

The seed is always the same. A test that is red today is red tomorrow, and on your colleague's computer. To look further, `heron fuzz` goes on with new seeds until you stop it. What it finds goes into the file `found.cases`, and `heron test` tries those first from then on.

## The compiler does not trust itself

The interesting inputs are run twice: once by the evaluator inside the compiler, and once by the compiled program. If the two disagree, there is a bug in the compiler, and you hear of it as such.

## Laws about laws

A law can be true and say nothing. Heron refuses it as an error when

- it holds whatever the function does,
- it is a rule of the function, written once more,
- no input meets its condition,
- or the function can be changed, `<` to `≤` for example, and no law in the block notices.

That last one is a test of your tests. `heron break` does it for all your code and shows what nobody would notice.

> [!NOTE]
> *Tried* is evidence and no proof. A law about texts of a million letters is not tried with a text of a million letters. `heron proof` always tells the two apart, and for the ones that were tried it says how many of the possible inputs that was, if they can be counted.

> [!TRY]
> Write `turned` for a list with `joined`, and state that turning twice gives the list back. Is it proved or tried? Does a second law, about `turned (joined xs ys)`, help?
