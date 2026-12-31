import {
  metrics,
  watch,
  states,
  tracks,
  uid,
  post,
  validateReview,
  youtube,
  check,
} from "./common.js";
const $ = (id) => document.getElementById(id),
  app = $("app"),
  dialog = $("dialog");
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const link = (x) => (/^https?:\/\/[^\s]+$/i.test(x) ? esc(x) : "");
const dt = (x) =>
  new Date(x).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const btn = (text, act, arg = "", cls = "") =>
  `<button type="button" class="${cls}" data-action="${act}" data-id="${esc(arg)}">${text}</button>`;
const input = (
  label,
  name,
  val = "",
  placeholder = "",
  type = "text",
  req = false,
  limit = 1000,
) =>
  `<label>${label}${req ? "" : "<small>Optional</small>"}${type === "area" ? `<textarea rows="3"` : `<input type="${type}" value="${esc(val)}"`} name="${esc(name)}" maxlength="${limit}" ${req ? "required" : ""} placeholder="${esc(placeholder)}">${type === "area" ? esc(val) + "</textarea>" : ""}</label>`;
const select = (label, name, opts, x = "") =>
  `<label>${label}<select name="${name}">${opts.map((o) => `<option ${o === x ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></label>`;
let data,
  source = "",
  step = 0,
  skipForm = false,
  answers = {},
  filter = "",
  tab = "Overview",
  video,
  sort = "Popular",
  timer,
  adminMode = false,
  busy = false;
const path = () => location.pathname.split("/").filter(Boolean);
const all = (k) =>
  data.posts.filter((p) => p.kind === k && p.status === "published");
const byId = (id) => data.posts.find((p) => p.id === id);
const route = (p) =>
  "/" +
  { video: "review", problem: "problem-bank", blog: "blogs", idea: "vote" }[
    p.kind
  ] +
  "/" +
  p.slug;
const empty = (s) => `<p class="empty">${s}</p>`;
const tell = (s) => {
  clearTimeout(timer);
  $("toast").textContent = s;
  timer = setTimeout(() => ($("toast").textContent = ""), 4000);
};
async function api(action, payload = {}) {
  const b = { action, ...payload };

  const r = await fetch("/api/data", {
    signal: AbortSignal.timeout(25000),
    method: "POST",
    headers: { "Content-Type": "application/json", "x-cutnotes": "1" },
    body: JSON.stringify(b),
  });
  const d = await r.json();
  if (r.status === 401 && adminMode) {
    app.innerHTML =
      "<div class=paper>Session ended. <button data-action=reload>Sign in again</button></div>";
    dialog.close();
  }
  if (!r.ok) throw Error(d.error || "Request failed.");
  if (action === "read" && !Array.isArray(d.posts))
    throw Error("Unable to load site data.");
  return d;
}
const nav = [
  ["/videos", "Videos"],
  ["/vote", "Vote"],
  ["/problem-bank", "Problem Bank"],
  ["/blogs", "Blog"],
];
const profiles = [
  [
    "YouTube",
    "https://www.youtube.com/@vishnuraj_vishwakarma",
    "#ff7777",
    '<rect x="1" y="5" width="22" height="14" rx="5"/><path fill="#202028" d="M10 8.5L16 12l-6 3.5Z"/>',
  ],
  [
    "Instagram",
    "https://www.instagram.com/vishnuraj_vishwakarma_",
    "#ff9dd0",
    '<g fill="none" stroke="currentColor" stroke-width="2.1"><rect x="2.5" y="2.5" width="19" height="19" rx="6"/><circle cx="12" cy="12" r="4.5"/></g><circle cx="18" cy="6.5" r="1.3"/>',
  ],
  [
    "LinkedIn",
    "https://www.linkedin.com/in/vishnuraj-vishwakarma/",
    "#90cdff",
    '<circle cx="4" cy="4" r="2.2"/><path d="M2 8h4v14H2zM9 8h4v2q1-2.5 4-2.5 5 0 5 6V22h-4v-8q0-3-2.5-3T13 14v8H9z"/>',
  ],
  [
    "X",
    "https://x.com/Vishnuraj_r_v",
    "#ffffff",
    '<path d="M2 2h6l14 20h-6Z M3 22l8-9M13 10l8-8" stroke="currentColor" stroke-width="1.8" fill="none"/>',
  ],
  [
    "Zaprill",
    "https://www.zaprill.com/links/vishnuraj",
    "#c9f699",
    '<path d="M4 3h16v3L9 17h11v4H4v-3L15 7H4Z"/>',
  ],
  [
    "Email",
    "mailto:vishnurajvishwakarma@gmail.com",
    "#d9c8ff",
    '<g stroke="currentColor" fill="none" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="3"/><path d="M3 6l9 7 9-7"/></g>',
  ],
];
function social() {
  return `<section id="connect" aria-label="Social profiles"><div class="eyebrow">Beyond the video</div><h2>Connect with Vishnuraj</h2><p>Follow my work or get in touch directly.</p><div class="platforms">${profiles.map(([name, url, color, icon]) => `<a href="${url}" ${name === "Email" ? "" : 'target="_blank" rel="noopener noreferrer"'}><svg aria-hidden="true" viewBox="0 0 24 24" width="23" height="23" color="${color}" fill="currentColor">${icon}</svg>${name}</a>`).join("")}</div><a class="email" href="mailto:vishnurajvishwakarma@gmail.com">vishnurajvishwakarma@gmail.com</a></section>`;
}

function header() {
  $("bar").innerHTML =
    `<header><a class="logo" href="/"><img src="/favicon.svg" width="34" alt="">Cutnotes</a><div class="links">${nav.map(([url, t]) => `<a class="${location.pathname.startsWith(url) ? "active" : ""}" href="${url}">${t}</a>`).join("")}</div><div class="actions"><a class="profile-link" href="${document.body.dataset.workspace === "private" ? "/#connect" : "#connect"}">Connect</a>${!data.google && !data.signed ? "" : btn(data.signed ? "Sign out" : "Sign in", data.signed ? "logout" : "login", "", "primary")}</div></header>`;
}
const heading = (k, title, desc = "") =>
  `<div class="eyebrow">${k}</div><h1>${esc(title)}</h1>${desc ? `<p>${esc(desc)}</p>` : ""}`;
