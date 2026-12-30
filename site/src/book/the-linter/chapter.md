The compiler says whether a program is right. `heron lint` says whether it could be better. It is a different kind of voice: it suggests, and you decide.

## A suggestion comes with a reason

```heron lint busy
gives busy, shout

busy : List ℤ → Bool
  xs ↦ #(keep xs (x ↦ x > 100)) > 0

shout : List Text → List Text
  words ↦ map (map words (w ↦ w ⧺ "!")) (w ↦ w ⧺ "?")
```

Look at the **why** in these messages. It does not say "this is considered bad style". It says how it knows that the new line does the same thing, and how much less work it is. It *measured*.

## How it can be so sure

Before Heron suggests a change, it runs your version and its own on the same inputs. If a single answer differs, you never hear of it. In the message you see how sure it is:

| It says | It means |
|---|---|
| *proved the same* | for every input |
| *the same for all 256 inputs* | each one was tried |
| *the same for 100 inputs tried* | good evidence |

That works because of how functions are in Heron. They have no hidden effects, so two of them can be compared by looking at their answers. In most languages, nobody can know whether a "simpler" version still does the same.

> [!WHY]
> A linter that is wrong one time in twenty is soon turned off, along with the nineteen good suggestions. So the bar is high: say nothing, unless you can show it.

## A rule of the linter is a law

How would you write down that `¬ (¬ a)` can be replaced by `a`? In Heron, like this:

```heron
double_negation : Bool → Bool
  a ↦ ¬ (¬ a)

law double_negation
  ∀ a. double_negation a = a
```

The function is what to look for. The right side of the law is what to write instead. That is not a picture of how it works. It is how the rules stand in the linter's own files. So `heron test` checks the rules themselves, and a wrong one cannot get in without breaking its law.

## Four kinds

| Kind | It says | Example |
|---|---|---|
| **simpler** | the same thing with less | [DOUBLE_NEGATION](/lint/DOUBLE_NEGATION/) |
| **clearer** | there is a name for this | [CLAMPED_BY_HAND](/lint/CLAMPED_BY_HAND/) |
| **faster** | the same answer with less work | [KEEP_THEN_ANY](/lint/KEEP_THEN_ANY/) |
| **safer** | something could be promised, and is not | [TRUST_NOT_NEEDED](/lint/TRUST_NOT_NEEDED/) |

You find them all, with an example each, in [Messages](/lint/).

## Looking deeper

`heron lint --deep` takes more time and asks larger questions. Is there already a function that does this?

```heron deep flipped
gives flipped

flipped : List ℤ → List ℤ
  xs ↦ back xs []

back : List ℤ × List ℤ → List ℤ
  [], found        ↦ found
  x ∷ rest, found  ↦ back rest (x ∷ found)
```

Nobody told it what `flipped` means, and the names have nothing in common. It compared what the two functions *do*.

It also finds laws that hold and that you did not write down: that a function undoes itself, that the order of its inputs does not matter, that a larger input never gives a smaller answer. Some of these will make you say "of course". Those are the ones to write down. Others will make you say "wait, should it?".

## Why it does not decide for you

There are good reasons not to follow a suggestion. Perhaps two functions do the same thing *today*, and will not tomorrow, because they mean different things. Perhaps the longer version is the one that a newcomer understands. The linter cannot know that.

That is why a suggestion never stops a build, and why there is no way to turn single rules off. There is no list of exceptions to argue about. If you do not agree with it, leave it.

> [!TRY]
> Run `heron lint --deep` on something you wrote while reading this book. Take the first suggestion that you do *not* agree with, and try to say why.
