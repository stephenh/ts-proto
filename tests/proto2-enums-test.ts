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

function generate(
  parameter = "",
  values = [1, 2],
  syntax = "proto2",
  label = FieldDescriptorProto_Label.LABEL_OPTIONAL,
  defaultValue = "",
) {
  const file = FileDescriptorProto.fromPartial({
    name: "account.proto",
    package: "account",
    syntax,
    enumType: [{ name: "AccountType", value: values.map((number) => ({ name: `VALUE_${number}`, number })) }],
    messageType: [
      {
        name: "Account",
        field: [
          {
            name: "type",
            jsonName: "type",
            defaultValue,
            number: 1,
            type: FieldDescriptorProto_Type.TYPE_ENUM,
            typeName: ".account.AccountType",
            label,
          },
        ],
      },
    ],
  });
  // An unset oneofIndex is distinct from the descriptor's numeric default.
  delete (file.messageType[0].field[0] as { oneofIndex?: number }).oneofIndex;
  const options = optionsFromParameter(parameter);
  const request = CodeGeneratorRequest.fromPartial({ protoFile: [file], fileToGenerate: [file.name] });
  const ctx = {
    options,
    typeMap: createTypeMap(request, options),
    utils: makeUtils(options),
    currentFile: createFileContext(file),
  };
  const [path, code] = generateFile(ctx, file);
  const source = code.toString({ ...getTsPoetOpts(options, "", "", file.name), path });
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
  });
  const exports: any = {};
  new Function("require", "exports", outputText)(require, exports);
  return exports.Account;
}

describe("proto2 enums without a zero member", () => {
  it.each(["", "stringEnums=true", "disableProto2Optionals=true", "useNullAsOptional=true"])(
    "encodes the first enum member (%s)",
    (parameter) => {
      const Account = generate(parameter);
      const type = parameter.includes("stringEnums=true") ? "VALUE_1" : 1;
      const message = Account.create({ type });
      expect(Array.from(Account.encode(message).finish())).toEqual([8, 1]);
      expect(Account.decode(Uint8Array.from([8, 1])).type).toBe(type);
    },
  );

  it.each(["noDefaultsForOptionals=true", "stringEnums=true,noDefaultsForOptionals=true"])(
    "preserves explicit optional handling (%s)",
    (parameter) => {
      const Account = generate(parameter);
      const type = parameter.startsWith("stringEnums=true") ? "VALUE_1" : 1;
      expect(Array.from(Account.encode(Account.create({ type })).finish())).toEqual([8, 1]);
      expect(Array.from(Account.encode(Account.create()).finish())).toEqual([]);
    },
  );

  it("encodes a declared nonzero enum default", () => {
    const Account = generate("", [1, 2], "proto2", FieldDescriptorProto_Label.LABEL_OPTIONAL, "VALUE_2");
    expect(Array.from(Account.encode(Account.create({ type: 2 })).finish())).toEqual([8, 2]);
  });

  it("keeps required zero-valued fields on the wire", () => {
    const Account = generate("", [0, 1], "proto2", FieldDescriptorProto_Label.LABEL_REQUIRED);
    expect(Array.from(Account.encode(Account.create({ type: 0 })).finish())).toEqual([8, 0]);
  });

  it("recognizes a zero member even when it is not first", () => {
    const Account = generate("", [1, 0, 2]);
    expect(Array.from(Account.encode(Account.create({ type: 0 })).finish())).toEqual([]);
    expect(Array.from(Account.encode(Account.create({ type: 1 })).finish())).toEqual([8, 1]);
  });

  it("keeps an absent optional enum absent", () => {
    const Account = generate();
    expect(Array.from(Account.encode({ type: undefined }).finish())).toEqual([]);
    expect(Account.decode(new Uint8Array()).type).toBe(1);
  });

  it("keeps a null optional enum absent", () => {
    const Account = generate("useNullAsOptional=true");
    expect(Array.from(Account.encode({ type: null }).finish())).toEqual([]);
  });

  it("preserves JSON serialization and initialization defaults", () => {
    const Account = generate();
    expect(Account.create().type).toBe(1);
    expect(Account.fromJSON({}).type).toBe(1);
    expect(Account.toJSON({ type: 1 })).toEqual({});
    expect(Account.toJSON({ type: 2 })).toEqual({ type: "VALUE_2" });
  });

  it("continues to encode other enum members", () => {
    const Account = generate();
    expect(Array.from(Account.encode(Account.create({ type: 2 })).finish())).toEqual([8, 2]);
  });

  it.each(["proto2", "proto3"])("keeps zero-valued defaults omitted for %s enums", (syntax) => {
    const Account = generate("", [0, 1], syntax);
    expect(Array.from(Account.encode(Account.create({ type: 0 })).finish())).toEqual([]);
    expect(Array.from(Account.encode(Account.create({ type: 1 })).finish())).toEqual([8, 1]);
  });
});
