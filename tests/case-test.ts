import { maybeSnakeToCamel, camelCaseGrpc, camelToSnake } from "../src/case";
import { Options, optionsFromParameter } from "../src/options";
import { getFieldJsonName, getFieldName } from "../src/utils";

const keys = optionsFromParameter("snakeToCamel=keys");

describe("case", () => {
  it("converts snake to camel by default", () => {
    expect(maybeSnakeToCamel("foo_bar", optionsFromParameter(undefined))).toEqual("fooBar");
  });

  it("leaves as-is if snakeToCamel is false", () => {
    expect(maybeSnakeToCamel("foo_bar", optionsFromParameter("snakeToCamel=false"))).toEqual("foo_bar");
  });

  it("de-upper cases", () => {
    expect(maybeSnakeToCamel("FOO_BAR", keys)).toEqual("fooBar");
  });

  it("leaves existing mixed cases", () => {
    expect(maybeSnakeToCamel("clientI_d", keys)).toEqual("clientID");
    expect(maybeSnakeToCamel("menu_calendarI_d", keys)).toEqual("menuCalendarID");
    expect(maybeSnakeToCamel("display_nameI18n", keys)).toEqual("displayNameI18n");
  });

  it("leaves the first character as it was", () => {
    expect(maybeSnakeToCamel("Foo_Bar", keys)).toEqual("FooBar");
  });

  it("does nothing is already camel", () => {
    expect(maybeSnakeToCamel("FooBar", keys)).toEqual("FooBar");
  });

  // deal with original protoc which converts
  // _uuid -> Uuid
  // __uuid -> Uuid
  // _uuid_foo -> UuidFoo
  it("converts snake to camel with first underscore", () => {
    expect(maybeSnakeToCamel("_uuid", { snakeToCamel: ["keys"] })).toEqual("Uuid");
  });

  it("converts snake to camel with first double underscore", () => {
    expect(maybeSnakeToCamel("__uuid", { snakeToCamel: ["keys"] })).toEqual("Uuid");
  });

  it("converts snake to camel with first underscore and camelize other", () => {
    expect(maybeSnakeToCamel("_uuid_foo", { snakeToCamel: ["keys"] })).toEqual("UuidFoo");
  });

  it("strips underscores before numeric segments by default", () => {
    expect(maybeSnakeToCamel("message_test_30_100", optionsFromParameter(undefined))).toEqual("messageTest30100");
    expect(maybeSnakeToCamel("foo_1_bar", optionsFromParameter("nestJs=false"))).toEqual("foo1Bar");
  });

  it("preserves underscores before numeric segments when nestJs is enabled", () => {
    const nestJs = optionsFromParameter("nestJs=true");
    expect(maybeSnakeToCamel("message_test_30_100", nestJs)).toEqual("messageTest_30_100");
    expect(maybeSnakeToCamel("message_test", nestJs)).toEqual("messageTest");
    expect(maybeSnakeToCamel("foo_1_bar", nestJs)).toEqual("foo_1Bar");
    expect(maybeSnakeToCamel("foo_3d_model", nestJs)).toEqual("foo_3dModel");
    expect(maybeSnakeToCamel("v1_foo_2", nestJs)).toEqual("v1Foo_2");
    expect(maybeSnakeToCamel("_1_foo", nestJs)).toEqual("_1Foo");
    expect(maybeSnakeToCamel("message_test_30_100", optionsFromParameter("nestJs=client"))).toEqual(
      "messageTest_30_100",
    );
    expect(maybeSnakeToCamel("message_test_30_100", optionsFromParameter("nestJs=server"))).toEqual(
      "messageTest_30_100",
    );
  });

  it("leaves snake_case as-is when nestJs=true and snakeToCamel=false", () => {
    expect(maybeSnakeToCamel("message_test_30_100", optionsFromParameter("nestJs=true,snakeToCamel=false"))).toEqual(
      "message_test_30_100",
    );
  });

  it("converts string to camel case respecting word separation, getAPIValue === getApiValue", () => {
    expect(camelCaseGrpc("GetAPIValue")).toEqual("getApiValue");
  });

  it("converts simple string to snake case, getApiValue === GET_API_VALUE", () => {
    expect(camelToSnake("GetApiValue")).toEqual("GET_API_VALUE");
  });

  it("converts string to snake case respecting word separation, getAPIValue === GET_API_VALUE", () => {
    expect(camelToSnake("getAPIValue")).toEqual("GET_API_VALUE");
  });

  it("converts string to snake case respecting number separation, getV1Foo === GET_V1_FOO", () => {
    expect(camelToSnake("getV1Foo")).toEqual("GET_V1_FOO");
  });

  describe("getFieldJsonName", () => {
    it("keeps snake case when jsonName is probably not set", () => {
      expect(getFieldJsonName({ name: "foo_bar", jsonName: "fooBar" }, { snakeToCamel: [], useJsonName: false })).toBe(
        "foo_bar",
      );
    });

    it("uses jsonName when it is set", () => {
      expect(getFieldJsonName({ name: "foo_bar", jsonName: "foo" }, { snakeToCamel: [], useJsonName: false })).toBe(
        "foo",
      );
    });

    it('uses jsonName when "useJsonName" is explicitly set', () => {
      expect(getFieldJsonName({ name: "foo_bar", jsonName: "foo" }, { snakeToCamel: [], useJsonName: true })).toBe(
        "foo",
      );
    });
  });

  describe("getFieldName", () => {
    it("keeps snake case when snakeToCamel and useJsonName are off", () => {
      expect(
        getFieldName({ name: "null_value", jsonName: "nullValue" }, { snakeToCamel: [], useJsonName: false }),
      ).toBe("null_value");
    });

    it('camelCases keys when "snakeToCamel" includes keys', () => {
      expect(
        getFieldName({ name: "null_value", jsonName: "nullValue" }, { snakeToCamel: ["keys"], useJsonName: false }),
      ).toBe("nullValue");
    });

    it('uses jsonName when "useJsonName" is set, even if snakeToCamel is off', () => {
      expect(getFieldName({ name: "null_value", jsonName: "nullValue" }, { snakeToCamel: [], useJsonName: true })).toBe(
        "nullValue",
      );
    });

    it("preserves underscores before numeric segments when nestJs is enabled", () => {
      expect(
        getFieldName(
          { name: "message_test_30_100", jsonName: "messageTest30100" },
          optionsFromParameter("nestJs=true"),
        ),
      ).toBe("messageTest_30_100");
    });

    it('prefers jsonName when "useJsonName" is set even with nestJs=true', () => {
      expect(
        getFieldName(
          { name: "message_test_30_100", jsonName: "messageTest30100" },
          optionsFromParameter("nestJs=true,useJsonName=true"),
        ),
      ).toBe("messageTest30100");
    });
  });
});
