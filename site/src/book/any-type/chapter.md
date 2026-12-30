`map` works on a list of numbers and on a list of birds. It was written once. This chapter shows how, and why a type like that tells you more than you would think.

## A letter for any type

```heron run pairs
main : List Text → Task 𝟙 needs print
  _ ⇒
    ← swapped (1, "one") ▷ (word, n ↦ word ⧺ " is " ⧺ decimal n ⧺ "\n") @ print
    ← decimal (or_else (Some 4) 0) ⧺ " " ⧺ or_else None "nothing" ⧺ "\n" @ print

swapped : ∀ A B. A × B → B × A
  a, b ↦ (b, a)

or_else : ∀ A. Maybe A × A → A
  Some x, _     ↦ x
  None, usual   ↦ usual
```

`∀ A.` is read *for all types A*. You have seen the same sign in laws, and it means the same here. Whoever calls the function chooses what `A` is. Whoever writes it has to be content with any choice.

You never say which type you mean. The compiler sees it from the arguments.

## Your own data can do it too

```heron run tree
use std/number/integer (larger)

Tree A = Leaf ⊎ Node (Tree A) A (Tree A)

main : List Text → Task 𝟙 needs print
  _ ⇒
    ← decimal (depth birds) ⧺ "\n" @ print
    ← join (in_order (changed birds (t ↦ t ⧺ "!"))) " " ⧺ "\n" @ print

birds : Tree Text = Node (Node Leaf "egret" Leaf) "heron" Leaf

depth : ∀ A. Tree A → ℤ
  Leaf        ↦ 0
  Node l _ r  ↦ 1 + larger (depth l) (depth r)

in_order : ∀ A. Tree A → List A
  Leaf        ↦ []
  Node l x r  ↦ in_order l ⧺ [x] ⧺ in_order r

changed : ∀ A B. Tree A × (A → B) → Tree B
  Leaf, _        ↦ Leaf
  Node l x r, f  ↦ Node (changed l f) (f x) (changed r f)
```

`List`, `Maybe` and `Task` are made in the same way. They are not special.

## What a type gives away

Look at this type and nothing else:

```text
mystery : ∀ A. List A → List A
```

What can `mystery` do? It cannot add up the items, because it does not know that they are numbers. It cannot make up a new item, because it does not know how one is made. So every item in the result came from the input. It may turn the list around, drop some, or repeat some. There is nothing else.

And this one?

```text
mystery : ∀ A. A → A
```

There is only one thing it can do. It gives back what it got.

> [!WHY]
> The less a function knows, the more *you* know about it. When you write `∀ A`, you promise not to look. That is why a function for any type is often easier to get right than the same one for numbers. There are fewer ways to be wrong.
>
> This idea is called *parametricity*. The compiler uses it as well. It is how it knows that `map xs f` only calls `f` with items of `xs`, and therefore that a function which calls itself through `map` still finishes.

## Asking for a little more

Sometimes "any type" is too much. To find a value in a list you have to compare, and functions cannot be compared.

```heron wrong contains
contains : ∀ A. List A × A → Bool
  [], _         ↦ False
  y ∷ rest, x   ↦ x = y ∨ contains rest x
```

Put the letter in brackets with a `=`, and it stands only for types that can be compared:

```heron run found
contains : ∀ (A =). List A × A → Bool
  [], _         ↦ False
  y ∷ rest, x   ↦ x = y ∨ contains rest x

main : List Text → Task 𝟙 needs print
  _ ⇒ ← (contains ["heron", "egret"] "stork" ▷ (True ↦ "yes\n"; False ↦ "no\n")) @ print
```

Now the caller has to bring a type that can be compared, and the compiler checks it at every call.

## Why there are no classes

Other languages let a type *implement* things: how it is shown, compared, turned into JSON. Heron has only this one, `=`. For everything else you pass a function:

```heron run sorted
use std/data/list (sorted_by)

Bird = Bird {name : Text, height : ℤ}

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map (sorted_by birds (a, b ↦ a.height < b.height)) (b ↦ b.name)) ", " ⧺ "\n" @ print

birds : List Bird = [Bird "heron" 95, Bird "egret" 60, Bird "stork" 105]
```

> [!WHY]
> With classes, what a line does can depend on a declaration in a file you have never seen. When you pass the function, it stands there. You write a few more letters, and the reader does not have to search. There are also many good ways to put birds in order, and none of them is *the* way.

What people miss most from classes is that they turn any type into JSON by themselves. Heron does that in another way, which is the next chapter.

> [!TRY]
> Write `both : ∀ A B. Maybe A × Maybe B → Maybe (A × B)`. How many ways are there to get it wrong that the compiler accepts?
