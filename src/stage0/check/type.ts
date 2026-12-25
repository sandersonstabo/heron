import { Data } from "effect";
import { Type as Written } from "../syntax/tree.ts";

export type Checked = Data.TaggedEnum<{
  Known: { readonly name: string; readonly arguments: ReadonlyArray<Checked> };
  Variable: { readonly name: string; readonly identity: object };
  Unknown: { readonly cell: Cell };
  Function: {
    readonly from: Checked;
    readonly to: Checked;
    readonly fails: ReadonlyArray<Checked>;
    readonly partial: boolean;
  };
}>;
interface Cell {
  solution: Checked | undefined;
}
export const Checked = Data.taggedEnum<Checked>();

export const known = (name: string, ...members: ReadonlyArray<Checked>): Checked =>
  Checked.Known({ name, arguments: members });
export const variable = (name: string): Checked => Checked.Variable({ name, identity: {} });
export const unknown = (): Checked => Checked.Unknown({ cell: { solution: undefined } });
export const nothing = known("𝟙");
export const product = (members: ReadonlyArray<Checked>): Checked =>
  members.length === 0 ? nothing : members.length === 1 && members[0] !== undefined ? members[0] : known("×", ...members);

export const integer = known("ℤ");
export const character = known("Char");
export const text = known("Text");
export const truth = known("Bool");
export const list = (member: Checked): Checked => known("List", member);

export const settle = (type: Checked): Checked =>
  Checked.$is("Unknown")(type) && type.cell.solution !== undefined ? settle(type.cell.solution) : type;

const contains = (type: Checked, cell: Cell): boolean =>
  Checked.$match(settle(type), {
    Unknown: (found) => found.cell === cell,
    Variable: () => false,
    Known: (found) => found.arguments.some((member) => contains(member, cell)),
    Function: ({ from, to, fails }) => [from, to, ...fails].some((member) => contains(member, cell)),
  });

type Relation = "fits" | "same";

class Matching {
  readonly solved: Array<Cell> = [];

  undo(length: number): void {
    this.solved.splice(length).forEach((cell) => {
      cell.solution = undefined;
    });
  }

  solve(cell: Cell, type: Checked): boolean {
    if (contains(type, cell)) return false;
    cell.solution = type;
    this.solved.push(cell);
    return true;
  }

  attempt(actual: Checked, wanted: Checked, relation: Relation, may_solve: boolean): boolean {
    const before = this.solved.length;
    const matched = this.match(actual, wanted, relation) && (may_solve || this.solved.length === before);
    if (!matched) this.undo(before);
    return matched;
  }

  within(failure: Checked, row: ReadonlyArray<Checked>): boolean {
    return [false, true].some((may_solve) => row.some((other) => this.attempt(failure, other, "same", may_solve)));
  }

  match(actual: Checked, wanted: Checked, relation: Relation): boolean {
    const [left, right] = [settle(actual), settle(wanted)];
    if (Checked.$is("Unknown")(left)) {
      return (Checked.$is("Unknown")(right) && right.cell === left.cell) || this.solve(left.cell, right);
    }
    if (Checked.$is("Unknown")(right)) return this.solve(right.cell, left);
    if (Checked.$is("Variable")(left)) return Checked.$is("Variable")(right) && left.identity === right.identity;
    if (Checked.$is("Known")(left)) {
      const inner = left.name === "×" ? relation : "same";
      return (
        Checked.$is("Known")(right) &&
        left.name === right.name &&
        left.arguments.length === right.arguments.length &&
        left.arguments.every((member, index) => this.match(member, right.arguments[index] ?? unknown(), inner))
      );
    }
    return (
      Checked.$is("Function")(right) &&
      (left.partial === right.partial || (relation === "fits" && right.partial)) &&
      this.match(right.from, left.from, relation) &&
      this.match(left.to, right.to, relation) &&
      left.fails.every((failure) => this.within(failure, right.fails)) &&
      (relation === "fits" || right.fails.every((failure) => this.within(failure, left.fails)))
    );
  }
}

export const fits = (actual: Checked, wanted: Checked): boolean => new Matching().attempt(actual, wanted, "fits", true);
export const is_same = (first: Checked, second: Checked): boolean => new Matching().attempt(first, second, "same", false);

export const shown_name = (name: string): string => name.split("@")[0] ?? name;

export const describe_type = (type: Checked): string =>
  Checked.$match(settle(type), {
    Unknown: () => "_",
    Variable: ({ name }) => name,
    Known: ({ name, arguments: members }) =>
      name === "×"
        ? `(${members.map(describe_type).join(" × ")})`
        : [shown_name(name), ...members.map((member) => atom(member))].join(" "),
    Function: ({ from, to, fails, partial }) =>
      `(${describe_type(from)} ${partial ? "⇀" : "→"} ${describe_type(to)}${fails.length > 0 ? ` ✗ ${fails.map(describe_type).join(" ⊎ ")}` : ""})`,
  });

const atom = (type: Checked): string => {
  const shown = describe_type(type);
  return shown.includes(" ") && !shown.startsWith("(") ? `(${shown})` : shown;
};

export const from_written = (
  written: Written, variables: ReadonlyMap<string, Checked>, resolve: (name: string) => string,
): Checked => {
  const convert = (type: Written) => from_written(type, variables, resolve);
  return Written.$match(written, {
    Named: ({ name, arguments: members }) =>
      variables.get(name) ?? known(name === "ℕ" || name === "ℤ64" ? "ℤ" : resolve(name), ...members.map(convert)),
    Product: ({ members }) => product(members.map(convert)),
    Arrow: ({ kind, from, to, fails }) =>
      Checked.Function({ from: convert(from), to: convert(to), fails: fails.map(convert), partial: kind === "⇀" }),
    ForAll: ({ body }) => convert(body),
  });
};
