import { BinaryReader } from "@bufbuild/protobuf/wire";
import Long = require("long");
import { Numbers } from "./simple";
import { simple as pbjs, google } from "./pbjs";
import INumbers = pbjs.INumbers;
import PbNumbers = pbjs.Numbers;
import UInt64Value = google.protobuf.UInt64Value;
import PbTimestamp = google.protobuf.Timestamp;


// 18_446_744_073_709_551_615n
const MAX_UINT64 = BigInt("18446744073709551615")
// 9_223_372_036_854_775_807n
const MAX_INT64 = BigInt("9223372036854775807")

describe("number", () => {
  it("generates types correctly", () => {
    const simple: Numbers = {
      double: 1,
      float: 2,
      int32: 3,
      int64: BigInt("4"),
      uint32: 5,
      uint64: BigInt("6"),
      sint32: 7,
      sint64: BigInt("8"),
      fixed32: 9,
      fixed64: BigInt("10"),
      sfixed32: 11,
      sfixed64: BigInt("12"),
      guint64: BigInt("13"),
      timestamp: new Date("1970-02-03T04:05:06.0071Z"),
      uint64s: [BigInt("14"), BigInt("15"), BigInt("16")],
      longLookup: new Map([[BigInt("1"), BigInt("2")], [BigInt("2"), BigInt("1")]]),
    };
    expect(simple.int64).toEqual(BigInt("4"));
    expect(simple.uint64).toEqual(BigInt("6"));
    expect(simple.guint64).toEqual(BigInt("13"));
    expect(simple.timestamp).toEqual(new Date("1970-02-03T04:05:06.0071Z"));
    expect(simple.longLookup.get(BigInt("1"))).toEqual(BigInt("2"));
    expect(simple.longLookup.get(BigInt("2"))).toEqual(BigInt("1"));
  });

  it("can decode", () => {
    const s1: INumbers = {
      double: 1,
      float: 2,
      int32: 3,
      int64: Long.fromNumber(4),
      uint32: 5,
      uint64: Long.fromNumber(6, true),
      sint32: 7,
      sint64: Long.fromNumber(8),
      fixed32: 9,
      fixed64: Long.fromNumber(10, true),
      sfixed32: 11,
      sfixed64: Long.fromNumber(12),
      guint64: new UInt64Value({ value: Long.fromNumber(13, true) }),
      timestamp: new PbTimestamp({
        nanos: 7000001,
        seconds: Long.fromNumber(1),
      }),
      uint64s: [Long.fromNumber(14), Long.fromNumber(15), Long.fromNumber(16)],
      longLookup: { "1": Long.fromNumber(2), "2": Long.fromNumber(1) },
    };
    const expected: Numbers = {
      double: 1,
      float: 2,
      int32: 3,
      int64: BigInt("4"),
      uint32: 5,
      uint64: BigInt("6"),
      sint32: 7,
      sint64: BigInt("8"),
      fixed32: 9,
      fixed64: BigInt("10"),
      sfixed32: 11,
      sfixed64: BigInt("12"),
      guint64: BigInt("13"),
      timestamp: new Date("1970-01-01T00:00:01.007000001Z"),
      uint64s: [BigInt("14"), BigInt("15"), BigInt("16")],
      longLookup: new Map([[BigInt("1"), BigInt("2")], [BigInt("2"), BigInt("1")]]),
    };
    const s2 = Numbers.decode(new BinaryReader(PbNumbers.encode(PbNumbers.fromObject(s1)).finish()));
    expect(s2).toEqual(expected);
  });

  it("can encode", () => {
    const s1: Numbers = {
      double: 1,
      float: 2,
      int32: 3,
      int64: BigInt("4"),
      uint32: 5,
      uint64: BigInt("6"),
      sint32: 7,
      sint64: BigInt("8"),
      fixed32: 9,
      fixed64: BigInt("10"),
      sfixed32: 11,
      sfixed64: BigInt("12"),
      guint64: BigInt("13"),
      timestamp: new Date("1980-01-01T00:00:01.123Z"),
      uint64s: [BigInt("14"), BigInt("15"), BigInt("16")],
      longLookup: new Map(),
    };
    const expected: INumbers = {
      double: 1,
      float: 2,
      int32: 3,
      int64: Long.fromNumber(4),
      uint32: 5,
      uint64: Long.fromNumber(6, true),
      sint32: 7,
      sint64: Long.fromNumber(8),
      fixed32: 9,
      fixed64: Long.fromNumber(10, true),
      sfixed32: 11,
      sfixed64: Long.fromNumber(12),
      guint64: new UInt64Value({ value: Long.fromNumber(13, true) }),
      timestamp: new PbTimestamp({
        nanos: 123000000,
        seconds: Long.fromNumber(315532801),
      }),
      uint64s: [Long.fromNumber(14, true), Long.fromNumber(15, true), Long.fromNumber(16, true)],
    };
    const s2 = PbNumbers.toObject(PbNumbers.decode(Numbers.encode(s1).finish()));
    expect(s2).toEqual({
      ...expected,
    });
  });

  it("can decode and fallback to default values", () => {
    const s1: INumbers = {};
    const s2 = Numbers.decode(new BinaryReader(PbNumbers.encode(PbNumbers.fromObject(s1)).finish()));
    expect(s2.double).toEqual(0);
    expect(s2.float).toEqual(0);
    expect(s2.int32).toEqual(0);
    expect(s2.int64).toEqual(BigInt("0"));
    expect(s2.uint32).toEqual(0);
    expect(s2.uint64).toEqual(BigInt("0"));
    expect(s2.sint32).toEqual(0);
    expect(s2.sint64).toEqual(BigInt("0"));
    expect(s2.fixed32).toEqual(0);
    expect(s2.fixed64).toEqual(BigInt("0"));
    expect(s2.sfixed32).toEqual(0);
    expect(s2.guint64).toEqual(undefined);
    expect(s2.timestamp).toEqual(undefined);
    expect(s2.uint64s).toEqual([]);
  });

  it("observes how pbjs handles null", () => {
    // the types are in theory only useful for construction
    const s1 = PbNumbers.fromObject({ double: null, float: 1 });
    // as after construction, they return the empty string
    expect(s1.double).toEqual(0);
    const s2 = PbNumbers.decode(PbNumbers.encode(s1).finish());
    expect(s2.double).toEqual(0);
  });

  it("generates a Map for long-keyed maps with forceLong=bigint", () => {
    const s1 = Numbers.fromPartial({
      longLookup: new Map<bigint, bigint>([
        [BigInt("1"), BigInt("2")],
        [BigInt("2"), BigInt("1")],
      ]),
    });
    expect(s1.longLookup).toBeInstanceOf(Map);
    expect(s1.longLookup.get(BigInt("1"))).toEqual(BigInt("2"));
    expect(s1.longLookup.get(BigInt("2"))).toEqual(BigInt("1"));

    const decoded = Numbers.decode(new BinaryReader(Numbers.encode(s1).finish()));
    expect(decoded.longLookup).toBeInstanceOf(Map);
    expect(decoded.longLookup.get(BigInt("1"))).toEqual(BigInt("2"));
    expect(decoded.longLookup.get(BigInt("2"))).toEqual(BigInt("1"));

    const json = Numbers.toJSON(s1) as any;
    expect(json.longLookup).toEqual({ "1": "2", "2": "1" });

    const fromJson = Numbers.fromJSON(JSON.parse(JSON.stringify(json)));
    expect(fromJson.longLookup).toBeInstanceOf(Map);
    expect(fromJson.longLookup.get(BigInt("1"))).toEqual(BigInt("2"));
    expect(fromJson.longLookup.get(BigInt("2"))).toEqual(BigInt("1"));
  });

  it("has fromPartial", () => {
    const s1 = Numbers.fromPartial({});
    expect(s1).toMatchInlineSnapshot(`
      {
        "double": 0,
        "fixed32": 0,
        "fixed64": 0n,
        "float": 0,
        "guint64": undefined,
        "int32": 0,
        "int64": 0n,
        "longLookup": Map {},
        "sfixed32": 0,
        "sfixed64": 0n,
        "sint32": 0,
        "sint64": 0n,
        "timestamp": undefined,
        "uint32": 0,
        "uint64": 0n,
        "uint64s": [],
      }
    `);
  });

  it("coerces string | number | bigint inputs to bigint in fromPartial", () => {
    // scalar 64-bit fields accept strings...
    expect(Numbers.fromPartial({ int64: "5" }).int64).toBe(5n);
    expect(Numbers.fromPartial({ uint64: "6" }).uint64).toBe(6n);
    expect(Numbers.fromPartial({ sint64: "7" }).sint64).toBe(7n);
    expect(Numbers.fromPartial({ fixed64: "8" }).fixed64).toBe(8n);
    expect(Numbers.fromPartial({ sfixed64: "9" }).sfixed64).toBe(9n);
    // ...numbers...
    expect(Numbers.fromPartial({ int64: 5 }).int64).toBe(5n);
    // ...and bigints unchanged.
    expect(Numbers.fromPartial({ int64: 5n }).int64).toBe(5n);

    // the default/missing path must yield 0n, never throw.
    expect(Numbers.fromPartial({}).int64).toBe(0n);
    expect(Numbers.fromPartial({ int64: undefined }).int64).toBe(0n);

    // 64-bit wrapper type (google.protobuf.UInt64Value) coerces too, defaulting to undefined.
    expect(Numbers.fromPartial({ guint64: "13" }).guint64).toBe(13n);
    expect(Numbers.fromPartial({ guint64: 13 }).guint64).toBe(13n);
    expect(Numbers.fromPartial({}).guint64).toBeUndefined();

    // repeated 64-bit field: each element is coerced.
    expect(Numbers.fromPartial({ uint64s: ["1", 2, 3n] }).uint64s).toEqual([1n, 2n, 3n]);
    expect(Numbers.fromPartial({}).uint64s).toEqual([]);

    // map with int64 values: the bigint side is coerced during map population.
    const withMap = Numbers.fromPartial({
      longLookup: new Map<bigint, bigint>([[1n, "2" as unknown as bigint]]),
    });
    expect(withMap.longLookup.get(1n)).toBe(2n);
  });

  it("throws on non-numeric bigint input, matching fromJSON/native BigInt()", () => {
    expect(() => Numbers.fromPartial({ int64: "not-a-number" })).toThrow();
    expect(() => Numbers.fromPartial({ uint64s: ["oops"] })).toThrow();
  });

  it('throws error on too large bigints', () => {
    const testCases = [
      {
        failValue: { int64: MAX_INT64 + BigInt("1") },
        failMsg: "value provided for field message.int64 of type int64 too large",
        passValue: { int64: MAX_INT64 },
      },
      {
        failValue: { uint64: MAX_UINT64 + BigInt("1") },
        failMsg: "value provided for field message.uint64 of type uint64 too large",
        passValue: { uint64: MAX_UINT64 },
      },
      {
        failValue: { sint64: MAX_INT64 + BigInt("1") },
        failMsg: "value provided for field message.sint64 of type sint64 too large",
        passValue: { sint64: MAX_INT64 },
      },
      {
        failValue: { fixed64: MAX_UINT64 + BigInt("1") },
        failMsg: "value provided for field message.fixed64 of type fixed64 too large",
        passValue: { fixed64: MAX_UINT64 },
      },
      {
        failValue: { sfixed64: MAX_INT64 + BigInt("1") },
        failMsg: "value provided for field message.sfixed64 of type sfixed64 too large",
        passValue: { sfixed64: MAX_INT64 },
      },
      {
        failValue: { guint64: MAX_UINT64 + BigInt("1") },
        failMsg: "value provided for field message.value of type uint64 too large",
        passValue: { guint64: MAX_UINT64 },
      },
      {
        failValue: { uint64s: [MAX_UINT64 + BigInt("1")] },
        failMsg: "a value provided in array field uint64s of type uint64 is too large",
        passValue: { uint64s: [MAX_UINT64] },
      }
    ];

    for (const testCase of testCases) {
      const failValue = Numbers.fromPartial(testCase.failValue);
      expect(() => { Numbers.encode(failValue) }).toThrow(testCase.failMsg);
      const passValue = Numbers.fromPartial(testCase.passValue);
      expect(() => Numbers.encode(passValue).finish()).not.toThrow();
    }
  });

  it("reads 64-bit values in exponent and decimal notation in fromJSON", () => {
    const s1 = Numbers.fromJSON({
      int64: "1e3",
      uint64: "1.0",
      sint64: "9.223372036854775807e18",
      fixed64: "1.5e3",
      sfixed64: "-1e3",
      guint64: "1.8446744073709551615e19",
      uint64s: ["2E2", 7],
      longLookup: { "1": "2e1" },
    });
    expect(s1.int64).toEqual(BigInt(1000));
    expect(s1.uint64).toEqual(BigInt(1));
    expect(s1.sint64).toEqual(BigInt("9223372036854775807"));
    expect(s1.fixed64).toEqual(BigInt(1500));
    expect(s1.sfixed64).toEqual(BigInt(-1000));
    expect(s1.guint64).toEqual(BigInt("18446744073709551615"));
    expect(s1.uint64s).toEqual([BigInt(200), BigInt(7)]);
    expect(s1.longLookup).toEqual(new Map([[BigInt(1), BigInt(20)]]));
  });

  it("still rejects 64-bit values with a fractional part in fromJSON", () => {
    expect(() => Numbers.fromJSON({ int64: "1.5" })).toThrow("Cannot convert 1.5 to a BigInt");
  });
});
