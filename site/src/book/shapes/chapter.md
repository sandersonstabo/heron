Data has to leave the program, as JSON, as a file, over a wire. And it has to come back. Writing that by hand for every type is dull, and dull code has mistakes in it.

## The compiler knows your types

So let it tell the library:

```heron run station
use std/format/json (decode_at, encode)

Station = Station {name : Text, depth : 0‥500, birds : List Text, note : Maybe Text}

main : List Text → Task 𝟙 needs print
  _ ⇒
    ← encode (Station "Vadsø" 12 ["heron"] None) shape ⧺ "\n" @ print
    ← read "{\"name\": \"Røst\", \"depth\": 7, \"birds\": []}" ⧺ "\n" @ print
    ← read "{\"name\": \"Røst\", \"depth\": 900, \"birds\": []}" ⧺ "\n" @ print
    ← read "{\"name\": \"Røst\", \"birds\": []}" ⧺ "\n" @ print

read : Text → Text
  t ↦ station t ▷ (s ↦ s.name ⧺ " is " ⧺ decimal s.depth ⧺ " m deep"; ✗ why ↦ why)

station : Text → Station ✗ Text
  t ↦ decode_at "station.json" t shape
```

The word `shape` is a value. It describes a type: its tags, the names and types of its fields, and its ranges. You did not write it. The compiler looks at which type is needed *here*, and puts the description there.

## Why it beats writing it by hand

- When you add a field to `Station`, its shape has it too. There is no second list to keep in step.
- The range is part of the shape. A depth of 900 never becomes a `Station`, and nobody had to remember to check.
- The message says where in the document the problem is.

> [!WHY]
> A program checks its input at the border, once. After `station` there is no "JSON that is probably right". There is a `Station`, and all functions behind it can believe their types.

## A shape is ordinary data

There is no magic in the JSON library. It uses three functions that you can use too:

| Function | What it does |
|---|---|
| `taken_apart x shape` | turns a value into a tree with the names in it |
| `put_together tree shape` | goes back, or fails and says where |
| `description shape` | gives the description itself |

With them, one short function works for every type there is. This one shows the fields of any record:

```heron run fields
Bird  = Bird {name : Text, height : ℤ}
Place = Place {town : Text, reeds : Bool, birds : ℤ}

main : List Text → Task 𝟙 needs print
  _ ⇒ ← fields (taken_apart (Bird "heron" 95) shape) ⧺ "\n"
      ⧺ fields (taken_apart (Place "Vadsø" True 3) shape) ⧺ "\n" @ print

fields : Value → Text
  TagValue name parts  ↦ name ⧺ " with " ⧺ join (map parts (field, _ ↦ field)) " and "
  _                    ↦ "no fields"
```

CSV, YAML, TOML, XML and the rows of a database are all read this way.

## What has no shape

A function has none. You cannot write a function into a file and expect to get it back.

And a type whose tags are hidden, like `Email` in the chapter on [modules](/book/modules/), has none outside its own file. Otherwise anyone could write a bad address into a document, decode it, and hold an `Email` that was never checked. The wall you built holds here as well.

> [!NOTE]
> In some languages this is done while the program runs, by looking at types from the inside. It is called reflection, and it can go wrong in all the ways that types were meant to stop. Here the description is made while compiling. A type without a shape is a compile error.

> [!TRY]
> Change `Station` so that `depth` may be missing. What does the type have to be, and what does `encode` write then?
