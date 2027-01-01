import { readFileSync } from "fs";
import { ToStringOpts } from "ts-poet/build/Code";

export enum LongOption {
  NUMBER = "number",
  LONG = "long",
  STRING = "string",
  BIGINT = "bigint",
}

export enum DateOption {
  DATE = "date",
  STRING = "string",
  STRING_NANO = "string-nano",
  TEMPORAL = "temporal",
  TIMESTAMP = "timestamp",
}

export enum JsonTimestampOption {
  RFC3339 = "rfc3339",
  RAW = "raw",
}

export enum DurationOption {
  DURATION = "duration",
  STRING = "string",
}

export enum AnyTypeOption {
  /** @deprecated Kept for existing users of the `{ typeUrl, value }` JSON form; may be removed in the future. */
  TYPE_URL = "typeUrl",
  AT_TYPE = "@type",
}

export enum EnvOption {
  NODE = "node",
  BROWSER = "browser",
  BOTH = "both",
}

export enum OneofOption {
  PROPERTIES = "properties",
  UNIONS = "unions",
  UNIONS_VALUE = "unions-value",
}

export enum ServiceOption {
  GRPC = "grpc-js",
  NICE_GRPC = "nice-grpc",
  GENERIC = "generic-definitions",
  DEFAULT = "default",
  NONE = "none",
}

export enum OutputSchemaOption {
  TRUE = "true",
  NO_FILE_DESCRIPTOR = "no-file-descriptor",
  CONST = "const",
}

export type Options = {
  context: boolean;
  useContextDataloaders: boolean;
  snakeToCamel: Array<"json" | "keys">;
  protoJsonFormat: boolean;
  forceLong: LongOption;
  useJsTypeOverride: boolean;
  globalThisPolyfill: boolean;
  useOptionals: boolean | "none" | "deprecatedOnly" | "messages" | "all"; // boolean is deprecated
  emitDefaultValues: Array<"json-methods">;
  useDate: DateOption;
  useJsonTimestamp: JsonTimestampOption;
  useMongoObjectId: boolean;
  oneof: OneofOption;
  esModuleInterop: boolean;
  fileSuffix: string;
  importSuffix: string;
  outputEncodeMethods: true | false | "encode-only" | "decode-only" | "encode-no-creation";
  outputEncodeIncludeTypes: string;
  outputDecodeIncludeTypes: string;
  outputJsonMethods: true | false | "to-only" | "from-only";
  outputPartialMethods: boolean;
  outputStandaloneFunctions: boolean;
  outputTypeAnnotations: boolean | "static-only" | "optional";
  outputTypeRegistry: boolean;
  stringEnums: boolean;
  constEnums: boolean;
  removeEnumPrefix: boolean;
  enumsAsLiterals: boolean;
  outputClientImpl: boolean | "grpc-web" | "grpc-js";
  outputServices: ServiceOption[];
  addGrpcMetadata: boolean;
  metadataType: string | undefined;
  addNestjsRestParameter: boolean;
  useNestjsFqnServiceName: boolean;
  returnObservable: boolean;
  lowerCaseServiceMethods: boolean;
  nestJs: Array<"client" | "server">;
  nestJsStructEncodeWrappers: boolean;
  env: EnvOption;
  unrecognizedEnum: boolean;
  unrecognizedEnumName: string;
  unrecognizedEnumValue: number;
  exportCommonSymbols: boolean;
  outputSchema: false | OutputSchemaOption[];
  onlyTypes: boolean;
  emitImportedFiles: boolean;
  useAbortSignal: boolean;
  useExactTypes: boolean;
  useAsyncIterable: boolean;
  unknownFields: boolean;
  usePrototypeForDefaults: boolean;
  useJsonName: boolean;
  useJsonWireFormat: boolean;
  useNumericEnumForJson: boolean;
  initializeFieldsAsUndefined: boolean;
  useMapType: boolean;
  useReadonlyTypes: boolean;
  useUnknownForValue: boolean;
  useSnakeTypeName: boolean;
  outputExtensions: boolean;
  outputIndex: boolean;
  M: { [from: string]: string };
  rpcBeforeRequest: boolean;
  rpcAfterResponse: boolean;
  rpcErrorHandler: boolean;
  comments: boolean;
  disableProto2Optionals: boolean;
  disableProto2DefaultValues: boolean;
  useNullAsOptional: boolean;
  annotateFilesWithVersion: boolean;
  noDefaultsForOptionals: boolean;
  bigIntLiteral: boolean;
  typePrefix: string;
  typeSuffix: string;
  messagePrefix: string;
  messageSuffix: string;
  enumPrefix: string;
  enumSuffix: string;
  useDuration: DurationOption;
  anyType: AnyTypeOption;
};

