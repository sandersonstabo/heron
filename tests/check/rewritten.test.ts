import { expect, test } from "vitest";
import { build_text, run } from "../heron.ts";

test("a machine's rule can use the fields of its state in a guest language and in labels", () => {
  const program = build_text(
    `use std/language/html

Person = Person {name : Text, age : ℤ}

cut : Char ⇝ Html
  Plain
  Plain  ? ⊣  ⇒ ⊣
  Plain  ? c  ⇒ Word (text c)
  Word w ? _  ! html⟦<i>⟨w⟩</i>⟧  ⇒ Plain ↩

pairs : Person ⇝ Text
  Before
  Before  ? ⊣  ⇒ ⊣
  Before  ? p  ⇒ After p
  After q ? ⊣  ! q.name  ⇒ ⊣
  After q ? p  ! q.name ⧺ decimal (q {age = p.age}).age  ⇒ After p

main : Text → Text
  t ↦ html_text (html⟦⟨cut t⟩⟧) ⧺ join (pairs [Person "a" 1, Person "b" 2]) ","
`,
    "build",
  );
  expect(run(program, "a<").stdout).toBe("<i>a</i><i>&lt;</i>a2,b");
});
