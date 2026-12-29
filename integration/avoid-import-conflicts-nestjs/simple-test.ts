import "reflect-metadata";
import { lastValueFrom, of } from "rxjs";
import { FooClient, FooController, FooControllerMethods } from "./simple";
import * as simple2 from "./simple2";

describe("avoid-import-conflicts-nestjs", () => {
  it("uses imported messages in the controller interface", () => {
    @FooControllerMethods()
    class TestController implements FooController {
      get(request: simple2.FooClient): simple2.FooController {
        return { name: request.name };
      }
      find(request: simple2.FooClient): simple2.FooControllerMethods {
        return { name: request.name };
      }
    }
    expect(new TestController().get({ name: "foo" })).toEqual({ name: "foo" });
  });

  it("uses imported messages in the client interface", async () => {
    const client: FooClient = {
      get: (request: simple2.FooClient) => of<simple2.FooController>({ name: request.name }),
      find: (request: simple2.FooClient) => of<simple2.FooControllerMethods>({ name: request.name }),
    };
    expect(await lastValueFrom(client.get({ name: "foo" }))).toEqual({ name: "foo" });
  });
});
