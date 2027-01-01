A program that grows needs walls inside it. A wall is not there to keep people out. It is there so that you can change what is behind it without asking everyone first.

## A file is a module

Every file gives out some names and keeps the rest to itself. The first line says which:

```file orders.heron
gives Order ⊎, total, discounted

Order = Order {title : Text, cents : ℤ, count : ℤ}

total : List Order → ℤ
  []         ↦ 0
  o ∷ rest   ↦ cost o + total rest

discounted : List Order → ℤ
  orders ↦ rounded (total orders * 90)

cost : Order → ℤ
  o ↦ o.cents * o.count

rounded : ℤ → ℤ
  n ↦ (n + 50) / 100
```

`gives` lists what others may use. `cost` and `rounded` are private. You can rename them, or throw them away, and know that nothing outside this file notices.

```heron run shop
use orders

main : List Text → Task 𝟙 needs print
  _ ⇒ ← decimal (discounted basket) ⧺ " cents\n" @ print

basket : List Order = [Order "field guide" 2450 1, Order "pencil" 120 3]
```

And when someone reaches over the wall:

```heron wrong reaching
use orders

main : List Text → Task 𝟙 needs print
  _ ⇒ ← decimal (cost (Order "pencil" 120 3)) ⧺ "\n" @ print
```

## Three ways to use a file

| You write | You get |
|---|---|
| `use orders` | everything the file gives |
| `use orders (total, type Order)` | only what you name |
| `use orders as o` | everything, behind a name, as in `o.total` |

The last one helps when two modules use the same words. If two files give you the same name and you use it, the compiler does not pick one for you. It asks.

## Hiding what a value is made of

Look again at `Order ⊎` in the first line. The mark `⊎` gives the tags and fields too, so everyone can build an order. Without it, others may hold a value and pass it on, but not make one or look inside. That is how you make a promise about *every* value of a type:

```file email.heron
gives Email, email, address

use std/text/text (split)

Email = Email Text

email : Text → Email ✗ Text
  t ↦ split t "@" ▷ ([name, place] ↦ checked t name place; _ ✗ "one @, please")

checked : Text × Text × Text → Email ✗ Text
  _, "", _  ✗ "who is it for?"
  _, _, ""  ✗ "where does it go?"
  t, _, _   ↦ Email t

address : Email → Text
  Email t ↦ t
```

```heron run letters
use email

main : List Text → Task 𝟙 needs print
  _ ⇒ ← join (map ["ada@reeds.no", "@reeds.no", "ada"] told) "\n" ⧺ "\n" @ print

told : Text → Text
  t ↦ email t ▷ (good ↦ "write to " ⧺ address good; ✗ why ↦ why)
```

```heron wrong forged
use email

fake : 𝟙 → Email
  _ ↦ Email "not an address"
```

> [!WHY]
> The check stands in one place, and there is no way around it. Every function that takes an `Email` can trust it, and does not have to check again. People say *parse, don't validate*: do not ask whether a text is good and then pass on the text. Turn it into something that can only be good.

## Folders

A path in `use` starts at the project folder, the one with `main.heron`, and goes down. It means the same in every file, so moving a file does not break what it uses.

```text
main.heron             use orders
orders.heron           use orders/price
orders/price.heron
orders/stock.heron     use orders/price
```

When a folder has a file of the same name beside it, the two are one module. Only `orders.heron` and the files in `orders/` can use what is in there. `orders.heron` is the door.

A folder without such a file is just a folder.

## No circles

Two files cannot use each other, also not by way of a third. If you try, the compiler shows you the circle.

> [!WHY]
> Files that need each other are one thing in two places. You cannot understand one without the other, test one without the other, or move one without the other. The usual way out is that both need the same small piece, and that piece wants a file of its own.

It also makes the compiler fast. It can work on files that do not depend on each other at the same moment, and a file has to be checked again only when a *type* that it uses has changed.

> [!TRY]
> Give `orders.heron` a function `cheapest`. What should it give for an empty basket? Which files do you have to touch?
