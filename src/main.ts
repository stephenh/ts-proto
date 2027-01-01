import { code, Code, conditionalOutput, def, imp, joinCode } from "ts-poet";
import { ConditionalOutput } from "ts-poet/build/ConditionalOutput";
import {
  DescriptorProto,
  FieldDescriptorProto,
  FieldDescriptorProto_Label,
  FieldDescriptorProto_Type,
  FieldOptions_JSType,
  FileDescriptorProto,
} from "ts-proto-descriptors";
import { camelToSnake, capitalize, maybeSnakeToCamel, snakeToCamel } from "./case";
import { Context } from "./context";
import { unwrapWrapper, zeroValue } from "./encode";
import { generateEnum } from "./enums";
import { generateDecodeTransform, generateEncodeTransform } from "./generate-async-iterable";
import { generateGenericServiceDefinition } from "./generate-generic-service-definition";
import { generateGrpcJsService } from "./generate-grpc-js";
import {
  addGrpcWebMisc,
  generateGrpcClientImpl,
  generateGrpcMethodDesc,
  generateGrpcServiceDesc,
} from "./generate-grpc-web";
import {
  generateNestjsGrpcServiceMethodsDecorator,
  generateNestjsPackageDefinition,
  generateNestjsServiceClient,
  generateNestjsServiceController,
  nestjsPackageConstName,
} from "./generate-nestjs";
import { generateNiceGrpcService } from "./generate-nice-grpc";
import {
  generateDataLoaderOptionsType,
  generateDataLoadersType,
  generateRpcType,
  generateService,
  generateServiceClientImpl,
} from "./generate-services";
import {
  generateUnwrapDeep,
  generateUnwrapShallow,
  generateWrapDeep,
  generateWrapShallow,
  isWrapperType,
} from "./generate-struct-wrappers";
import {
  addTypeToMessages,
  AnyTypeOption,
  DateOption,
  DurationOption,
  EnvOption,
  JsonTimestampOption,
  LongOption,
  OneofOption,
  Options,
  ServiceOption,
} from "./options";
import { generateSchema } from "./schema";
import SourceInfo, { Fields } from "./sourceInfo";
import {
  basicLongWireType,
  basicTypeName,
  basicWireType,
  defaultValue,
  detectMapType,
  getEnumMethod,
  getFieldOptionsJsType,
  getMessageMethod,
  isAnyValueType,
  isAnyValueTypeName,
  isBytes,
  isBytesValueType,
  isEnum,
  isEnumWithNoZeroValue,
  isFieldMaskType,
  isFieldMaskTypeName,
  isFloatingPoint,
  isJsTypeFieldOption,
  isListValueType,
  isListValueTypeName,
  isLong,
  isLongValueType,
  isMapType,
  isMessage,
  isNullValueType,
  isObjectId,
  isOptionalProperty,
  isPrimitive,
  isRepeated,
  isScalar,
  isScalarWrapper,
  isStructType,
  isStructTypeName,
  isStructWrapper,
  isTimestamp,
  isUnsignedLong,
  isValueType,
  isWholeNumber,
  isWithinOneOf,
  isWithinOneOfThatShouldBeUnion,
  notDefaultCheck,
  packedField,
  packedType,
  shouldDedupeLongMapKeys,
  shouldGenerateJSMapType,
  toReaderCall,
  toTypeName,
  valueTypeName,
} from "./types";
import {
  assertInstanceOf,
  FormattedMethodDescriptor,
  getFieldJsonName,
  getFieldName,
  getPropertyAccessor,
  impFile,
  impProto,
  impProtoMethod,
  localMessageMethod,
  maybeAddComment,
  maybePrefixPackage,
  messageFunctionName,
  messageMethodHead,
  nullOrUndefined,
  oneofValueName,
  safeAccessor,
  withAndMaybeCheckIsNotNull,
  withOrMaybeCheckIsNull,
  wrapTypeName,
} from "./utils";
import { visit, visitServices } from "./visit";

export function generateFile(ctx: Context, fileDesc: FileDescriptorProto): [string, Code] {
  const { options, utils } = ctx;

  if (options.useOptionals === false) {
    console.warn(
      "ts-proto: Passing useOptionals as a boolean option is deprecated and will be removed in a future version. Please pass the string 'none' instead of false.",
    );
    options.useOptionals = "none";
  } else if (options.useOptionals === true) {
    console.warn(
      "ts-proto: Passing useOptionals as a boolean option is deprecated and will be removed in a future version. Please pass the string 'messages' instead of true.",
    );
    options.useOptionals = "messages";
  }

  // Google's protofiles are organized like Java, where package == the folder the file
  // is in, and file == a specific service within the package. I.e. you can have multiple
  // company/foo.proto and company/bar.proto files, where package would be 'company'.
  //
  // We'll match that structure by setting up the module path as:
  //
  // company/foo.proto --> company/foo.ts
  // company/bar.proto --> company/bar.ts
  //
  // We'll also assume that the fileDesc.name is already the `company/foo.proto` path, with
  // the package already implicitly in it, so we won't re-append/strip/etc. it out/back in.
  const suffix = `${options.fileSuffix}.ts`;
  const moduleName = fileDesc.name.replace(".proto", suffix);
  const chunks: Code[] = [];

  // Indicate this file's source protobuf package for reflective use with google.protobuf.Any
  if (options.exportCommonSymbols) {
    chunks.push(code`export const protobufPackage = '${fileDesc.package}';`);
    // The source .proto path, e.g. for NestJS's `protoPath` or @grpc/proto-loader
    chunks.push(code`export const protobufFileName = '${fileDesc.name}';`);
  }

  // Syntax, unlike most fields, is not repeated and thus does not use an index
  const sourceInfo = SourceInfo.fromDescriptor(fileDesc);
  const headerComment = sourceInfo.lookup(Fields.file.syntax, undefined);
  maybeAddComment(options, headerComment, chunks, fileDesc.options?.deprecated);

  // Apply formatting to methods here, so they propagate globally
  for (let svc of fileDesc.service) {
    for (let i = 0; i < svc.method.length; i++) {
      svc.method[i] = new FormattedMethodDescriptor(svc.method[i], options);
    }
  }

  // first make all the type declarations
  visit(
    fileDesc,
    sourceInfo,
    (fullName, message, sInfo, fullProtoTypeName) => {
      chunks.push(
        generateInterfaceDeclaration(ctx, fullName, message, sInfo, maybePrefixPackage(fileDesc, fullProtoTypeName)),
      );
    },
    options,
    (fullName, enumDesc, sInfo, fullProtoTypeName) => {
      chunks.push(generateEnum(ctx, fullName, enumDesc, sInfo, maybePrefixPackage(fileDesc, fullProtoTypeName)));
    },
  );

  // If nestJs=true export [package]_PACKAGE_NAME and [service]_SERVICE_NAME const
  if (options.nestJs.length > 0) {
    if (options.exportCommonSymbols) {
      chunks.push(code`export const ${nestjsPackageConstName(fileDesc, "PACKAGE_NAME")} = '${fileDesc.package}';`);
    }
    if (
      options.useDate === DateOption.DATE &&
      (fileDesc.messageType.find(hasTimestampField) || servicesHaveField(ctx, fileDesc, isTimestamp))
    ) {
      chunks.push(makeProtobufTimestampWrapper(options));
    }
  }

  // We add `nestJs` here because enough though it doesn't use our encode/decode methods
  // for most/vanilla messages, we do generate static wrap/unwrap methods for the special
  // Struct/Value/wrapper types and use the `wrappers[...]` to have NestJS know about them.
  if (
    options.outputEncodeMethods ||
    options.outputJsonMethods ||
    options.outputTypeAnnotations ||
    options.outputTypeRegistry ||
    options.nestJs.length > 0
  ) {
    // then add the encoder/decoder/base instance
    visit(
      fileDesc,
      sourceInfo,
      (fullName, message, _sInfo, fullProtoTypeName) => {
        const fullTypeName = maybePrefixPackage(fileDesc, fullProtoTypeName);
        const outputWrapAndUnwrap = isWrapperType(fullTypeName);

        // Only decode, fromPartial, and wrap use the createBase method. The deep `Value.wrap`
        // generated for NestJS builds its result without it.
        if (
          (options.outputEncodeMethods &&
            options.outputEncodeMethods !== "encode-no-creation" &&
            options.outputEncodeMethods !== "encode-only" &&
            (options.outputDecodeIncludeTypes === "" ||
              new RegExp(options.outputDecodeIncludeTypes).test(fullTypeName))) ||
          options.outputPartialMethods ||
          (outputWrapAndUnwrap && !(usesDeepWrappersOnly(options) && isAnyValueTypeName(fullTypeName)))
        ) {
          chunks.push(generateBaseInstanceFactory(ctx, fullName, message, fullTypeName));
        }

        const staticMembers: Code[] = [];

        const hasTypeMember = options.outputTypeAnnotations || options.outputTypeRegistry;
        if (hasTypeMember && !options.outputStandaloneFunctions) {
          staticMembers.push(code`$type: '${fullTypeName}' as const`);
        }

        if (options.outputExtensions) {
          for (const extension of message.extension) {
            const { name, type, extensionInfo } = generateExtension(ctx, message, extension);

            if (options.outputStandaloneFunctions) {
              staticMembers.push(
                code`export const ${def(messageFunctionName(fullName, name))}: ${ctx.utils.Extension}<${type}> = ${extensionInfo};`,
              );
            } else {
              staticMembers.push(code`${name}: <${ctx.utils.Extension}<${type}>> ${extensionInfo}`);
            }
          }
        }

        if (options.outputEncodeMethods) {
          if (
            options.outputEncodeMethods === true ||
            options.outputEncodeMethods === "encode-only" ||
            options.outputEncodeMethods === "encode-no-creation"
          ) {
            if (
              options.outputEncodeIncludeTypes === "" ||
              new RegExp(options.outputEncodeIncludeTypes).test(fullTypeName)
            ) {
              staticMembers.push(generateEncode(ctx, fullName, message));
              if (options.useEncodedNestedMessages) {
                staticMembers.push(generateEncodeBytes(ctx, fullName));
              }

              if (options.outputExtensions && options.unknownFields && message.extensionRange.length) {
                staticMembers.push(generateSetExtension(ctx, fullName));
              }
            } else if (options.outputEncodeMethods === true) {
              staticMembers.push(generateEmptyEncode(ctx, fullName));
            }
          }

          if (options.outputEncodeMethods === true || options.outputEncodeMethods === "decode-only") {
            if (
              options.outputDecodeIncludeTypes === "" ||
              new RegExp(options.outputDecodeIncludeTypes).test(fullTypeName)
            ) {
              staticMembers.push(generateDecode(ctx, fullName, message));

              if (options.outputExtensions && options.unknownFields && message.extensionRange.length) {
                staticMembers.push(generateGetExtension(ctx, fullName));
              }
            } else if (options.outputEncodeMethods === true) {
              staticMembers.push(generateEmptyDecode(ctx, fullName));
            }
          }
        }

        if (options.useAsyncIterable) {
          staticMembers.push(generateEncodeTransform(ctx, fullName));
          staticMembers.push(generateDecodeTransform(ctx, fullName));
        }
        if (options.outputJsonMethods) {
          if (options.outputJsonMethods === true || options.outputJsonMethods === "from-only") {
            staticMembers.push(generateFromJson(ctx, fullName, fullTypeName, message));
          }
          if (options.outputJsonMethods === true || options.outputJsonMethods === "to-only") {
            staticMembers.push(generateToJson(ctx, fullName, fullTypeName, message));
          }
        }
        if (options.outputPartialMethods) {
          staticMembers.push(generateFromPartial(ctx, fullName, message));
        }

        const structFieldNames = {
          nullValue: getFieldName({ name: "null_value", jsonName: snakeToCamel("null_value") }, ctx.options),
          numberValue: getFieldName({ name: "number_value", jsonName: snakeToCamel("number_value") }, ctx.options),
          stringValue: getFieldName({ name: "string_value", jsonName: snakeToCamel("string_value") }, ctx.options),
          boolValue: getFieldName({ name: "bool_value", jsonName: snakeToCamel("bool_value") }, ctx.options),
          structValue: getFieldName({ name: "struct_value", jsonName: snakeToCamel("struct_value") }, ctx.options),
          listValue: getFieldName({ name: "list_value", jsonName: snakeToCamel("list_value") }, ctx.options),
        };
        if (options.nestJs.length > 0) {
          // NestJS/protobufjs needs the deep wrappers, but ts-proto's own encode/decode methods need the
          // shallow ones, so when both exist the deep ones are generated as `wrapDeep`/`unwrapDeep`.
          const deepSuffix = hasShallowAndDeepWrappers(options) ? "Deep" : "";
          if (deepSuffix) {
            staticMembers.push(...generateWrapShallow(ctx, fullTypeName, structFieldNames));
            staticMembers.push(...generateUnwrapShallow(ctx, fullTypeName, structFieldNames));
          }
          staticMembers.push(...generateWrapDeep(ctx, fullTypeName, structFieldNames, deepSuffix));
          staticMembers.push(...generateUnwrapDeep(ctx, fullTypeName, structFieldNames, deepSuffix));
        } else {
          staticMembers.push(...generateWrapShallow(ctx, fullTypeName, structFieldNames));
          staticMembers.push(...generateUnwrapShallow(ctx, fullTypeName, structFieldNames));
        }

        if (options.outputStandaloneFunctions) {
          chunks.push(...staticMembers);
        } else if (staticMembers.length > 0) {
          const messageFnsTypeParameters = [fullName, hasTypeMember && `'${fullTypeName}'`]
            .filter((p) => !!p)
            .join(", ");

          const interfaces: Code[] = [];
          if (utils.MessageFns) {
            interfaces.push(code`${utils.MessageFns}<${messageFnsTypeParameters}>`);
          }
          if (
            options.outputEncodeMethods &&
            options.outputExtensions &&
            options.unknownFields &&
            message.extensionRange.length
          ) {
            interfaces.push(code`${utils.ExtensionFns}<${fullName}>`);
          }
          if (isStructTypeName(fullTypeName)) {
            interfaces.push(code`${utils.StructWrapperFns}`);
          } else if (isAnyValueTypeName(fullTypeName)) {
            interfaces.push(code`${utils.AnyValueWrapperFns}`);
          } else if (isListValueTypeName(fullTypeName)) {
            interfaces.push(code`${utils.ListValueWrapperFns}`);
          } else if (isFieldMaskTypeName(fullTypeName)) {
            interfaces.push(code`${utils.FieldMaskWrapperFns}`);
          }
          if (options.outputExtensions) {
            for (const extension of message.extension) {
              const name = maybeSnakeToCamel(extension.name, ctx.options);
              const type = toTypeName(ctx, message, extension);
              interfaces.push(code`${utils.ExtensionHolder}<"${name}", ${type}>`);
            }
          }

          chunks.push(code`
            export const ${def(fullName)}: ${joinCode(interfaces, { on: " & " })} = {
              ${joinCode(staticMembers, { on: ",\n\n" })}
            };
          `);
        }

        if (options.outputTypeRegistry) {
          const messageTypeRegistry = impFile(options, "messageTypeRegistry@./typeRegistry");
          chunks.push(code`
            ${messageTypeRegistry}.set(${fullName}.$type, ${fullName});
          `);
        }
      },
      options,
    );
  }

  if (options.outputExtensions) {
    for (const extension of fileDesc.extension) {
      const { name, type, extensionInfo } = generateExtension(ctx, undefined, extension);

      chunks.push(code`export const ${name}: ${ctx.utils.Extension}<${type}> = ${extensionInfo};`);
    }
  }

  if (options.nestJs.length > 0) {
    if (fileDesc.messageType.find(hasStructTypeField) || servicesHaveField(ctx, fileDesc, isStructType)) {
      chunks.push(makeProtobufStructWrapper(options));
    }
  }

  let hasServerStreamingMethods = false;
  let hasStreamingMethods = false;

  visitServices(fileDesc, sourceInfo, (serviceDesc, sInfo) => {
    if (options.nestJs.length > 0) {
      // NestJS is sufficiently different that we special case the client/server interfaces
      if (options.nestJs.includes("client")) {
        // generate nestjs grpc client interface
        chunks.push(generateNestjsServiceClient(ctx, fileDesc, sInfo, serviceDesc));
      }
      if (options.nestJs.includes("server")) {
        // generate nestjs grpc service controller interface
        chunks.push(generateNestjsServiceController(ctx, fileDesc, sInfo, serviceDesc));
        // generate nestjs grpc service controller decorator
        chunks.push(generateNestjsGrpcServiceMethodsDecorator(ctx, fileDesc, serviceDesc));
      }
      let serviceConstName = `${camelToSnake(serviceDesc.name)}_NAME`;
      if (!serviceDesc.name.toLowerCase().endsWith("service")) {
        serviceConstName = `${camelToSnake(serviceDesc.name)}_SERVICE_NAME`;
      }
      chunks.push(code`export const ${serviceConstName} = "${serviceDesc.name}";`);
    }

    const uniqueServices = [...new Set(options.outputServices)].sort();
    uniqueServices.forEach((outputService) => {
      if (outputService === ServiceOption.GRPC) {
        chunks.push(generateGrpcJsService(ctx, fileDesc, sInfo, serviceDesc));
      } else if (outputService === ServiceOption.NICE_GRPC) {
        chunks.push(generateNiceGrpcService(ctx, fileDesc, sInfo, serviceDesc));
      } else if (outputService === ServiceOption.GENERIC) {
        chunks.push(generateGenericServiceDefinition(ctx, fileDesc, sInfo, serviceDesc));
      } else if (outputService === ServiceOption.DEFAULT) {
        // This service could be Twirp or grpc-web or JSON (maybe). So far all of their
        // interfaces are fairly similar so we share the same service interface.
        chunks.push(generateService(ctx, fileDesc, sInfo, serviceDesc));

        if (options.outputClientImpl === true) {
          chunks.push(generateServiceClientImpl(ctx, fileDesc, serviceDesc));
        } else if (options.outputClientImpl === "grpc-web") {
          chunks.push(generateGrpcClientImpl(ctx, fileDesc, serviceDesc));
          chunks.push(generateGrpcServiceDesc(fileDesc, serviceDesc));
          serviceDesc.method.forEach((method) => {
            if (!method.clientStreaming) {
              chunks.push(generateGrpcMethodDesc(ctx, serviceDesc, method));
            }
            if (method.serverStreaming) {
              hasServerStreamingMethods = true;
            }
          });
        }
      }
    });

    serviceDesc.method.forEach((methodDesc, _index) => {
      if (methodDesc.serverStreaming || methodDesc.clientStreaming) {
        hasStreamingMethods = true;
      }
    });
  });

  // NestJS can take the grpc-js service definitions as its `packageDefinition`, so ts-proto's own
  // encode/decode methods are used on the wire instead of `@grpc/proto-loader`.
  if (
    options.nestJs.length > 0 &&
    options.exportCommonSymbols &&
    options.outputServices.includes(ServiceOption.GRPC) &&
    fileDesc.service.length > 0
  ) {
    chunks.push(generateNestjsPackageDefinition(fileDesc));
  }

  if (
    options.outputServices.includes(ServiceOption.DEFAULT) &&
    options.outputClientImpl &&
    fileDesc.service.length > 0
  ) {
    if (options.outputClientImpl === true) {
      chunks.push(generateRpcType(ctx, hasStreamingMethods));
    } else if (options.outputClientImpl === "grpc-web") {
      chunks.push(addGrpcWebMisc(ctx, hasServerStreamingMethods));
    }
  }

  if (options.context && options.useContextDataloaders) {
    chunks.push(generateDataLoaderOptionsType(ctx));
    chunks.push(generateDataLoadersType(ctx));
  }

  if (options.outputSchema) {
    chunks.push(...generateSchema(ctx, fileDesc, sourceInfo));
  }

  // https://www.typescriptlang.org/docs/handbook/2/modules.html:
  // > In TypeScript, just as in ECMAScript 2015, any file containing a top-level import or export is considered a module.
  // > Conversely, a file without any top-level import or export declarations is treated as a script whose contents are available in the global scope (and therefore to modules as well).
  //
  // Thus, to mark an empty file a module, we need to add `export {}` to it.
  if (options.esModuleInterop && chunks.length === 0) {
    chunks.push(code`export {};`);
  }

  chunks.push(
    ...Object.values(utils).map((v) => {
      if (v instanceof ConditionalOutput) {
        return code`${v.ifUsed}`;
      } else {
        return code``;
      }
    }),
  );

  // Finally, reset method definitions to their original state (unformatted)
  // This is mainly so that the `meta-typings` tests pass
  for (let svc of fileDesc.service) {
    for (let i = 0; i < svc.method.length; i++) {
      const methodInfo = svc.method[i];
      assertInstanceOf(methodInfo, FormattedMethodDescriptor);
      svc.method[i] = methodInfo.getSource();
    }
  }

  return [moduleName, joinCode(chunks, { on: "\n\n" })];
}

