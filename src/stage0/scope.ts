import { dirname, join } from "node:path";
import { MeaningMistake, type SourceFile } from "./source-file.ts";
import { Definition } from "./syntax/tree.ts";

export type Kind = "value" | "type" | "tag";
type Names = ReadonlyMap<string, string>;
type Scope = Readonly<Record<Kind, Names>>;

export interface Scopes {
  readonly find: (file: SourceFile, kind: Kind, name: string) => string | undefined;
  readonly mistakes: ReadonlyArray<MeaningMistake>;
}

export const used_path = (file: Pick<SourceFile, "name">, source: string): string | undefined =>
  source.startsWith(".") ? `${join(dirname(file.name), source)}.heron` : undefined;

const defined_names = (file: SourceFile, is_prelude: boolean): Scope => {
  const own = (name: string) => [name, is_prelude ? name : `${name}@${file.name}`] as const;
  const data = file.definitions.filter(Definition.$is("DataType"));
  return {
    value: new Map(
      file.definitions.flatMap((found) =>
        Definition.$is("Signature")(found) || Definition.$is("Value")(found) ? [own(found.name)] : [],
      ),
    ),
    type: new Map(data.map(({ name }) => own(name))),
    tag: new Map(data.flatMap(({ summands }) => summands.map(({ tag }) => own(tag)))),
  };
};

const given_names = (file: SourceFile, defined: Scope): Scope => {
  const given = new Set(file.definitions.filter(Definition.$is("Gives")).flatMap(({ names }) => names));
  const tags = new Set(
    file.definitions
      .filter(Definition.$is("DataType"))
      .filter(({ name }) => given.has(name))
      .flatMap(({ summands }) => summands.map(({ tag }) => tag)),
  );
  const only = (names: Names, allowed: ReadonlySet<string>) => new Map([...names].filter(([name]) => allowed.has(name)));
  return { value: only(defined.value, given), type: only(defined.type, given), tag: only(defined.tag, tags) };
};

export const scopes_of = (files: ReadonlyArray<SourceFile>): Scopes => {
  const mistakes: Array<MeaningMistake> = [];
  const mistake = (file: SourceFile, at: number, message: string) => void mistakes.push(new MeaningMistake({ file, at, message }));
  const [prelude] = files;
  const defined = new Map(files.map((file) => [file.name, defined_names(file, file === prelude)]));
  const empty: Scope = { value: new Map(), type: new Map(), tag: new Map() };
  const own_of = (file: SourceFile) => defined.get(file.name) ?? empty;
  const given = new Map(files.map((file) => [file.name, given_names(file, own_of(file))]));

  const used_scope = (file: SourceFile): Scope => {
    const found = { value: new Map<string, string>(), type: new Map<string, string>(), tag: new Map<string, string>() };
    file.definitions.filter(Definition.$is("Use")).forEach(({ source, alias, names, at }) => {
      if (alias !== undefined) mistake(file, at, "stage 0 cannot rename a file with `as` yet");
      const used = files.find(({ name }) => name === used_path(file, source));
      const offered = given.get(used?.name ?? "") ?? empty;
      names.filter((name) => !offered.value.has(name) && !offered.type.has(name))
        .forEach((name) => mistake(file, at, `\`${source}\` does not give \`${name}\``));
      const own_tags = new Set(
        (used?.definitions ?? []).filter(Definition.$is("DataType"))
          .filter(({ name }) => names.includes(name))
          .flatMap(({ summands }) => summands.map(({ tag }) => tag)),
      );
      const wanted = (kind: Kind, name: string) => names.length === 0 || (kind === "tag" ? own_tags.has(name) : names.includes(name));
      (["value", "type", "tag"] as const).forEach((kind) =>
        offered[kind].forEach((key, name) => {
          if (!wanted(kind, name)) return;
          const other = found[kind].get(name);
          if (other !== undefined && other !== key && !own_of(file)[kind].has(name)) {
            mistake(file, at, `\`${name}\` comes from more than one file`);
          }
          found[kind].set(name, key);
        }),
      );
    });
    return found;
  };

  files.forEach((file) =>
    file.definitions.filter(Definition.$is("Gives")).forEach(({ names, at }) =>
      names
        .filter((name) => !own_of(file).value.has(name) && !own_of(file).type.has(name))
        .forEach((name) => mistake(file, at, `there is no \`${name}\` here to give`)),
    ),
  );
  const used = new Map(files.map((file) => [file.name, used_scope(file)]));
  const shared = prelude === undefined ? empty : own_of(prelude);
  return {
    mistakes,
    find: (file, kind, name) =>
      own_of(file)[kind].get(name) ?? used.get(file.name)?.[kind].get(name) ?? shared[kind].get(name),
  };
};
