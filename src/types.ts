import { Code, Import, code, imp } from "ts-poet";
import {
  CodeGeneratorRequest,
  DescriptorProto,
  EnumDescriptorProto,
  FieldDescriptorProto,
  FieldDescriptorProto_Label,
  FieldDescriptorProto_Type,
  FieldOptions_JSType,
  FileDescriptorProto,
  MessageOptions,
  MethodDescriptorProto,
  ServiceDescriptorProto,
} from "ts-proto-descriptors";
import { maybeSnakeToCamel, uncapitalize } from "./case";
import { Context } from "./context";
import { getMemberName as getEnumMemberName } from "./enums";
import { DateOption, EnvOption, LongOption, OneofOption, Options } from "./options";
import SourceInfo from "./sourceInfo";
import {
  FormattedMethodDescriptor,
  fail,
  getFieldName,
  impProto,
  impProtoMethod,
  maybePrefixPackage,
  nullOrUndefined,
  withAndMaybeCheckIsNotNull,
} from "./utils";
import { visit } from "./visit";

/** Based on https://github.com/dcodeIO/protobuf.js/blob/master/src/types.js#L37. */
export function basicWireType(type: FieldDescriptorProto_Type): number {
  switch (type) {
    case FieldDescriptorProto_Type.TYPE_DOUBLE:
      return 1;
    case FieldDescriptorProto_Type.TYPE_FLOAT:
      return 5;
    case FieldDescriptorProto_Type.TYPE_INT32:
    case FieldDescriptorProto_Type.TYPE_ENUM:
    case FieldDescriptorProto_Type.TYPE_UINT32:
    case FieldDescriptorProto_Type.TYPE_SINT32:
      return 0;
    case FieldDescriptorProto_Type.TYPE_FIXED32:
    case FieldDescriptorProto_Type.TYPE_SFIXED32:
      return 5;
    case FieldDescriptorProto_Type.TYPE_INT64:
    case FieldDescriptorProto_Type.TYPE_UINT64:
    case FieldDescriptorProto_Type.TYPE_SINT64:
      return 0;
    case FieldDescriptorProto_Type.TYPE_FIXED64:
    case FieldDescriptorProto_Type.TYPE_SFIXED64:
      return 1;
    case FieldDescriptorProto_Type.TYPE_BOOL:
      return 0;
    case FieldDescriptorProto_Type.TYPE_STRING:
    case FieldDescriptorProto_Type.TYPE_BYTES:
    case FieldDescriptorProto_Type.TYPE_MESSAGE:
      return 2;
    case FieldDescriptorProto_Type.TYPE_GROUP:
      return 3;
    default:
      throw new Error("Invalid type " + type);
  }
}

export function basicLongWireType(type: FieldDescriptorProto_Type): number | undefined {
  switch (type) {
    case FieldDescriptorProto_Type.TYPE_INT64:
    case FieldDescriptorProto_Type.TYPE_UINT64:
    case FieldDescriptorProto_Type.TYPE_SINT64:
      return 0;
    case FieldDescriptorProto_Type.TYPE_FIXED64:
    case FieldDescriptorProto_Type.TYPE_SFIXED64:
      return 1;
    default:
      return undefined;
  }
}

/** Returns the type name without any repeated/required/etc. labels. */
export function basicTypeName(
  ctx: Context,
  field: FieldDescriptorProto,
  typeOptions: { keepValueType?: boolean } = {},
): Code {
  const { options } = ctx;

  const fieldType = getFieldOptionsJsType(field, ctx.options) ?? field.type;

  switch (fieldType) {
    case FieldDescriptorProto_Type.TYPE_DOUBLE:
    case FieldDescriptorProto_Type.TYPE_FLOAT:
    case FieldDescriptorProto_Type.TYPE_INT32:
    case FieldDescriptorProto_Type.TYPE_UINT32:
    case FieldDescriptorProto_Type.TYPE_SINT32:
    case FieldDescriptorProto_Type.TYPE_FIXED32:
    case FieldDescriptorProto_Type.TYPE_SFIXED32:
      return code`number`;
    case FieldDescriptorProto_Type.TYPE_INT64:
    case FieldDescriptorProto_Type.TYPE_UINT64:
    case FieldDescriptorProto_Type.TYPE_SINT64:
    case FieldDescriptorProto_Type.TYPE_FIXED64:
    case FieldDescriptorProto_Type.TYPE_SFIXED64:
      return isJsTypeFieldOption(options, field)
        ? (jsTypeName(field) ?? longTypeName(ctx))
        : // this handles 2^53, Long is only needed for 2^64; this is effectively pbjs's forceNumber
          longTypeName(ctx);
    case FieldDescriptorProto_Type.TYPE_BOOL:
      return code`boolean`;
    case FieldDescriptorProto_Type.TYPE_STRING:
      return code`string`;
    case FieldDescriptorProto_Type.TYPE_BYTES:
      if (options.env === EnvOption.NODE) {
        return code`Buffer`;
      } else if (options.useJsonWireFormat) {
        return code`string`;
      } else {
        return code`Uint8Array`;
      }
    case FieldDescriptorProto_Type.TYPE_MESSAGE:
    case FieldDescriptorProto_Type.TYPE_GROUP:
    case FieldDescriptorProto_Type.TYPE_ENUM:
      return messageToTypeName(ctx, field.typeName, { ...typeOptions, repeated: isRepeated(field) });
    default:
      return code`${field.typeName}`;
  }
}

