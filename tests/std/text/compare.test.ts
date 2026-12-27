import { describe, expect, test } from "vitest";
import { answers_of } from "../../heron.ts";

const program = String.raw`use std/text/diff
use std/text/distance
use std/text/glob
use std/number/float (show_float)
use std/text/text (replace, split)

main : Text → Text
  t ↦ join (map (split t "\n") answered) "\n"

answered : Text → Text
  line ↦ split line "|" ▷ ([name, a, b] ↦ asked name a b; _ ↦ "?")

lines : Text → Text
  t ↦ replace t "/" "\n"

on_one_line : Text → Text
  t ↦ replace t "\n" "/"

shown : Bool → Text
  True   ↦ "yes"
  False  ↦ "no"

asked : Text × Text × Text → Text
  "glob", pattern, paths  ↦ glob pattern ▷ (made ↦ join (map (split paths " ") (path ↦ shown (matches made path))) " "; ✗ NotGlob at reason ↦ decimal at ⧺ ": " ⧺ reason)
  "far", a, b             ↦ join [decimal (edit_distance a b), decimal (swap_distance a b), hamming_distance a b ▷ (Some n ↦ decimal n; None ↦ "-"), show_float (jaro a b), show_float (jaro_winkler a b)] " "
  "close", word, known    ↦ join (closest word (split known " ") 2) " "
  "diff", a, b            ↦ on_one_line (unified (lines a) (lines b) "a" "b" 1)
  "there", a, b           ↦ changed (lines a) (hunks (lines a) (lines b) 1)
  "back", a, b            ↦ changed (lines b) (turned_back (hunks (lines a) (lines b) 1))
  "apply", a, patch       ↦ read_patch (lines patch) ▷ (found ↦ changed (lines a) found; ✗ NotPatch line reason ↦ decimal line ⧺ ": " ⧺ reason)
  _, _, _                 ↦ "?"

changed : Text × List Hunk → Text
  t, found ↦ applied t found ▷ (made ↦ on_one_line made; ✗ CannotApply line wanted ↦ "line " ⧺ decimal line ⧺ " is not " ⧺ on_one_line wanted)
`;

const known: Readonly<Record<string, ReadonlyArray<readonly [string, string]>>> = {
  "stars stay in one folder, two stars go through them, and hidden names are asked for": [
    ["glob|*.txt|a.txt b/a.txt .a.txt", "yes no no"],
    ["glob|src/**/*.{js,ts}|src/a.ts src/x/y/b.js src/c.css src/.x/a.ts", "yes yes no no"],
    ["glob|[!a-c]?[]x]|dx] ax] d]x", "yes no yes"],
  ],
  "patterns that are not closed": [
    ["glob|a[b|a", "1: this `[` is never closed"],
    ["glob|{a,b|a", "1: this `{` is never closed"],
  ],
  "how far two words are apart": [
    ["far|MARTHA|MARHTA", "2 1 2 0.9444444444444445 0.9611111111111111"],
    ["far|ca|abc", "3 3 - 0.0 0.0"],
    ["far|a|a", "0 0 0 1.0 1.0"],
    ["close|hepl|help held cat heap", "help held heap"],
  ],
  "differences, there and back": [
    ["diff|a/b/c/d/e/f/|a/x/c/d/e/f", "--- a/+++ b/@@ -1,3 +1,3 @@/ a/-b/+x/ c/@@ -5,2 +5,2 @@/ e/-f/+f/\\ No newline at end of file/"],
    ["diff|a/|a/", ""],
    ["there|a/b/c/d/|b/c/x/d", "b/c/x/d"],
    ["back|a/b/c/d/|b/c/x/d", "a/b/c/d/"],
  ],
  "patches that do not fit": [
    ["apply|a/b/|@@ -1,2 +1 @@/ a/-c/", "line 2 is not c/"],
    ["apply|a/|@@ -x +1 @@/", "1: this is not a hunk header"],
    ["apply|a/|@@ -1,2 +1 @@/ a/", "3: the hunk ends before all its lines are there"],
  ],
};

describe.each(["debug", "release"])("patterns for paths, distances and differences in a %s build", (profile) => {
  const answers = answers_of(program, profile);

  test.each(Object.entries(known))("%s", (_, cases) => {
    expect(answers(cases.map(([question]) => question))).toEqual(cases.map(([, answer]) => answer));
  });
});
