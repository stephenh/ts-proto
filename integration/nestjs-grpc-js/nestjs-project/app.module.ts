import { Module } from "@nestjs/common";
import { EventController, PingController } from "./event.controller";

@Module({
  controllers: [EventController, PingController],
})
export class AppModule {}