/** Returns the Reader method for the primitive's read/write call. */
export function toReaderCall(field: FieldDescriptorProto): string {
  switch (field.type) {
    case FieldDescriptorProto_Type.TYPE_DOUBLE:
      return "double";
    case FieldDescriptorProto_Type.TYPE_FLOAT:
      return "float";
    case FieldDescriptorProto_Type.TYPE_INT32:
    case FieldDescriptorProto_Type.TYPE_ENUM:
      return "int32";
    case FieldDescriptorProto_Type.TYPE_UINT32:
      return "uint32";
    case FieldDescriptorProto_Type.TYPE_SINT32:
      return "sint32";
    case FieldDescriptorProto_Type.TYPE_FIXED32:
      return "fixed32";
    case FieldDescriptorProto_Type.TYPE_SFIXED32:
      return "sfixed32";
    case FieldDescriptorProto_Type.TYPE_INT64:
      return "int64";
    case FieldDescriptorProto_Type.TYPE_UINT64:
      return "uint64";
    case FieldDescriptorProto_Type.TYPE_SINT64:
      return "sint64";
    case FieldDescriptorProto_Type.TYPE_FIXED64:
      return "fixed64";
    case FieldDescriptorProto_Type.TYPE_SFIXED64:
      return "sfixed64";
    case FieldDescriptorProto_Type.TYPE_BOOL:
      return "bool";
    case FieldDescriptorProto_Type.TYPE_STRING:
      return "string";
    case FieldDescriptorProto_Type.TYPE_BYTES:
      return "bytes";
    default:
      throw new Error(`Not a primitive field ${field}`);
  }
}

export function packedField(field: FieldDescriptorProto, isProto3Syntax: boolean): number | undefined {
  const shouldPack = field.options?.packed ?? isProto3Syntax;
  return shouldPack ? packedType(field.type) : undefined;
}

export function packedType(type: FieldDescriptorProto_Type): number | undefined {
  switch (type) {
    case FieldDescriptorProto_Type.TYPE_DOUBLE:
      return 1;
    case FieldDescriptorProto_Type.TYPE_FLOAT:
      return 5;
    case FieldDescriptorProto_Type.TYPE_INT32:
    case FieldDescriptorProto_Type.TYPE_ENUM:
    case FieldDescriptorProto_Type.TYPE_UINT32:
    case FieldDescriptorProto_Type.TYPE_SINT32:
      return 0;
    case FieldDescriptorProto_Type.TYPE_FIXED32:
    case FieldDescriptorProto_Type.TYPE_SFIXED32:
      return 5;
    case FieldDescriptorProto_Type.TYPE_INT64:
    case FieldDescriptorProto_Type.TYPE_UINT64:
    case FieldDescriptorProto_Type.TYPE_SINT64:
      return 0;
    case FieldDescriptorProto_Type.TYPE_FIXED64:
    case FieldDescriptorProto_Type.TYPE_SFIXED64:
      return 1;
    case FieldDescriptorProto_Type.TYPE_BOOL:
      return 0;
    default:
      return undefined;
  }
}

export function getFieldOptionsJsType(
  field: FieldDescriptorProto,
  options: Options,
): FieldDescriptorProto_Type | undefined {
  if (!options.useJsTypeOverride || field.options?.jstype === undefined) {
    return;
  }

  switch (field.options.jstype) {
    case FieldOptions_JSType.JS_STRING:
      return FieldDescriptorProto_Type.TYPE_STRING;
    case FieldOptions_JSType.JS_NUMBER:
      return FieldDescriptorProto_Type.TYPE_INT64;
    // In the case of JS_NORMAL, we don't want to override the type, so we return
    case FieldOptions_JSType.JS_NORMAL:
    // In the case of UNRECOGNIZED, we assume default behavior and we don't want to override the type, so we return
    case FieldOptions_JSType.UNRECOGNIZED:
      return;
  }
}

