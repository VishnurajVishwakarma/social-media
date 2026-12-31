export const metrics = [
  "Opening hook",
  "Storytelling",
  "Research",
  "Credibility",
  "Clarity",
  "Voice & delivery",
  "Music",
  "Editing",
  "Visuals",
  "Pacing",
  "Learning value",
  "Originality",
];
export const watch = ["A little", "About half", "Most of it", "All of it"];
export const states = [
  "Open",
  "Selected",
  "Researching",
  "In production",
  "Published",
  "Closed",
];
export const tracks = [
  "Open",
  "Validated",
  "Exploring solutions",
  "Prototype",
  "Pilot",
  "Solved",
];
export const uid = () => crypto.randomUUID();
export function check(ok, msg = "Check the required fields.") {
  if (!ok) throw new Error(msg);
}
export function youtube(s) {
  return (
    String(s || "").match(
      /^(?:https?:\/\/)?(?:(?:www|m)\.)?(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})(?:[?&#/]|$)/,
    )?.[1] || ""
  );
}
export function validateReview(d) {
  check(
    d &&
      typeof d === "object" &&
      !Array.isArray(d) &&
      Object.keys(d).length > 0,
  );
  const choices = {
    duration: ["Under 5 min", "5–10 min", "10–20 min", "20+ min"],
    first: ["Yes", "Somewhat", "No"],
    promise: ["Yes", "Partly", "No"],
    returning: ["Yes", "No"],
    pace: ["Slower", "Same", "Faster"],
  };
  const notes = [
    "keep",
    "remove",
    "change",
    "reason",
    "time",
    "correction",
    "next",
    "story",
  ];
  for (const [key, value] of Object.entries(d)) {
    if (notes.includes(key))
      check(typeof value === "string" && value.trim() && value.length <= 1200);
    else if (key === "recommend")
      check(Number.isInteger(value) && value >= 0 && value <= 10);
    else if (key === "watch") check(watch.includes(value));
    else if (metrics.includes(key) && value === "N/A") continue;
    else if (key === "overall" || metrics.includes(key))
      check(Number.isInteger(value) && value >= 1 && value <= 5);
    else check(Object.hasOwn(choices, key) && choices[key].includes(value));
  }
}
export function post(b, admin, actor) {
  const { kind, title, body = "", meta = {}, parent = null, source = null } = b;
  check(
    [
      "idea",
      "problem",
      "comment",
      "solution",
      "report",
      ...(admin ? ["video", "blog"] : []),
    ].includes(kind),
  );
  check(
    typeof title === "string" &&
      title.trim() &&
      title.length <= 160 &&
      typeof body === "string" &&
      body.length <= (admin ? 50000 : 3000) &&
      (!["blog", "comment", "solution", "report"].includes(kind) ||
        body.trim()),
  );
  check(
    meta &&
      typeof meta === "object" &&
      !Array.isArray(meta) &&
      JSON.stringify(meta).length < 18000 &&
      Object.values(meta).every((v) => typeof v === "string"),
  );
  if (kind === "problem")
    check(!meta.severity || ["1", "2", "3", "4", "5"].includes(meta.severity));
  if (meta.link) check(/^https?:\/\/[^\s]+$/i.test(meta.link));
  if (meta.deadline)
    check(
      /^\d{4}-\d{2}-\d{2}$/.test(meta.deadline) &&
        Number.isFinite(Date.parse(meta.deadline)),
    );
  if (kind === "video") {
    check(!meta.url || youtube(meta.url), "Use a valid YouTube link.");
    for (const row of (meta.refs || "").split("\n").filter((s) => s.trim())) {
      const [label, url] = row.split("|");
      check(
        label.trim() && /^https?:\/\/[^\s]+$/i.test(url?.trim() || ""),
        "Each source needs a label | https://link",
      );
    }
  }
  if (!admin) {
    const allowed = [
      "category",
      "audience",
      "frequency",
      "severity",
      "location",
      "cost",
      "alternative",
      "link",
      "duration",
      "collab",
      "alias",
      "time",
      "gap",
      "pay",
    ];
    check(Object.keys(meta).every((x) => allowed.includes(x)));
  }
  const slug = admin && b.slug ? b.slug : uid();
  check(
    typeof slug === "string" && /^[a-z0-9-]{1,100}$/.test(slug),
    "Use letters, digits and hyphens in the slug.",
  );
  return {
    kind,
    title: title.trim(),
    body,
    meta,
    slug,
    parent,
    source,
    status:
      admin && kind !== "report"
        ? b.status === "draft"
          ? "draft"
          : "published"
        : "pending",
    actor,
  };
}
