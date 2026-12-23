import { LongOption, Options, defaultOptions } from "../src/options";
import { defaultValue, messageToTypeName, shouldReplaceEqualMapKey, TypeMap } from "../src/types";
import {
  DescriptorProto,
  FieldDescriptorProto,
  FieldDescriptorProto_Label,
  FieldDescriptorProto_Type,
} from "ts-proto-descriptors";
import { Code, code, imp } from "ts-poet";
import { Utils } from "../src/main";

const fakeProto = undefined as any;

describe("types", () => {
  describe("defaultValue", () => {
    const proto2Ctx = { options: defaultOptions(), currentFile: { isProto3Syntax: false } } as any;
    const field = (type: FieldDescriptorProto_Type, defaultValue: string) =>
      ({ type, defaultValue }) as FieldDescriptorProto;

    it.each([
      ["inf", "Infinity"],
      ["-inf", "-Infinity"],
      ["nan", "NaN"],
      ["1.5", "1.5"],
    ])("emits a valid JS expression for the proto2 double default %s", (protoc, expected) => {
      expect(defaultValue(proto2Ctx, field(FieldDescriptorProto_Type.TYPE_DOUBLE, protoc))).toEqual(expected);
    });

    it("emits a valid JS expression for a proto2 float default of inf", () => {
      expect(defaultValue(proto2Ctx, field(FieldDescriptorProto_Type.TYPE_FLOAT, "inf"))).toEqual("Infinity");
    });
  });

  describe("shouldReplaceEqualMapKey", () => {
    const mapField = FieldDescriptorProto.fromPartial({
      name: "lookup",
      number: 1,
      label: FieldDescriptorProto_Label.LABEL_REPEATED,
      type: FieldDescriptorProto_Type.TYPE_MESSAGE,
      typeName: ".Test.LookupEntry",
    });
    const messageDesc = DescriptorProto.fromPartial({ name: "Test", field: [mapField] });
    const ctx = (keyType: FieldDescriptorProto_Type, forceLong: LongOption, useMapType: boolean) => {
      const entry = DescriptorProto.fromPartial({
        name: "LookupEntry",
        options: { mapEntry: true },
        field: [
          {
            name: "key",
            number: 1,
            label: FieldDescriptorProto_Label.LABEL_OPTIONAL,
            type: keyType,
          },
          {
            name: "value",
            number: 2,
            label: FieldDescriptorProto_Label.LABEL_OPTIONAL,
            type: FieldDescriptorProto_Type.TYPE_INT64,
          },
        ],
      });
      return {
        options: { ...defaultOptions(), forceLong, useMapType },
        utils: { Long: imp("Long=long") },
        typeMap: new Map([[".Test.LookupEntry", ["test", "Test_LookupEntry", entry]]]),
      } as any;
    };

    it.each([
      {
        descr: "int64 key under forceLong=long",
        keyType: FieldDescriptorProto_Type.TYPE_INT64,
        forceLong: LongOption.LONG,
        useMapType: false,
        expected: true,
      },
      {
        descr: "uint64 key under forceLong=long",
        keyType: FieldDescriptorProto_Type.TYPE_UINT64,
        forceLong: LongOption.LONG,
        useMapType: false,
        expected: true,
      },
      {
        descr: "fixed64 key with useMapType",
        keyType: FieldDescriptorProto_Type.TYPE_FIXED64,
        forceLong: LongOption.LONG,
        useMapType: true,
        expected: true,
      },
      {
        descr: "int32 key with useMapType",
        keyType: FieldDescriptorProto_Type.TYPE_INT32,
        forceLong: LongOption.LONG,
        useMapType: true,
        expected: false,
      },
      {
        descr: "string key with useMapType",
        keyType: FieldDescriptorProto_Type.TYPE_STRING,
        forceLong: LongOption.LONG,
        useMapType: true,
        expected: false,
      },
      {
        descr: "bool key with useMapType",
        keyType: FieldDescriptorProto_Type.TYPE_BOOL,
        forceLong: LongOption.LONG,
        useMapType: true,
        expected: false,
      },
      {
        descr: "int64 key under forceLong=bigint",
        keyType: FieldDescriptorProto_Type.TYPE_INT64,
        forceLong: LongOption.BIGINT,
        useMapType: false,
        expected: false,
      },
      {
        descr: "int64 key under forceLong=string with useMapType",
        keyType: FieldDescriptorProto_Type.TYPE_INT64,
        forceLong: LongOption.STRING,
        useMapType: true,
        expected: false,
      },
      {
        descr: "int64 key under forceLong=number with useMapType",
        keyType: FieldDescriptorProto_Type.TYPE_INT64,
        forceLong: LongOption.NUMBER,
        useMapType: true,
        expected: false,
      },
    ])("returns $expected for $descr", ({ keyType, forceLong, useMapType, expected }) => {
      expect(shouldReplaceEqualMapKey(ctx(keyType, forceLong, useMapType), messageDesc, mapField)).toBe(expected);
    });
  });

  describe("messageToTypeName", () => {
    type TestCase = {
      descr: string;
      typeMap: TypeMap;
      protoType: string;
      options?: Options;
      expected: Code;
    };
    const testCases: Array<TestCase> = [
      {
        descr: "top-level messages",
        typeMap: new Map([[".namespace.Message", ["namespace", "Message", fakeProto]]]),
        protoType: ".namespace.Message",
        expected: code`${imp("Message@./namespace")}`,
      },
      {
        descr: "nested messages",
        typeMap: new Map([[".namespace.Message.Inner", ["namespace", "Message_Inner", fakeProto]]]),
        protoType: ".namespace.Message.Inner",
        expected: code`${imp("Message_Inner@./namespace")}`,
      },
      {
        descr: "nested messages: .js import suffix",
        typeMap: new Map([[".namespace.Message.Inner", ["namespace", "Message_Inner", fakeProto]]]),
        protoType: ".namespace.Message.Inner",
        options: { ...defaultOptions(), importSuffix: ".js" },
        expected: code`${imp("Message_Inner@./namespace.js")}`,
      },
      {
        descr: "value types",
        typeMap: new Map(),
        protoType: ".google.protobuf.StringValue",
        expected: code`string | undefined`,
      },
      {
        descr: "value types (useOptionals=true)",
        typeMap: new Map(),
        protoType: ".google.protobuf.StringValue",
        options: { ...defaultOptions(), useOptionals: true },
        expected: code`string | undefined`,
      },
      {
        descr: 'value types (useOptionals="all")',
        typeMap: new Map(),
        protoType: ".google.protobuf.StringValue",
        options: { ...defaultOptions(), useOptionals: "all" },
        expected: code`string | undefined`,
      },
      {
        descr: 'use "null" value instead of "undefined" (useNullAsOptional=true)',
        typeMap: new Map(),
        protoType: ".google.protobuf.StringValue",
        options: { ...defaultOptions(), useNullAsOptional: true },
        expected: code`string | null`,
      },
    ];
    testCases.forEach((t) =>
      it(t.descr, async () => {
        const ctx = {
          options: defaultOptions(),
          utils: undefined as any as Utils,
          ...t,
          currentFile: {
            isProto3Syntax: false,
            isEdition: false,
            edition: undefined,
          },
        };
        const got = messageToTypeName(ctx, t.protoType);
        expect(got.toString()).toEqual(t.expected.toString());
      }),
    );
  });
});
