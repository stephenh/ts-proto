import "reflect-metadata";
import {
  Metadata,
  ServerDuplexStream,
  ServerReadableStream,
  ServerUnaryCall,
  ServerWritableStream,
} from "@grpc/grpc-js";
import { INestMicroservice } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { from, lastValueFrom, toArray } from "rxjs";
import {
  HERO_PACKAGE_NAME,
  HERO_SERVICE_NAME,
  HeroServiceClient,
  HeroServiceController,
  Villain,
  VillainById,
} from "./hero";
import { createApp } from "./nestjs-project/main";

// The `call` parameter of each controller method must be exactly the grpc-js call that NestJS passes to it
type CallOf<K extends keyof HeroServiceController> = NonNullable<Parameters<HeroServiceController[K]>[2]>;
type Is<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const callTypes: [
  Is<CallOf<"findOneVillain">, ServerUnaryCall<VillainById, Villain>>,
  Is<CallOf<"findManyVillainStreamOut">, ServerWritableStream<VillainById, Villain>>,
  Is<CallOf<"findManyVillainStreamIn">, ServerReadableStream<VillainById, Villain>>,
  Is<CallOf<"findManyVillain">, ServerDuplexStream<VillainById, Villain>>,
] = [true, true, true, true];

describe("nestjs-grpc-call-test", () => {
  let app: INestMicroservice;
  let heroService: HeroServiceClient;

  beforeAll(async () => {
    app = await createApp();
    const client = app.get<ClientGrpc>(HERO_PACKAGE_NAME);
    heroService = client.getService<HeroServiceClient>(HERO_SERVICE_NAME);
    await app.listen();
  });

  afterAll(async () => {
    await app.close();
  });

  function metadata(): Metadata {
    const metadata = new Metadata();
    metadata.set("name", "Doe");
    return metadata;
  }

  it("declares the grpc-js call of each method", () => {
    expect(callTypes).toEqual([true, true, true, true]);
  });

  it("passes the metadata and the call to a unary method", async () => {
    const villain = await lastValueFrom(heroService.findOneVillain({ id: 1 }, metadata()));
    expect(villain).toEqual({ id: 1, name: "Doe via /hero.HeroService/FindOneVillain" });
  });

  it("passes the metadata and the call to a server streaming method", async () => {
    const villains = await lastValueFrom(heroService.findManyVillainStreamOut({ id: 1 }, metadata()).pipe(toArray()));
    expect(villains).toEqual([{ id: 1, name: "Doe via /hero.HeroService/FindManyVillainStreamOut" }]);
  });

  it("passes the metadata and the call to a client streaming method", async () => {
    const villain = await lastValueFrom(heroService.findManyVillainStreamIn(from([{ id: 1 }, { id: 2 }]), metadata()));
    expect(villain).toEqual({ id: 2, name: "Doe via /hero.HeroService/FindManyVillainStreamIn" });
  });

  it("passes the metadata and the call to a bidirectional streaming method", async () => {
    const villains = await lastValueFrom(
      heroService.findManyVillain(from([{ id: 1 }, { id: 2 }]), metadata()).pipe(toArray()),
    );
    expect(villains).toEqual([
      { id: 1, name: "Doe via /hero.HeroService/FindManyVillain" },
      { id: 2, name: "Doe via /hero.HeroService/FindManyVillain" },
    ]);
  });

  it("does not need metadata to call the service", async () => {
    const villain = await lastValueFrom(heroService.findOneVillain({ id: 3 }));
    expect(villain).toEqual({ id: 3, name: "Nobody via /hero.HeroService/FindOneVillain" });
  });
});
