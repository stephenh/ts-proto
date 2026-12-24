import { grpc } from "@improbable-eng/grpc-web";
import { EMPTY, firstValueFrom } from "rxjs";
import { DashStateClientImpl, GrpcWebImpl, UserSettingsRequest, UserSettingsState } from "./example";

/** Wraps `data` in a grpc-web frame, i.e. a flag byte and a four byte length. */
function frame(flag: number, data: Uint8Array): Uint8Array {
  const header = Buffer.alloc(5);
  header.writeUInt8(flag, 0);
  header.writeUInt32BE(data.length, 1);
  return Buffer.concat([header, data]);
}

describe("grpc-web-no-partial-methods", () => {
  const request: UserSettingsRequest = { userId: "1", keys: ["a", "b"] };
  let received: UserSettingsRequest[];
  let client: DashStateClientImpl;

  beforeEach(() => {
    received = [];
    const transport: grpc.TransportFactory = (options) => ({
      start: () => {},
      sendMessage: (bytes) => {
        const { userId, keys } = UserSettingsRequest.decode(bytes.slice(5));
        received.push({ userId, keys });
        const response = UserSettingsState.encode({ email: `${userId}@example.com` }).finish();
        options.onHeaders(new grpc.Metadata(), 200);
        options.onChunk(frame(0, response));
        options.onChunk(frame(0x80, Buffer.from("grpc-status:0\r\n")));
        options.onEnd();
      },
      finishSend: () => {},
      cancel: () => {},
    });
    client = new DashStateClientImpl(new GrpcWebImpl("http://localhost", { transport }));
  });

  it("sends unary requests", async () => {
    const response = await client.UserSettings(request);
    expect(response).toMatchObject({ email: "1@example.com" });
    expect(received).toEqual([request]);
  });

  it("sends server streaming requests", async () => {
    const response = await firstValueFrom(client.ActiveUserSettingsStream(request));
    expect(response).toMatchObject({ email: "1@example.com" });
    expect(received).toEqual([request]);
  });

  it("requires complete messages", () => {
    // @ts-expect-error `keys` is missing
    const partial: Parameters<DashStateClientImpl["UserSettings"]>[0] = { userId: "1" };
    expect(partial).toEqual({ userId: "1" });
  });

  it("throws on client streaming call", () => {
    expect(() => client.ChangeUserSettingsStream(EMPTY)).toThrow("ts-proto does not yet support client streaming!");
  });
});
