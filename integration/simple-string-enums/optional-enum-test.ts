import { EnumDefaults, EnumWithoutZero, OptionalEnum, ZeroInMiddle } from "./optional-enum";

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

describe("proto2 string enum defaults", () => {
  const examples = [
    { fields: { declared: EnumWithoutZero.A } },
    { fields: { declared: EnumWithoutZero.B } },
    { fields: { zeroInMiddle: ZeroInMiddle.ACTIVE } },
    { fields: { zeroInMiddle: ZeroInMiddle.INACTIVE } },
    { fields: { zeroInMiddle: ZeroInMiddle.SUSPENDED } },
    { fields: { declaredZeroInMiddle: ZeroInMiddle.ACTIVE } },
    { fields: { declaredZeroInMiddle: ZeroInMiddle.INACTIVE } },
    { fields: { declaredZeroInMiddle: ZeroInMiddle.SUSPENDED } },
  ];

  it.each(examples)("keeps $fields through encode and decode", ({ fields }) => {
    // Given a field set to any member, including one before its default
    const message = EnumDefaults.create(fields);
    // When we encode and decode it
    const decoded = EnumDefaults.decode(EnumDefaults.encode(message).finish());
    // Then the field still holds that member
    expect(decoded).toEqual(message);
  });

  it.each(examples)("keeps $fields through toJSON and fromJSON", ({ fields }) => {
    // Given a field set to any member, including one before its default
    const message = EnumDefaults.create(fields);
    // When we convert it to JSON and back
    const decoded = EnumDefaults.fromJSON(EnumDefaults.toJSON(message));
    // Then the field still holds that member
    expect(decoded).toEqual(message);
  });

  it("omits each field's default from JSON", () => {
    // Given the defaults B, INACTIVE and SUSPENDED
    const message = EnumDefaults.create();
    // When we convert it to JSON
    const json = EnumDefaults.toJSON(message);
    // Then none of them is written
    expect(json).toEqual({});
  });
});
