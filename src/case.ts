import { camelCase as camelCaseAnything } from "case-anything";

import { Options } from "./options";

/** Converts `key` to TS/JS camel-case idiom, unless overridden not to. */
export function maybeSnakeToCamel(
  key: string,
  options: Pick<Options, "snakeToCamel"> & Partial<Pick<Options, "nestJs">>,
): string {
  if (options.snakeToCamel.includes("keys") && key.includes("_")) {
    return snakeToCamel(key, Boolean(options.nestJs?.length));
  } else {
    return key;
  }
}

export function snakeToCamel(s: string, preserveNumericUnderscores: boolean = false): string {
  const hasLowerCase = !!s.match(/[a-z]/);
  return s
    .split("_")
    .map((word, i) => {
      // If the word is already mixed case, leave the existing case as-is
      word = hasLowerCase ? word : word.toLowerCase();
      if (i === 0) {
        return word;
      }
      if (preserveNumericUnderscores && /^[0-9]/.test(word)) {
        return "_" + word;
      }
      return capitalize(word);
    })
    .join("");
}

export function camelToSnake(s: string): string {
  return (
    s
      // any number or little-char -> big char
      .replace(/[a-z0-9]([A-Z])/g, (m) => m[0] + "_" + m[1])
      // any multiple big char -> next word
      .replace(/[A-Z]([A-Z][a-z])/g, (m) => m[0] + "_" + m.substring(1))
      .toUpperCase()
  );
}

export function capitalize(s: string): string {
  return s.substring(0, 1).toUpperCase() + s.substring(1);
}

export function uncapitalize(s: string): string {
  return s.substring(0, 1).toLowerCase() + s.substring(1);
}

/* This function uses the exact same semantics found inside the grpc
 * nodejs library. Camel case splitting must be done by word i.e
 * GetAPIValue must become getApiValue (notice the API becomes Api).
 * This needs to be followed otherwise it will not succeed in the grpc nodejs module.
 */
export function camelCaseGrpc(s: string): string {
  return camelCaseAnything(s);
}