const cats = [
  "Business",
  "Technology",
  "Psychology",
  "Finance",
  "Education",
  "Health",
  "Society",
  "Environment",
  "Food",
  "Other",
];
function card(p) {
  return `<a class="card" href="${route(p)}"><div class="eyebrow">${esc(p.meta.category || p.kind)} · ${dt(p.created)}</div><h2>${esc(p.title)}</h2><p>${esc(p.body.slice(0, 130))}</p><b>${p.kind === "video" ? "Review video" : p.kind === "blog" ? "Read article" : "Join discussion"}</b></a>`;
}
function cards(k, list = all(k)) {
  return list.length
    ? `<div class="grid">${list.map(card).join("")}</div>`
    : empty("Nothing published here yet.");
}
function home() {
  if (!all("video").length)
    return `<div class="hero"><div>${heading("Vishnuraj Vishwakarma", "What should I investigate?", "Suggest a topic for my next YouTube video or share a problem you’d like the community to solve.")}<a class="primary" href="/suggest">Suggest a topic</a> <a class="secondary" href="/problem-bank">Problem Bank</a></div><img src="/cut.svg" alt=""></div>${board()}${bankPromo()}${all("blog").length ? cards("blog") : ""}`;
  return `<div class="hero"><div>${heading("Vishnuraj Vishwakarma", "Help shape the next video.", "Review a video, vote on the next investigation or share a problem worth solving.")}<a class="primary" href="${route(all("video")[0])}">Review latest video</a> <a class="secondary" href="/suggest">Suggest a topic</a></div><img src="/cut.svg" alt=""></div><div class="sectiontitle"><h2>Recent videos</h2><a href="/videos">All videos</a></div>${cards("video", all("video").slice(0, 2))}${board()}${bankPromo()}<h2>From the blog</h2>${cards("blog", all("blog").slice(0, 2))}`;
}
const closed = (p) =>
  ["Closed", "Published", "Solved"].includes(p.meta.stage) ||
  (p.meta.deadline && Date.parse(p.meta.deadline) <= Date.now());