export type Utils = ReturnType<typeof makeDeepPartial> &
  ReturnType<typeof makeObjectIdMethods> &
  ReturnType<typeof makeTimestampMethods> &
  ReturnType<typeof makeByteUtils> &
  ReturnType<typeof makeLongUtils> &
  ReturnType<typeof makeComparisonUtils> &
  ReturnType<typeof makeMapUtils> &
  ReturnType<typeof makeNiceGrpcServerStreamingMethodResult> &
  ReturnType<typeof makeGrpcWebErrorClass> &
  ReturnType<typeof makeExtensionClass> &
  ReturnType<typeof makeAssertionUtils> &
  ReturnType<typeof makeMessageFns> &
  ReturnType<typeof makeAnyJsonUtils>;

/** These are runtime utility methods used by the generated code. */
export function makeUtils(options: Options): Utils {
  const bytes = makeByteUtils(options);
  const longs = makeLongUtils(options, bytes);
  const deepPartial = makeDeepPartial(options, longs);
  const extension = makeExtensionClass(options);
  return {
    ...bytes,
    ...deepPartial,
    ...makeObjectIdMethods(),
    ...makeTimestampMethods(options, longs, bytes),
    ...longs,
    ...makeComparisonUtils(),
    ...makeMapUtils(bytes),
    ...makeNiceGrpcServerStreamingMethodResult(options),
    ...makeGrpcWebErrorClass(bytes),
    ...extension,
    ...makeAssertionUtils(bytes),
    ...makeMessageFns(options, deepPartial, extension),
    ...makeAnyJsonUtils(),
  };
}

/**
 * The protobufjs `wrappers` registry. protobufjs is CommonJS, and Node's ESM loader doesn't detect its
 * `wrappers` export, so with `esModuleInterop` we read it from the default import, which is `module.exports`.
 */
function protobufjsWrappers(options: Options): Code {
  return options.esModuleInterop ? code`${imp("protobufjs=protobufjs")}.wrappers` : code`${imp("wrappers@protobufjs")}`;
}

function makeProtobufTimestampWrapper(options: Options) {
  const wrappers = protobufjsWrappers(options);
  return code`
      ${wrappers}['.google.protobuf.Timestamp'] = {
        fromObject(date: Date) {
          ${dateToTimestamp()}
        },
        toObject(message: { seconds: number; nanos: number }) {
          return new Date(message.seconds * 1000 + message.nanos / 1e6);
        },
      } as any;`;
}

function hasField(message: DescriptorProto, predicate: (field: FieldDescriptorProto) => boolean): boolean {
  return (
    message.field.some(predicate) || message.nestedType.some((nestedMessage) => hasField(nestedMessage, predicate))
  );
}

function hasTimestampField(message: DescriptorProto): boolean {
  return hasField(message, isTimestamp);
}

function hasStructTypeField(message: DescriptorProto): boolean {
  return hasField(message, isStructType);
}

/**
 * Whether a message that one of the file's services takes or returns has a field that matches `predicate`, or
 * contains a message that does, also when those messages are in other files.
 *
 * A NestJS app usually only imports the file with the service, and TypeScript drops imports that are only used as
 * types, so the wrappers registered by the files of those messages would never run.
 *
 * Messages from files mapped to another module with the `M` option don't count. Those files aren't generated here,
 * so the `google/protobuf/struct.ts` that the `Struct` wrapper imports may not be either.
 */
function servicesHaveField(
  ctx: Context,
  fileDesc: FileDescriptorProto,
  predicate: (field: FieldDescriptorProto) => boolean,
): boolean {
  const seen = new Set<string>();
  function hasFieldDeep(typeName: string): boolean {
    // Like for the file's own messages, a `Value` field or a method that takes a `Struct` doesn't count
    if (seen.has(typeName) || typeName.startsWith(".google.protobuf.")) {
      return false;
    }
    seen.add(typeName);
    const entry = ctx.typeMap.get(typeName);
    if (!entry || ctx.options.M[`${entry[0]}.proto`]) {
      return false;
    }
    const message = entry[2] as DescriptorProto;
    return message.field.some((field) => predicate(field) || (isMessage(field) && hasFieldDeep(field.typeName)));
  }
  return fileDesc.service.some((service) =>
    service.method.some((method) => hasFieldDeep(method.inputType) || hasFieldDeep(method.outputType)),
  );
}

/**
 * Whether NestJS is used together with ts-proto's own encode methods, which want differently shaped wrappers,
 * and the user opted into generating both (`nestJsStructEncodeWrappers=true`).
 */
function hasShallowAndDeepWrappers(options: Options): boolean {
  return options.nestJs.length > 0 && options.nestJsStructEncodeWrappers && !!options.outputEncodeMethods;
}

/** Whether only the NestJS flavored (deep) wrappers are generated. */
function usesDeepWrappersOnly(options: Options): boolean {
  return options.nestJs.length > 0 && !hasShallowAndDeepWrappers(options);
}

function makeProtobufStructWrapper(options: Options) {
  const wrappers = protobufjsWrappers(options);
  const Struct = impProto(options, "google/protobuf/struct", wrapTypeName(options, "Struct"));
  const suffix = hasShallowAndDeepWrappers(options) ? "Deep" : "";
  return code`
    ${wrappers}['.google.protobuf.Struct'] = {
      fromObject: ${Struct}.wrap${suffix},
      toObject: ${Struct}.unwrap${suffix},
    } as any;`;
}

function makeLongUtils(options: Options, bytes: ReturnType<typeof makeByteUtils>) {
  const Long = imp("Long=long");

  const numberToLong = conditionalOutput(
    "numberToLong",
    code`
      function numberToLong(number: number) {
        return ${Long}.fromNumber(number);
      }
    `,
  );

  const longToNumber = conditionalOutput(
    "longToNumber",
    code`
      function longToNumber(int64: { toString(): string }): number {
        const num = ${bytes.globalThis}.Number(int64.toString());
        if (num > ${bytes.globalThis}.Number.MAX_SAFE_INTEGER) {
          throw new ${bytes.globalThis}.Error("Value is larger than Number.MAX_SAFE_INTEGER")
        }
        if (num < ${bytes.globalThis}.Number.MIN_SAFE_INTEGER) {
          throw new ${bytes.globalThis}.Error("Value is smaller than Number.MIN_SAFE_INTEGER")
        }
        return num;
      }
    `,
  );

  const int64FromJson = conditionalOutput(
    "int64FromJson",
    code`
      function int64FromJson<T>(value: T): T | string {
        if (typeof value !== "string") {
          return value;
        }
        // Proto3 JSON allows 64-bit integers in exponent notation or with a zero fraction, such as "1e3" or "1.0".
        const match = /^(-?)(\\d+)(?:\\.(\\d+))?(?:[eE]([+-]?\\d+))?$/.exec(value);
        if (!match || (match[3] === undefined && match[4] === undefined)) {
          return value;
        }
        const [, sign = "", whole = "", fraction = "", exponent = "0"] = match;
        const digits = whole + fraction;
        const pointAt = whole.length + ${bytes.globalThis}.Number(exponent);
        const integerDigits = pointAt > 0 ? digits.slice(0, pointAt) : "";
        const fractionDigits = pointAt > 0 ? digits.slice(pointAt) : digits;
        if (/[1-9]/.test(fractionDigits)) {
          return value;
        }
        const significant = integerDigits.replace(/^0+/, "");
        if (significant === "") {
          return "0";
        }
        const trailingZeros = pointAt > digits.length ? pointAt - digits.length : 0;
        if (significant.length + trailingZeros > 20) {
          return value;
        }
        return sign + significant + "0".repeat(trailingZeros);
      }
    `,
  );

  return { numberToLong, longToNumber, int64FromJson, Long };
}

function makeByteUtils(options: Options) {
  const globalThisPolyfill = conditionalOutput(
    "gt",
    options.env === EnvOption.NODE
      ? code`
          declare const global: any | undefined;
          const gt: any = (() => {
            if (typeof globalThis !== "undefined") return globalThis;
            if (typeof global !== "undefined") return global;
            throw "Unable to locate global object";
          })();
        `
      : code`
          declare const self: any | undefined;
          declare const window: any | undefined;
          declare const global: any | undefined;
          const gt: any = (() => {
            if (typeof globalThis !== "undefined") return globalThis;
            if (typeof self !== "undefined") return self;
            if (typeof window !== "undefined") return window;
            if (typeof global !== "undefined") return global;
            throw "Unable to locate global object";
          })();
        `,
  );
  const globalThis = options.globalThisPolyfill ? globalThisPolyfill : conditionalOutput("globalThis", code``);

  function getBytesFromBase64Snippet() {
    const bytesFromBase64NodeSnippet = code`
      return Uint8Array.from(${globalThis}.Buffer.from(b64, 'base64'));
    `;

    const bytesFromBase64BrowserSnippet = code`
      const bin = ${globalThis}.atob(b64.replace(/-/g, '+').replace(/_/g, '/'));
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; ++i) {
          arr[i] = bin.charCodeAt(i);
      }
      return arr;
    `;

    switch (options.env) {
      case EnvOption.NODE:
        return bytesFromBase64NodeSnippet;
      case EnvOption.BROWSER:
        return bytesFromBase64BrowserSnippet;
      default:
        return code`
        if ((${globalThis} as any).Buffer) {
          return Uint8Array.from((${globalThis} as any).Buffer.from(b64, 'base64'));
          } else {
            ${bytesFromBase64BrowserSnippet}
          }
        `;
    }
  }

  const bytesFromBase64 = conditionalOutput(
    "bytesFromBase64",
    code`
      function bytesFromBase64(b64: string): Uint8Array {
        ${getBytesFromBase64Snippet()}
      }
    `,
  );

  function getBase64FromBytesSnippet() {
    const base64FromBytesNodeSnippet = code`
      return ${globalThis}.Buffer.from(arr).toString('base64');
    `;

    const base64FromBytesBrowserSnippet = code`
      const bin: string[] = [];
      arr.forEach((byte) => {
        bin.push(${globalThis}.String.fromCharCode(byte));
      });
      return ${globalThis}.btoa(bin.join(''));
    `;

    switch (options.env) {
      case EnvOption.NODE:
        return base64FromBytesNodeSnippet;
      case EnvOption.BROWSER:
        return base64FromBytesBrowserSnippet;
      default:
        return code`
          if ((${globalThis} as any).Buffer) {
            return (${globalThis} as any).Buffer.from(arr).toString('base64');
          } else {
            ${base64FromBytesBrowserSnippet}
          }
        `;
    }
  }

  const base64FromBytes = conditionalOutput(
    "base64FromBytes",
    code`
      function base64FromBytes(arr: Uint8Array): string {
        ${getBase64FromBytesSnippet()}
      }
    `,
  );

  // JSON numbers can't represent NaN or +/-Infinity, so the proto3 JSON mapping
  // writes them as the strings "NaN", "Infinity" and "-Infinity".
  const floatToJson = conditionalOutput(
    "floatToJson",
    code`
      function floatToJson(value: number | null | undefined): number | string | null | undefined {
        return typeof value === "number" && !${globalThis}.Number.isFinite(value) ? ${globalThis}.String(value) : value;
      }
    `,
  );
  return { globalThis, bytesFromBase64, base64FromBytes, floatToJson };
}

function makeDeepPartial(options: Options, longs: ReturnType<typeof makeLongUtils>) {
  let oneofCase = "";
  if (options.oneof === OneofOption.UNIONS) {
    oneofCase = `
      : T extends { ${maybeReadonly(options)}$case: string }
      ? { [K in keyof Omit<T, '$case'>]?: DeepPartial<T[K]> } & { ${maybeReadonly(options)}$case: T['$case'] }
    `;
  } else if (options.oneof === OneofOption.UNIONS_VALUE) {
    oneofCase = `
      : T extends { ${maybeReadonly(options)}$case: string; value: unknown; }
      ? { ${maybeReadonly(options)}$case: T['$case']; value?: DeepPartial<T['value']>; }
    `;
  }

  const maybeExport = options.exportCommonSymbols ? "export" : "";
  // Allow passing longs as numbers or strings, nad we'll convert them
  const maybeLong =
    options.forceLong === LongOption.LONG ? code` : T extends ${longs.Long} ? string | number | Long ` : "";
  // Allow passing bigints as numbers or strings; fromPartial coerces them via BigInt()
  const maybeBigInt =
    options.forceLong === LongOption.BIGINT ? code`T extends bigint ? string | number | bigint : ` : "";

  // Keep `unknown` (useUnknownForValue) as is; mapping over it would turn it into `{}`
  const maybeUnknownT = options.useUnknownForValue ? "unknown extends T ? T : " : "";
  const maybeUnknownP = options.useUnknownForValue ? "unknown extends P ? P : " : "";

  const optionalBuiltins: string[] = [];
  if (options.forceLong === LongOption.BIGINT) {
    optionalBuiltins.push("bigint");
  }
  if (options.useDate === DateOption.TEMPORAL) {
    optionalBuiltins.push("Temporal.Instant");
  }
  // Otherwise Exact reaches `null & {}`, which is never, and drops null from optional fields
  if (options.useNullAsOptional) {
    optionalBuiltins.push("null");
  }

  const Builtin = conditionalOutput(
    "Builtin",
    code`type Builtin = Date | Function | Uint8Array | string | number | boolean ${
      optionalBuiltins.length ? `| ${optionalBuiltins.join(" | ")} ` : ""
    }| undefined;`,
  );

  // Based on https://github.com/sindresorhus/type-fest/pull/259
  const maybeExcludeType = addTypeToMessages(options) ? `| '$type'` : "";
  const Exact = conditionalOutput(
    "Exact",
    code`
      type KeysOfUnion<T> = T extends T ? keyof T : never;
      ${maybeExport} type Exact<P, I> = ${maybeUnknownP}P extends ${Builtin}
        ? P
        : P &
        { [K in keyof P as Extract<K, keyof I>]: Exact<P[K], I[K & keyof I]> } & { [K in Exclude<keyof I, KeysOfUnion<P> ${maybeExcludeType}>]: never };
    `,
  );

  // Based on the type from ts-essentials
  const keys = addTypeToMessages(options) ? code`Exclude<keyof T, '$type'>` : code`keyof T`;
  const DeepPartial = conditionalOutput(
    "DeepPartial",
    code`
      ${maybeExport} type DeepPartial<T> = ${maybeUnknownT}${maybeBigInt} T extends ${Builtin}
        ? T
        ${maybeLong}
        : T extends globalThis.Array<infer U>
        ? globalThis.Array<DeepPartial<U>>
        : T extends ReadonlyArray<infer U>
        ? ReadonlyArray<DeepPartial<U>>${oneofCase}
        : T extends {}
        ? { [K in ${keys}]?: DeepPartial<T[K]> }
        : Partial<T>;
    `,
  );

  // Branded bytes produced by encodeBytes / encode().finish() for nestable message fields.
  // See https://github.com/stephenh/ts-proto/issues/518
  const EncodedMessage = options.useEncodedNestedMessages
    ? conditionalOutput(
        "EncodedMessage",
        code`
          ${maybeExport} type EncodedMessage<T> = Uint8Array & { readonly $encodedType?: T };
        `,
      )
    : undefined;

  const EncodeInput = options.useEncodedNestedMessages
    ? conditionalOutput(
        "EncodeInput",
        code`
          ${maybeExport} type EncodeInput<T> = ${maybeUnknownT} T extends ${Builtin}
            ? T
            : T extends globalThis.Array<infer U>
            ? globalThis.Array<EncodeInput<U> | (U extends ${Builtin} ? never : EncodedMessage<U>)>
            : T extends ReadonlyArray<infer U>
            ? ReadonlyArray<EncodeInput<U> | (U extends ${Builtin} ? never : EncodedMessage<U>)>
            : T extends {}
            ? {
                [K in ${keys}]: NonNullable<T[K]> extends ${Builtin}
                  ? T[K]
                  : NonNullable<T[K]> extends globalThis.Array<infer U>
                  ? globalThis.Array<EncodeInput<U> | (U extends ${Builtin} ? never : EncodedMessage<U>)> | Extract<T[K], undefined>
                  : EncodeInput<NonNullable<T[K]>> | EncodedMessage<NonNullable<T[K]>> | Extract<T[K], undefined>;
              }
            : T;
        `,
      )
    : undefined;

  return { Builtin, DeepPartial, Exact, EncodedMessage, EncodeInput };
}