export function defaultValue(ctx: Context, field: FieldDescriptorProto): any {
  const { options, utils, currentFile } = ctx;

  if (options.noDefaultsForOptionals) {
    return options.useNullAsOptional ? null : undefined;
  }

  const useDefaultValue = !currentFile.isProto3Syntax && !options.disableProto2DefaultValues && field.defaultValue;
  const numericDefaultVal = useDefaultValue ? field.defaultValue : 0;
  switch (field.type) {
    case FieldDescriptorProto_Type.TYPE_DOUBLE:
    case FieldDescriptorProto_Type.TYPE_FLOAT:
      // protoc spells non-finite proto2 defaults as `inf`, `-inf` and `nan`, which are not JS identifiers
      switch (numericDefaultVal) {
        case "inf":
          return "Infinity";
        case "-inf":
          return "-Infinity";
        case "nan":
          return "NaN";
      }
      return numericDefaultVal;
    case FieldDescriptorProto_Type.TYPE_INT32:
    case FieldDescriptorProto_Type.TYPE_UINT32:
    case FieldDescriptorProto_Type.TYPE_SINT32:
    case FieldDescriptorProto_Type.TYPE_FIXED32:
    case FieldDescriptorProto_Type.TYPE_SFIXED32:
      return numericDefaultVal;
    case FieldDescriptorProto_Type.TYPE_ENUM:
      // Use the declared proto2 default when enabled. Otherwise, prefer zero and fall back to the first member.
      const enumProto = getEnumDescriptor(ctx, field);
      const defaultEnum =
        enumProto.value.find((v) => (useDefaultValue ? v.name === field.defaultValue : v.number === 0)) ||
        enumProto.value[0];

      if (options.stringEnums) {
        const enumType = messageToTypeName(ctx, field.typeName);
        return code`${enumType}.${getEnumMemberName(ctx, enumProto, defaultEnum)}`;
      } else {
        return defaultEnum.number;
      }

    case FieldDescriptorProto_Type.TYPE_INT64:
    case FieldDescriptorProto_Type.TYPE_UINT64:
    case FieldDescriptorProto_Type.TYPE_FIXED64:
    case FieldDescriptorProto_Type.TYPE_SINT64:
    case FieldDescriptorProto_Type.TYPE_SFIXED64:
      if (isJsTypeFieldOption(options, field)) {
        switch (field.options!.jstype) {
          case FieldOptions_JSType.JS_STRING:
            return `"${numericDefaultVal}"`;
          case FieldOptions_JSType.JS_NUMBER:
            return numericDefaultVal;
        }
      }

      if (options.forceLong === LongOption.LONG) {
        const isUnsigned = isUnsignedLong(field);
        if (useDefaultValue) {
          // a number literal would lose precision above 2^53
          return code`${utils.Long}.fromString("${numericDefaultVal}"${isUnsigned ? ", true" : ""})`;
        }
        return code`${utils.Long}.${isUnsigned ? "UZERO" : "ZERO"}`;
      } else if (options.forceLong === LongOption.STRING) {
        return `"${numericDefaultVal}"`;
      } else if (options.forceLong === LongOption.BIGINT) {
        return options.bigIntLiteral ? code`${numericDefaultVal}n` : code`BigInt("${numericDefaultVal}")`;
      } else {
        return numericDefaultVal;
      }
    case FieldDescriptorProto_Type.TYPE_BOOL:
      return useDefaultValue ? field.defaultValue : false;
    case FieldDescriptorProto_Type.TYPE_STRING:
      return useDefaultValue ? JSON.stringify(field.defaultValue) : '""';
    case FieldDescriptorProto_Type.TYPE_BYTES:
      // todo(proto2): need to look into all the possible default values for the bytes type, and handle each one
      if (options.env === EnvOption.NODE) {
        return "Buffer.alloc(0)";
      }
      if (options.useJsonWireFormat) {
        return '""';
      }
      return "new Uint8Array(0)";
    case FieldDescriptorProto_Type.TYPE_MESSAGE:
    case FieldDescriptorProto_Type.TYPE_GROUP:
    default:
      return nullOrUndefined(options);
  }
}

/** Creates code that checks that the field is not the default value. Supports scalars and enums. */
export function notDefaultCheck(
  ctx: Context,
  field: FieldDescriptorProto,
  messageOptions: MessageOptions | undefined,
  place: string,
): Code {
  const { options, currentFile } = ctx;

  const isOptional = isOptionalProperty(field, messageOptions, options, currentFile.isProto3Syntax);

  if (options.noDefaultsForOptionals) {
    return isOptional
      ? code`${place} !== undefined ${withAndMaybeCheckIsNotNull(options, place)}`
      : code`${place} !== undefined`;
  }

  const maybeNotUndefinedAnd = isOptional
    ? `${place} !== undefined ${withAndMaybeCheckIsNotNull(options, place)} &&`
    : "";

  switch (field.type) {
    case FieldDescriptorProto_Type.TYPE_DOUBLE:
    case FieldDescriptorProto_Type.TYPE_FLOAT:
    case FieldDescriptorProto_Type.TYPE_INT32:
    case FieldDescriptorProto_Type.TYPE_UINT32:
    case FieldDescriptorProto_Type.TYPE_SINT32:
    case FieldDescriptorProto_Type.TYPE_FIXED32:
    case FieldDescriptorProto_Type.TYPE_SFIXED32:
    case FieldDescriptorProto_Type.TYPE_BOOL:
    case FieldDescriptorProto_Type.TYPE_STRING:
    // For enums, defaultValue is the number of the default member, or the member itself with stringEnums
    case FieldDescriptorProto_Type.TYPE_ENUM:
      return code`${maybeNotUndefinedAnd} ${place} !== ${defaultValue(ctx, field)}`;
    case FieldDescriptorProto_Type.TYPE_UINT64:
    case FieldDescriptorProto_Type.TYPE_FIXED64:
    case FieldDescriptorProto_Type.TYPE_INT64:
    case FieldDescriptorProto_Type.TYPE_SINT64:
    case FieldDescriptorProto_Type.TYPE_SFIXED64:
      if (options.forceLong === LongOption.LONG && !isJsTypeFieldOption(options, field)) {
        return code`${maybeNotUndefinedAnd} !${place}.equals(${defaultValue(ctx, field)})`;
      } else {
        return code`${maybeNotUndefinedAnd} ${place} !== ${defaultValue(ctx, field)}`;
      }
    case FieldDescriptorProto_Type.TYPE_BYTES:
      // todo(proto2): need to look into all the possible default values for the bytes type, and handle each one
      return code`${maybeNotUndefinedAnd} ${place}.length !== 0`;
    default:
      throw new Error("Not implemented for the given type.");
  }
}

/** A map of proto type name, e.g. `foo.Message.Inner`, to module/class name, e.g. `foo`, `Message_Inner`. */
export type TypeMap = Map<string, [string, string, DescriptorProto | EnumDescriptorProto]>;

