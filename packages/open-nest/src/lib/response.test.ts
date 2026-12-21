import { describe, expect, test } from "bun:test";

import { FetchSocket } from "@/lib/request";
import { FetchResponse } from "@/lib/response";

function response(): FetchResponse {
  return new FetchResponse(new FetchSocket());
}

describe("FetchResponse", () => {
  test("an empty end after headers are sent finishes the body", async () => {
    const res = response();

    res.writeHead(204);
    res.end();

    const http = await res.ready();

    expect(http.status).toBe(204);
    expect(await http.text()).toBe("");
  });

  test("write and end after destroy do not throw", () => {
    const res = response();

    res.writeHead(200);
    res.destroy();

    expect(() => res.write("x")).not.toThrow();
    expect(() => res.end("x")).not.toThrow();
  });

  test("HEAD sends headers and an empty body", async () => {
    const res = response();

    res.method = "HEAD";
    res.end("secret");

    const http = await res.ready();

    expect(await http.text()).toBe("");
    expect(http.headers.get("content-length")).toBe("6");
  });

  test("json replaces an existing content-type", async () => {
    const res = response();

    res.setHeader("content-type", "application/pdf");
    res.json({ a: 1 });

    const http = await res.ready();

    expect(http.headers.get("content-type")).toBe(
      "application/json; charset=utf-8",
    );
    expect(await http.json()).toEqual({ a: 1 });
  });

  test("set-cookie calls stay separate", async () => {
    const res = response();

    res.setHeader("set-cookie", "a=1");
    res.setHeader("set-cookie", "b=2");
    res.end();

    const http = await res.ready();

    expect(res.getHeader("set-cookie")).toEqual(["a=1", "b=2"]);
    expect(http.headers.getSetCookie()).toEqual(["a=1", "b=2"]);
  });
});
