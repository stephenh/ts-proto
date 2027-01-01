import { FileDescriptorProto, MethodDescriptorProto, ServiceDescriptorProto } from "ts-proto-descriptors";
import { Code, code, def, imp, Import, joinCode } from "ts-poet";
import {
  detectBatchMethod,
  isEmptyType,
  isStructTypeName,
  messageToTypeName,
  observableType,
  valueTypeName,
} from "./types";
import SourceInfo, { Fields } from "./sourceInfo";
import { contextTypeVar } from "./main";
import { assertInstanceOf, FormattedMethodDescriptor, maybeAddComment, maybePrefixPackage, singular } from "./utils";
import { camelToSnake, uncapitalize } from "./case";
import { Context } from "./context";
import { ServiceOption } from "./options";

const ServerUnaryCall = imp("t:ServerUnaryCall@@grpc/grpc-js");
const ServerReadableStream = imp("t:ServerReadableStream@@grpc/grpc-js");
const ServerWritableStream = imp("t:ServerWritableStream@@grpc/grpc-js");
const ServerDuplexStream = imp("t:ServerDuplexStream@@grpc/grpc-js");

export function generateNestjsServiceController(
  ctx: Context,
  fileDesc: FileDescriptorProto,
  sourceInfo: SourceInfo,
  serviceDesc: ServiceDescriptorProto,
): Code {
  const { options } = ctx;
  const chunks: Code[] = [];

  const Metadata = imp("t:Metadata@@grpc/grpc-js");

  maybeAddComment(options, sourceInfo, chunks, serviceDesc.options?.deprecated);
  const t = options.context ? `<${contextTypeVar(options)}>` : "";
  chunks.push(code`
    export interface ${def(`${serviceDesc.name}Controller`)}${t} {
  `);

  serviceDesc.method.forEach((methodDesc, index) => {
    assertInstanceOf(methodDesc, FormattedMethodDescriptor);
    const info = sourceInfo.lookup(Fields.service.method, index);
    maybeAddComment(options, info, chunks, serviceDesc.options?.deprecated);

    // With `protoPath`, NestJS encodes the response with @grpc/proto-loader, which leaves out any missing fields,
    // i.e. the client receives them as their default values, so it's okay to accept partial responses.
    // ts-proto's own `encode`, used with `packageDefinition`, needs complete messages instead.
    const outputType = methodMessageType(ctx, methodDesc.outputType, options.outputPartialMethods);

    const params: Code[] = [];
    if (options.context) {
      params.push(code`ctx: Context`);
    }
    params.push(code`request: ${methodRequestType(ctx, methodDesc)}`);
    // NestJS calls controller methods with the request, the metadata and the grpc-js call
    if (options.addGrpcMetadata) {
      const q = options.addNestjsRestParameter ? "" : "?";
      params.push(code`metadata${q}: ${Metadata}`);
      // With addNestjsRestParameter we leave the call's position to `...rest`, as custom
      // parameter decorators may put something else there
      if (!options.addNestjsRestParameter) {
        const inputType = methodMessageType(ctx, methodDesc.inputType);
        params.push(code`call?: ${serverCallType(methodDesc)}<${inputType}, ${outputType}>`);
      }
    }
    if (options.addNestjsRestParameter) {
      params.push(code`...rest: any`);
    }

    // Return observable for interface only configuration, passing returnObservable=true and methodDesc.serverStreaming=true
    let returns: Code;
    if (isEmptyType(methodDesc.outputType)) {
      returns = code`void | Promise<void>`;
    } else if (options.returnObservable || methodDesc.serverStreaming) {
      returns = code`${observableType(ctx)}<${outputType}>`;
    } else {
      // generate nestjs union type
      returns = code`
        Promise<${outputType}>
        | ${observableType(ctx)}<${outputType}>
        | ${outputType}
      `;
    }

    chunks.push(code`
      ${methodDesc.formattedName}(${joinCode(params, { on: ", " })}): ${returns};
    `);

    if (options.context && options.useContextDataloaders) {
      const batchMethod = detectBatchMethod(ctx, fileDesc, serviceDesc, methodDesc);
      if (batchMethod) {
        const maybeCtx = options.context ? "ctx: Context," : "";
        chunks.push(code`
          ${batchMethod.singleMethodName}(
            ${maybeCtx}
            ${singular(batchMethod.inputVariableName)}: ${batchMethod.inputType},
          ): Promise<${batchMethod.outputType}>;
        `);
      }
    }
  });

  chunks.push(code`}`);
  return joinCode(chunks, { on: "\n\n" });
}

