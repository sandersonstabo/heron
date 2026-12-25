import { Data } from "effect";
import { Type as Written } from "../syntax/tree.ts";

export type Checked = Data.TaggedEnum<{
  Known: { readonly name: string; readonly arguments: ReadonlyArray<Checked> };
  Unknown: { readonly cell: { solution: Checked | undefined } };
  Function: { readonly from: Checked; readonly to: Checked; readonly fails: ReadonlyArray<Checked> };
}>;
export const Checked = Data.taggedEnum<Checked>();

export const known = (name: string, ...members: ReadonlyArray<Checked>): Checked =>
  Checked.Known({ name, arguments: members });
export const unknown = (): Checked => Checked.Unknown({ cell: { solution: undefined } });
export const product = (members: ReadonlyArray<Checked>): Checked =>
  members.length === 1 && members[0] !== undefined ? members[0] : known("×", ...members);

export const integer = known("ℤ");
export const character = known("Char");
export const text = known("Text");
export const truth = known("Bool");
export const list = (member: Checked): Checked => known("List", member);

export const settle = (type: Checked): Checked =>
  Checked.$is("Unknown")(type) && type.cell.solution !== undefined ? settle(type.cell.solution) : type;

const contains = (type: Checked, cell: object): boolean =>
  Checked.$match(settle(type), {
    Unknown: (found) => found.cell === cell,
    Known: (found) => found.arguments.some((member) => contains(member, cell)),
    Function: ({ from, to, fails }) => [from, to, ...fails].some((member) => contains(member, cell)),
  });

export const unify = (first: Checked, second: Checked): boolean => {
  const [left, right] = [settle(first), settle(second)];
  if (Checked.$is("Unknown")(left)) {
    if (Checked.$is("Unknown")(right) && right.cell === left.cell) return true;
    if (contains(right, left.cell)) return false;
    left.cell.solution = right;
    return true;
  }
  if (Checked.$is("Unknown")(right)) return unify(right, left);
  if (Checked.$is("Known")(left) && Checked.$is("Known")(right)) {
    return (
      left.name === right.name &&
      left.arguments.length === right.arguments.length &&
      left.arguments.every((member, index) => unify(member, right.arguments[index] ?? unknown()))
    );
  }
  if (Checked.$is("Function")(left) && Checked.$is("Function")(right)) {
    return (
      unify(left.from, right.from) &&
      unify(left.to, right.to) &&
      left.fails.length === right.fails.length &&
      left.fails.every((failure) => right.fails.some((other) => unify(failure, other)))
    );
  }
  return false;
};

export const describe_type = (type: Checked): string =>
  Checked.$match(settle(type), {
    Unknown: () => "_",
    Known: ({ name, arguments: members }) =>
      name === "×"
        ? `(${members.map(describe_type).join(" × ")})`
        : members.length === 0
          ? name
          : `${name} ${members.map((member) => atom(member)).join(" ")}`,
    Function: ({ from, to, fails }) =>
      `(${describe_type(from)} → ${describe_type(to)}${fails.length > 0 ? ` ✗ ${fails.map(describe_type).join(" ⊎ ")}` : ""})`,
  });

const atom = (type: Checked): string => {
  const shown = describe_type(type);
  return shown.includes(" ") && !shown.startsWith("(") ? `(${shown})` : shown;
};

export const from_written = (written: Written, variables: ReadonlyMap<string, Checked>): Checked =>
  Written.$match(written, {
    Named: ({ name, arguments: members }) =>
      variables.get(name) ??
      known(name === "ℕ" || name === "ℤ64" ? "ℤ" : name, ...members.map((member) => from_written(member, variables))),
    Product: ({ members }) => product(members.map((member) => from_written(member, variables))),
    Arrow: ({ from, to, fails }) =>
      Checked.Function({
        from: from_written(from, variables),
        to: from_written(to, variables),
        fails: fails.map((failure) => from_written(failure, variables)),
      }),
    ForAll: ({ body }) => from_written(body, variables),
  });
