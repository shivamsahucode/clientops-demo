"use strict";
const paths = {
  trace: "M2 12h5l3-9 4 18 3-9h5",
  agents: "M4 5h5v5H4zM15 14h5v5h-5zM9 7h8v7M4 14h5v5H4z",
  code: "M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16",
  qa: "M9 3h6M10 3v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M8 14h8",
  review: "M12 2l9 4v6q0 6-9 10-9-4-9-10V6zM8 12l3 3 5-6",
  web: "M3 4h18v16H3zM3 9h18M7 6.5h.2M10 6.5h.2",
  db: "M3 6a9 4 0 0 0 18 0 9 4 0 0 0-18 0v12a9 4 0 0 0 18 0V6M3 12a9 4 0 0 0 18 0",
  server: "M3 3h18v7H3zM3 14h18v7H3zM7 6.5h1M7 17.5h1",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  reset: "M3 5v6h6M4 10a9 9 0 1 1 1 7",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
};
const icon = (k) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' +
  paths[k] +
  '"/></svg>';
const cases = [
  {
    app: "Checkout",
    title: "Customers can’t complete checkout",
    stack: "Python · FastAPI",
    nodes: ["Storefront", "Payment API", "PostgreSQL"],
    symptom: "HTTP 500",
    signal: "Pool full",
    cause: "A deployment reduced the connection pool",
    detail:
      "The payment service needed a second database connection. Its only slot was already in use, so the request timed out and checkout failed.",
    facts: [
      "Checkout returned an error after calling the payment service.",
      "The payment span reports a database connection timeout.",
      "A deployment reduced the pool limit from 4 to 1. All available slots were in use.",
    ],
    file: "payment/settings.py",
    before: "POOL_LIMIT = 1",
    after: "POOL_LIMIT = 4",
    guard: "Confirm the database can support four connections per replica.",
    test: "Second connection is available",
    boundary: "Only one charge is recorded",
  },
  {
    app: "Tasks",
    title: "Active users are signed out too soon",
    stack: "Node.js · Express",
    nodes: ["Task board", "Tasks API", "Session policy"],
    symptom: "HTTP 401",
    signal: "Expired",
    cause: "Session lifetime is shorter than expected",
    detail:
      "A session aged 60 seconds failed authentication. The handler expires sessions after 30 seconds, but the fixture requires 900 seconds.",
    facts: [
      "GET /tasks returned 401 for a 60-second session.",
      "The observed session lifetime is 30 seconds.",
      "The declared test contract allows 900 seconds.",
    ],
    file: "app.cjs",
    before: "const SESSION_SECONDS = 30;",
    after: "const SESSION_SECONDS = 900;",
    guard: "Confirm the approved lifetime with the identity owner.",
    test: "Session is accepted at 60 seconds",
    boundary: "Session expires at 900 seconds",
  },
  {
    app: "Inventory",
    title: "Dispatch removes twice the stock",
    stack: "Java · Spring Boot",
    nodes: ["Warehouse", "Dispatch API", "Stock ledger"],
    symptom: "HTTP 409",
    signal: "−2 units",
    cause: "A single dispatch deducts two units",
    detail:
      "The dispatch handler reduced available stock from ten to eight. The single-item contract requires a change of one unit.",
    facts: [
      "POST /dispatch returned a stock conflict.",
      "The response reports a stock change of two units.",
      "The Java handler subtracts a fixed quantity on each dispatch.",
    ],
    file: "Inventory.java",
    before: "private static final int STOCK_DELTA = 2;",
    after: "private static final int STOCK_DELTA = 1;",
    guard: "Check multi-item orders before changing production behavior.",
    test: "First dispatch leaves nine units",
    boundary: "Second dispatch leaves eight units",
  },
  {
    app: "Booking",
    title: "Room reservations time out",
    stack: "Python · FastAPI",
    nodes: ["Booking form", "Booking API", "Reservation"],
    symptom: "HTTP 504",
    signal: "Timed out",
    cause: "The reservation deadline is too short",
    detail:
      "The booking handler allows five milliseconds for a backend operation that takes about 40 milliseconds in the lab. The intended deadline is 500 milliseconds.",
    facts: [
      "POST /reserve returned a gateway timeout.",
      "The configured deadline is 5 ms.",
      "A normal reservation takes 40 ms in this example.",
    ],
    file: "app.py",
    before: "TIMEOUT_MS = 5",
    after: "TIMEOUT_MS = 500",
    guard: "Validate the deadline against the end-to-end latency budget.",
    test: "Room can be reserved",
    boundary: "A duplicate booking is rejected",
  },
];
const steps = [
  ["trace", "Trace", "Service dependencies"],
  ["agents", "Agents", "Evidence and reasoning"],
  ["code", "Patch", "Proposed code change"],
  ["qa", "Tests", "Regression checks"],
  ["review", "Review", "Human approval"],
];
const $ = (s) => document.querySelector(s);
const content = $("#content");
let selected = 0,
  stage = 0,
  result = "",
  decision = "",
  timer,
  profile = 0;
