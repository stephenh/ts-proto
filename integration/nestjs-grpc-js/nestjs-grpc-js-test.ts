import { INestMicroservice } from "@nestjs/common";
import { ClientGrpcProxy, ClientProxyFactory, Transport } from "@nestjs/microservices";
import { createServer } from "net";
import { firstValueFrom, from, lastValueFrom, toArray } from "rxjs";
import {
  Event,
  EVENT_PACKAGE_DEFINITION,
  EVENT_PACKAGE_NAME,
  EVENT_SERVICE_NAME,
  EventServiceClient,
  PING_SERVICE_NAME,
  PingServiceClient,
} from "./event";
import { EventController } from "./nestjs-project/event.controller";
import { createApp } from "./nestjs-project/main";

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      server.close(() => resolve(port));
    });
  });
}

const event: Event = {
  time: new Date("2026-01-02T03:04:05.678Z"),
  data: { name: "ts-proto", tags: ["a", "b"], nested: { ok: true, none: null, n: 1.5 } },
  label: "first",
  count: 2,
};

describe("nestjs-grpc-js", () => {
  let app: INestMicroservice;
  let client: ClientGrpcProxy;
  let eventService: EventServiceClient;
  let pingService: PingServiceClient;

  beforeAll(async () => {
    const url = `127.0.0.1:${await freePort()}`;
    app = await createApp(url);
    await app.listen();
    client = ClientProxyFactory.create({
      transport: Transport.GRPC,
      options: { url, package: EVENT_PACKAGE_NAME, packageDefinition: EVENT_PACKAGE_DEFINITION },
    }) as ClientGrpcProxy;
    eventService = client.getService<EventServiceClient>(EVENT_SERVICE_NAME);
    pingService = client.getService<PingServiceClient>(PING_SERVICE_NAME);
  });

  afterAll(async () => {
    client.close();
    await app.close();
  });

  it("generates the package definition", () => {
    expect(Object.keys(EVENT_PACKAGE_DEFINITION)).toEqual(["event.EventService", "event.PingService"]);
  });

  it("makes unary calls", async () => {
    const response = await firstValueFrom(eventService.echo(event));
    expect(response).toEqual(event);
    expect(response.time).toBeInstanceOf(Date);

    const received = app.get(EventController).received.at(-1)!;
    expect(received).toEqual(event);
    expect(received.time).toBeInstanceOf(Date);
  });

  it("makes unary calls with unset fields", async () => {
    const empty: Event = { time: undefined, data: undefined, label: undefined, count: undefined };
    expect(await firstValueFrom(eventService.echo(empty))).toEqual(empty);
  });

  it("keeps wrapper default values", async () => {
    const defaults: Event = { time: undefined, data: {}, label: "", count: 0 };
    expect(await firstValueFrom(eventService.echo(defaults))).toEqual(defaults);
  });

  it("makes server streaming calls", async () => {
    const responses = await lastValueFrom(eventService.replay(event).pipe(toArray()));
    expect(responses).toEqual([
      { ...event, count: 1 },
      { ...event, count: 2 },
    ]);
  });

  it("makes client streaming calls", async () => {
    const second: Event = { time: new Date("2026-02-03T04:05:06.789Z"), data: { more: 1 }, label: "second", count: 3 };
    const response = await firstValueFrom(eventService.collect(from([event, second])));
    expect(response).toEqual({
      time: second.time,
      data: { ...event.data, more: 1 },
      label: "first,second",
      count: 5,
    });
  });

  it("makes bidi streaming calls", async () => {
    const responses = await lastValueFrom(eventService.chat(from([event, { ...event, count: 10 }])).pipe(toArray()));
    expect(responses).toEqual([
      { ...event, count: 3 },
      { ...event, count: 11 },
    ]);
  });

  it("calls the other service of the package", async () => {
    expect(await firstValueFrom(pingService.ping(event))).toEqual({ ...event, label: "pong" });
  });

  it("sends and receives Struct messages as plain objects", async () => {
    const response = await firstValueFrom(pingService.pingStruct({ tags: ["a", 1, null], nested: { ok: true } }));
    // Reading `label` only compiles if the response isn't typed as the `Struct` message
    expect(response.label).toEqual("pong");
    expect(response).toEqual({ tags: ["a", 1, null], nested: { ok: true }, label: "pong" });
  });
});
