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

  it("round trips every kind in a ListValue", () => {
    const list = [1, "x", false, null, { a: 1 }, [2]];
    const decoded = StructValue.decode(StructValue.encode(StructValue.create({ list })).finish());
    expect(decoded.list).toEqual(list);
  });

  it("decodes an absent Value as null", () => {
    expect(StructValue.decode(new Uint8Array()).value).toBeNull();
  });
});
