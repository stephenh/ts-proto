import { FooClientImpl, FooDesc, FooFindDesc, FooGetDesc } from "./simple";
import * as simple2 from "./simple2";

describe("avoid-import-conflicts-grpc-web", () => {
  it("uses imported messages that are named like the generated service symbols", async () => {
    const unary = jest.fn(async (_methodDesc: any, _request: any) => ({ name: "bar" }));
    const client = new FooClientImpl({ unary });
    const response: simple2.FooClientImpl = await client.Get({ name: "foo" });
    expect(response).toEqual({ name: "bar" });
    expect(unary).toHaveBeenLastCalledWith(FooGetDesc, { name: "foo" }, undefined);
    await client.Find({ name: "foo" });
    expect(unary).toHaveBeenLastCalledWith(FooFindDesc, { name: "foo" }, undefined);
  });

  it("keeps the service descriptors", () => {
    expect(FooDesc).toEqual({ serviceName: "simple.Foo" });
    expect(FooGetDesc.service).toBe(FooDesc);
    expect(FooFindDesc.service).toBe(FooDesc);
  });

  it("encodes and decodes the imported messages", () => {
    const { requestType, responseType } = FooFindDesc as any;
    const bytes = simple2.FooFindDesc.encode({ name: "foo" }).finish();
    expect(requestType.serializeBinary.call({ name: "foo" })).toEqual(bytes);
    expect(responseType.deserializeBinary(bytes).toObject()).toEqual({ name: "foo" });
  });
});
