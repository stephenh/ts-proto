import { StructValue } from "./struct-value";

describe("google.protobuf.Value with useNullAsOptional", () => {
  it.each([
    ["string", "a"],
    ["empty string", ""],
    ["number", 42],
    ["zero", 0],
    ["bool", true],
    ["false", false],
  ])("round trips a %s", (_, value) => {
    // Given a Value of this kind
    const message = StructValue.create({ value });
    // When it goes over the wire
    const decoded = StructValue.decode(StructValue.encode(message).finish());
    // Then the value survives
    expect(decoded.value).toBe(value);
  });

  it("round trips objects and lists in a Value", () => {
    for (const value of [{ a: { b: 1 } }, [1, "x", false]]) {
      const decoded = StructValue.decode(StructValue.encode(StructValue.create({ value })).finish());
      expect(decoded.value).toEqual(value);
    }
  });

  it("round trips every kind in a Struct", () => {
    const data = { count: 1, name: "x", ok: false, nested: { a: true }, list: [1, 2] };
    const decoded = StructValue.decode(StructValue.encode(StructValue.create({ data })).finish());
    expect(decoded.data).toEqual(data);
  });

  it("round trips null entries in a Struct", () => {
    // Given a Struct with nulls, also below the top level
    const data = { nickname: null, address: { zip: null }, list: [{ x: null }] };
    // When it goes over the wire
    const decoded = StructValue.decode(StructValue.encode(StructValue.create({ data })).finish());
    // Then the keys are still there
    expect(decoded.data).toEqual(data);
  });

  it("writes a null entry of a Struct as a NullValue", () => {
    // Given the bytes other implementations write for `{ data: { a: null } }`
    const bytes = new Uint8Array([0x12, 9, 0x0a, 7, 0x0a, 1, 0x61, 0x12, 2, 0x08, 0]);
    // Then ts-proto writes and reads the same
    expect(StructValue.encode(StructValue.create({ data: { a: null } })).finish()).toEqual(bytes);
    expect(StructValue.decode(bytes).data).toEqual({ a: null });
  });

  it("round trips null values in a map of Values", () => {
    const values = { a: null, b: 1 };
    const decoded = StructValue.decode(StructValue.encode(StructValue.create({ values })).finish());
    expect(decoded.values).toEqual(values);
  });

  it("skips map entries when the sender omits the google.protobuf.Value", () => {
    // Given a map entry with only the key "a"
    const bytes = new Uint8Array([0x22, 3, 0x0a, 1, 0x61]);
    // When we decode the map
    const decoded = StructValue.decode(bytes);
    // Then the map has no key for "a"
    expect(Object.keys(decoded.values)).toEqual([]);
  });

  it("round trips every kind in a ListValue", () => {
    const list = [1, "x", false, null, { a: 1 }, [2]];
    const decoded = StructValue.decode(StructValue.encode(StructValue.create({ list })).finish());
    expect(decoded.list).toEqual(list);
  });

  it("decodes an absent Value as null", () => {
    expect(StructValue.decode(new Uint8Array()).value).toBeNull();
  });
});
