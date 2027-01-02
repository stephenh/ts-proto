import { readFileSync } from "fs";
import { join } from "path";
import { Nested } from "./nested/dir/nested";
import { MessageFns, Other } from "./shared-helpers";
import { type DeepPartial } from "./ts-proto-fns";

describe("shared-helpers", () => {
  const read = (file: string) => readFileSync(join(__dirname, file), "utf8");

  it("imports the helpers instead of declaring them in each file", () => {
    for (const file of ["shared-helpers.ts", "nested/dir/nested.ts"]) {
      expect(read(file)).not.toMatch(/function (isSet|longToNumber|bytesFromBase64)\b/);
    }
    expect(read("shared-helpers.ts")).toContain(`from "./ts-proto-fns.js"`);
    expect(read("nested/dir/nested.ts")).toContain(`from "../../ts-proto-fns.js"`);
  });

  it("works with a message that is named like a helper", () => {
    const partial: DeepPartial<Other> = { id: 1, fns: { name: "a", nested: { id: 2, data: new Uint8Array([1, 2]) } } };
    const other = Other.fromPartial(partial);
    expect(Other.decode(Other.encode(other).finish())).toEqual(other);
    expect(Other.fromJSON(Other.toJSON(other))).toEqual(other);
    expect(MessageFns.toJSON(other.fns!)).toEqual({ name: "a", nested: { id: 2, data: "AQI=" } });
  });

  it("checks the range of longs in every file", () => {
    const tooLarge = new Uint8Array([8, 255, 255, 255, 255, 255, 255, 255, 127]);
    expect(() => Nested.decode(tooLarge)).toThrow("Value is larger than Number.MAX_SAFE_INTEGER");
  });
});
