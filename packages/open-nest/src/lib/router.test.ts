import { describe, expect, test } from "bun:test";

import { createRequest, FetchSocket } from "@/lib/request";
import { FetchResponse } from "@/lib/response";
import { compile, Router } from "@/lib/router";

describe("compile", () => {
  test("decodes captured params", () => {
    const match = compile("/files/:name", "exact");

    expect(match("/files/a%20b.pdf")).toEqual({ name: "a b.pdf" });
    expect(match("/files/%")).toBeNull();
  });

  test("optional groups match with and without the param", () => {
    const orders = compile("/shop/ordersFile{/:shopId}", "exact");
    const prices = compile(
      "/together/price-models{/:tenantRegistrationCode}",
      "exact",
    );

    expect(orders("/shop/ordersFile")).toEqual({});
    expect(orders("/shop/ordersFile/5")).toEqual({ shopId: "5" });
    expect(prices("/together/price-models")).toEqual({});
    expect(prices("/together/price-models/acme")).toEqual({
      tenantRegistrationCode: "acme",
    });
  });

  test("paths match regardless of case", () => {
    const match = compile("/followUp", "exact");

    expect(match("/FollowUp")).toEqual({});
    expect(match("/followup")).toEqual({});
  });
});

describe("Router", () => {
  test("HEAD runs the GET handler and POST does not", async () => {
    const router = new Router();
    let seen = "";

    router.get("/health", (req, res) => {
      seen = req.method;
      res.end("ok");
    });

    const head = createRequest(
      new Request("http://localhost/health", { method: "HEAD" }),
      new FetchSocket(),
    );
    const headRes = new FetchResponse(head.socket);

    headRes.method = head.method;
    router.handle(head, headRes);

    const headHttp = await headRes.ready();

    expect(seen).toBe("HEAD");
    expect(headHttp.status).toBe(200);
    expect(await headHttp.text()).toBe("");

    seen = "";

    const post = createRequest(
      new Request("http://localhost/health", { method: "POST" }),
      new FetchSocket(),
    );
    const postRes = new FetchResponse(post.socket);

    router.handle(post, postRes);

    const postHttp = await postRes.ready();

    expect(seen).toBe("");
    expect(postHttp.status).toBe(404);
  });
});
