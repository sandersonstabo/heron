You have met the compiler in every chapter, mostly when it said no. This chapter collects the questions that people have about it, and answers them.

## Why does it refuse so much?

Because it is cheaper now. A missing case costs you ten seconds while you still remember what you were doing. The same case at night, on a server, through someone else's bug report, costs a day.

There is a second reason. When something is always refused, nobody has to think about it again. You do not wonder whether a function may give `null`. You do not read a function to see whether it changes your list. Each strict rule is a question that you never have to ask.

## Why are there no warnings?

A warning says: *this may be wrong, do as you like*. After a month there are two hundred, and nobody reads them. So the compiler has only two answers. Either the program is right as far as it can tell, or it is not, and then it does not build.

What is only a matter of taste or speed is not the compiler's business. That is what the [linter](/book/the-linter/) is for, and it never stands in the way of a build.

## Why is an unused rule an error, then?

Because it shows that what you believe and what you wrote are not the same:

```heron wrong unreached
grade : ℤ → Text
  n    ↦ "something"
  100  ↦ "perfect"
```

You thought that somebody would get a "perfect". Nobody will.

## Why does it show only one problem for each definition?

Because the others are often only an echo. One wrong type makes ten places look wrong, and the ninth message sends you to a line that is fine. The compiler shows the first cause and is quiet about the rest. Different definitions are checked on their own, so you do see one problem for each of them.

## How do I read a message?

```heron wrong ages
ages : List Text → List Text
  names ↦ map names age

age : Text → ℤ
  name ↦ scalars name
```

| Part | What it is for |
|---|---|
| `[TYPE_MISMATCH]` | a name for the problem, which you can search for and remember |
| the sentence | exact enough to act on |
| the source | the thick line marks the problem, the thin lines what it has to do with it |
| **why** | facts from other places that led here |
| **means** | the same in plain words |
| **fix** | something you can do |

Every name has a page with an example that is wrong and one that is right. You find them all in [Messages](/error/), and `heron explain TYPE_MISMATCH` shows the same in your terminal.

## Why names and not numbers?

Nobody remembers E0382. `ONCE_REPEATED` tells you something even before you look it up. A name never changes its meaning.

## Why does it not just fix the problem?

Sometimes it does. `heron fix` makes the changes that are certain, such as a missing `use`, or a port that is missing from a type. A change counts as certain only if the problem is gone after it and there is no new one.

A missing rule is not certain. The compiler knows *that* the case is missing. What should happen in it, only you know. If it wrote something there to make the error go away, it would hide the very question that it found.

## Why must I write types, if it can work them out?

It does work out most of them, inside a function. The type at the top is for people, and it is a wall. An error in one function stays there, and does not wander into all the functions that call it.

It also makes the compiler fast. To check a function it needs the *types* of the others, and never their insides. So when you change the inside of a function, only that one is checked again.

## Why all these symbols?

You can type `->` and `|->`, and `heron fmt` turns them into `→` and `↦`. As for why: a program is read far more often than it is written. `∀ xs. turned (turned xs) = xs` looks the way it has looked in books for a hundred years, and `→`, `⇀`, `⇒` and `⇝` are four different promises that you can tell apart at a glance.

## Why are there no comments?

It is the choice that surprises people most. A comment says what the code should do, and nothing notices when it stops being true. Heron asks you to put it where it can be checked:

| You would have written | Write instead |
|---|---|
| `// returns null if missing` | `Maybe Bird` in the type |
| `// must be positive` | `1‥` |
| `// sorted afterwards` | a law |
| `// never called twice` | `¹` |
| `// adds up the prices` | a function with the name `total` |

What remains is the story: why you did it this way and not another. That belongs in the history of the project, or in a document, where there is room for it.

## Does it send anything anywhere?

No. It opens a connection only when you ask for a library or an update. It never runs code from a library, except the readers of guest languages, and those are total functions without ports. They cannot reach anything.

## Is it always right?

No program of this size is. If it calls a program right that is not, that is a bug, and one we very much want to hear about. If it refuses one that is fine, look at the message first. It usually says what it could not see, and that is a different thing from saying that you are wrong.

> [!TRY]
> Think of the last bug that cost you an evening. Which part of a type, a claim or a law would have said something? If the answer is none, it may belong in the list of [limits](/book/limits/).
