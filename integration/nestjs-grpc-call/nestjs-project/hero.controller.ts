import type {
  Metadata,
  ServerDuplexStream,
  ServerReadableStream,
  ServerUnaryCall,
  ServerWritableStream,
} from "@grpc/grpc-js";
import { Controller } from "@nestjs/common";
import { last, map, Observable, of } from "rxjs";
import { HeroServiceController, HeroServiceControllerMethods, Villain, VillainById } from "../hero";

// Names the villain after the `name` metadata and the path of the call, so the test can check that
// NestJS passes the metadata and the grpc-js call that `HeroServiceController` declares.
function villain(id: number, metadata: Metadata, call: { getPath(): string }): Villain {
  const [name = "Nobody"] = metadata.get("name");
  return { id, name: `${name} via ${call.getPath()}` };
}

@Controller("hero")
@HeroServiceControllerMethods()
export class HeroController implements HeroServiceController {
  async findOneVillain(
    request: VillainById,
    metadata: Metadata,
    call: ServerUnaryCall<VillainById, Villain>,
  ): Promise<Villain> {
    return villain(call.request.id, metadata, call);
  }

  findManyVillainStreamOut(
    request: VillainById,
    metadata: Metadata,
    call: ServerWritableStream<VillainById, Villain>,
  ): Observable<Villain> {
    return of(villain(call.request.id, metadata, call));
  }

  findManyVillainStreamIn(
    request: Observable<VillainById>,
    metadata: Metadata,
    call: ServerReadableStream<VillainById, Villain>,
  ): Observable<Villain> {
    return request.pipe(
      last(),
      map(({ id }) => villain(id, metadata, call)),
    );
  }

  findManyVillain(
    request: Observable<VillainById>,
    metadata: Metadata,
    call: ServerDuplexStream<VillainById, Villain>,
  ): Observable<Villain> {
    return request.pipe(map(({ id }) => villain(id, metadata, call)));
  }
}
