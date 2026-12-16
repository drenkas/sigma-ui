/**
 * Tag for the bundled protocol markdown: `¦` stands for one backtick, so fences and inline
 * code stay readable in TypeScript. It reads the raw text; interpolation is not allowed.
 */
export function md(strings: TemplateStringsArray, ...values: readonly never[]): string {
  void values;
  return strings.raw.join("").replaceAll("¦", "`").replace(/^\n/, "");
}
