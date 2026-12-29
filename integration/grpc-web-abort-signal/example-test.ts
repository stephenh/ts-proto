import { grpc } from "@improbable-eng/grpc-web";
import { DashStateClientImpl, DashUserSettingsState, GrpcWebImpl } from "./example";

type UnaryProps = Parameters<typeof grpc.unary>[1];
type InvokeProps = Parameters<typeof grpc.invoke>[1];

function mockUnary() {
  const calls: UnaryProps[] = [];
  const close = jest.fn();
  jest.spyOn(grpc, "unary").mockImplementation((_desc, props) => {
    calls.push(props as UnaryProps);
    return { close };
  });
  return { calls, close };
}

function mockInvoke() {
  const calls: InvokeProps[] = [];
  const close = jest.fn();
  jest.spyOn(grpc, "invoke").mockImplementation((_desc, props) => {
    calls.push(props as InvokeProps);
    return { close } as any;
  });
  return { calls, close };
}

function endOk(props: UnaryProps) {
  const message = DashUserSettingsState.fromPartial({ email: "a@example.com" });
  props.onEnd({
    status: grpc.Code.OK,
    statusMessage: "",
    headers: new grpc.Metadata(),
    message: { ...message, toObject: () => message } as any,
    trailers: new grpc.Metadata(),
  });
}

describe("grpc-web-abort-signal", () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const client = (options: { upStreamRetryCodes?: number[] } = {}) =>
    new DashStateClientImpl(new GrpcWebImpl("http://localhost", options));

  it("rejects with the abort reason and cancels the call when the signal aborts", async () => {
    const { close } = mockUnary();
    const controller = new AbortController();
    const promise = client().UserSettings({}, undefined, controller.signal);

    const reason = new Error("aborted");
    controller.abort(reason);

    await expect(promise).rejects.toBe(reason);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("rejects without starting the call when the signal is already aborted", async () => {
    const { calls } = mockUnary();
    const controller = new AbortController();
    const reason = new Error("aborted");
    controller.abort(reason);

    const promise = client().UserSettings({}, undefined, controller.signal);
    expect(calls).toHaveLength(0);
    await expect(promise).rejects.toBe(reason);
  });

  it("ignores the signal once the response arrives", async () => {
    const { calls, close } = mockUnary();
    const controller = new AbortController();
    const promise = client().UserSettings({}, undefined, controller.signal);

    endOk(calls[0]);
    await expect(promise).resolves.toMatchObject({ email: "a@example.com" });
    controller.abort();

    expect(close).not.toHaveBeenCalled();
  });

  it("errors without starting the stream when the signal is already aborted", () => {
    const { calls } = mockInvoke();
    const controller = new AbortController();
    const reason = new Error("aborted");
    controller.abort(reason);

    const error = jest.fn();
    client().ActiveUserSettingsStream({}, undefined, controller.signal).subscribe({ error });

    expect(error).toHaveBeenCalledWith(reason);
    expect(calls).toHaveLength(0);
  });

  it("does not reopen the stream when the signal aborts during a retry delay", () => {
    jest.useFakeTimers();
    const { calls, close } = mockInvoke();
    const controller = new AbortController();
    const error = jest.fn();
    client({ upStreamRetryCodes: [grpc.Code.Unavailable] })
      .ActiveUserSettingsStream({}, undefined, controller.signal)
      .subscribe({ error });

    calls[0].onEnd!(grpc.Code.Unavailable, "down", new grpc.Metadata());
    const reason = new Error("aborted");
    controller.abort(reason);
    jest.advanceTimersByTime(10_000);

    expect(error).toHaveBeenCalledWith(reason);
    expect(calls).toHaveLength(1);
    expect(close).toHaveBeenCalledTimes(1);
  });
});