function makeMessageFns(
  options: Options,
  deepPartial: ReturnType<typeof makeDeepPartial>,
  extension: ReturnType<typeof makeExtensionClass>,
) {
  const BinaryWriter = imp("t:BinaryWriter@@bufbuild/protobuf/wire");
  const BinaryReader = imp("t:BinaryReader@@bufbuild/protobuf/wire");
  const { Exact, DeepPartial, EncodeInput, EncodedMessage } = deepPartial;
  const { Extension } = extension;
  const commonStaticMembers: Code[] = [];
  const extensionStaticMembers = [];

  const hasTypeMember = options.outputTypeAnnotations || options.outputTypeRegistry;
  if (hasTypeMember) {
    commonStaticMembers.push(code`readonly $type: V;`);
  }

  if (options.outputEncodeMethods) {
    if (
      options.outputEncodeMethods === true ||
      options.outputEncodeMethods === "encode-only" ||
      options.outputEncodeMethods === "encode-no-creation"
    ) {
      const encodeMessageType = options.useEncodedNestedMessages && EncodeInput ? code`${EncodeInput}<T>` : code`T`;
      commonStaticMembers.push(code`
        encode(message: ${encodeMessageType}, writer?: ${BinaryWriter}): ${BinaryWriter};
      `);
      if (options.useEncodedNestedMessages && EncodedMessage && EncodeInput) {
        commonStaticMembers.push(code`
          encodeBytes(message: ${EncodeInput}<T>): ${EncodedMessage}<T>;
        `);
      }

      if (options.outputExtensions && options.unknownFields) {
        extensionStaticMembers.push(code`
          setExtension<E>(message: T, extension: ${Extension}<E>, value: E): void;
        `);
      }
    }
    if (options.outputEncodeMethods === true || options.outputEncodeMethods === "decode-only") {
      commonStaticMembers.push(code`
        decode(input: ${BinaryReader} | Uint8Array, length?: number): T;
      `);
      if (options.outputExtensions && options.unknownFields) {
        extensionStaticMembers.push(code`
          getExtension<E>(message: T, extension: ${Extension}<E>): E | undefined;
        `);
      }
    }
  }

  if (options.useAsyncIterable) {
    commonStaticMembers.push(code`
      encodeTransform(
        source: AsyncIterable<T | T[]> | Iterable<T | T[]>
      ): AsyncIterable<Uint8Array>;
    `);
    commonStaticMembers.push(code`
      decodeTransform(
        source: AsyncIterable<Uint8Array | Uint8Array[]> | Iterable<Uint8Array | Uint8Array[]>
      ): AsyncIterable<T>;
    `);
  }

  if (options.outputJsonMethods) {
    if (options.outputJsonMethods === true || options.outputJsonMethods === "from-only") {
      commonStaticMembers.push(code`fromJSON(object: any): T;`);
    }
    if (options.outputJsonMethods === true || options.outputJsonMethods === "to-only") {
      commonStaticMembers.push(code`toJSON(message: T): unknown;`);
    }
  }

  if (options.outputPartialMethods) {
    if (options.useExactTypes) {
      commonStaticMembers.push(code`create<I extends ${Exact}<${DeepPartial}<T>, I>>(base?: I): T;`);
      commonStaticMembers.push(code`fromPartial<I extends ${Exact}<${DeepPartial}<T>, I>>(object: I): T;`);
    } else {
      commonStaticMembers.push(code`create(base?: DeepPartial<T>): T;`);
      commonStaticMembers.push(code`fromPartial(object: DeepPartial<T>): T;`);
    }
  }

  const maybeExport = options.exportCommonSymbols ? "export" : "";
  // Without any common members, e.g. with only the NestJS wrappers, the interface
  // would be empty and its type parameter unused, so it is not generated at all.
  const MessageFns =
    commonStaticMembers.length > 0
      ? conditionalOutput(
          "MessageFns",
          code`
            ${maybeExport} interface MessageFns<T${hasTypeMember ? ", V extends string" : ""}> {
              ${joinCode(commonStaticMembers, { on: "\n" })}
            }
          `,
        )
      : undefined;

  const ExtensionFns = conditionalOutput(
    "ExtensionFns",
    code`
      ${maybeExport} interface ExtensionFns<T> {
        ${joinCode(extensionStaticMembers, { on: "\n" })}
      }
    `,
  );

  const ExtensionHolder = conditionalOutput(
    "ExtensionHolder",
    code`
      ${maybeExport} type ExtensionHolder<T extends string, V> = {
        [key in T]: Extension<V>;
      }
    `,
  );

  const doc =
    "/** Only for protobufjs' `wrappers` registration: the result has protobufjs' shape, not the message's, so don't pass it to `encode`. */\n";
  const deepMembers = (members: string) => (hasShallowAndDeepWrappers(options) ? members : "");

  const StructWrapperFns = conditionalOutput(
    "StructWrapperFns",
    code`
      ${maybeExport} interface StructWrapperFns {
        wrap(object: {[key: string]: any} | undefined): ${wrapTypeName(options, "Struct")};
        unwrap(message: ${wrapTypeName(options, "Struct")}): {[key: string]: any};
        ${deepMembers(`${doc}wrapDeep(object: {[key: string]: any} | undefined): unknown;
        unwrapDeep(message: ${wrapTypeName(options, "Struct")}): {[key: string]: any};`)}
      }
    `,
  );

  const AnyValueWrapperFns = conditionalOutput(
    "AnyValueWrapperFns",
    code`
      ${maybeExport} interface AnyValueWrapperFns {
        wrap(value: any): ${wrapTypeName(options, "Value")};
        unwrap(message: any): string | number | boolean | Object | null | Array<any> | undefined;
        ${deepMembers(`${doc}wrapDeep(value: any): unknown;
        unwrapDeep(message: any): string | number | boolean | Object | null | Array<any> | undefined;`)}
      }
    `,
  );

  const ListValueWrapperFns = conditionalOutput(
    "ListValueWrapperFns",
    code`
      ${maybeExport} interface ListValueWrapperFns {
        wrap(array: ${options.useReadonlyTypes ? "Readonly" : ""}Array<any> | undefined): ${wrapTypeName(
          options,
          "ListValue",
        )};
        unwrap(message: ${options.useReadonlyTypes ? "any" : wrapTypeName(options, "ListValue")}): Array<any>;
        ${deepMembers(`${doc}wrapDeep(array: ${options.useReadonlyTypes ? "Readonly" : ""}Array<any> | undefined): unknown;
        unwrapDeep(message: ${options.useReadonlyTypes ? "any" : wrapTypeName(options, "ListValue")}): Array<any>;`)}
      }
    `,
  );

  const FieldMaskWrapperFns = conditionalOutput(
    "FieldMaskWrapperFns",
    code`
      ${maybeExport} interface FieldMaskWrapperFns {
        wrap(paths: ${options.useReadonlyTypes ? "readonly" : ""} string[]): ${wrapTypeName(options, "FieldMask")};
        unwrap(message: ${options.useReadonlyTypes ? "any" : wrapTypeName(options, "FieldMask")}): string[] ${
          options.useOptionals === "all" ? "| undefined" : ""
        };
      }
    `,
  );

  return {
    MessageFns,
    ExtensionFns,
    ExtensionHolder,
    StructWrapperFns,
    AnyValueWrapperFns,
    ListValueWrapperFns,
    FieldMaskWrapperFns,
  };
}

function makeObjectIdMethods() {
  const mongodb = imp("mongodb*mongodb");

  const fromProtoObjectId = conditionalOutput(
    "fromProtoObjectId",
    code`
      function fromProtoObjectId(oid: ObjectId): ${mongodb}.ObjectId {
        return new ${mongodb}.ObjectId(oid.value);
      }
    `,
  );

  const fromJsonObjectId = conditionalOutput(
    "fromJsonObjectId",
    code`
      function fromJsonObjectId(o: any): ${mongodb}.ObjectId {
        if (o instanceof ${mongodb}.ObjectId) {
          return o;
        } else if (typeof o === "string") {
          return new ${mongodb}.ObjectId(o);
        } else {
          return ${fromProtoObjectId}(ObjectId.fromJSON(o));
        }
      }
    `,
  );

  const toProtoObjectId = conditionalOutput(
    "toProtoObjectId",
    code`
      function toProtoObjectId(oid: ${mongodb}.ObjectId): ObjectId {
        const value = oid.toString();
        return { value };
      }
    `,
  );

  return { fromJsonObjectId, fromProtoObjectId, toProtoObjectId };
}

const dateSeconds = "Math.floor(date.getTime() / 1_000)";

/**
 * Emit code that returns a Timestamp from the caller's `date` variable.
 * The protobufjs wrapper uses numeric seconds and omits `$type`. ts-proto supplies both expressions to honor its options.
 */
function dateToTimestamp(seconds: string | Code = dateSeconds, maybeTypeField = ""): Code {
  // Timestamp counts nanos from the start of the second. JavaScript's % can return a negative remainder.
  // Add 1,000 ms, then use % again so whole seconds still give zero nanos.
  // I.e. -500 ms becomes -1 second plus 500,000,000 nanos.
  return code`const seconds = ${seconds};
    const nanos = (((date.getTime() % 1_000) + 1_000) % 1_000) * 1_000_000;
    return { ${maybeTypeField} seconds, nanos };
  `;
}

function makeTimestampMethods(
  options: Options,
  longs: ReturnType<typeof makeLongUtils>,
  bytes: ReturnType<typeof makeByteUtils>,
) {
  const Timestamp = impProto(
    options,
    "google/protobuf/timestamp",
    wrapTypeName(options, "Timestamp"),
    options.outputStandaloneFunctions,
  );
  const NanoDate = imp("NanoDate=nano-date");

  let seconds: string | Code = dateSeconds;
  let toNumberCode: string | Code = "t.seconds";
  const makeToNumberCode = (methodCall: string) =>
    `t.seconds${options.useOptionals === "all" || options.noDefaultsForOptionals ? "?" : ""}.${methodCall}`;

  if (options.forceLong === LongOption.LONG) {
    toNumberCode = makeToNumberCode("toNumber()");
    seconds = code`${longs.numberToLong}(${seconds})`;
  } else if (options.forceLong === LongOption.BIGINT) {
    toNumberCode = code`${bytes.globalThis}.Number(${makeToNumberCode("toString()")})`;
    seconds = code`BigInt(${seconds})`;
  } else if (options.forceLong === LongOption.STRING) {
    toNumberCode = code`${bytes.globalThis}.Number(t.seconds)`;
    seconds = code`${seconds}.toString()`;
  }

  const maybeTypeField = addTypeToMessages(options) ? `$type: 'google.protobuf.Timestamp',` : "";

  const toTimestamp = conditionalOutput(
    "toTimestamp",
    options.useDate === DateOption.STRING
      ? code`
          function toTimestamp(dateStr: string): ${Timestamp} {
            const date = new ${bytes.globalThis}.Date(dateStr);
            ${dateToTimestamp(seconds, maybeTypeField)}
          }
        `
      : options.useDate === DateOption.STRING_NANO
        ? code`
          function toTimestamp(dateStr: string): ${Timestamp} {
            const nanoDate = new ${NanoDate}(dateStr);

            const date = {
              getTime: (): number => nanoDate.valueOf(),
            } as const;
            const seconds = ${seconds};

            let nanos = nanoDate.getMilliseconds() * 1_000_000;
            nanos += nanoDate.getMicroseconds() * 1_000;
            nanos += nanoDate.getNanoseconds();

            return { ${maybeTypeField} seconds, nanos };
          }
        `
        : options.useDate === DateOption.TEMPORAL
          ? code`
            function toTimestamp(instant: Temporal.Instant): ${Timestamp} {
              const date = {
                getTime: (): number => instant.epochMilliseconds,
              } as const;
              const seconds = ${seconds};
              const remainder = instant.round({ smallestUnit: "seconds",  roundingMode: "floor" }).until(instant);
              const nanos = (remainder.milliseconds * 1_000_000) + (remainder.microseconds * 1_000) + remainder.nanoseconds;

              return { ${maybeTypeField} seconds, nanos };
            }
          `
          : code`
          function toTimestamp(date: Date): ${Timestamp} {
            ${dateToTimestamp(seconds, maybeTypeField)}
          }
        `,
  );

  const fromTimestamp = conditionalOutput(
    "fromTimestamp",
    options.useDate === DateOption.STRING
      ? code`
          function fromTimestamp(t: ${Timestamp}): string {
            let millis = (${toNumberCode} || 0) * 1_000;
            millis += (t.nanos || 0) / 1_000_000;
            return new ${bytes.globalThis}.Date(millis).toISOString();
          }
        `
      : options.useDate === DateOption.STRING_NANO
        ? code`
          function fromTimestamp(t: ${Timestamp}): string {
            const seconds = ${toNumberCode} || 0;
            const nanos = (t.nanos || 0) % 1_000;
            const micros = Math.trunc(((t.nanos || 0) % 1_000_000) / 1_000)
            let millis = seconds * 1_000;
            millis += Math.trunc((t.nanos || 0) / 1_000_000);

            const nanoDate = new ${NanoDate}(millis);
            nanoDate.setMicroseconds(micros);
            nanoDate.setNanoseconds(nanos);

            return nanoDate.toISOStringFull();
          }
        `
        : options.useDate === DateOption.TEMPORAL
          ? code`
            function fromTimestamp(t: ${Timestamp}): Temporal.Instant {
              const seconds = ${toNumberCode} || 0;
              return ${bytes.globalThis}.Temporal.Instant
                .fromEpochMilliseconds(seconds * 1_000)
                .add(${bytes.globalThis}.Temporal.Duration.from({ nanoseconds: t.nanos }));
            }
          `
          : code`
          function fromTimestamp(t: ${Timestamp}): Date {
            let millis = (${toNumberCode} || 0) * 1_000;
            millis += (t.nanos || 0) / 1_000_000;
            return new ${bytes.globalThis}.Date(millis);
          }
        `,
  );

  // Declared once per file, so the regex isn't compiled on each fromJsonTimestamp call
  const timestampFractionRegex = conditionalOutput(
    "timestampFractionRegex",
    code`const timestampFractionRegex = /:\\d{2}\\.\\d+/;`,
  );

  const timestampMessageFromJson = impProtoMethod(
    options,
    "google/protobuf/timestamp",
    wrapTypeName(options, "Timestamp"),
    "fromJSON",
  );

  const fromJsonTimestamp = conditionalOutput(
    "fromJsonTimestamp",
    options.useDate === DateOption.DATE
      ? code`
        function fromJsonTimestamp(o: any): Date {
          if (o instanceof ${bytes.globalThis}.Date) {
            return o;
          } else if (typeof o === "string") {
            return new ${bytes.globalThis}.Date(o);
          } else {
            return ${fromTimestamp}(${timestampMessageFromJson}(o));
          }
        }
      `
      : options.useDate === DateOption.TEMPORAL
        ? code`
          function fromJsonTimestamp(o: any): Temporal.Instant {
            if (o instanceof ${bytes.globalThis}.Date) {
              return ${bytes.globalThis}.Temporal.Instant.fromEpochMilliseconds(o.getTime());
            } else if (typeof o === "string") {
              return ${bytes.globalThis}.Temporal.Instant.from(o);
            } else {
              return ${fromTimestamp}(${timestampMessageFromJson}(o));
            }
          }
        `
        : code`
        function fromJsonTimestamp(o: any): ${wrapTypeName(options, "Timestamp")} {
          if (o instanceof ${bytes.globalThis}.Date) {
            return ${toTimestamp}(o);
          } else if (typeof o === "string") {
            // Date only keeps milliseconds, and parses longer fractions in an engine-specific way,
            // so parse the fractional seconds ourselves and give Date only the whole seconds
            const fraction = ${timestampFractionRegex}.exec(o);
            if (fraction === null) {
              return ${toTimestamp}(new ${bytes.globalThis}.Date(o));
            }
            const fractionNanos = ${bytes.globalThis}.Number(fraction[0].slice(4, 13).padEnd(9, "0"));
            const wholeSeconds = new ${bytes.globalThis}.Date(o.replace(fraction[0], fraction[0].slice(0, 3)));
            const timestamp = ${toTimestamp}(
              new ${bytes.globalThis}.Date(wholeSeconds.getTime() + Math.trunc(fractionNanos / 1_000_000)),
            );
            return { ...timestamp, nanos: (timestamp.nanos ?? 0) + (fractionNanos % 1_000_000) };
          } else {
            return ${timestampMessageFromJson}(o);
          }
        }
      `,
  );

  // Declared once per file, so the regex isn't compiled on each timestampFromJson call
  const timestampJsonRegex = conditionalOutput(
    "timestampJsonRegex",
    code`const timestampJsonRegex = /^.+T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?(?:Z|[+-]\\d{2}:\\d{2})$/;`,
  );

  // Parses the canonical JSON of a Timestamp, an RFC 3339 string
  const timestampFromJson = conditionalOutput(
    "timestampFromJson",
    code`
      function timestampFromJson(value: string): { seconds: number; nanos: number } {
        const match = ${timestampJsonRegex}.exec(value);
        // Date only keeps milliseconds, so it parses the string without the fractional seconds
        const fraction = match?.[1];
        const millis = match
          ? new ${bytes.globalThis}.Date(fraction === undefined ? value : value.replace(fraction, "")).getTime()
          : NaN;
        if (!match || ${bytes.globalThis}.Number.isNaN(millis)) {
          throw new ${bytes.globalThis}.Error(\`Invalid timestamp: \${value}\`);
        }
        const nanos = fraction === undefined ? 0 : ${bytes.globalThis}.Number(fraction.slice(1, 10).padEnd(9, "0"));
        return { seconds: millis / 1_000, nanos };
      }
    `,
  );

  // Writes the canonical JSON of a Timestamp, an RFC 3339 string
  const timestampToJson = conditionalOutput(
    "timestampToJson",
    code`
      function timestampToJson(seconds: number, nanos: number): string {
        const date = new ${bytes.globalThis}.Date(seconds * 1_000).toISOString().slice(0, 19);
        if (nanos === 0) return \`\${date}Z\`;
        const padded = nanos.toString().padStart(9, "0");
        const len = nanos % 1_000_000 === 0 ? 3 : nanos % 1_000 === 0 ? 6 : 9;
        return \`\${date}.\${padded.slice(0, len)}Z\`;
      }
    `,
  );

  return {
    toTimestamp,
    fromTimestamp,
    timestampFractionRegex,
    fromJsonTimestamp,
    timestampJsonRegex,
    timestampFromJson,
    timestampToJson,
  };
}

function makeAnyJsonUtils() {
  // Well-known types whose JSON is not an object of their fields. Packed in an Any, that
  // JSON goes under "value" rather than next to "@type".
  const anyJsonValueTypes = conditionalOutput(
    "anyJsonValueTypes",
    code`
      const anyJsonValueTypes: readonly string[] = [
        "google.protobuf.Any",
        "google.protobuf.BoolValue",
        "google.protobuf.BytesValue",
        "google.protobuf.DoubleValue",
        "google.protobuf.Duration",
        "google.protobuf.FieldMask",
        "google.protobuf.FloatValue",
        "google.protobuf.Int32Value",
        "google.protobuf.Int64Value",
        "google.protobuf.ListValue",
        "google.protobuf.StringValue",
        "google.protobuf.Struct",
        "google.protobuf.Timestamp",
        "google.protobuf.UInt32Value",
        "google.protobuf.UInt64Value",
        "google.protobuf.Value",
      ];
    `,
  );
  return { anyJsonValueTypes };
}

function makeComparisonUtils() {
  const isObject = conditionalOutput(
    "isObject",
    code`
    function isObject(value: any): boolean {
      return typeof value === 'object' && value !== null;
    }`,
  );

  const isSet = conditionalOutput(
    "isSet",
    code`
    function isSet(value: any): boolean {
      return value !== null && value !== undefined;
    }`,
  );

  return { isObject, isSet };
}

function makeMapUtils(bytes: ReturnType<typeof makeByteUtils>) {
  // Assigning to `__proto__` replaces the prototype of the object instead of adding an entry.
  const setMapEntry = conditionalOutput(
    "setMapEntry",
    code`
      function setMapEntry<T>(map: { [key: string]: T }, key: string, value: T): void {
        if (key === "__proto__") {
          ${bytes.globalThis}.Object.defineProperty(map, key, { value, enumerable: true, configurable: true, writable: true });
        } else {
          map[key] = value;
        }
      }
    `,
  );

  return { setMapEntry };
}

function makeNiceGrpcServerStreamingMethodResult(options: Options) {
  const NiceGrpcServerStreamingMethodResult = conditionalOutput(
    "ServerStreamingMethodResult",
    options.outputIndex
      ? code`
        type ServerStreamingMethodResult<Response> = {
          [Symbol.asyncIterator](): AsyncIterator<Response, void>;
        };
      `
      : code`
        export type ServerStreamingMethodResult<Response> = {
          [Symbol.asyncIterator](): AsyncIterator<Response, void>;
        };
      `,
  );

  return { NiceGrpcServerStreamingMethodResult };
}

function makeGrpcWebErrorClass(bytes: ReturnType<typeof makeByteUtils>) {
  const GrpcWebError = conditionalOutput(
    "GrpcWebError",
    code`
      export class GrpcWebError extends ${bytes.globalThis}.Error {
        constructor(message: string, public code: grpc.Code, public metadata: grpc.Metadata) {
          super(message);
        }
      }
    `,
  );

  return { GrpcWebError };
}

function makeExtensionClass(options: Options) {
  const Extension = conditionalOutput(
    "Extension",
    code`
      export interface Extension <T> {
        number: number;
        tag: number;
        singularTag?: number;
        packedTag?: number;
        encode?: (message: T) => Uint8Array[];
        decode?: (tag: number, input: Uint8Array[]) => T;
        repeated: boolean;
        packed: boolean;
      }
    `,
  );

  return { Extension };
}

function makeAssertionUtils(bytes: ReturnType<typeof makeByteUtils>) {
  const fail = conditionalOutput(
    "fail",
    code`
      function fail(message?: string): never {
        throw new ${bytes.globalThis}.Error(message ?? "Failed");
      }
    `,
  );

  return { fail };
}

