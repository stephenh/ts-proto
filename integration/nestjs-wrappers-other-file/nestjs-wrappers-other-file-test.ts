import * as path from "path";
import { loadSync } from "@grpc/proto-loader";
// Like a NestJS app, only import the file with the service. Its messages are in `models.ts`, which doesn't get
// loaded, because `hero.ts` only imports types from it.
import { HERO_SERVICE_NAME } from "./hero";

describe("nestjs-wrappers-other-file", () => {
  // With `protoPath`, NestJS encodes and decodes messages with @grpc/proto-loader
  const definition = loadSync(path.join(__dirname, "hero.proto"));
  const getHero = (definition[`hero.${HERO_SERVICE_NAME}`] as any).GetHero;

  it("keeps Timestamp and Struct fields of messages from another file", () => {
    const response = {
      hero: { id: 1, birthDate: new Date("2000-01-02T03:04:05.678Z"), externalData: { power: "flight", level: 3 } },
    };
    const bytes = getHero.responseSerialize(response);
    expect(getHero.responseDeserialize(bytes)).toEqual(response);
  });
});