/** Scans all of the proto files in `request` and builds a map of proto typeName -> TS module/name. */
export function createTypeMap(request: CodeGeneratorRequest, options: Options): TypeMap {
  const typeMap: TypeMap = new Map();
  for (const file of request.protoFile) {
    // We assume a file.name of google/protobuf/wrappers.proto --> a module path of google/protobuf/wrapper.ts
    const moduleName = file.name.replace(".proto", "");
    // So given a fullName like FooMessage_InnerMessage, proto will see that as package.name.FooMessage.InnerMessage
    function saveMapping(
      tsFullName: string,
      desc: DescriptorProto | EnumDescriptorProto,
      s: SourceInfo,
      protoFullName: string,
    ): void {
      // package is optional, but make sure we have a dot-prefixed type name either way
      const prefix = file.package.length === 0 ? "" : `.${file.package}`;
      typeMap.set(`${prefix}.${protoFullName}`, [moduleName, tsFullName, desc]);
    }
    visit(file, SourceInfo.empty(), saveMapping, options, saveMapping);
  }
  return typeMap;
}

/** A "Scalar Value Type" as defined in https://developers.google.com/protocol-buffers/docs/proto3#scalar */
export function isScalar(field: FieldDescriptorProto): boolean {
  const scalarTypes = [
    FieldDescriptorProto_Type.TYPE_DOUBLE,
    FieldDescriptorProto_Type.TYPE_FLOAT,
    FieldDescriptorProto_Type.TYPE_INT32,
    FieldDescriptorProto_Type.TYPE_INT64,
    FieldDescriptorProto_Type.TYPE_UINT32,
    FieldDescriptorProto_Type.TYPE_UINT64,
    FieldDescriptorProto_Type.TYPE_SINT32,
    FieldDescriptorProto_Type.TYPE_SINT64,
    FieldDescriptorProto_Type.TYPE_FIXED32,
    FieldDescriptorProto_Type.TYPE_FIXED64,
    FieldDescriptorProto_Type.TYPE_SFIXED32,
    FieldDescriptorProto_Type.TYPE_SFIXED64,
    FieldDescriptorProto_Type.TYPE_BOOL,
    FieldDescriptorProto_Type.TYPE_STRING,
    FieldDescriptorProto_Type.TYPE_BYTES,
  ];
  return scalarTypes.includes(field.type);
}

// When useOptionals='messages', non-scalar fields are translated into optional
// properties.
// When useOptionals='all', all fields are translated into
// optional properties, with the exception of map Entry key/values, which must
// always be present.
// When useOptionals='deprecatedOnly', all deprecated fields are translated into
// optional properties, with the exception of map Entry key/values, which must
// always be present.
// OneOf fields are always optional, whenever oneof=unions option not in use.
export function isOptionalProperty(
  field: FieldDescriptorProto,
  messageOptions: MessageOptions | undefined,
  options: Options,
  isProto3Syntax: boolean,
): boolean {
  const optionalMessages =
    options.useOptionals === true || options.useOptionals === "messages" || options.useOptionals === "all";
  const optionalAll = options.useOptionals === "all";
  const deprecatedOnly = options.useOptionals === "deprecatedOnly" && field.options && field.options.deprecated;

  return (
    (optionalMessages && isMessage(field) && !isRepeated(field)) ||
    ((optionalAll || deprecatedOnly) && !messageOptions?.mapEntry) ||
    (options.noDefaultsForOptionals && !isRepeated(field) && (isScalar(field) || isEnum(field))) ||
    // file is proto2, we have enabled proto2 optionals, and the field itself is optional
    (!isProto3Syntax &&
      field.label === FieldDescriptorProto_Label.LABEL_OPTIONAL &&
      !messageOptions?.mapEntry &&
      !options.disableProto2Optionals) ||
    // don't bother verifying that oneof is not union. union oneofs generate their own properties.
    isWithinOneOf(field) ||
    field.proto3Optional
  );
}

/** This includes all scalars, enums and the [groups type](https://developers.google.com/protocol-buffers/docs/reference/java/com/google/protobuf/DescriptorProtos.FieldDescriptorProto.Type.html#TYPE_GROUP) */
export function isPrimitive(field: FieldDescriptorProto): boolean {
  return !isMessage(field);
}

export function isBytes(field: FieldDescriptorProto): boolean {
  return field.type === FieldDescriptorProto_Type.TYPE_BYTES;
}

export function isMessage(field: FieldDescriptorProto): boolean {
  return field.type === FieldDescriptorProto_Type.TYPE_MESSAGE || field.type === FieldDescriptorProto_Type.TYPE_GROUP;
}

export function isEnum(field: FieldDescriptorProto): boolean {
  return field.type === FieldDescriptorProto_Type.TYPE_ENUM;
}

/** Proto2 allows zero anywhere in the enum, so checking the first member alone would miss it. */
export function isEnumWithNoZeroValue(ctx: Context, field: FieldDescriptorProto): boolean {
  return isEnum(field) && getEnumDescriptor(ctx, field).value.every((member) => member.number !== 0);
}

export function isWithinOneOf(field: FieldDescriptorProto): boolean {
  return field.hasOwnProperty("oneofIndex");
}

export function isWithinOneOfThatShouldBeUnion(options: Options, field: FieldDescriptorProto): boolean {
  return (
    isWithinOneOf(field) &&
    (options.oneof === OneofOption.UNIONS || options.oneof === OneofOption.UNIONS_VALUE) &&
    !field.proto3Optional
  );
}

export function isRepeated(field: FieldDescriptorProto): boolean {
  return field.label === FieldDescriptorProto_Label.LABEL_REPEATED;
}

export function isLong(field: FieldDescriptorProto): boolean {
  return basicLongWireType(field.type) !== undefined;
}