/**
 * The type of a single message that a method takes or returns.
 *
 * With `packageDefinition`, the grpc-js service definitions convert a `Struct` to and from a plain object, so that's
 * what controllers and clients see. It's never partial, because a plain object has no fields that could be missing.
 */
function methodMessageType(ctx: Context, protoType: string, partial: boolean = false): Code {
  if (ctx.options.outputServices.includes(ServiceOption.GRPC) && isStructTypeName(protoType)) {
    const plainType = valueTypeName(ctx, protoType);
    if (plainType) return plainType;
  }
  const typeName = messageToTypeName(ctx, protoType, { keepValueType: true });
  return partial ? code`${ctx.utils.DeepPartial}<${typeName}>` : typeName;
}

/** The type of a method's `request` parameter, i.e. an observable of messages if the client streams them. */
function methodRequestType(ctx: Context, methodDesc: MethodDescriptorProto, partial: boolean = false): Code {
  const typeName = methodMessageType(ctx, methodDesc.inputType, partial);
  return methodDesc.clientStreaming ? code`${observableType(ctx)}<${typeName}>` : typeName;
}

/** The type of the grpc-js call that NestJS passes to a controller method, which depends on how the method streams. */
function serverCallType(methodDesc: MethodDescriptorProto): Import {
  if (methodDesc.clientStreaming) {
    return methodDesc.serverStreaming ? ServerDuplexStream : ServerReadableStream;
  }
  return methodDesc.serverStreaming ? ServerWritableStream : ServerUnaryCall;
}

export function generateNestjsServiceClient(
  ctx: Context,
  fileDesc: FileDescriptorProto,
  sourceInfo: SourceInfo,
  serviceDesc: ServiceDescriptorProto,
): Code {
  const { options } = ctx;
  const chunks: Code[] = [];

  const Metadata = imp("t:Metadata@@grpc/grpc-js");

  maybeAddComment(options, sourceInfo, chunks);
  const t = options.context ? `<${contextTypeVar(options)}>` : ``;
  chunks.push(code`
    export interface ${def(`${serviceDesc.name}Client`)}${t} {
  `);

  serviceDesc.method.forEach((methodDesc, index) => {
    assertInstanceOf(methodDesc, FormattedMethodDescriptor);
    const params: Code[] = [];
    if (options.context) {
      params.push(code`ctx: Context`);
    }
    // With `protoPath`, NestJS encodes the request with @grpc/proto-loader, which leaves out any missing fields,
    // i.e. the server receives them as their default values, so it's okay to accept partial requests.
    // ts-proto's own `encode`, used with `packageDefinition`, needs complete messages instead.
    params.push(code`request: ${methodRequestType(ctx, methodDesc, options.outputPartialMethods)}`);
    // Callers don't have to send metadata, even when it's followed by `...rest`
    if (options.addGrpcMetadata) {
      params.push(code`metadata?: ${Metadata}`);
    }
    if (options.addNestjsRestParameter) {
      params.push(code`...rest: any`);
    }

    // Return observable since nestjs client always returns an Observable
    const returns = code`${observableType(ctx)}<${methodMessageType(ctx, methodDesc.outputType)}>`;

    const info = sourceInfo.lookup(Fields.service.method, index);
    maybeAddComment(options, info, chunks, methodDesc.options?.deprecated);
    chunks.push(code`
      ${methodDesc.formattedName}(
        ${joinCode(params, { on: "," })}
      ): ${returns};
    `);

    if (options.context && options.useContextDataloaders) {
      const batchMethod = detectBatchMethod(ctx, fileDesc, serviceDesc, methodDesc);
      if (batchMethod) {
        const maybeContext = options.context ? `ctx: Context,` : "";
        chunks.push(code`
          ${batchMethod.singleMethodName}(
            ${maybeContext}
            ${singular(batchMethod.inputVariableName)}
          ): Promise<${batchMethod.inputType}>;
        `);
      }
    }
  });

  chunks.push(code`}`);
  return joinCode(chunks, { on: "\n\n" });
}