export function defaultOptions(): Options {
  return {
    context: false,
    useContextDataloaders: true,
    snakeToCamel: ["json", "keys"],
    protoJsonFormat: true,
    emitDefaultValues: [],
    globalThisPolyfill: false,
    forceLong: LongOption.NUMBER,
    useJsTypeOverride: false,
    useOptionals: "none",
    useDate: DateOption.DATE,
    useJsonTimestamp: JsonTimestampOption.RFC3339,
    useMongoObjectId: false,
    oneof: OneofOption.PROPERTIES,
    esModuleInterop: false,
    fileSuffix: "",
    importSuffix: "",
    lowerCaseServiceMethods: false,
    outputEncodeMethods: true,
    outputEncodeIncludeTypes: "",
    outputDecodeIncludeTypes: "",
    outputJsonMethods: true,
    outputPartialMethods: true,
    outputStandaloneFunctions: false,
    outputTypeAnnotations: false,
    outputTypeRegistry: false,
    stringEnums: false,
    constEnums: false,
    removeEnumPrefix: false,
    enumsAsLiterals: false,
    outputClientImpl: true,
    outputServices: [],
    returnObservable: false,
    addGrpcMetadata: false,
    metadataType: undefined,
    addNestjsRestParameter: false,
    useNestjsFqnServiceName: false,
    nestJs: [],
    nestJsStructEncodeWrappers: false,
    env: EnvOption.BOTH,
    unrecognizedEnum: true,
    unrecognizedEnumName: "UNRECOGNIZED",
    unrecognizedEnumValue: -1,
    exportCommonSymbols: true,
    outputSchema: false,
    onlyTypes: false,
    emitImportedFiles: true,
    useExactTypes: true,
    useAbortSignal: false,
    useAsyncIterable: false,
    unknownFields: false,
    usePrototypeForDefaults: false,
    useJsonName: false,
    useJsonWireFormat: false,
    useNumericEnumForJson: false,
    initializeFieldsAsUndefined: true,
    useMapType: false,
    useReadonlyTypes: false,
    useUnknownForValue: false,
    useSnakeTypeName: true,
    outputExtensions: false,
    outputIndex: false,
    M: {},
    rpcBeforeRequest: false,
    rpcAfterResponse: false,
    rpcErrorHandler: false,
    comments: true,
    disableProto2Optionals: false,
    disableProto2DefaultValues: false,
    useNullAsOptional: false,
    annotateFilesWithVersion: true,
    noDefaultsForOptionals: false,
    bigIntLiteral: true,
    typePrefix: "",
    typeSuffix: "",
    messagePrefix: "",
    messageSuffix: "",
    enumPrefix: "",
    enumSuffix: "",
    useDuration: DurationOption.DURATION,
    anyType: AnyTypeOption.AT_TYPE,
  };
}

const nestJsOptions: Partial<Options> = {
  lowerCaseServiceMethods: true,
  outputEncodeMethods: false,
  outputJsonMethods: false,
  outputPartialMethods: false,
  outputClientImpl: false,
  useDate: DateOption.TIMESTAMP,
  initializeFieldsAsUndefined: false,
};

