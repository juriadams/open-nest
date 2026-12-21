import "reflect-metadata";

import { afterAll, describe, expect, test } from "bun:test";
import {
  Controller,
  Get,
  Module,
  Post,
  Req,
  StreamableFile,
} from "@nestjs/common";

import {
  createWorkerFetcher,
  workerContext,
  type WorkerExecutionContext,
  type WorkerFetcher,
} from "@/index";

interface Env {
  name: string;
}

@Controller()
class TestController {
  @Get()
  home() {
    const { env, ctx } = workerContext<Env>();

    ctx.waitUntil(Promise.resolve(env.name));

    return { name: env.name };
  }

  @Get("ip")
  ip(@Req() req: { ip: string }) {
    return { ip: req.ip };
  }

  @Post("body")
  body() {
    return { ok: true };
  }

  @Get("objects/:key/contents")
  object() {
    const body = Buffer.from("pdf-bytes");

    return new StreamableFile(body, {
      type: "application/pdf",
      disposition: 'inline; filename="report.pdf"',
      length: body.length,
    });
  }
}

@Module({ controllers: [TestController] })
class TestAppModule {}

function context(): WorkerExecutionContext & { waited: Promise<unknown>[] } {
  const waited: Promise<unknown>[] = [];

  return {
    waited,
    waitUntil(promise) {
      waited.push(promise);
    },
    passThroughOnException() {},
  };
}

describe("workers", () => {
  const fetcher: WorkerFetcher<Env> = createWorkerFetcher({
    module: TestAppModule,
    opts: { logger: false },
    maxRequestBodySize: 1024,
  });

  afterAll(async () => {
    await fetcher.close();
  });

  test("bindings and the execution context are available during the request", async () => {
    const ctx = context();
    const response = await fetcher(
      new Request("http://localhost/"),
      { name: "open-nest" },
      ctx,
    );

    expect(await response.json()).toEqual({ name: "open-nest" });
    expect(await Promise.all(ctx.waited)).toEqual(["open-nest"]);

    const next = context();
    const again = await fetcher(
      new Request("http://localhost/"),
      { name: "other" },
      next,
    );

    expect(await again.json()).toEqual({ name: "other" });
    expect(await Promise.all(next.waited)).toEqual(["other"]);
  });

  test("reading the context outside a request throws", () => {
    expect(() => workerContext()).toThrow("Called outside a worker request.");
  });

  test("req.ip comes from cf-connecting-ip", async () => {
    const res = await fetcher(
      new Request("http://localhost/ip", {
        headers: { "cf-connecting-ip": "203.0.113.8" },
      }),
      { name: "open-nest" },
      context(),
    );
    const body = (await res.json()) as { ip: string };

    expect(body.ip).toBe("203.0.113.8");
  });

  test("a body over maxRequestBodySize is rejected", async () => {
    const body = "x".repeat(2048);
    const res = await fetcher(
      new Request("http://localhost/body", {
        method: "POST",
        headers: { "content-length": String(body.length) },
        body,
      }),
      { name: "open-nest" },
      context(),
    );

    expect(res.status).toBe(413);
  });

  test("StreamableFile sends the body, type, and filename", async () => {
    const res = await fetcher(
      new Request("http://localhost/objects/report.pdf/contents"),
      { name: "open-nest" },
      context(),
    );
    const slash = await fetcher(
      new Request("http://localhost/objects/a/b/contents"),
      { name: "open-nest" },
      context(),
    );

    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toBe(
      'inline; filename="report.pdf"',
    );
    expect(await res.text()).toBe("pdf-bytes");
    expect(slash.status).toBe(404);
  });
});
