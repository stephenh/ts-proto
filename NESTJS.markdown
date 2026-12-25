# NestJS

With the use of NestJS it's easy to implement an GRPC Microservice ([example](https://docs.nestjs.com/microservices/grpc)). But as you can see you have a lot of boilerplating to define your GRPC interfaces correctly. This approach works fine but is a bit tricky, because it doesn't support type checks. If you change your proto file you also need to update your interface.

By using `ts-proto` you have strong type checks and compiler errors!

To generate `.ts` files for your `.proto` files you can use the `--ts_proto_opt=nestJs=true` option.

### Naming convention

For each service in your `.proto` file we generate two TypeScript interfaces: one to implement in your NestJS _controller_, and another one for the _client_ code.

If a project only needs one side of the service, use `nestJs=client` or `nestJs=server` to generate only the client or the controller output (see [supported options](#supported-options) below).

The name of the controller interface is based on the name of the service inside the `.proto`.

If we have to following `.proto` file:

```protobuf
syntax = "proto3";

package hero;

service HeroService {
    rpc FindOneHero (HeroById) returns (Hero) {}
    rpc FindOneVillain (VillainById) returns (Villain) {}
    rpc FindManyVillain (stream VillainById) returns (stream Villain) {}
}
```

The controller interface name would be `HeroServiceController`.
The client interface name would be `HeroServiceClient`.

### implementation

To implement the TypeScript file in your NestJS project you need to implement the **controller** interface in your controller. We also generate a class decorator factory for you controller (for example: `@HeroServiceControllerMethods()`), when you apply this to your controller we add all the method decorators you normally should do, but doing it this way is safer.

By default the generated decorator registers the handlers with the bare service name (for example `@GrpcMethod('HeroService', 'findOneHero')`). With `--ts_proto_opt=useNestjsFqnServiceName=true` it uses the fully qualified name instead (for example `@GrpcMethod('hero.HeroService', 'findOneHero')`), see [supported options](#supported-options) below.

For the client we simply pass the **client** interface to the `client.getService<?>()` method (see [below](#client)).

> **Note:** Based on the `.proto` we'll generate a `const` (for example: `HERO_PACKAGE_NAME` and `HERO_SERVICE_NAME`), this way your code will break if you change your package or service name later. It's safer to have compiler errors than runtime errors!

##### Controller

```typescript
// ...
import { HeroById, Hero, HeroServiceController, VillainById, Villain, HeroServiceControllerMethods } from '../hero';
import { Ctx, Payload } from '@nestjs/microservices';

@Controller('hero')
// Generated decorator that applies all the @GrpcMethod and @GrpcStreamMethod to the right methods
@HeroServiceControllerMethods()
export class HeroController implements HeroServiceController {
  private readonly heroes: Hero[] = [
    { id: 1, name: 'Stephenh' },
    { id: 2, name: 'Iangregsondev' },
  ];

  private readonly villains: Villain[] = [
    { id: 1, name: 'John' },
    { id: 2, name: 'Doe' },
  ];

  async findOneHero(data: HeroById): Promise<Hero> {
    return this.heroes.find(({ id }) => id === data.id)!;
  }

  async findOneVillain(
    @Payload() data: VillainById,
    @Ctx() metadata: Metadata,
  ): Promise<Villain> {
    return this.villains.find(({ id }) => id === data.id)!;
  }

  findManyVillain(request: Observable<VillainById>): Observable<Villain> {
    const hero$ = new Subject<Villain>();

    const onNext = (villainById: VillainById) => {
      const item = this.villains.find(({ id }) => id === villainById.id);
      hero$.next(item);
    };
    const onComplete = () => hero$.complete();
    request.subscribe(onNext, null, onComplete);

    return hero$.asObservable();
  }
}
```

##### Client

```typescript
// ...
import { HeroById, Hero, HeroServiceController, HeroesServiceClient, HERO_SERVICE_NAME, HERO_PACKAGE_NAME } from '../hero';

@Injectable()
export class AppService implements OnModuleInit {
  private heroesService: HeroesServiceClient;

  constructor(@Inject(HERO_PACKAGE_NAME) private client: ClientGrpc) {}

  onModuleInit(): void {
    this.heroesService = this.client.getService<HeroesServiceClient>(HERO_SERVICE_NAME);
  }

  getHero(): Observable<Hero> {
    return this.heroesService.findOne({ id: 1 });
  }
}
```

### Using ts-proto's encode/decode (recommended)

With the setup above, NestJS loads the `.proto` files at runtime with `@grpc/proto-loader`, and protobufjs encodes and decodes every message. The generated types then have to match protobufjs's output, which is why `nestJs=true` defaults to `useDate=timestamp`, and why `Struct` (as a field, or directly as a method's request or response) and `Timestamp` fields need the generated `protobufjs` `wrappers` registration.

A method that takes or returns `google.protobuf.Struct` directly is typed as a plain `{ [key: string]: any }` object. The conversion is automatic, so pass and return plain objects. A `Struct` message, i.e. `{ fields: ... }` or the result of `Struct.wrap(...)`, would be wrapped a second time.

With this setup, the `Struct` conversion (for fields and for methods) doesn't work with `useMapType=true` or `snakeToCamel=false`, because the generated wrapper then doesn't match protobufjs's built-in `Struct`: values are lost or decoding throws. Use the `packageDefinition` setup below with those options.

NestJS can use ts-proto's own `encode`/`decode` methods instead. Also generate the `@grpc/grpc-js` service definitions:

```
--ts_proto_opt=nestJs=true,outputServices=grpc-js,useDate=true
```

There's no separate flag for this setup. With `nestJs=true` and `outputServices=grpc-js`, every file with services also exports a `FOO_PACKAGE_DEFINITION` const (for example `HERO_PACKAGE_DEFINITION`), and you only need to pass it as `packageDefinition` instead of `protoPath`, on both the server and the client:

```typescript
import { HERO_PACKAGE_DEFINITION, HERO_PACKAGE_NAME } from '../hero';

const app = await NestFactory.createMicroservice<MicroserviceOptions>(AppModule, {
  transport: Transport.GRPC,
  options: {
    url: '0.0.0.0:5000',
    package: HERO_PACKAGE_NAME,
    packageDefinition: HERO_PACKAGE_DEFINITION,
  },
});
```

```typescript
ClientsModule.register([
  {
    name: HERO_PACKAGE_NAME,
    transport: Transport.GRPC,
    options: {
      url: 'localhost:5000',
      package: HERO_PACKAGE_NAME,
      packageDefinition: HERO_PACKAGE_DEFINITION,
    },
  },
]);
```

Controllers and clients then get the same shapes as ts-proto's other outputs: a `Date` for `Timestamp` fields, a plain object for `Struct` (as a field, or directly as a method's request or response), unwrapped wrapper types, and options like `forceLong` or `oneof=unions` apply. NestJS's `loader` options aren't used. `nestJs=true` with `outputServices=grpc-js` also turns on `nestJsStructEncodeWrappers`, which `Struct` needs to be encoded with ts-proto's `encode`.

If a package is split across several files, spread each file's definition into one object.

Some things to keep in mind:

- The definition only contains the services, not the message descriptors, so server reflection (`@grpc/reflection`) and other tools that need proto-loader's file descriptors don't work with it. Keep using `protoPath` if you need them.
- `outputServices=grpc-js` unwraps a wrapper type such as `google.protobuf.StringValue` that is used directly as a method's request or response, but the NestJS interfaces still type it as the wrapper message. Use a regular message there instead. `google.protobuf.Struct` is the exception: the NestJS interfaces type it as a plain object too.
- ts-proto's `encode` expects complete messages. With `outputPartialMethods=true` the NestJS interfaces still accept `DeepPartial` messages, but a missing field can make `encode` throw or send a wrong value (a missing `string` is sent as `"undefined"`). Pass complete messages, or wrap partial ones with `Message.fromPartial(...)`.

The `protoPath` setup keeps working, and stays the default.

### Supported options

- With`--ts_proto_opt=addGrpcMetadata=true`, the last argument of service methods will accept the grpc `Metadata` type, which contains additional information with the call (i.e. access tokens/etc.).

  NestJS controller methods then also take the `@grpc/grpc-js` call that NestJS passes after the metadata, i.e. `findOneHero(request: HeroById, metadata?: Metadata, call?: ServerUnaryCall<HeroById, Hero>)`, typed as `ServerUnaryCall`, `ServerWritableStream`, `ServerReadableStream` or `ServerDuplexStream` depending on which side of the method streams. This is useful to e.g. send response metadata with `call.sendMetadata(...)`. With `addNestjsRestParameter=true`, the `...rest` parameter takes the place of `call`.

  (Requires `nestJs=true`.)

- With`--ts_proto_opt=addNestjsRestParameter=true`, the last argument of service methods will be a rest parameter with type any. This way you can use custom decorators you could normally use in nestjs.

  (Requires `nestJs=true`.)

- With `--ts_proto_opt=useNestjsFqnServiceName=true`, the generated `@FooServiceControllerMethods()` decorator will pass the fully qualified service name (i.e. `package.FooService` instead of `FooService`) to the `@GrpcMethod`/`@GrpcStreamMethod` decorators of `@nestjs/microservices`.

  NestJS falls back to resolving a handler by the `package.Service` segment of the gRPC method path, so the handlers are found regardless of which `package` the gRPC server was configured with, and services with the same name in different packages no longer collide. The `FOO_SERVICE_NAME` const is not affected, since `client.getService()` expects the package-relative name.

  (Requires `nestJs=true`.)

- With `--ts_proto_opt=esModuleInterop=true`, generated code that registers a protobufjs wrapper (a `Struct` field or a method that takes or returns `Struct`, or a `Timestamp` field with `useDate=true`) imports `protobufjs` by default. Native ESM needs this, because Node doesn't offer protobufjs's `wrappers` as a named export.

- With `--ts_proto_opt=outputPartialMethods=true`, the client methods will accept `DeepPartial` requests and the controller methods may return `DeepPartial` responses, so fields that are left out don't have to be set to their default values by hand. With the `protoPath` setup, NestJS's `@grpc/proto-loader` leaves any missing fields out of the encoded message, so they're received as their default values. This doesn't apply to the `packageDefinition` setup (see [above](#using-ts-protos-encodedecode-recommended)). This also outputs the `Message.fromPartial` and `Message.create` methods.

  ```typescript
  export interface HeroServiceClient {
    findOneHero(request: DeepPartial<HeroById>): Observable<Hero>;
  }

  export interface HeroServiceController {
    findOneHero(request: HeroById): Promise<DeepPartial<Hero>> | Observable<DeepPartial<Hero>> | DeepPartial<Hero>;
  }
  ```

  (Requires `nestJs=true`.)

- With `--ts_proto_opt=nestJs=true`, the defaults will change to generate [NestJS protobuf](https://docs.nestjs.com/microservices/grpc) friendly types & service interfaces that can be used in both the client-side and server-side of NestJS protobuf implementations.

- With `--ts_proto_opt=nestJs=client` or `--ts_proto_opt=nestJs=server`, only the client-side or server-side service output will be generated, with the same changed defaults as `nestJs=true`.

  With `nestJs=client`, only the `HeroServiceClient` interface is generated, i.e. there is no `HeroServiceController` interface or `@HeroServiceControllerMethods()` decorator, so the output doesn't import `@nestjs/microservices`. With `nestJs=server`, only the controller interface and decorator are generated. The message types and the `HERO_PACKAGE_NAME`/`HERO_SERVICE_NAME` consts are generated in both cases.

  `nestJs=client,nestJs=server` is the same as `nestJs=true`.

- With `--ts_proto_opt=exportCommonSymbols=false`, the plugin will not generate the export with the specified package name.
