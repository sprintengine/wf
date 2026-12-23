/**
 * This folder holds the words the site shows, in one file for each part of the
 * site. To change what a rider reads, change it here. The comment above each
 * group names the file that shows it. The build writes each sentence into the
 * code that shows it (vite.config.ts), so a page downloads only its own words.
 *
 * `say` puts values into a sentence from this folder. The gaps are written in curly
 * brackets, "The tide is {height} m", and are named at the place that uses the
 * sentence: say(copy.tide, { height: 2 }). A gap with no value, or a value
 * with no gap, is a type error. A gap called {s} is the "s" of a plural.
 */
export type Gaps<T extends string> =
  T extends `${string}{${infer Name}}${infer Rest}` ? Name | Gaps<Rest> : never;

export function say<const T extends string>(
  text: T,
  values: Record<Gaps<T>, string | number>,
): string {
  return text.replace(/\{(\w+)\}/g, (_, name: string) =>
    String((values as Record<string, string | number>)[name]),
  );
}