// Create the interface with properties
function generateInterfaceDeclaration(
  ctx: Context,
  fullName: string,
  messageDesc: DescriptorProto,
  sourceInfo: SourceInfo,
  fullTypeName: string,
): Code {
  const { options, currentFile } = ctx;
  const chunks: Code[] = [];

  maybeAddComment(options, sourceInfo, chunks, messageDesc.options?.deprecated);
  // interface name should be defined to avoid import collisions
  chunks.push(code`export interface ${def(fullName)} {`);

  if (addTypeToMessages(options)) {
    chunks.push(code`$type${options.outputTypeAnnotations === "optional" ? "?" : ""}: '${fullTypeName}',`);
  }

  // When oneof=unions, we generate a single property with an ADT per `oneof` clause.
  const processedOneofs = new Set<number>();

  messageDesc.field.forEach((fieldDesc, index) => {
    if (isWithinOneOfThatShouldBeUnion(options, fieldDesc)) {
      const { oneofIndex } = fieldDesc;
      if (!processedOneofs.has(oneofIndex)) {
        processedOneofs.add(oneofIndex);
        chunks.push(generateOneofProperty(ctx, messageDesc, oneofIndex, sourceInfo));
      }
      return;
    }

    const info = sourceInfo.lookup(Fields.message.field, index);
    maybeAddComment(options, info, chunks, fieldDesc.options?.deprecated);
    const fieldKey = safeAccessor(getFieldName(fieldDesc, options));
    const isOptional = isOptionalProperty(fieldDesc, messageDesc.options, options, currentFile.isProto3Syntax);
    const type = toTypeName(ctx, messageDesc, fieldDesc, isOptional);
    chunks.push(code`${maybeReadonly(options)}${fieldKey}${isOptional ? "?" : ""}: ${type}, `);
  });

  if (ctx.options.unknownFields) {
    chunks.push(code`_unknownFields?: {[key: number]: Uint8Array[]} | undefined,`);
  }

  chunks.push(code`}`);
  return joinCode(chunks, { on: "\n" });
}

function generateOneofProperty(
  ctx: Context,
  messageDesc: DescriptorProto,
  oneofIndex: number,
  sourceInfo: SourceInfo,
): Code {
  const { options } = ctx;
  const fields = messageDesc.field
    .map((field, index) => ({ index, field }))
    .filter((item) => isWithinOneOf(item.field) && item.field.oneofIndex === oneofIndex);

  const mbReadonly = maybeReadonly(options);
  const info = sourceInfo.lookup(Fields.message.oneof_decl, oneofIndex);
  let outerComments: Code[] = [];
  maybeAddComment(options, info, outerComments);

  const unionType = joinCode(
    fields.flatMap((f) => {
      const fieldInfo = sourceInfo.lookup(Fields.message.field, f.index);
      let fieldName = getFieldName(f.field, options);
      let typeName = toTypeName(ctx, messageDesc, f.field);
      let valueKey = safeAccessor(oneofValueName(fieldName, options));
      let fieldComments: Code[] = [];
      maybeAddComment(options, fieldInfo, fieldComments);

      const combinedComments = fieldComments.join("\n");
      return code`|${
        combinedComments ? " // " : ""
      }\n ${combinedComments} { ${mbReadonly}$case: ${JSON.stringify(fieldName)}, ${mbReadonly}${valueKey}: ${typeName} }`;
    }),
  );

  const name = maybeSnakeToCamel(messageDesc.oneofDecl[oneofIndex].name, options);
  const optionalFlag = options.useOptionals === "none" ? "" : "?";
  return joinCode(
    [...outerComments, code`${mbReadonly}${name}${optionalFlag}:`, unionType, code`| ${nullOrUndefined(options)},`],
    {
      on: "\n",
    },
  );
}

// Create a function that constructs 'base' instance with default values for decode to use as a prototype
function generateBaseInstanceFactory(
  ctx: Context,
  fullName: string,
  messageDesc: DescriptorProto,
  fullTypeName: string,
): Code {
  const { options, currentFile } = ctx;
  const fields: Code[] = [];

  // Fields of types like BoolValue and ListValue hold the unwrapped value, and an empty message on the wire
  // stands for `false` or `[]`, so decode needs the default even when other initializers are omitted.
  const isUnwrapped = valueTypeName(ctx, `.${fullTypeName}`) !== undefined;

  // When oneof=unions, we generate a single property with an ADT per `oneof` clause.
  const processedOneofs = new Set<number>();

  for (const field of messageDesc.field) {
    if (isWithinOneOfThatShouldBeUnion(ctx.options, field)) {
      const { oneofIndex } = field;
      if (!processedOneofs.has(oneofIndex)) {
        processedOneofs.add(oneofIndex);

        const name = maybeSnakeToCamel(messageDesc.oneofDecl[oneofIndex].name, ctx.options);
        fields.push(code`${safeAccessor(name)}: ${nullOrUndefined(options)}`);
      }
      continue;
    }

    if (
      !options.initializeFieldsAsUndefined &&
      !(isUnwrapped && !isWithinOneOf(field)) &&
      isOptionalProperty(field, messageDesc.options, options, currentFile.isProto3Syntax)
    ) {
      continue;
    }

    const fieldKey = safeAccessor(getFieldName(field, options));
    // The decoder skips omitted map values, but keeps an explicit NullValue as JSON null.
    if (messageDesc.options?.mapEntry && isAnyValueType(field)) {
      fields.push(code`${fieldKey}: undefined`);
      continue;
    }

    const val = isWithinOneOf(field)
      ? nullOrUndefined(options)
      : isMapType(ctx, messageDesc, field)
        ? shouldGenerateJSMapType(ctx, messageDesc, field)
          ? "new Map()"
          : "{}"
        : isRepeated(field)
          ? "[]"
          : defaultValue(ctx, field);

    fields.push(code`${fieldKey}: ${val}`);
  }

  if (addTypeToMessages(options)) {
    fields.unshift(code`$type: '${fullTypeName}'`);
  }

  if (ctx.options.unknownFields && ctx.options.initializeFieldsAsUndefined) {
    fields.push(code`_unknownFields: {}`);
  }

  return code`
    function createBase${fullName}(): ${fullName} {
      return { ${joinCode(fields, { on: "," })} };
    }
  `;
}

function getDecodeReadSnippet(ctx: Context, field: FieldDescriptorProto, length = "reader.uint32()") {
  const { options, utils } = ctx;

  let readSnippet: Code;

  if (isPrimitive(field)) {
    readSnippet = code`reader.${toReaderCall(field)}()`;
    if (isBytes(field)) {
      if (options.env === EnvOption.NODE) {
        readSnippet = code`Buffer.from(${readSnippet})`;
      }
    } else if (basicLongWireType(field.type) !== undefined) {
      if (isJsTypeFieldOption(options, field)) {
        switch (field!.options!.jstype) {
          case FieldOptions_JSType.JS_NUMBER:
            readSnippet = code`${utils.longToNumber}(${readSnippet})`;
            break;
          case FieldOptions_JSType.JS_STRING:
            readSnippet = code`${readSnippet}.toString()`;
            break;
        }
      } else if (options.forceLong === LongOption.LONG) {
        switch (field.type) {
          case FieldDescriptorProto_Type.TYPE_UINT64:
          case FieldDescriptorProto_Type.TYPE_FIXED64:
            readSnippet = code`${utils.Long}.fromString(${readSnippet}.toString(), true)`;
            break;
          default:
            readSnippet = code`${utils.Long}.fromString(${readSnippet}.toString())`;
            break;
        }
      } else if (options.forceLong === LongOption.STRING) {
        readSnippet = code`${readSnippet}.toString()`;
      } else if (options.forceLong === LongOption.BIGINT) {
        readSnippet = code`${readSnippet} as bigint`;
      } else {
        readSnippet = code`${utils.longToNumber}(${readSnippet})`;
      }
    } else if (isEnum(field)) {
      if (options.stringEnums) {
        const fromJson = getEnumMethod(ctx, field.typeName, "FromJSON");
        readSnippet = code`${fromJson}(${readSnippet})`;
      } else {
        readSnippet = code`${readSnippet} as any`;
      }
    }
  } else if (isValueType(ctx, field)) {
    const unwrap = (decodedValue: any): Code => {
      if (isListValueType(field) || isStructType(field) || isAnyValueType(field) || isFieldMaskType(field)) {
        return code`${getMessageMethod(ctx, field.typeName, "unwrap")}(${decodedValue})`;
      }
      return unwrapWrapper(ctx, field.typeName, decodedValue);
    };
    const decoder = code`${getMessageMethod(ctx, field.typeName, "decode")}(reader, ${length})`;
    readSnippet = code`${unwrap(decoder)}`;
  } else if (
    isTimestamp(field) &&
    (options.useDate === DateOption.DATE ||
      options.useDate === DateOption.STRING ||
      options.useDate === DateOption.STRING_NANO ||
      options.useDate === DateOption.TEMPORAL)
  ) {
    const decode = getMessageMethod(ctx, field.typeName, "decode");
    readSnippet = code`${utils.fromTimestamp}(${decode}(reader, ${length}))`;
  } else if (isObjectId(field) && options.useMongoObjectId) {
    const type = basicTypeName(ctx, field, { keepValueType: true });
    readSnippet = code`${utils.fromProtoObjectId}(${type}.decode(reader, ${length}))`;
  } else if (isMessage(field)) {
    const decode = getMessageMethod(ctx, field.typeName, "decode");

    if (field.type == FieldDescriptorProto_Type.TYPE_GROUP) {
      readSnippet = code`${decode}(reader)`;
    } else {
      readSnippet = code`${decode}(reader, ${length})`;
    }
  } else {
    throw new Error(`Unhandled field ${field}`);
  }

  return readSnippet;
}

function generateEmptyDecode(ctx: Context, fullName: string): Code {
  const BinaryReader = imp("t:BinaryReader@@bufbuild/protobuf/wire");

  return code`
    ${messageMethodHead(ctx.options, fullName, "decode")}(
      _: ${BinaryReader} | Uint8Array,
      length?: number,
    ): ${fullName} {
      throw new Error('decode not generated for ${fullName}');
    }
  `;
}

/** Creates a function to decode a message by loop overing the tags. */
function generateDecode(ctx: Context, fullName: string, messageDesc: DescriptorProto): Code {
  const { options, utils, currentFile } = ctx;
  const chunks: Code[] = [];

  let createBase = code`createBase${fullName}()`;
  if (options.usePrototypeForDefaults) {
    createBase = code`Object.create(${createBase}) as ${fullName}`;
  }

  const BinaryReader = imp("BinaryReader@@bufbuild/protobuf/wire");

  // create the basic function declaration
  // The reader can come from another copy of @bufbuild/protobuf, where `instanceof` is false. Both names are needed:
  // a BinaryWriter has `tag` too, and a protobufjs 7 Reader has `skip` too. The constructor throws if it gets those.
  chunks.push(code`
    ${messageMethodHead(options, fullName, "decode")}(
      input: ${BinaryReader} | Uint8Array,
      length?: number,
    ): ${fullName} {
      const reader = "tag" in input && "skip" in input ? input : new ${BinaryReader}(input);
      const previousRecursionDepth = (reader as any).__tsProtoDecodeDepth ?? 0;
      if (previousRecursionDepth >= 100) {
        throw new ${ctx.utils.globalThis}.Error("protobuf decode recursion limit exceeded");
      }
      (reader as any).__tsProtoDecodeDepth = previousRecursionDepth + 1;
      try {
        const end = length === undefined ? reader.len : reader.pos + length;
  `);

  chunks.push(code`const message = ${createBase}${maybeAsAny(options)};`);

  // A JavaScript Map compares Long keys by identity, so decode has to reuse the first Long of each key value.
  // The `$` keeps the name apart from the message names, which decode refers to.
  const longMapKeysName = (field: FieldDescriptorProto) => `$entry${field.number}Keys`;
  messageDesc.field
    .filter((field) => shouldDedupeLongMapKeys(ctx, messageDesc, field))
    .forEach((field) => {
      chunks.push(code`const ${longMapKeysName(field)} = new Map<string, ${utils.Long}>();`);
    });

  // start the tag loop
  chunks.push(code`
    while (reader.pos < end) {
      const tag = reader.uint32();
      switch (tag >>> 3) {
  `);

  // add a case for each incoming field
  messageDesc.field.forEach((field) => {
    const fieldName = getFieldName(field, options);
    const messageProperty = getPropertyAccessor("message", fieldName);
    chunks.push(code`case ${field.number}: {`);

    const tag = ((field.number << 3) | basicWireType(field.type)) >>> 0;
    const tagCheck = code`
      if (tag !== ${tag}) {
        break;
      }
    `;

    // get a generic 'reader.doSomething' bit that is specific to the basic type
    const readSnippet = getDecodeReadSnippet(ctx, field);

    // and then use the snippet to handle repeated fields if necessary
    const initializerNecessary =
      !options.initializeFieldsAsUndefined &&
      isOptionalProperty(field, messageDesc.options, options, currentFile.isProto3Syntax);

    if (isRepeated(field)) {
      // With usePrototypeForDefaults, the default list or map is on the prototype, so the message needs its own
      const initializerCondition = initializerNecessary
        ? code`${messageProperty} === undefined ${withOrMaybeCheckIsNull(options, messageProperty)}`
        : options.usePrototypeForDefaults
          ? code`!${utils.globalThis}.Object.prototype.hasOwnProperty.call(message, ${JSON.stringify(fieldName)})`
          : undefined;
      const maybeNonNullAssertion =
        ctx.options.useOptionals === "all" || ctx.options.useOptionals === "deprecatedOnly" ? "!" : "";
      const mapType = detectMapType(ctx, messageDesc, field);
      if (mapType) {
        // We need a unique const within the `cast` statement
        const varName = `entry${field.number}`;
        const generateMapType = shouldGenerateJSMapType(ctx, messageDesc, field);

        let valueSetterSnippet: Code;
        if (generateMapType) {
          const map = `${messageProperty}${maybeNonNullAssertion}`;
          if (shouldDedupeLongMapKeys(ctx, messageDesc, field)) {
            const keys = longMapKeysName(field);
            valueSetterSnippet = code`
              const id = ${varName}.key.toString();
              const key = ${keys}.get(id) ?? ${varName}.key;
              ${keys}.set(id, key);
              ${map}.set(key, ${varName}.value)`;
          } else {
            valueSetterSnippet = code`${map}.set(${varName}.key, ${varName}.value)`;
          }
        } else {
          valueSetterSnippet = setMapEntry(
            ctx,
            mapType.keyField,
            `${messageProperty}${maybeNonNullAssertion}`,
            `${varName}.key`,
            `${varName}.value`,
          );
        }
        const initializerSnippet = initializerCondition
          ? code`
            if (${initializerCondition}) {
              ${messageProperty} = ${generateMapType ? "new Map()" : "{}"};
            }`
          : "";

        const ifValueCheck = mapValueIsSetCheck(options, mapType.valueField, `${varName}.value`);
        const maybeIfKeyCheck = `${
          options.noDefaultsForOptionals
            ? ` && ${varName}.key !== undefined ${withAndMaybeCheckIsNotNull(options, `${varName}.key`)}`
            : ""
        }`;

        chunks.push(code`
          ${tagCheck}
          const ${varName} = ${readSnippet};
          if (${ifValueCheck}${maybeIfKeyCheck}) {
            ${initializerSnippet}
            ${valueSetterSnippet};
          }
        `);
      } else {
        const initializerSnippet = initializerCondition
          ? code`
            if (${initializerCondition}) {
              ${messageProperty} = [];
            }`
          : "";
        if (packedType(field.type) === undefined) {
          if (options.useOptionals === "all") {
            chunks.push(code`
              ${tagCheck}
              ${initializerSnippet}
              const el = ${readSnippet};
              if (el !== undefined) {
                ${messageProperty}${maybeNonNullAssertion}.push(el);
              }
            `);
          } else {
            chunks.push(code`
              ${tagCheck}
              ${initializerSnippet}
              ${messageProperty}${maybeNonNullAssertion}.push(${readSnippet});
            `);
          }
        } else {
          const packedTag = ((field.number << 3) | 2) >>> 0;

          chunks.push(code`
            if (tag === ${tag}) {
              ${initializerSnippet}
              ${messageProperty}${maybeNonNullAssertion}.push(${readSnippet});

              continue;
            }

            if (tag === ${packedTag}) {
              ${initializerSnippet}
              const end2 = reader.uint32() + reader.pos;
              while (reader.pos < end2) {
                ${messageProperty}${maybeNonNullAssertion}.push(${readSnippet});
              }

              continue;
            }

            break;
          }`);
        }
      }
    } else if (isWithinOneOfThatShouldBeUnion(options, field)) {
      const oneofNameWithMessage = getPropertyAccessor(
        "message",
        maybeSnakeToCamel(messageDesc.oneofDecl[field.oneofIndex].name, options),
      );
      const valueKey = safeAccessor(oneofValueName(fieldName, options));
      chunks.push(code`
        ${tagCheck}
        ${oneofNameWithMessage} = { $case: ${JSON.stringify(fieldName)}, ${valueKey}: ${readSnippet} };
      `);
    } else {
      chunks.push(code`
        ${tagCheck}
        ${messageProperty} = ${readSnippet};
      `);
    }

    if (!isRepeated(field) || packedType(field.type) === undefined) {
      chunks.push(code`continue; }`);
    }
  });

  chunks.push(code`}`);
  chunks.push(code`
      if ((tag & 7) === 4 || tag === 0) {
        break;
      }
  `);

  if (options.unknownFields) {
    let unknownFieldsInitializerSnippet = "";
    let maybeNonNullAssertion = options.initializeFieldsAsUndefined ? "!" : "";

    if (!options.initializeFieldsAsUndefined) {
      unknownFieldsInitializerSnippet = `
        if (message._unknownFields === undefined ${withOrMaybeCheckIsNull(options, `message._unknownFields`)}) {
          message._unknownFields = {};
        }
      `;
    }

    chunks.push(code`
      const buf = reader.skip(tag & 7);

      ${unknownFieldsInitializerSnippet}
      const list = message._unknownFields${maybeNonNullAssertion}[tag];

      if (list === undefined ${withOrMaybeCheckIsNull(options, `message._unknownFields`)}) {
        message._unknownFields${maybeNonNullAssertion}[tag] = [buf];
      } else {
        list.push(buf);
      }
    `);
  } else {
    chunks.push(code`
        reader.skip(tag & 7);
    `);
  }

  // and then wrap up the while/return
  chunks.push(code`}`);
  // A map entry can leave out a value that is an empty message. An empty `google.protobuf.Value` is undefined,
  // and a `mongodb.ObjectId` cannot be empty.
  const valueField = messageDesc.options?.mapEntry ? messageDesc.field.find((f) => f.number === 2) : undefined;
  const canBeLeftOut =
    valueField &&
    isMessage(valueField) &&
    !isAnyValueType(valueField) &&
    !(isObjectId(valueField) && options.useMongoObjectId);
  if (canBeLeftOut) {
    chunks.push(code`message.value ??= ${getDecodeReadSnippet(ctx, valueField, "0")};`);
  }
  chunks.push(code`return message;`);
  chunks.push(code`
      } finally {
        (reader as any).__tsProtoDecodeDepth = previousRecursionDepth;
      }
    }
  `);
  return joinCode(chunks, { on: "\n" });
}

/**
 * Returns the condition for a map value to be present.
 *
 * In a `google.protobuf.Value`, `null` is the JSON null, so it is kept with `useNullAsOptional` as well.
 */
function mapValueIsSetCheck(options: Options, valueField: FieldDescriptorProto, place: string): string {
  const maybeNotNull = isAnyValueType(valueField) ? "" : withAndMaybeCheckIsNotNull(options, place);
  return `${place} !== undefined ${maybeNotNull}`;
}