function board(k = "idea") {
  const idea = k === "idea",
    list = all(k).sort(
      (a, b) =>
        Number(!!b.meta.pin) - Number(!!a.meta.pin) ||
        (sort === "Popular"
          ? b.votes - a.votes
          : Date.parse(b.created) - Date.parse(a.created)),
    );
  return `<section class="board" id="topics"><div class="sectiontitle"><h2>${idea ? "What should I cover next?" : "Problem Bank"}</h2>${btn(idea ? "+ Suggest a topic" : "+ Share a problem", "new", k, "primary")}</div><p>${idea ? "One shared board across every video. Vote once per topic." : "Describe a real problem or confirm that it affects you too."}</p><div class="tabs">${["Popular", "Newest"].map((t) => btn(t, "sort", t, t === sort ? "on" : "")).join("")}</div>${list.map((p) => `<div class="row"><div><div class="tag">${p.meta.pin ? "Pinned · " : ""}${esc(p.meta.category)} · ${esc(p.meta.stage || "Open")}${p.meta.deadline ? " · " + dt(p.meta.deadline) : ""}</div><h3>${idea ? esc(p.title) : `<a href="${route(p)}">${esc(p.title)}</a>`}</h3><div class="muted">${esc(p.body.slice(0, 230))}</div>${idea ? "" : `<a href="${route(p)}">Discuss & propose solutions</a>`}</div>${vote(p)}</div>`).join("") || empty("Be the first to contribute.")}</section>`;
}
function vote(p) {
  return closed(p)
    ? `<b>Closed · ${p.votes}</b>`
    : btn(
        (p.mine ? "✓ " : "") +
          (p.kind === "idea"
            ? p.mine
              ? "Voted"
              : "Vote"
            : "I face this too") +
          " · " +
          p.votes,
        "vote",
        p.id,
        p.mine ? "on" : "",
      );
}
function bankPromo() {
  return `<div class="promo"><div><div class="eyebrow">Open community</div><h2>Problem Bank</h2><p>What’s harder than it should be? Share a real problem so others can validate it and propose solutions.</p></div><a class="primary" href="/problem-bank">Explore problems</a></div>`;
}
function problem(p) {
  const replies = data.posts.filter(
    (x) =>
      x.status === "published" &&
      x.parent === p.id &&
      ["solution", "comment"].includes(x.kind),
  );
  return `<section class="paper">${heading("Problem Bank · " + esc(p.meta.stage || "Open"), p.title)}<p class="prose">${esc(p.body)}</p>${Object.entries(
    p.meta,
  )
    .filter(([k, v]) => v && !["pin", "stage"].includes(k))
    .map(([k, v]) => `<p><b>${esc(k)}</b> &nbsp; ${esc(v)}</p>`)
    .join(
      "",
    )}${vote(p)} ${btn("Report", "new", "report")}<hr><h2>Discussion</h2>${replies.map((x) => `<div class="reply"><b>${x.kind === "solution" ? "Proposed solution" : "Comment"} · ${dt(x.created)}</b><p>${esc(x.body)}</p></div>`).join("") || empty("No published replies yet.")}${btn("Comment", "new", "comment")} ${btn("Propose a solution", "new", "solution", "primary")}</section>`;
}

