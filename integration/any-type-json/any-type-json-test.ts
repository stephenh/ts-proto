import { Any } from "./google/protobuf/any";
import { Duration } from "./google/protobuf/duration";
import { Value } from "./google/protobuf/struct";
import { Holder, Person } from "./any-type-json";
import { constructor as NoPackage } from "./no-package";
import { messageTypeRegistry } from "./typeRegistry";

const personUrl = "type.googleapis.com/foo.bar.Person";
const person = Person.fromPartial({ firstName: "Ada", lastName: "Lovelace" });
const personAny = Any.fromPartial({ typeUrl: personUrl, value: Person.encode(person).finish() });

const durationUrl = "type.googleapis.com/google.protobuf.Duration";
const duration = Duration.fromPartial({ seconds: 3, nanos: 500 });
const durationAny = Any.fromPartial({ typeUrl: durationUrl, value: Duration.encode(duration).finish() });

// anyType defaults to @type, which with outputTypeRegistry gives the canonical form.
describe("anyType=@type (the default)", () => {
  it("writes the packed message's fields next to @type", () => {
    expect(Any.toJSON(personAny)).toEqual({ "@type": personUrl, firstName: "Ada", lastName: "Lovelace" });
  });

  it("reads the packed message back from its fields", () => {
    const any = Any.fromJSON({ "@type": personUrl, firstName: "Ada", lastName: "Lovelace" });
    expect(any.typeUrl).toEqual(personUrl);
    expect(Person.decode(any.value)).toEqual(person);
  });

  it("puts a well-known type with its own JSON form under value", () => {
    const json = Any.toJSON(durationAny);
    expect(json).toEqual({ "@type": durationUrl, value: "3.000000500s" });
    expect(Duration.decode(Any.fromJSON(json).value)).toEqual(duration);
    expect(Duration.decode(Any.fromJSON({ "@type": durationUrl, value: "3.000000500s" }).value)).toEqual(duration);
  });

  it.each<[number, number, string]>([
    [0, 0, "0s"],
    [1, 500_000_000, "1.500s"],
    [0, -1_000, "-0.000001s"],
    [-1, -1, "-1.000000001s"],
  ])("writes a structured duration as canonical JSON (%i seconds, %i nanos)", (seconds, nanos, expected) => {
    const holder = Holder.fromPartial({ timeout: { seconds, nanos } });
    expect(Holder.toJSON(holder)).toEqual({ timeout: expected });
  });

  it("uses the nanos sign for zero seconds in legacy object input", () => {
    const holder = Holder.fromJSON({ timeout: { seconds: "-0", nanos: 500_000_000 } });
    expect(Holder.toJSON(holder)).toEqual({ timeout: "0.500s" });
  });

  it("parses canonical duration strings in Duration.fromJSON with default useDuration", () => {
    expect(Duration.fromJSON("1.5s")).toEqual({
      $type: "google.protobuf.Duration",
      seconds: 1,
      nanos: 500_000_000,
    });
    expect(Duration.fromJSON("-1.500s")).toEqual({
      $type: "google.protobuf.Duration",
      seconds: -1,
      nanos: -500_000_000,
    });
    expect(Duration.fromJSON({ seconds: 1, nanos: 500_000_000 })).toEqual({
      $type: "google.protobuf.Duration",
      seconds: 1,
      nanos: 500_000_000,
    });
    expect(Holder.fromJSON({ timeout: "1.5s" }).timeout).toEqual({
      $type: "google.protobuf.Duration",
      seconds: 1,
      nanos: 500_000_000,
    });
  });

  it.each<[string, any, unknown]>([
    ["BoolValue", { value: true }, true],
    ["BoolValue", { value: false }, false],
    ["BytesValue", { value: Uint8Array.of(1, 2, 3) }, "AQID"],
    ["BytesValue", { value: new Uint8Array(0) }, ""],
    ["DoubleValue", { value: 1.5 }, 1.5],
    ["DoubleValue", { value: NaN }, "NaN"],
    ["FloatValue", { value: 0.5 }, 0.5],
    ["Int32Value", { value: -5 }, -5],
    ["Int32Value", { value: 0 }, 0],
    ["Int64Value", { value: 5 }, 5],
    ["Int64Value", { value: 0 }, 0],
    ["StringValue", { value: "hi" }, "hi"],
    ["StringValue", { value: "" }, ""],
    ["UInt32Value", { value: 7 }, 7],
    ["UInt64Value", { value: 7 }, 7],
    ["ListValue", { values: [1, null, ["a"], { b: true }] }, [1, null, ["a"], { b: true }]],
    ["ListValue", { values: [] }, []],
    ["Struct", { fields: { a: 1, b: null, c: { d: [] } } }, { a: 1, b: null, c: { d: [] } }],
    ["Struct", { fields: { value: "hi" } }, { value: "hi" }],
    ["Struct", { fields: { fields: {} } }, { fields: {} }],
    ["Struct", { fields: {} }, {}],
    ["Value", Value.wrap("hi"), "hi"],
    ["Value", Value.wrap(0), 0],
    ["Value", Value.wrap(null), null],
    ["Value", Value.wrap([1, null]), [1, null]],
    ["Value", Value.wrap({ stringValue: "hi" }), { stringValue: "hi" }],
  ])("round-trips %s as plain JSON both standalone and under Any's value key", (name, message, value) => {
    // Given the same message on its own and packed in an Any
    const typeUrl = `type.googleapis.com/google.protobuf.${name}`;
    const type = messageTypeRegistry.get(`google.protobuf.${name}`)!;
    const any = Any.fromPartial({ typeUrl, value: type.encode(message).finish() });
    // When the caller parses the standalone JSON value
    const standalone = type.fromJSON(value);
    // Then Any stores the standalone JSON under value, and both parsers produce the same message bytes
    expect(type.toJSON(message)).toStrictEqual(value);
    expect(type.encode(standalone).finish()).toEqual(any.value);
    expect(Any.toJSON(any)).toStrictEqual({ "@type": typeUrl, value });
    expect(Any.fromJSON({ "@type": typeUrl, value })).toEqual(any);
  });

  it.each<[string, unknown, unknown]>([
    ["StringValue", { value: "hi" }, "hi"],
    ["StringValue", {}, ""],
    ["Int64Value", { value: 5 }, 5],
    ["ListValue", { values: [1, null] }, [1, null]],
    ["ListValue", {}, []],
  ])("reads the legacy object form of %s as the equivalent plain JSON value", (name, oldValue, value) => {
    // Given a type whose plain JSON value cannot be an object
    const typeUrl = `type.googleapis.com/google.protobuf.${name}`;
    // When the caller parses the old object form
    const parsed = Any.fromJSON({ "@type": typeUrl, value: oldValue });
    // Then it produces the same message as the plain value
    expect(parsed).toEqual(Any.fromJSON({ "@type": typeUrl, value }));
  });

  it.each<[string, unknown]>([
    ["ListValue", []],
    ["Struct", {}],
  ])("writes a new value for each empty %s", (name, value) => {
    // Given an empty collection packed in an Any
    const typeUrl = `type.googleapis.com/google.protobuf.${name}`;
    const any = Any.fromPartial({ typeUrl });
    // When the caller changes the first JSON result
    const first = Any.toJSON(any) as { value: any };
    first.value[0] = "changed";
    // Then the next conversion still returns an empty collection
    expect(Any.toJSON(any)).toStrictEqual({ "@type": typeUrl, value });
  });

  it("writes fields next to @type when the message name matches an Object.prototype property", () => {
    // Given a message named constructor
    const typeUrl = "type.googleapis.com/constructor";
    const message = NoPackage.fromPartial({ firstName: "Ada" });
    // When the caller packs it in an Any
    const any = Any.fromPartial({ typeUrl, value: NoPackage.encode(message).finish() });
    // Then its fields appear alongside the type URL
    expect(Any.toJSON(any)).toStrictEqual({ "@type": typeUrl, firstName: "Ada" });
    expect(Any.fromJSON({ "@type": typeUrl, firstName: "Ada" })).toEqual(any);
  });

  it("round-trips Any fields of other messages through JSON.stringify", () => {
    const holder = Holder.fromPartial({ item: personAny, items: [durationAny, personAny] });
    const json = JSON.parse(JSON.stringify(Holder.toJSON(holder)));
    expect(json.item).toEqual({ "@type": personUrl, firstName: "Ada", lastName: "Lovelace" });
    expect(Holder.fromJSON(json)).toEqual(holder);
  });

  it("writes an Any without a type as an empty object", () => {
    expect(Any.toJSON(Any.fromPartial({}))).toEqual({});
    expect(Any.fromJSON({})).toEqual(Any.fromPartial({}));
  });

  it("rejects types missing from the registry", () => {
    const unknown = Any.fromPartial({ typeUrl: "type.googleapis.com/foo.bar.Unknown" });
    expect(() => Any.toJSON(unknown)).toThrow("foo.bar.Unknown");
    expect(() => Any.fromJSON({ "@type": "type.googleapis.com/foo.bar.Unknown" })).toThrow("foo.bar.Unknown");
  });
});