/** Returns a generic writer.doSomething based on the basic type */
function getEncodeWriteSnippet(ctx: Context, field: FieldDescriptorProto): (place: string, placeAlt?: string) => Code {
  const { options, utils } = ctx;
  if (isEnum(field) && options.stringEnums) {
    const tag = ((field.number << 3) | basicWireType(field.type)) >>> 0;
    const toNumber = getEnumMethod(ctx, field.typeName, "ToNumber");
    return (place) => code`writer.uint32(${tag}).${toReaderCall(field)}(${toNumber}(${place}))`;
  } else if (isLong(field) && options.forceLong === LongOption.BIGINT) {
    const tag = ((field.number << 3) | basicWireType(field.type)) >>> 0;
    const fieldType = toReaderCall(field);
    // A jstype field holds a string or number, so it becomes a bigint before the range check
    const toBigInt = (place: string) => (isJsTypeFieldOption(options, field) ? `BigInt(${place})` : place);
    switch (fieldType) {
      case "int64":
      case "sint64":
      case "sfixed64":
        return (place, placeAlt) => {
          const value = toBigInt(place);
          return code`if (BigInt.asIntN(64, ${value}) !== ${toBigInt(placeAlt ?? place)}) {
            throw new ${utils.globalThis}.Error('value provided for field ${value} of type ${fieldType} too large');
          }
          writer.uint32(${tag}).${toReaderCall(field)}(${value})`;
        };
      case "uint64":
      case "fixed64":
        return (place, placeAlt) => {
          const value = toBigInt(place);
          return code`if (BigInt.asUintN(64, ${value}) !== ${toBigInt(placeAlt ?? place)}) {
            throw new ${utils.globalThis}.Error('value provided for field ${value} of type ${fieldType} too large');
          }
          writer.uint32(${tag}).${toReaderCall(field)}(${value})`;
        };
      default:
        throw new Error(`unexpected BigInt type: ${fieldType}`);
    }
  } else if (isScalar(field) || isEnum(field)) {
    const tag = ((field.number << 3) | basicWireType(field.type)) >>> 0;
    if (isLong(field) && options.forceLong === LongOption.LONG) {
      return (place) => code`writer.uint32(${tag}).${toReaderCall(field)}(${place}.toString())`;
    }
    return (place) => code`writer.uint32(${tag}).${toReaderCall(field)}(${place})`;
  } else if (isObjectId(field) && options.useMongoObjectId) {
    const tag = ((field.number << 3) | 2) >>> 0;
    const type = basicTypeName(ctx, field, { keepValueType: true });
    return (place) => code`${type}.encode(${utils.toProtoObjectId}(${place}), writer.uint32(${tag}).fork()).join()`;
  } else if (
    isTimestamp(field) &&
    (options.useDate === DateOption.DATE ||
      options.useDate === DateOption.STRING ||
      options.useDate === DateOption.STRING_NANO ||
      options.useDate === DateOption.TEMPORAL)
  ) {
    const tag = ((field.number << 3) | 2) >>> 0;
    const encode = getMessageMethod(ctx, field.typeName, "encode");
    return (place) => code`${encode}(${utils.toTimestamp}(${place}), writer.uint32(${tag}).fork()).join()`;
  } else if (isValueType(ctx, field)) {
    const maybeTypeField = addTypeToMessages(options) ? `$type: '${field.typeName.slice(1)}',` : "";

    const encode = getMessageMethod(ctx, field.typeName, "encode");
    const wrappedValue = (place: string): Code => {
      if (isAnyValueType(field) || isListValueType(field) || isStructType(field) || isFieldMaskType(field)) {
        return code`${getMessageMethod(ctx, field.typeName, "wrap")}(${place})`;
      }
      return code`{${maybeTypeField} value: ${place}!}`;
    };

    const tag = ((field.number << 3) | 2) >>> 0;
    return (place) => code`${encode}(${wrappedValue(place)}, writer.uint32(${tag}).fork()).join()`;
  } else if (isMessage(field)) {
    const encode = getMessageMethod(ctx, field.typeName, "encode");

    if (field.type == FieldDescriptorProto_Type.TYPE_GROUP) {
      const startTag = ((field.number << 3) | 3) >>> 0,
        endTag = ((field.number << 3) | 4) >>> 0;
      return (place) => code`${encode}(${place}, writer.uint32(${startTag})).uint32(${endTag})`;
    }

    const tag = ((field.number << 3) | 2) >>> 0;
    if (options.useEncodedNestedMessages) {
      // Already-encoded nested children are branded Uint8Arrays; write length-delimited bytes directly.
      return (place) =>
        code`${place} instanceof Uint8Array
          ? writer.uint32(${tag}).bytes(${place})
          : ${encode}(${place}, writer.uint32(${tag}).fork()).join()`;
    }
    return (place) => code`${encode}(${place}, writer.uint32(${tag}).fork()).join()`;
  } else {
    throw new Error(`Unhandled field ${field}`);
  }
}

function generateEmptyEncode(ctx: Context, fullName: string): Code {
  const BinaryWriter = imp("BinaryWriter@@bufbuild/protobuf/wire");

  return code`
  ${messageMethodHead(ctx.options, fullName, "encode")}(
    _: ${fullName},
    writer: ${BinaryWriter} = new ${BinaryWriter}(),
  ): ${BinaryWriter} {
    throw new Error('encode not generated for ${fullName}');
  }
  `;
}

/** Creates a function to encode a message by loop overing the tags. */
function generateEncode(ctx: Context, fullName: string, messageDesc: DescriptorProto): Code {
  const { options, utils, currentFile } = ctx;
  const chunks: Code[] = [];

  const BinaryWriter = imp("BinaryWriter@@bufbuild/protobuf/wire");
  const encodeParamType =
    options.useEncodedNestedMessages && utils.EncodeInput ? code`${utils.EncodeInput}<${fullName}>` : code`${fullName}`;

  // create the basic function declaration
  chunks.push(code`
    ${messageMethodHead(options, fullName, "encode")}(
      ${messageDesc.field.length > 0 || options.unknownFields ? "message" : "_"}: ${encodeParamType},
      writer: ${BinaryWriter} = new ${BinaryWriter}(),
    ): ${BinaryWriter} {
  `);

  const processedOneofs = new Set<number>();
  const oneOfFieldsDict = messageDesc.field
    .filter((field) => isWithinOneOfThatShouldBeUnion(options, field))
    .reduce<{
      [key: number]: FieldDescriptorProto[];
    }>((result, field) => ((result[field.oneofIndex] || (result[field.oneofIndex] = [])).push(field), result), {});

  // then add a case for each field
  messageDesc.field.forEach((field) => {
    const fieldName = getFieldName(field, options);
    const messageProperty = getPropertyAccessor("message", fieldName);

    // get a generic writer.doSomething based on the basic type
    const writeSnippet = getEncodeWriteSnippet(ctx, field);

    const isOptional = isOptionalProperty(field, messageDesc.options, options, currentFile.isProto3Syntax);
    if (isRepeated(field)) {
      if (isMapType(ctx, messageDesc, field)) {
        const mapInfo = detectMapType(ctx, messageDesc, field)!;
        const valueType = mapInfo.valueField;
        const maybeTypeField = addTypeToMessages(options) ? `$type: '${field.typeName.slice(1)}',` : "";
        const entryWriteSnippet = isValueType(ctx, valueType)
          ? code`
              if (${mapValueIsSetCheck(options, valueType, "value")}) {
                ${writeSnippet(`{ ${maybeTypeField} key: key as any, value }`)};
              }
            `
          : writeSnippet(`{ ${maybeTypeField} key: key as any, value }`);
        const useMapType = shouldGenerateJSMapType(ctx, messageDesc, field);
        const optionalAlternative = isOptional ? (useMapType ? " || new Map()" : " || {}") : "";

        if (useMapType) {
          chunks.push(code`
            (${messageProperty}${optionalAlternative}).forEach((value, key) => {
              ${entryWriteSnippet}
            });
          `);
        } else {
          chunks.push(code`
            ${utils.globalThis}.Object.entries(${messageProperty}${optionalAlternative}).forEach(([key, value]: [string, ${mapInfo.valueType}]) => {
              ${entryWriteSnippet}
            });
          `);
        }
      } else if (packedField(field, currentFile.isProto3Syntax) === undefined) {
        const listWriteSnippet = code`
          for (const v of ${messageProperty}) {
            ${writeSnippet("v!")};
          }
        `;
        if (isOptional) {
          chunks.push(code`
            if (${messageProperty} !== undefined ${withAndMaybeCheckIsNotNull(options, messageProperty)} && ${messageProperty}.length !== 0) {
              ${listWriteSnippet}
            }
          `);
        } else {
          chunks.push(listWriteSnippet);
        }
      } else if (isEnum(field) && options.stringEnums) {
        // This is a lot like the `else` clause, but we wrap `fooToNumber` around it.
        // Ideally we'd reuse `writeSnippet` here, but `writeSnippet` has the `writer.uint32(tag)`
        // embedded inside of it, and we want to drop that so that we can encode it packed
        // (i.e. just one tag and multiple values).
        const tag = ((field.number << 3) | 2) >>> 0;
        const toNumber = getEnumMethod(ctx, field.typeName, "ToNumber");
        const listWriteSnippet = code`
          writer.uint32(${tag}).fork();
          for (const v of ${messageProperty}) {
            writer.${toReaderCall(field)}(${toNumber}(v));
          }
          writer.join();
        `;
        if (isOptional) {
          chunks.push(code`
            if (${messageProperty} !== undefined ${withAndMaybeCheckIsNotNull(options, messageProperty)} && ${messageProperty}.length !== 0) {
              ${listWriteSnippet}
            }
          `);
        } else {
          // A packed field with no elements must not be written, not even its tag and length.
          chunks.push(code`
            if (${messageProperty}.length !== 0) {
              ${listWriteSnippet}
            }
          `);
        }
      } else {
        // Ideally we'd reuse `writeSnippet` but it has tagging embedded inside of it.
        const tag = ((field.number << 3) | 2) >>> 0;
        const rhs = (x: string) => (isLong(field) && options.forceLong === LongOption.LONG ? `${x}.toString()` : x);
        let listWriteSnippet = code`
          writer.uint32(${tag}).fork();
          for (const v of ${messageProperty}) {
            writer.${toReaderCall(field)}(${rhs("v")});
          }
          writer.join();
        `;

        if (isLong(field) && options.forceLong === LongOption.BIGINT) {
          const fieldType = toReaderCall(field);
          const element = isJsTypeFieldOption(options, field) ? "BigInt(v)" : "v";
          switch (fieldType) {
            case "int64":
            case "sint64":
            case "sfixed64":
              listWriteSnippet = code`
                writer.uint32(${tag}).fork();
                for (const v of ${messageProperty}) {
                  if (BigInt.asIntN(64, ${element}) !== ${element}) {
                    throw new ${
                      utils.globalThis
                    }.Error('a value provided in array field ${fieldName} of type ${fieldType} is too large');
                  }
                  writer.${toReaderCall(field)}(${element});
                }
                writer.join();
              `;
              break;
            case "uint64":
            case "fixed64":
              listWriteSnippet = code`
                writer.uint32(${tag}).fork();
                for (const v of ${messageProperty}) {
                  if (BigInt.asUintN(64, ${element}) !== ${element}) {
                    throw new ${
                      utils.globalThis
                    }.Error('a value provided in array field ${fieldName} of type ${fieldType} is too large');
                  }
                  writer.${toReaderCall(field)}(${element});
                }
                writer.join();
              `;
              break;
            default:
              throw new Error(`unexpected BigInt type: ${fieldType}`);
          }
        }
        if (isOptional) {
          chunks.push(code`
            if (${messageProperty} !== undefined ${withAndMaybeCheckIsNotNull(
              options,
              messageProperty,
            )} && ${messageProperty}.length !== 0) {
              ${listWriteSnippet}
            }
          `);
        } else {
          // A packed field with no elements must not be written, not even its tag and length.
          chunks.push(code`
            if (${messageProperty}.length !== 0) {
              ${listWriteSnippet}
            }
          `);
        }
      }
    } else if (isWithinOneOfThatShouldBeUnion(options, field)) {
      if (!processedOneofs.has(field.oneofIndex)) {
        processedOneofs.add(field.oneofIndex);

        const oneofNameWithMessage = getPropertyAccessor(
          "message",
          maybeSnakeToCamel(messageDesc.oneofDecl[field.oneofIndex].name, options),
        );
        chunks.push(code`switch (${oneofNameWithMessage}?.$case) {`);
        for (const oneOfField of oneOfFieldsDict[field.oneofIndex]) {
          const writeSnippet = getEncodeWriteSnippet(ctx, oneOfField);
          const oneOfFieldName = getFieldName(oneOfField, ctx.options);
          const oneOfValue = getPropertyAccessor(oneofNameWithMessage, oneofValueName(oneOfFieldName, ctx.options));
          // `wrap` doesn't accept the `undefined` or `null` that is part of the declared type
          const nonNull =
            isFieldMaskType(oneOfField) ||
            (options.useNullAsOptional && (isStructType(oneOfField) || isListValueType(oneOfField)))
              ? "!"
              : "";
          chunks.push(code`case ${JSON.stringify(oneOfFieldName)}:
            ${writeSnippet(`${oneOfValue}${nonNull}`)};
            break;`);
        }
        chunks.push(code`}`);
      }
    } else if (isWithinOneOf(field)) {
      // Oneofs don't have a default value check b/c they need to denote which-oneof presence
      chunks.push(code`
        if (${messageProperty} !== undefined ${withAndMaybeCheckIsNotNull(options, messageProperty)}) {
          ${writeSnippet(`${messageProperty}`)};
        }
      `);
    } else if (isMessage(field)) {
      const isMapValue = messageDesc.options?.mapEntry && field.number === 2;
      const check = isMapValue
        ? mapValueIsSetCheck(options, field, messageProperty)
        : `${messageProperty} !== undefined ${withAndMaybeCheckIsNotNull(options, messageProperty)}`;
      chunks.push(code`
        if (${check}) {
          ${writeSnippet(`${messageProperty}`)};
        }
      `);
    } else if (isScalar(field) || isEnum(field)) {
      const body = writeSnippet(`${messageProperty}`);
      // Proto2 required fields and enums without a zero member must preserve their values on the wire.
      const encodeDefault =
        !currentFile.isProto3Syntax &&
        (field.label === FieldDescriptorProto_Label.LABEL_REQUIRED || isEnumWithNoZeroValue(ctx, field));
      const check = encodeDefault
        ? code`${messageProperty} !== undefined ${withAndMaybeCheckIsNotNull(options, messageProperty)}`
        : notDefaultCheck(ctx, field, messageDesc.options, `${messageProperty}`);

      chunks.push(code`
        if (${check}) {
          ${body};
        }
      `);
    } else {
      chunks.push(code`${writeSnippet(`${messageProperty}`)};`);
    }
  });

  if (options.unknownFields) {
    chunks.push(code`if (message._unknownFields !== undefined) {
      for (const [key, values] of ${utils.globalThis}.Object.entries(message._unknownFields)) {
        const tag = parseInt(key, 10);
        for (const value of values) {
          writer.uint32(tag).raw(value);
        }
      }
    }`);
  }

  chunks.push(code`return writer;`);
  chunks.push(code`}`);
  return joinCode(chunks, { on: "\n" });
}

function generateEncodeBytes(ctx: Context, fullName: string): Code {
  const { options, utils } = ctx;
  const encodeFn = localMessageMethod(options, fullName, "encode");
  return code`
    ${messageMethodHead(options, fullName, "encodeBytes")}(
      message: ${utils.EncodeInput}<${fullName}>,
    ): ${utils.EncodedMessage}<${fullName}> {
      return ${encodeFn}(message).finish() as ${utils.EncodedMessage}<${fullName}>;
    }
  `;
}

function generateSetExtension(ctx: Context, fullName: string) {
  return code`
    ${messageMethodHead(ctx.options, fullName, "setExtension")} <T> (message: ${fullName}, extension: ${ctx.utils.Extension}<T>, value: T): void {
      const encoded = extension.encode!(value);

      if (message._unknownFields !== undefined) {
        delete message._unknownFields[extension.tag];

        if (extension.singularTag !== undefined) {
          delete message._unknownFields[extension.singularTag];
        }
        if (extension.packedTag !== undefined) {
          delete message._unknownFields[extension.packedTag];
        }
      }

      if (encoded.length !== 0) {
        if (message._unknownFields === undefined) {
          message._unknownFields = {};
        }

        message._unknownFields[extension.tag] = encoded;
      }
    }
  `;
}

function generateGetExtension(ctx: Context, fullName: string) {
  return code`
    ${messageMethodHead(ctx.options, fullName, "getExtension")} <T> (message: ${fullName}, extension: ${ctx.utils.Extension}<T>): T | undefined {
      let results: T | undefined = undefined;

      if (message._unknownFields === undefined) {
        return undefined;
      }

      let list = message._unknownFields[extension.tag];

      if (list !== undefined) {
        results = extension.decode!(extension.tag, list);
      }

      if (extension.singularTag === undefined ||
          extension.packedTag === undefined) {
        return results;
      }

      const nonDefaultTag = (extension.singularTag === extension.tag) ?
          extension.packedTag : extension.singularTag;
      list = message._unknownFields[nonDefaultTag];

      if (list !== undefined) {
        const results2 = extension.decode!(nonDefaultTag, list);

        if (results !== undefined && (results as any).length !== 0) {
          results = (results as any).concat(results2);
        } else {
          results = results2;
        }
      }

      return results;
    }
  `;
}

