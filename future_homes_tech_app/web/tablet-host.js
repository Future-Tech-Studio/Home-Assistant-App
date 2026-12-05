// Full screen inside Home Assistant, the same way the main App does it.
// The tablet page runs in an iframe on the Tablet dashboard (same origin as
// Home Assistant). It lifts its own frame into the browser's top layer, so it
// covers Home Assistant's sidebar and header. Leaving the dashboard, or the
// Exit button, puts the frame back.

const CHROME_COLOR = "#01040b";

function notifyHostThemeColors(host) {
  const bridge = host.webkit?.messageHandlers?.updateThemeColors;
  const body = host.document.body;
  if (!bridge || !body) return;
  const probe = host.document.createElement("div");
  probe.style.display = "none";
  body.appendChild(probe);
  const colors = {};
  for (const name of ["--app-header-background-color", "--app-theme-color", "--primary-background-color", "--text-primary-color", "--primary-color"]) {
    probe.style.backgroundColor = `var(${name})`;
    colors[name] = host.getComputedStyle(probe).getPropertyValue("background-color");
  }
  probe.remove();
  bridge.postMessage(colors);
}

// On iPad the Home Assistant app paints the status-bar strip in the theme
// colour; point it at the dashboard's own background while full screen.
function tintHostChrome(host) {
  try {
    const bodyStyle = host.document.body?.style;
    const meta = host.document.querySelector('meta[name="theme-color"]');
    const originalThemeColor = meta?.getAttribute("content") ?? null;
    const names = ["--app-theme-color", "--app-header-background-color", "--primary-background-color"];
    const originals = bodyStyle ? names.map((name) => [name, bodyStyle.getPropertyValue(name), bodyStyle.getPropertyPriority(name)]) : [];
    for (const [name] of originals) bodyStyle.setProperty(name, CHROME_COLOR, "important");
    meta?.setAttribute("content", CHROME_COLOR);
    notifyHostThemeColors(host);
    return () => {
      try {
        for (const [name, value, priority] of originals) {
          if (value) bodyStyle.setProperty(name, value, priority);
          else bodyStyle.removeProperty(name);
        }
        if (meta && originalThemeColor !== null) meta.setAttribute("content", originalThemeColor);
        notifyHostThemeColors(host);
      } catch (_error) { /* Home Assistant reloaded */ }
    };
  } catch (_error) {
    return null;
  }
}

const FRAME_STYLE = { position: "fixed", inset: "0", width: "100%", height: "100%", "max-width": "none", "max-height": "none", margin: "0", padding: "0", border: "0" };

export function connectHost(onChange = () => {}) {
  const none = { embedded: false, fullScreen: false, enter() {}, showMenu() {}, navigate() { return false; } };
  if (window.self === window.top) return none;
  let host;
  let frame;
  try {
    host = window.top;
    frame = window.frameElement;
    if (!frame || !host.document.querySelector("home-assistant") || typeof frame.showPopover !== "function") return none;
  } catch (_error) {
    return none;
  }
  const startingPath = host.location.pathname;
  const originalStyle = frame.getAttribute("style");
  let promoted = false;
  let untint = null;
  let menuShown = false;

  const api = {
    embedded: true,
    get fullScreen() { return promoted; },
    enter() {
      if (promoted) return;
      menuShown = false;
      frame.setAttribute("popover", "manual");
      for (const [property, value] of Object.entries(FRAME_STYLE)) frame.style.setProperty(property, value, "important");
      try {
        frame.showPopover();
        promoted = true;
        untint = tintHostChrome(host);
      } catch (_error) {
        restoreFrame();
      }
      onChange(api);
    },
    // Show Home Assistant's own sidebar and header around the dashboard.
    showMenu() {
      menuShown = true;
      leave();
    },
    // Go to a Home Assistant page (for example /config), out of full screen.
    navigate(path) {
      leave();
      host.history.pushState(null, "", path);
      host.dispatchEvent(new host.CustomEvent("location-changed", { detail: { replace: false } }));
      return true;
    },
  };

  function restoreFrame() {
    try { if (frame.matches(":popover-open")) frame.hidePopover(); } catch (_error) { /* already closed */ }
    frame.removeAttribute("popover");
    if (originalStyle === null) frame.removeAttribute("style");
    else frame.setAttribute("style", originalStyle);
  }
  function leave() {
    if (untint) { untint(); untint = null; }
    if (promoted) restoreFrame();
    promoted = false;
    onChange(api);
  }
  const onNavigate = () => {
    // Away from the Tablet dashboard: give Home Assistant its screen back.
    // Back on it (Home Assistant keeps the panel alive): full screen again.
    if (host.location.pathname !== startingPath) {
      menuShown = false;
      leave();
    }
    else if (!promoted && !menuShown) api.enter();
  };
  host.addEventListener("location-changed", onNavigate);
  host.addEventListener("popstate", onNavigate);
  window.addEventListener("pagehide", () => {
    leave();
    host.removeEventListener("location-changed", onNavigate);
    host.removeEventListener("popstate", onNavigate);
  }, { once: true });
  api.enter();
  return api;
}
