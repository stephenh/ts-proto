import { BinaryWriter } from '@bufbuild/protobuf/wire';
import { Simple, SimpleWithMap } from './simple';

describe('simple', () => {
  it('generates types correctly', () => {
    const decodedUndefined = Simple.decode(Simple.encode(Simple.fromPartial({})).finish());

    expect(Object.keys(decodedUndefined).includes('age')).toBeFalsy();
    expect(decodedUndefined.hasOwnProperty('age')).toBeFalsy();

    const decodedWithZero = Simple.decode(Simple.encode(Simple.fromPartial({
      age: 0
    })).finish());

    expect(Object.keys(decodedWithZero).includes('age')).toBeFalsy();
    expect(decodedWithZero.hasOwnProperty('age')).toBeFalsy();

    const decodedWithOne = Simple.decode(Simple.encode(Simple.fromPartial({
      age: 1
    })).finish());

    expect(Object.keys(decodedWithOne).includes('age')).toBeTruthy();
    expect(decodedWithOne.hasOwnProperty('age')).toBeTruthy();
  });

  it('sets decoded repeated fields on the message', () => {
    const bytes = Simple.encode(
      Simple.fromPartial({ grandChildren: [{ name: 'child' }], coins: [1, 2], snacks: ['a', 'b'] }),
    ).finish();
    const decoded = Simple.decode(bytes);

    expect(Object.keys(decoded)).toEqual(['grandChildren', 'coins', 'snacks']);
    expect(JSON.stringify(decoded)).toEqual('{"grandChildren":[{"name":"child"}],"coins":[1,2],"snacks":["a","b"]}');
    expect({ ...decoded }).toMatchObject({ coins: [1, 2], snacks: ['a', 'b'] });
  });

  it('sets decoded repeated fields on the message when they are not packed', () => {
    const bytes = new BinaryWriter().uint32(48).int32(1).uint32(48).int32(2).finish();

    expect(JSON.stringify(Simple.decode(bytes))).toEqual('{"coins":[1,2]}');
  });

  it('sets decoded map fields on the message', () => {
    const bytes = SimpleWithMap.encode(
      SimpleWithMap.fromPartial({ entitiesById: { 1: { id: 1 } }, nameLookup: { a: 'b', c: 'd' }, intLookup: { 1: 2 } }),
    ).finish();
    const decoded = SimpleWithMap.decode(bytes);

    expect(Object.keys(decoded)).toEqual(['entitiesById', 'nameLookup', 'intLookup']);
    expect(JSON.stringify(decoded)).toEqual(
      '{"entitiesById":{"1":{"id":1}},"nameLookup":{"a":"b","c":"d"},"intLookup":{"1":2}}',
    );
  });

  it('leaves repeated and map fields that were not decoded on the prototype', () => {
    Simple.decode(Simple.encode(Simple.fromPartial({ coins: [1] })).finish());
    const simple = Simple.decode(new Uint8Array());
    expect(simple.hasOwnProperty('coins')).toBeFalsy();
    expect(simple.coins).toEqual([]);

    SimpleWithMap.decode(SimpleWithMap.encode(SimpleWithMap.fromPartial({ nameLookup: { a: 'b' } })).finish());
    const withMap = SimpleWithMap.decode(new Uint8Array());
    expect(withMap.hasOwnProperty('nameLookup')).toBeFalsy();
    expect(withMap.nameLookup).toEqual({});
  });
});
