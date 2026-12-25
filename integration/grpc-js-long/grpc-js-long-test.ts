/**
 * @jest-environment node
 */
import Long = require("long");
import { TestService } from "./grpc-js-long";

const { int64, uint64, bytes } = TestService;

describe("grpc-js-long", () => {
  it("keeps 64-bit values exact", () => {
    for (const value of [Long.MAX_VALUE, Long.MIN_VALUE, Long.fromNumber(5), Long.ZERO]) {
      expect(int64.requestDeserialize(int64.requestSerialize(value))).toEqual(value);
      expect(int64.responseDeserialize(int64.responseSerialize(value))).toEqual(value);
    }
    for (const value of [Long.MAX_UNSIGNED_VALUE, Long.UZERO]) {
      expect(uint64.requestDeserialize(uint64.requestSerialize(value))).toEqual(value);
      expect(uint64.responseDeserialize(uint64.responseSerialize(value))).toEqual(value);
    }
  });

  it("sends undefined as an empty message", () => {
    expect(int64.requestSerialize(undefined)).toHaveLength(0);
    expect(uint64.requestSerialize(undefined)).toHaveLength(0);
    expect(bytes.requestSerialize(undefined)).toHaveLength(0);
    expect(int64.requestDeserialize(Buffer.alloc(0))).toEqual(Long.ZERO);
    expect(uint64.requestDeserialize(Buffer.alloc(0))).toEqual(Long.UZERO);
  });
});
