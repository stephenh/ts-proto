import {
  BatchMapQueryRequest,
  BatchMapQueryResponse,
  BatchQueryRequest,
  BatchQueryResponse,
  Entity,
  EntityServiceClientImpl,
} from './batching';

/** A sample application context. */
class Context {
  private dataLoaders = new Map<string, any>();

  getDataLoader<T>(id: string, cstr: () => T): T {
    if (!this.dataLoaders.has(id)) {
      this.dataLoaders.set(id, cstr());
    }
    return this.dataLoaders.get(id);
  }
}

/** A pretend RPC impl that we replace with mocks. */
class Rpc<Context> {
  request(ctx: Context, service: string, method: string, data: Uint8Array): Promise<Uint8Array> {
    throw new Error('asdf');
  }
}

describe('batching with useJsonName', () => {
  it('batches array calls', async () => {
    const rpc = new Rpc();
    const service = new EntityServiceClientImpl<Context>(rpc);
    const request = (rpc.request = jest.fn((_ctx: unknown, _service: string, _method: string, data: Uint8Array) => {
      const ids = BatchQueryRequest.decode(data)['entity-ids'];
      const entities = ids.map((id) => ({ id, name: `name ${id}` }));
      return Promise.resolve(BatchQueryResponse.encode({ 'found-entities': entities }).finish());
    }));
    const ctx = new Context();
    const entities = await Promise.all([service.GetQuery(ctx, '1'), service.GetQuery(ctx, '2')]);
    expect(entities).toEqual([
      { id: '1', name: 'name 1' },
      { id: '2', name: 'name 2' },
    ]);
    expect(request.mock.calls.length).toBe(1);
  });

  it('batches map calls', async () => {
    const rpc = new Rpc();
    const service = new EntityServiceClientImpl<Context>(rpc);
    const request = (rpc.request = jest.fn((_ctx: unknown, _service: string, _method: string, data: Uint8Array) => {
      const entities: { [key: string]: Entity } = {};
      for (const id of BatchMapQueryRequest.decode(data)['entity-ids']) {
        entities[id] = { id, name: `name ${id}` };
      }
      return Promise.resolve(BatchMapQueryResponse.encode({ 'entities-by-id': entities }).finish());
    }));
    const ctx = new Context();
    const entities = await Promise.all([service.GetMapQuery(ctx, '1'), service.GetMapQuery(ctx, '2')]);
    expect(entities).toEqual([
      { id: '1', name: 'name 1' },
      { id: '2', name: 'name 2' },
    ]);
    expect(request.mock.calls.length).toBe(1);
  });
});
