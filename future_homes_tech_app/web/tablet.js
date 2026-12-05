// Future Homes Tech tablet dashboard: the approved Shelly Wall Display XL
// layout, adapted to any tablet viewport. This file is the shell: display
// detection, the layout engine, navigation, the room picker and the header.
// Each dashboard card is filled in by later updates using the App's own API.

import { connectHost } from "./tablet-host.js";

const STORAGE = { page: "fht.tablet.page", room: "fht.tablet.room" };
// The room a tablet starts on until someone picks another; then it keeps that one.
const DEFAULT_ROOM = "Kitchen";

const ICONS = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 9.8V20h13V9.8"/><path d="M10 20v-5.5h4V20"/>',
  layers: '<path d="m12 3 9 4.6-9 4.6-9-4.6Z"/><path d="m3 12.2 9 4.6 9-4.6"/><path d="m3 16.6 9 4.6 9-4.6"/>',
  door: '<path d="M5 21V4.5L14 3v18"/><path d="M14 5h5v16"/><path d="M3 21h18"/><path d="M11 12.5v.01"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6Z"/><path d="m8.8 12 2.2 2.2 4.3-4.4"/>',
  camera: '<rect x="2.5" y="6.5" width="13" height="11" rx="2"/><path d="m15.5 10.5 6-3.5v10l-6-3.5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><path d="M12 14.5v2.5"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 9.5h17M8 3v4M16 3v4"/><path d="M7.5 13h1M11.5 13h1M15.5 13h1M7.5 16.5h1M11.5 16.5h1"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M21.2 12h-2.4M5.2 12H2.8M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7M18.5 18.5l-1.7-1.7M7.2 7.2 5.5 5.5"/><circle cx="12" cy="12" r="6.6"/>',
  users: '<circle cx="9" cy="8" r="3.6"/><path d="M2.5 20c.6-3.6 3.2-5.6 6.5-5.6s5.9 2 6.5 5.6"/><path d="M15.5 4.6a3.4 3.4 0 0 1 0 6.6"/><path d="M18 14.8c2 .7 3.2 2.4 3.5 5.2"/>',
  sliders: '<path d="M3 6h11M18 6h3M3 12h4M11 12h10M3 18h13M20 18h1"/><circle cx="16" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  sofa: '<path d="M4 11V8.5A2.5 2.5 0 0 1 6.5 6h11A2.5 2.5 0 0 1 20 8.5V11"/><path d="M2.5 13a2 2 0 0 1 4 0v1.5h11V13a2 2 0 0 1 4 0v4.5h-19Z"/><path d="M5 17.5V19M19 17.5V19"/>',
  chevronDown: '<path d="m6 9.5 6 6 6-6"/>',
  chevronRight: '<path d="m9.5 6 6 6-6 6"/>',
  chevronLeft: '<path d="m14.5 6-6 6 6 6"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2.2M12 19.8V22M2 12h2.2M19.8 12H22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/>',
  wifi: '<path d="M2.5 9a14 14 0 0 1 19 0"/><path d="M5.8 12.4a9.2 9.2 0 0 1 12.4 0"/><path d="M9 15.7a4.6 4.6 0 0 1 6 0"/><circle cx="12" cy="19" r="1.1"/>',
  wifiOff: '<path d="M3 3l18 18"/><path d="M8.5 5.4A14 14 0 0 1 21.5 9M2.5 9a14 14 0 0 1 3-2.1"/><path d="M9 15.7a4.6 4.6 0 0 1 6 0"/><circle cx="12" cy="19" r="1.1"/>',
  power: '<path d="M12 3v8"/><path d="M6.4 6.6a8 8 0 1 0 11.2 0"/>',
  menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  music: '<path d="M9 18V5.5l11-2.2V16"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>',
  tv: '<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
  bulb: '<path d="M9 17.5h6M10 21h4"/><path d="M12 2.8a6.2 6.2 0 0 0-3.6 11.3c.4.3.6.8.6 1.3v.6h6v-.6c0-.5.2-1 .6-1.3A6.2 6.2 0 0 0 12 2.8Z"/>',
  shades: '<rect x="4" y="3" width="16" height="3" rx="1"/><path d="M5 6v13h14V6"/><path d="M5 9.5h14M5 13h14M5 16.5h14"/>',
  thermo: '<path d="M14 14.6V5a2 2 0 0 0-4 0v9.6a4 4 0 1 0 4 0Z"/><path d="M12 9v7.5"/>',
  expand: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  play: '<path d="M8 5.5v13l10.5-6.5Z"/>',
  exit: '<path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14"/><path d="M10 16.5 5.5 12 10 7.5M5.5 12H15"/>',
  menuOpen: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
};

const NAV = [
  { id: "dashboard", label: "Dashboard", icon: "home" },
  { id: "scenes", label: "Scenes", icon: "layers" },
  { id: "rooms", label: "Rooms", icon: "door" },
  { id: "security", label: "Security", icon: "shield", children: [
    { id: "cameras", label: "Cameras", icon: "camera" },
    { id: "arm", label: "Arm / Disarm", icon: "lock" },
  ] },
  { id: "schedules", label: "Schedules", icon: "calendar" },
  { id: "automation", label: "Automation", icon: "gear" },
  { id: "users", label: "User & Access", icon: "users" },
  { id: "settings", label: "Settings", icon: "sliders" },
];
const PAGES = new Map(NAV.flatMap((item) => [item, ...(item.children || [])]).map((item) => [item.id, item]));

