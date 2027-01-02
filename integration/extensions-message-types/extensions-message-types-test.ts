import { Extendable, fieldMask, Group, group, Rule, rule, timestamp } from "./extensions-message-types";
import { Extension } from "./ts-proto-fns";

function roundTrip<T>(extension: Extension<T>, value: T): T | undefined {
  const message = Extendable.create();
  Extendable.setExtension(message, extension, value);
  return Extendable.getExtension(Extendable.decode(Extendable.encode(message).finish()), extension);
}

describe("extensions-message-types", () => {
  it("encodes and decodes extensions of a message type", () => {
    const ruleValue = Rule.create({ get: "/v1/users" });
    const groupValue = Group.create({ name: "admins" });

    expect(roundTrip(rule, ruleValue)).toEqual(ruleValue);
    expect(roundTrip(Rule.nested, ruleValue)).toEqual(ruleValue);
    expect(roundTrip(group, groupValue)).toEqual(groupValue);
    expect(roundTrip(timestamp, new Date(1500))).toEqual(new Date(1500));
    expect(roundTrip(fieldMask, ["name", "address.city"])).toEqual(["name", "address.city"]);
  });

  it("returns undefined for an extension that is not set", () => {
    const message = Extendable.decode(new Uint8Array());

    expect(Extendable.getExtension(message, rule)).toBeUndefined();
  });
});