/** Whether the grpc-js service definitions are output, which `outputClientImpl=grpc-js` needs for its client. */
export function outputsGrpcJsDefinitions(options: Options): boolean {
  return options.outputServices.includes(ServiceOption.GRPC) || options.outputClientImpl === "grpc-js";
}

export function optionsFromParameter(parameter: string | undefined): Options {
  const options = defaultOptions();
  let parsed: Partial<Options> = {};
  if (parameter) {
    parsed = withOptionsFile(parseParameter(parameter));
    if (parsed.nestJs) {
      Object.assign(options, nestJsOptions);
    }
    Object.assign(options, parsed);
  }

  // Treat nestJs=true as both the client & server interfaces, and nestJs=false as neither
  if ((options.nestJs as any) === true) {
    options.nestJs = ["client", "server"];
  } else if ((options.nestJs as any) === false) {
    options.nestJs = [];
  } else if (typeof options.nestJs === "string") {
    options.nestJs = [options.nestJs];
  }
  for (const value of options.nestJs) {
    if (value !== "client" && value !== "server") {
      throw new Error(`nestJs must be true, false, client, or server, but got '${value}'`);
    }
  }

  // onlyTypes=true implies outputJsonMethods=false,outputEncodeMethods=false,outputClientImpl=false,nestJs=false
  if (options.onlyTypes) {
    options.outputJsonMethods = false;
    options.outputEncodeMethods = false;
    options.outputClientImpl = false;
    options.nestJs = [];
  } else if (
    !options.outputJsonMethods &&
    !options.outputEncodeMethods &&
    !options.outputClientImpl &&
    options.nestJs.length === 0
  ) {
    options.onlyTypes = true;
  }

  // Treat forceLong=true as LONG
  if ((options.forceLong as any) === true) {
    options.forceLong = LongOption.LONG;
  }

  // Treat outputServices=false as NONE
  if ((options.outputServices as any) === false) {
    options.outputServices = [ServiceOption.NONE];
  }
  // Existing type-coercion inside parseParameter leaves a little to be desired.
  if (typeof options.outputServices == "string") {
    options.outputServices = [options.outputServices];
  }
  // Assume the user wants the default service output, unless they're using nestJs, which has
  // its own controllers output (although nestjs users can ask for other services too), or only
  // asked for the grpc-js client.
  if (options.outputServices.length == 0 && options.nestJs.length === 0 && !outputsGrpcJsDefinitions(options)) {
    options.outputServices = [ServiceOption.DEFAULT];
  }
  // If using nestJs + other services, add the encode methods back
  if (options.nestJs.length > 0 && (options.outputServices.length > 0 || outputsGrpcJsDefinitions(options))) {
    options.outputEncodeMethods = true;
  }
  // The grpc-js service definitions encode with ts-proto's own `encode`, which needs the shallow
  // `Struct.wrap`/`unwrap`, so default nestJsStructEncodeWrappers=true unless the user set it
  if (
    options.nestJs.length > 0 &&
    outputsGrpcJsDefinitions(options) &&
    parsed.nestJsStructEncodeWrappers === undefined
  ) {
    options.nestJsStructEncodeWrappers = true;
  }

  // Handle outputSchema=true
  if ((options.outputSchema as any) === true) {
    options.outputSchema = [];
  }
  if (typeof options.outputSchema === "string") {
    options.outputSchema = [options.outputSchema];
  }

  if ((options.useDate as any) === true) {
    // Treat useDate=true as DATE
    options.useDate = DateOption.DATE;
  } else if ((options.useDate as any) === false) {
    // Treat useDate=false as TIMESTAMP
    options.useDate = DateOption.TIMESTAMP;
  }

  if ((options.snakeToCamel as any) === false) {
    options.snakeToCamel = [];
  } else if ((options.snakeToCamel as any) === true) {
    options.snakeToCamel = ["keys", "json"];
  } else if (typeof options.snakeToCamel === "string") {
    options.snakeToCamel = (options.snakeToCamel as string).split("_") as any;
  }

  if (options.protoJsonFormat && !options.snakeToCamel.includes("json")) {
    // protoJSONFormat implies snakeToCamel=json, Message field names must be mapped to lowerCamelCase and become JSON object keys.
    // If the json_name field option is specified, the specified value will be used as the key instead.
    options.snakeToCamel.push("json");
  }

  if ((options.emitDefaultValues as any) === "json-methods") {
    options.emitDefaultValues = ["json-methods"];
  } else {
    options.emitDefaultValues = [];
  }

  if (options.useJsonWireFormat) {
    if (!options.onlyTypes) {
      // useJsonWireFormat requires onlyTypes=true
      options.useJsonWireFormat = false;
    } else {
      // useJsonWireFormat implies stringEnums=true and useDate=string
      options.stringEnums = true;
      options.useDate = DateOption.STRING;
    }
  }

  if (options.nestJs.length === 0) {
    // useNestjsFqnServiceName requires nestJs=true
    options.useNestjsFqnServiceName = false;
  }

  if (options.outputIndex) {
    options.exportCommonSymbols = false;
  }

  if (options.rpcBeforeRequest || options.rpcAfterResponse || options.rpcErrorHandler) {
    const includesGeneric = options.outputServices.includes(ServiceOption.GENERIC);
    options.outputServices = [ServiceOption.DEFAULT];
    if (includesGeneric) {
      options.outputServices.push(ServiceOption.GENERIC);
    }
  }

  if (options.unrecognizedEnumValue) {
    // Make sure to cast number options to an actual number
    options.unrecognizedEnumValue = Number(options.unrecognizedEnumValue);
  }

  if (
    options.outputStandaloneFunctions &&
    (options.outputTypeRegistry ||
      options.outputTypeAnnotations === "static-only" ||
      options.outputServices.includes(ServiceOption.GENERIC) ||
      options.nestJs.length > 0 ||
      options.useMongoObjectId)
  ) {
    throw new Error(
      "outputStandaloneFunctions=true can't be used with outputTypeRegistry=true, outputTypeAnnotations=static-only, outputServices=generic-definitions, nestJs=true, or useMongoObjectId=true",
    );
  }

  if (
    options.outputClientImpl === "grpc-js" &&
    (options.nestJs.includes("client") || options.outputServices.includes(ServiceOption.NICE_GRPC))
  ) {
    throw new Error(
      "outputClientImpl=grpc-js can't be used with nestJs=true, nestJs=client, or outputServices=nice-grpc, which output a client with the same name",
    );
  }

  return options;
}