const $ = (id) => document.getElementById(id);
const store = {
  get(key) { try { return localStorage.getItem(key); } catch (_error) { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch (_error) { /* private mode */ } },
};

function icon(name, extraClass = "") {
  return `<svg class="ico-svg ${extraClass}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name] || ""}</svg>`;
}
function hydrateIcons(root = document) {
  for (const node of root.querySelectorAll("[data-icon]")) node.innerHTML = icon(node.dataset.icon);
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}

// ---------------------------------------------------------------------------
// Display detection. Everything is measured in CSS pixels from the viewport
// and feature queries, never from the device name or user agent, so a dense
// tablet screen never gets a desktop layout because of its pixel ratio.
// ---------------------------------------------------------------------------
const media = (query) => window.matchMedia(query);
const QUERIES = {
  coarse: media("(pointer: coarse)"),
  hover: media("(hover: hover)"),
  standalone: media("(display-mode: standalone), (display-mode: fullscreen)"),
  reducedMotion: media("(prefers-reduced-motion: reduce)"),
  reducedTransparency: media("(prefers-reduced-transparency: reduce)"),
  portrait: media("(orientation: portrait)"),
};
let insetProbe = null;
function safeAreaInsets() {
  if (!insetProbe) {
    insetProbe = document.createElement("div");
    insetProbe.className = "inset-probe";
    document.body.append(insetProbe);
  }
  const style = getComputedStyle(insetProbe);
  return ["top", "right", "bottom", "left"].reduce((all, side) => ({ ...all, [side]: parseFloat(style[`padding-${side}`]) || 0 }), {});
}
export function measureDisplay() {
  const safeArea = safeAreaInsets();
  const viewport = window.visualViewport;
  const width = Math.round(viewport ? viewport.width * (viewport.scale || 1) : window.innerWidth) || window.innerWidth;
  const height = Math.round(viewport ? viewport.height * (viewport.scale || 1) : window.innerHeight) || window.innerHeight;
  const userFont = parseFloat(getComputedStyle(insetProbe).fontSize) || 16;
  return {
    width,
    height,
    devicePixelRatio: window.devicePixelRatio || 1,
    orientation: (screen.orientation && screen.orientation.type) || (QUERIES.portrait.matches ? "portrait" : "landscape"),
    screen: { width: screen.width, height: screen.height, availWidth: screen.availWidth, availHeight: screen.availHeight },
    safeArea,
    touch: QUERIES.coarse.matches || navigator.maxTouchPoints > 0,
    hover: QUERIES.hover.matches,
    standalone: QUERIES.standalone.matches || navigator.standalone === true,
    fullscreen: Boolean(document.fullscreenElement || document.webkitFullscreenElement),
    embedded: window.self !== window.top,
    reducedMotion: QUERIES.reducedMotion.matches,
    reducedTransparency: QUERIES.reducedTransparency.matches,
    backdropFilter: CSS.supports("backdrop-filter", "blur(4px)") || CSS.supports("-webkit-backdrop-filter", "blur(4px)"),
    containerQueries: CSS.supports("container-type", "inline-size"),
    textScale: Math.round((userFont / 16) * 100) / 100,
  };
}

// Three presentation modes from the spec. Only presentation changes:
// the same pages, permissions and controls exist in every mode.
export function chooseLayout(env) {
  const { width, height } = env;
  const portrait = height > width * 1.02 || width < 760;
  if (portrait) return { layout: "portrait", flow: "scroll", columns: width >= 700 ? 2 : 1 };
  if (width >= 1180 && height >= 700) return { layout: "expanded", flow: "fit", columns: 3 };
  // Compact landscape: tighten spacing first; only reflow the grid when the
  // full Shelly layout would no longer fit with usable touch targets.
  const fits = width >= 960 && height >= 600;
  return { layout: "compact", flow: fits ? "fit" : "scroll", columns: fits ? 3 : 2 };
}

let currentEnv = null;
let pendingFrame = 0;
function applyLayout() {
  pendingFrame = 0;
  const env = measureDisplay();
  const choice = chooseLayout(env);
  const root = document.documentElement;
  const changed = !currentEnv || root.dataset.layout !== choice.layout || root.dataset.flow !== choice.flow || root.dataset.columns !== String(choice.columns);
  currentEnv = { ...env, ...choice };
  Object.assign(root.dataset, {
    layout: choice.layout,
    flow: choice.flow,
    columns: String(choice.columns),
    pointer: env.touch ? "touch" : "fine",
    standalone: env.standalone ? "yes" : "no",
    motion: env.reducedMotion ? "reduced" : "full",
    glass: env.backdropFilter && !env.reducedTransparency ? "blur" : "solid",
  });
  root.style.setProperty("--vh", `${env.height}px`);
  root.style.setProperty("--vw", `${env.width}px`);
  if (changed) {
    setDrawer(false);
    delete root.dataset.drawer;
  }
  window.fhtTabletDisplay = currentEnv;
  renderEnvPanel();
}
function scheduleLayout() {
  if (!pendingFrame) pendingFrame = requestAnimationFrame(applyLayout);
}
function watchDisplay() {
  window.addEventListener("resize", scheduleLayout, { passive: true });
  window.addEventListener("orientationchange", scheduleLayout, { passive: true });
  window.visualViewport?.addEventListener("resize", scheduleLayout, { passive: true });
  document.addEventListener("fullscreenchange", scheduleLayout);
  document.addEventListener("webkitfullscreenchange", scheduleLayout);
  screen.orientation?.addEventListener?.("change", scheduleLayout);
  for (const query of Object.values(QUERIES)) query.addEventListener?.("change", scheduleLayout);
  if ("ResizeObserver" in window) new ResizeObserver(scheduleLayout).observe(document.documentElement);
  window.addEventListener("pageshow", scheduleLayout);
}

// Optional on-screen readout (?display=1) for checking real hardware.
function renderEnvPanel() {
  if (!new URLSearchParams(location.search).has("display")) return;
  let panel = $("displayPanel");
  if (!panel) {
    panel = document.createElement("pre");
    panel.id = "displayPanel";
    panel.className = "display-panel glass";
    document.body.append(panel);
  }
  const env = currentEnv;
  panel.textContent = [
    `layout   ${env.layout} / ${env.flow} / ${env.columns} col`,
    `viewport ${env.width} × ${env.height} css px  @${env.devicePixelRatio}x`,
    `screen   ${env.screen.width} × ${env.screen.height}  ${env.orientation}`,
    `safe     ${["top", "right", "bottom", "left"].map((side) => env.safeArea[side]).join(" ")}`,
    `input    ${env.touch ? "touch" : "pointer"}${env.hover ? " + hover" : ""}`,
    `mode     ${env.standalone ? "installed" : "browser"}${env.fullscreen ? " fullscreen" : ""}${env.embedded ? " in Home Assistant" : ""}`,
    `effects  ${env.backdropFilter ? "blur" : "no blur"}${env.reducedMotion ? ", reduced motion" : ""}`,
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Navigation, drawer and page persistence.
// ---------------------------------------------------------------------------
const state = {
  page: "dashboard",
  room: store.get(STORAGE.room) || DEFAULT_ROOM,
  rooms: [],
  securityOpen: true,
};

function pageFromHash() {
  const id = location.hash.replace(/^#\/?/, "");
  return PAGES.has(id) ? id : null;
}

function renderNav() {
  const item = (entry, child = false) => {
    const active = state.page === entry.id;
    const hasChildren = Boolean(entry.children);
    const parentActive = hasChildren && entry.children.some((sub) => sub.id === state.page);
    return `<li class="${child ? "sub" : ""}">
      <a class="nav-link${active ? " active" : ""}${parentActive ? " parent-active" : ""}" href="#/${entry.id}" data-page="${entry.id}"${active ? ' aria-current="page"' : ""}${hasChildren ? ` aria-expanded="${state.securityOpen}"` : ""}>
        ${icon(entry.icon)}<span>${escapeHtml(entry.label)}</span>${hasChildren ? `<span class="caret${state.securityOpen ? " open" : ""}">${icon("chevronDown")}</span>` : ""}
      </a>
      ${hasChildren && state.securityOpen ? `<ul class="subnav">${entry.children.map((sub) => item(sub, true)).join("")}</ul>` : ""}
    </li>`;
  };
  $("nav").innerHTML = NAV.map((entry) => item(entry)).join("");
}

function setPage(id, { focus = false } = {}) {
  if (!PAGES.has(id)) id = "dashboard";
  state.page = id;
  store.set(STORAGE.page, id);
  if (location.hash !== `#/${id}`) history.replaceState(null, "", `#/${id}`);
  renderNav();
  renderPage();
  if (focus) $("main").focus({ preventScroll: true });
}

let drawerReturnFocus = null;
function setDrawer(open) {
  const root = document.documentElement;
  const isOpen = root.dataset.drawer === "open";
  if (open === isOpen) return;
  root.dataset.drawer = open ? "open" : "closed";
  $("menuButton").setAttribute("aria-expanded", String(open));
  $("scrim").hidden = !open;
  if (open) {
    drawerReturnFocus = document.activeElement;
    $("sidebar").querySelector(".nav-link.active, .nav-link")?.focus();
  } else if (drawerReturnFocus && root.dataset.layout === "portrait") {
    drawerReturnFocus.focus?.();
    drawerReturnFocus = null;
  }
}

function bindNavigation() {
  $("nav").addEventListener("click", (event) => {
    const link = event.target.closest("[data-page]");
    if (!link) return;
    event.preventDefault();
    const entry = PAGES.get(link.dataset.page);
    if (entry.children) {
      // Security opens its sub-pages, as on the wall display.
      state.securityOpen = state.page === entry.id ? !state.securityOpen : true;
    }
    setPage(entry.id, { focus: true });
    setDrawer(false);
  });
  $("menuButton").addEventListener("click", () => setDrawer(document.documentElement.dataset.drawer !== "open"));
  $("scrim").addEventListener("click", () => setDrawer(false));
  window.addEventListener("hashchange", () => {
    const id = pageFromHash();
    if (id && id !== state.page) setPage(id);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || popup.dialog?.open) return;
    if (!$("roomList").hidden) closeRoomList(true);
    else setDrawer(false);
  });
}

// ---------------------------------------------------------------------------
// Room picker. Rooms come from the App's Home Configurator index, the same
// Home Assistant areas every other screen uses.
// ---------------------------------------------------------------------------
function renderRoomButton() {
  $("roomName").textContent = state.room;
}
function renderRoomList() {
  const rooms = state.rooms.length ? state.rooms : [{ name: state.room }];
  $("roomList").innerHTML = rooms.map((room) => {
    const selected = room.name === state.room;
    return `<button type="button" role="option" class="room-option${selected ? " selected" : ""}" aria-selected="${selected}" data-room="${escapeHtml(room.name)}">${icon("sofa")}<span>${escapeHtml(room.name)}</span>${room.floor ? `<small>${escapeHtml(room.floor)}</small>` : ""}</button>`;
  }).join("");
}
function openRoomList() {
  renderRoomList();
  $("roomList").hidden = false;
  $("roomButton").setAttribute("aria-expanded", "true");
  ($("roomList").querySelector(".selected") || $("roomList").querySelector("button"))?.focus();
}
function closeRoomList(returnFocus = false) {
  $("roomList").hidden = true;
  $("roomButton").setAttribute("aria-expanded", "false");
  if (returnFocus) $("roomButton").focus();
}
function bindRoomPicker() {
  $("roomButton").addEventListener("click", () => ($("roomList").hidden ? openRoomList() : closeRoomList()));
  $("roomList").addEventListener("click", (event) => {
    const option = event.target.closest("[data-room]");
    if (!option) return;
    state.room = option.dataset.room;
    store.set(STORAGE.room, state.room);
    renderRoomButton();
    closeRoomList(true);
    renderPage();
  });
  $("roomList").addEventListener("keydown", (event) => {
    if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
    event.preventDefault();
    const options = [...$("roomList").querySelectorAll("button")];
    const index = options.indexOf(document.activeElement);
    options[(index + (event.key === "ArrowDown" ? 1 : -1) + options.length) % options.length]?.focus();
  });
  document.addEventListener("pointerdown", (event) => {
    if (!$("roomList").hidden && !event.target.closest(".room-picker")) closeRoomList();
  });
}
async function loadRooms() {
  try {
    const data = await api("api/home-configurator/index");
    state.rooms = (data.floors || []).flatMap((floor) => (floor.rooms || []).map((room) => ({ name: room.name, floor: floor.name })));
    if (state.rooms.length && !state.rooms.some((room) => room.name === state.room)) {
      state.room = (state.rooms.find((room) => room.name === DEFAULT_ROOM) || state.rooms[0]).name;
      renderRoomButton();
    }
    if (!$("roomList").hidden) renderRoomList();
  } catch (_error) {
    // Keep the remembered room; the picker shows it alone until the App answers.
  }
}

// ---------------------------------------------------------------------------
// Header status: clock, outside temperature, connection.
// ---------------------------------------------------------------------------
async function api(path, { body, timeout = 15000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(path, {
      method: body ? "POST" : "GET",
      headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok === false) throw new Error(data.error || `${response.status}`);
    return data;
  } finally {
    clearTimeout(timer);
  }
}
function tickClock() {
  const now = new Date();
  $("clockTime").textContent = now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  $("clockDate").textContent = now.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}
async function loadWeather() {
  try {
    const data = await api("api/weather/temperature");
    if (data.temperature !== undefined && data.temperature !== null) {
      $("outsideTemp").textContent = `${Math.round(Number(data.temperature))}${data.unit || "°"}`;
    }
    setConnection(true);
  } catch (_error) {
    setConnection(false);
  }
}
function setConnection(online) {
  const node = $("connection");
  const name = online ? "wifi" : "wifiOff";
  if (node.dataset.icon !== name) {
    node.dataset.icon = name;
    node.innerHTML = icon(name);
  }
  node.classList.toggle("offline", !online);
  node.setAttribute("aria-label", online ? "Connected to Home Assistant" : "Reconnecting to Home Assistant");
}

// ---------------------------------------------------------------------------
// Pages. The dashboard keeps the Shelly XL card order in every layout:
// Now Playing, TV & Entertainment, Scenes, Security Cameras, Room Controls,
// Home Overview, Active Schedule.
// ---------------------------------------------------------------------------
function card(id, title, iconName, body, { action = "" } = {}) {
  return `<section class="card glass" data-card="${id}" aria-labelledby="card-${id}">
    <header class="card-head">${icon(iconName)}<h2 id="card-${id}">${title}</h2>${action}</header>
    <div class="card-body">${body}</div>
  </section>`;
}
const sk = (cls) => `<span class="sk ${cls}"></span>`;

const ROOM_CONTROLS = [
  { id: "lights", label: "Lights", icon: "bulb" },
  { id: "shades", label: "Shades", icon: "shades" },
  { id: "climate", label: "Climate", icon: "thermo" },
  { id: "tv", label: "TV", icon: "tv" },
  { id: "music", label: "Music", icon: "music" },
];
const OVERVIEW = [
  { id: "temperature", icon: "thermo", label: () => state.room },
  { id: "lights", icon: "bulb", label: () => "Lights On" },
  { id: "shades", icon: "shades", label: () => "Shades Open" },
  { id: "media", icon: "tv", label: () => "Media Active" },
  { id: "security", icon: "lock", label: () => "All Doors" },
];

function overviewValue(id) {
  if (id === "lights" && lights.loaded) return String(lightsOn().length);
  return "—";
}
function updateOverview() {
  for (const node of document.querySelectorAll("[data-stat]")) node.textContent = overviewValue(node.dataset.stat);
}

function dashboard() {
  const nowPlaying = `<div class="np-top">${sk("art")}<span class="np-lines">${sk("line w70")}${sk("line w45")}</span></div>
    ${sk("bar")}<div class="np-controls">${sk("dot")}${sk("dot")}${sk("dot big")}${sk("dot")}${sk("dot")}</div>${sk("pill")}`;
  const tv = `<div class="tv-top">${sk("screen")}<span class="tv-side">${sk("dot")}${sk("dot")}</span>${sk("vslider")}</div>
    <div class="tv-sources">${sk("chip")}${sk("chip")}${sk("chip")}${sk("chip")}</div>`;
  const scenes = `<div class="scene-grid">${Array.from({ length: 6 }, () => sk("scene")).join("")}</div>`;
  const cameras = `<div class="cam-row">${sk("cam")}${sk("cam")}${sk("cam")}</div>
    <div class="cam-strip">${icon("chevronLeft", "strip-arrow")}${Array.from({ length: 5 }, () => sk("chip")).join("")}${icon("chevronRight", "strip-arrow")}</div>`;
  const controls = `<div class="rc-grid">${ROOM_CONTROLS.map((item) => `<button type="button" class="rc-tile rc-${item.id}" data-control="${item.id}" aria-label="${item.label} in ${escapeHtml(state.room)}">${icon(item.icon)}<span>${item.label}</span></button>`).join("")}</div>`;
  const overview = `<div class="ov-grid">${OVERVIEW.map((item) => `<button type="button" class="ov-stat ov-${item.id}" data-overview="${item.id}">${icon(item.icon)}<strong data-stat="${item.id}">${overviewValue(item.id)}</strong><span>${escapeHtml(item.label())}</span></button>`).join("")}</div>`;
  const schedule = `<div class="sched-item">${sk("dot")}<span class="np-lines">${sk("line w55")}${sk("line w75")}</span>${sk("tag")}</div>`;
  return `<div class="dash" data-room="${escapeHtml(state.room)}">
    ${card("now-playing", "Now Playing", "music", nowPlaying)}
    ${card("tv", "TV &amp; Entertainment", "tv", tv)}
    ${card("scenes", "Scenes", "layers", scenes)}
    ${card("cameras", "Security Cameras", "camera", cameras, { action: `<button type="button" class="head-action" aria-label="Open all cameras" data-goto="cameras">${icon("expand")}</button>` })}
    ${card("room-controls", "Room Controls", "sliders", controls)}
    ${card("overview", "Home Overview", "home", overview)}
    ${card("schedule", "Active Schedule", "calendar", schedule)}
  </div>`;
}

function placeholderPage(entry) {
  return `<section class="card glass page-card">
    <header class="card-head big">${icon(entry.icon)}<h2>${escapeHtml(entry.label)}</h2></header>
    <div class="card-body"><p class="muted">This screen arrives in a later update of the tablet dashboard. It will match the approved ${escapeHtml(entry.label)} screen.</p></div>
  </section>`;
}

function renderPage() {
  const entry = PAGES.get(state.page);
  $("main").innerHTML = state.page === "dashboard" ? dashboard() : placeholderPage(entry);
  $("main").dataset.page = state.page;
  document.title = `${entry.label} · Future Homes Tech`;
}

// ---------------------------------------------------------------------------
// Pop-ups. One glass dialog for every control. Its size follows the layout:
// a floating overlay in landscape, a sheet from the bottom in portrait. It is
// a native modal <dialog>, so focus stays inside, Escape closes it, and it
// survives rotation untouched (nothing re-renders it), keeping unsaved input.
// The browser or Android back button closes it too.
// ---------------------------------------------------------------------------
const popups = new Map();
export function registerPopup(id, definition) { popups.set(id, definition); }

const popup = { dialog: null, returnFocus: null, historyEntry: false, onClose: null, context: {}, busyUntil: 0 };

function popupDialog() {
  if (popup.dialog) return popup.dialog;
  const dialog = document.createElement("dialog");
  dialog.className = "popup glass";
  dialog.setAttribute("aria-labelledby", "popupTitle");
  dialog.innerHTML = `<header class="popup-head"><span class="popup-icon"></span><h2 id="popupTitle"></h2><span class="popup-actions"></span>
    <button type="button" class="popup-close" aria-label="Close">${icon("close")}</button></header>
    <div class="popup-body" tabindex="-1"></div>`;
  dialog.querySelector(".popup-close").addEventListener("click", () => closePopup());
  dialog.addEventListener("cancel", (event) => { event.preventDefault(); closePopup(); });
  // Tapping the dimmed area outside the glass closes it.
  dialog.addEventListener("click", (event) => { if (event.target === dialog) closePopup(); });
  for (const type of ["pointerdown", "input", "keydown"]) dialog.addEventListener(type, markPopupBusy, { passive: true });
  // One delegated handler: pop-ups mark actions with data-action.
  dialog.addEventListener("click", (event) => {
    const target = event.target.closest("[data-action]");
    if (target) popups.get(dialog.dataset.popup)?.onAction?.(target, event, popup.context);
  });
  dialog.addEventListener("change", (event) => {
    const target = event.target.closest("[data-action]");
    if (target) popups.get(dialog.dataset.popup)?.onAction?.(target, event, popup.context);
  });
  dialog.addEventListener("input", (event) => {
    const target = event.target.closest("[data-action]");
    if (target) popups.get(dialog.dataset.popup)?.onInput?.(target, event, popup.context);
  });
  document.body.append(dialog);
  popup.dialog = dialog;
  return dialog;
}

export function openPopup(id, context = {}) {
  const definition = popups.get(id) || { title: context.title || "", icon: context.icon || "sliders", render: () => "" };
  const dialog = popupDialog();
  if (dialog.open) closePopup({ fromHistory: false, keepHistory: true });
  popup.returnFocus = document.activeElement;
  popup.context = context;
  popup.busyUntil = 0;
  dialog.dataset.popup = id;
  dialog.querySelector(".popup-icon").innerHTML = icon(definition.icon);
  dialog.querySelector("#popupTitle").textContent = typeof definition.title === "function" ? definition.title(context) : definition.title;
  dialog.querySelector(".popup-actions").innerHTML = definition.actions ? definition.actions(context) : "";
  const body = dialog.querySelector(".popup-body");
  body.innerHTML = definition.render(context);
  popup.onClose = definition.onClose || null;
  dialog.showModal();
  document.documentElement.dataset.popup = "open";
  definition.mount?.(dialog, context);
  (body.querySelector("[autofocus]") || dialog.querySelector(".popup-close")).focus({ preventScroll: true });
  if (!popup.historyEntry) {
    history.pushState({ fhtPopup: id }, "", location.href);
    popup.historyEntry = true;
  }
  return dialog;
}

// Live data changed: redraw an open pop-up, but never under a moving finger.
export function refreshPopup(match, { force = false } = {}) {
  const dialog = popup.dialog;
  if (!dialog?.open || !match(dialog.dataset.popup) || (!force && Date.now() < popup.busyUntil)) return;
  const definition = popups.get(dialog.dataset.popup);
  if (!definition?.render) return;
  const body = dialog.querySelector(".popup-body");
  const focusKey = document.activeElement?.closest?.("[data-key]")?.dataset.key;
  const scroll = body.scrollTop;
  dialog.querySelector("#popupTitle").textContent = typeof definition.title === "function" ? definition.title(popup.context) : definition.title;
  dialog.querySelector(".popup-actions").innerHTML = definition.actions ? definition.actions(popup.context) : "";
  body.innerHTML = definition.render(popup.context);
  definition.mount?.(dialog, popup.context);
  body.scrollTop = scroll;
  if (focusKey) dialog.querySelector(`[data-key="${CSS.escape(focusKey)}"]`)?.focus({ preventScroll: true });
}
function markPopupBusy() { popup.busyUntil = Date.now() + 1500; }

export function closePopup({ fromHistory = false, keepHistory = false } = {}) {
  const dialog = popup.dialog;
  if (!dialog?.open) return;
  popup.onClose?.(dialog);
  popup.onClose = null;
  dialog.close();
  delete document.documentElement.dataset.popup;
  if (popup.historyEntry && !fromHistory && !keepHistory) {
    popup.historyEntry = false;
    history.back();
  } else if (fromHistory) {
    popup.historyEntry = false;
  }
  if (!keepHistory) {
    popup.returnFocus?.focus?.({ preventScroll: true });
    popup.returnFocus = null;
  }
}

function bindPopups() {
  window.addEventListener("popstate", () => {
    if (popup.dialog?.open) closePopup({ fromHistory: true });
  });
}

// Until each control's own pop-up arrives, it opens with a short note.
const pendingPopup = (label, iconName) => ({
  title: (context) => `${label}${context.room ? ` · ${context.room}` : ""}`,
  icon: iconName,
  render: () => `<p class="muted popup-note">${escapeHtml(label)} controls arrive in a later update of the tablet dashboard.</p>`,
});
for (const item of ROOM_CONTROLS) registerPopup(`control:${item.id}`, pendingPopup(item.label, item.icon));
for (const [id, label, iconName] of [["temperature", "Temperature", "thermo"], ["lights", "Lights On", "bulb"], ["shades", "Shades Open", "shades"], ["media", "Media Active", "tv"], ["security", "Security & Locks", "lock"]]) {
  registerPopup(`overview:${id}`, { ...pendingPopup(label, iconName), title: label });
}

// ---------------------------------------------------------------------------
// Full screen in Home Assistant, and the way back out of it.
// ---------------------------------------------------------------------------
let host = null;
registerPopup("exit", {
  title: "Leave full screen",
  icon: "exit",
  render: () => `<div class="exit-options">
    <button type="button" class="exit-option glass-btn" data-exit="menu" autofocus>${icon("menuOpen")}<span><strong>Home Assistant menu</strong><small>Show Home Assistant's sidebar and stay on this dashboard</small></span></button>
    <button type="button" class="exit-option glass-btn" data-exit="settings">${icon("settings")}<span><strong>Home Assistant Settings</strong><small>Open Settings in Home Assistant</small></span></button>
  </div>`,
  mount: (dialog) => dialog.querySelector(".exit-options").addEventListener("click", (event) => {
    const choice = event.target.closest("[data-exit]")?.dataset.exit;
    if (!choice) return;
    closePopup();
    if (choice === "menu") host.showMenu();
    else host.navigate("/config/dashboard");
  }),
});
function renderHostButton(current = host) {
  if (current) host = current;
  const button = $("hostButton");
  $("hostActions").hidden = !host.embedded;
  if (!host.embedded) return;
  const full = host.fullScreen;
  button.innerHTML = `${icon(full ? "exit" : "expand")}<span>${full ? "Exit" : "Full Screen"}</span>`;
  button.setAttribute("aria-label", full ? "Leave full screen" : "Show the dashboard full screen");
}
function bindHost() {
  host = connectHost((api) => renderHostButton(api));
  renderHostButton();
  $("hostButton").addEventListener("click", () => {
    setDrawer(false);
    if (host.fullScreen) openPopup("exit");
    else host.enter();
  });
}

// ---------------------------------------------------------------------------
// Lights. The same App light groups and actions as the main App's Lighting
// page (api/lighting/status, api/lighting/action), kept current by the App's
// live revision feed rather than by polling Home Assistant.
// ---------------------------------------------------------------------------
const lights = { loaded: false, groups: [], revision: 0, pending: new Map() };
const OFFLINE = new Set(["unavailable", "unknown"]);
const lightState = (group) => {
  const value = String(group.state || "unknown").toLowerCase();
  return value === "on" ? "on" : OFFLINE.has(value) ? "offline" : "off";
};
const dimmable = (group) => {
  const modes = Array.isArray(group.supported_color_modes) ? group.supported_color_modes : [];
  return !modes.length || modes.some((mode) => String(mode).toLowerCase() !== "onoff");
};
const brightnessPct = (group) => {
  if (lightState(group) !== "on") return 0;
  const raw = Number(group.brightness);
  return Number.isFinite(raw) && raw > 0 ? Math.max(1, Math.round((raw / 255) * 100)) : 100;
};
const lightLabel = (group, room) => {
  const name = String(group.friendly_name || group.entity_id);
  return name.toLowerCase().startsWith(`${room.toLowerCase()} `) ? name.slice(room.length + 1) : name;
};
const lightsOn = () => lights.groups.filter((group) => lightState(group) === "on");
const roomLights = (room) => lights.groups
  .filter((group) => (group.area || "Other") === room)
  .sort((a, b) => String(a.friendly_name || a.entity_id).localeCompare(String(b.friendly_name || b.entity_id)));

async function loadLights() {
  try {
    const data = await api("api/lighting/status");
    const groups = (data.entities || []).filter((entity) => String(entity.entity_id || "").startsWith("light."));
    // Keep a just-sent change on screen until Home Assistant reports it.
    const now = Date.now();
    for (const [id, expected] of lights.pending) {
      const group = groups.find((item) => item.entity_id === id);
      if (!group || now > expected.until || lightState(group) === expected.state) lights.pending.delete(id);
      else Object.assign(group, expected.patch);
    }
    lights.groups = groups;
    lights.loaded = true;
    lightsChanged();
    setConnection(true);
  } catch (_error) {
    setConnection(false);
  }
}
function lightsChanged({ force = false } = {}) {
  updateOverview();
  refreshPopup((id) => id === "control:lights" || id === "overview:lights", { force });
}
let liveRunning = false;
async function followLive() {
  if (liveRunning) return;
  liveRunning = true;
  while (document.visibilityState === "visible") {
    try {
      const update = await api(`api/live/revision?after=${lights.revision}&timeout=25`, { timeout: 35000 });
      const first = lights.revision === 0;
      lights.revision = Number(update.revision) || 0;
      if (!first && (update.resync || (update.entity_ids || []).some((id) => id.startsWith("light.")))) await loadLights();
    } catch (_error) {
      setConnection(false);
      await new Promise((resolve) => setTimeout(resolve, 5000));
      await loadLights();
    }
  }
  liveRunning = false;
}

function optimistic(ids, state, brightness) {
  for (const id of ids) {
    const group = lights.groups.find((item) => item.entity_id === id);
    if (!group) continue;
    const patch = { state, ...(brightness != null ? { brightness: Math.round((brightness / 100) * 255) } : {}) };
    Object.assign(group, patch);
    lights.pending.set(id, { state, patch, until: Date.now() + 8000 });
  }
  lightsChanged({ force: true });
}
async function lightAction(action, ids, brightness = null, extra = {}) {
  if (!ids.length) return;
  const before = ids.map((id) => ({ ...lights.groups.find((item) => item.entity_id === id) }));
  if (action === "turn_off") optimistic(ids, "off");
  else if (action === "turn_on") optimistic(ids, "on");
  else if (action === "set_brightness") optimistic(ids, brightness > 0 ? "on" : "off", brightness || null);
  else if (action === "toggle") optimistic(ids, lightState(before[0]) === "on" ? "off" : "on");
  try {
    await api("api/lighting/action", { body: { action, entity_ids: ids, brightness_pct: brightness, ...extra } });
  } catch (_error) {
    for (const old of before) {
      lights.pending.delete(old.entity_id);
      Object.assign(lights.groups.find((item) => item.entity_id === old.entity_id) || {}, old);
    }
    lightsChanged({ force: true });
    showToast("That light didn't respond. Try again.");
  }
}

function lightRow(group, room) {
  const status = lightState(group);
  const pct = brightnessPct(group);
  const label = escapeHtml(lightLabel(group, room));
  const id = escapeHtml(group.entity_id);
  const value = status === "offline" ? "Offline" : status === "on" ? (dimmable(group) ? `${pct}%` : "On") : "Off";
  return `<div class="light-row is-${status}">
    <button type="button" class="switch" role="switch" aria-checked="${status === "on"}" aria-label="${label}" data-action="toggle" data-id="${id}" data-key="t:${id}"${status === "offline" ? " disabled" : ""}><span></span></button>
    ${icon("bulb", "light-ico")}
    <span class="light-name">${label}</span>
    ${dimmable(group) ? `<input type="range" class="glass-range" min="1" max="100" step="1" value="${pct || 1}" aria-label="${label} brightness" data-action="brightness" data-id="${id}" data-key="b:${id}"${status === "offline" ? " disabled" : ""}>` : `<span class="light-fill-gap"></span>`}
    <span class="light-value">${value}</span>
  </div>`;
}

registerPopup("control:lights", {
  icon: "bulb",
  title: (context) => `Lights · ${context.room}${lights.loaded ? ` (${roomLights(context.room).length})` : ""}`,
  actions: (context) => {
    const groups = roomLights(context.room).filter((group) => lightState(group) !== "offline");
    if (!groups.length) return "";
    const anyOn = groups.some((group) => lightState(group) === "on");
    return `<button type="button" class="pill-btn" data-action="room-all" data-state="${anyOn ? "off" : "on"}">${icon(anyOn ? "power" : "bulb")}All ${anyOn ? "Off" : "On"}</button>`;
  },
  render: (context) => {
    if (!lights.loaded) return `<p class="muted popup-note">Loading lights…</p>`;
    const groups = roomLights(context.room);
    if (!groups.length) return `<p class="muted popup-note">No lights are set up in ${escapeHtml(context.room)}.</p>`;
    return `<div class="light-list">${groups.map((group) => lightRow(group, context.room)).join("")}</div>`;
  },
  onAction: (target, event, context) => lightsPopupAction(target, event, context.room),
  onInput: (target) => {
    if (target.dataset.action !== "brightness") return;
    const row = target.closest(".light-row");
    row.querySelector(".light-value").textContent = `${target.value}%`;
    target.style.setProperty("--fill", `${target.value}%`);
  },
  mount: paintRanges,
});
function lightsPopupAction(target, event, room) {
  const action = target.dataset.action;
  if (action === "toggle" && event.type === "click") lightAction("toggle", [target.dataset.id]);
  else if (action === "brightness" && event.type === "change") lightAction("set_brightness", [target.dataset.id], Number(target.value));
  else if (action === "room-all" && event.type === "click") {
    const wantOn = target.dataset.state === "on";
    const groups = roomLights(room).filter((group) => lightState(group) !== "offline" && (lightState(group) === "on") !== wantOn);
    lightAction(wantOn ? "turn_on" : "turn_off", groups.map((group) => group.entity_id));
  } else if (action === "house-off" && event.type === "click") {
    lightAction("turn_off", lightsOn().map((group) => group.entity_id));
  } else if (action === "room-off" && event.type === "click") {
    lightAction("turn_off", lightsOn().filter((group) => (group.area || "Other") === target.dataset.room).map((group) => group.entity_id));
  } else if (action === "open-room" && event.type === "click") {
    openPopup("control:lights", { room: target.dataset.room });
  }
  paintRanges(popup.dialog);
}
// The page's CSP blocks style attributes, so range fills are set here.
function paintRanges(root) {
  for (const range of root?.querySelectorAll?.(".glass-range") || []) range.style.setProperty("--fill", `${range.value}%`);
}

registerPopup("overview:lights", {
  icon: "bulb",
  title: () => `Lights (${lightsOn().length} On)`,
  actions: () => lightsOn().length ? `<button type="button" class="pill-btn" data-action="house-off">${icon("power")}All Off</button>` : "",
  render: () => {
    if (!lights.loaded) return `<p class="muted popup-note">Loading lights…</p>`;
    const rooms = new Map();
    for (const group of lightsOn()) {
      const room = group.area || "Other";
      if (!rooms.has(room)) rooms.set(room, []);
      rooms.get(room).push(group);
    }
    if (!rooms.size) return `<p class="muted popup-note">All lights are off.</p>`;
    return `<div class="room-lights">${[...rooms.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([room, groups]) => {
      const average = Math.round(groups.reduce((sum, group) => sum + brightnessPct(group), 0) / groups.length);
      return `<div class="room-light-row">
        <button type="button" class="room-light-open" data-action="open-room" data-room="${escapeHtml(room)}" data-key="r:${escapeHtml(room)}">${icon("sofa")}<span class="light-name">${escapeHtml(room)}</span><span class="light-count">${groups.length} On</span></button>
        <span class="meter" role="img" aria-label="Average brightness ${average}%"><span data-meter="${average}"></span></span>
        <button type="button" class="pill-btn small" data-action="room-off" data-room="${escapeHtml(room)}" aria-label="Turn off ${escapeHtml(room)}">${icon("power")}Off</button>
      </div>`;
    }).join("")}</div>`;
  },
  onAction: (target, event) => lightsPopupAction(target, event, ""),
  mount: paintMeters,
});
function paintMeters(root) {
  for (const meter of root?.querySelectorAll?.("[data-meter]") || []) meter.style.width = `${meter.dataset.meter}%`;
}

let toastTimer = 0;
function showToast(message) {
  let toast = $("toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "toast";
    toast.className = "toast glass";
    toast.setAttribute("role", "status");
    document.body.append(toast);
  }
  toast.textContent = message;
  // A popover sits in the top layer, above an open pop-up.
  toast.setAttribute("popover", "manual");
  try { if (toast.matches(":popover-open")) toast.hidePopover(); toast.showPopover(); } catch (_error) { toast.hidden = false; }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { try { toast.hidePopover(); } catch (_error) { toast.hidden = true; } }, 4000);
}

function bindMain() {
  $("main").addEventListener("click", (event) => {
    const goto = event.target.closest("[data-goto]");
    if (goto) { setPage(goto.dataset.goto, { focus: true }); return; }
    const control = event.target.closest("[data-control]");
    if (control) { openPopup(`control:${control.dataset.control}`, { room: state.room }); return; }
    const overview = event.target.closest("[data-overview]");
    if (overview) openPopup(`overview:${overview.dataset.overview}`, { room: state.room });
  });
}

function renderBrand() {
  $("brand").innerHTML = `<svg class="wordmark" viewBox="0 0 220 86" role="img" aria-label="Future Homes Tech">
    <path class="roof" d="M8 54 L8 34 L46 8 L70 24" fill="none"/>
    <path class="swoosh" d="M4 70 C 50 84, 140 82, 214 60" fill="none"/>
    <text x="30" y="46" class="wm-top">FUTURE</text>
    <text x="34" y="64" class="wm-bottom">HOMES TECH</text>
  </svg>`;
}

function start() {
  renderBrand();
  hydrateIcons();
  $("menuButton").innerHTML = icon("menu");
  state.page = pageFromHash() || store.get(STORAGE.page) || "dashboard";
  if (!PAGES.has(state.page)) state.page = "dashboard";
  applyLayout();
  watchDisplay();
  bindNavigation();
  bindRoomPicker();
  bindMain();
  bindPopups();
  bindHost();
  renderRoomButton();
  setPage(state.page);
  tickClock();
  setInterval(tickClock, 15000);
  loadRooms();
  loadWeather();
  setInterval(loadWeather, 10 * 60 * 1000);
  loadLights().then(followLive);
  window.addEventListener("online", loadWeather);
  window.addEventListener("offline", () => setConnection(false));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") { tickClock(); loadWeather(); loadLights().then(followLive); }
  });
}

start();
