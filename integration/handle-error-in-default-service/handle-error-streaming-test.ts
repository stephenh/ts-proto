import { concat, Observable, of, throwError } from "rxjs";
import { GetBasicRequest, GetBasicResponse } from "./simple";
import { StreamingServiceClientImpl, StreamingServiceServiceName } from "./streaming";

describe("handle-error-streaming", () => {
  const req = GetBasicRequest.create({ name: "request" });
  const res = GetBasicResponse.create({ name: "response" });
  const validData = GetBasicResponse.encode(res).finish();
  // A `name` that should be 5 bytes long, but the data ends before it
  const invalidData = new Uint8Array([10, 5]);
  const err = new Error("error");
  const modifiedError = new Error("modified error");
  const handleError = jest.fn((service: string, method: string, error: Error) => modifiedError);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  function createClient(result: Observable<Uint8Array>, hooks: { handleError?: typeof handleError }) {
    return new StreamingServiceClientImpl({
      request: jest.fn(),
      clientStreamingRequest: jest.fn(),
      serverStreamingRequest: () => result,
      bidirectionalStreamingRequest: () => result,
      ...hooks,
    });
  }

  /** Subscribes and records everything that the caller gets to see. */
  function collect(observable: Observable<GetBasicResponse>): unknown[] {
    const events: unknown[] = [];
    observable.subscribe({
      next: (value) => events.push(value),
      error: (error) => events.push({ error }),
      complete: () => events.push("complete"),
    });
    return events;
  }

  it("performs handleError if a server stream fails", () => {
    const client = createClient(
      concat(
        of(validData),
        throwError(() => err),
      ),
      { handleError },
    );
    expect(collect(client.ServerStreaming(req))).toEqual([res, { error: modifiedError }]);
    expect(handleError.mock.calls).toEqual([[StreamingServiceServiceName, "ServerStreaming", err]]);
  });

  it("performs handleError if a bidirectional stream fails", () => {
    const client = createClient(
      concat(
        of(validData),
        throwError(() => err),
      ),
      { handleError },
    );
    expect(collect(client.BidirectionalStreaming(of(req)))).toEqual([res, { error: modifiedError }]);
    expect(handleError.mock.calls).toEqual([[StreamingServiceServiceName, "BidirectionalStreaming", err]]);
  });

  it("performs handleError if error occurs when decoding", () => {
    const client = createClient(of(validData, invalidData, validData), { handleError });
    expect(collect(client.ServerStreaming(req))).toEqual([res, { error: modifiedError }]);
    expect(handleError.mock.calls).toEqual([
      [StreamingServiceServiceName, "ServerStreaming", expect.objectContaining({ message: "premature EOF" })],
    ]);
  });

  it("doesn't perform handleError if the stream succeeds", () => {
    const client = createClient(of(validData, validData), { handleError });
    expect(collect(client.ServerStreaming(req))).toEqual([res, res, "complete"]);
    expect(handleError).not.toHaveBeenCalled();
  });

  it("passes the error on if handleError is not specified", () => {
    const client = createClient(
      throwError(() => err),
      {},
    );
    expect(collect(client.ServerStreaming(req))).toEqual([{ error: err }]);
  });
});
