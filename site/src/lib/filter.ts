export const holds_words = (query: string, ...texts: ReadonlyArray<string>): boolean => {
  const text = texts.join(" ").toLowerCase();
  return query.toLowerCase().split(/\s+/u).every((word) => text.includes(word));
};
