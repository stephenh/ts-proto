import { EnumWithoutZero, OptionalEnum } from "./optional-enum";

describe("proto2 string enums with noDefaultsForOptionals", () => {
  it("encodes the first member when explicitly set", () => {
    // Given an explicit value
    const message = OptionalEnum.create({ value: EnumWithoutZero.A });
    // When we encode it
    const bytes = OptionalEnum.encode(message).finish();
    // Then field 1 carries the number 1
    expect(Array.from(bytes)).toEqual([8, 1]);
  });

  it("omits the field when unset", () => {
    // Given no explicit value
    const message = OptionalEnum.create();
    // When we encode it
    const bytes = OptionalEnum.encode(message).finish();
    // Then no default appears on the wire
    expect(Array.from(bytes)).toEqual([]);
  });
});
