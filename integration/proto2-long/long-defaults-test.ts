import Long = require("long");
import { LongDefaultsTest } from "./simple";

describe("proto2 64-bit defaults with forceLong=long", () => {
  it("keeps the exact value and signedness of the declared defaults", () => {
    const message = LongDefaultsTest.decode(new Uint8Array(0));

    expect(message.maxUint64).toEqual(Long.MAX_UNSIGNED_VALUE);
    expect(message.smallUint64).toEqual(Long.fromNumber(5, true));
    expect(message.bigInt64).toEqual(Long.fromString("9007199254740993"));
    expect(message.minInt64).toEqual(Long.MIN_VALUE);
    expect(message.bigFixed64).toEqual(Long.fromString("10000000000000000000", true));
  });

  it("encodes a value that only differs from the default beyond double precision", () => {
    const bigInt64 = Long.fromString("9007199254740992");
    const encoded = LongDefaultsTest.encode(LongDefaultsTest.fromPartial({ bigInt64 })).finish();

    expect(encoded.length).toBeGreaterThan(0);
    expect(LongDefaultsTest.decode(encoded).bigInt64).toEqual(bigInt64);
  });
});
