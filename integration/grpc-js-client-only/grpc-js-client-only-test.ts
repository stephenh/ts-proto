import {
  ChannelCredentials,
  Metadata,
  sendUnaryData,
  Server,
  ServerCredentials,
  ServerDuplexStream,
  ServerReadableStream,
  ServerUnaryCall,
  ServerWritableStream,
} from "@grpc/grpc-js";
import { readFileSync } from "fs";
import { join } from "path";
import { Message, TestClient, TestService } from "./test";

describe("outputClientImpl=grpc-js", () => {
  it("generates the grpc-js client and service definition only", () => {
    const source = readFileSync(join(__dirname, "test.ts"), "utf8");
    expect(source).toMatch(/export interface TestClient\b/);
    expect(source).not.toMatch(/\b(TestServer|TestClientImpl|Rpc)\b|export interface Test\b/);
    expect(TestClient.service).toBe(TestService);
    expect(Object.keys(TestService)).toEqual(["unaryCall", "serverStreaming", "clientStreaming", "bidiStreaming"]);
  });

  it("makes all four kinds of RPCs with the generated client", async () => {
    const server = new Server();
    let client: TestClient | undefined;
    try {
      server.addService(TestService, {
        unaryCall(call: ServerUnaryCall<Message, Message>, callback: sendUnaryData<Message>) {
          callback(null, call.request);
        },
        serverStreaming(call: ServerWritableStream<Message, Message>) {
          call.write(call.request);
          call.write({ value: "second" });
          call.end();
        },
        clientStreaming(call: ServerReadableStream<Message, Message>, callback: sendUnaryData<Message>) {
          const values: string[] = [];
          call.on("data", (message: Message) => values.push(message.value));
          call.on("end", () => callback(null, { value: values.join(" ") }));
        },
        bidiStreaming(call: ServerDuplexStream<Message, Message>) {
          call.on("data", (message: Message) => call.write(message));
          call.on("end", () => call.end());
        },
      });
      const port = await new Promise<number>((resolve, reject) => {
        server.bindAsync("127.0.0.1:0", ServerCredentials.createInsecure(), (err, port) => {
          if (err) reject(err);
          else resolve(port);
        });
      });
      const connectedClient = new TestClient(`127.0.0.1:${port}`, ChannelCredentials.createInsecure());
      client = connectedClient;
      const options = { deadline: Date.now() + 3000 };
      const first = { value: "first" };
      const second = { value: "second" };

      const unary = await new Promise<Message>((resolve, reject) => {
        connectedClient.unaryCall(first, new Metadata(), options, (err, response) => {
          if (err) reject(err);
          else resolve(response);
        });
      });
      expect(unary).toEqual(first);

      const serverResponses: Message[] = [];
      for await (const response of connectedClient.serverStreaming(first, options)) {
        serverResponses.push(response);
      }
      expect(serverResponses).toEqual([first, second]);

      const clientResponse = await new Promise<Message>((resolve, reject) => {
        const call = connectedClient.clientStreaming(options, (err, response) => {
          if (err) reject(err);
          else resolve(response);
        });
        call.write(first);
        call.end(second);
      });
      expect(clientResponse).toEqual({ value: "first second" });

      const duplex = connectedClient.bidiStreaming(options);
      duplex.write(first);
      duplex.end(second);
      const bidiResponses: Message[] = [];
      for await (const response of duplex) {
        bidiResponses.push(response);
      }
      expect(bidiResponses).toEqual([first, second]);
    } finally {
      client?.close();
      server.forceShutdown();
    }
  });
});
