import { StringValue } from "./google/protobuf/wrappers";
import { Collections, EchoService, Wrappers } from "./use-wrapper-types";

describe("use-wrapper-types", () => {
  const wrappers: Wrappers = {
    string: { value: "a" },
    int32: { value: -1 },
    uint32: { value: 1 },
    int64: { value: -9007199254740993n },
    uint64: { value: 18446744073709551615n },
    float: { value: 0.5 },
    double: { value: Infinity },
    bool: { value: false },
    bytes: { value: new Uint8Array([1, 2]) },
  };
  const wrappersJson = {
    string: "a",
    int32: -1,
    uint32: 1,
    int64: "-9007199254740993",
    uint64: "18446744073709551615",
    float: 0.5,
    double: "Infinity",
    bool: false,
    bytes: "AQI=",
  };
  const collections: Collections = {
    strings: [{ value: "a" }, { value: "" }],
    int64s: [{ value: 1n }],
    doubles: { a: { value: 1.5 } },
    uint64s: { a: { value: 2n } },
    bytes: { a: { value: new Uint8Array([3]) } },
    bool: undefined,
    int64: { value: 0n },
  };
  const collectionsJson = {
    strings: ["a", ""],
    int64s: ["1"],
    doubles: { a: 1.5 },
    uint64s: { a: "2" },
    bytes: { a: "Aw==" },
    int64: "0",
  };

  it("encodes and decodes the wrapper messages", () => {
    expect(Wrappers.decode(Wrappers.encode(wrappers).finish())).toEqual(wrappers);
    expect(Collections.decode(Collections.encode(collections).finish())).toEqual(collections);
  });

  it("keeps the JSON of the wrapper types", () => {
    expect(Wrappers.toJSON(wrappers)).toEqual(wrappersJson);
    expect(Wrappers.fromJSON(wrappersJson)).toEqual(wrappers);
    expect(Collections.toJSON(collections)).toEqual(collectionsJson);
    expect(Collections.fromJSON(collectionsJson)).toEqual(collections);
  });

  it("leaves wrappers that are not set undefined", () => {
    const empty = Wrappers.create();
    expect(empty.string).toBeUndefined();
    expect(Wrappers.encode(empty).finish()).toHaveLength(0);
    expect(Wrappers.toJSON(empty)).toEqual({});
    expect(Wrappers.fromJSON({ string: null }).string).toBeUndefined();
  });

  it("fills in partial wrapper messages", () => {
    expect(Wrappers.fromPartial({ string: {}, int64: { value: 1n } })).toMatchObject({
      string: { value: "" },
      int64: { value: 1n },
    });
    expect(Collections.fromPartial(collections)).toEqual(collections);
  });

  it("uses the wrapper messages as rpc arguments", () => {
    const { requestSerialize, requestDeserialize } = EchoService.upper;
    const request: StringValue = { value: "a" };
    expect(requestDeserialize(requestSerialize(request))).toEqual(request);
  });
});