const steps = [
  "First impressions",
  "Video breakdown",
  "Your notes",
  "What’s next?",
];
function choice(name, title, opts, faces = false) {
  return `<fieldset><legend>${title}</legend><div class="${faces ? "faces" : "choices"}">${opts.map((x, i) => `<label><input type="radio" name="${esc(name)}" value="${faces ? i + 1 : esc(x)}" ${String(answers[name]) === String(faces ? i + 1 : x) ? "checked" : ""}><span>${faces ? `<img src="/${i}.svg" width="42" alt="">` : ""}${esc(x)}</span></label>`).join("")}</div></fieldset>`;
}
function review(p) {
  const done = data.reviews.find((r) => r.video === p.id),
    id = youtube(p.meta.url);
  const field = (key, t, h, r = false, type = "area") =>
    input(t, key, answers[key], h, type, r);
  const q = [
    choice(
      "overall",
      "How would you rate it overall?",
      ["Poor", "Fair", "Okay", "Good", "Loved it"],
      true,
    ) +
      choice("watch", "How much did you watch?", watch) +
      choice("first", "Did the first 30 seconds pull you in?", [
        "Yes",
        "Somewhat",
        "No",
      ]) +
      choice("promise", "Did the title and thumbnail match?", [
        "Yes",
        "Partly",
        "No",
      ]) +
      choice("returning", "Watched my videos before?", ["Yes", "No"]),
    metrics.map((m) => choice(m, m, [1, 2, 3, 4, 5, "N/A"])).join(""),
    field("keep", "What worked best?", "A specific scene, idea or example") +
      field(
        "remove",
        "What could I leave out?",
        "Anything confusing or repetitive?",
      ) +
      field(
        "change",
        "What should I change or keep?",
        "One practical suggestion",
        false,
      ) +
      (answers.watch !== "All of it"
        ? field(
            "reason",
            "What made you stop watching?",
            "Pacing, distraction or something else?",
          )
        : "") +
      field(
        "time",
        "Any moment to revisit?",
        "02:15 — the graph went by too fast",
        false,
        "text",
      ) +
      field(
        "correction",
        "Did you spot a factual mistake?",
        "Include a source if you have one.",
      ),
    choice("duration", "Preferred video length", [
      "Under 5 min",
      "5–10 min",
      "10–20 min",
      "20+ min",
    ]) +
      choice("pace", "Preferred pacing", ["Slower", "Same", "Faster"]) +
      choice(
        "recommend",
        "Would you recommend it? (0 = never, 10 = definitely)",
        Array.from({ length: 11 }, (_, i) => i),
      ) +
      field(
        "next",
        "What should I investigate next?",
        "Private note. Use the board below for a public suggestion.",
      ) +
      field(
        "story",
        "Any overlooked stories?",
        "Tell me why the story matters.",
      ),
  ];
  return `<div class="videohead"><div>${heading("Video feedback", p.title, p.body)}</div>${id ? `<details><summary>Watch video</summary><iframe title="YouTube video" loading="lazy" src="https://www.youtube-nocookie.com/embed/${id}" allowfullscreen></iframe></details>` : ""}</div>
 <div class="quicklinks"><a href="#references">References</a><a href="#topics">Vote & suggest</a><a href="/problem-bank">Problem Bank</a><a href="#connect">Social links</a></div>
 ${
   done
     ? `<section class="success">${heading("Review saved · " + esc(done.id.slice(0, 8).toUpperCase()), "Thanks for the notes!", "Your feedback is private. Vote for my next topic, connect on social media or explore the sources.")}<a href="#references">Jump to references</a> · <a href="#connect">Find me on social media</a></section>`
     : skipForm
       ? btn("Leave optional feedback", "resume")
       : `<div class="optional-line"><span>Feedback is optional. Answer any questions you like.</span>${btn("Skip feedback", "skip")}</div><main><aside><div><h2>Video feedback</h2><div class="meta">About 3 minutes</div></div><nav>${steps.map((t, i) => `<button aria-label="${t}" type="button" data-action="step" data-id="${i}" ${i === step ? "disabled" : ""} class="${i === step ? "current" : i < step ? "done" : ""}"><em>${i + 1}</em><span>${t}</span></button>`).join("")}</nav><img src="/cut.svg" alt=""></aside>
 <article>${heading("Step " + (step + 1) + " of 4", steps[step], ["Tell me how this video landed for you.", "1 is poor, 5 is excellent. Choose N/A if you can’t judge.", "Specific moments help me improve the edit.", "Help shape the next investigation."][step])}<form id="review">${q[step]}<footer>${step ? btn("Back", "step", step - 1) : '<div class="meta">No login required</div>'}${step < 3 ? '<button type="submit" value="next" class="primary">Continue</button>' : ""}<button type="submit" value="submit" class="${step === 3 ? "primary" : ""}">Submit feedback</button></footer></form></article></main>`
 }
 ${board()}${bankPromo()}${all("blog")
   .filter((x) => x.meta.video === p.slug)
   .map(card)
   .join("")}
 ${social()}<section class="paper" id="references"><div class="eyebrow">Research library</div><h2>References</h2>${
   (p.meta.refs || "")
     .split("\n")
     .filter(Boolean)
     .map((row) => {
       const [t, u] = row.split("|");
       return link(u?.trim())
         ? `<a class="source" href="${link(u.trim())}" target="_blank" rel="noopener noreferrer">${esc(t.trim())}</a>`
         : "";
     })
     .join("") || empty("No sources have been added for this video yet.")
 }</section>`;
}
function editor(k, p) {
  const m = p?.meta || {},
    f = (t, key, h = "", type = "text", required = false, max = 1000) =>
      input(t, key, m[key], h, type, required, max);
  const short = ["solution", "comment", "report"].includes(k);
  const title = {
    video: "video",
    blog: "article",
    idea: "topic",
    problem: "problem",
    comment: "comment",
    solution: "solution",
    report: "report",
  }[k];
  dialog.innerHTML = `<form id="editor" data-kind="${k}" data-id="${p?.id || ""}"><div class="sectiontitle"><h2>${p ? "Edit" : "Add"} ${title}</h2>${btn("Close", "close")}</div>
 ${adminMode ? "" : `<p>${k === "report" ? "Reports are private." : "A moderator reviews submissions before publication."} Leave out personal or confidential information.</p>`}
 ${short ? "" : input("Title", "title", p?.title, "", "text", adminMode, 160)}
 ${["video", "blog"].includes(k) && !p ? input("URL slug", "slug", "", "e.g. algorithm", "text", true, 100) : ""}
 ${k === "video" ? f("YouTube link", "url", "https://youtu.be/…", "url") : ""}
 ${input({ video: "Summary", idea: "What should I investigate and why?", problem: "Describe the problem", blog: "Article", report: "Reason for reporting" }[k] || "Your contribution", "body", p?.body, "", "area", adminMode && k === "blog", adminMode ? 50000 : 3000)}
 ${k === "video" ? f("References · one per line", "refs", "02:10 • Study title | https://example.org", "area", false, 16000) : ""}
 ${["blog", "idea", "problem"].includes(k) ? select("Category", "category", ["", ...cats], m.category) : ""}
 ${k === "blog" ? select("Related video", "video", ["", ...all("video").map((x) => x.slug)], m.video) : ""}
 ${k === "problem" ? f("Who faces this problem?", "audience") + select("Frequency", "frequency", ["", "Daily", "Weekly", "Monthly", "Occasionally"], m.frequency) + select("Severity (5 is highest)", "severity", ["", "1", "2", "3", "4", "5"], m.severity) + f("City or region", "location") + f("Financial impact", "cost") + f("Time lost", "time") + f("Existing alternatives", "alternative") + f("Why do these fall short?", "gap") + f("Willingness to pay", "pay") + select("Open to collaboration?", "collab", ["", "No", "Yes"], m.collab) : ""}
 ${["problem", "idea"].includes(k) ? f("Supporting URL", "link", "https://…", "url") + f("Public alias", "alias") + (adminMode ? select("Stage", "stage", k === "idea" ? states : tracks, m.stage) + select("Pin to top", "pin", ["", "Yes"], m.pin) + f("Voting closes (UTC)", "deadline", "", "date") : "") : ""}
 ${k === "idea" ? f("Suggested length", "duration") + '<div id="similar"></div>' : ""}
 <footer>${adminMode ? '<button name="publish" value="draft">Save draft</button>' : ""}<button class="primary">${adminMode ? "Publish" : "Submit for review"}</button></footer></form>`;
  dialog.showModal();
}
function stats(label, value) {
  return `<div class="stat"><div class="muted">${label}</div><h2>${value}</h2></div>`;
}
const avg = (rs, k) => {
  let v = rs.map((r) => r.data[k]).filter(Number.isFinite);
  return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : "—";
};
function admin() {
  if (!data.admin)
    return `<section class="paper">${heading("Private workspace", "Creator sign-in", data.signed ? "This account does not have admin access." : "Sign in with the email registered for this workspace.")}${data.signed ? btn("Sign out", "logout") : (data.google ? btn("Continue with Google", "login", "", "primary") : "") + '<form id="access">' + input("Admin email", "email", "", "", "email", true, 254) + '<button class="primary">Email me a sign-in link</button></form>'}</section>`;
  const tabs = [
      "Overview",
      "Videos",
      "Reviews",
      "Voting",
      "Problems",
      "Blog",
      "Discussion",
      "Moderation",
    ],
    videos = data.posts.filter((p) => p.kind === "video"),
    r = data.reviews.filter((x) => !filter || x.video === filter);
  const k = {
    Videos: "video",
    Voting: "idea",
    Problems: "problem",
    Blog: "blog",
  }[tab];
  const moderate = tab === "Moderation";
  const posts = data.posts.filter((x) =>
    moderate
      ? x.status === "pending"
      : tab === "Discussion"
        ? ["solution", "comment"].includes(x.kind) && x.status !== "pending"
        : x.kind === k,
  );
  return `${heading("Creator workspace", "Admin panel", "Private feedback and publishing controls.")}<div class="tabs">${tabs.map((t) => btn(t + (t === "Moderation" ? " (" + data.posts.filter((x) => x.status === "pending").length + ")" : ""), "tab", t, t === tab ? "on" : "")).join("")}</div>
 ${
   ["Overview", "Reviews"].includes(tab)
     ? `<div class="sectiontitle"><select id="filter" aria-label="Filter by video"><option value="">All videos</option>${videos.map((v) => `<option value="${v.id}" ${filter === v.id ? "selected" : ""}>${esc(v.title)}</option>`).join("")}</select>${btn("Export reviews", "export")}</div>
 <div class="stats">${stats("Reviews", r.length)}${stats("Overall / 5", avg(r, "overall"))}${stats("Watched all", r.some((x) => x.data.watch) ? Math.round((100 * r.filter((x) => x.data.watch === watch[3]).length) / r.filter((x) => x.data.watch).length) + "%" : "—")}${stats("Recommend / 10", avg(r, "recommend"))}</div>
 ${
   tab === "Overview"
     ? `<section class="paper"><h2>Video performance</h2><p>Unique visits and starts per video. Completion is self-reported.</p><div class="scroll"><table><thead><tr><th>Video</th><th>Visits</th><th>Starts</th><th>Reviews</th><th>Rating</th><th>Votes from link</th><th>Bank visits</th></tr></thead><tbody>${videos
         .filter((x) => !filter || x.id === filter)
         .map((v) => {
           const a = data.reviews.filter((x) => x.video === v.id),
             count = (k) =>
               data.events.find((e) => e.video === v.id && e.kind === k)
                 ?.total || 0;
           return `<tr><td>${esc(v.title)}</td><td>${count("visit")}</td><td>${count("start")}</td><td>${a.length}</td><td>${avg(a, "overall")}</td><td>${data.votes.find((x) => x.source === v.slug)?.total || 0}</td><td>${count("bank")}</td></tr>`;
         })
         .join(
           "",
         )}</tbody></table></div></section><section class="paper"><h2>Category scores</h2>${metrics.map((m) => `<div class="score">${m}<meter min="0" max="5" value="${Number(avg(r, m)) || 0}"></meter><b>${avg(r, m)}</b></div>`).join("")}</section>`
     : r
         .map(
           (x) =>
             `<details class="paper"><summary>${esc(byId(x.video)?.title)} · ${dt(x.created)} · ${x.data.overall ? x.data.overall + "/5" : "Unrated"} · ${esc(x.id.slice(0, 8))}</summary>${Object.entries(
               x.data,
             )
               .map(
                 ([key, val]) => `<p><b>${esc(key)}</b> &nbsp; ${esc(val)}</p>`,
               )
               .join("")}</details>`,
         )
         .join("") || empty("No feedback yet. Copy a review link from Videos.")
 }`
     : `<div class="sectiontitle"><h2>${tab}</h2>${k ? btn("+ Add " + k, "new", k, "primary") : ""}</div>${
         posts
           .map(
             (x) =>
               `<div class="paper"><div class="eyebrow">${esc(x.kind + " · " + x.status + " · " + dt(x.created))}</div><h3>${esc(x.title)}</h3><p class="prose">${esc(x.body)}</p>${x.parent ? `<p>On ${esc(byId(x.parent)?.title)}</p>` : ""}${Object.entries(
                 x.meta,
               )
                 .filter(([k, v]) => v)
                 .map(([k, v]) => `<p><b>${esc(k)}</b> ${esc(v)}</p>`)
                 .join(
                   "",
                 )}${x.source ? `<p>From ${esc(x.source)}</p>` : ""}${["idea", "problem"].includes(x.kind) ? `<p>${x.votes} votes</p>` : ""}<div class="tabs">${k ? btn("Edit", "edit", x.id) : ""}${x.status === "published" ? btn("Archive", "archived", x.id) : (x.kind !== "report" ? btn("Publish", "published", x.id) : "") + (moderate ? btn("Dismiss", "archived", x.id) : "")}${x.status === "published" && k && k !== "idea" ? btn("Copy link", "copy", x.id) + `<a href="${route(x)}">View</a>` : ""}</div></div>`,
           )
           .join("") || empty("Nothing here yet.")
       }`
 }`;
}