export function generateNestjsGrpcServiceMethodsDecorator(
  ctx: Context,
  fileDesc: FileDescriptorProto,
  serviceDesc: ServiceDescriptorProto,
): Code {
  const { options } = ctx;
  const GrpcMethod = imp("GrpcMethod@@nestjs/microservices");
  const GrpcStreamMethod = imp("GrpcStreamMethod@@nestjs/microservices");

  const serviceName = options.useNestjsFqnServiceName
    ? maybePrefixPackage(fileDesc, serviceDesc.name)
    : serviceDesc.name;

  const grpcMethods = serviceDesc.method
    .filter((m) => !m.clientStreaming)
    .map((m) => {
      assertInstanceOf(m, FormattedMethodDescriptor);
      return m.formattedName;
    })
    .map((n) => `"${n}"`);

  const grpcStreamMethods = serviceDesc.method
    .filter((m) => m.clientStreaming)
    .map((m) => {
      assertInstanceOf(m, FormattedMethodDescriptor);
      return m.formattedName;
    })
    .map((n) => `"${n}"`);

  return code`
    export function ${def(`${serviceDesc.name}ControllerMethods`)}() {
      return function(constructor: Function) {
        const grpcMethods: string[] = [${grpcMethods.join(", ")}];
        for (const method of grpcMethods) {
          const descriptor: any = Reflect.getOwnPropertyDescriptor(constructor.prototype, method);
          ${GrpcMethod}('${serviceName}', method)(constructor.prototype[method], method, descriptor);
          Object.defineProperty(constructor.prototype, method, descriptor);
        }
        const grpcStreamMethods: string[] = [${grpcStreamMethods.join(", ")}];
        for (const method of grpcStreamMethods) {
          const descriptor: any = Reflect.getOwnPropertyDescriptor(constructor.prototype, method);
          ${GrpcStreamMethod}('${serviceName}', method)(constructor.prototype[method], method, descriptor);
          Object.defineProperty(constructor.prototype, method, descriptor);
        }
      };
    }
  `;
}

/**
 * The name of a `FOO_PACKAGE_NAME` or `FOO_PACKAGE_DEFINITION` const, i.e. `PACKAGE_NAME` or
 * `PACKAGE_DEFINITION` for a file without a package.
 */
export function nestjsPackageConstName(fileDesc: FileDescriptorProto, suffix: string): string {
  const prefix = camelToSnake(fileDesc.package.replace(/\./g, "_"));
  return prefix ? `${prefix}_${suffix}` : suffix;
}

/**
 * Generates a `@grpc/grpc-js` package definition with the file's `outputServices=grpc-js` service
 * definitions, which NestJS accepts as `packageDefinition` instead of a `protoPath`.
 */
export function generateNestjsPackageDefinition(fileDesc: FileDescriptorProto): Code {
  const services = fileDesc.service.map(
    (serviceDesc) => code`'${maybePrefixPackage(fileDesc, serviceDesc.name)}': ${serviceDesc.name}Service,`,
  );
  return code`
    export const ${nestjsPackageConstName(fileDesc, "PACKAGE_DEFINITION")} = {
      ${joinCode(services, { on: "\n" })}
    };
  `;
}
