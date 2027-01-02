import * as path from "path";
import * as ts from "typescript";
import { generateSharedUtils, sharedUtilsModule } from "../src/main";
import { getTsPoetOpts, optionsFromParameter } from "../src/options";

/** Type checks a generated file, together with the shared helpers that it imports. */
export function compileErrors(source: string, parameter: string): string[] {
  const options = optionsFromParameter(parameter);
  const helpersPath = `${sharedUtilsModule}.ts`;
  const helpers = generateSharedUtils(options).toString({ ...getTsPoetOpts(options, "", ""), path: helpersPath });
  const sources = new Map([
    [path.resolve("generated.ts"), source],
    [path.resolve(helpersPath), helpers],
  ]);

  const compilerOptions: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.CommonJS,
    moduleResolution: ts.ModuleResolutionKind.Node10,
    types: [],
  };
  const host = ts.createCompilerHost(compilerOptions);
  const { getSourceFile, fileExists, readFile } = host;
  host.getSourceFile = (name, languageVersion) => {
    const content = sources.get(path.resolve(name));
    return content === undefined
      ? getSourceFile(name, languageVersion)
      : ts.createSourceFile(name, content, languageVersion);
  };
  host.fileExists = (name) => sources.has(path.resolve(name)) || fileExists(name);
  host.readFile = (name) => sources.get(path.resolve(name)) ?? readFile(name);

  const program = ts.createProgram(["generated.ts"], compilerOptions, host);
  return ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
}
