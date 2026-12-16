/**
 * Markdown tag used by the bundled SDD protocol files.
 *
 * Protocol documents contain many backticks (inline code, fences). To keep the
 * TypeScript sources readable, the broken-bar character `¦` stands for one
 * backtick. The tag works on the raw template text, so backslashes survive and
 * no interpolation is allowed.
 */
export function md(strings: TemplateStringsArray, ...values: readonly never[]): string {
  void values;
  return strings.raw.join("").replaceAll("¦", "`").replace(/^\n/, "");
}
