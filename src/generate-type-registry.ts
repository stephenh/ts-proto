import { code, Code, imp, joinCode } from "ts-poet";
import { BaseContext } from "./context";
import { impFile } from "./utils";
import { addTypeToMessages } from "./options";

export function generateTypeRegistry(ctx: BaseContext): Code {
  const chunks: Code[] = [];

  chunks.push(generateMessageType(ctx));

  if (addTypeToMessages(ctx.options)) {
    // With outputTypeAnnotations=optional, messages declare `$type?`, so the registry has to accept them.
    const optional = ctx.options.outputTypeAnnotations === "optional" ? "?" : "";
    chunks.push(code`
    export type UnknownMessage = {$type${optional}: string};
  `);
  } else {
    chunks.push(code`
    export type UnknownMessage = unknown;
  `);
  }

  chunks.push(code`
    export const messageTypeRegistry = new Map<string, MessageType>();
  `);

  chunks.push(code` ${ctx.utils.Builtin.ifUsed} ${ctx.utils.DeepPartial.ifUsed}`);

  return joinCode(chunks, { on: "\n\n" });
}

function generateMessageType(ctx: BaseContext): Code {
  const chunks: Code[] = [];

  chunks.push(code`export interface MessageType<Message extends UnknownMessage = UnknownMessage> {`);

  if (addTypeToMessages(ctx.options)) {
    chunks.push(code`$type: Message['$type'];`);
  } else {
    chunks.push(code`$type: string;`);
  }

  // Only declare the methods that are actually generated on each message, e.g. with
  // `outputJsonMethods=to-only` the messages have no `fromJSON` to register.
  const { outputEncodeMethods, outputJsonMethods } = ctx.options;
  const hasEncode =
    outputEncodeMethods === true ||
    outputEncodeMethods === "encode-only" ||
    outputEncodeMethods === "encode-no-creation";
  const hasDecode = outputEncodeMethods === true || outputEncodeMethods === "decode-only";

  const BinaryReader = imp("t:BinaryReader@@bufbuild/protobuf/wire");
  const BinaryWriter = imp("t:BinaryWriter@@bufbuild/protobuf/wire");

  if (hasEncode) {
    chunks.push(code`encode(message: Message, writer?: ${BinaryWriter}): ${BinaryWriter};`);
  }
  if (hasDecode) {
    chunks.push(code`decode(input: ${BinaryReader} | Uint8Array, length?: number, base?: Message): Message;`);
  }

  if (outputJsonMethods === true || outputJsonMethods === "from-only") {
    chunks.push(code`fromJSON(object: any): Message;`);
  }
  if (outputJsonMethods === true || outputJsonMethods === "to-only") {
    chunks.push(code`toJSON(message: Message): unknown;`);
  }

  if (ctx.options.outputPartialMethods) {
    chunks.push(code`fromPartial(object: ${ctx.utils.DeepPartial}<Message>): Message;`);
  }

  chunks.push(code`}`);

  return joinCode(chunks, { on: "\n" });
}
