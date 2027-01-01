import * as protobuf from "protobufjs";
import * as ts from "typescript";
import {
  CodeGeneratorRequest,
  FieldDescriptorProto_Label,
  FieldDescriptorProto_Type,
  FileDescriptorProto,
} from "ts-proto-descriptors";
import { createFileContext } from "../src/context";
import { generateFile, makeUtils } from "../src/main";
import { getTsPoetOpts, optionsFromParameter } from "../src/options";
import { createTypeMap } from "../src/types";

const fieldMaskProto = FileDescriptorProto.fromPartial({
  name: "google/protobuf/field_mask.proto",
  package: "google.protobuf",
  syntax: "proto3",
  messageType: [
    {
      name: "FieldMask",
      field: [
        {
          name: "paths",
          jsonName: "paths",
          number: 1,
          type: FieldDescriptorProto_Type.TYPE_STRING,
          label: FieldDescriptorProto_Label.LABEL_REPEATED,
        },
      ],
    },
  ],
});

const consumerProto = FileDescriptorProto.fromPartial({
  name: "test.proto",
  package: "test",
  syntax: "proto3",
  dependency: ["google/protobuf/field_mask.proto"],
  messageType: [
    {
      name: "UpdateRequest",
      field: [
        {
          name: "update_mask",
          jsonName: "updateMask",
          number: 1,
          type: FieldDescriptorProto_Type.TYPE_MESSAGE,
          typeName: ".google.protobuf.FieldMask",
          label: FieldDescriptorProto_Label.LABEL_OPTIONAL,
        },
        {
          name: "nested",
          jsonName: "nested",
          number: 2,
          type: FieldDescriptorProto_Type.TYPE_MESSAGE,
          typeName: ".test.UpdateRequest.Nested",
          label: FieldDescriptorProto_Label.LABEL_OPTIONAL,
        },
      ],
      nestedType: [
        {
          name: "Nested",
          field: [
            {
              name: "mask",
              jsonName: "mask",
              number: 1,
              type: FieldDescriptorProto_Type.TYPE_MESSAGE,
              typeName: ".google.protobuf.FieldMask",
              label: FieldDescriptorProto_Label.LABEL_OPTIONAL,
            },
          ],
        },
      ],
    },
  ],
});

function generate(file: FileDescriptorProto, parameter?: string): string {
  const options = optionsFromParameter(parameter);
  const request = CodeGeneratorRequest.fromPartial({
    protoFile: [fieldMaskProto, consumerProto],
    fileToGenerate: [file.name],
  });
  const typeMap = createTypeMap(request, options);
  const ctx = { typeMap, options, utils: makeUtils(options), currentFile: createFileContext(file) };
  const [path, code] = generateFile(ctx, file);
  return code.toString({ ...getTsPoetOpts(options, "", "", file.name), path });
}

function compileErrors(files: Record<string, string>): string[] {
  const path = require("path") as typeof import("path");
  const resolvedFiles = Object.fromEntries(Object.entries(files).map(([k, v]) => [path.resolve(k), v]));
  const compilerOptions: ts.CompilerOptions = {
    strict: true,
    noUnusedLocals: true,
    noUnusedParameters: true,
    noEmit: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.CommonJS,
    moduleResolution: ts.ModuleResolutionKind.Node10,
  };
  const host = ts.createCompilerHost(compilerOptions);
  const { getSourceFile, fileExists, readFile, directoryExists } = host;
  host.directoryExists = (dir) =>
    Object.keys(resolvedFiles).some((f) => f.startsWith(path.resolve(dir) + path.sep)) ||
    (directoryExists ? directoryExists(dir) : false);
  host.getSourceFile = (name, languageVersion) => {
    const resolved = path.resolve(name);
    return resolved in resolvedFiles
      ? ts.createSourceFile(name, resolvedFiles[resolved], languageVersion)
      : getSourceFile(name, languageVersion);
  };
  host.fileExists = (name) => path.resolve(name) in resolvedFiles || fileExists(name);
  host.readFile = (name) => {
    const resolved = path.resolve(name);
    return resolved in resolvedFiles ? resolvedFiles[resolved] : readFile(name);
  };

  const program = ts.createProgram(Object.keys(resolvedFiles), compilerOptions, host);
  return ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
}

describe("nestJs FieldMask wrapper registration", () => {
  it("registers protobufjs wrapper for google.protobuf.FieldMask in consumer file", () => {
    const source = generate(consumerProto, "nestJs=true");
    expect(source).toContain('wrappers[".google.protobuf.FieldMask"] = {');
    expect(source).toContain("fromObject: FieldMask.wrap");
    expect(source).toContain("toObject: FieldMask.unwrap");
    expect(source).toContain("updateMask?: string[] | undefined;");
  });

  it("registers protobufjs wrapper in google/protobuf/field_mask.ts", () => {
    const fieldMaskSource = generate(fieldMaskProto, "nestJs=true");
    const consumerSource = generate(consumerProto, "nestJs=true");
    expect(fieldMaskSource).toContain('wrappers[".google.protobuf.FieldMask"] = {');
    expect(
      compileErrors({
        "google/protobuf/field_mask.ts": fieldMaskSource,
        "test.ts": consumerSource,
      }),
    ).toEqual([]);
  });

  it("uses protobufjs.wrappers when esModuleInterop=true", () => {
    const source = generate(consumerProto, "nestJs=true,esModuleInterop=true");
    expect(source).toContain('protobufjs.wrappers[".google.protobuf.FieldMask"] = {');
  });

  it("uses shallow FieldMask.wrap/unwrap even with nestJsStructEncodeWrappers=true", () => {
    const source = generate(consumerProto, "nestJs=true,outputEncodeMethods=true,nestJsStructEncodeWrappers=true");
    expect(source).toContain('wrappers[".google.protobuf.FieldMask"] = {');
    expect(source).toContain("fromObject: FieldMask.wrap");
    expect(source).toContain("toObject: FieldMask.unwrap");
  });

  it("does not register protobufjs wrapper when nestJs is disabled", () => {
    const source = generate(consumerProto);
    expect(source).not.toContain('wrappers[".google.protobuf.FieldMask"]');
  });

  it("round-trips string[] through protobufjs using the registered wrapper", () => {
    protobuf.wrappers[".google.protobuf.FieldMask"] = {
      fromObject(paths: string[]) {
        return { paths };
      },
      toObject(message: { paths: string[] }) {
        return message.paths;
      },
    } as any;

    try {
      const root = protobuf.Root.fromJSON({
        nested: {
          google: {
            nested: {
              protobuf: {
                nested: {
                  FieldMask: { fields: { paths: { rule: "repeated", type: "string", id: 1 } } },
                },
              },
            },
          },
          UpdateRequest: {
            fields: {
              updateMask: { type: "google.protobuf.FieldMask", id: 1 },
            },
          },
        },
      });
      const UpdateRequest = root.lookupType("UpdateRequest");
      const msg = UpdateRequest.fromObject({ updateMask: ["a", "b.c"] });
      const encoded = UpdateRequest.encode(msg).finish();
      const decoded = UpdateRequest.decode(encoded);
      expect(UpdateRequest.toObject(decoded)).toEqual({ updateMask: ["a", "b.c"] });
    } finally {
      delete protobuf.wrappers[".google.protobuf.FieldMask"];
    }
  });
});
