import { renderDrawer, openDrawer, closeDrawer, getOpenGateId, isDrawerOpen, getDrawerScrollTop, setDrawerScrollTop } from "./drawer.js";
import { forDisplay } from "./render-core.js";
import { renderGraph, renderTimeline } from "./graph.js";
import { renderLinkList } from "./links.js";
import type { ConsoleGate, ConsoleProjection } from "./types.js";

const THEME_STORAGE_KEY = "flow-console-theme";

// ---------------------------------------------------------------------------
// Live-update state
// ---------------------------------------------------------------------------

let _liveIndicatorEl: HTMLElement | null = null;
let _liveConnected = false;

function setLiveStatus(connected: boolean) {
  _liveConnected = connected;
  if (!_liveIndicatorEl) return;
  _liveIndicatorEl.dataset.connected = connected ? "true" : "false";
  const dot = _liveIndicatorEl.querySelector<HTMLElement>(".live-dot");
  const label = _liveIndicatorEl.querySelector<HTMLElement>(".live-label");
  if (dot) dot.className = `live-dot ${connected ? "live-dot-on" : "live-dot-off"}`;
  if (label) label.textContent = connected ? "live" : "disconnected";
  _liveIndicatorEl.setAttribute("title", connected ? "Live updates active" : "Disconnected — reconnecting…");
}

