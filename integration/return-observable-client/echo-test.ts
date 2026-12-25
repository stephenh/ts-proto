import { last, lastValueFrom, Observable, of, toArray } from "rxjs";
import { EchoClientImpl, EchoReply, EchoRequest } from "./echo";

// EchoRequest and EchoReply have the same fields, so sending the request bytes back echoes the text.
const rpc: ConstructorParameters<typeof EchoClientImpl>[0] = {
  request: (_service, _method, data) => of(data),
  clientStreamingRequest: (_service, _method, data) => data.pipe(last()),
  serverStreamingRequest: (_service, _method, data) => of(data, data),
  bidirectionalStreamingRequest: (_service, _method, data) => data,
};

const a = EchoRequest.create({ text: "a" });
const b = EchoRequest.create({ text: "b" });

const collect = (replies: Observable<EchoReply>) => lastValueFrom(replies.pipe(toArray()));

describe("return-observable-client", () => {
  const client = new EchoClientImpl(rpc);

  it("returns an observable from unary methods", async () => {
    expect(await collect(client.Unary(a))).toEqual([{ text: "a" }]);
  });

  it("returns an observable from client streaming methods", async () => {
    expect(await collect(client.ClientStreaming(of(a, b)))).toEqual([{ text: "b" }]);
  });

  it("returns an observable from server streaming methods", async () => {
    expect(await collect(client.ServerStreaming(a))).toEqual([{ text: "a" }, { text: "a" }]);
  });

  it("returns an observable from bidirectional streaming methods", async () => {
    expect(await collect(client.BidirectionalStreaming(of(a, b)))).toEqual([{ text: "a" }, { text: "b" }]);
  });
});
