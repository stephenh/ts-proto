import { ValueMessage } from "./value";

import { ValueMessage as PbValueMessage } from "./pbjs";

describe("values", () => {
  it("json value", () => {
    const s1 = ValueMessage.fromJSON({
      value: "Hello",
      anyList: [1, "foo", true],
      repeatedAny: [2, "bar", false],
      nullValue: null,
    });

    const s2 = PbValueMessage.decode(ValueMessage.encode(s1).finish());

    expect(s2).toMatchInlineSnapshot(`
      {
        "anyList": {
          "values": [
            {
              "numberValue": 1,
            },
            {
              "stringValue": "foo",
            },
            {
              "boolValue": true,
            },
          ],
        },
        "repeatedAny": [
          {
            "numberValue": 2,
          },
          {
            "stringValue": "bar",
          },
          {
            "boolValue": false,
          },
        ],
        "value": {
          "stringValue": "Hello",
        },
      }
    `);
  });

  it("decodes lists of any types correctly", () => {
    const s1 = ValueMessage.fromJSON({
      anyList: [1, "foo", true],
      repeatedAny: [2, "bar", false, { key: "value" }],
    });
    expect(s1).toEqual({
      anyList: [1, "foo", true],
      repeatedAny: [2, "bar", false, { key: "value" }],
      repeatedStrings: [],
    });
  });

  it("toJson", () => {
    const s1 = ValueMessage.fromPartial({
      anyList: [1],
      repeatedAny: [2],
    });
    expect(s1).toEqual({ anyList: [1], repeatedAny: [2], repeatedStrings: [] });
  });

  it("keeps a null value in fromPartial", () => {
    // null is a valid google.protobuf.Value (NullValue), not an unset field.
    const s1 = ValueMessage.fromPartial({ value: null });
    expect(s1.value).toBeNull();

    const s2 = PbValueMessage.decode(ValueMessage.encode(s1).finish());
    expect(s2.value).toEqual({ nullValue: 0 });
    expect(ValueMessage.decode(ValueMessage.encode(s1).finish()).value).toBeNull();
  });

  it("leaves an unset value undefined in fromPartial", () => {
    const s1 = ValueMessage.fromPartial({});
    expect(s1.value).toBeUndefined();
    expect(PbValueMessage.decode(ValueMessage.encode(s1).finish()).value).toBeNull();
  });

  it("keeps a null value in fromJSON", () => {
    // In the proto3 JSON mapping, null for a google.protobuf.Value field is NullValue, not an unset field.
    const s1 = ValueMessage.fromJSON({ value: null });
    expect(s1.value).toBeNull();
    expect(PbValueMessage.decode(ValueMessage.encode(s1).finish()).value).toEqual({ nullValue: 0 });
  });

  it("keeps a null value in a oneof in fromJSON", () => {
    const s1 = ValueMessage.fromJSON({ oneofValue: null });
    expect(s1.oneofValue).toBeNull();
    const s2 = PbValueMessage.decode(ValueMessage.encode(s1).finish());
    expect(s2.kind).toEqual("oneofValue");
    expect(s2.oneofValue).toEqual({ nullValue: 0 });
  });

  it("round trips a null value through toJSON and fromJSON", () => {
    const s1 = ValueMessage.fromPartial({ value: null, oneofValue: null });
    const s2 = ValueMessage.fromJSON(JSON.parse(JSON.stringify(ValueMessage.toJSON(s1))));
    expect(s2).toEqual(s1);
  });

  it("leaves an absent value undefined in fromJSON", () => {
    const s1 = ValueMessage.fromJSON({});
    expect(s1.value).toBeUndefined();
    expect(s1.oneofValue).toBeUndefined();
    expect(ValueMessage.encode(s1).finish()).toEqual(new Uint8Array(0));
  });
});
