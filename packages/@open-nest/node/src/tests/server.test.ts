import "reflect-metadata";

import { afterAll, describe, expect, test } from "bun:test";
import { Controller, Get, Module, Post, Req } from "@nestjs/common";

import { createNodeServer } from "@/index";

@Controller()
class ProbeController {
  @Get()
  ip(@Req() req: { ip: string }) {
    return { ip: req.ip };
  }

  @Post("body")
  body() {
    return { ok: true };
  }
}

@Module({ controllers: [ProbeController] })
class ProbeModule {}

describe("createNodeServer", () => {
  const server = createNodeServer({
    module: ProbeModule,
    port: 0,
    idleTimeout: 0,
    maxRequestBodySize: 1024,
    opts: { logger: false },
  });

  afterAll(async () => {
    await (await server).close();
  });

  test("req.ip is the socket address", async () => {
    const { port } = await server;
    const res = await fetch(`http://127.0.0.1:${port}/`);
    const body = (await res.json()) as { ip: string };

    expect(body.ip).toMatch(/127\.0\.0\.1|::1/);
  });

  test("a body over maxRequestBodySize is rejected", async () => {
    const { port } = await server;
    const res = await fetch(`http://127.0.0.1:${port}/body`, {
      method: "POST",
      body: "x".repeat(2048),
    });

    expect(res.status).toBe(413);
  });
});
