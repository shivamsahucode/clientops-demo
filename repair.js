// Numeric formatting adapted from ms 2.1.3. See ms-LICENSE.txt.
const repairLab = (() => {
  const units = [
    [86400000, "day"],
    [3600000, "hour"],
    [60000, "minute"],
    [1000, "second"],
  ];
  function format(ms, patched) {
    const msAbs = Math.abs(ms);
    const unit = units.find(([n]) => msAbs >= n);
    if (!unit) return ms + " ms";
    const [n, name] = unit;
    const isPlural = patched
      ? Math.abs(Math.round(ms / n)) !== 1
      : msAbs >= n * 1.5;
    return Math.round(ms / n) + " " + name + (isPlural ? "s" : "");
  }
  function run(offsets, patched) {
    let passed = 0,
      total = 0;
    for (const [scale] of units)
      for (const sign of [-1, 1])
        for (const offset of offsets) {
          total++;
          const input = sign * (scale * 1.5 + offset);
          const [n, name] = units.find(
            ([threshold]) => Math.abs(input) >= threshold,
          );
          const expected = Math.round(input / n);
          const suffix = expected === 1 || expected === -1 ? "" : "s";
          if (format(input, patched) === expected + " " + name + suffix)
            passed++;
        }
    return { passed, total };
  }
  const samples = [
    [-1500, "−1.5 seconds"],
    [-90000, "−1.5 minutes"],
    [-5400000, "−1.5 hours"],
    [1500, "+1.5 seconds"],
  ];
  function show() {
    const input = document.querySelector("#duration");
    const valid =
      input.validity.valid && Number.isSafeInteger(input.valueAsNumber);
    const ms = input.valueAsNumber;
    document.querySelector("#original").textContent = valid
      ? format(ms, false)
      : "—";
    document.querySelector("#patched").textContent = valid
      ? format(ms, true)
      : "—";
    document.querySelector("#comparison").textContent = !valid
      ? "Enter a whole number between −1 billion and 1 billion."
      : format(ms, false) === format(ms, true)
        ? "Both versions agree on this input."
        : "The patch changes the unit ending while preserving the rounded number.";
    document
      .querySelectorAll("[data-ms]")
      .forEach((b) =>
        b.setAttribute(
          "aria-pressed",
          String(valid && Number(b.dataset.ms) === ms),
        ),
      );
  }
  function mount(el) {
    el.innerHTML = `<div class="title"><div><h1>Autonomous repair lab</h1><p>Five open-source releases tested · Two defects reproduced · One candidate passed automated checks</p></div><span class="pill">Phase 36</span></div>
    <div class="repair-grid">
    <section class="card">
    <div class="dark">
      <div class="row"><h2>Duration formatting</h2><a class="source36" href="https://github.com/vercel/ms/tree/1c6264b795492e8fdecbc82cb8802fcfbfc08d26">ms 2.1.3 ↗</a></div>
      <div class="compare36" aria-live="polite"><div><small>Original output</small><strong id="original"></strong></div><div><small>Patched output</small><strong id="patched"></strong></div></div>
      <p id="comparison"></p>
    </div>
    <div class="pad">
    <label for="duration"><b>Try a duration in milliseconds</b></label>
    <input id="duration" type="number" step="1" min="-1000000000" max="1000000000" required value="-1500">
    <div class="buttons samples36">${samples.map(([n, label]) => '<button data-ms="' + n + '">' + label + "</button>").join("")}</div>
    <h2>Why the original failed</h2>
    <p class="detail">JavaScript rounds −1.5 to −1. The formatter chose the plural using the unrounded magnitude, so the number and its unit disagreed. The candidate checks the rounded value.</p>
    <pre aria-label="Verified change"><span class="minus">− var isPlural = msAbs &gt;= n * 1.5;</span>
<span class="plus">+ var isPlural = Math.abs(Math.round(ms / n)) !== 1;</span></pre>
    <small>Adapted numeric formatter · <a href="./ms-LICENSE.txt">MIT license</a> · Human review pending</small>
    </div></section>
    <aside class="card pad">
    <h2>Run the checks</h2>
    <p class="detail">Compare both formatters on the same 88 inputs used in the lab. This runs JavaScript in your browser.</p>
    <button class="primary" id="run36">Run 88 checks</button>
    <div id="scores36" role="status"></div>
    <div class="record36"><h3>Recorded local experiment</h3>
    <ol><li>The original release passed its existing tests.</li><li>Independent checks isolated a failure at −1,500 ms.</li><li>Local Qwen 3.5 9B proposed the one-line change without a reference patch.</li><li>Fresh Docker containers verified the reproduction, upstream tests, 48 discovery inputs and 40 held-out inputs.</li></ol>
    <p>This site runs no model or containers. The patch has not been submitted upstream.</p></div>
    </aside></div>
    <section class="card pad outcomes36"><h2>Other release results</h2>
    <details><summary>bytes 3.1.0 · Defect reproduced, repair escalated</summary>
    <p class="detail">With four fixed decimals and comma grouping, one byte appeared as <code>0.0,010KB</code> instead of <code>0.0010KB</code>. No proposal passed verification. The same checks passed on bytes 3.1.2.</p>
    <a href="https://github.com/visionmedia/bytes.js/tree/49ac709cb210af60e35957c069bb2cd07f335cfd">Inspect the original release ↗</a></details>
    <details><summary>postgres-date 1.0.4 and 1.0.7 · No failure observed</summary><p class="detail">Both releases passed their adapted upstream suites and 105 timestamp comparisons each. The checks cover selected dates, years and time zone offsets.</p></details>
    <p>These were exploratory tests on pinned releases. The behavior rules and prompts were refined during development. The sample is too small to estimate a general repair success rate.</p></section>`;
    const input = el.querySelector("#duration");
    input.oninput = show;
    el.querySelectorAll("[data-ms]").forEach(
      (b) =>
        (b.onclick = () => {
          input.value = b.dataset.ms;
          show();
        }),
    );
    el.querySelector("#run36").onclick = () => {
      const scores = el.querySelector("#scores36");
      scores.innerHTML =
        '<div class="score36"><b>Inputs</b><b>Original</b><b>Patched</b></div>';
      for (const [label, offsets] of [
        ["Discovery", [-1, 0, 1, 499, 500, 501]],
        ["Held-out", [-250, -50, 50, 250, 750]],
      ]) {
        const a = run(offsets, false),
          b = run(offsets, true);
        scores.insertAdjacentHTML(
          "beforeend",
          '<div class="score36"><span>' +
            label +
            "</span><span>" +
            a.passed +
            " / " +
            a.total +
            "</span><strong>" +
            b.passed +
            " / " +
            b.total +
            "</strong></div>",
        );
      }
      el.querySelector("#run36").textContent = "Run again";
    };
    show();
  }
  return { mount };
})();
