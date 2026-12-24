import { EnumDefaults, EnumWithoutZero, OptionalEnum, RequiredEnum, ZeroFirst, ZeroInMiddle } from "./simple";

describe("proto2 enums without a zero member", () => {
  it.each([EnumWithoutZero.A, EnumWithoutZero.B])("encodes an explicit value of %i", (value) => {
    // Given an explicitly set enum field
    const message = OptionalEnum.create({ value });
    // When we encode the message
    const bytes = OptionalEnum.encode(message).finish();
    // Then field 1 and its value appear on the wire
    expect(Array.from(bytes)).toEqual([8, value]);
  });

  it.each([EnumWithoutZero.A, EnumWithoutZero.B])("decodes an explicit value of %i", (value) => {
    // Given field 1 with an explicit enum value
    const bytes = Uint8Array.of(8, value);
    // When we decode the message
    const message = OptionalEnum.decode(bytes);
    // Then the field holds the value from the wire
    expect(message.value).toBe(value);
  });

  it("omits an undefined field", () => {
    // Given an absent field
    const message = { value: undefined };
    // When we encode it without applying defaults
    const bytes = OptionalEnum.encode(message).finish();
    // Then the field stays off the wire
    expect(Array.from(bytes)).toEqual([]);
  });

  it("defaults an absent field to the first member on decode", () => {
    // Given an empty message
    const bytes = new Uint8Array();
    // When we decode it
    const message = OptionalEnum.decode(bytes);
    // Then the field takes the first member
    expect(message.value).toBe(EnumWithoutZero.A);
  });

  it("creates a message with the first member as the default", () => {
    // Given no initial values
    // When we create a message
    const message = OptionalEnum.create();
    // Then the field takes the first member
    expect(message.value).toBe(EnumWithoutZero.A);
  });

  it("defaults a missing JSON field to the first member", () => {
    // Given JSON without the enum field
    const json = {};
    // When we parse it
    const message = OptionalEnum.fromJSON(json);
    // Then the field takes the first member
    expect(message.value).toBe(EnumWithoutZero.A);
  });

  it.each([
    { value: EnumWithoutZero.A, expected: {} },
    { value: EnumWithoutZero.B, expected: { value: "B" } },
  ])("omits the default and writes other members by name in JSON (value $value)", (example) => {
    // Given an explicitly set enum field
    const message = { value: example.value };
    // When we convert it to JSON
    const json = OptionalEnum.toJSON(message);
    // Then only the non-default member appears by name
    expect(json).toEqual(example.expected);
  });
});

describe("proto2 enum defaults", () => {
  it("encodes a declared default even when it is the second member", () => {
    // Given a field set to its declared default
    const message = { declared: EnumWithoutZero.B, zeroFirst: undefined, zeroInMiddle: undefined };
    // When we encode it
    const bytes = EnumDefaults.encode(message).finish();
    // Then field 1 carries the declared value
    expect(Array.from(bytes)).toEqual([8, 2]);
  });

  it("encodes zero for a required field", () => {
    // Given a required field set to zero
    const message = RequiredEnum.create({ value: ZeroFirst.UNKNOWN });
    // When we encode it
    const bytes = RequiredEnum.encode(message).finish();
    // Then field 1 carries an explicit zero
    expect(Array.from(bytes)).toEqual([8, 0]);
  });

  it.each([
    { message: { declared: undefined, zeroFirst: ZeroFirst.UNKNOWN, zeroInMiddle: undefined, }, expected: [] },
    { message: { declared: undefined, zeroFirst: ZeroFirst.ON, zeroInMiddle: undefined }, expected: [16, 1] },
    { message: { declared: undefined, zeroFirst: undefined, zeroInMiddle: ZeroInMiddle.INACTIVE }, expected: [] },
    { message: { declared: undefined, zeroFirst: undefined, zeroInMiddle: ZeroInMiddle.ACTIVE }, expected: [24, 1] },
  ])("omits only zero when encoding $message regardless of declaration order", (example) => {
    // Given an optional enum with a zero member
    const message = example.message;
    // When we encode just that field
    const bytes = EnumDefaults.encode(message).finish();
    // Then only nonzero values appear on the wire
    expect(Array.from(bytes)).toEqual(example.expected);
  });
});