function draw() {
  const [page, slug] = path();
  document.body.dataset.workspace = adminMode ? "private" : "public";
  header();
  const missing = empty(
    "This page is unavailable. Choose another video or topic above.",
  );
  let html;
  video = null;
  if (page === "review") {
    video = all("video").find((v) => v.slug === slug);
    if (video) {
      source = slug;
      sessionStorage.setItem("source", source);
      html = review(video);
    }
  } else if (page === "admin") html = admin();
  else if (page === "videos")
    html = heading("Watch & review", "Videos") + cards("video");
  else if (page === "vote" || page === "suggest") html = board();
  else if (page === "problem-bank") {
    const p = all("problem").find((x) => x.slug === slug);
    html = slug ? (p ? problem(p) : missing) : board("problem");
  } else if (page === "blogs") {
    const p = all("blog").find((x) => x.slug === slug);
    html = !slug
      ? heading("Field notes", "Blog") + cards("blog")
      : p
        ? `<div class="paper">${heading(dt(p.created), p.title)}<div class="prose">${esc(p.body)}</div>${all(
            "video",
          )
            .filter((v) => v.slug === p.meta.video)
            .map(card)
            .join("")}</div>`
        : missing;
  } else if (!page) html = home();
  document.title =
    (video?.title ||
      {
        videos: "Videos",
        blogs: "Blog",
        vote: "Vote",
        admin: "Creator workspace",
        "problem-bank": "Problem Bank",
        suggest: "Suggest a topic",
      }[page] ||
      "Vishnuraj Vishwakarma") + " · Cutnotes";
  app.innerHTML = `<div class="wrap">${html || missing}${adminMode || video ? "" : social()}<div class="foot">Cutnotes · Vishnuraj Vishwakarma <a href="/privacy.html">Privacy</a></div></div>`;
}
async function load() {
  adminMode = path()[0] === "admin";
  data = await api("read", { admin: adminMode });
  source =
    all("video").find((v) => v.slug === sessionStorage.getItem("source"))
      ?.slug || "";
  draw();
}
function eventLog(kind, id = video?.id) {
  if (id) api("event", { video: id, kind }).catch(() => {});
}
async function start() {
  if (path()[0] === "auth") {
    const code = new URLSearchParams(location.search).get("code");
    history.replaceState({}, "", "/");
    if (code) await api("exchange", { code });
    else tell("Sign-in was cancelled.");
    const back = sessionStorage.getItem("back") || "/";
    location.replace(/^\/(?![\/\\])/.test(back) ? back : "/");
    return;
  }
  await load();
  if (video) eventLog("visit");
  if (path()[0] === "problem-bank")
    eventLog("bank", all("video").find((x) => x.slug === source)?.id);
  if (path()[0] === "suggest") editor("idea");
}
function move(i) {
  step = i;
  draw();
  document.querySelector("main")?.scrollIntoView({ block: "start" });
}
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.id === "filter") {
    filter = t.value;
    draw();
  }
  if (t.form?.id === "review") {
    answers[t.name] = t.value;
  }
});
document.addEventListener("input", (e) => {
  if (e.target.form?.id === "review") {
    if (!Object.keys(answers).length) eventLog("start");
    answers[e.target.name] = e.target.value;
  }
  if (e.target.name === "title" && $("similar")) {
    const key = e.target.value.trim().toLowerCase();
    $("similar").textContent =
      key.length > 2
        ? all("idea")
            .filter((x) => x.title.toLowerCase().includes(key))
            .map((x) => "Already suggested · " + x.title)
            .join(" ")
        : "";
  }
});
async function run(fn) {
  if (busy) return;
  busy = true;
  try {
    document.body.setAttribute("aria-busy", "true");
    await fn();
  } catch (e) {
    if (dialog.open) {
      let msg = dialog.querySelector('[role="alert"]');
      if (!msg) {
        msg = document.createElement("p");
        msg.role = "alert";
        dialog.append(msg);
      }
      msg.textContent = e.message;
      msg.scrollIntoView();
    } else tell(e.message);
  } finally {
    busy = false;
    document.body.removeAttribute("aria-busy");
  }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-action]");
  if (!b) return;
  const { action: a, id } = b.dataset,
    p = byId(id);
  run(async () => {
    switch (a) {
      case "reload":
        return location.reload();
      case "close":
        return dialog.close();
      case "login":
        sessionStorage.setItem("back", location.pathname);
        location.assign((await api("login")).url);
        return;
      case "logout":
        await api("logout");
        location.replace("/");
        return;
      case "skip":
        skipForm = true;
        draw();
        $("topics").scrollIntoView({ block: "start" });
        return;
      case "resume":
        skipForm = false;
        move(step);
        return;
      case "step":
        return move(Number(id));
      case "tab":
        tab = id;
        draw();
        return;
      case "new":
        return editor(id);
      case "edit":
        return editor(p.kind, p);
      case "sort":
        sort = id;
        draw();
        return;
      case "copy": {
        const url = location.origin + route(p);
        try {
          await navigator.clipboard.writeText(url);
          tell("Link copied");
        } catch {
          prompt("Copy this URL", url);
        }
        return;
      }
      case "export": {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob(
            [
              JSON.stringify(
                data.reviews
                  .filter((x) => !filter || x.video === filter)
                  .map((x) => ({ ...x, title: byId(x.video)?.title })),
                null,
                2,
              ),
            ],
            { type: "application/json" },
          ),
        );
        a.download = "feedback.json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 3000);
        return;
      }
      case "vote":
        await api("vote", { id, remove: !!p.mine, source: source || null });
        break;
      case "published":
      case "archived":
        await api("moderate", { id, status: a });
        break;
    }
    await load();
  });
});
document.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.target,
    obj = Object.fromEntries(new FormData(form));
  run(async () => {
    if (form.id === "access") {
      sessionStorage.setItem("back", "/admin");
      await api("access", { email: obj.email });
      form.innerHTML =
        "<p>If the email matches the creator account, open the sign-in link from your inbox in this browser. Check spam if it doesn’t arrive.</p>";
      return;
    }
    if (form.id === "review") {
      Object.assign(answers, obj);
      if (step < 3 && e.submitter?.value === "next") return move(step + 1);
      const payload = Object.fromEntries(
        Object.entries(answers).filter(([, v]) => String(v).trim()),
      );
      for (const k of ["overall", "recommend", ...metrics])
        if (Object.hasOwn(payload, k) && payload[k] !== "N/A")
          payload[k] = Number(payload[k]);
      if (payload.watch === "All of it") delete payload.reason;
      if (!Object.keys(payload).length) {
        skipForm = true;
        draw();
        $("topics").scrollIntoView({ block: "start" });
        tell("Feedback skipped. Nothing was submitted.");
        return;
      }
      validateReview(payload);
      try {
        await api("review", { video: video.id, data: payload });
      } catch (e) {
        if (!e.message.startsWith("Already submitted")) throw e;
      }
      await load();
      window.scrollTo(0, 0);
    } else {
      const { kind, id } = form.dataset,
        old = byId(id),
        { title, body, slug, ...meta } = obj;
      if (!adminMode && !title?.trim() && !body?.trim()) {
        dialog.close();
        tell("Nothing was submitted.");
        return;
      }
      await api("post", {
        manage: adminMode,
        kind,
        id: id || undefined,
        title:
          title?.trim() ||
          (["idea", "problem"].includes(kind)
            ? body.trim().slice(0, 100)
            : kind),
        body,
        slug: slug || old?.slug,
        meta,
        parent: ["comment", "solution", "report"].includes(kind)
          ? all("problem").find((x) => x.slug === path()[1])?.id
          : null,
        status: e.submitter?.value || "published",
        source: adminMode ? null : source || null,
      });
      dialog.close();
      await load();
      tell(adminMode ? "Saved" : "Submitted for moderation. Thank you!");
    }
  });
});
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
start().catch((e) => {
  app.innerHTML = `<div class="paper">${esc(e.message)} <a href="/">Return home</a></div>`;
});