function createLiveIndicator(): HTMLElement {
  const el = document.createElement("div");
  el.className = "live-indicator";
  el.dataset.testid = "live-indicator";
  el.dataset.connected = _liveConnected ? "true" : "false";
  el.setAttribute("aria-live", "polite");
  el.setAttribute("title", _liveConnected ? "Live updates active" : "Connecting…");

  const dot = document.createElement("span");
  dot.className = `live-dot ${_liveConnected ? "live-dot-on" : "live-dot-off"}`;
  dot.setAttribute("aria-hidden", "true");

  const label = document.createElement("span");
  label.className = "live-label";
  label.textContent = _liveConnected ? "live" : "disconnected";

  el.append(dot, label);
  _liveIndicatorEl = el;
  return el;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function text(value: string, className?: string) {
  const node = document.createElement("span");
  if (className) node.className = className;
  node.textContent = value;
  return node;
}

function badge(value: string, modClass?: string) {
  const b = document.createElement("span");
  b.className = `badge${modClass ? ` ${modClass}` : ""}`;
  b.textContent = value;
  return b;
}

function getStatusClass(status: string | null) {
  if (!status) return "status-unknown";
  return `status-${status.replace(/\s+/g, "-").toLowerCase()}`;
}

function resolvedTheme(): "dark" | "light" {
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === "dark" || stored === "light") return stored;
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function applyTheme(theme: "dark" | "light") {
  const html = document.documentElement;
  html.setAttribute("data-theme", theme === "light" ? "light" : "dark");
}

function renderThemeToggle(): HTMLButtonElement {
  const btn = document.createElement("button");
  btn.className = "theme-toggle";
  btn.setAttribute("aria-label", "Toggle light/dark theme");
  btn.setAttribute("title", "Toggle theme");

  const update = () => {
    const current = resolvedTheme();
    btn.textContent = current === "dark" ? "☀" : "☾";
    btn.setAttribute("aria-pressed", current === "dark" ? "false" : "true");
  };
  update();

  btn.addEventListener("click", () => {
    const next = resolvedTheme() === "dark" ? "light" : "dark";
    localStorage.setItem(THEME_STORAGE_KEY, next);
    applyTheme(next);
    update();
  });
  return btn;
}

function renderBrand(): HTMLElement {
  const brand = document.createElement("div");
  brand.className = "header-brand";
  brand.dataset.testid = "flow-console-brand";

  // Flow product mark, vendored from @kontourai/ui (icons/flow.svg).
  // Drawn as a CSS mask (styles.css) so the monochrome mark takes the text
  // color of whatever canvas it sits on.
  const mark = document.createElement("span");
  mark.className = "header-brand-mark product-icon product-icon-flow";
  mark.setAttribute("aria-hidden", "true");

  const name = document.createElement("span");
  name.className = "header-brand-name";
  name.textContent = "Flow Console";

  brand.append(mark, name);
  return brand;
}

function renderHeader(projection: ConsoleProjection) {
  const header = document.createElement("header");
  header.className = "console-header";

  const brand = renderBrand();

  const eyebrow = document.createElement("span");
  eyebrow.className = "eyebrow";
  eyebrow.textContent = projection.definition.title ?? projection.definition.description ?? "Flow Console";

  const subject = document.createElement("h1");
  subject.className = "header-subject";
  subject.textContent = projection.run.subject ?? projection.run.run_id;

  const statusRow = document.createElement("div");
  statusRow.className = "header-status-row";

  const statusBadge = document.createElement("span");
  const runStatus = projection.run.status ?? "unknown";
  statusBadge.className = `status-hero ${getStatusClass(runStatus)}`;
  statusBadge.dataset.testid = "flow-console-status";
  statusBadge.textContent = runStatus;

  const step = projection.steps.find((s) => s.id === projection.current_step);
  const stepLabel = step?.label ?? projection.current_step ?? "—";
  const stepSpan = document.createElement("span");
  stepSpan.className = "header-step";
  stepSpan.textContent = `at ${stepLabel}`;

  statusRow.append(statusBadge, stepSpan);

  const headerMain = document.createElement("div");
  headerMain.className = "header-main";
  const toolbar = document.createElement("div");
  toolbar.className = "run-toolbar";
  toolbar.append(brand, createLiveIndicator(), renderThemeToggle());
  if (eyebrow.textContent && eyebrow.textContent !== brand.textContent) headerMain.append(eyebrow);
  headerMain.append(subject, statusRow);

  if (projection.next_action) {
    const nextAction = document.createElement("div");
    nextAction.className = "header-next-action";
    nextAction.append(text("Next: ", "next-label"), text(projection.next_action));
    headerMain.append(nextAction);
  }

  // Collapsed metadata row
  const metaDetails = document.createElement("details");
  metaDetails.className = "run-meta-details";
  const metaSummary = document.createElement("summary");
  metaSummary.textContent = "Run details";
  const metaGrid = document.createElement("dl");
  metaGrid.className = "run-meta-grid";

  const addMeta = (label: string, value: string | null | undefined) => {
    if (!value) return;
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value;
    metaGrid.append(dt, dd);
  };

  addMeta("Run ID", projection.run.run_id);
  addMeta("Updated", projection.run.updated_at);
  addMeta("Continuation", projection.continuation);

  metaDetails.append(metaSummary, metaGrid);
  headerMain.append(metaDetails);

  header.append(toolbar, headerMain);
  return header;
}

function renderLinks(projection: ConsoleProjection) {
  const section = document.createElement("section");
  section.className = "links-panel";
  section.dataset.testid = "flow-console-links";
  const title = document.createElement("h2");
  title.textContent = "Links";
  section.append(title, renderLinkList(projection.external_links));
  return section;
}

// ---------------------------------------------------------------------------
// Re-render with UI state preservation
// ---------------------------------------------------------------------------

function renderApp(source: ConsoleProjection) {
  const projection = forDisplay(source);
  // Snapshot UI state before tearing down
  const prevOpenGateId = getOpenGateId();
  const drawerWasOpen = isDrawerOpen();
  const drawerScroll = getDrawerScrollTop();

  // Skip re-render if drawer has text selection focus — don't disrupt user
  if (drawerWasOpen) {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && sel.toString().length > 0) {
      const drawerEl = document.querySelector(".drawer");
      if (drawerEl && drawerEl.contains(sel.getRangeAt(0).startContainer)) {
        return;
      }
    }
  }

  const root = document.querySelector<HTMLDivElement>("#app");
  if (!root) return;
  document.title = `${projection.run.run_id} | Flow Console`;
  root.replaceChildren();
  root.append(renderHeader(projection));

  const main = document.createElement("main");
  main.className = "console-layout";
  const left = document.createElement("div");
  left.className = "primary-flow";
  const graph = renderGraph(projection, (gate: ConsoleGate) => openDrawer(gate, projection));
  const timeline = renderTimeline(projection);
  for (const [panel, label] of [[graph, "Workflow"], [timeline, "Run history"]] as const) {
    const heading = document.createElement("h2");
    heading.textContent = label;
    panel.prepend(heading);
  }
  left.append(graph, timeline, renderLinks(projection));

  const drawer = renderDrawer(projection);
  main.append(left);
  root.append(main, drawer);

  // Restore drawer if it was open and the gate still exists in the new projection
  if (drawerWasOpen && prevOpenGateId) {
    const updatedGate = projection.gates.find((g) => g.id === prevOpenGateId);
    if (updatedGate) {
      openDrawer(updatedGate, projection);
      // Restore scroll position after paint
      requestAnimationFrame(() => {
        setDrawerScrollTop(drawerScroll);
      });
    }
  }
}

