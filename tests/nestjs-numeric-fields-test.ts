import * as protobuf from "protobufjs";
import * as ts from "typescript";
import {
  CodeGeneratorRequest,
  FieldDescriptorProto,
  FieldDescriptorProto_Label,
  FieldDescriptorProto_Type,
  FileDescriptorProto,
} from "ts-proto-descriptors";
import { createFileContext } from "../src/context";
import { generateFile, makeUtils } from "../src/main";
import { getTsPoetOpts, optionsFromParameter } from "../src/options";
import { createTypeMap } from "../src/types";

function stripUnsetOneofIndex(proto: FileDescriptorProto, oneofFieldNames: Set<string>): FileDescriptorProto {
  for (const msg of proto.messageType) {
    for (const field of msg.field) {
      if (!oneofFieldNames.has(field.name)) {
        delete (field as Partial<FieldDescriptorProto>).oneofIndex;
      }
    }
  }
  return proto;
}

const file = stripUnsetOneofIndex(
  FileDescriptorProto.fromPartial({
    name: "test.proto",
    package: "test",
    syntax: "proto3",
    messageType: [
      {
        name: "TestUnaryRequest",
        oneofDecl: [{ name: "payload_1_choice" }],
        field: [
          {
            name: "message_test_30_100",
            jsonName: "messageTest30100",
            number: 1,
            type: FieldDescriptorProto_Type.TYPE_STRING,
            label: FieldDescriptorProto_Label.LABEL_OPTIONAL,
          },
          {
            name: "message_test",
            jsonName: "messageTest",
            number: 2,
            type: FieldDescriptorProto_Type.TYPE_STRING,
            label: FieldDescriptorProto_Label.LABEL_OPTIONAL,
          },
          {
            name: "choice_1_value",
            jsonName: "choice1Value",
            number: 3,
            type: FieldDescriptorProto_Type.TYPE_STRING,
            label: FieldDescriptorProto_Label.LABEL_OPTIONAL,
            oneofIndex: 0,
          },
        ],
      },
      {
        name: "Msg_1",
        field: [
          {
            name: "field_2_name",
            jsonName: "field2Name",
            number: 1,
            type: FieldDescriptorProto_Type.TYPE_STRING,
            label: FieldDescriptorProto_Label.LABEL_OPTIONAL,
          },
        ],
      },
    ],
  }),
  new Set(["choice_1_value"]),
);

function generate(parameter?: string): string {
  const options = optionsFromParameter(parameter);
  const request = CodeGeneratorRequest.fromPartial({ protoFile: [file], fileToGenerate: [file.name] });
  const typeMap = createTypeMap(request, options);
  const ctx = { typeMap, options, utils: makeUtils(options), currentFile: createFileContext(file) };
  const [path, code] = generateFile(ctx, file);
  return code.toString({ ...getTsPoetOpts(options, "", "", file.name), path });
}

function compileErrors(source: string): string[] {
  const fileName = "test.ts";
  const compilerOptions: ts.CompilerOptions = {
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.CommonJS,
    moduleResolution: ts.ModuleResolutionKind.Node10,
  };
  const host = ts.createCompilerHost(compilerOptions);
  const { getSourceFile, fileExists, readFile } = host;
  host.getSourceFile = (name, languageVersion) =>
    name === fileName ? ts.createSourceFile(name, source, languageVersion) : getSourceFile(name, languageVersion);
  host.fileExists = (name) => name === fileName || fileExists(name);
  host.readFile = (name) => (name === fileName ? source : readFile(name));

  const program = ts.createProgram([fileName], compilerOptions, host);
  return ts.getPreEmitDiagnostics(program).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
}

describe("nestJs numeric segment field names", () => {
  it("preserves underscores before numeric segments in generated fields for nestJs=true", () => {
    const source = generate("nestJs=true");
    expect(source).toContain("messageTest_30_100: string;");
    expect(source).toContain("messageTest: string;");
    expect(source).toContain("choice_1Value?: string | undefined;");
    expect(source).not.toContain("messageTest30100");
    // Message type names remain unaffected
    expect(source).toContain("export interface Msg1 {");
    expect(source).toContain("field_2Name: string;");
  });

  it("matches protobufjs/proto-loader runtime field names", () => {
    const parsed = protobuf.parse(`
      syntax = "proto3";
      package test;
      message TestUnaryRequest {
        string message_test_30_100 = 1;
        string message_test = 2;
        oneof payload_1_choice {
          string choice_1_value = 3;
        }
      }
    `);
    const msgType = parsed.root.lookupType("test.TestUnaryRequest");
    const protoLoaderFields = Object.keys(msgType.fields);
    expect(protoLoaderFields).toEqual(["messageTest_30_100", "messageTest", "choice_1Value"]);

    const source = generate("nestJs=true");
    for (const fieldName of protoLoaderFields) {
      expect(source).toContain(fieldName);
    }
  });

  it("preserves underscores in oneof unions when nestJs=true,oneof=unions", () => {
    const source = generate("nestJs=true,oneof=unions");
    expect(source).toContain('payload_1Choice: { $case: "choice_1Value"; choice_1Value: string } | undefined;');
  });

  it("keeps consistent encode/decode field names when nestJs=true,outputEncodeMethods=true", () => {
    const source = generate("nestJs=true,outputEncodeMethods=true");
    expect(source).toContain("messageTest_30_100: string;");
    expect(source).toContain("message.messageTest_30_100");
    expect(source).not.toContain("messageTest30100");
    expect(compileErrors(source)).toEqual([]);
  });

  it("leaves non-nestJs field names unchanged", () => {
    const source = generate(undefined);
    expect(source).toContain("messageTest30100: string;");
    expect(source).toContain("messageTest: string;");
    expect(source).toContain("choice1Value?: string | undefined;");
    expect(source).not.toContain("messageTest_30_100");
  });
});
