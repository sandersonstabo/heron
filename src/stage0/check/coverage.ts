import { Data } from "effect";
import { Pattern } from "../syntax/tree.ts";
import { Checked, settle } from "./type.ts";

export interface Shape {
  readonly name: string;
  readonly fields: ReadonlyArray<Checked>;
}
export type ShapesOf = (type: Checked) => ReadonlyArray<Shape> | undefined;

export type Cover = Data.TaggedEnum<{
  Anything: {};
  Partial: {};
  Shaped: { readonly name: string; readonly fields: ReadonlyArray<Cover> };
}>;
export const Cover = Data.taggedEnum<Cover>();

export const cover_of = (pattern: Pattern): Cover =>
  Pattern.$match(pattern, {
    Any: () => Cover.Anything(),
    Bind: () => Cover.Anything(),
    Constant: () => Cover.Partial(),
    Within: () => Cover.Partial(),
    Finish: () => Cover.Shaped({ name: "⊣", fields: [] }),
    Tagged: ({ tag, fields }) => Cover.Shaped({ name: tag, fields: fields.map(cover_of) }),
    Tuple: ({ members }) => Cover.Shaped({ name: "×", fields: members.map(cover_of) }),
    Items: ({ members }) =>
      members.reduceRight<Cover>(
        (tail, head) => Cover.Shaped({ name: "∷", fields: [cover_of(head), tail] }),
        Cover.Shaped({ name: "[]", fields: [] }),
      ),
    Prepend: ({ head, tail }) => Cover.Shaped({ name: "∷", fields: [cover_of(head), cover_of(tail)] }),
  });

export const cover_input = (pattern: Pattern): Cover => {
  const cover = cover_of(pattern);
  const whole = !Cover.$is("Shaped")(cover) || cover.name === "⊣";
  return whole ? cover : Cover.Shaped({ name: "value", fields: [cover] });
};

type Row = ReadonlyArray<Cover>;

const is_partial = (cover: Cover): boolean =>
  Cover.$is("Partial")(cover) || (Cover.$is("Shaped")(cover) && cover.fields.some(is_partial));

const specialize = (rows: ReadonlyArray<Row>, shape: Shape): ReadonlyArray<Row> =>
  rows.flatMap(([first = Cover.Anything(), ...rest]) =>
    Cover.$is("Shaped")(first)
      ? first.name === shape.name
        ? [[...first.fields, ...rest]]
        : []
      : [[...shape.fields.map(() => Cover.Anything()), ...rest]],
  );

const search = (
  rows: ReadonlyArray<Row>, types: ReadonlyArray<Checked>, shapes_of: ShapesOf,
): ReadonlyArray<Cover> | undefined => {
  const [type, ...others] = types;
  if (type === undefined) return rows.length > 0 ? undefined : [];
  const shapes = rows.some(([first]) => first !== undefined && Cover.$is("Shaped")(first)) ? shapes_of(settle(type)) : undefined;
  if (shapes === undefined) {
    const rest = search(
      rows.flatMap(([first, ...tail]) => (first !== undefined && Cover.$is("Anything")(first) ? [tail] : [])),
      others,
      shapes_of,
    );
    return rest === undefined ? undefined : [Cover.Anything(), ...rest];
  }
  for (const shape of shapes) {
    const found = search(specialize(rows, shape), [...shape.fields, ...others], shapes_of);
    if (found !== undefined) {
      return [
        Cover.Shaped({ name: shape.name, fields: found.slice(0, shape.fields.length) }),
        ...found.slice(shape.fields.length),
      ];
    }
  }
  return undefined;
};

export const find_gap = (
  rows: ReadonlyArray<Row>, types: ReadonlyArray<Checked>, shapes_of: ShapesOf,
): ReadonlyArray<Cover> | undefined =>
  search(rows.filter((row) => !row.some(is_partial)), types, shapes_of);

export const describe_cover = (cover: Cover, nested = false): string =>
  Cover.$match(cover, {
    Anything: () => "_",
    Partial: () => "_",
    Shaped: ({ name, fields }) => {
      const shown = (field: Cover | undefined) => describe_cover(field ?? Cover.Anything(), true);
      if (name === "value") return describe_cover(fields[0] ?? Cover.Anything(), nested);
      if (name === "×") return `(${fields.map((field) => describe_cover(field)).join(", ")})`;
      if (fields.length === 0) return name;
      const body = name === "∷" ? `${shown(fields[0])} ∷ ${shown(fields[1])}` : `${name} ${fields.map(shown).join(" ")}`;
      return nested ? `(${body})` : body;
    },
  });
