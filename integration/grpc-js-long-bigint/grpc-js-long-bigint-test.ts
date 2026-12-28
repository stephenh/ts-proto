/**
 * @jest-environment node
 */
import { TestService } from "./grpc-js-long-bigint";

const { int64, uint64, bytes } = TestService;

describe("grpc-js-long-bigint", () => {
  it("keeps 64-bit values exact", () => {
    for (const value of [9223372036854775807n, -9223372036854775808n, 5n, 0n]) {
      expect(int64.requestDeserialize(int64.requestSerialize(value))).toEqual(value);
      expect(int64.responseDeserialize(int64.responseSerialize(value))).toEqual(value);
    }
    for (const value of [18446744073709551615n, 0n]) {
      expect(uint64.requestDeserialize(uint64.requestSerialize(value))).toEqual(value);
      expect(uint64.responseDeserialize(uint64.responseSerialize(value))).toEqual(value);
    }
  });

  it("uses Buffer for bytes with env=node", () => {
    const value = Buffer.from([1, 2, 255]);
    expect(bytes.requestDeserialize(bytes.requestSerialize(value))).toEqual(value);
    expect(bytes.responseDeserialize(bytes.responseSerialize(value))).toEqual(value);
  });

  it("sends undefined as an empty message", () => {
    expect(int64.requestSerialize(undefined)).toHaveLength(0);
    expect(uint64.requestSerialize(undefined)).toHaveLength(0);
    expect(bytes.requestSerialize(undefined)).toHaveLength(0);
    expect(int64.requestDeserialize(Buffer.alloc(0))).toEqual(0n);
    expect(uint64.requestDeserialize(Buffer.alloc(0))).toEqual(0n);
    expect(bytes.requestDeserialize(Buffer.alloc(0))).toEqual(Buffer.alloc(0));
  });
});
