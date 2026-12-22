import { FieldOption, OptionalFieldOption, RepeatedFieldOption } from "./fieldoption-jstype-with-forcelong-bigint";
import { hexToUint8Array, uint8ArrayToHex } from "../utils";

describe("FieldOption jstype with ForceLong bigint", () => {
  describe("encode", () => {
    it("should encode the message", () => {
      const message: FieldOption = {
        normalField: BigInt(123),
        numberField: 456,
        stringField: "789",
      };

      const writer = FieldOption.encode(message);
      const buffer = writer.finish();

      expect(uint8ArrayToHex(buffer)).toEqual("087b10c803189506");
    });
  });

  describe("decode", () => {
    it("should decode the message", () => {
      const buffer = hexToUint8Array("087b10c803189506");

      const decodedMessage = FieldOption.decode(buffer);

      expect(decodedMessage).toEqual({
        normalField: BigInt(123),
        numberField: 456,
        stringField: "789",
      });
    });
  });

  describe("fromJSON", () => {
    it("should create a message from JSON", () => {
      const json = {
        normalField: "123",
        numberField: "456",
        stringField: "789",
      };

      const message = FieldOption.fromJSON(json);

      expect(message).toEqual({
        normalField: BigInt(123),
        numberField: 456,
        stringField: "789",
      });
    });
  });

  describe("toJSON", () => {
    it("should convert the message to JSON", () => {
      const message: FieldOption = {
        normalField: BigInt(123),
        numberField: 456,
        stringField: "789",
      };

      const json = FieldOption.toJSON(message);

      expect(json).toEqual({
        normalField: "123",
        numberField: 456,
        stringField: "789",
      });
    });
  });

  describe("create", () => {
    it("should create a message with default values", () => {
      const message = FieldOption.create();

      expect(message).toEqual({
        normalField: BigInt(0),
        numberField: 0,
        stringField: "0",
      });
    });

    it("should create a message with provided values", () => {
      const message = FieldOption.create({
        normalField: BigInt(123),
        numberField: 456,
        stringField: "789",
      });

      expect(message).toEqual({
        normalField: BigInt(123),
        numberField: 456,
        stringField: "789",
      });
    });
  });

  describe("fromPartial", () => {
    it("should create a message from a partial object", () => {
      const partial = FieldOption.fromPartial({
        normalField: BigInt(123),
        stringField: "789",
      });

      expect(partial).toEqual({
        normalField: BigInt(123),
        numberField: 0,
        stringField: "789",
      });
    });
  });
});

describe("RepeatedFieldOption jstype with ForceLong bigint", () => {
  it("should encode and decode repeated jstype fields", () => {
    const message: RepeatedFieldOption = {
      numberField: [456],
      stringField: ["789"],
      packedField: ["123", "789"],
    };

    const buffer = RepeatedFieldOption.encode(message).finish();

    expect(uint8ArrayToHex(buffer)).toEqual("08c8031095061a037b9506");
    expect(RepeatedFieldOption.decode(buffer)).toEqual(message);
  });

  it("should reject values that do not fit in an int64", () => {
    const message: RepeatedFieldOption = {
      numberField: [],
      stringField: ["9223372036854775808"],
      packedField: [],
    };

    expect(() => RepeatedFieldOption.encode(message)).toThrow("of type int64 too large");
    const packed: RepeatedFieldOption = { ...message, stringField: [], packedField: ["9223372036854775808"] };
    expect(() => RepeatedFieldOption.encode(packed)).toThrow(
      "a value provided in array field packedField of type int64 is too large",
    );
  });
});

describe("OptionalFieldOption jstype with ForceLong bigint", () => {
  it("should encode and decode an optional jstype field", () => {
    const buffer = OptionalFieldOption.encode({ stringField: "789" }).finish();

    expect(uint8ArrayToHex(buffer)).toEqual("089506");
    expect(OptionalFieldOption.decode(buffer)).toEqual({ stringField: "789" });
  });

  it("should encode an optional jstype field set to zero", () => {
    const buffer = OptionalFieldOption.encode({ stringField: "0" }).finish();

    expect(uint8ArrayToHex(buffer)).toEqual("0800");
    expect(OptionalFieldOption.decode(buffer)).toEqual({ stringField: "0" });
  });
});
