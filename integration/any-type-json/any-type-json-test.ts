import { Any } from "./google/protobuf/any";
import { Duration } from "./google/protobuf/duration";
import { Holder, Person } from "./any-type-json";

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