export function isUnsignedLong(field: FieldDescriptorProto): boolean {
  return (
    field.type === FieldDescriptorProto_Type.TYPE_UINT64 ||
    field.type === FieldDescriptorProto_Type.TYPE_FIXED64 ||
    field.typeName === ".google.protobuf.UInt64Value"
  );
}

export function isWholeNumber(field: FieldDescriptorProto): boolean {
  return (
    field.type === FieldDescriptorProto_Type.TYPE_INT32 ||
    field.type === FieldDescriptorProto_Type.TYPE_INT64 ||
    field.type === FieldDescriptorProto_Type.TYPE_UINT32 ||
    field.type === FieldDescriptorProto_Type.TYPE_UINT64 ||
    field.type === FieldDescriptorProto_Type.TYPE_SINT32 ||
    field.type === FieldDescriptorProto_Type.TYPE_SINT64 ||
    field.type === FieldDescriptorProto_Type.TYPE_FIXED32 ||
    field.type === FieldDescriptorProto_Type.TYPE_FIXED64 ||
    field.type === FieldDescriptorProto_Type.TYPE_SFIXED32 ||
    field.type === FieldDescriptorProto_Type.TYPE_SFIXED64
  );
}

/** Whether `field` holds a JS number that may be non-finite: a double/float or its wrapper type. */
export function isFloatingPoint(options: Options, field: FieldDescriptorProto): boolean {
  return (
    field.type === FieldDescriptorProto_Type.TYPE_DOUBLE ||
    field.type === FieldDescriptorProto_Type.TYPE_FLOAT ||
    (isUnwrappedScalar(options, field.typeName) &&
      (field.typeName === ".google.protobuf.DoubleValue" || field.typeName === ".google.protobuf.FloatValue"))
  );
}

export function isMapType(ctx: Context, messageDesc: DescriptorProto, field: FieldDescriptorProto): boolean {
  return detectMapType(ctx, messageDesc, field) !== undefined;
}

export function isObjectId(field: FieldDescriptorProto): boolean {
  // need to use endsWith instead of === because objectid could be imported from an external proto file
  return field.typeName.endsWith(".ObjectId");
}

export function isTimestamp(field: FieldDescriptorProto): boolean {
  return field.typeName === ".google.protobuf.Timestamp";
}

export function isValueType(ctx: Context, field: FieldDescriptorProto): boolean {
  return valueTypeName(ctx, field.typeName) !== undefined;
}

export function isAnyValueType(field: FieldDescriptorProto): boolean {
  return isAnyValueTypeName(field.typeName);
}

export function isAnyValueTypeName(typeName: string): boolean {
  return typeName === "google.protobuf.Value" || typeName === ".google.protobuf.Value";
}

export function isBytesValueType(options: Options, field: FieldDescriptorProto): boolean {
  return isUnwrappedScalar(options, field.typeName) && field.typeName === ".google.protobuf.BytesValue";
}

export function isFieldMaskType(field: FieldDescriptorProto): boolean {
  return isFieldMaskTypeName(field.typeName);
}

export function isFieldMaskTypeName(typeName: string): boolean {
  return typeName === "google.protobuf.FieldMask" || typeName === ".google.protobuf.FieldMask";
}

export function isNullValueType(field: FieldDescriptorProto): boolean {
  return isNullValueTypeName(field.typeName);
}

export function isNullValueTypeName(typeName: string): boolean {
  return typeName === "google.protobuf.NullValue" || typeName === ".google.protobuf.NullValue";
}

export function isListValueType(field: FieldDescriptorProto): boolean {
  return isListValueTypeName(field.typeName);
}

export function isListValueTypeName(typeName: string): boolean {
  return typeName === "google.protobuf.ListValue" || typeName === ".google.protobuf.ListValue";
}

export function isStructType(field: FieldDescriptorProto): boolean {
  return isStructTypeName(field.typeName);
}

export function isStructTypeName(typeName: string): boolean {
  return typeName === "google.protobuf.Struct" || typeName === ".google.protobuf.Struct";
}

export function isLongValueType(options: Options, field: FieldDescriptorProto): boolean {
  return (
    isUnwrappedScalar(options, field.typeName) &&
    (field.typeName === ".google.protobuf.Int64Value" || field.typeName === ".google.protobuf.UInt64Value")
  );
}

export function isEmptyType(typeName: string): boolean {
  return typeName === ".google.protobuf.Empty";
}

export function valueTypeName(ctx: Context, typeName: string): Code | undefined {
  if (ctx.options.useWrapperTypes && isScalarWrapper(typeName)) {
    return undefined;
  }
  switch (typeName) {
    case ".google.protobuf.StringValue":
      return code`string`;
    case ".google.protobuf.Int32Value":
    case ".google.protobuf.UInt32Value":
    case ".google.protobuf.DoubleValue":
    case ".google.protobuf.FloatValue":
      return code`number`;
    case ".google.protobuf.Int64Value":
    case ".google.protobuf.UInt64Value":
      // return options ? longTypeName(options) : code`number`;
      return longTypeName(ctx);
    case ".google.protobuf.BoolValue":
      return code`boolean`;
    case ".google.protobuf.BytesValue":
      return ctx.options.env === EnvOption.NODE
        ? code`Buffer`
        : ctx.options.useJsonWireFormat
          ? code`string`
          : code`Uint8Array`;
    case ".google.protobuf.ListValue": {
      const item = ctx.options.useUnknownForValue ? "unknown" : "any";
      return ctx.options.useReadonlyTypes ? code`ReadonlyArray<${item}>` : code`Array<${item}>`;
    }
    case ".google.protobuf.Value":
      return ctx.options.useUnknownForValue ? code`unknown` : code`any`;
    case ".google.protobuf.Struct": {
      const item = ctx.options.useUnknownForValue ? "unknown" : "any";
      return ctx.options.useReadonlyTypes ? code`{readonly [key: string]: ${item}}` : code`{[key: string]: ${item}}`;
    }
    case ".google.protobuf.FieldMask":
      return ctx.options.useJsonWireFormat
        ? code`string`
        : ctx.options.useReadonlyTypes
          ? code`readonly string[]`
          : code`string[]`;
    case ".google.protobuf.Duration":
      return ctx.options.useJsonWireFormat ? code`string` : undefined;
    case ".google.protobuf.Timestamp":
      return ctx.options.useJsonWireFormat ? code`string` : undefined;
    default:
      return undefined;
  }
}

