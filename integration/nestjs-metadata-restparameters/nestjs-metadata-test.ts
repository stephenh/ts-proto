import { of } from 'rxjs';
import { HeroServiceClient } from './hero';
import { SampleService } from './sample-service';

describe('nestjs-restparameters-test', () => {
  it('compiles', () => {
    const service = new SampleService();
    expect(service).not.toBeUndefined();
  });

  it('does not need metadata to call the client', () => {
    const client: HeroServiceClient = {
      findOneHero: jest.fn(() => of({ id: 1, name: 'test' })),
      findOneVillain: jest.fn(() => of({ id: 1, name: 'test' })),
      findManyVillain: jest.fn(() => of({ id: 1, name: 'test' })),
    };
    client.findOneHero({ id: 1 });
    expect(client.findOneHero).toHaveBeenCalledWith({ id: 1 });
  });
});
