import { DurationHolder } from "./use-duration-optional";

describe("useDuration=string with useOptionals=all", () => {
  it.each([
    [{}, "0s"],
    [{ seconds: 2 }, "2s"],
    [{ nanos: -500_000_000 }, "-0.500s"],
  ] as const)("defaults missing components of %j to zero", (duration, expected) => {
    expect(DurationHolder.toJSON({ duration })).toEqual({ duration: expected });
  });

  it("omits an absent duration", () => {
    expect(DurationHolder.toJSON({})).toEqual({});
  });
});
