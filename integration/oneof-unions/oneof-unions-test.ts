import { BinaryWriter } from "@bufbuild/protobuf/wire";
import { PleaseChoose } from './oneof';
import * as pbjs from "./pbjs";
import pbjsValue = pbjs.google.protobuf.Value;
import { Value } from "./google/protobuf/struct";

describe('oneof=unions', () => {
  it('generates types correctly', () => {
    const alice: PleaseChoose = {
      name: 'Alice',
      age: 42,
      signature: new Uint8Array([0xab, 0xcd]),
      value: 'Alice',
      choice: undefined,
      eitherOr: undefined
    };
    const bob: PleaseChoose = {
      name: 'Bob',
      age: 42,
      choice: { $case: 'aNumber', aNumber: 132 },
      signature: new Uint8Array([0xab, 0xcd]),
      value: 'Bob',
      eitherOr: undefined
    };
    const charlie: PleaseChoose = {
      name: 'Charlie',
      age: 42,
      choice: { $case: 'aMessage', aMessage: { name: 'charlie' } },
      signature: new Uint8Array([0xab, 0xcd]),
      value: 'Charlie',
      eitherOr: undefined
    };
  });

  it('decode', () => {
    let encoded = pbjs.oneof.PleaseChoose.encode(
      new pbjs.oneof.PleaseChoose({
        name: 'Debbie',
        aBool: true,
        age: 37,
        or: 'perhaps not',
        value: new pbjsValue({ stringValue: 'Debbie' })
      })).finish();
    let decoded = PleaseChoose.decode(encoded);
    expect(decoded).toEqual({
      name: 'Debbie',
      age: 37,
      choice: { $case: 'aBool', aBool: true },
      eitherOr: { $case: 'or', or: 'perhaps not' },
      signature: new Uint8Array(0),
      value: 'Debbie'
    });
  });

  it('encode', () => {
    let encoded = PleaseChoose.encode({
      name: 'Debbie',
      age: 37,
      choice: { $case: 'aBool', aBool: true },
      eitherOr: { $case: 'or', or: 'perhaps not' },
      signature: new Uint8Array([0xab, 0xcd]),
      value: 'Debbie'
    }).finish();
    let decoded = pbjs.oneof.PleaseChoose.decode(encoded);
    expect(decoded).toEqual({
      name: 'Debbie',
      aBool: true,
      age: 37,
      or: 'perhaps not',
      signature: new Uint8Array([0xab, 0xcd]),
      value: new pbjsValue({ stringValue: 'Debbie' })
    });
  });

  it('fromPartial', () => {
    let empty = PleaseChoose.fromPartial({});
    expect(empty).toEqual({
      name: '',
      age: 0,
      signature: new Uint8Array(0),
    });

    let partial = PleaseChoose.fromPartial({
      name: 'Debbie',
      age: 37,
      choice: { $case: 'aBool', aBool: true },
      eitherOr: { $case: 'or', or: 'perhaps not' },
      signature: new Uint8Array([0xab, 0xcd]),
    });
    expect(partial).toEqual({
      name: 'Debbie',
      age: 37,
      choice: { $case: 'aBool', aBool: true },
      eitherOr: { $case: 'or', or: 'perhaps not' },
      signature: new Uint8Array([0xab, 0xcd]),
    });
  });

  it('fromPartial rejects unknown properties inside a oneof', () => {
    // Not fresh literals, so only the `Exact` type can reject the extra keys.
    const extraInMessage = { $case: 'aMessage' as const, aMessage: { name: 'a', nope: 1 } };
    const mixedCases = { $case: 'aBool' as const, aBool: true, aString: 'b' };
    // @ts-expect-error unknown property inside the oneof message
    PleaseChoose.fromPartial({ choice: extraInMessage });
    // @ts-expect-error property that belongs to another case of the oneof
    PleaseChoose.fromPartial({ choice: mixedCases });

    const ok = PleaseChoose.fromPartial({
      choice: { $case: 'aMessage', aMessage: { name: 'a' } },
      eitherOr: { $case: 'thirdOption', thirdOption: 'c' },
    });
    expect(ok.choice).toEqual({ $case: 'aMessage', aMessage: { name: 'a' } });
    expect(ok.eitherOr).toEqual({ $case: 'thirdOption', thirdOption: 'c' });
  });

  it('toJSON', () => {
    let debbie: PleaseChoose = {
      name: 'Debbie',
      age: 37,
      choice: { $case: 'aBool', aBool: true },
      eitherOr: { $case: 'or', or: 'perhaps not' },
      signature: new Uint8Array([0xab, 0xcd]),
      value: undefined
    };
    let pbjsJson = pbjs.oneof.PleaseChoose.decode(PleaseChoose.encode(debbie).finish()).toJSON();
    let json = PleaseChoose.toJSON(debbie);
    expect(json).toEqual(pbjsJson);
  });

  it('fromJSON', () => {
    let empty = PleaseChoose.fromJSON({});
    expect(empty).toEqual({ age: 0, name: '', signature: new Uint8Array(0) });

    let debbie: PleaseChoose = {
      name: 'Debbie',
      age: 37,
      choice: { $case: 'aBool', aBool: true },
      eitherOr: { $case: 'or', or: 'perhaps not' },
      signature: new Uint8Array([0xab, 0xcd]),
      value: 'Debbie'
    };
    let pbjsJson = pbjs.oneof.PleaseChoose.decode(PleaseChoose.encode(debbie).finish()).toJSON();

    // workaround because protobuf.js does not unwrap Value when decoding
    pbjsJson.value = pbjsJson.value.stringValue

    let fromJson = PleaseChoose.fromJSON(pbjsJson);
    expect(fromJson).toEqual(debbie);
  });

  it('roundtrip', () => {
    let obj: PleaseChoose = {
      name: 'Debbie',
      age: 37,
      choice: { $case: 'aNumber', aNumber: 42 },
      signature: new Uint8Array([0xab, 0xcd]),
      value: 'Debbie',
      eitherOr: undefined
    };
    let encoded = PleaseChoose.encode(obj).finish();
    let decoded = PleaseChoose.decode(encoded);
    expect(decoded).toEqual(obj);
  });

  it('merges consecutive oneof message occurrences but discards when switching members', () => {
    const subMsgBytes = new BinaryWriter().uint32((1 << 3) | 2).string('hello').finish();

    // Consecutive occurrences of the same oneof message member merge
    const w1 = new BinaryWriter();
    w1.uint32((4 << 3) | 2).bytes(subMsgBytes);
    w1.uint32((4 << 3) | 2).bytes(new Uint8Array(0));
    expect(PleaseChoose.decode(w1.finish()).choice).toEqual({
      $case: 'aMessage',
      aMessage: { name: 'hello' },
    });

    // Switching to another member discards the previous message
    const w2 = new BinaryWriter();
    w2.uint32((4 << 3) | 2).bytes(subMsgBytes);
    w2.uint32((2 << 3) | 1).double(42);
    w2.uint32((4 << 3) | 2).bytes(new Uint8Array(0));
    expect(PleaseChoose.decode(w2.finish()).choice).toEqual({
      $case: 'aMessage',
      aMessage: { name: '' },
    });
  });
});
