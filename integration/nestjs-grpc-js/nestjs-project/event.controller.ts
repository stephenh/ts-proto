import { Controller } from "@nestjs/common";
import { from, map, Observable, reduce } from "rxjs";
import {
  Event,
  EventServiceController,
  EventServiceControllerMethods,
  PingServiceController,
  PingServiceControllerMethods,
} from "../event";

@Controller()
@EventServiceControllerMethods()
export class EventController implements EventServiceController {
  readonly received: Event[] = [];

  echo(request: Event): Event {
    this.received.push(request);
    return request;
  }

  replay(request: Event): Observable<Event> {
    this.received.push(request);
    const counts = Array.from({ length: request.count ?? 0 }, (_, i) => i + 1);
    return from(counts).pipe(map((count) => ({ ...request, count })));
  }

  collect(request: Observable<Event>): Observable<Event> {
    return request.pipe(
      reduce(
        (acc, event) => {
          this.received.push(event);
          return {
            time: event.time,
            data: { ...acc.data, ...event.data },
            label: [acc.label, event.label].filter((label) => label !== undefined).join(",") || undefined,
            count: (acc.count ?? 0) + (event.count ?? 0),
          };
        },
        { time: undefined, data: {}, label: undefined, count: undefined } as Event,
      ),
    );
  }

  chat(request: Observable<Event>): Observable<Event> {
    return request.pipe(
      map((event) => {
        this.received.push(event);
        return { ...event, count: (event.count ?? 0) + 1 };
      }),
    );
  }
}

@Controller()
@PingServiceControllerMethods()
export class PingController implements PingServiceController {
  ping(request: Event): Event {
    return { ...request, label: "pong" };
  }

  pingStruct(request: { [key: string]: any }): { [key: string]: any } {
    return { ...request, label: "pong" };
  }
}
