import { NestFactory } from "@nestjs/core";
import { MicroserviceOptions, Transport } from "@nestjs/microservices";
import { EVENT_PACKAGE_DEFINITION, EVENT_PACKAGE_NAME } from "../event";
import { AppModule } from "./app.module";

export async function createApp(url: string) {
  return NestFactory.createMicroservice<MicroserviceOptions>(AppModule, {
    transport: Transport.GRPC,
    options: {
      url,
      package: EVENT_PACKAGE_NAME,
      packageDefinition: EVENT_PACKAGE_DEFINITION,
    },
  });
}
