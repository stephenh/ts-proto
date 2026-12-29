import { firstValueFrom, of } from "rxjs";
import { Hero, HeroById, HeroServiceClientImpl, HeroServiceServiceName, Villain, VillainById } from "./hero";
import { Foo } from "./some-file";

describe("generic-metadata", () => {
  const metadata: Foo = { foo: "bar" };
  const rpc = {
    request: jest.fn(() => Promise.resolve(Hero.encode({ id: 1, name: "hero" }).finish())),
    clientStreamingRequest: jest.fn(),
    serverStreamingRequest: jest.fn(),
    bidirectionalStreamingRequest: jest.fn(() => of(Villain.encode({ id: 2, name: "villain" }).finish())),
  };
  const client = new HeroServiceClientImpl(rpc);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("passes the metadata of a unary call to the rpc", async () => {
    const hero = await client.FindOneHero({ id: 1 }, metadata);
    expect(hero).toEqual({ id: 1, name: "hero" });
    expect(rpc.request).toHaveBeenCalledWith(
      HeroServiceServiceName,
      "FindOneHero",
      HeroById.encode({ id: 1 }).finish(),
      metadata,
    );
  });

  it("passes the metadata of a streaming call to the rpc", async () => {
    const villain = await firstValueFrom(client.FindManyVillain(of({ id: 2 }), metadata));
    expect(villain).toEqual({ id: 2, name: "villain" });
    expect(rpc.bidirectionalStreamingRequest).toHaveBeenCalledWith(
      HeroServiceServiceName,
      "FindManyVillain",
      expect.anything(),
      metadata,
    );
  });
});
