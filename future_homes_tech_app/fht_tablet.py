"""Put the tablet dashboard in Home Assistant's sidebar.

Home Assistant only lists dashboards it knows about, so the App registers one:
a small panel script in /homeassistant/www (served at /local/...), a Lovelace
resource that loads it, and a storage dashboard whose single panel view shows
the App's tablet page through Ingress. The script opens its own Ingress
session the same way Home Assistant's App panel does, so the page works
without first opening the App.

The App never overwrites a dashboard someone has changed, and once a person
deletes the Tablet dashboard it stays deleted until they add it again.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path
import threading
import time
from typing import Any, Callable

URL_PATH = "fht-tablet"
TITLE = "Tablet"
ICON = "mdi:tablet-dashboard"
CARD_TYPE = "fht-tablet-panel"
PANEL_DIRECTORY = "www/future_homes_tech"
PANEL_FILENAME = "fht-tablet-panel.js"
RESOURCE_PREFIX = f"/local/future_homes_tech/{PANEL_FILENAME}"
RETRY_SECONDS = (30, 60, 300, 900)

PANEL_SCRIPT = r"""// Future Homes Tech tablet dashboard panel. Written by the Future Homes Tech
// App; it is replaced when the App updates. It opens an Ingress session for
// the signed-in person and shows the App's tablet page full size.
(() => {
  if (customElements.get("fht-tablet-panel")) return;
  const SESSION_REFRESH_MS = 60000;
  class FhtTabletPanel extends HTMLElement {
    setConfig(config) {
      if (!config || !config.addon) throw new Error("fht-tablet-panel needs the App's slug (addon).");
      this._config = config;
    }
    getCardSize() { return 12; }
    getGridOptions() { return { columns: "full", rows: "auto" }; }
    set hass(hass) {
      this._hass = hass;
      if (!this._started) {
        this._started = true;
        this._render();
        this._start();
      }
    }
    connectedCallback() {
      if (this._session && !this._timer) this._keepAlive();
    }
    disconnectedCallback() {
      clearInterval(this._timer);
      this._timer = null;
    }
    _render() {
      const root = this.attachShadow({ mode: "open" });
      root.innerHTML = `<style>
        :host { display: block; position: relative; height: calc(100vh - var(--header-height, 56px)); height: calc(100dvh - var(--header-height, 56px)); background: #01040b; overflow: hidden; }
        iframe { display: block; width: 100%; height: 100%; border: 0; background: #01040b; }
        .note { position: absolute; inset: 0; pointer-events: none; display: grid; place-items: center; padding: 24px; color: #dce8ff; font: 16px/1.4 system-ui, sans-serif; text-align: center; }
      </style><div class="note">Opening Future Homes Tech…</div>`;
      this._note = root.querySelector(".note");
    }
    _show(message) {
      if (!this._note.isConnected) this.shadowRoot.append(this._note);
      this._note.textContent = message;
    }
    async _createSession() {
      const result = await this._hass.callWS({ type: "supervisor/api", endpoint: "/ingress/session", method: "post" });
      const secure = location.protocol === "https:" ? ";Secure" : "";
      document.cookie = `ingress_session=${result.session};path=/api/hassio_ingress/;SameSite=Strict${secure}`;
      this._session = result.session;
    }
    _keepAlive() {
      clearInterval(this._timer);
      this._timer = setInterval(async () => {
        try {
          await this._hass.callWS({ type: "supervisor/api", endpoint: "/ingress/validate_session", method: "post", data: { session: this._session } });
        } catch (_error) {
          try { await this._createSession(); } catch (_again) { /* Home Assistant is restarting; try next time. */ }
        }
      }, SESSION_REFRESH_MS);
    }
    async _start() {
      try {
        const info = await this._hass.callWS({ type: "supervisor/api", endpoint: `/addons/${this._config.addon}/info`, method: "get" });
        if (!info.ingress_url) throw new Error("no ingress");
        await this._createSession();
        this._keepAlive();
        const frame = document.createElement("iframe");
        frame.title = "Future Homes Tech";
        frame.allow = "fullscreen; autoplay";
        const search = new URLSearchParams(location.search).has("display") ? "?display=1" : "";
        frame.src = `${info.ingress_url.replace(/\/?$/, "/")}tablet${search}`;
        frame.addEventListener("load", () => this._note.remove(), { once: true });
        this.shadowRoot.append(frame);
      } catch (error) {
        this._show(info_unavailable(error));
      }
    }
  }
  function info_unavailable(error) {
    const text = String((error && (error.message || error.code)) || "");
    if (/unauthorized|admin/i.test(text)) return "This Home Assistant account can't open Future Homes Tech. Ask an administrator to give it access.";
    return "Future Homes Tech isn't running. Start the App in Home Assistant, then reload this page.";
  }
  customElements.define("fht-tablet-panel", FhtTabletPanel);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: "fht-tablet-panel", name: "Future Homes Tech tablet", description: "The Future Homes Tech tablet dashboard." });
})();
"""


def panel_version() -> str:
    return hashlib.sha256(PANEL_SCRIPT.encode("utf-8")).hexdigest()[:12]


def resource_url() -> str:
    return f"{RESOURCE_PREFIX}?v={panel_version()}"


def dashboard_config(slug: str) -> dict[str, Any]:
    return {
        "title": TITLE,
        "views": [
            {
                "title": TITLE,
                "path": "home",
                "icon": ICON,
                "type": "panel",
                "cards": [{"type": f"custom:{CARD_TYPE}", "addon": slug}],
            }
        ],
    }


class TabletDashboard:
    """Register, report and remove the Tablet dashboard."""

    def __init__(
        self,
        config_directory: Path,
        state_path: Path,
        websocket: Callable[[list[dict[str, Any]]], list[Any]],
        app_slug: Callable[[], str],
    ) -> None:
        self._config_directory = Path(config_directory)
        self._state_path = Path(state_path)
        self._websocket = websocket
        self._app_slug = app_slug
        self._lock = threading.Lock()

    # --------------------------------------------------------------- state
    def _read_state(self) -> dict[str, Any]:
        try:
            data = json.loads(self._state_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}
        return data if isinstance(data, dict) else {}

    def _write_state(self, state: dict[str, Any]) -> None:
        self._state_path.parent.mkdir(parents=True, exist_ok=True)
        temporary = self._state_path.with_suffix(".tmp")
        temporary.write_text(json.dumps(state, indent=2, sort_keys=True), encoding="utf-8")
        temporary.replace(self._state_path)

    @property
    def panel_path(self) -> Path:
        return self._config_directory / PANEL_DIRECTORY / PANEL_FILENAME

    # ------------------------------------------------------------- actions
    def _write_panel(self) -> bool:
        path = self.panel_path
        try:
            if path.read_text(encoding="utf-8") == PANEL_SCRIPT:
                return False
        except OSError:
            pass
        path.parent.mkdir(parents=True, exist_ok=True)
        temporary = path.with_suffix(".tmp")
        temporary.write_text(PANEL_SCRIPT, encoding="utf-8")
        temporary.replace(path)
        return True

    def _sync_resource(self) -> str:
        resources = self._websocket([{"type": "lovelace/resources"}])[0] or []
        ours = [item for item in resources if str(item.get("url", "")).split("?")[0] == RESOURCE_PREFIX]
        wanted = resource_url()
        if not ours:
            self._websocket([{"type": "lovelace/resources/create", "res_type": "module", "url": wanted}])
            return "added"
        first, *extra = ours
        changes: list[dict[str, Any]] = []
        if first.get("url") != wanted or first.get("type") != "module":
            changes.append({"type": "lovelace/resources/update", "resource_id": first["id"], "res_type": "module", "url": wanted})
        changes.extend({"type": "lovelace/resources/delete", "resource_id": item["id"]} for item in extra)
        if changes:
            self._websocket(changes)
            return "updated"
        return "current"

    def _find_dashboard(self) -> dict[str, Any] | None:
        dashboards = self._websocket([{"type": "lovelace/dashboards/list"}])[0] or []
        return next((item for item in dashboards if item.get("url_path") == URL_PATH), None)

    def ensure(self, *, requested: bool = False) -> dict[str, Any]:
        """Make sure the dashboard exists. requested=True re-adds a removed one."""
        with self._lock:
            state = self._read_state()
            if state.get("removed") and not requested:
                return self._status(state, None)
            slug = self._app_slug()
            if not slug:
                raise RuntimeError("The App's Home Assistant slug is unavailable.")
            self._write_panel()
            self._sync_resource()
            dashboard = self._find_dashboard()
            if dashboard is None:
                if state.get("created") and not requested:
                    # Someone deleted it in Home Assistant: respect that.
                    state["removed"] = True
                    self._write_state(state)
                    return self._status(state, None)
                dashboard = self._websocket([
                    {
                        "type": "lovelace/dashboards/create",
                        "url_path": URL_PATH,
                        "title": TITLE,
                        "icon": ICON,
                        "show_in_sidebar": True,
                        "require_admin": False,
                        "mode": "storage",
                    }
                ])[0]
                self._websocket([
                    {"type": "lovelace/config/save", "url_path": URL_PATH, "config": dashboard_config(slug)}
                ])
            elif state.get("slug") and state.get("slug") != slug:
                # The App was reinstalled under a new slug; point the card at it.
                self._websocket([
                    {"type": "lovelace/config/save", "url_path": URL_PATH, "config": dashboard_config(slug)}
                ])
            state = {"created": True, "removed": False, "slug": slug, "updated_at": int(time.time())}
            self._write_state(state)
            return self._status(state, dashboard)

    def remove(self) -> dict[str, Any]:
        """Delete the dashboard and its resource; keep it gone across restarts."""
        with self._lock:
            dashboard = self._find_dashboard()
            commands: list[dict[str, Any]] = []
            if dashboard is not None and dashboard.get("id"):
                commands.append({"type": "lovelace/dashboards/delete", "dashboard_id": dashboard["id"]})
            resources = self._websocket([{"type": "lovelace/resources"}])[0] or []
            commands.extend(
                {"type": "lovelace/resources/delete", "resource_id": item["id"]}
                for item in resources
                if str(item.get("url", "")).split("?")[0] == RESOURCE_PREFIX
            )
            if commands:
                self._websocket(commands)
            try:
                self.panel_path.unlink()
            except OSError:
                pass
            state = {**self._read_state(), "removed": True, "updated_at": int(time.time())}
            self._write_state(state)
            return self._status(state, None)

    def status(self) -> dict[str, Any]:
        with self._lock:
            state = self._read_state()
            try:
                dashboard = self._find_dashboard()
            except Exception:  # noqa: BLE001 - status must still answer while HA restarts
                dashboard = None
            return self._status(state, dashboard)

    @staticmethod
    def _status(state: dict[str, Any], dashboard: dict[str, Any] | None) -> dict[str, Any]:
        return {
            "installed": dashboard is not None,
            "removed": bool(state.get("removed")),
            "url": f"/{URL_PATH}/home" if dashboard is not None else "",
            "title": TITLE,
        }

    def run_forever(self) -> None:
        """Register at start-up, retrying while Home Assistant is still starting."""
        for delay in (*RETRY_SECONDS, None):
            try:
                self.ensure()
                print("[Tablet] Tablet dashboard is in Home Assistant's sidebar.", flush=True)
                return
            except Exception as err:  # noqa: BLE001 - keep the App running
                if delay is None:
                    print(f"[Tablet] Could not add the Tablet dashboard: {err}", flush=True)
                    return
                time.sleep(delay)
