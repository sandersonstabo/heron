import { Expr, Outcome, Pattern } from "./tree.ts";

const passed = "⨟";

const function_of = (at: number, body: (argument: Expr) => Expr): Expr =>
  Expr.Choice({
    rules: [
      {
        handles_failure: false,
        patterns: [Pattern.Bind({ name: passed, at })],
        outcome: Outcome.Gives({ value: body(Expr.Name({ path: [passed], at })) }),
        guard: undefined,
        locals: [],
        at,
      },
    ],
    at,
  });

export const primitive_function = (name: string, at: number): Expr =>
  function_of(at, (argument) => Expr.Apply({ target: Expr.Name({ path: [name], at }), arguments: [argument], at }));

export const composed_function = (left: Expr, right: Expr, at: number): Expr =>
  function_of(at, (argument) => {
    const first = Expr.Binary({ operator: "▷", left: argument, right: left, at });
    return Expr.Binary({ operator: "▷", left: first, right, at });
  });
