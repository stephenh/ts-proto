import { Lists, Status, Wrapped } from "./use-null-as-optional-all";

describe("useNullAsOptional=true with useOptionals=all", () => {
  it("encodes null repeated fields as absent", () => {
    // Given a message with every repeated field set to null, which the generated type allows
    const message: Lists = { names: null, counts: null, statuses: null, items: null, labels: null };
    // When we encode it
    const bytes = Lists.encode(message).finish();
    // Then nothing is written
    expect(bytes).toHaveLength(0);
  });

  it("round-trips the repeated fields that are set", () => {
    const message: Lists = { counts: [1, 2], statuses: [Status.ACTIVE], items: [{ name: "a" }] };
    const decoded = Lists.decode(Lists.encode({ ...message, names: null }).finish());
    expect(decoded).toMatchObject(message);
  });

  it("round-trips repeated wrapper fields", () => {
    const message: Wrapped = { counts: [1, 0], names: ["a", ""] };
    const decoded = Wrapped.decode(Wrapped.encode(message).finish());
    expect(decoded).toMatchObject(message);
  });

  it("keeps null entries in repeated google.protobuf.Value", () => {
    const message: Wrapped = { values: [1, null, "x"] };
    const decoded = Wrapped.decode(Wrapped.encode(message).finish());
    expect(decoded.values).toEqual([1, null, "x"]);
  });
});
