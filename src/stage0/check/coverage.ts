import { Data } from "effect";
import { Pattern } from "../syntax/tree.ts";
import { type Checked, settle, shown_name } from "./type.ts";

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

type KeyOf = (tag: string) => string;

export const cover_of = (pattern: Pattern, key_of: KeyOf = (tag) => tag): Cover => {
  const cover = (inner: Pattern) => cover_of(inner, key_of);
  return Pattern.$match(pattern, {
    Any: () => Cover.Anything(),
    Bind: () => Cover.Anything(),
    Constant: () => Cover.Partial(),
    Within: () => Cover.Partial(),
    Finish: () => Cover.Shaped({ name: "⊣", fields: [] }),
    Tagged: ({ tag, fields }) => Cover.Shaped({ name: key_of(tag), fields: fields.map(cover) }),
    Tuple: ({ members }) => Cover.Shaped({ name: "×", fields: members.map(cover) }),
    Items: ({ members }) =>
      members.reduceRight<Cover>(
        (tail, head) => Cover.Shaped({ name: "∷", fields: [cover(head), tail] }),
        Cover.Shaped({ name: "[]", fields: [] }),
      ),
    Prepend: ({ head, tail }) => Cover.Shaped({ name: "∷", fields: [cover(head), cover(tail)] }),
  });
};

export const cover_input = (pattern: Pattern, key_of?: KeyOf): Cover => {
  const cover = cover_of(pattern, key_of);
  const whole = Cover.$is("Shaped")(cover) ? cover.name === "⊣" : Pattern.$is("Any")(pattern);
  return whole ? cover : Cover.Shaped({ name: "value", fields: [cover] });
};

export type Row = ReadonlyArray<Cover>;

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

const names_shapes = (rows: ReadonlyArray<Row>): boolean =>
  rows.some(([first]) => first !== undefined && Cover.$is("Shaped")(first));

const without_first = (rows: ReadonlyArray<Row>): ReadonlyArray<Row> =>
  rows.flatMap(([first, ...tail]) => (first !== undefined && Cover.$is("Anything")(first) ? [tail] : []));

const search = (
  rows: ReadonlyArray<Row>, types: ReadonlyArray<Checked>, shapes_of: ShapesOf,
): ReadonlyArray<Cover> | undefined => {
  const [type, ...others] = types;
  if (type === undefined) return rows.length > 0 ? undefined : [];
  const possible = shapes_of(settle(type));
  if (possible?.length === 0) return undefined;
  const shapes = names_shapes(rows) ? possible : undefined;
  if (shapes === undefined) {
    const rest = search(without_first(rows), others, shapes_of);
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

const adds = (rows: ReadonlyArray<Row>, row: Row, types: ReadonlyArray<Checked>, shapes_of: ShapesOf): boolean => {
  const [first, ...rest] = row;
  const [type, ...others] = types;
  if (first === undefined || type === undefined) return rows.length === 0;
  const possible = shapes_of(settle(type));
  const enters = (shape: Shape) =>
    specialize([row], shape).some((inner) => adds(specialize(rows, shape), inner, [...shape.fields, ...others], shapes_of));
  if (possible !== undefined && (Cover.$is("Shaped")(first) || names_shapes(rows))) return possible.some(enters);
  return adds(without_first(rows), rest, others, shapes_of);
};

export const can_match = (
  rows: ReadonlyArray<Row>, row: Row, types: ReadonlyArray<Checked>, shapes_of: ShapesOf,
): boolean => adds(rows.filter((earlier) => !earlier.some(is_partial)), row, types, shapes_of);

export const describe_cover = (cover: Cover, nested = false): string =>
  Cover.$match(cover, {
    Anything: () => "_",
    Partial: () => "_",
    Shaped: ({ name, fields }) => {
      const shown = (field: Cover | undefined) => describe_cover(field ?? Cover.Anything(), true);
      if (name === "value") return describe_cover(fields[0] ?? Cover.Anything(), nested);
      if (name === "×") return `(${fields.map((field) => describe_cover(field)).join(", ")})`;
      if (fields.length === 0) return shown_name(name);
      const body = name === "∷" ? `${shown(fields[0])} ∷ ${shown(fields[1])}` : `${shown_name(name)} ${fields.map(shown).join(" ")}`;
      return nested ? `(${body})` : body;
    },
  });
