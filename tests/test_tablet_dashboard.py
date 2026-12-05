"""The App lists the tablet dashboard in Home Assistant's sidebar."""

import importlib.util
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

MODULE = Path(__file__).resolve().parents[1] / "future_homes_tech_app" / "fht_tablet.py"
_spec = importlib.util.spec_from_file_location("fht_tablet_under_test", MODULE)
TABLET = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(TABLET)


class FakeHomeAssistant:
    """Just enough of Home Assistant's Lovelace WebSocket API."""

    def __init__(self):
        self.resources = []
        self.dashboards = []
        self.configs = {}
        self.calls = []
        self._next = 1

    def __call__(self, commands):
        results = []
        for command in commands:
            kind = command["type"]
            self.calls.append(kind)
            if kind == "lovelace/resources":
                results.append([dict(item) for item in self.resources])
            elif kind == "lovelace/resources/create":
                item = {"id": str(self._next), "type": command["res_type"], "url": command["url"]}
                self._next += 1
                self.resources.append(item)
                results.append(item)
            elif kind == "lovelace/resources/update":
                item = next(item for item in self.resources if item["id"] == command["resource_id"])
                item.update(type=command["res_type"], url=command["url"])
                results.append(item)
            elif kind == "lovelace/resources/delete":
                self.resources = [item for item in self.resources if item["id"] != command["resource_id"]]
                results.append(None)
            elif kind == "lovelace/dashboards/list":
                results.append([dict(item) for item in self.dashboards])
            elif kind == "lovelace/dashboards/create":
                item = {key: value for key, value in command.items() if key != "type"}
                item["id"] = item["url_path"]
                self.dashboards.append(item)
                results.append(item)
            elif kind == "lovelace/dashboards/delete":
                self.dashboards = [item for item in self.dashboards if item["id"] != command["dashboard_id"]]
                results.append(None)
            elif kind == "lovelace/config/save":
                self.configs[command["url_path"]] = command["config"]
                results.append(None)
            else:
                raise AssertionError(kind)
        return results


class TabletDashboardTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.root)
        self.ha = FakeHomeAssistant()
        self.slug = "abc123_future_homes_tech_app"
        self.dashboard = self.make()

    def make(self):
        return TABLET.TabletDashboard(
            config_directory=self.root / "homeassistant",
            state_path=self.root / "data" / "tablet_dashboard.json",
            websocket=self.ha,
            app_slug=lambda: self.slug,
        )

    def test_first_start_adds_a_sidebar_dashboard_for_everyone(self):
        status = self.dashboard.ensure()
        self.assertTrue(status["installed"])
        self.assertEqual(status["url"], "/fht-tablet/home")
        (board,) = self.ha.dashboards
        self.assertEqual(board["url_path"], "fht-tablet")
        self.assertTrue(board["show_in_sidebar"])
        self.assertFalse(board["require_admin"])
        card = self.ha.configs["fht-tablet"]["views"][0]["cards"][0]
        self.assertEqual(card, {"type": "custom:fht-tablet-panel", "addon": self.slug})
        self.assertEqual(self.ha.configs["fht-tablet"]["views"][0]["type"], "panel")
        (resource,) = self.ha.resources
        self.assertEqual(resource["type"], "module")
        self.assertEqual(resource["url"], TABLET.resource_url())
        panel = self.root / "homeassistant" / "www" / "future_homes_tech" / "fht-tablet-panel.js"
        self.assertEqual(panel.read_text(encoding="utf-8"), TABLET.PANEL_SCRIPT)

    def test_restart_changes_nothing_and_keeps_a_customised_dashboard(self):
        self.dashboard.ensure()
        self.ha.configs["fht-tablet"]["views"][0]["title"] = "Kitchen wall"
        self.ha.calls.clear()
        self.make().ensure()
        self.assertNotIn("lovelace/config/save", self.ha.calls)
        self.assertNotIn("lovelace/dashboards/create", self.ha.calls)
        self.assertNotIn("lovelace/resources/create", self.ha.calls)
        self.assertEqual(self.ha.configs["fht-tablet"]["views"][0]["title"], "Kitchen wall")

    def test_an_app_update_refreshes_the_panel_resource_version(self):
        self.ha.resources = [
            {"id": "9", "type": "module", "url": "/local/future_homes_tech/fht-tablet-panel.js?v=old"},
            {"id": "10", "type": "module", "url": "/local/future_homes_tech/fht-tablet-panel.js?v=older"},
        ]
        self.dashboard.ensure()
        self.assertEqual(self.ha.resources, [{"id": "9", "type": "module", "url": TABLET.resource_url()}])

    def test_a_dashboard_deleted_in_home_assistant_stays_deleted(self):
        self.dashboard.ensure()
        self.ha.dashboards.clear()
        status = self.make().ensure()
        self.assertFalse(status["installed"])
        self.assertTrue(status["removed"])
        self.assertEqual(self.ha.dashboards, [])
        status = self.make().ensure(requested=True)
        self.assertTrue(status["installed"])
        self.assertEqual(len(self.ha.dashboards), 1)

    def test_remove_takes_everything_away_until_added_again(self):
        self.dashboard.ensure()
        status = self.dashboard.remove()
        self.assertFalse(status["installed"])
        self.assertEqual(self.ha.dashboards, [])
        self.assertEqual(self.ha.resources, [])
        self.assertFalse(self.dashboard.panel_path.exists())
        self.assertFalse(self.make().ensure()["installed"])
        self.assertTrue(self.make().ensure(requested=True)["installed"])

    def test_a_new_app_slug_repoints_the_card(self):
        self.dashboard.ensure()
        self.slug = "def456_future_homes_tech_app"
        self.make().ensure()
        card = self.ha.configs["fht-tablet"]["views"][0]["cards"][0]
        self.assertEqual(card["addon"], self.slug)

    def test_panel_script_is_valid_javascript_and_keeps_its_session_alive(self):
        script = TABLET.PANEL_SCRIPT
        self.assertIn('endpoint: "/ingress/session"', script)
        self.assertIn('"/ingress/validate_session"', script)
        self.assertIn("path=/api/hassio_ingress/", script)
        self.assertIn("tablet${search}", script)
        node = shutil.which("node")
        if node:
            path = self.root / "panel.js"
            path.write_text(script, encoding="utf-8")
            subprocess.run([node, "--check", str(path)], check=True)


if __name__ == "__main__":
    unittest.main()