const logs = (rows) =>
  rows
    .map(
      ([label, value]) =>
        '<div class="log"><b>' + label + "</b><span>" + value + "</span></div>",
    )
    .join("");
const button = (label, action, primary = true) =>
  '<button data-action="' +
  action +
  '" class="' +
  (primary ? "primary" : "") +
  '">' +
  label +
  (primary ? icon("arrow") : "") +
  "</button>";
const head = (title, desc) =>
  '<div class="title"><div><h1>' +
  title +
  "</h1><p>" +
  desc +
  "</p></div></div>";
function flow(names, labels, failure) {
  return (
    '<div class="map">' +
    names
      .map(
        (n, i) =>
          '<div class="node ' +
          (failure && i ? "bad" : "") +
          '">' +
          icon(["web", "server", "db"][i]) +
          "<b>" +
          n +
          '</b><small class="dot">' +
          labels[i] +
          "</small></div>",
      )
      .join('<div class="edge"><i></i></div>') +
    "</div>"
  );
}
function panel(c) {
  const next = (label) =>
    '<div class="row foot"><small>Step ' +
    (stage + 1) +
    " of 5</small>" +
    button(label, "next") +
    "</div>";
  if (stage === 0)
    return (
      '<div class="dark"><div class="row"><h2>Service trace</h2><div class="legend"><span>Healthy</span><span>Failed</span></div></div>' +
      flow(c.nodes, ["Request sent", c.symptom, c.signal], true) +
      '<div class="row bottom"><span>TRACE / 0af3d9' +
      (241 + selected) +
      '</span><span>3 services</span></div></div><div class="pad"><div class="flex"><i class="flag">' +
      icon("search") +
      '</i><h2>Probable root cause</h2></div><p class="detail"><strong>' +
      c.cause +
      ".</strong> " +
      c.detail +
      "</p><details><summary>View trace evidence · 3 observations</summary>" +
      logs(c.facts.map((f, i) => ["0" + (i + 1), f])) +
      "</details>" +
      next("Explore agent analysis") +
      "</div>"
    );
  let body;
  if (stage === 1)
    body =
      '<h2>Agent analysis</h2><p class="detail">Four simulated perspectives on the same incident.</p>' +
      logs([
        ["Diagnostics", c.facts[0] + " " + c.facts[1]],
        ["Changes", c.facts[2]],
        ["Critic", c.guard],
        ["Handoff", c.cause + ". Verify the patch before seeking approval."],
      ]) +
      next("Inspect patch");
  if (stage === 2)
    body =
      '<h2>Candidate patch</h2><p class="detail">' +
      c.cause +
      ". This example changes one setting.</p><pre>" +
      c.file +
      '\n\n<span class="minus">− ' +
      c.before +
      '</span>\n<span class="plus">+ ' +
      c.after +
      "</span></pre><p>" +
      c.guard +
      "</p>" +
      next("Open regression tests");
  if (stage === 3)
    body =
      '<h2>Regression tests</h2><p class="detail">Replay the failing request and check a boundary condition. This simulation does not execute code.</p>' +
      logs([
        [result || "Pending", c.test],
        [result || "Pending", c.boundary],
      ]) +
      '<div class="row foot"><span role="status">' +
      (result === "Passed"
        ? "2 of 2 checks passed"
        : result || "Ready to simulate") +
      "</span>" +
      (result === "Passed"
        ? button("Review change", "next")
        : button("Run simulated tests", "test")) +
      "</div>";
  if (stage === 4)
    body =
      '<h2>Human review</h2><p class="detail">' +
      c.guard +
      "</p>" +
      logs([
        ["File", c.file],
        [
          "QA",
          result === "Passed"
            ? "Two simulated checks passed"
            : "Tests required",
        ],
        ["Publication", "Disabled in this portfolio"],
      ]) +
      '<div class="buttons foot">' +
      (result !== "Passed"
        ? button("Go to tests", "qa")
        : decision
          ? '<b role="status">' +
            decision +
            "</b>" +
            button("Start over", "reset", false)
          : button("Approve mock draft", "approve") +
            button("Request changes", "reject", false)) +
      '</div><p class="detail">No GitHub request, deployment or merge will be made.</p>';
  return '<div class="pad">' + body + "</div>";
}
function lab() {
  const c = cases[selected];
  return (
    '<div class="title"><div><h1>' +
    c.title +
    '</h1><p class="flex"><span class="status">' +
    (selected ? "P2 · High" : "P1 · Critical") +
    "</span>INC-" +
    (1042 + selected) +
    " <span> / </span>" +
    c.stack +
    '</p></div><div class="buttons"><select aria-label="Switch incident">' +
    cases
      .map(
        (item, i) =>
          '<option value="' +
          i +
          '" ' +
          (i === selected ? "selected" : "") +
          ">" +
          item.app +
          " incident</option>",
      )
      .join("") +
    "</select>" +
    button(icon("reset") + " Reset", "reset", false) +
    '</div></div><div class="grid"><aside class="card rail"><h2>Investigation steps</h2><div class="steps">' +
    steps
      .map(
        ([k, n, d], i) =>
          '<button class="step" data-stage="' +
          i +
          '" ' +
          (stage === i ? 'aria-current="step"' : "") +
          "><i>" +
          icon(k) +
          "</i><span><b>" +
          n +
          "</b><small>" +
          d +
          "</small></span></button>",
      )
      .join("") +
    '</div><p class="hint">Follow the simulated case or <a href="#repair">try a real bug fix →</a>.</p></aside><section id="panel" class="card" tabindex="-1">' +
    panel(c) +
    "</section></div>"
  );
}
function analytics() {
  const [n, p50, p95, read] = [
    [33, 3867, 4670, 111],
    [12, 6404, 8223, 131],
    [12, 6158, 6469, 160],
  ][profile];
  return (
    head(
      "Pilot analytics",
      "Recorded local benchmarks · Synthetic release investigations on 16 logical CPUs and 7.63 GiB of Docker memory.",
    ) +
    '<div class="cards">' +
    [
      ["60 / 60", "Cases reviewed"],
      ["11", "Test organizations"],
      ["14.52 s", "Slowest recovery case"],
    ]
      .map(
        ([v, l]) =>
          '<div class="card pad"><strong>' +
          v +
          "</strong><p>" +
          l +
          "</p></div>",
      )
      .join("") +
    '</div><section class="card pad"><div class="row"><h2>Latency by workload</h2><select aria-label="Workload">' +
    ["3 users · 2 workers", "4 users · 1 worker · A", "4 users · 1 worker · B"]
      .map(
        (x, i) =>
          '<option value="' +
          i +
          '" ' +
          (profile === i ? "selected" : "") +
          ">" +
          x +
          "</option>",
      )
      .join("") +
    "</select></div>" +
    [
      ["Investigation p50", p50],
      ["Investigation p95", p95],
      ["Dashboard p95", read],
    ]
      .map(
        ([k, v]) =>
          '<div class="metric">' +
          k +
          '<meter aria-label="' +
          k +
          '" min="0" max="9000" value="' +
          v +
          '"></meter><b>' +
          v +
          " ms</b></div>",
      )
      .join("") +
    "<p>" +
    n +
    " steady-state investigations. Three additional cases were submitted during a worker outage. Results are short-run measurements. The workloads differ and do not establish production capacity.</p></section>"
  );
}
function architecture() {
  return (
    head(
      "System architecture",
      "Inside the self-hosted application that inspired this browser simulation.",
    ) +
    '<section class="card"><div class="dark"><h2>Request and data flow</h2>' +
    flow(
      ["Dashboard", "API", "Storage"],
      ["Next.js", "FastAPI", "PostgreSQL"],
      false,
    ) +
    '</div><div class="pad">' +
    logs([
      [
        "Access",
        "Nginx terminates HTTPS. Keycloak authenticates users and Open Policy Agent checks role permissions.",
      ],
      [
        "Signals",
        "Scoped OpenTelemetry spans connect application failures to services and incident records.",
      ],
      [
        "Workers",
        "Temporal queues investigations. Workers gather evidence and coordinate specialist agents.",
      ],
      [
        "Inference",
        "Optional local Ollama models answer knowledge questions and propose bounded fixes.",
      ],
      [
        "Review",
        "Tests run in an isolated sandbox. Publishing a draft pull request requires human approval and separately configured GitHub access.",
      ],
    ]) +
    "</div></section>"
  );
}
function reset() {
  clearTimeout(timer);
  stage = 0;
  result = decision = "";
}
function render(focus = false) {
  const tab = ["analytics", "architecture", "repair"].includes(
    location.hash.slice(1),
  )
    ? location.hash.slice(1)
    : "investigation";
  document
    .querySelectorAll("nav a")
    .forEach((a) =>
      a.hash === "#" + tab
        ? a.setAttribute("aria-current", "page")
        : a.removeAttribute("aria-current"),
    );
  $("#mode").textContent =
    tab === "repair"
      ? "Real package defect · Browser checks"
      : tab === "analytics"
        ? "Recorded pilot measurements"
        : tab === "architecture"
          ? "Self-hosted system overview"
          : "Simulated incidents · No external actions";
  if (tab === "repair") {
    repairLab.mount(content);
    return;
  }
  content.innerHTML =
    tab === "analytics"
      ? analytics()
      : tab === "architecture"
        ? architecture()
        : lab();
  if (focus && $("#panel")) $("#panel").focus({ preventScroll: true });
}
content.onchange = (e) => {
  if (e.target.tagName !== "SELECT") return;
  if (location.hash === "#analytics") profile = Number(e.target.value);
  else {
    selected = Number(e.target.value);
    reset();
  }
  render();
  $("main select").focus({ preventScroll: true });
};
content.onclick = (e) => {
  const b = e.target.closest("button");
  if (!b || location.hash === "#repair") return;
  const a = b.dataset.action;
  if (b.dataset.stage !== undefined) stage = Number(b.dataset.stage);
  if (a === "reset") reset();
  if (a === "next") stage++;
  if (a === "qa") stage = 3;
  if (a === "test" && !result) {
    result = "Running…";
    timer = setTimeout(() => {
      result = "Passed";
      if (stage === 3 && $("#panel")) render(true);
    }, 850);
  }
  if (result === "Passed" && !decision) {
    if (a === "approve") decision = "Mock draft approved locally";
    if (a === "reject") decision = "Changes requested locally";
  }
  render(true);
  if (innerWidth < 761 && $("#panel").getBoundingClientRect().top < 0)
    $("#panel").scrollIntoView();
};
window.onhashchange = () => {
  render();
  window.scrollTo(0, 0);
};
const dialog = $("#movies"),
  video = $("video");
function clip(id) {
  video.src = "./" + id + ".webm";
  $("#transcript").textContent =
    id === "setup"
      ? "Choose New organization, enter your workspace details, then select New incident from Overview."
      : "Open a sample release case, start the investigation, then compare the verdict with the evidence.";
  document.querySelectorAll("[data-clip]").forEach((b) => {
    b.classList.toggle("primary", b.dataset.clip === id);
    b.setAttribute("aria-pressed", String(b.dataset.clip === id));
  });
  video.play().catch(() => {});
}
$("#tour").onclick = () => {
  dialog.showModal();
  clip("setup");
};
dialog.onclick = (e) => {
  if (e.target.dataset.clip) clip(e.target.dataset.clip);
};
dialog.onclose = () => video.pause();
render();
