import { grpc } from "@improbable-eng/grpc-web";
import { DashStateClientImpl, DashUserSettingsState, GrpcWebImpl } from "./example";
import { GrpcWebError } from "./ts-proto-fns";

type UnaryProps = Parameters<typeof grpc.unary>[1];

function mockUnary() {
  const calls: UnaryProps[] = [];
  const close = jest.fn();
  jest.spyOn(grpc, "unary").mockImplementation((_desc, props) => {
    calls.push(props as UnaryProps);
    return { close };
  });
  return { calls, close };
}

function end(props: UnaryProps, status: grpc.Code, message: DashUserSettingsState | null = null) {
  props.onEnd({
    status,
    statusMessage: status === grpc.Code.OK ? "" : "failed",
    headers: new grpc.Metadata(),
    message: message as any,
    trailers: new grpc.Metadata(),
  });
}

describe("grpc-web-no-streaming-observable", () => {
  afterEach(() => jest.restoreAllMocks());

  const client = () => new DashStateClientImpl(new GrpcWebImpl("http://localhost", {}));

  it("emits the response and completes", () => {
    const { calls, close } = mockUnary();
    const next = jest.fn();
    const complete = jest.fn();
    client().UserSettings({}).subscribe({ next, complete });

    const message = DashUserSettingsState.fromPartial({ email: "a@example.com" });
    end(calls[0], grpc.Code.OK, message);

    expect(next).toHaveBeenCalledWith(message);
    expect(complete).toHaveBeenCalled();
    // The call has already finished, so there is nothing to cancel
    expect(close).not.toHaveBeenCalled();
  });

  it("errors with a GrpcWebError", () => {
    const { calls, close } = mockUnary();
    const error = jest.fn();
    client().UserSettings({}).subscribe({ error });

    end(calls[0], grpc.Code.Unavailable);

    expect(error).toHaveBeenCalledWith(expect.any(GrpcWebError));
    expect(error.mock.calls[0][0]).toMatchObject({ message: "failed", code: grpc.Code.Unavailable });
    expect(close).not.toHaveBeenCalled();
  });

  it("cancels the call when unsubscribed before the response arrives", () => {
    const { close } = mockUnary();
    const subscription = client().UserSettings({}).subscribe();
    expect(close).not.toHaveBeenCalled();

    subscription.unsubscribe();

    expect(close).toHaveBeenCalledTimes(1);
  });

  it("does not cancel the call when unsubscribed after the response arrives", () => {
    const { calls, close } = mockUnary();
    const subscription = client().UserSettings({}).subscribe();

    end(calls[0], grpc.Code.OK, DashUserSettingsState.fromPartial({}));
    subscription.unsubscribe();

    expect(close).not.toHaveBeenCalled();
  });
});