// ---------------------------------------------------------------------------
// SSE / live updates
// ---------------------------------------------------------------------------

const SSE_MAX_BACKOFF_MS = 30_000;

function startLiveUpdates() {
  let backoff = 1000;
  let es: EventSource | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;
  // EventSource callbacks can be queued after close(), particularly across the
  // back/forward cache lifecycle. Pair every source with a generation so a
  // callback from an earlier connection can never act on its replacement.
  let generation = 0;

  function connect() {
    if (stopped) return;
    reconnectTimer = null;
    const sourceGeneration = ++generation;
    const previousSource = es;
    // Invalidate callbacks before closing the old source. Some EventSource
    // implementations may still dispatch already-queued callbacks from it.
    es = null;
    try { previousSource?.close(); } catch { /* ignore */ }

    const source = new EventSource("/api/stream");
    es = source;
    const isCurrent = () => !stopped && generation === sourceGeneration && es === source;

    source.addEventListener("open", () => {
      if (!isCurrent()) return;
      backoff = 1000;
      setLiveStatus(true);
    });

    source.addEventListener("projection", (event: MessageEvent) => {
      if (!isCurrent()) return;
      try {
        const projection = JSON.parse(event.data) as ConsoleProjection;
        renderApp(projection);
      } catch { /* malformed payload — skip */ }
    });

    source.addEventListener("error", () => {
      if (!isCurrent()) return;
      setLiveStatus(false);
      es = null;
      try { source.close(); } catch { /* ignore */ }
      // Exponential backoff with cap
      const delay = backoff;
      backoff = Math.min(backoff * 2, SSE_MAX_BACKOFF_MS);
      reconnectTimer = setTimeout(() => {
        if (!stopped && generation === sourceGeneration && es === null) connect();
      }, delay);
    });
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    // Make queued callbacks from the just-closed source inert before cleanup.
    generation += 1;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    const source = es;
    es = null;
    try { source?.close(); } catch { /* ignore */ }
    setLiveStatus(false);
  }

  window.addEventListener("pagehide", stop);
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted || !stopped) return;
    stopped = false;
    backoff = 1000;
    connect();
  });
  connect();
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------

async function boot() {
  // Apply theme before rendering to avoid flash
  applyTheme(resolvedTheme());

  const root = document.querySelector<HTMLDivElement>("#app");
  try {
    const response = await fetch("/api/projection", { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error(`projection request failed: ${response.status}`);
    renderApp((await response.json()) as ConsoleProjection);
    // Start live updates only after initial render succeeds
    startLiveUpdates();
  } catch (error) {
    if (root) {
      root.innerHTML = "";
      const wrap = document.createElement("div");
      wrap.className = "empty-state error-state";
      const icon = document.createElement("span");
      icon.className = "empty-icon";
      icon.textContent = "⚠";
      const msg = document.createElement("p");
      msg.className = "empty-message";
      msg.textContent = error instanceof Error ? error.message : String(error);
      const hint = document.createElement("p");
      hint.className = "empty-hint";
      hint.textContent = "flow console --run <run-id>  to retry with a valid run";
      wrap.append(icon, msg, hint);
      root.append(wrap);
    }
  }
}

void boot();
// expose closeDrawer for inline handler
(window as unknown as Record<string, unknown>).closeDrawer = closeDrawer;
