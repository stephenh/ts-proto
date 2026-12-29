import { WrappersMessage } from "./wrappers";

describe("wrapper types", () => {
  it("keeps values that are the protobuf defaults", () => {
    const message: WrappersMessage = {
      boolValue: false,
      intValue: 0,
      longValue: 0,
      stringValue: "",
      bytesValue: new Uint8Array(0),
      intValues: [1, 0],
      boolMap: { off: false, on: true },
    };

    expect(WrappersMessage.decode(WrappersMessage.encode(message).finish())).toEqual(message);
  });

  it("reads a default that another implementation left out of the wrapper", () => {
    // field 1 is an empty BoolValue
    expect(WrappersMessage.decode(new Uint8Array([10, 0])).boolValue).toBe(false);
  });

  it("leaves wrappers that are not set undefined", () => {
    expect(WrappersMessage.decode(new Uint8Array(0))).toEqual({ intValues: [], boolMap: {} });
  });
});
