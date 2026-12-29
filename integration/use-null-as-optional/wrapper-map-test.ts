import { Nicknames } from "./use-null-as-optional";

describe("maps of wrapper types with useNullAsOptional", () => {
  it("leaves out null values", () => {
    const message = Nicknames.fromPartial({ byLanguage: { en: "Bob", es: null } });
    const decoded = Nicknames.decode(Nicknames.encode(message).finish());
    expect(decoded.byLanguage).toEqual({ en: "Bob" });
  });

  it("decodes an entry without a value to an empty string", () => {
    const decoded = Nicknames.decode(Uint8Array.from([10, 4, 10, 2, 101, 110])); // key "en"
    expect(decoded.byLanguage).toEqual({ en: "" });
  });
});
