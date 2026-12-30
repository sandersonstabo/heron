`heron fmt` decides where your lines break and how they stand. There are no settings. This is the shortest chapter about the longest arguments.

## Before and after

```heron format messy
gives total,shown
Order=Order {title:Text,cents:ℤ,count:ℤ}
total:List Order->ℤ
  orders |-> fold orders 0 (sum,o |-> sum+o.cents*o.count)

shown:Order->Text
  o|->o.title++" costs "++decimal o.cents++" cents and we have "++decimal o.count++" of them left on the shelf"
```

You type what is quick, and the symbols come by themselves.

## Why there are no settings

Each setting is a discussion in every team, again in every new project, and a small shock whenever you open someone else's code. With no settings, all Heron code in the world looks alike. You see what is written, and not who wrote it.

It is also good for the history of a project. A change shows what changed, and never that someone's editor had another opinion about spaces.

You will not agree with every choice. Nobody does. After a week you stop noticing, and that is the whole point.

## What it does

- A line has at most **100 columns**, so that two files fit next to each other on a screen.
- What fits on one line stands on one line. Otherwise the *outermost* place breaks first.
- When a list, a record or a choice breaks, every element gets a line of its own. A list of plain names or numbers is filled up instead.
- A line that goes on stands four columns deeper than what it belongs to.
- A chain of `▷`, `∧` or `⧺` breaks *before* the sign, so that you see at the start of the line how it goes on.
- The arrows of neighbouring rules stand below each other.

## Why the arrows stand below each other

```heron
shown : Season → Text
  Winter  ↦ "ice"
  Spring  ↦ "nests"
  Summer  ↦ "young birds"
```

Rules are a table: on the left the case, on the right the answer. You can read down the left side and see whether all cases are there, and down the right side and see what comes out. Something that belongs together looks like it.

The price is that a new long case can move its neighbours. When one line is much longer than the others, it does not push them away.

## What it leaves alone

**Blank lines.** Where you put one, one stays. What belongs together is something that only you know.

**Your program.** The formatter never changes a word of it. It may break a line, move it, or write `→` for `->`. If you compared the two programs word by word, they would be the same.

**The other languages**, unless it understands them. HTML and SQL are laid out too, by a function that belongs to the language. The formatter then reads the text again, and if the result is not exactly equal, it keeps yours. In a `regex` every space counts, so nobody touches it.

## In practice

```sh
heron fmt                 lay out everything in this folder
heron fmt --check         name the files, and change nothing
```

The second is for a machine that checks what people send in. Most people let their editor do the first each time they save.

> [!WHY]
> Many formatters try to keep a little of what you did: a line break here, a list left long there. Heron's ignores all your line breaks. That sounds rude, and it has a nice effect: how a file looks depends only on what it says. Two people who write the same thing get the same file, and doing it twice changes nothing.

You have reached the end of the book. What comes after it is for looking things up: 73 [examples](/examples/) for things you want to get done, the whole [syntax](/syntax/) with its grammar, and a page for every [message](/error/).

> [!TRY]
> Write something with it. That is the only exercise left.
