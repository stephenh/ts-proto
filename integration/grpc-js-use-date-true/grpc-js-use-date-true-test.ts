/**
 * @jest-environment node
 */
import { TestService, TimestampMessage } from "./grpc-js-use-date-true";
import { Timestamp } from "./google/protobuf/timestamp";

const jan1 = new Date("1970-01-01T00:00:00.000Z");

describe("grpc-js-use-date-true", () => {
  it("compiles", () => {
    expect(TestService).not.toBeUndefined();
  });

  it("returns simple date object", async () => {
    const encoded = TestService.simpleNow.requestSerialize(jan1);
    const decoded = TestService.simpleNow.responseDeserialize(encoded);
    expect(decoded).toStrictEqual(jan1);
  });

  it("encodes a date before 1970 with non-negative nanos", async () => {
    const date = new Date("1969-12-31T23:59:59.500Z");
    const encoded = TestService.simpleNow.requestSerialize(date);
    expect(Timestamp.decode(encoded)).toEqual({ seconds: -1, nanos: 500_000_000 });
    expect(TestService.simpleNow.responseDeserialize(encoded)).toStrictEqual(date);
  });

  it("returns wrapped date object", async () => {
    const data: TimestampMessage = { timestamp: jan1 };
    const encoded = TestService.wrappedNow.requestSerialize(data);
    const decoded = TestService.wrappedNow.responseDeserialize(encoded);
    expect(decoded).toStrictEqual(data);
  });
});