function generateExtension(ctx: Context, message: DescriptorProto | undefined, extension: FieldDescriptorProto) {
  const type = toTypeName(ctx, message, extension);
  const { currentFile } = ctx;
  const packedTag =
    isRepeated(extension) && packedType(extension.type) !== undefined ? ((extension.number << 3) | 2) >>> 0 : undefined;
  const singularTag = ((extension.number << 3) | basicWireType(extension.type)) >>> 0;
  const packed = isRepeated(extension) && packedField(extension, currentFile.isProto3Syntax);
  const tag = packed ? packedTag : singularTag;

  const chunks: Code[] = [];

  chunks.push(code`{`);

  chunks.push(code`number: ${extension.number},`);
  chunks.push(code`tag: ${tag},`);

  if (packedTag !== undefined) {
    chunks.push(code`singularTag: ${singularTag},`);
    chunks.push(code`packedTag: ${packedTag},`);
  }
  chunks.push(code`repeated: ${extension.label == FieldDescriptorProto_Label.LABEL_REPEATED},`);
  chunks.push(code`packed: ${extension.options?.packed ? true : false},`);

  const BinaryReader = imp("BinaryReader@@bufbuild/protobuf/wire");
  const BinaryWriter = imp("BinaryWriter@@bufbuild/protobuf/wire");

  if (
    ctx.options.outputEncodeMethods === true ||
    ctx.options.outputEncodeMethods === "encode-only" ||
    ctx.options.outputEncodeMethods === "encode-no-creation"
  ) {
    chunks.push(code`
      encode: (value: ${type}): Uint8Array[] => {
        const encoded: Uint8Array[] = [];
    `);

    function getEncodeSnippet(ctx: Context, field: FieldDescriptorProto): (place: string) => Code {
      const { options, utils } = ctx;

      if (isEnum(field) && options.stringEnums) {
        const toNumber = getEnumMethod(ctx, field.typeName, "ToNumber");
        return (place) => code`writer.${toReaderCall(field)}(${toNumber}(${place}))`;
      } else if (isLong(field) && options.forceLong === LongOption.BIGINT) {
        return (place) => code`writer.${toReaderCall(field)}(${place}.toString())`;
      } else if (isScalar(field) || isEnum(field)) {
        if (isLong(field) && options.forceLong === LongOption.LONG) {
          return (place) => code`writer.${toReaderCall(field)}(${place}.toString())`;
        } else {
          return (place) => code`writer.${toReaderCall(field)}(${place})`;
        }
      } else if (isObjectId(field) && options.useMongoObjectId) {
        const type = basicTypeName(ctx, field, { keepValueType: true });

        return (place) => code`${type}.encode(${utils.toProtoObjectId}(${place}), writer.fork()).join()`;
      } else if (
        isTimestamp(field) &&
        (options.useDate === DateOption.DATE ||
          options.useDate === DateOption.STRING ||
          options.useDate === DateOption.STRING_NANO ||
          options.useDate === DateOption.TEMPORAL)
      ) {
        const encode = getMessageMethod(ctx, field.typeName, "encode");
        return (place) => code`${encode}(${utils.toTimestamp}(${place}), writer.fork()).join()`;
      } else if (isValueType(ctx, field)) {
        const maybeTypeField = addTypeToMessages(options) ? `$type: '${field.typeName.slice(1)}',` : "";

        const encode = getMessageMethod(ctx, field.typeName, "encode");
        const wrappedValue = (place: string): Code => {
          if (isAnyValueType(field) || isListValueType(field) || isStructType(field) || isFieldMaskType(field)) {
            return code`${getMessageMethod(ctx, field.typeName, "wrap")}(${place}!)`;
          }
          return code`{${maybeTypeField} value: ${place}!}`;
        };

        return (place) => code`${encode}(${wrappedValue(place)}, writer.fork()).join()`;
      } else if (isMessage(field)) {
        const encode = getMessageMethod(ctx, field.typeName, "encode");

        if (field.type == FieldDescriptorProto_Type.TYPE_GROUP) {
          const endTag = ((field.number << 3) | 4) >>> 0;
          return (place) => code`${encode}(${place}, writer).uint32(${endTag})`;
        }

        return (place) => code`${encode}(${place}, writer.fork()).join()`;
      } else {
        throw new Error(`Unhandled field ${field}`);
      }
    }

    const writeSnippet = getEncodeSnippet(ctx, extension);

    if (isRepeated(extension)) {
      if (!packed) {
        chunks.push(code`
          for (const v of value) {
            const writer = new ${BinaryWriter}();
            ${writeSnippet("v")};
            encoded.push(writer.finish());
          }
        `);
      } else {
        const rhs = (x: string) =>
          isLong(extension) && ctx.options.forceLong === LongOption.LONG ? `${x}.toString()` : x;

        chunks.push(code`
          const writer = new ${BinaryWriter};
          writer.fork();
          for (const v of value) {
            ${writeSnippet(rhs("v"))};
          }
          writer.join();
          encoded.push(writer.finish());
        `);
      }
    } else if (isScalar(extension) || isEnum(extension)) {
      chunks.push(code`
        if (${notDefaultCheck(ctx, extension, message?.options, "value")}) {
          const writer = new ${BinaryWriter};
          ${writeSnippet("value")};
          encoded.push(writer.finish());
        }
      `);
    } else {
      chunks.push(code`
        const writer = new ${BinaryWriter};
        ${writeSnippet("value")};
        encoded.push(writer.finish());
      `);
    }

    chunks.push(code`
        return encoded;
      },
    `);
  }

  if (ctx.options.outputEncodeMethods === true || ctx.options.outputEncodeMethods === "decode-only") {
    chunks.push(code`decode: (tag: number, input: Uint8Array[]): ${type} => {`);

    // get a generic 'reader.doSomething' bit that is specific to the basic type
    const readSnippet = getDecodeReadSnippet(ctx, extension);

    if (isRepeated(extension)) {
      chunks.push(code`const values: ${type} = [];`);

      // start loop over all buffers
      chunks.push(code`
        for (const buffer of input) {
          const reader = new ${BinaryReader}(buffer);
      `);

      if (packedTag === undefined) {
        chunks.push(code`
          values.push(${readSnippet});
        `);
      } else {
        chunks.push(code`
          if (tag == ${packedTag}) {
            const end2 = reader.uint32() + reader.pos;
            while (reader.pos < end2) {
              values.push(${readSnippet});
            }
          } else {
            values.push(${readSnippet});
          }
        `);
      }

      chunks.push(code`
          }

          return values;
        },
      `);
    } else {
      // pick the last entry, since it overrides all previous entries if not repeated
      chunks.push(code`
          const reader = new ${BinaryReader}(input[input.length -1] ?? ${ctx.utils.fail}());
          return ${readSnippet};
        },
      `);
    }
  }

  chunks.push(code`}`);

  return {
    name: maybeSnakeToCamel(extension.name, ctx.options),
    type,
    extensionInfo: joinCode(chunks, { on: "\n" }),
  };
}

/** Converts the JSON of a wrapper type, such as `google.protobuf.Int64Value`, to the unwrapped value. */
function valueTypeFromJson(ctx: Context, field: FieldDescriptorProto, from: string): Code {
  const { options } = ctx;
  const valueType = valueTypeName(ctx, field.typeName)!;
  if (isLongValueType(field) && options.forceLong === LongOption.LONG) {
    const unsigned = isUnsignedLong(field) ? ", true" : "";
    return code`${capitalize(valueType.toCodeString([]))}.fromValue(${ctx.utils.int64FromJson}(${from})${unsigned})`;
  } else if (isLongValueType(field) && options.forceLong === LongOption.BIGINT) {
    return code`BigInt(${ctx.utils.int64FromJson}(${from}))`;
  } else if (isLongValueType(field) && options.forceLong === LongOption.STRING) {
    return code`${ctx.utils.globalThis}.String(${ctx.utils.int64FromJson}(${from}))`;
  } else if (isBytesValueType(field)) {
    // BytesValue is a base64 string in JSON, like a plain `bytes` field.
    if (options.env === EnvOption.NODE) {
      return code`Buffer.from(${ctx.utils.bytesFromBase64}(${from}))`;
    }
    return code`${ctx.utils.bytesFromBase64}(${from})`;
  } else {
    return code`${ctx.utils.globalThis}.${capitalize(valueType.toCodeString([]))}(${from})`;
  }
}

/**
 * Every object inherits `constructor`, `toString` and a few others, so for messages with a field of such a name,
 * `object.constructor` is set even when the field is not. Reading from a copy without a prototype avoids that.
 */
function dropInheritedProperties(ctx: Context, messageDesc: DescriptorProto): Code {
  const { options, utils } = ctx;
  const isInherited = messageDesc.field.some((field) =>
    [getFieldName(field, options), getFieldJsonName(field, options), field.name].some((name) => name in {}),
  );
  return isInherited
    ? code`object = ${utils.globalThis}.Object.assign(${utils.globalThis}.Object.create(null), object);`
    : code``;
}

/** Whether `field` is a 64-bit wrapper type unwrapped to a `Long` or `bigint`, which JSON writes as a string. */
function isLongValueTypeAsObject(options: Options, field: FieldDescriptorProto): boolean {
  return isLongValueType(field) && (options.forceLong === LongOption.LONG || options.forceLong === LongOption.BIGINT);
}

/**
 * Creates a function to decode a message from JSON.
 *
 * This is very similar to decode, we loop through looking for properties, with
 * a few special cases for https://developers.google.com/protocol-buffers/docs/proto3#json.
 * */
function generateFromJson(ctx: Context, fullName: string, fullTypeName: string, messageDesc: DescriptorProto): Code {
  const { options, utils, currentFile } = ctx;
  const chunks: Code[] = [];

  if (fullTypeName === "google.protobuf.Any" && useCanonicalAnyJson(options)) {
    return generateCanonicalAnyFromJson(ctx, fullName, messageDesc);
  }

  // These messages already wrap plain JSON, including null for Value. Only ListValue has an unambiguous
  // legacy object form: a Struct or Value may itself contain a key named "fields" or "stringValue".
  if (isStructWrapper(fullTypeName)) {
    const input = isListValueTypeName(fullTypeName)
      ? code`${utils.globalThis}.Array.isArray(object) ? object : object?.values`
      : isStructTypeName(fullTypeName)
        ? code`object ?? {}`
        : code`object`;
    return code`
      ${messageMethodHead(options, fullName, "fromJSON")}(object: any): ${fullName} {
        return ${localMessageMethod(options, fullName, "wrap")}(${input});
      }
    `;
  }

  // Handle Duration string format as a special case
  if (fullTypeName === "google.protobuf.Duration") {
    let parseSeconds: Code;
    switch (ctx.options.forceLong) {
      case LongOption.BIGINT:
        parseSeconds = code`negative && secondsStr !== "0" ? -BigInt(secondsStr) : BigInt(secondsStr)`;
        break;
      case LongOption.LONG:
        // Long.fromString handles the sign internally, including the asymmetric i64 min case.
        parseSeconds = code`${utils.Long}.fromString(negative ? "-" + secondsStr : secondsStr)`;
        break;
      case LongOption.STRING:
        parseSeconds = code`negative && secondsStr !== "0" ? "-" + secondsStr : secondsStr`;
        break;
      case LongOption.NUMBER:
      default:
        parseSeconds = code`negative && secondsStr !== "0" ? -Number(secondsStr) : Number(secondsStr)`;
        break;
    }
    const typeField = addTypeToMessages(options)
      ? options.outputStandaloneFunctions
        ? code`$type: '${fullTypeName}', `
        : code`$type: ${fullName}.$type, `
      : code``;
    const parseDurationString = code`
      if (!object.endsWith("s")) throw new Error("Invalid duration string");
      const body = object.slice(0, -1);
      const negative = body.startsWith("-");
      const unsigned = negative ? body.slice(1) : body;
      const dot = unsigned.indexOf(".");
      const secondsStr = dot < 0 ? unsigned : unsigned.slice(0, dot);
      const fracStr = dot < 0 ? "" : unsigned.slice(dot + 1);
      if (secondsStr.length === 0) throw new Error("Invalid duration string");
      const seconds = ${parseSeconds};
      const nanosAbs = fracStr === "" ? 0 : Number(fracStr.padEnd(9, "0").slice(0, 9));
      const nanos = negative && nanosAbs !== 0 ? -nanosAbs : nanosAbs;
      return { ${typeField}seconds, nanos };
    `;
    if (ctx.options.useDuration === DurationOption.STRING) {
      return code`
        ${messageMethodHead(options, fullName, "fromJSON")}(object: string): ${fullName} {
          ${parseDurationString}
        }
      `;
    }
    // The canonical JSON of a Duration is a string ending in "s"; the object form is still accepted.
    chunks.push(code`
      ${messageMethodHead(options, fullName, "fromJSON")}(object: any): ${fullName} {
        if (typeof object === "string") {
          ${parseDurationString}
        }
        return {
    `);
  } else if (fullTypeName === "google.protobuf.Timestamp") {
    // The canonical JSON of a Timestamp is an RFC 3339 string; the object form is still accepted.
    chunks.push(code`
      ${messageMethodHead(options, fullName, "fromJSON")}(object: any): ${fullName} {
        if (typeof object === "string") {
          return ${localMessageMethod(options, fullName, "fromJSON")}(${utils.timestampFromJson}(object));
        }
        return {
    `);
  } else {
    // Older versions wrote { value: ... }. Wrap plain scalars so the same field parser can read both forms.
    const wrapScalar = isScalarWrapper(`.${fullTypeName}`)
      ? code`if (!${utils.isObject}(object)) object = { value: object };`
      : code``;
    chunks.push(code`
      ${messageMethodHead(options, fullName, "fromJSON")}(${messageDesc.field.length > 0 ? "object" : "_"}: any): ${fullName} {
        ${wrapScalar}${dropInheritedProperties(ctx, messageDesc)}
        return {
    `);
  }

  if (addTypeToMessages(options)) {
    chunks.push(options.outputStandaloneFunctions ? code`$type: '${fullTypeName}',` : code`$type: ${fullName}.$type,`);
  }

  const oneofFieldsCases = messageDesc.oneofDecl.map((oneof, oneofIndex) =>
    messageDesc.field.filter(isWithinOneOf).filter((field) => field.oneofIndex === oneofIndex),
  );

  const canonicalFromJson: { [key: string]: { [field: string]: (from: string) => Code } } = {
    ["google.protobuf.FieldMask"]: {
      paths: (from: string) => code`typeof(${from}) === 'string'
        ? ${from}.split(",").filter(${ctx.utils.globalThis}.Boolean).map((p: string) => p.replace(/([a-z0-9])([A-Z])/g, (_: string, prev: string, c: string) => prev + '_' + c.toLowerCase()))
        : ${ctx.utils.globalThis}.Array.isArray(${from}?.paths)
        ? ${from}.paths.map(${ctx.utils.globalThis}.String)
        : []`,
    },
  };

  // add a check for each incoming field
  messageDesc.field.forEach((field) => {
    const fieldName = getFieldName(field, options);
    const fieldKey = safeAccessor(fieldName);
    const jsonName = getFieldJsonName(field, options);
    const jsonProperty = getPropertyAccessor("object", jsonName);
    const jsonPropertyOptional = getPropertyAccessor("object", jsonName, true);

    // get code that extracts value from incoming object
    const readSnippet = (from: string): Code => {
      if (isEnum(field)) {
        const fromJson = getEnumMethod(ctx, field.typeName, "FromJSON");
        return code`${fromJson}(${from})`;
      } else if (isPrimitive(field)) {
        // Convert primitives using the String(value)/Number(value)/bytesFromBase64(value)
        if (isBytes(field)) {
          if (options.env === EnvOption.NODE) {
            return code`Buffer.from(${utils.bytesFromBase64}(${from}))`;
          } else {
            return code`${utils.bytesFromBase64}(${from})`;
          }
        } else if (isLong(field) && isJsTypeFieldOption(options, field)) {
          const fieldType = getFieldOptionsJsType(field, ctx.options) ?? field.type;
          const cstr = capitalize(
            basicTypeName(ctx, { ...field, type: fieldType }, { keepValueType: true }).toCodeString([]),
          );
          if (cstr === "Number") {
            return code`${utils.globalThis}.${cstr}(${from})`;
          }
          return code`${utils.globalThis}.${cstr}(${utils.int64FromJson}(${from}))`;
        } else if (isLong(field) && options.forceLong === LongOption.LONG) {
          const cstr = capitalize(basicTypeName(ctx, field, { keepValueType: true }).toCodeString([]));
          return code`${cstr}.fromValue(${utils.int64FromJson}(${from})${isUnsignedLong(field) ? ", true" : ""})`;
        } else if (isLong(field) && options.forceLong === LongOption.BIGINT) {
          return code`BigInt(${utils.int64FromJson}(${from}))`;
        } else if (isLong(field) && options.forceLong === LongOption.STRING) {
          return code`${utils.globalThis}.String(${utils.int64FromJson}(${from}))`;
        } else {
          const cstr = capitalize(basicTypeName(ctx, field, { keepValueType: true }).toCodeString([]));
          return code`${utils.globalThis}.${cstr}(${from})`;
        }
      } else if (isObjectId(field) && options.useMongoObjectId) {
        return code`${utils.fromJsonObjectId}(${from})`;
      } else if (
        isTimestamp(field) &&
        (options.useDate === DateOption.STRING || options.useDate === DateOption.STRING_NANO)
      ) {
        return code`${utils.globalThis}.String(${from})`;
      } else if (
        isTimestamp(field) &&
        (options.useDate === DateOption.DATE ||
          options.useDate === DateOption.TEMPORAL ||
          options.useDate === DateOption.TIMESTAMP)
      ) {
        return code`${utils.fromJsonTimestamp}(${from})`;
      } else if (isAnyValueType(field) || isStructType(field)) {
        return code`${from}`;
      } else if (isFieldMaskType(field)) {
        const unwrap = getMessageMethod(ctx, field.typeName, "unwrap");
        const fromJson = getMessageMethod(ctx, field.typeName, "fromJSON");
        return code`${unwrap}(${fromJson}(${from}))`;
      } else if (isListValueType(field)) {
        return code`[...${from}]`;
      } else if (isValueType(ctx, field)) {
        return valueTypeFromJson(ctx, field, from);
      } else if (isMessage(field)) {
        if (isRepeated(field) && isMapType(ctx, messageDesc, field)) {
          const { valueField, valueType } = detectMapType(ctx, messageDesc, field)!;
          if (isPrimitive(valueField)) {
            // TODO Can we not copy/paste this from ^?
            if (isBytes(valueField)) {
              if (options.env === EnvOption.NODE) {
                return code`Buffer.from(${utils.bytesFromBase64}(${from} as string))`;
              } else {
                return code`${utils.bytesFromBase64}(${from} as string)`;
              }
            } else if (isLong(valueField) && options.forceLong === LongOption.LONG) {
              return code`Long.fromValue(${utils.int64FromJson}(${from}) as Long | string${isUnsignedLong(valueField) ? ", true" : ""})`;
            } else if (isLong(valueField) && options.forceLong === LongOption.BIGINT) {
              return code`BigInt(${utils.int64FromJson}(${from}) as string | number | bigint | boolean)`;
            } else if (isLong(valueField) && options.forceLong === LongOption.STRING) {
              return code`${utils.globalThis}.String(${utils.int64FromJson}(${from}))`;
            } else if (isEnum(valueField)) {
              const fromJson = getEnumMethod(ctx, valueField.typeName, "FromJSON");
              return code`${fromJson}(${from})`;
            } else {
              const cstr = capitalize(valueType.toCodeString([]));
              return code`${utils.globalThis}.${cstr}(${from})`;
            }
          } else if (isObjectId(valueField) && options.useMongoObjectId) {
            return code`${utils.fromJsonObjectId}(${from})`;
          } else if (
            isTimestamp(valueField) &&
            (options.useDate === DateOption.STRING || options.useDate === DateOption.STRING_NANO)
          ) {
            return code`${utils.globalThis}.String(${from})`;
          } else if (
            isTimestamp(valueField) &&
            (options.useDate === DateOption.DATE ||
              options.useDate === DateOption.TEMPORAL ||
              options.useDate === DateOption.TIMESTAMP)
          ) {
            return code`${utils.fromJsonTimestamp}(${from})`;
          } else if (isBytesValueType(valueField)) {
            return code`${utils.isSet}(${from}) ? ${valueTypeFromJson(ctx, valueField, from)} : ${nullOrUndefined(options)}`;
          } else if (isLongValueType(valueField)) {
            return valueTypeFromJson(ctx, valueField, from);
          } else if (isFieldMaskType(valueField)) {
            const unwrap = getMessageMethod(ctx, valueField.typeName, "unwrap");
            const fromJson = getMessageMethod(ctx, valueField.typeName, "fromJSON");
            return code`${utils.isSet}(${from}) ? ${unwrap}(${fromJson}(${from})) : ${nullOrUndefined(options)}`;
          } else if (isAnyValueType(valueField) || isListValueType(valueField) || isStructType(valueField)) {
            return code`${from} as ${valueType}`;
          } else if (isValueType(ctx, valueField)) {
            return code`${utils.isSet}(${from}) ? ${valueTypeFromJson(ctx, valueField, from)} : ${nullOrUndefined(options)}`;
          } else if (isAnyValueType(valueField)) {
            return code`${from}`;
          } else {
            return code`${getMessageMethod(ctx, valueField.typeName, "fromJSON")}(${from})`;
          }
        } else {
          return code`${getMessageMethod(ctx, field.typeName, "fromJSON")}(${from})`;
        }
      } else {
        throw new Error(`Unhandled field ${field}`);
      }
    };

    // `null` is the JSON value of google.protobuf.NullValue, and of a google.protobuf.Value holding it,
    // so it marks the field as set rather than absent
    const isPresent = (from: string): Code =>
      isNullValueType(field) || isAnyValueType(field) ? code`${from} !== undefined` : code`${ctx.utils.isSet}(${from})`;

    const noDefaultValue =
      !options.initializeFieldsAsUndefined &&
      isOptionalProperty(field, messageDesc.options, options, currentFile.isProto3Syntax);

    // if the protoJsonFormat option is enabled and the field name is different from the json name, we need to
    // accept both formats in the fromJSON method.
    let protoJsonComparison = code``;
    // and then use the snippet to handle repeated fields if necessary
    if (canonicalFromJson[fullTypeName]?.[fieldName]) {
      chunks.push(code`${fieldName}: ${canonicalFromJson[fullTypeName][fieldName]("object")},`);
    } else if (isRepeated(field)) {
      if (isMapType(ctx, messageDesc, field)) {
        const mapInfo = detectMapType(ctx, messageDesc, field)!;
        const fieldType = toTypeName(ctx, messageDesc, field);
        const i = convertFromObjectKey(ctx, messageDesc, field, "key");

        if (shouldGenerateJSMapType(ctx, messageDesc, field)) {
          const fallback = noDefaultValue ? nullOrUndefined(options) : "new Map()";

          if (options.protoJsonFormat && field.name !== field.jsonName) {
            const protoJsonProperty = getPropertyAccessor("object", field.name);
            protoJsonComparison = code`
                : ${ctx.utils.isObject}(${protoJsonProperty})
                ? (${
                  ctx.utils.globalThis
                }.Object.entries(${protoJsonProperty}) as [string, any][]).reduce((acc: ${fieldType}, [key, value]: [string, any]) => {
                    acc.set(${i}, ${readSnippet("value")});
                    return acc;
                  }, new Map())
              `;
          }
          chunks.push(code`
            ${fieldKey}: ${ctx.utils.isObject}(${jsonProperty})
              ? (${
                ctx.utils.globalThis
              }.Object.entries(${jsonProperty}) as [string, any][]).reduce((acc: ${fieldType}, [key, value]: [string, any]) => {
                  acc.set(${i}, ${readSnippet("value")});
                  return acc;
                }, new Map())
              ${protoJsonComparison}
              : ${fallback},
          `);
        } else {
          const fallback = noDefaultValue ? nullOrUndefined(options) : "{}";

          if (options.protoJsonFormat && field.name !== field.jsonName) {
            const protoJsonProperty = getPropertyAccessor("object", field.name);
            protoJsonComparison = code`
                 : ${ctx.utils.isObject}(${protoJsonProperty})
                 ? (${
                   ctx.utils.globalThis
                 }.Object.entries(${protoJsonProperty}) as [string, any][]).reduce((acc: ${fieldType}, [key, value]: [string, any]) => {
                     ${ctx.utils.globalThis}.Object.defineProperty(acc, ${i}, {
                       value: ${readSnippet("value")},
                       enumerable: true, configurable: true, writable: true,
                     });
                     return acc;
                   }, {})
               `;
          }
          chunks.push(code`
            ${fieldKey}: ${ctx.utils.isObject}(${jsonProperty})
              ? (${
                ctx.utils.globalThis
              }.Object.entries(${jsonProperty}) as [string, any][]).reduce((acc: ${fieldType}, [key, value]: [string, any]) => {
                  ${ctx.utils.globalThis}.Object.defineProperty(acc, ${i}, {
                    value: ${readSnippet("value")},
                    enumerable: true, configurable: true, writable: true,
                  });
                  return acc;
                }, {})
              ${protoJsonComparison}
              : ${fallback},
          `);
        }
      } else {
        const fallback = noDefaultValue ? nullOrUndefined(options) : "[]";

        const needMap = readSnippet("e").toString() !== code`e`.toString();
        if (!needMap) {
          if (options.protoJsonFormat && field.name !== field.jsonName) {
            const protoJsonProperty = getPropertyAccessor("object", field.name);
            const protoJsonPropertyOptional = getPropertyAccessor("object", field.name, true);
            protoJsonComparison = code` : ${ctx.utils.globalThis}.Array.isArray(${protoJsonPropertyOptional}) ? [...${protoJsonProperty}]`;
          }
          chunks.push(
            code`${fieldKey}: ${ctx.utils.globalThis}.Array.isArray(${jsonPropertyOptional}) ? [...${jsonProperty}] ${protoJsonComparison} : [],`,
          );
        } else {
          // Explicit `any` type required to make TS with noImplicitAny happy. `object` is also `any` here.
          if (options.protoJsonFormat && field.name !== field.jsonName) {
            const protoJsonProperty = getPropertyAccessor("object", field.name);
            const protoJsonPropertyOptional = getPropertyAccessor("object", field.name, true);
            protoJsonComparison = code` : ${
              ctx.utils.globalThis
            }.Array.isArray(${protoJsonPropertyOptional}) ? ${protoJsonProperty}.map((e: any) => ${readSnippet("e")})`;
          }
          chunks.push(code`
            ${fieldKey}: ${
              ctx.utils.globalThis
            }.Array.isArray(${jsonPropertyOptional}) ? ${jsonProperty}.map((e: any) => ${readSnippet(
              "e",
            )}) ${protoJsonComparison} : ${fallback},
          `);
        }
      }
    } else if (isWithinOneOfThatShouldBeUnion(options, field)) {
      const cases = oneofFieldsCases[field.oneofIndex];
      const firstCase = cases[0];
      const lastCase = cases[cases.length - 1];

      if (field === firstCase) {
        const fieldName = maybeSnakeToCamel(messageDesc.oneofDecl[field.oneofIndex].name, options);
        chunks.push(code`${fieldName}: `);
      }

      const valueKey = safeAccessor(oneofValueName(fieldName, options));
      const ternaryIf = isPresent(jsonProperty);
      const ternaryThen = code`{ $case: ${JSON.stringify(fieldName)}, ${valueKey}: ${readSnippet(`${jsonProperty}`)}`;
      chunks.push(code`${ternaryIf} ? ${ternaryThen}} : `);

      if (options.protoJsonFormat && field.name !== field.jsonName) {
        const protoJsonProperty = getPropertyAccessor("object", field.name);
        const ternaryOriginalIf = isPresent(protoJsonProperty);
        const ternaryOriginalThen = code`{ $case: ${JSON.stringify(fieldName)}, ${valueKey}: ${readSnippet(`${protoJsonProperty}`)}`;
        chunks.push(code`${ternaryOriginalIf} ? ${ternaryOriginalThen}} : `);
      }

      if (field === lastCase) {
        chunks.push(code`${nullOrUndefined(options)},`);
      }
    } else if (isAnyValueType(field)) {
      if (options.protoJsonFormat && field.name !== field.jsonName) {
        const protoJsonProperty = getPropertyAccessor("object", field.name);
        const protoJsonPropertyOptional = getPropertyAccessor("object", field.name, true);
        protoJsonComparison = code` : ${isPresent(protoJsonPropertyOptional)} ? ${readSnippet(`${protoJsonProperty}`)}`;
      }
      chunks.push(code`${fieldKey}: ${isPresent(jsonPropertyOptional)}
        ? ${readSnippet(`${jsonProperty}`)}
        ${protoJsonComparison}
        : ${nullOrUndefined(options)},
      `);
    } else if (isStructType(field)) {
      if (options.protoJsonFormat && field.name !== field.jsonName) {
        const protoJsonProperty = getPropertyAccessor("object", field.name);
        protoJsonComparison = code` : ${ctx.utils.isObject}(${protoJsonProperty}) ? ${readSnippet(
          `${protoJsonProperty}`,
        )}`;
      }
      chunks.push(
        code`${fieldKey}: ${ctx.utils.isObject}(${jsonProperty})
          ? ${readSnippet(`${jsonProperty}`)}
          ${protoJsonComparison}
          : ${nullOrUndefined(options)},`,
      );
    } else if (isListValueType(field)) {
      if (options.protoJsonFormat && field.name !== field.jsonName) {
        const protoJsonProperty = getPropertyAccessor("object", field.name);
        protoJsonComparison = code` : ${ctx.utils.globalThis}.Array.isArray(${protoJsonProperty}) ? ${readSnippet(
          `${protoJsonProperty}`,
        )}`;
      }
      chunks.push(code`
        ${fieldKey}: ${ctx.utils.globalThis}.Array.isArray(${jsonProperty})
          ? ${readSnippet(`${jsonProperty}`)}
          ${protoJsonComparison}
          : ${nullOrUndefined(options)},
      `);
    } else {
      const fallback = isWithinOneOf(field) || noDefaultValue ? nullOrUndefined(options) : defaultValue(ctx, field);
      if (options.protoJsonFormat && field.name !== field.jsonName) {
        const protoJsonProperty = getPropertyAccessor("object", field.name);
        protoJsonComparison = code` : ${isPresent(protoJsonProperty)} ? ${readSnippet(`${protoJsonProperty}`)}`;
      }
      chunks.push(code`
        ${fieldKey}: ${isPresent(jsonProperty)} ? ${readSnippet(`${jsonProperty}`)}
        ${protoJsonComparison}
          : ${fallback},
      `);
    }
  });
  // and then wrap up the switch/while/return
  chunks.push(code`};`);
  chunks.push(code`}`);
  return joinCode(chunks, { on: "\n" });
}

