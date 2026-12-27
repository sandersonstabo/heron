import { expect } from "vitest";
import { ran } from "./ran.ts";

export type Cases = ReadonlyArray<readonly [text: string, wanted: string]>;

export const as_json = (path: string, read: string, plain: string): string => `use std/${path} (${read}, ${plain})
use std/format/json (json_text, plain_json)
use std/format/scan
use std/text/text (split)

main : Text → Text
  t ↦ join (map (split t "\\u{1}") answered) "\\u{1}"

answered : Text → Text
  t ↦ ${read} t ▷ (v ↦ json_text (plain_json (${plain} v)); ✗ BadText {line, column, reason} ↦ decimal line ⧺ ":" ⧺ decimal column ⧺ " " ⧺ reason)
`;

export const asked = (profile: string, source: string, cases: Cases): void =>
  expect(ran(profile, source, cases.map(([text]) => text).join("\u0001")).split("\u0001")).toEqual(cases.map(([, wanted]) => wanted));
