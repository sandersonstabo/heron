import { appendFileSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { pins_at, type Files } from "../../heron.ts";
import { project, read } from "../vulkan/project.ts";

export const fonts = process.env["HERON_FONTS"] ?? "";
export const harfbuzz = process.env["HARFBUZZ_SRC"] ?? "";

export const masks = {
  "outlines.heron": read("packages/fonts/src/outlines.heron"),
  "curves.heron": read("packages/fonts/src/curves.heron"),
  "raster.heron": read("packages/fonts/src/raster.heron"),
  "atlas.heron": read("packages/paint/src/atlas.heron"),
};

export const brushes = {
  "paint.heron": read("packages/paint/src/paint.heron"),
  "paint.wgsl": read("packages/paint/src/paint.wgsl"),
  "stamps.heron": read("packages/paint/src/stamps.heron"),
  "stamps.wgsl": read("packages/paint/src/stamps.wgsl"),
};

export const printer = (distribution: string, files: Files, name = "drawing") => Effect.runSync(Effect.try(() => {
  const root = project(distribution, {
    ...masks,
    ...brushes,
    "fonts.heron": read("packages/fonts/src/fonts.heron"),
    "lettering.heron": read("packages/paint/src/lettering.heron"),
    ...files,
  }, name);
  const pin = read(pins_at(fonts, "fonts")).split("\n").find((line) => line.startsWith("use vendor/fonts.hni "));
  appendFileSync(join(root, "heron.native"), "\n" + pin + "\n");
  for (const file of ["fonts.hni", "fonts.hni.o", "fonts.o"]) copyFileSync(join(fonts, "vendor", file), join(root, "vendor", file));
  return root;
}));

export const bidi = {
  "paragraph/properties.heron": read("packages/paint/src/paragraph/properties.heron"),
  "paragraph/bidi.heron": read("packages/paint/src/paragraph/bidi.heron"),
  "paragraph/inner/implicit.heron": read("packages/paint/src/paragraph/inner/implicit.heron"),
};

export const paragraphs = {
  ...bidi,
  "fonts.heron": read("packages/fonts/src/fonts.heron"),
  "lettering.heron": read("packages/paint/src/lettering.heron"),
  "paragraph/segments.heron": read("packages/paint/src/paragraph/segments.heron"),
  "paragraph/shaping.heron": read("packages/paint/src/paragraph/shaping.heron"),
  "paragraph.heron": read("packages/paint/src/paragraph.heron"),
  "cursor.heron": read("packages/paint/src/cursor.heron"),
};
