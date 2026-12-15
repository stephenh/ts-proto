import { Floats } from "./non-finite-floats";
import { DoubleValue } from "./google/protobuf/wrappers";

describe("non-finite floats", () => {
  // The proto3 JSON mapping writes NaN, Infinity and -Infinity as strings,
  // since JSON numbers cannot represent them.
  const message: Floats = {
    d: Infinity,
    f: -Infinity,
    ds: [1.5, NaN, -Infinity],
    dm: { a: Infinity, b: 2 },
    dw: NaN,
    fw: -Infinity,
    fwm: { x: NaN },
    od: Infinity,
    os: undefined,
  };

  it("writes them as strings in toJSON", () => {
    expect(Floats.toJSON(message)).toEqual({
      d: "Infinity",
      f: "-Infinity",
      ds: [1.5, "NaN", "-Infinity"],
      dm: { a: "Infinity", b: 2 },
      dw: "NaN",
      fw: "-Infinity",
      fwm: { x: "NaN" },
      od: "Infinity",
    });
    expect(DoubleValue.toJSON({ value: -Infinity })).toEqual({ value: "-Infinity" });
  });

  it("round-trips them through JSON.stringify", () => {
    const json = JSON.parse(JSON.stringify(Floats.toJSON(message)));
    expect(Floats.fromJSON(json)).toEqual(message);
  });
});