function generateCanonicalToJson(
  fullName: string,
  fullProtobufTypeName: string,
  options: Options,
  utils: Utils,
): Code | undefined {
  const { useOptionals, useNullAsOptional, useDuration, useJsonTimestamp, forceLong } = options;
  if (isStructWrapper(fullProtobufTypeName)) {
    return code`
      ${messageMethodHead(options, fullName, "toJSON")}(message: ${fullName}): unknown {
        return ${localMessageMethod(options, fullName, "unwrap")}(message);
      }
    `;
  }
  if (isFieldMaskTypeName(fullProtobufTypeName)) {
    const returnType = useOptionals === "all" ? `string | ${nullOrUndefined({ useNullAsOptional })}` : "string";
    const pathModifier = useOptionals === "all" ? "?" : "";

    return code`
    ${messageMethodHead(options, fullName, "toJSON")}(message: ${fullName}): ${returnType} {
      return message.paths${pathModifier}.map((p: string) => p.replace(/_([a-z0-9])/g, (_: string, c: string) => c.toUpperCase())).join(',');
    }
  `;
  }
  if (
    fullProtobufTypeName === "google.protobuf.Duration" &&
    (options.protoJsonFormat || useDuration === DurationOption.STRING)
  ) {
    const normalize =
      useOptionals === "all" ||
      options.noDefaultsForOptionals ||
      (useDuration === DurationOption.DURATION && forceLong === LongOption.STRING);
    let isNegSeconds: Code;
    let absSeconds: Code;
    switch (forceLong) {
      case LongOption.BIGINT:
        isNegSeconds = code`message.seconds < 0n`;
        absSeconds = code`message.seconds < 0n ? -message.seconds : message.seconds`;
        break;
      case LongOption.LONG:
        // Format via toString rather than negate(); Long.MIN_VALUE.negate() === Long.MIN_VALUE.
        isNegSeconds = code`message.seconds.isNegative()`;
        absSeconds = code`message.seconds.isNegative() ? message.seconds.toString().slice(1) : message.seconds.toString()`;
        break;
      case LongOption.STRING:
        isNegSeconds = code`message.seconds.startsWith("-")`;
        absSeconds = code`message.seconds.startsWith("-") ? message.seconds.slice(1) : message.seconds`;
        break;
      case LongOption.NUMBER:
      default:
        isNegSeconds = code`message.seconds < 0`;
        absSeconds = code`message.seconds < 0 ? -message.seconds : message.seconds`;
        break;
    }
    // For optional fields or string seconds, default missing components and strip leading zeros
    // without converting int64 to number. With zero seconds only the nanos determine the sign.
    const components = normalize
      ? code`
        const seconds = message.seconds?.toString() ?? "0";
        const absSeconds = seconds.replace(/^[+-]?0*/, "") || "0";
        const nanos = message.nanos ?? 0;
        const negative = (seconds.startsWith("-") && absSeconds !== "0") || nanos < 0;
        const sign = negative ? "-" : "";
        const absNanos = nanos < 0 ? -nanos : nanos;`
      : code`
        const negative = ${isNegSeconds} || message.nanos < 0;
        const sign = negative ? "-" : "";
        const absSeconds = ${absSeconds};
        const absNanos = message.nanos < 0 ? -message.nanos : message.nanos;`;
    return code`
    ${messageMethodHead(options, fullName, "toJSON")}(message: ${fullName}): string {
      ${components}
      if (absNanos === 0) return \`\${sign}\${absSeconds}s\`;
      const padded = absNanos.toString().padStart(9, "0");
      const len = absNanos % 1_000_000 === 0 ? 3 : absNanos % 1_000 === 0 ? 6 : 9;
      return \`\${sign}\${absSeconds}.\${padded.slice(0, len)}s\`;
    }
    `;
  }
  if (fullProtobufTypeName === "google.protobuf.Timestamp" && useJsonTimestamp === JsonTimestampOption.RFC3339) {
    const seconds =
      forceLong === LongOption.LONG
        ? code`message.seconds?.toNumber() ?? 0`
        : code`${utils.globalThis}.Number(message.seconds ?? 0)`;
    return code`
    ${messageMethodHead(options, fullName, "toJSON")}(message: ${fullName}): string {
      return ${utils.timestampToJson}(${seconds}, message.nanos ?? 0);
    }
    `;
  }
  return undefined;
}

/** Whether `google.protobuf.Any` gets its canonical `@type` JSON form, see the `anyType` option. */
function useCanonicalAnyJson(options: Options): boolean {
  // Converting the packed message needs the type registry and its encode/decode methods. Without
  // them, Any keeps the `{ typeUrl, value }` form even though `@type` is the default.
  return (
    options.anyType === AnyTypeOption.AT_TYPE && options.outputTypeRegistry && options.outputEncodeMethods === true
  );
}

/** The `type_url` and `value` fields of `google.protobuf.Any`. */
function anyFields(messageDesc: DescriptorProto): [FieldDescriptorProto, FieldDescriptorProto] {
  const typeUrl = messageDesc.field.find((field) => field.number === 1)!;
  const value = messageDesc.field.find((field) => field.number === 2)!;
  return [typeUrl, value];
}

/**
 * The canonical JSON of an `Any` is the JSON of the packed message with an added
 * `"@type"`, or `{"@type", "value"}` for well-known types with their own JSON form.
 */
function generateCanonicalAnyToJson(ctx: Context, fullName: string, messageDesc: DescriptorProto): Code {
  const { options, utils } = ctx;
  const messageTypeRegistry = impFile(options, "messageTypeRegistry@./typeRegistry");
  const [typeUrlField, valueField] = anyFields(messageDesc);
  const typeUrl = getPropertyAccessor("message", getFieldName(typeUrlField, options));
  const value = getPropertyAccessor("message", getFieldName(valueField, options));
  return code`
    ${messageMethodHead(options, fullName, "toJSON")}(message: ${fullName}): unknown {
      const typeUrl = ${typeUrl} ?? "";
      if (typeUrl === "") {
        return {};
      }
      const typeName = typeUrl.slice(typeUrl.lastIndexOf("/") + 1);
      const type = ${messageTypeRegistry}.get(typeName);
      if (type === undefined) {
        throw new ${utils.globalThis}.Error(\`Cannot convert google.protobuf.Any to JSON: unknown type \${typeName}\`);
      }
      const json = type.toJSON(type.decode(${value} ?? new Uint8Array(0)));
      return ${utils.anyJsonValueTypes}.includes(typeName)
        ? { "@type": typeUrl, value: json }
        : { "@type": typeUrl, ...(json as object) };
    }
  `;
}

/** The inverse of {@link generateCanonicalAnyToJson}. */
function generateCanonicalAnyFromJson(ctx: Context, fullName: string, messageDesc: DescriptorProto): Code {
  const { options, utils } = ctx;
  const messageTypeRegistry = impFile(options, "messageTypeRegistry@./typeRegistry");
  const [typeUrlField, valueField] = anyFields(messageDesc);
  const typeUrlKey = safeAccessor(getFieldName(typeUrlField, options));
  const valueKey = safeAccessor(getFieldName(valueField, options));
  const typeField = addTypeToMessages(options) ? code`$type: ${fullName}.$type,` : "";
  const bytes = options.env === EnvOption.NODE ? code`Buffer.from(bytes)` : code`bytes`;
  return code`
    ${messageMethodHead(options, fullName, "fromJSON")}(object: any): ${fullName} {
      const typeUrl = ${utils.isSet}(object?.["@type"]) ? ${utils.globalThis}.String(object["@type"]) : "";
      if (typeUrl === "") {
        return { ${typeField} ${typeUrlKey}: ${defaultValue(ctx, typeUrlField)}, ${valueKey}: ${defaultValue(ctx, valueField)} };
      }
      const typeName = typeUrl.slice(typeUrl.lastIndexOf("/") + 1);
      const type = ${messageTypeRegistry}.get(typeName);
      if (type === undefined) {
        throw new ${utils.globalThis}.Error(\`Cannot convert JSON to google.protobuf.Any: unknown type \${typeName}\`);
      }
      let json = object.value;
      if (!${utils.anyJsonValueTypes}.includes(typeName)) {
        json = { ...object };
        delete json["@type"];
      }
      const bytes = type.encode(type.fromJSON(json)).finish();
      return { ${typeField} ${typeUrlKey}: typeUrl, ${valueKey}: ${bytes} };
    }
  `;
}

