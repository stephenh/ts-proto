import { Value } from "./google/protobuf/struct";

describe("Value", () => {
  it("uses null for unused fields when building a Value from a partial message", () => {
    // Given a partial message with only the boolean field set
    const partial = { boolValue: false };
    // When the caller completes the message
    const message = Value.fromPartial(partial);
    // Then the unused fields match the defaults from JSON
    expect(message).toStrictEqual(Value.fromJSON(false));
  });

  it.each([false, 42, null])("preserves %p when unused oneof fields default to null", (value) => {
    // Given a Value with null in the unused fields
    const message = Value.fromJSON(value);
    // When the caller converts the message back to JSON
    const json = Value.toJSON(message);
    // Then only the selected field determines the result
    expect(json).toBe(value);
  });
});
