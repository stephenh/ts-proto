import { SimpleWithMap } from "./simple";

describe("simple-long-prototype-defaults", () => {
  it("leaves a Long map that was not decoded on the prototype", () => {
    const decoded = SimpleWithMap.decode(new Uint8Array());

    expect(Object.keys(decoded)).toEqual([]);
    expect(decoded.longLookup!.size).toBe(0);
  });

  it("keeps the last value of a duplicate Long key on the message", () => {
    const first = [10, 4, 8, 1, 16, 10]; // 1: 10
    const second = [10, 4, 8, 1, 16, 20]; // 1: 20
    const decoded = SimpleWithMap.decode(new Uint8Array([...first, ...second]));

    expect(Object.keys(decoded)).toEqual(["longLookup"]);
    expect([...decoded.longLookup!].map(String)).toEqual(["1,20"]);
  });
});
