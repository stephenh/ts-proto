import { Context } from "./context";
import { code, Code } from "ts-poet";
import { DescriptorProto } from "ts-proto-descriptors";
import { defaultValue, getMessageMethod, wrapperTypeName } from "./types";
import { DateOption } from "./options";

export function generateEncoder(ctx: Context, typeName: string): Code {
  const name = wrapperTypeName(ctx.options, typeName);
  const encode = getMessageMethod(ctx, typeName, "encode");
  if (!name) {
    return code`${encode}(value).finish()`;
  }

  if (name == "Timestamp") {
    let value = code`value`;
    if (
      ctx.options.useDate === DateOption.DATE ||
      ctx.options.useDate === DateOption.STRING ||
      ctx.options.useDate === DateOption.STRING_NANO ||
      ctx.options.useDate === DateOption.TEMPORAL
    ) {
      value = code`${ctx.utils.toTimestamp}(${value})`;
    }
    return code`${encode}(${value}).finish()`;
  }

  if (name == "Struct" || name == "Value") {
    return code`${encode}(${getMessageMethod(ctx, typeName, "wrap")}(value)).finish()`;
  }

  if (name == "ListValue") {
    return code`${encode}({values: value ?? []}).finish()`;
  }

  switch (name) {
    case "StringValue":
      return code`${encode}({value: value ?? ""}).finish()`;
    case "Int32Value":
    case "UInt32Value":
    case "DoubleValue":
    case "FloatValue":
      return code`${encode}({value: value ?? 0}).finish()`;
    case "Int64Value":
    case "UInt64Value":
    case "BytesValue":
      return code`${encode}({value: value ?? ${zeroValue(ctx, typeName)}}).finish()`;
    case "BoolValue":
      return code`${encode}({value: value ?? false}).finish()`;
  }

  throw new Error(`unknown wrapper type: ${name}`);
}

/** The zero of a wrapper type's `value` field, whose TypeScript type depends on `forceLong` and `env`. */
export function zeroValue(ctx: Context, typeName: string): Code {
  const wrapper = ctx.typeMap.get(typeName)![2] as DescriptorProto;
  // `defaultValue` returns undefined with noDefaultsForOptionals, but here we always need a value
  const options = { ...ctx.options, noDefaultsForOptionals: false };
  return code`${defaultValue({ ...ctx, options }, wrapper.field[0])}`;
}

export function generateDecoder(ctx: Context, typeName: string): Code {
  const { options } = ctx;
  let name = wrapperTypeName(ctx.options, typeName);
  const decoder = code`${getMessageMethod(ctx, typeName, "decode")}(value)`;
  if (!name) {
    return decoder;
  }

  if (name == "Timestamp") {
    if (
      ctx.options.useDate === DateOption.DATE ||
      ctx.options.useDate === DateOption.STRING ||
      ctx.options.useDate === DateOption.STRING_NANO ||
      ctx.options.useDate === DateOption.TEMPORAL
    ) {
      return code`${ctx.utils.fromTimestamp}(${decoder})`;
    }
    return decoder;
  }

  if (name == "Struct" || name == "ListValue" || name == "Value") {
    return code`${getMessageMethod(ctx, typeName, "unwrap")}(${decoder})`;
  }

  return unwrapWrapper(ctx, typeName, decoder);
}

/** Reads the value of a decoded wrapper type, such as `google.protobuf.BoolValue`. */
export function unwrapWrapper(ctx: Context, typeName: string, decoded: Code): Code {
  // A wrapper that holds zero is an empty message, whose `value` noDefaultsForOptionals leaves undefined
  return ctx.options.noDefaultsForOptionals
    ? code`${decoded}.value ?? ${zeroValue(ctx, typeName)}`
    : code`${decoded}.value`;
}
