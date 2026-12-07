// The page of stats.weekwise.dev: reads /api/usage and draws it. Every name in the data comes
// from MCP clients, so it is set as text, never as HTML.

const SVG = "http://www.w3.org/2000/svg";
const numbers = new Intl.NumberFormat("en");
const tooltip = document.getElementById("tooltip");

function element(id) {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} is missing`);
  return found;
}

function svg(name, attributes) {
  const node = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  return node;
}

function showTooltip(event, text) {
  if (!tooltip) return;
  tooltip.textContent = text;
  tooltip.hidden = false;
  const { width, height } = tooltip.getBoundingClientRect();
  const x = Math.min(event.clientX + 12, window.innerWidth - width - 8);
  const y = event.clientY - height - 12 < 8 ? event.clientY + 16 : event.clientY - height - 12;
  tooltip.style.left = `${x}px`;
  tooltip.style.top = `${y}px`;
}

function hideTooltip() {
  if (tooltip) tooltip.hidden = true;
}

const sum = (counts) => counts.reduce((total, { count }) => total + count, 0);
const countOf = (counts, ...names) => sum(counts.filter(({ name }) => names.includes(name)));

/** "2026-12-07 08:00:00" (UTC) as a short label of its bucket. */
function bucketLabel(start, bucket) {
  const date = new Date(`${start.replace(" ", "T")}Z`);
  return bucket === "hour"
    ? date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** A clean axis maximum, at least the largest value, whose quarters are round numbers too. */
function niceMax(value) {
  if (value <= 4) return 4;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 1.2, 1.6, 2, 2.4, 4, 6, 8, 10].find((factor) => factor * power >= value) ?? 10;
  return step * power;
}

function drawTimeline(usage) {
  const host = element("timeline");
  host.replaceChildren();
  element("timeline-title").textContent = usage.bucket === "hour" ? "Messages per hour" : "Messages per day";

  const width = Math.max(host.clientWidth, 320);
  const height = 220;
  const margin = { top: 8, right: 4, bottom: 22, left: 36 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const max = niceMax(Math.max(...usage.timeline.map(({ count }) => count), 0));
  const chart = svg("svg", { viewBox: `0 0 ${width} ${height}`, role: "img", "aria-label": "Messages over time" });

  for (let i = 0; i <= 4; i++) {
    const value = (max / 4) * i;
    const y = margin.top + plotHeight - (value / max) * plotHeight;
    chart.append(svg("line", { class: "grid-line", x1: margin.left, x2: width - margin.right, y1: y, y2: y }));
    const tick = svg("text", { class: "tick", x: margin.left - 6, y: y + 4, "text-anchor": "end" });
    tick.textContent = numbers.format(value);
    chart.append(tick);
  }

  const slot = plotWidth / usage.timeline.length;
  const barWidth = Math.max(2, Math.min(24, slot - 2));
  const labelEvery = Math.ceil(usage.timeline.length / Math.floor(plotWidth / 56));
  usage.timeline.forEach(({ start, count }, i) => {
    const x = margin.left + i * slot + (slot - barWidth) / 2;
    const barHeight = (count / max) * plotHeight;
    const baseline = margin.top + plotHeight;
    const label = bucketLabel(start, usage.bucket);
    // a hit area the height of the plot: thin and empty columns are hoverable too
    const hit = svg("rect", {
      class: "hit",
      x: margin.left + i * slot,
      y: margin.top,
      width: slot,
      height: plotHeight,
    });
    hit.addEventListener("pointermove", (event) => showTooltip(event, `${label} · ${numbers.format(count)}`));
    hit.addEventListener("pointerleave", hideTooltip);
    chart.append(hit);
    if (count > 0) {
      // rounded at the data end, square at the baseline
      const r = Math.min(4, barWidth / 2, barHeight);
      const top = baseline - barHeight;
      chart.append(
        svg("path", {
          class: "column",
          "pointer-events": "none",
          d: `M${x},${baseline} V${top + r} Q${x},${top} ${x + r},${top} H${x + barWidth - r} Q${x + barWidth},${top} ${x + barWidth},${top + r} V${baseline} Z`,
        })
      );
    }
    if (i % labelEvery === 0 || i === usage.timeline.length - 1) {
      const tick = svg("text", { class: "tick", x: x + barWidth / 2, y: height - 6, "text-anchor": "middle" });
      tick.textContent = label;
      chart.append(tick);
    }
  });
  host.append(chart);

  const table = element("timeline-table");
  table.replaceChildren(
    ...usage.timeline.map(({ start, count }) => {
      const row = document.createElement("tr");
      const name = document.createElement("th");
      name.textContent = `${start} UTC`;
      const value = document.createElement("td");
      value.textContent = numbers.format(count);
      row.append(name, value);
      return row;
    })
  );
}

function drawBars(id, counts, { label = (name) => name, critical = () => false } = {}) {
  const list = element(id);
  if (counts.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "Nothing in this period";
    list.replaceChildren(empty);
    return;
  }
  const max = Math.max(...counts.map(({ count }) => count));
  list.replaceChildren(
    ...counts.slice(0, 15).map(({ name, count }) => {
      const item = document.createElement("li");
      const title = document.createElement("span");
      title.className = "name";
      title.textContent = label(name);
      title.title = label(name);
      const track = document.createElement("span");
      track.className = "track";
      const bar = document.createElement("span");
      bar.className = critical(name) ? "bar critical" : "bar";
      bar.style.width = `${(count / max) * 80}%`;
      const value = document.createElement("span");
      value.className = "count";
      value.textContent = numbers.format(count);
      track.append(bar, value);
      item.append(title, track);
      item.addEventListener("pointermove", (event) => showTooltip(event, `${label(name)} · ${numbers.format(count)}`));
      item.addEventListener("pointerleave", hideTooltip);
      return item;
    })
  );
}

const isError = (status) => Number(status) >= 400;

function draw(usage) {
  element("total-messages").textContent = numbers.format(sum(usage.methods));
  element("total-tools").textContent = numbers.format(countOf(usage.methods, "tools/call"));
  element("total-connections").textContent = numbers.format(countOf(usage.methods, "initialize", "server/discover"));
  element("total-errors").textContent = numbers.format(sum(usage.statuses.filter(({ name }) => isError(name))));
  drawTimeline(usage);
  drawBars("tools", usage.tools);
  drawBars("clients", usage.clients);
  drawBars("apps", usage.apps ?? [], { critical: (name) => !name.endsWith(" · yes") });
  drawBars("methods", usage.methods);
  drawBars("statuses", usage.statuses, { label: (name) => name || "—", critical: isError });
}

let current;

async function load(days) {
  const status = element("status");
  for (const button of document.querySelectorAll(".periods button")) {
    button.setAttribute("aria-pressed", String(button.dataset.days === String(days)));
  }
  history.replaceState(null, "", `?days=${days}`);
  status.textContent = "Loading…";
  try {
    const response = await fetch(`/api/usage?days=${days}`);
    if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
    current = await response.json();
    status.textContent = "";
    draw(current);
  } catch (error) {
    status.textContent = `Could not load the usage: ${error instanceof Error ? error.message : String(error)}`;
  }
}

for (const button of document.querySelectorAll(".periods button")) {
  button.addEventListener("click", () => void load(Number(button.dataset.days)));
}
window.addEventListener("resize", () => current && drawTimeline(current));

const requested = Number(new URLSearchParams(location.search).get("days"));
void load([1, 7, 30, 90].includes(requested) ? requested : 7);
