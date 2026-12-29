import { SampleService } from "./sample-service";
import { createApp } from "./nestjs-project/main";
import { INestMicroservice } from "@nestjs/common";
import { ClientGrpc } from "@nestjs/microservices";
import { type Hero, HeroServiceClient, VillainById, Villain, HERO_SERVICE_NAME, HERO_PACKAGE_NAME } from "./hero";
import Long = require("long");
import { join } from "path";
import { loadSync } from "protobufjs";
import { Subject } from "rxjs";

describe("nestjs-simple-usedate-test", () => {
  it("compiles", () => {
    const service = new SampleService();
    expect(service).not.toBeUndefined();
  });

  const heroType = loadSync(join(__dirname, "hero.proto")).lookupType("hero.Hero");

  it.each([
    ["1955-03-01T10:20:30.250Z", -468250770, 250_000_000],
    ["1969-12-31T23:59:59.500Z", -1, 500_000_000],
    ["1969-12-31T23:59:59.000Z", -1, 0],
    ["1970-01-01T00:00:00.000Z", 0, 0],
    ["2020-01-01T00:00:00.750Z", 1577836800, 750_000_000],
  ])("encodes a hero's birth date %s with non-negative nanos", (iso, seconds, nanos) => {
    // Given a hero with a birth date
    const hero: Hero = { id: 1, name: "Bob", birthDate: new Date(iso) };
    // When protobufjs encodes and decodes the hero
    const bytes = heroType.encode(heroType.fromObject(hero)).finish();
    const decoded = heroType.decode(bytes);
    // Then check the timestamp before converting it back to a Date, which can hide negative nanos.
    expect(decoded).toEqual({ ...hero, birthDate: { seconds: Long.fromNumber(seconds), nanos } });
    expect(heroType.toObject(decoded, { longs: Number })).toEqual(hero);
  });
});

describe("nestjs-simple-usedate-test nestjs", () => {
  let app: INestMicroservice;
  let client: ClientGrpc;
  let heroService: HeroServiceClient;

  beforeAll(async () => {
    app = await createApp();
    client = app.get(HERO_PACKAGE_NAME);
    heroService = client.getService<HeroServiceClient>(HERO_SERVICE_NAME);
    await app.listen();
  });

  afterAll(async () => {
    await app.close();
  });

  it("should get grpc client", async () => {
    expect(client).not.toBeUndefined();
  });

  it("should get heroService", async () => {
    expect(heroService).not.toBeUndefined();
  });

  xit("should addOneHero", async () => {
    const emptyResponse = await heroService
      .addOneHero({ id: 3, name: "Toon", birthDate: new Date("2000/03/03") })
      .toPromise();
    expect(emptyResponse).toEqual({});
  });

  xit("should findOneHero", async () => {
    const hero = await heroService.findOneHero({ id: 1 }).toPromise();
    expect(hero).toEqual({ id: 1, name: "Stephenh", birthDate: new Date("2000/01/01") });
  });

  it("should findOneHero with undefined timestamp", async () => {
    const hero = await heroService.findOneHero({ id: 3 }).toPromise();
    expect(hero).toEqual({
      id: 3,
      name: "Bob",
    });
  });

  xit("should findOneHero recently added hero", async () => {
    const hero = await heroService.findOneHero({ id: 3 }).toPromise();
    expect(hero).toEqual({ id: 3, name: "Toon", birthDate: new Date("2000/03/03") });
  });

  it("should findOneVillain", async () => {
    const villain = await heroService.findOneVillain({ id: 1 }).toPromise();
    expect(villain).toEqual({ id: 1, name: "John" });
  });

  it("should findManyVillain", (done) => {
    const villainIdSubject = new Subject<VillainById>();
    const villains: Villain[] = [];

    heroService.findManyVillain(villainIdSubject.asObservable()).subscribe({
      next: (villain) => {
        villains.push(villain);
      },
      complete: () => {
        expect(villains).toEqual([
          { id: 1, name: "John" },
          { id: 2, name: "Doe" },
        ]);
        done();
      },
    });

    villainIdSubject.next({ id: 1 });
    villainIdSubject.next({ id: 2 });
    villainIdSubject.complete();
  });
});
