import { FieldMaskMessage } from "./fieldmask";

let data = {
  fieldMask: "a,b,c.d",
};

describe("fieldmask", () => {
  it("can decode canonical JSON", () => {
    const f = FieldMaskMessage.fromJSON(data);
    expect(f).toMatchInlineSnapshot(`
      {
        "fieldMask": [
          "a",
          "b",
          "c.d",
        ],
        "masks": {},
      }
    `);
  });

  it("can decode non-canonical JSON", () => {
    const f = FieldMaskMessage.fromJSON({
      fieldMask: {
        paths: ["a", "b", "c.d"],
      },
    });
    expect(f).toMatchInlineSnapshot(`
      {
        "fieldMask": [
          "a",
          "b",
          "c.d",
        ],
        "masks": {},
      }
    `);
  });

  it("can encode JSON", () => {
    const f = FieldMaskMessage.toJSON({ fieldMask: ["a", "b", "c.d"], masks: {} });
    expect(f).toEqual(data);
  });

  it("skips empty paths", () => {
    const f = FieldMaskMessage.fromJSON({ fieldMask: "a,,c.d" });
    expect(f).toMatchInlineSnapshot(`
      {
        "fieldMask": [
          "a",
          "c.d",
        ],
        "masks": {},
      }
    `);
  });

  it("converts camelCase paths in canonical JSON to snake_case and back", () => {
    const decoded = FieldMaskMessage.fromJSON({ fieldMask: "fooBar,baz.quxQuux" });
    expect(decoded).toEqual({ fieldMask: ["foo_bar", "baz.qux_quux"], masks: {} });

    const encoded = FieldMaskMessage.toJSON({ fieldMask: ["foo_bar", "baz.qux_quux"], masks: {} });
    expect(encoded).toEqual({ fieldMask: "fooBar,baz.quxQuux" });
  });

  it("converts map values to and from canonical JSON", () => {
    const json = { masks: { x: "fooBar,baz.quxQuux" } };

    const decoded = FieldMaskMessage.fromJSON(json);
    expect(decoded.masks).toEqual({ x: ["foo_bar", "baz.qux_quux"] });

    expect(FieldMaskMessage.toJSON(decoded)).toEqual(json);
  });

  it("decodes map entries without a value to an empty mask", () => {
    const decoded = FieldMaskMessage.decode(Uint8Array.from([18, 3, 10, 1, 97])); // key "a"
    expect(decoded.masks).toEqual({ a: [] });
  });
});
