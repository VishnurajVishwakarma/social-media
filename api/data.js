import { randomBytes, createHash, createHmac } from "node:crypto";
import { check, validateReview, post } from "../public/common.js";
const rand = () => randomBytes(32).toString("base64url");
const uuid = (x) =>
  typeof x === "string" &&
  /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(x);
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  const {
    SUPABASE_URL: url,
    SUPABASE_SECRET_KEY: key,
    SUPABASE_PUBLISHABLE_KEY: pub,
    ADMIN_EMAIL: owner,
    APP_ORIGIN: origin,
  } = process.env;
  const fail = (status, error) => res.status(status).json({ error });
  if (
    req.method !== "POST" ||
    !req.headers["content-type"]?.startsWith("application/json") ||
    req.headers["x-cutnotes"] !== "1"
  )
    return fail(403, "Forbidden");

  const secret = process.env.CUTNOTES_SECRET;
  if (
    !url ||
    !key ||
    !pub ||
    !origin ||
    !owner ||
    !secret ||
    secret.length < 32
  )
    return fail(503, "The site is being configured. Please check back soon.");
  if (req.headers.origin !== origin) return fail(403, "Incorrect site origin.");
  const b = req.body || {},
    a = b.action;
  if (JSON.stringify(b).length > 90000)
    return fail(413, "Submission is too long.");
  const request = (target, opts) =>
    fetch(target, {
      ...opts,
      signal: AbortSignal.timeout(8500),
      redirect: "error",
    });
  const headers = {
    apikey: key,
    ...(key.startsWith("ey") ? { Authorization: "Bearer " + key } : {}),
    "Content-Type": "application/json",
  };
  const cookies = Object.fromEntries(
    (req.headers.cookie || "").split("; ").map((x) => x.split("=")),
  );
  const out = [];
  function cookie(k, v, age) {
    out.push(
      k + "=" + v + "; Path=/; SameSite=Lax; HttpOnly; Secure; Max-Age=" + age,
    );
    res.setHeader("Set-Cookie", out);
  }
  const hash = (s) => createHmac("sha256", secret).update(s).digest("hex");
  let browser = cookies.cn_device;
  if (!browser || !/^[\w-]{43}$/.test(browser)) {
    browser = rand();
    cookie("cn_device", browser, 31536000);
  }
  let actor = hash("guest:" + browser),
    admin = false,
    user = null;
  async function auth(path, body, token) {
    const r = await request(url + "/auth/v1/" + path, {
      method: body ? "POST" : "GET",
      headers: {
        apikey: pub,
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return r.ok ? r.json() : null;
  }
  try {
    const google = process.env.GOOGLE_ENABLED === "true";
    const ip = (
      req.headers["x-vercel-forwarded-for"] ||
      req.socket?.remoteAddress ||
      "unknown"
    )
      .split(",")[0]
      .trim();
    async function consume(scope, seconds, max) {
      const r = await request(url + "/rest/v1/rpc/cn_consume", {
        method: "POST",
        headers,
        body: JSON.stringify({
          bucket_key: hash(scope),
          period_seconds: seconds,
          ceiling: max,
        }),
      });
      if (!r.ok) throw Error("Rate limit check unavailable");
      return (await r.json()) === true;
    }
    const group = ["read", "event"].includes(a)
      ? "read"
      : a === "post"
        ? "post"
        : ["exchange", "login", "access"].includes(a)
          ? "auth"
          : "write";
    if (
      !(await consume(
        group + ":" + ip,
        60,
        { read: 240, post: 15, auth: 12, write: 60 }[group],
      ))
    ) {
      res.setHeader("Retry-After", "60");
      return fail(429, "Too many attempts. Please wait a minute and retry.");
    }
    if (a === "access") {
      if (
        typeof b.email !== "string" ||
        b.email.trim().toLowerCase() !== owner.trim().toLowerCase()
      )
        return res.json({ ok: true });
      if (!(await consume("creator-link", 3600, 2)))
        return fail(429, "Email limit reached. Please try again later.");
      const verifier = rand();
      const result = await request(
        url +
          "/auth/v1/otp?redirect_to=" +
          encodeURIComponent(origin + "/auth"),
        {
          method: "POST",
          headers: { apikey: pub, "Content-Type": "application/json" },
          body: JSON.stringify({
            email: owner.trim(),
            create_user: true,
            code_challenge: createHash("sha256")
              .update(verifier)
              .digest("base64url"),
            code_challenge_method: "s256",
          }),
        },
      );
      if (!result.ok)
        return fail(
          503,
          "Sign-in email unavailable. Check Supabase email settings.",
        );
      cookie("cn_pkce", verifier, 3600);
      return res.json({ ok: true });
    }
    if (a === "login") {
      if (!google) return fail(503, "Google sign-in is not configured.");
      const verifier = rand();
      cookie("cn_pkce", verifier, 600);
      const q = new URLSearchParams({
        provider: "google",
        redirect_to: origin + "/auth",
        code_challenge: createHash("sha256")
          .update(verifier)
          .digest("base64url"),
        code_challenge_method: "s256",
      });
      return res.json({ url: url + "/auth/v1/authorize?" + q });
    }
    if (a === "logout") {
      cookie("cn_access", "", 0);
      cookie("cn_pkce", "", 0);
      if (cookies.cn_access)
        await request(url + "/auth/v1/logout?scope=local", {
          method: "POST",
          headers: {
            apikey: pub,
            Authorization: "Bearer " + cookies.cn_access,
          },
        }).catch(() => {});
      return res.json({ ok: true });
    }
    if (a === "exchange") {
      if (
        !cookies.cn_pkce ||
        typeof b.code !== "string" ||
        b.code.length > 1024
      )
        return fail(400, "Sign-in expired.");
      const session = await auth("token?grant_type=pkce", {
        auth_code: b.code,
        code_verifier: cookies.cn_pkce,
      });
      if (!session?.access_token)
        return fail(401, "Could not verify Google sign-in.");
      cookie("cn_pkce", "", 0);
      cookie("cn_access", session.access_token, session.expires_in);
      return res.json({ ok: true });
    }
    if (cookies.cn_access) {
      user = await auth("user", null, cookies.cn_access);
      if (!user) {
        cookie("cn_access", "", 0);
        return fail(401, "Session expired. Reload to continue as a guest.");
      }
      actor = hash("account:" + user.id);
      admin = !!(
        user.email_confirmed_at &&
        ["email", "google"].includes(user.app_metadata?.provider) &&
        user.email?.toLowerCase() === owner.trim().toLowerCase()
      );
    }
    async function db(
      table,
      q = "",
      method = "GET",
      obj,
      preference = "return=representation",
    ) {
      const rows = [];
      for (let start = 0; ; start += 500) {
        const r = await request(
          url +
            "/rest/v1/cn_" +
            table +
            "?" +
            q +
            (method === "GET" ? "&limit=500&offset=" + start : ""),
          {
            method,
            headers: {
              apikey: key,
              ...(key.startsWith("ey")
                ? { Authorization: "Bearer " + key }
                : {}),
              "Content-Type": "application/json",
              Prefer: preference,
            },
            body: obj ? JSON.stringify(obj) : undefined,
          },
        );
        if (!r.ok) {
          if (r.status === 409)
            throw Error("Already submitted or slug in use.");
          throw Error("Database unavailable. Check your configuration.");
        }
        const part = r.status === 204 ? [] : await r.json();
        rows.push(...part);
        if (method !== "GET" || part.length < 500) return rows;
      }
    }
    const own = "actor=eq." + actor;
    const get = async (id) => {
      check(uuid(id));
      const [p] = await db("posts", "id=eq." + id);
      check(p && p.status === "published", "This item is unavailable.");
      return p;
    };
    if (a === "read") {
      const full = !!(admin && b.admin);
      const [posts, counts, reviews, events, mine, votes] = await Promise.all([
        db(
          "posts",
          (full ? "" : "status=eq.published&kind=neq.report&") +
            "order=created.desc,id",
        ),
        db("counts", "order=post"),
        db(
          "reviews",
          (full ? "" : own + "&select=id,video&") + "order=created.desc,id",
        ),
        full ? db("activity", "order=video,kind") : [],
        db("votes", own + "&select=post&order=post"),
        full ? db("referrals", "order=source") : [],
      ]);
      const totals = new Map(counts.map((x) => [x.post, x.total]));
      const voted = new Set(mine.map((x) => x.post));

      const published = new Set(
        posts
          .filter((p) => p.kind === "problem" && p.status === "published")
          .map((p) => p.id),
      );
      return res.json({
        admin,
        google,
        signed: !!user,
        posts: posts
          .filter((p) => full || !p.parent || published.has(p.parent))
          .map(({ actor: _, source, ...p }) => ({
            ...p,
            ...(full ? { source } : {}),
            votes: totals.get(p.id) || 0,
            mine: voted.has(p.id),
          })),
        reviews: reviews.map(({ actor: _, ...r }) => r),
        events: events.map(({ actor: _, ...r }) => r),
        votes: full ? votes.map(({ actor: _, ...r }) => r) : [],
      });
    }
    if (b.source != null) {
      check(
        typeof b.source === "string" && /^[a-z0-9-]{1,100}$/.test(b.source),
      );
      check(
        (
          await db(
            "posts",
            "kind=eq.video&status=eq.published&slug=eq." + b.source,
          )
        ).length,
      );
    }
    if (a === "review" || a === "event") {
      check((await get(b.video)).kind === "video");
      if (a === "review") {
        validateReview(b.data);
        const [r] = await db("reviews", "", "POST", {
          video: b.video,
          actor,
          data: b.data,
        });
        return res.json({ id: r.id });
      }
      check(["start", "visit", "bank"].includes(b.kind));
      await db(
        "events",
        "",
        "POST",
        { actor, video: b.video, kind: b.kind },
        "resolution=ignore-duplicates,return=representation",
      );
    } else if (a === "vote") {
      const p = await get(b.id);
      check(
        ["idea", "problem"].includes(p.kind) &&
          !["Closed", "Published", "Solved"].includes(p.meta.stage) &&
          (!p.meta.deadline || Date.parse(p.meta.deadline) > Date.now()),
        "Voting is closed.",
      );
      if (b.remove) await db("votes", own + "&post=eq." + b.id, "DELETE");
      else
        await db(
          "votes",
          "",
          "POST",
          { actor, post: b.id, source: b.source },
          "resolution=ignore-duplicates,return=representation",
        );
    } else if (a === "post") {
      if ((b.manage || b.id) && !admin)
        return fail(403, "Creator access required.");
      const p = post(b, admin && b.manage === true, actor);
      if (["comment", "solution", "report"].includes(p.kind))
        check((await get(p.parent)).kind === "problem");
      else check(!p.parent);
      if (!admin && !(await consume("author:" + actor, 3600, 12)))
        return fail(429, "Please try again later.");
      if (b.id) {
        check(admin && b.manage === true && uuid(b.id));
        const [old] = await db("posts", "id=eq." + b.id);
        check(old && old.kind === p.kind);
        await db("posts", "id=eq." + b.id, "PATCH", {
          title: p.title,
          body: p.body,
          meta: p.meta,
          status: p.status,
        });
      } else await db("posts", "", "POST", p);
    } else if (a === "moderate") {
      if (!admin) return fail(403, "Creator access required.");
      check(
        uuid(b.id) && ["published", "archived", "pending"].includes(b.status),
      );
      await db(
        "posts",
        "id=eq." + b.id + (b.status === "published" ? "&kind=neq.report" : ""),
        "PATCH",
        { status: b.status },
      );
    } else return fail(403, "Action not allowed.");
    res.json({ ok: true });
  } catch (e) {
    if (e.message === "Already submitted or slug in use.")
      return fail(409, e.message);
    const safe = [
      "Check the required fields.",
      "This item is unavailable.",
      "Voting is closed.",
      "Please try again later.",
      "Already submitted or slug in use.",
      "Database unavailable. Check your configuration.",
      "Use a valid YouTube link.",
      "Each source needs a label | https://link",
      "Use letters, digits and hyphens in the slug.",
    ];
    return safe.includes(e.message) && !e.message.startsWith("Database")
      ? fail(400, e.message)
      : fail(503, "Service temporarily unavailable. Please try again.");
  }
}