/** The three messages in struct.proto wrap JSON objects, individual values, and arrays. */
export function isStructWrapper(name: string): boolean {
  return isStructTypeName(name) || isAnyValueTypeName(name) || isListValueTypeName(name);
}

/** Recognize well-known scalar wrappers by their fully qualified names, e.g. `.google.protobuf.Int32Value`. */
export function isScalarWrapper(typeName: string): boolean {
  switch (typeName) {
    case ".google.protobuf.StringValue":
    case ".google.protobuf.Int32Value":
    case ".google.protobuf.UInt32Value":
    case ".google.protobuf.DoubleValue":
    case ".google.protobuf.FloatValue":
    case ".google.protobuf.Int64Value":
    case ".google.protobuf.UInt64Value":
    case ".google.protobuf.BoolValue":
    case ".google.protobuf.BytesValue":
      return true;
    default:
      return false;
  }
}

/** Whether `typeName` is a scalar wrapper that is mapped to its value, e.g. `StringValue` to `string`. */
function isUnwrappedScalar(options: Options, typeName: string): boolean {
  return !options.useWrapperTypes && isScalarWrapper(typeName);
}

/** The short name of a type that is mapped to another type, or undefined for types that are used as they are. */
export function wrapperTypeName(options: Options, typeName: string): string | undefined {
  if (isUnwrappedScalar(options, typeName) || isStructWrapper(typeName) || typeName === ".google.protobuf.Timestamp") {
    return typeName.slice(typeName.lastIndexOf(".") + 1);
  }
  return undefined;
}

function longTypeName(ctx: Context): Code {
  const { options, utils } = ctx;
  if (options.forceLong === LongOption.LONG) {
    return code`${utils.Long}`;
  } else if (options.forceLong === LongOption.STRING) {
    return code`string`;
  } else if (options.forceLong === LongOption.BIGINT) {
    return code`bigint`;
  } else {
    return code`number`;
  }
}

function jsTypeName(field: FieldDescriptorProto): Code | undefined {
  if (field.options?.jstype === FieldOptions_JSType.JS_STRING) {
    return code`string`;
  } else if (field.options?.jstype === FieldOptions_JSType.JS_NUMBER) {
    return code`number`;
  }
}

/** Maps `.some_proto_namespace.Message` to a TypeName. */
export function messageToTypeName(
  ctx: Context,
  protoType: string,
  typeOptions: { keepValueType?: boolean; repeated?: boolean } = {},
): Code {
  const { options, typeMap } = ctx;
  // Watch for the wrapper types `.google.protobuf.*Value`. If we're mapping
  // them to basic built-in types, we union the type with undefined to
  // indicate the value is optional. Exceptions:
  // - If the field is repeated, values cannot be undefined.
  let valueType = valueTypeName(ctx, protoType);
  if (!typeOptions.keepValueType && valueType) {
    if (typeOptions.repeated ?? false) {
      return valueType;
    }
    return code`${valueType} | ${nullOrUndefined(options)}`;
  }
  // Look for other special prototypes like Timestamp that aren't technically wrapper types
  if (!typeOptions.keepValueType && protoType === ".google.protobuf.Timestamp") {
    if (options.useDate == DateOption.DATE) {
      return code`Date`;
    }

    if (options.useDate === DateOption.TEMPORAL) {
      return code`Temporal.Instant`;
    }

    if (options.useDate == DateOption.STRING || options.useDate == DateOption.STRING_NANO) {
      return code`string`;
    }
  }

  // need to use endsWith instead of === because objectid could be imported from an external proto file
  if (!typeOptions.keepValueType && options.useMongoObjectId && protoType.endsWith(".ObjectId")) {
    return code`mongodb.ObjectId`;
  }
  const [module, type, descriptor] = toModuleAndType(typeMap, protoType);
  return code`${impProto(options, module, type, options.outputStandaloneFunctions && "field" in descriptor)}`;
}

/** Breaks `.some_proto_namespace.Some.Message` into `['some_proto_namespace', 'Some_Message', Descriptor]. */
function toModuleAndType(typeMap: TypeMap, protoType: string): [string, string, DescriptorProto | EnumDescriptorProto] {
  return typeMap.get(protoType) || fail(`No type found for ${protoType}`);
}

/** Resolves an enum field through the type map, which also contains message descriptors. */
function getEnumDescriptor(ctx: Context, field: FieldDescriptorProto): EnumDescriptorProto {
  const [, , descriptor] = toModuleAndType(ctx.typeMap, field.typeName);
  return "value" in descriptor ? descriptor : fail(`Expected an enum for ${field.typeName}`);
}

