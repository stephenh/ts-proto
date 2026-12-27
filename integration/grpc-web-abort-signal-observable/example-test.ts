import { grpc } from "@improbable-eng/grpc-web";
import { DashStateClientImpl, DashUserSettingsState, GrpcWebImpl } from "./example";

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

function endOk(props: UnaryProps) {
  props.onEnd({
    status: grpc.Code.OK,
    statusMessage: "",
    headers: new grpc.Metadata(),
    message: DashUserSettingsState.fromPartial({}) as any,
    trailers: new grpc.Metadata(),
  });
}

describe("grpc-web-abort-signal-observable", () => {
  afterEach(() => jest.restoreAllMocks());

  const client = () => new DashStateClientImpl(new GrpcWebImpl("http://localhost", {}));

  it("errors with the abort reason and cancels the call when the signal aborts", () => {
    const { close } = mockUnary();
    const controller = new AbortController();
    const error = jest.fn();
    client().UserSettings({}, undefined, controller.signal).subscribe({ error });

    const reason = new Error("aborted");
    controller.abort(reason);

    expect(error).toHaveBeenCalledWith(reason);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("errors without starting the call when the signal is already aborted", () => {
    const { calls } = mockUnary();
    const controller = new AbortController();
    const reason = new Error("aborted");
    controller.abort(reason);

    const error = jest.fn();
    client().UserSettings({}, undefined, controller.signal).subscribe({ error });

    expect(error).toHaveBeenCalledWith(reason);
    expect(calls).toHaveLength(0);
  });

  it("cancels the call when unsubscribed before the response arrives", () => {
    const { close } = mockUnary();
    const controller = new AbortController();
    const subscription = client().UserSettings({}, undefined, controller.signal).subscribe();

    subscription.unsubscribe();
    expect(close).toHaveBeenCalledTimes(1);

    // The subscription is already gone, so a later abort has nothing left to cancel
    controller.abort();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("ignores the signal once the response arrives", () => {
    const { calls, close } = mockUnary();
    const controller = new AbortController();
    const next = jest.fn();
    const error = jest.fn();
    client().UserSettings({}, undefined, controller.signal).subscribe({ next, error });

    endOk(calls[0]);
    controller.abort();

    expect(next).toHaveBeenCalledTimes(1);
    expect(error).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  });
});
