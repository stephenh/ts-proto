import { readFileSync } from "fs";
import { join } from "path";

it("references the grpc-js client in the schema", async () => {
  const { protoMetadata, TestClient } = await import("./test");
  expect(protoMetadata.references[".schema.Test"]).toBe(TestClient);
});

it("includes the grpc-js service definition in the NestJS package definition", async () => {
  const { SCHEMA_PACKAGE_DEFINITION, TestService } = await import("./test");
  expect(SCHEMA_PACKAGE_DEFINITION["schema.Test"]).toBe(TestService);
});

it("keeps the explicitly requested default interface", () => {
  const source = readFileSync(join(__dirname, "test.ts"), "utf8");
  expect(source).toMatch(/export interface Test \{/);
  expect(source).toMatch(/export interface TestClient extends Client/);
  expect(source).not.toMatch(/\b(TestServer|TestClientImpl|Rpc)\b/);
});
