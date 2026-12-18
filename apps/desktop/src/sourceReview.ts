// A textual signal is never a semantic decision. Ignore only standalone
// comment lines in known languages, never trailing text inside literals.
export function reviewExcerpt(path: string, before: string, after: string) {
  const lines = (text: string) => text.replaceAll("\r\n", "\n").split("\n");
  const left = lines(before),
    right = lines(after);
  const comment = /\.(?:js|jsx|ts|tsx|rs|go|java|cs|cpp|c)$/i.test(path)
    ? /^\s*\/\//
    : /\.(?:py|rb|sh|ps1)$/i.test(path)
      ? /^\s*#/
      : null;
  const substantive = (arr: string[]) =>
    arr.filter((line) => line.trim() && !comment?.test(line)).join("\n");
  let index = 0;
  while (index < left.length && left[index] === right[index]) index++;
  return {
    index,
    oldLine: left[index],
    newLine: right[index],
    kind:
      before === after
        ? "outside"
        : substantive(left) === substantive(right)
          ? "editorial"
          : "possible",
  } as const;
}
