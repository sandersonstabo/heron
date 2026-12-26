import { expect, test } from "vitest";
import { problems } from "../heron.ts";

const main = "\n\nmain : Text → Text\n  _ ↦ \"\"\n";
const family = Array.from({ length: 12 }, (_, i) => `T${i} = E${i} ⊎ N${i} ${Array.from({ length: 12 }, (_, j) => `T${j}`).join(" ")}`).join("\n");

test.each([
  ["a function", "f : 𝟙 → Shape (ℤ → ℤ)\n  _ ↦ shape", "(ℤ → ℤ) has no shape, because only data built from numbers, characters and text has one"],
  ["any type", "f : ∀ A. A → Shape A\n  _ ↦ shape", "`A` can be any type here, so its shape has to be given"],
  ["an unknown type", "f : 𝟙 → Value\n  _ ↦ g shape\n\ng : ∀ A. Shape A → Value\n  _ ↦ WholeValue 1", "nothing here says which type this is the shape of"],
  ["a type that grows", "Nest A = End ⊎ More A (Nest (List A))\n\nf : 𝟙 → Shape (Nest ℤ)\n  _ ↦ shape", "this type grows without an end"],
  ["a type with hidden tags", "use std/data/map (Map)\n\nf : 𝟙 → Shape (Map ℤ ℤ)\n  _ ↦ shape", "the fields of `Map` cannot be used here, because its tags are not given to this file"],
  ["a made-up description", "f : 𝟙 → Shape ℤ\n  _ ↦ Shape 5", "there is no tag `Shape`"],
])("%s has no shape", (_, rules, message) => {
  expect(problems(`${rules}${main}`)).toContain(message);
});

test("types that all hold each other are described once each", () => {
  expect(problems(`${family}\n\nf : 𝟙 → Shape T0\n  _ ↦ shape${main}`)).toEqual([]);
});