export function getEnumMethod(ctx: Context, enumProtoType: string, methodSuffix: string): Import {
  const [module, type] = toModuleAndType(ctx.typeMap, enumProtoType);
  return impProto(ctx.options, module, `${uncapitalize(type)}${methodSuffix}`);
}

export function getMessageMethod(ctx: Context, messageProtoType: string, method: string): Code {
  const [module, type] = toModuleAndType(ctx.typeMap, messageProtoType);
  return impProtoMethod(ctx.options, module, type, method);
}

/** Return the TypeName for any field (primitive/message/etc.) as exposed in the interface. */
export function toTypeName(
  ctx: Context,
  messageDesc: DescriptorProto | undefined,
  field: FieldDescriptorProto,
  ensureOptional = false,
): Code {
  function finalize(type: Code, isOptional: boolean) {
    if (isOptional) {
      return code`${type} | ${nullOrUndefined(ctx.options, field.proto3Optional)}`;
    }
    return type;
  }

  const fieldType = getFieldOptionsJsType(field, ctx.options) ?? field.type;

  const type = basicTypeName(ctx, { ...field, type: fieldType }, { keepValueType: false });

  if (isRepeated(field)) {
    const mapType = messageDesc ? detectMapType(ctx, messageDesc, field) : false;
    if (mapType) {
      const { keyType, valueType } = mapType;
      if (shouldGenerateJSMapType(ctx, messageDesc!, field)) {
        return finalize(code`Map<${keyType}, ${valueType}>`, ensureOptional);
      }
      return finalize(code`{ [key: ${keyType} ]: ${valueType} }`, ensureOptional);
    }
    if (ctx.options.useReadonlyTypes) {
      // FieldMask is itself a `readonly string[]`, and `readonly readonly string[][]` doesn't parse
      const item = field.typeName === ".google.protobuf.FieldMask" ? code`(${type})` : type;
      return finalize(code`readonly ${item}[]`, ensureOptional);
    }
    return finalize(code`${type}[]`, ensureOptional);
  }

  if (isValueType(ctx, field)) {
    // google.protobuf.*Value types are already unioned with `undefined`
    // in messageToTypeName, so no need to consider them for that here.
    return finalize(type, false);
  }

  // By default (useOptionals='none', oneof=properties), non-scalar fields
  // outside oneofs and all fields within a oneof clause need to be unioned
  // with `undefined` to indicate the value is optional.
  //
  // When useOptionals='messages' or useOptionals='all', non-scalar fields are
  // translated to optional properties, so no need for the union with
  // `undefined` here.
  //
  // When oneof=unions, we generate a single property for the entire `oneof`
  // clause, spelling each option out inside a large type union. No need for
  // union with `undefined` here, either.
  //
  // Extensions are not properties, and `getExtension` already returns
  // `undefined` for one that is not set, so they need no union.
  const { options } = ctx;
  return finalize(
    type,
    (!isWithinOneOf(field) &&
      !field.extendee &&
      isMessage(field) &&
      (options.useOptionals === false || options.useOptionals === "none")) ||
      (isWithinOneOf(field) && options.oneof === OneofOption.PROPERTIES) ||
      (isWithinOneOf(field) && field.proto3Optional) ||
      ensureOptional,
  );
}

/**
 * For a protobuf map field, if the generated code should use the javascript Map type.
 *
 * If the type of a protobuf map key corresponds to the Long type, we always use the Map type. This avoids generating
 * invalid code such as below (using Long as key of a javascript object):
 *
 * export interface Foo {
 *  bar: { [key: Long]: Long }
 * }
 *
 * See https://github.com/stephenh/ts-proto/issues/708 for more details.
 */
export function shouldGenerateJSMapType(ctx: Context, message: DescriptorProto, field: FieldDescriptorProto): boolean {
  if (ctx.options.useMapType) {
    return true;
  }
  const mapType = detectMapType(ctx, message, field);
  if (!mapType) {
    return false;
  }
  return (
    mapType.keyField.type === FieldDescriptorProto_Type.TYPE_BOOL ||
    (isLong(mapType.keyField) &&
      (ctx.options.forceLong === LongOption.LONG || ctx.options.forceLong === LongOption.BIGINT))
  );
}

/**
 * For a protobuf map field, whether decode must compare the keys by value itself. JavaScript Map compares Long keys by
 * identity, so under `forceLong=long` a `Map<Long, V>` would keep every duplicate; other map key types are primitives.
 */
export function shouldDedupeLongMapKeys(
  ctx: Context,
  messageDesc: DescriptorProto,
  field: FieldDescriptorProto,
): boolean {
  if (ctx.options.forceLong !== LongOption.LONG) {
    return false;
  }
  const mapType = detectMapType(ctx, messageDesc, field);
  return !!mapType && isLong(mapType.keyField) && shouldGenerateJSMapType(ctx, messageDesc, field);
}

export function detectMapType(
  ctx: Context,
  messageDesc: DescriptorProto,
  fieldDesc: FieldDescriptorProto,
):
  | {
      messageDesc: DescriptorProto;
      keyField: FieldDescriptorProto;
      keyType: Code;
      valueField: FieldDescriptorProto;
      valueType: Code;
    }
  | undefined {
  const { typeMap } = ctx;
  if (
    fieldDesc.label === FieldDescriptorProto_Label.LABEL_REPEATED &&
    fieldDesc.type === FieldDescriptorProto_Type.TYPE_MESSAGE
  ) {
    const mapType = typeMap.get(fieldDesc.typeName)![2] as DescriptorProto;
    if (!mapType.options?.mapEntry) return undefined;
    const [keyField, valueField] = mapType.field;
    const keyType = toTypeName(ctx, messageDesc, keyField);
    // use basicTypeName because we don't need the '| undefined'
    const valueType = basicTypeName(ctx, valueField);
    return { messageDesc: mapType, keyField, keyType, valueField, valueType };
  }
  return undefined;
}

