import { EnumWithoutZero, OptionalEnum } from "./optional-enum";

describe("proto2 string enums", () => {
  it("encodes the first member as its number", () => {
    // Given the first member of an enum without zero
    const message = OptionalEnum.create({ value: EnumWithoutZero.A });
    // When we encode it
    const bytes = OptionalEnum.encode(message).finish();
    // Then field 1 carries the number 1
    expect(Array.from(bytes)).toEqual([8, 1]);
  });

  it("decodes the first member as its name", () => {
    // Given field 1 with enum value 1
    const bytes = Uint8Array.of(8, 1);
    // When we decode it
    const message = OptionalEnum.decode(bytes);
    // Then the field holds the string name
    expect(message.value).toBe("A");
  });
});
