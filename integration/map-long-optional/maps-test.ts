import Long = require('long');
import { MapBigInt } from './test'

describe('maps-test', () => {
  it('works with bigints', () => {
    const test = MapBigInt.fromJSON({
      map: {
        1: 2,
        3: 4
      }
    });

    expect(test).toEqual({
      map: new Map([
        [new Long(1, 0, true), new Long(2, 0, false)],
        [new Long(3, 0, true), new Long(4, 0, false)]
      ])
    });

    const data = MapBigInt.encode(test).finish();
    const result = MapBigInt.decode(data);

    expect(result).toEqual({
      map: new Map([
        [new Long(1, 0, true), new Long(2, 0, false)],
        [new Long(3, 0, true), new Long(4, 0, false)]
      ])
    });
  });

  it('writes 64-bit keys as decimal strings in toJSON', () => {
    // JSON object keys are strings, so 64-bit keys need their exact decimal form;
    // converting them to a JS number throws above Number.MAX_SAFE_INTEGER.
    const test: MapBigInt = {
      map: new Map([
        [Long.fromString('18446744073709551615', true), Long.fromNumber(5)],
        [Long.fromNumber(1, true), Long.fromNumber(2)]
      ])
    };

    expect(MapBigInt.toJSON(test)).toEqual({
      map: { '18446744073709551615': '5', '1': '2' }
    });
  });

  it('reads fixed64 keys above the int64 range in fromJSON', () => {
    const json = { map: { '18446744073709551615': '5' } };
    const test = MapBigInt.fromJSON(json);

    expect([...test.map!.keys()]).toEqual([Long.fromString('18446744073709551615', true)]);
    expect(MapBigInt.toJSON(test)).toEqual(json);
  });

  it('keeps the last value when the same fixed64 key appears twice on the wire', () => {
    const key = Long.fromString('18446744073709551615', true);
    const first = MapBigInt.encode(MapBigInt.fromPartial({ map: new Map([[key, Long.fromNumber(10)]]) })).finish();
    const second = MapBigInt.encode(MapBigInt.fromPartial({ map: new Map([[key, Long.fromNumber(20)]]) })).finish();
    const decoded = MapBigInt.decode(new Uint8Array([...first, ...second]));

    expect(decoded.map?.size).toBe(1);
    expect([...decoded.map!.entries()].map(([k, v]) => [k.toString(), v.toString()])).toEqual([
      ['18446744073709551615', '20'],
    ]);
    expect(MapBigInt.encode(decoded).finish().length).toBe(second.length);
  });
})
