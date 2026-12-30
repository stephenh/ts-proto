import { OptionalsTest, StateEnum } from './test'
import { ListValue } from './google/protobuf/struct'

describe('useOptionals=all initializeFieldsAsUndefined=false', () => {
  it('writes an empty JSON array when a ListValue omits its values', () => {
    // Given an empty list with no values property
    const list = ListValue.decode(new Uint8Array());
    // When the caller converts the list to JSON
    const json = ListValue.toJSON(list);
    // Then the list still has its array representation
    expect(json).toEqual([]);
  });

  it('has all optional members', () => {
    const test: OptionalsTest = {};
    const data = OptionalsTest.encode(test).finish();
    const test2 = OptionalsTest.decode(data);
    expect(test2).toEqual({});
  });

  it('allows setting all members, too', () => {
    const test: OptionalsTest = {
      id: 1,
      child: {},
      state: StateEnum.ON,
      long: 10,
      truth: true,
      description: "hello world",
      data: new Uint8Array(2).fill(0x32),

      repId: [1, 2],
      repChild: [{}, {}],
      repLong: [11, 12],
      repTruth: [true, false],
      repDescription: ["hello", "world"],
      repData: [new Uint8Array(3).fill(0x33), new Uint8Array(4).fill(0x34), new Uint8Array(5).fill(0x35)],

      optChild: {},
      optId: 2,
      optState: StateEnum.OFF,
      optTruth: true,
      optDescription: "mumble",
      optData: new Uint8Array(6).fill(0x36),

      translations: {
        "hello": "hallo",
        "world": "wereld",
      },
    };
    const data = OptionalsTest.encode(test).finish();
    const test2 = OptionalsTest.decode(data);
    expect(test2).toEqual({
      id: 1,
      child: {},
      state: StateEnum.ON,
      long: 10,
      truth: true,
      description: "hello world",
      data: new Uint8Array(2).fill(0x32),

      repId: [1, 2],
      repChild: [{}, {}],
      repLong: [11, 12],
      repTruth: [true, false],
      repDescription: ["hello", "world"],
      repData: [new Uint8Array(3).fill(0x33), new Uint8Array(4).fill(0x34), new Uint8Array(5).fill(0x35)],

      optChild: {},
      optId: 2,
      optState: StateEnum.OFF,
      optTruth: true,
      optDescription: "mumble",
      optData: new Uint8Array(6).fill(0x36),

      translations: {
        "hello": "hallo",
        "world": "wereld",
      },
    });
  });

  it('keeps the default values of unwrapped types', () => {
    const test: OptionalsTest = {
      struct: { tags: [], nested: { empty: [] } },
      listValue: [],
      boolValue: false,
      repStringValue: ["", "a"],
    };
    const data = OptionalsTest.encode(test).finish();
    const test2 = OptionalsTest.decode(data);
    expect(test2).toEqual(test);
    expect(OptionalsTest.encode(test2).finish()).toEqual(data);
  });
})