export function rawRequestType(
  ctx: Context,
  methodDesc: MethodDescriptorProto,
  typeOptions: { keepValueType?: boolean; repeated?: boolean } = {},
): Code {
  return messageToTypeName(ctx, methodDesc.inputType, typeOptions);
}

export function observableType(ctx: Context, asType: boolean = false): Code {
  if (ctx.options.useAsyncIterable) {
    return code`AsyncIterable`;
  } else if (asType) {
    return code`${imp("t:Observable@rxjs")}`;
  } else {
    return code`${imp("Observable@rxjs")}`;
  }
}

export function requestType(ctx: Context, methodDesc: MethodDescriptorProto, partial: boolean = false): Code {
  let typeName = rawRequestType(ctx, methodDesc, { keepValueType: true });

  if (partial) {
    typeName = code`${ctx.utils.DeepPartial}<${typeName}>`;
  }

  if (methodDesc.clientStreaming) {
    return code`${observableType(ctx)}<${typeName}>`;
  }
  return typeName;
}

export function responseType(
  ctx: Context,
  methodDesc: MethodDescriptorProto,
  typeOptions: { keepValueType?: boolean; repeated?: boolean } = {},
): Code {
  return messageToTypeName(ctx, methodDesc.outputType, { keepValueType: true });
}

export function responsePromise(ctx: Context, methodDesc: MethodDescriptorProto): Code {
  return code`Promise<${responseType(ctx, methodDesc, { keepValueType: true })}>`;
}

export function responseObservable(ctx: Context, methodDesc: MethodDescriptorProto): Code {
  return code`${observableType(ctx)}<${responseType(ctx, methodDesc, { keepValueType: true })}>`;
}

export function responsePromiseOrObservable(ctx: Context, methodDesc: MethodDescriptorProto): Code {
  const { options } = ctx;
  if (options.returnObservable || methodDesc.serverStreaming) {
    return responseObservable(ctx, methodDesc);
  }
  return responsePromise(ctx, methodDesc);
}

export interface BatchMethod {
  methodDesc: MethodDescriptorProto;
  // a ${package + service + method name} key to identify this method in caches
  uniqueIdentifier: string;
  singleMethodName: string;
  // the property name of the request field on its message, e.g. `entityIds`
  inputFieldName: string;
  // a variable name for the request field's values, which is an identifier even if `inputFieldName` is `entity-ids`
  inputVariableName: string;
  inputType: Code;
  // the property name of the response field on its message
  outputFieldName: string;
  outputType: Code;
  mapType: boolean;
}

export function detectBatchMethod(
  ctx: Context,
  fileDesc: FileDescriptorProto,
  serviceDesc: ServiceDescriptorProto,
  methodDesc: MethodDescriptorProto,
): BatchMethod | undefined {
  const { typeMap } = ctx;
  const nameMatches = methodDesc.name.startsWith("Batch");
  const inputType = typeMap.get(methodDesc.inputType);
  const outputType = typeMap.get(methodDesc.outputType);
  if (nameMatches && inputType && outputType) {
    // TODO: This might be enums?
    const inputTypeDesc = inputType[2] as DescriptorProto;
    const outputTypeDesc = outputType[2] as DescriptorProto;
    if (hasSingleRepeatedField(inputTypeDesc) && hasSingleRepeatedField(outputTypeDesc)) {
      const singleMethodName = methodDesc.name.replace("Batch", "Get");
      // The client reads and writes these fields on the messages, so use their property names, e.g. `entityIds`
      const inputFieldName = getFieldName(inputTypeDesc.field[0], ctx.options);
      // With `useJsonName`, the property name can be any string, but the field name is always an identifier
      const inputVariableName = maybeSnakeToCamel(inputTypeDesc.field[0].name, ctx.options);
      const inputType = basicTypeName(ctx, inputTypeDesc.field[0]); // e.g. repeated string -> string
      const outputFieldName = getFieldName(outputTypeDesc.field[0], ctx.options);
      let outputType = basicTypeName(ctx, outputTypeDesc.field[0]); // e.g. repeated Entity -> Entity
      const mapType = detectMapType(ctx, outputTypeDesc, outputTypeDesc.field[0]);
      if (mapType) {
        outputType = mapType.valueType;
      }
      const uniqueIdentifier = `${maybePrefixPackage(fileDesc, serviceDesc.name)}.${methodDesc.name}`;
      return {
        methodDesc: methodDesc,
        uniqueIdentifier,
        singleMethodName: FormattedMethodDescriptor.formatName(singleMethodName, ctx.options),
        inputFieldName,
        inputVariableName,
        inputType,
        outputFieldName,
        outputType,
        mapType: !!mapType,
      };
    }
  }
  return undefined;
}

function hasSingleRepeatedField(messageDesc: DescriptorProto): boolean {
  return messageDesc.field.length == 1 && messageDesc.field[0].label === FieldDescriptorProto_Label.LABEL_REPEATED;
}

export function isJsTypeFieldOption(options: Options, field: FieldDescriptorProto): boolean {
  return (
    options.useJsTypeOverride &&
    (field.options?.jstype === FieldOptions_JSType.JS_NUMBER || field.options?.jstype === FieldOptions_JSType.JS_STRING)
  );
}
