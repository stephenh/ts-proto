import { Update } from "./oneof-unions-wrappers";

describe("wrapper types in a oneof with oneof=unions", () => {
  const cases: [NonNullable<Update["change"]>, unknown][] = [
    [{ $case: "mask", mask: ["a", "b_c"] }, { mask: "a,bC" }],
    [{ $case: "data", data: new Uint8Array([1, 2]) }, { data: "AQI=" }],
    [{ $case: "total", total: -5n }, { total: "-5" }],
    [{ $case: "size", size: 0n }, { size: "0" }],
    [{ $case: "name", name: "" }, { name: "" }],
    [{ $case: "attributes", attributes: { a: "x" } }, { attributes: { a: "x" } }],
    [{ $case: "items", items: ["x", "y"] }, { items: ["x", "y"] }],
  ];

  it.each(cases)("round-trips %p", (change, json) => {
    const message: Update = { change };
    expect(Update.decode(Update.encode(message).finish())).toEqual(message);
    expect(Update.toJSON(message)).toEqual(json);
    expect(Update.fromJSON(json)).toEqual(message);
  });
});
