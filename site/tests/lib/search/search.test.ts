import { test } from "vitest";
import { found_in, type Entry } from "../../../src/lib/search/search.ts";

const entry = (title: string, about = ""): Entry => ({ kind: "Book", href: `/${title}/`, title, about });

const entries = [entry("Where laws end", "limits"), entry("Limits"), entry("MAP_TWICE", "two passes over a list"), entry("Unlimited")];

const titles = (query: string) => found_in(entries, query).map(({ title }) => title);

test("puts a title before the start of a word, a part of it and the text about it", ({ expect }) => {
  expect(titles("limit")).toEqual(["Limits", "Unlimited", "Where laws end"]);
});

test("needs every word, and reads a code as words", ({ expect }) => {
  expect(titles("map twice")).toEqual(["MAP_TWICE"]);
  expect(titles("map laws")).toEqual([]);
  expect(titles("  ")).toEqual([]);
});
