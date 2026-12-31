import { test } from "node:test";
import assert from "node:assert/strict";
import handler from "../api/data.js";
import { metrics, validateReview, post } from "../public/common.js";
const d = {
  first: "Yes",
  promise: "Yes",
  returning: "No",
  pace: "Same",
  overall: 4,
  watch: "Most of it",
  change: "Examples",
  duration: "5–10 min",
  recommend: 8,
  ...Object.fromEntries(metrics.map((x) => [x, 4])),
};
test("review validation", () => {
  validateReview(d);
  assert.throws(() => validateReview({ ...d, overall: 6 }));
  assert.throws(() => validateReview({ ...d, Editing: 0 }));
});
test("guest moderation and privileges", () => {
  assert.equal(
    post(
      { kind: "idea", title: "title", body: "body", status: "published" },
      false,
      "x",
    ).status,
    "pending",
  );
  assert.throws(() => post({ kind: "video", title: "X" }, false, "x"));
});
test("server isolates private data", async () => {
  Object.assign(process.env, {
    CUTNOTES_SECRET: "x".repeat(32),
    SUPABASE_URL: "https://fake.invalid",
    SUPABASE_SECRET_KEY: "test",
    SUPABASE_PUBLISHABLE_KEY: "fake",
    ADMIN_EMAIL: "owner@example.org",
    APP_ORIGIN: "https://example.org",
  });
  const id = crypto.randomUUID(),
    seen = [];
  global.fetch = async (url) => {
    seen.push(url);
    return Response.json(
      url.includes("cn_consume")
        ? true
        : url.includes("cn_posts")
          ? [
              {
                kind: "video",
                meta: { refs: "public source" },
                id,
                actor: "hidden",
              },
            ]
          : [],
    );
  };
  async function send(body) {
    let status = 200;
    const result = await handler(
      {
        body,
        method: "POST",
        headers: {
          origin: process.env.APP_ORIGIN,
          "content-type": "application/json",
          "x-cutnotes": "1",
        },
      },
      {
        setHeader() {},
        status(n) {
          status = n;
          return this;
        },
        json(x) {
          return x;
        },
      },
    );
    return { status, result };
  }
  const r = await send({ action: "read", admin: true });
  assert.equal(r.result.admin, false);
  assert.equal(r.result.posts[0].meta.refs, "public source");
  assert.ok(!r.result.posts[0].actor);
  assert.ok(seen.some((x) => x.includes("cn_reviews?actor=eq.")));
  assert.equal(
    (await send({ action: "moderate", id, status: "published" })).status,
    403,
  );
  assert.equal(
    (
      await send({
        action: "post",
        kind: "blog",
        manage: true,
        title: "foo",
        body: "bar",
      })
    ).status,
    403,
  );
});
async function request(body, fields = {}) {
  let status = 200,
    headers = {};
  const result = await handler(
    {
      body,
      method: "POST",
      headers: {
        origin: process.env.APP_ORIGIN,
        "content-type": "application/json",
        "x-cutnotes": "1",
        ...fields,
      },
    },
    {
      setHeader(k, v) {
        headers[k] = v;
      },
      status(n) {
        status = n;
        return this;
      },
      json(x) {
        return x;
      },
    },
  );
  return { result, status, headers };
}
test("configuration and origin fail closed", async () => {
  const temp = process.env.CUTNOTES_SECRET;
  delete process.env.CUTNOTES_SECRET;
  assert.equal((await request({ action: "read" })).status, 503);
  process.env.CUTNOTES_SECRET = temp;
  assert.equal(
    (await request({ action: "read" }, { origin: "https://other.invalid" }))
      .status,
    403,
  );
});
test("limits are enforced by server", async () => {
  global.fetch = async () => Response.json(false);
  assert.equal((await request({ action: "read" })).status, 429);
});
test("only confirmed owner accesses admin view", async () => {
  for (const [email, verified, allowed] of [
    ["someone@example.org", true, false],
    ["owner@example.org", false, false],
    ["owner@example.org", true, true],
  ]) {
    global.fetch = async (url) =>
      Response.json(
        url.includes("cn_consume")
          ? true
          : url.includes("/auth/")
            ? {
                email,
                email_confirmed_at: verified,
                id: "sub",
                app_metadata: { provider: "email" },
              }
            : [],
      );
    const response = await request(
      { action: "read", admin: true },
      { cookie: "cn_access=abc" },
    );
    assert.equal(response.result.admin, allowed);
  }
});
test("rejects invalid review fields and invalid slugs", () => {
  for (const v of [
    { pace: "" },
    { first: "Maybe" },
    { duration: "???" },
    { change: " " },
    { actor: "abc" },
  ])
    assert.throws(() => validateReview({ ...d, ...v }));
  assert.throws(() =>
    post({ title: "test", kind: "blog", body: "x", slug: "a/b" }, true, "test"),
  );
});

import { readFileSync } from "node:fs";
test("No direct admin links are rendered in public or expired-session markup", () => {
  const src = readFileSync("public/app.js", "utf8");
  assert.doesNotMatch(src, /href\s*=\s*["']?\/admin/i);
  const bar = src.slice(
    src.indexOf("function header()"),
    src.indexOf("const heading ="),
  );
  assert.doesNotMatch(bar, /admin/i);
  assert.match(bar, />Connect<\/a>/);
  assert.match(src, /page === "admin"/);
});
test("Every review field can stand alone and missing scores stay missing", () => {
  for (const field of [
    { overall: 4 },
    { keep: "Storytelling" },
    { recommend: 0 },
    { Clarity: 3 },
    { watch: "A little" },
    { change: "Keep going" },
  ])
    validateReview(field);
  for (const invalid of [
    {},
    { keep: " " },
    { overall: null },
    { watch: 3 },
    { recommend: 11 },
  ])
    assert.throws(() => validateReview(invalid));
});