function generateToJson(
  ctx: Context,
  fullName: string,
  fullProtobufTypeName: string,
  messageDesc: DescriptorProto,
): Code {
  const { options, utils, typeMap } = ctx;
  const chunks: Code[] = [];

  if (fullProtobufTypeName === "google.protobuf.Any" && useCanonicalAnyJson(options)) {
    chunks.push(generateCanonicalAnyToJson(ctx, fullName, messageDesc));
    return joinCode(chunks, { on: "\n" });
  }

  const canonicalToJson = generateCanonicalToJson(fullName, fullProtobufTypeName, options, utils);
  if (canonicalToJson) {
    chunks.push(canonicalToJson);
    return joinCode(chunks, { on: "\n" });
  }

  const scalarWrapper = isScalarWrapper(`.${fullProtobufTypeName}`);
  chunks.push(code`
    ${messageMethodHead(options, fullName, "toJSON")}(${messageDesc.field.length > 0 ? "message" : "_"}: ${fullName}): unknown {
      ${scalarWrapper ? "" : "const obj: any = {};"}
  `);

  let currentIfTarget = "";

  // then add a case for each field
  messageDesc.field.forEach((field) => {
    const fieldName = getFieldName(field, options);
    const jsonName = getFieldJsonName(field, options);
    const jsonProperty = getPropertyAccessor("obj", jsonName);
    const messageProperty = getPropertyAccessor("message", fieldName);
    const setJsonProperty = (value: Code | string): Code =>
      jsonName === "__proto__"
        ? code`${utils.globalThis}.Object.defineProperty(obj, "__proto__", { value: ${value}, enumerable: true });`
        : code`${jsonProperty} = ${value};`;

    const readSnippet = (from: string): Code => {
      if (isEnum(field)) {
        const toJson = getEnumMethod(ctx, field.typeName, "ToJSON");
        return code`${toJson}(${from})`;
      } else if (isObjectId(field) && options.useMongoObjectId) {
        return code`${from}.toString()`;
      } else if (isTimestamp(field) && options.useDate === DateOption.DATE) {
        return code`${from}.toISOString()`;
      } else if (isTimestamp(field) && options.useDate === DateOption.TEMPORAL) {
        return code`${from}.toString()`;
      } else if (
        isTimestamp(field) &&
        (options.useDate === DateOption.STRING || options.useDate === DateOption.STRING_NANO)
      ) {
        return code`${from}`;
      } else if (isTimestamp(field) && options.useDate === DateOption.TIMESTAMP) {
        if (options.useJsonTimestamp === JsonTimestampOption.RAW) {
          return code`${from}`;
        }
        return code`${getMessageMethod(ctx, field.typeName, "toJSON")}(${from})`;
      } else if (isMapType(ctx, messageDesc, field)) {
        // For map types, drill-in and then admittedly re-hard-code our per-value-type logic
        const valueType = (typeMap.get(field.typeName)![2] as DescriptorProto).field[1];
        if (isEnum(valueType)) {
          const toJson = getEnumMethod(ctx, valueType.typeName, "ToJSON");
          return code`${toJson}(${from})`;
        } else if (isBytes(valueType)) {
          return code`${utils.base64FromBytes}(${from})`;
        } else if (isObjectId(valueType) && options.useMongoObjectId) {
          return code`${from}.toString()`;
        } else if (isTimestamp(valueType) && options.useDate === DateOption.DATE) {
          return code`${from}.toISOString()`;
        } else if (isTimestamp(valueType) && options.useDate === DateOption.TEMPORAL) {
          return code`${from}.toString()`;
        } else if (
          isTimestamp(valueType) &&
          (options.useDate === DateOption.STRING || options.useDate === DateOption.STRING_NANO)
        ) {
          return code`${from}`;
        } else if (isTimestamp(valueType) && options.useDate === DateOption.TIMESTAMP) {
          if (options.useJsonTimestamp === JsonTimestampOption.RAW) {
            return code`${from}`;
          }
          return code`${getMessageMethod(ctx, valueType.typeName, "toJSON")}(${from})`;
        } else if (isLong(valueType) && options.forceLong === LongOption.LONG) {
          return code`${from}.toString()`;
        } else if (isLong(valueType) && options.forceLong === LongOption.BIGINT) {
          return code`${from}.toString()`;
        } else if (isWholeNumber(valueType) && !(isLong(valueType) && options.forceLong === LongOption.STRING)) {
          return code`Math.round(${from})`;
        } else if (isFloatingPoint(valueType)) {
          return code`${utils.floatToJson}(${from})`;
        } else if (isLongValueTypeAsObject(options, valueType)) {
          // Map values of wrapper types are declared `| undefined`.
          return code`${from}?.toString()`;
        } else if (isBytesValueType(valueType)) {
          return code`${from} !== undefined && ${from} !== null ? ${utils.base64FromBytes}(${from}) : ${nullOrUndefined(options)}`;
        } else if (isFieldMaskType(valueType)) {
          const toJson = getMessageMethod(ctx, valueType.typeName, "toJSON");
          const wrap = getMessageMethod(ctx, valueType.typeName, "wrap");
          return code`${from} !== undefined && ${from} !== null ? ${toJson}(${wrap}(${from})) : ${nullOrUndefined(options)}`;
        } else if (isScalar(valueType) || isValueType(ctx, valueType)) {
          return code`${from}`;
        } else if (isAnyValueType(valueType)) {
          return code`${from}`;
        } else {
          return code`${getMessageMethod(ctx, valueType.typeName, "toJSON")}(${from})`;
        }
      } else if (isAnyValueType(field)) {
        return code`${from}`;
      } else if (isFieldMaskType(field)) {
        const toJson = getMessageMethod(ctx, field.typeName, "toJSON");
        const wrap = getMessageMethod(ctx, field.typeName, "wrap");
        return code`${toJson}(${wrap}(${from}))`;
      } else if (isMessage(field) && !isValueType(ctx, field) && !isMapType(ctx, messageDesc, field)) {
        return code`${getMessageMethod(ctx, field.typeName, "toJSON")}(${from})`;
      } else if (isBytes(field) || isBytesValueType(field)) {
        return code`${utils.base64FromBytes}(${from})`;
      } else if (isLongValueTypeAsObject(options, field)) {
        return code`${from}.toString()`;
      } else if (isLong(field) && isJsTypeFieldOption(options, field)) {
        const fieldType = getFieldOptionsJsType(field, ctx.options) ?? field.type;
        if (!fieldType) {
          return code`${from}`;
        }

        const cstr = capitalize(
          basicTypeName(ctx, { ...field, type: fieldType }, { keepValueType: true }).toCodeString([]),
        );
        return code`${utils.globalThis}.${cstr}(${from})`;
      } else if (isLong(field) && options.forceLong === LongOption.LONG) {
        return code`(${from} || ${defaultValue(ctx, field)}).toString()`;
      } else if (isLong(field) && options.forceLong === LongOption.BIGINT) {
        return code`${from}.toString()`;
      } else if (isWholeNumber(field) && !(isLong(field) && options.forceLong === LongOption.STRING)) {
        return code`Math.round(${from})`;
      } else if (isFloatingPoint(field)) {
        return code`${utils.floatToJson}(${from})`;
      } else {
        return code`${from}`;
      }
    };

    if (scalarWrapper) {
      // An empty wrapper can omit its optional `value`. Write the scalar's default, e.g. false for BoolValue.
      if (options.useOptionals === "all" || options.noDefaultsForOptionals) {
        chunks.push(code`const value = message.value ?? ${zeroValue(ctx, `.${fullProtobufTypeName}`)};`);
        chunks.push(code`return ${readSnippet("value")};`);
      } else {
        chunks.push(code`return ${readSnippet(messageProperty)};`);
      }
    } else if (isMapType(ctx, messageDesc, field)) {
      // Maps might need their values transformed, i.e. bytes --> base64
      const i = convertToObjectKey(ctx, messageDesc, field, "k");
      const mapInfo = detectMapType(ctx, messageDesc, field)!;

      if (shouldGenerateJSMapType(ctx, messageDesc, field)) {
        chunks.push(code`
          if (${messageProperty}?.size) {
            ${setJsonProperty("{}")}
            ${messageProperty}.forEach((v, k) => {
              ${setMapEntry(ctx, mapInfo.keyField, jsonProperty, i, readSnippet("v"))};
            });
          }
        `);
      } else {
        chunks.push(code`
        if (${messageProperty}) {
            const entries = ${utils.globalThis}.Object.entries(${messageProperty}) as [string, ${mapInfo.valueType}][];
            if (entries.length > 0) {
              ${setJsonProperty("{}")}
              entries.forEach(([k, v]) => {
                ${setMapEntry(ctx, mapInfo.keyField, jsonProperty, i, readSnippet("v"))};
              });
            }
          }
        `);
      }
    } else if (isRepeated(field)) {
      // Arrays might need their elements transformed
      const needMap = readSnippet("e").toCodeString([]) !== "e";
      const maybeMap = needMap ? code`.map(e => ${readSnippet("e")})` : "";
      chunks.push(code`
        if (${messageProperty}?.length) {
          ${setJsonProperty(code`${messageProperty}${maybeMap}`)}
        }
      `);
    } else if (isWithinOneOfThatShouldBeUnion(options, field)) {
      // oneofs in a union are only output as `oneof name = ...`
      const oneofNameWithMessage = getPropertyAccessor(
        "message",
        maybeSnakeToCamel(messageDesc.oneofDecl[field.oneofIndex].name, options),
      );
      const oneOfValue = getPropertyAccessor(oneofNameWithMessage, oneofValueName(fieldName, options));
      const nonNull =
        isFieldMaskType(field) || isBytesValueType(field) || isLongValueTypeAsObject(options, field) ? "!" : "";
      chunks.push(code`
        ${
          currentIfTarget === oneofNameWithMessage ? "else " : ""
        }if (${oneofNameWithMessage}?.$case === ${JSON.stringify(fieldName)}) {
          ${setJsonProperty(readSnippet(`${oneOfValue}${nonNull}`))}
        }
      `);
      currentIfTarget = oneofNameWithMessage;
    } else {
      let emitDefaultValuesForJson = ctx.options.emitDefaultValues.includes("json-methods");
      const check =
        (isScalar(field) || isEnum(field)) && !(isWithinOneOf(field) || emitDefaultValuesForJson)
          ? notDefaultCheck(ctx, field, messageDesc.options, `${messageProperty}`)
          : `${messageProperty} !== undefined ${withAndMaybeCheckIsNotNull(options, messageProperty)}`;

      chunks.push(code`
        if (${check}) {
          ${setJsonProperty(readSnippet(`${messageProperty}`))}
        }
      `);
    }
  });
  if (!scalarWrapper) chunks.push(code`return obj;`);
  chunks.push(code`}`);
  return joinCode(chunks, { on: "\n" });
}

function generateFromPartial(ctx: Context, fullName: string, messageDesc: DescriptorProto): Code {
  const { options, utils } = ctx;
  const chunks: Code[] = [];

  const maybeComma = options.outputStandaloneFunctions ? "" : ",";

  // create the create function definition
  if (ctx.options.useExactTypes) {
    chunks.push(code`
      ${messageMethodHead(options, fullName, "create")}<I extends ${utils.Exact}<${utils.DeepPartial}<${fullName}>, I>>(base?: I): ${fullName} {
        return ${localMessageMethod(options, fullName, "fromPartial")}(base ?? ({} as any));
      }${maybeComma}
    `);
  } else {
    chunks.push(code`
      ${messageMethodHead(options, fullName, "create")}(base?: ${utils.DeepPartial}<${fullName}>): ${fullName} {
        return ${localMessageMethod(options, fullName, "fromPartial")}(base ?? {});
      }${maybeComma}
    `);
  }

  // create the fromPartial function declaration
  const paramName = messageDesc.field.length > 0 ? "object" : "_";

  if (ctx.options.useExactTypes) {
    chunks.push(code`
      ${messageMethodHead(options, fullName, "fromPartial")}<I extends ${utils.Exact}<${utils.DeepPartial}<${fullName}>, I>>(${paramName}: I): ${fullName} {
    `);
  } else {
    chunks.push(code`
      ${messageMethodHead(options, fullName, "fromPartial")}(${paramName}: ${utils.DeepPartial}<${fullName}>): ${fullName} {
    `);
  }

  let createBase = code`createBase${fullName}()`;
  if (options.usePrototypeForDefaults) {
    createBase = code`Object.create(${createBase}) as ${fullName}`;
  }

  chunks.push(dropInheritedProperties(ctx, messageDesc));
  chunks.push(code`const message = ${createBase}${maybeAsAny(options)};`);

  let currentSwitchTarget: string | undefined;

  // add a check for each incoming field
  messageDesc.field.forEach((field) => {
    const fieldName = getFieldName(field, options);
    const messageProperty = getPropertyAccessor("message", fieldName);
    const objectProperty = getPropertyAccessor("object", fieldName);

    if (currentSwitchTarget && !isWithinOneOfThatShouldBeUnion(options, field)) {
      // We are exiting a switch, we need to close it
      chunks.push(code`}`);
      currentSwitchTarget = undefined;
    }

    const readSnippet = (from: string): Code => {
      if (
        (isLong(field) || isLongValueType(field)) &&
        options.forceLong === LongOption.LONG &&
        !isJsTypeFieldOption(options, field)
      ) {
        return code`Long.fromValue(${from}${isUnsignedLong(field) ? ", true" : ""})`;
      } else if (
        (isLong(field) || isLongValueType(field)) &&
        options.forceLong === LongOption.BIGINT &&
        !isJsTypeFieldOption(options, field)
      ) {
        return code`BigInt(${from})`;
      } else if (isObjectId(field) && options.useMongoObjectId) {
        return code`${from} as mongodb.ObjectId`;
      } else if (
        isPrimitive(field) ||
        (isTimestamp(field) &&
          (options.useDate === DateOption.DATE ||
            options.useDate === DateOption.STRING ||
            options.useDate === DateOption.STRING_NANO ||
            options.useDate === DateOption.TEMPORAL)) ||
        isValueType(ctx, field)
      ) {
        return code`${from}`;
      } else if (isMessage(field)) {
        if (isRepeated(field) && isMapType(ctx, messageDesc, field)) {
          const { valueField, valueType } = detectMapType(ctx, messageDesc, field)!;
          if (isPrimitive(valueField)) {
            if (isBytes(valueField)) {
              return code`${from}`;
            } else if (isEnum(valueField)) {
              return code`${from} as ${valueType}`;
            } else if (isLong(valueField) && options.forceLong === LongOption.LONG) {
              return code`Long.fromValue(${from}${isUnsignedLong(valueField) ? ", true" : ""})`;
            } else if (isLong(valueField) && options.forceLong === LongOption.BIGINT) {
              return code`BigInt(${from} as string | number | bigint | boolean)`;
            } else {
              const cstr = capitalize(valueType.toCodeString([]));
              return code`${utils.globalThis}.${cstr}(${from})`;
            }
          } else if (isAnyValueType(valueField)) {
            return code`${from}`;
          } else if (isObjectId(valueField) && options.useMongoObjectId) {
            return code`${from} as mongodb.ObjectId`;
          } else if (
            isTimestamp(valueField) &&
            (options.useDate === DateOption.DATE ||
              options.useDate === DateOption.STRING ||
              options.useDate === DateOption.STRING_NANO ||
              options.useDate === DateOption.TEMPORAL)
          ) {
            return code`${from}`;
          } else if (isLongValueType(valueField) && options.forceLong === LongOption.LONG) {
            return code`Long.fromValue(${from}${isUnsignedLong(valueField) ? ", true" : ""})`;
          } else if (isLongValueType(valueField) && options.forceLong === LongOption.BIGINT) {
            return code`BigInt(${from})`;
          } else if (isValueType(ctx, valueField)) {
            return code`${from}`;
          } else {
            return code`${getMessageMethod(ctx, valueField.typeName, "fromPartial")}(${from})`;
          }
        } else if (isAnyValueType(field)) {
          return code`${from}`;
        } else {
          return code`${getMessageMethod(ctx, field.typeName, "fromPartial")}(${from})`;
        }
      } else {
        throw new Error(`Unhandled field ${field}`);
      }
    };

    const noDefaultValue =
      !options.initializeFieldsAsUndefined && isOptionalProperty(field, messageDesc.options, options, true);

    // and then use the snippet to handle repeated fields if necessary
    if (isRepeated(field)) {
      if (isMapType(ctx, messageDesc, field)) {
        const mapInfo = detectMapType(ctx, messageDesc, field)!;
        const fieldType = toTypeName(ctx, messageDesc, field);
        const i = convertFromObjectKey(ctx, messageDesc, field, "key");

        const noValueSnippet = noDefaultValue
          ? `(${objectProperty} === undefined || ${objectProperty} === null) ? undefined : `
          : "";

        if (shouldGenerateJSMapType(ctx, messageDesc, field)) {
          chunks.push(code`
            ${messageProperty} = ${noValueSnippet} (() => {
              const m = new Map();
              (${objectProperty} as ${fieldType} ?? new Map()).forEach((value, key) => {
                if (value !== undefined) {
                  m.set(key, ${readSnippet("value")});
                }
              });
              return m;
            })();
          `);
        } else {
          chunks.push(code`
            ${messageProperty} = ${noValueSnippet} (${
              utils.globalThis
            }.Object.entries(${objectProperty} ?? {}) as [string, ${mapInfo.valueType}][]).reduce(
              (acc: ${fieldType}, [key, value]: [string, ${mapInfo.valueType}]) => {
                if (value !== undefined) {
                  ${setMapEntry(ctx, mapInfo.keyField, "acc", i, readSnippet("value"))};
                }
                return acc;
              },
              {},
            );
          `);
        }
      } else {
        const fallback = noDefaultValue ? "undefined" : "[]";

        chunks.push(code`
          ${messageProperty} = ${objectProperty}?.map((e) => ${readSnippet("e")}) || ${fallback};
        `);
      }
    } else if (isWithinOneOfThatShouldBeUnion(options, field)) {
      const oneofName = maybeSnakeToCamel(messageDesc.oneofDecl[field.oneofIndex].name, options);
      const oneofNameWithMessage = getPropertyAccessor("message", oneofName);
      const oneofNameWithObject = getPropertyAccessor("object", oneofName);
      const valueName = oneofValueName(fieldName, options);
      const v = readSnippet(getPropertyAccessor(oneofNameWithObject, valueName));
      const optionalValue = getPropertyAccessor(oneofNameWithObject, valueName, true);

      // If we are entering a new switch, close the previous one
      if (currentSwitchTarget !== undefined && currentSwitchTarget !== oneofNameWithObject) {
        chunks.push(code`}`);
        currentSwitchTarget = undefined;
      }
      if (currentSwitchTarget === undefined) {
        chunks.push(code`switch (${oneofNameWithObject}?.$case) {`);
      }
      // null is a valid google.protobuf.Value (NullValue), so it still selects the oneof case.
      const isPresent = isAnyValueType(field)
        ? code`${optionalValue} !== undefined`
        : code`${optionalValue} !== undefined && ${optionalValue} !== null`;
      chunks.push(code`
        case ${JSON.stringify(fieldName)}: {
          if (${isPresent}) {
            ${oneofNameWithMessage} = { $case: ${JSON.stringify(fieldName)}, ${safeAccessor(valueName)}: ${v} };
          }
          break;
        }
      `);
      currentSwitchTarget = oneofNameWithObject;
    } else if (isAnyValueType(field)) {
      // null is a valid google.protobuf.Value (NullValue), so only an absent value gets the fallback.
      const fallback = isWithinOneOf(field) || noDefaultValue ? "undefined" : defaultValue(ctx, field);
      chunks.push(code`${messageProperty} = ${objectProperty} === undefined ? ${fallback} : ${objectProperty};`);
    } else {
      // With useNullAsOptional, unused oneof fields accept null. Proto3 optional fields also allow undefined.
      const absent = isWithinOneOf(field) && !field.proto3Optional ? nullOrUndefined(options) : "undefined";
      const fallback = isWithinOneOf(field) || noDefaultValue ? absent : defaultValue(ctx, field);
      if (readSnippet("x").toCodeString([]) === "x") {
        chunks.push(code`${messageProperty} = ${objectProperty} ?? ${fallback};`);
      } else {
        chunks.push(code`
          ${messageProperty} = (${objectProperty} !== undefined && ${objectProperty} !== null)
            ? ${readSnippet(`${objectProperty}`)}
            : ${fallback};
        `);
      }
    }
  });

  if (currentSwitchTarget) {
    // We are exiting a switch, we need to close it
    chunks.push(code`}`);
    currentSwitchTarget = "";
  }

  // and then wrap up the switch/while/return
  chunks.push(code`return message;`);
  chunks.push(code`}`);
  return joinCode(chunks, { on: "\n" });
}

export function contextTypeVar(options: Options): string {
  return options.useContextDataloaders ? "Context extends DataLoaders" : "Context";
}

function convertFromObjectKey(
  ctx: Context,
  messageDesc: DescriptorProto,
  field: FieldDescriptorProto,
  variableName: string,
): Code {
  const { keyType, keyField } = detectMapType(ctx, messageDesc, field)!;
  if (keyType.toCodeString([]) === "string") {
    return code`${variableName}`;
  } else if (isLong(keyField) && shouldGenerateJSMapType(ctx, messageDesc, field)) {
    if (ctx.options.forceLong === LongOption.LONG) {
      const unsigned = isUnsignedLong(keyField) ? ", true" : "";
      return code`${capitalize(keyType.toCodeString([]))}.fromValue(${variableName}${unsigned})`;
    } else if (ctx.options.forceLong === LongOption.BIGINT) {
      return code`BigInt(${variableName})`;
    } else if (ctx.options.forceLong === LongOption.STRING) {
      return code`${ctx.utils.globalThis}.String(${variableName})`;
    } else {
      return code`${ctx.utils.globalThis}.Number(${variableName})`;
    }
  } else if (keyField.type === FieldDescriptorProto_Type.TYPE_BOOL) {
    return code`${variableName} === "true"`;
  } else {
    return code`${ctx.utils.globalThis}.Number(${variableName})`;
  }
}

/** Adds an entry to a map that is represented by a plain object. Only string keys can be `__proto__`. */
function setMapEntry(
  ctx: Context,
  keyField: FieldDescriptorProto,
  map: string | Code,
  key: string | Code,
  value: string | Code,
): Code {
  return keyField.type === FieldDescriptorProto_Type.TYPE_STRING
    ? code`${ctx.utils.setMapEntry}(${map}, ${key}, ${value})`
    : code`${map}[${key}] = ${value}`;
}

function convertToObjectKey(
  ctx: Context,
  messageDesc: DescriptorProto,
  field: FieldDescriptorProto,
  variableName: string,
): Code {
  const { keyType, keyField } = detectMapType(ctx, messageDesc, field)!;
  if (keyType.toCodeString([]) === "string") {
    return code`${variableName}`;
  } else if (isLong(keyField) && shouldGenerateJSMapType(ctx, messageDesc, field)) {
    // JSON object keys are strings, and converting a 64-bit key to a JS number
    // would lose precision (or throw, for Long) above Number.MAX_SAFE_INTEGER.
    if (ctx.options.forceLong === LongOption.LONG || ctx.options.forceLong === LongOption.BIGINT) {
      return code`${variableName}.toString()`;
    } else {
      return code`${variableName}`;
    }
  } else if (keyField.type === FieldDescriptorProto_Type.TYPE_BOOL) {
    return code`${ctx.utils.globalThis}.String(${variableName})`;
  } else {
    return code`${variableName}`;
  }
}

function maybeReadonly(options: Options): string {
  return options.useReadonlyTypes ? "readonly " : "";
}

function maybeAsAny(options: Options): string {
  return options.useReadonlyTypes ? " as any" : "";
}
