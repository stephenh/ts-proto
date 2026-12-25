/**
 * @jest-environment node
 */
import { TestService } from "./grpc-js-long-string";

const { int64, uint64, bytes } = TestService;

describe("grpc-js-long-string", () => {
  it("keeps 64-bit values exact", () => {
    for (const value of ["9223372036854775807", "-9223372036854775808", "5", "0"]) {
      expect(int64.requestDeserialize(int64.requestSerialize(value))).toEqual(value);
      expect(int64.responseDeserialize(int64.responseSerialize(value))).toEqual(value);
    }
    for (const value of ["18446744073709551615", "0"]) {
      expect(uint64.requestDeserialize(uint64.requestSerialize(value))).toEqual(value);
      expect(uint64.responseDeserialize(uint64.responseSerialize(value))).toEqual(value);
    }
  });

  it("sends undefined as zero with noDefaultsForOptionals", () => {
    expect(int64.requestDeserialize(int64.requestSerialize(undefined))).toEqual("0");
    expect(uint64.requestDeserialize(uint64.requestSerialize(undefined))).toEqual("0");
    expect(bytes.requestDeserialize(bytes.requestSerialize(undefined))).toHaveLength(0);
  });
});