// A very naive parse function, eventually could/should use iots/runtypes
function parseParameter(parameter: string): Options {
  const options = { M: {} } as any;
  parameter.split(",").forEach((param) => {
    // same as protoc-gen-go https://github.com/protocolbuffers/protobuf-go/blob/bf9455640daabb98c93b5b5e71628f3f813d57bb/compiler/protogen/protogen.go#L168-L171
    const optionSeparatorPos = param.indexOf("=");
    const key = param.substring(0, optionSeparatorPos);
    const value = parseParamValue(param.substring(optionSeparatorPos + 1));
    if (key.charAt(0) === "M") {
      if (typeof value !== "string") {
        console.warn(`ignoring invalid M option: '${param}'`);
      } else {
        const mKey = key.substring(1);
        if (options.M[mKey]) {
          console.warn(`received conflicting M options: '${param}' will override 'M${mKey}=${options.M[mKey]}'`);
        }
        if (param.endsWith(".ts")) {
          console.warn(`received M option '${param}' ending in '.ts' this is usually a mistake`);
        }
        options.M[mKey] = value;
      }
    } else if (options[key]) {
      options[key] = Array.isArray(options[key]) ? [...options[key], value] : [options[key], value];
    } else {
      options[key] = value;
    }
  });
  return options;
}

