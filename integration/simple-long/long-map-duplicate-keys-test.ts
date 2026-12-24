import Long = require("long");
import { SimpleWithMap } from "./simple";

function encodeLongLookup(entries: [number, number][]): Uint8Array {
  const longLookup = new Map<Long, Long>();
  for (const [key, value] of entries) {
    longLookup.set(Long.fromNumber(key), Long.fromNumber(value));
  }
  return SimpleWithMap.encode(SimpleWithMap.fromPartial({ longLookup })).finish();
}

describe("longLookup duplicate keys", () => {
  it("keeps the last value when the same key appears twice on the wire", () => {
    const first = encodeLongLookup([[1, 10]]);
    const second = encodeLongLookup([[1, 20]]);
    const decoded = SimpleWithMap.decode(new Uint8Array([...first, ...second]));

    expect([...decoded.longLookup.entries()].map(([key, value]) => [key.toString(), value.toString()])).toEqual([
      ["1", "20"],
    ]);
    expect(decoded.longLookup.size).toBe(1);
    expect(SimpleWithMap.encode(decoded).finish().length).toBe(second.length);
  });

  it("keeps the other entries when a duplicate key is merged", () => {
    const first = encodeLongLookup([
      [1, 10],
      [2, 30],
    ]);
    const second = encodeLongLookup([[1, 20]]);
    const decoded = SimpleWithMap.decode(new Uint8Array([...first, ...second]));

    expect(
      [...decoded.longLookup.entries()].map(([key, value]) => [key.toString(), value.toString()]).sort(),
    ).toEqual([
      ["1", "20"],
      ["2", "30"],
    ]);
    expect(decoded.longLookup.size).toBe(2);
  });

  it("keeps every entry when a map has many distinct keys", () => {
    const entries = Array.from({ length: 1000 }, (_, i) => [i + 1, i + 10] as [number, number]);
    const decoded = SimpleWithMap.decode(encodeLongLookup(entries));

    expect(decoded.longLookup.size).toBe(entries.length);
    expect([...decoded.longLookup.keys()].map((key) => key.toString())).toEqual(entries.map(([key]) => String(key)));
  });
});
