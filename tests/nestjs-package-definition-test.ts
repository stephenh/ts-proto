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

describe("nestJs package definition", () => {
  it("includes every service of the file", () => {
    const source = generate(makeFile("foo.bar", ["PingService", "PongService"]), "nestJs=true,outputServices=grpc-js");
    expect(source).toContain(`export const FOO_BAR_PACKAGE_NAME = "foo.bar";`);
    expect(source).toContain(
      [
        "export const FOO_BAR_PACKAGE_DEFINITION = {",
        `  "foo.bar.PingService": PingServiceService,`,
        `  "foo.bar.PongService": PongServiceService,`,
        "};",
      ].join("\n"),
    );
  });

  it("uses the bare service name without a package", () => {
    const source = generate(makeFile("", ["PingService"]), "nestJs=true,outputServices=grpc-js");
    expect(source).toContain(`export const PACKAGE_NAME = "";`);
    expect(source).toContain(`export const PACKAGE_DEFINITION = { "PingService": PingServiceService };`);
    expect(source).not.toContain("_PACKAGE_");
  });

  it.each([
    ["nestJs=true", ["PingService"]],
    ["outputServices=grpc-js", ["PingService"]],
    ["nestJs=true,outputServices=grpc-js,exportCommonSymbols=false", ["PingService"]],
    ["nestJs=true,outputServices=grpc-js", []],
  ])("is not generated with %s and services %j", (parameter, serviceNames) => {
    expect(generate(makeFile("foo", serviceNames), parameter)).not.toContain("PACKAGE_DEFINITION");
  });
});

function makeFile(pkg: string, serviceNames: string[]): FileDescriptorProto {
  const typeName = pkg ? `.${pkg}.Ping` : ".Ping";
  return FileDescriptorProto.fromPartial({
    name: "ping.proto",
    package: pkg,
    syntax: "proto3",
    messageType: [
      {
        name: "Ping",
        field: [
          {
            name: "id",
            jsonName: "id",
            number: 1,
            type: FieldDescriptorProto_Type.TYPE_INT32,
            label: FieldDescriptorProto_Label.LABEL_OPTIONAL,
          },
        ],
      },
    ],
    service: serviceNames.map((name) => ({
      name,
      method: [{ name: "Ping", inputType: typeName, outputType: typeName }],
    })),
  });
}

function generate(file: FileDescriptorProto, parameter: string): string {
  const options = optionsFromParameter(parameter);
  const request = CodeGeneratorRequest.fromPartial({ protoFile: [file], fileToGenerate: [file.name] });
  const typeMap = createTypeMap(request, options);
  const ctx = { typeMap, options, utils: makeUtils(options), currentFile: createFileContext(file) };
  const [path, code] = generateFile(ctx, file);
  return code.toString({ ...getTsPoetOpts(options, "", "", file.name), path });
}
