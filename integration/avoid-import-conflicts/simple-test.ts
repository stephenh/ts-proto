import { FooClientImpl, FooServiceName, Simple, SimpleEnum as LocalSimpleEnum, SimpleEnums } from './simple';
import * as simple2 from './simple2';
import { SimpleEnum as ImportSimpleEnum } from './simple2';

describe('Simple', () => {
  it('type checking works correctly for interfaces', () => {
    const simple: Simple = {
      name: 'foo',
      otherSimple: {
        name: 'bar',
        age: 1,
      },
    }
  });

  it('type checking works correctly for enums', () => {
    const simpleEnum: SimpleEnums = {
      localEnum: LocalSimpleEnum.LOCAL_BAR,
      importEnum: ImportSimpleEnum.IMPORT_FOO,
    }
  });

  it('uses imported messages that are named like the generated service symbols', async () => {
    const request = jest.fn(async (_service: string, _method: string, _data: Uint8Array) =>
      simple2.FooClientImpl.encode({ name: 'bar' }).finish(),
    );
    const client = new FooClientImpl({ request });
    const response: simple2.FooClientImpl = await client.Get({ name: 'foo' });
    expect(response).toEqual({ name: 'bar' });
    expect(request).toHaveBeenCalledWith(
      FooServiceName,
      'Get',
      simple2.FooServiceName.encode({ name: 'foo' }).finish(),
    );
  });
})
