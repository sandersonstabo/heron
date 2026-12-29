import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { expect, test } from "vitest";
import { compiler, run, write_files } from "../../heron.ts";

const source = (signature: string, name = "copy") =>
  `use std/language/c (c)

${signature}

api = c⟦
  package labels
  export ${name}
⟧
`;

test.each([
  ["copy : ℤ → ℤ\n  x ↦ x", "fixed-width"],
  ["copy : List Byte → List Byte\n  x ↦ x", "C layout"],
  ["copy : ∀ A. A → A\n  x ↦ x", "concrete"],
  ["copy : Text → Task 𝟙 needs print\n  x ⇒ ⇒ x @ print", "pure function"],
  ["port copy : Text → Text", "pure function"],
  ["Item = Item {value : Text}\ncopy : Item → Item\n  x ↦ x", "field"],
  ...["class", "linux", "unix", "complex", "imaginary", "noreturn"].map((field) => [
    `Item = Item {${field} : Byte}\ncopy : Item → Item\n  x ↦ x`,
    "C++",
  ]),
  ["Other = Other\nWrong = Wrong\ncopy : Text → Text ✗ Wrong ⊎ Other\n  x ↦ x", "one refusal"],
])("refuses a C entry without one pure representation, %s", (signature, why) => {
  const root = write_files({ "labels.heron": source(signature) });
  const result = run(compiler(), "", "check", join(root, "labels.heron"));
  expect(result.status, result.stderr).toBe(1);
  expect(result.stderr).toContain("[NATIVE_EXPORT]");
  expect(result.stderr).toContain(why);
  expect(result.stderr).toContain("export copy");
});

test.each([
  ["", "type Missing", "concrete data type"],
  ["Listing = List Text", "type Listing", "concrete data type"],
  ["Box A = Box A", "type Box", "concrete data type"],
  ["Buffer = Buffer {data : (Array Byte)¹}\nDoc = Doc Buffer", "type Doc", "once-value"],
  ["Doc = Doc Text", "type Doc\n  export type Doc", "labels_doc"],
  ["Doc = Doc Text\ndrop_doc : Text → Text\n  x ↦ x", "type Doc\n  export drop_doc", "labels_drop_doc"],
])("refuses ambiguous or unshareable handles, %s", (signature, declaration, why) => {
  const file = source(signature + "\ncopy : Byte → Byte\n  x ↦ x", declaration + "\n  export copy");
  const result = run(compiler(), "", "check", join(write_files({ "labels.heron": file }), "labels.heron"));
  expect(result.status, result.stderr).toBe(1);
  expect(result.stderr).toContain("[NATIVE_EXPORT]");
  expect(result.stderr).toContain(why);
});

test("one library has a single owner of its public names", () => {
  const file = source("copy : Byte → Byte\n  x ↦ x") + "\nmore = c⟦\n  package other\n  export copy\n⟧\n";
  const root = write_files({ "labels.heron": file });
  const result = run(compiler(), "", "check", join(root, "labels.heron"));
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("a single c⟦…⟧ block");
});

test("rechecks the C layout when only a type changes between checks", () => {
  const root = write_files({ "labels.heron": source("copy : Array Byte → Array Byte\n  x ↦ x") });
  const path = join(root, "labels.heron");
  const check = () => run("env", "", "HERON_CACHE=" + join(root, "cache"), compiler(), "check", path);
  expect(check().status).toBe(0);
  Effect.runSync(Effect.try(() => writeFileSync(path, source("copy : List Byte → List Byte\n  x ↦ x"))));
  expect(check()).toMatchObject({ status: 1, stderr: expect.stringContaining("NATIVE_EXPORT") });
});
