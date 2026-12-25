import Long = require("long");
import { Wrappers } from "./wrapper-long-json";

const wrappers: Wrappers = {
  int64: Long.fromString("-123"),
  uint64: Long.fromString("18446744073709551615", true),
  int64Map: { a: Long.fromString("-5") },
  uint64Map: { a: Long.fromString("18446744073709551615", true) },
};

describe("64-bit wrapper types with forceLong=long", () => {
  it("writes them as decimal strings in toJSON", () => {
    expect(Wrappers.toJSON(wrappers)).toEqual({
      int64: "-123",
      uint64: "18446744073709551615",
      int64Map: { a: "-5" },
      uint64Map: { a: "18446744073709551615" },
    });
  });

  it("reads map values from decimal strings in fromJSON", () => {
    const message = Wrappers.fromJSON({ int64Map: { a: "-5" }, uint64Map: { a: "9007199254740993" } });
    expect(message.int64Map.a).toBeInstanceOf(Long);
    expect(message.int64Map.a?.toString()).toEqual("-5");
    expect(message.uint64Map.a).toBeInstanceOf(Long);
    expect(message.uint64Map.a?.toString()).toEqual("9007199254740993");
  });

  it("reads UInt64Value values above the int64 range in fromJSON", () => {
    const message = Wrappers.fromJSON({ uint64: "18446744073709551615", uint64Map: { a: "18446744073709551615" } });
    expect(message.uint64).toEqual(Long.fromString("18446744073709551615", true));
    expect(message.uint64Map.a).toEqual(Long.fromString("18446744073709551615", true));
  });

  it("converts map values to Long in fromPartial", () => {
    const message = Wrappers.fromPartial({ int64Map: { a: "-5" }, uint64Map: { a: 7 } });
    expect(message.int64Map.a).toBeInstanceOf(Long);
    expect(message.int64Map.a?.toString()).toEqual("-5");
    expect(message.uint64Map.a).toBeInstanceOf(Long);
    expect(message.uint64Map.a?.toString()).toEqual("7");
  });

  it("reads UInt64Value values above the int64 range in fromPartial", () => {
    const max = "18446744073709551615";
    const message = Wrappers.fromPartial({ uint64: max, uint64Map: { a: max } });
    expect(message.uint64).toEqual(Long.fromString(max, true));
    expect(message.uint64Map.a).toEqual(Long.fromString(max, true));
    expect(Wrappers.toJSON(message)).toEqual({ uint64: max, uint64Map: { a: max } });
  });

  it("decodes map entries without a value to zero", () => {
    const message = Wrappers.decode(
      Uint8Array.from([
        ...[26, 3, 10, 1, 97], // int64Map: key "a"
        ...[34, 3, 10, 1, 97], // uint64Map: key "a"
      ]),
    );
    expect(message.int64Map).toEqual({ a: Long.ZERO });
    expect(message.uint64Map).toEqual({ a: Long.UZERO });
  });

  it("round-trips through JSON.stringify and the binary format", () => {
    const json = {
      int64: "-123",
      uint64: "18446744073709551615",
      int64Map: { a: "-5" },
      uint64Map: { a: "18446744073709551615" },
    };
    const message = Wrappers.fromJSON(JSON.parse(JSON.stringify(json)));
    expect(Wrappers.toJSON(message)).toEqual(json);
    expect(Wrappers.toJSON(Wrappers.decode(Wrappers.encode(message).finish()))).toEqual(json);
  });
});
