import { BinaryReader } from "@bufbuild/protobuf/wire";
import { Struct } from "./google/protobuf/struct";
import { StructMapMessage, StructMessage } from "./struct";

import { StructMessage as PbStructMessage } from "./pbjs";

let data = {
  value: {
    name: "john",
    pet: null,
    posts: [{ id: 1, title: "hello world", public: true }],
  },
};

describe("struct", () => {
  it("can encode objects", () => {
    const s1 = StructMessage.fromJSON(data);
    const s2 = PbStructMessage.decode(StructMessage.encode(s1).finish());

    expect(s2).toMatchInlineSnapshot(`
      {
        "value": {
          "fields": {
            "name": {
              "stringValue": "john",
            },
            "pet": {
              "nullValue": "NULL_VALUE",
            },
            "posts": {
              "listValue": {
                "values": [
                  {
                    "structValue": {
                      "fields": {
                        "id": {
                          "numberValue": 1,
                        },
                        "public": {
                          "boolValue": true,
                        },
                        "title": {
                          "stringValue": "hello world",
                        },
                      },
                    },
                  },
                ],
              },
            },
          },
        },
      }
    `);
  });

  it("can decode objects", () => {
    let message = StructMessage.fromJSON(data);
    let encodedValue = StructMessage.encode(message).finish();
    const decodedValue = StructMessage.decode(new BinaryReader(encodedValue));

    expect(StructMessage.toJSON(decodedValue)).toEqual(data);
  });

  it("keeps __proto__ keys", () => {
    const value = JSON.parse('{ "__proto__": { "admin": true }, "name": "john" }');

    const message = StructMessage.decode(StructMessage.encode({ value }).finish());
    expect(Object.keys(message.value!)).toEqual(["__proto__", "name"]);
    expect(JSON.stringify(StructMessage.toJSON(message))).toEqual(JSON.stringify({ value }));
  });

  it("does not use a decoded __proto__ entry as prototype", () => {
    const fields = JSON.parse('{ "__proto__": { "admin": true } }');

    const struct = Struct.decode(Struct.encode({ fields }).finish());
    expect(struct.fields.admin).toBeUndefined();
    expect(Object.getPrototypeOf(struct.fields)).toBe(Object.prototype);
  });

  it("decodes map entries without a value to an empty Struct, but skips them for Value", () => {
    const entry = Uint8Array.from([10, 3, 10, 1, 97]); // key "a"
    expect(StructMapMessage.decode(entry).structs).toEqual({ a: {} });
    // An empty Value is undefined
    expect(Object.keys(Struct.decode(entry).fields)).toEqual([]);
  });
});