function parseParamValue(value: string): string | boolean {
  return value === "true" ? true : value === "false" ? false : value;
}

// Merges the options from an `optionsFile=<path>` JSON file, if one was given, into the
// options parsed from the protoc parameter, which take precedence over the file's values.
function withOptionsFile(parsed: Options): Options {
  const { optionsFile, ...params } = parsed as Options & { optionsFile?: unknown };
  if (optionsFile === undefined) {
    return parsed;
  }
  if (typeof optionsFile !== "string" || optionsFile === "") {
    throw new Error(`optionsFile must be set to a single file path, but got '${optionsFile}'`);
  }
  const fromFile = readOptionsFile(optionsFile);
  return { ...fromFile, ...params, M: { ...fromFile.M, ...params.M } };
}

// Reads a JSON object of options, e.g. `{ "useDate": "string", "outputServices": ["grpc-js", "generic-definitions"] }`,
// and returns the same values that `parseParameter` would for the equivalent protoc parameters.
function readOptionsFile(path: string): Options {
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(path, "utf-8"));
  } catch (e) {
    throw new Error(`Could not read optionsFile '${path}': ${(e as Error).message}`);
  }
  if (typeof json !== "object" || json === null || Array.isArray(json)) {
    throw new Error(`optionsFile '${path}' must contain a JSON object of options`);
  }
  const options = { M: {} } as any;
  for (const [key, value] of Object.entries(json)) {
    if (key === "optionsFile") {
      throw new Error(`optionsFile '${path}' can't set optionsFile`);
    } else if (key.charAt(0) === "M") {
      if (typeof value !== "string") {
        throw new Error(`optionsFile '${path}' must set ${key} to a string, but got ${JSON.stringify(value)}`);
      }
      options.M[key.substring(1)] = value;
    } else if (isOptionValue(value)) {
      options[key] = normalizeOptionValue(value);
    } else if (Array.isArray(value) && value.length > 0 && value.every(isOptionValue)) {
      // A single-element array is the same as passing the option once
      options[key] = value.length === 1 ? normalizeOptionValue(value[0]) : value.map(normalizeOptionValue);
    } else {
      throw new Error(
        `optionsFile '${path}' must set ${key} to a string, number, boolean, or non-empty array of them, but got ${JSON.stringify(value)}`,
      );
    }
  }
  return options;
}

function isOptionValue(value: unknown): value is string | number | boolean {
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean";
}

function normalizeOptionValue(value: string | number | boolean): string | boolean {
  return parseParamValue(String(value));
}

export function getTsPoetOpts(
  options: Options,
  tsProtoVersion: string,
  protocVersion: string,
  fileName?: string,
): ToStringOpts {
  const { importSuffix, esModuleInterop } = options;
  const pbjs = "protobufjs/minimal" + importSuffix;

  return {
    // Comment block at the top of every source file, since these comments require specific
    // syntax incompatible with ts-poet, we will hard-code the string and prepend to the
    // generator output.
    prefix: `// Code generated by protoc-gen-ts_proto. DO NOT EDIT.${
      options.annotateFilesWithVersion
        ? `
// versions:
//   protoc-gen-ts_proto  ${tsProtoVersion}
//   protoc               ${protocVersion}`
        : ""
    }
${fileName ? `// source: ${fileName}` : ""}

    /* eslint-disable */`,
    dprintOptions: { preferSingleLine: true, lineWidth: 120 },
    forceRequireImport: esModuleInterop ? [] : ["long"],
    forceDefaultImport: esModuleInterop ? [pbjs] : [],
    forceModuleImport: esModuleInterop ? [] : [pbjs],
  };
}

export function addTypeToMessages(options: Options): boolean {
  return (
    (options.outputTypeAnnotations || options.outputTypeRegistry) && options.outputTypeAnnotations !== "static-only"
  );
}
