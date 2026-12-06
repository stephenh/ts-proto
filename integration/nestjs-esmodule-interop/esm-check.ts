// Runs as native ESM with `node`, not through Jest, whose CommonJS transform would hide a missing named export.
import { deepStrictEqual, ok } from "node:assert";
import { fileURLToPath } from "node:url";
import protobufjs from "protobufjs";
import type { Event } from "./event.js";
// Importing the generated file registers the wrappers, a side effect a type-only import would drop.
import "./event.js";

const data = { name: "john", age: 30, pet: null, admin: false, posts: [{ id: 1, public: true }, "x", [1, 2]] };
const event: Event = { name: "e", data, createdAt: new Date("2020-01-02T03:04:05.000Z") };

const root = protobufjs.loadSync(fileURLToPath(new URL("../event.proto", import.meta.url)));
const PbEvent = root.lookupType("event.Event");
const decoded = PbEvent.toObject(PbEvent.decode(PbEvent.encode(PbEvent.fromObject(event)).finish()));

ok(protobufjs.wrappers[".google.protobuf.Struct"]);
ok(protobufjs.wrappers[".google.protobuf.Timestamp"]);
deepStrictEqual(decoded["data"], event.data);
deepStrictEqual(decoded["createdAt"], event.createdAt);
console.log("nestjs-esmodule-interop: wrappers registered, Struct and Timestamp round-trip under native ESM");
