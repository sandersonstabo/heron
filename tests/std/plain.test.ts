import { expect, test } from "vitest";
import { compiler, run, write_files } from "../heron.ts";

const source = `use std/format/json (decode, encode, JsonWrong)
use std/format/plain (explain_misfit)

W32    = ℤ mod 2^32
Suit   = Hearts ⊎ Spades ⊎ Joker {power : 0‥9, name : Text} ⊎ Pair Suit Suit
Id     = Id ℤ
Person = Person {id : Id, name : Text, age : Maybe (0‥150), tags : List Text, score : F64, small : F32, letter : Char, key : Byte^4, words : Array W32, at : ℤ × ℤ, yes : Bool, suit : Suit, tree : Tree ℤ, none : 𝟙}
Tree A = Leaf ⊎ Node {left : Tree A, item : A, right : Tree A}
Deep   = Deep (Maybe (Maybe ℤ))

person : Shape Person = shape

ada = Person {id = Id 7, name = "Ada \\"é\\"", age = Some 36, tags = ["a", "b"], score = 0.1, small = single 2.5, letter = 'x', key = [1, 2, 3, 255], words = [4294967295, 1], at = (-1, 2^70), yes = True, suit = Pair Hearts (Joker 3 "j"), tree = Node (Node Leaf 1 Leaf) 2 Leaf, none = ()}

tried : Text → Text
  t ↦ decode t person ▷ (p ↦ encode p person; ✗ JsonWrong {reason} ↦ reason; ✗ Unfit path why ↦ explain_misfit (Unfit path why))

suit : Text → Text
  t ↦ read_suit t ▷ (s ↦ encode s shape; ✗ JsonWrong {reason} ↦ reason; ✗ Unfit path why ↦ explain_misfit (Unfit path why))

read_suit : Text → Suit ✗ JsonWrong ⊎ Unfit
  t ↦ decode t shape

deep : Deep → Text
  d ↦ encode d shape

main : Text → Text
  _ ↦ join [encode ada person, tried (encode ada person), tried "{}", suit "\\"Spades\\"", suit "{\\"tag\\":\\"Joker\\",\\"power\\":10,\\"name\\":\\"\\"}", suit "{\\"tag\\":\\"Pair\\",\\"fields\\":[\\"Hearts\\",\\"No\\"]}", suit "[1", deep (Deep None), deep (Deep (Some None)), deep (Deep (Some (Some 3)))] "\\n"
`;

const written = [
  '{"id":7,"name":"Ada \\"é\\"","age":36,"tags":["a","b"],"score":0.1,"small":2.5,"letter":"x","key":"AQID/w==","words":[4294967295,1],"at":[-1,1180591620717411303424],"yes":true',
  '"suit":{"tag":"Pair","fields":["Hearts",{"tag":"Joker","power":3,"name":"j"}]}',
  '"tree":{"tag":"Node","left":{"tag":"Node","left":"Leaf","item":1,"right":"Leaf"},"item":2,"right":"Leaf"},"none":[]}',
].join(",");

const answers = [
  written,
  written,
  "[MISFIT]: the field `id` is missing\n",
  '"Spades"',
  "[MISFIT]: 10 is not in 0‥9, at `power`\n",
  "[MISFIT]: `No` is not a Suit, at `1`\n",
  "the text ends before the JSON value does",
  '"None"',
  '{"tag":"Some","fields":[null]}',
  '{"tag":"Some","fields":[3]}',
].join("\n");

test.each(["debug", "release"])("data goes to JSON and back to its own type in %s", (profile) => {
  const root = write_files({ "people.heron": source });
  expect(run(compiler(), "", "run", `--profile=${profile}`, `${root}/people.heron`)).toMatchObject({ status: 0, stdout: answers });
});
