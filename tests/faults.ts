export const known_faults: Readonly<Record<string, ReadonlyArray<string>>> = {
  "src/std/data/array.heron": ["exchanged"],
  "src/std/data/arriving.heron": ["kept_from"],
  "src/std/id/snowflake.heron": ["first_id_at", "next_id"],
  "src/std/number/decimal.heron": ["over"],
  "src/std/number/exact_matrix.heron": ["determinant", "hermite", "inverse", "null_space", "rank", "reduced", "solve", "times", "transposed"],
  "src/std/number/fourier.heron": ["real_back", "transform_modulo"],
  "src/std/number/integer.heron": ["digits_value"],
  "src/std/number/matrix.heron": ["cholesky", "column", "determinant", "item", "row", "singular", "solve", "symmetric", "to_rows", "trace"],
  "src/std/number/precise.heron": ["arctangent", "sine_and_cosine"],
  "src/std/number/rational.heron": ["from_steps", "inverse", "over", "power", "rational"],
  "src/std/text/tables/stages.heron": ["place_of", "short_at", "wide_at"],
  "src/std/time/instant.heron": ["rounded_down"],
};
