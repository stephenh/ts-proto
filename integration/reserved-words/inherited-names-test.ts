import { Contract } from "./inherited-names";

describe("fields named after a property that every object inherits", () => {
  const empty: Contract = {
    name: "",
    constructor: "",
    toString: undefined,
    valueOf: [],
    hasOwnProperty: undefined,
  };
  const full: Contract = {
    name: "a",
    constructor: "b",
    toString: "c",
    valueOf: ["d"],
    hasOwnProperty: { ...empty, constructor: "e" },
  };

  it("uses the defaults in create", () => {
    expect(Contract.create()).toStrictEqual(empty);
    expect(Contract.encode(Contract.create()).finish()).toHaveLength(0);
  });

  it("uses the defaults in fromPartial", () => {
    const partial = { name: "a", hasOwnProperty: {} } as Parameters<typeof Contract.fromPartial>[0];
    expect(Contract.fromPartial(partial)).toStrictEqual({ ...empty, name: "a", hasOwnProperty: empty });
  });

  it("uses the defaults in fromJSON", () => {
    expect(Contract.fromJSON({})).toStrictEqual(empty);
  });

  it("round-trips the fields when they are set", () => {
    expect(Contract.fromPartial(full)).toStrictEqual(full);
    expect(Contract.fromJSON(Contract.toJSON(full))).toStrictEqual(full);
    expect(Contract.decode(Contract.encode(full).finish())).toStrictEqual(full);
  });
});
