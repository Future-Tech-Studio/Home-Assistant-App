"""The tablet and wall display dashboard is served through Ingress."""

import io
from pathlib import Path
import re
import unittest
from unittest.mock import Mock

from test_server import SERVER, MODULE_PATH

WEB = MODULE_PATH.with_name("web")


class TabletDashboardTests(unittest.TestCase):
    def handler(self, path="/tablet"):
        handler = object.__new__(SERVER.FutureHomesTechRequestHandler)
        handler.web_root = WEB
        handler.headers = {}
        handler.path = path
        handler.wfile = io.BytesIO()
        handler.send_response = Mock()
        handler.send_header = Mock()
        handler.end_headers = Mock()
        handler._request_is_allowed = Mock(return_value=True)
        return handler

    def test_tablet_route_serves_the_tablet_shell_with_a_strict_policy(self):
        handler = self.handler()
        handler.do_GET()
        document = handler.wfile.getvalue().decode()
        handler.send_response.assert_called_with(SERVER.HTTPStatus.OK)
        self.assertIn('src="tablet.js"', document)
        self.assertIn('href="tablet.css"', document)
        self.assertIn('viewport-fit=cover', document)
        policy = dict(call.args for call in handler.send_header.call_args_list)["Content-Security-Policy"]
        self.assertIn("script-src 'self';", policy)
        self.assertNotIn("unsafe-inline", policy)

    def test_tablet_page_has_no_inline_script_or_style(self):
        document = (WEB / "tablet.html").read_text(encoding="utf-8")
        self.assertIsNone(re.search(r"<script(?![^>]*\bsrc=)", document))
        self.assertNotIn("<style", document)
        self.assertNotIn(" style=", document)

    def test_tablet_assets_are_approved_and_present(self):
        for path in ("/tablet.js", "/tablet-host.js", "/tablet.css", "/tablet-blueprint.svg"):
            filename, _content_type = SERVER.INTERFACE_ASSETS[path]
            self.assertTrue((WEB / filename).is_file(), filename)
            handler = self.handler(path)
            handler.do_GET()
            handler.send_response.assert_called_with(SERVER.HTTPStatus.OK)
            self.assertEqual(handler.wfile.getvalue(), Path(WEB, filename).read_bytes())
            handler.send_header.assert_any_call("Cache-Control", "no-cache")

    def test_tablet_layout_never_reads_the_user_agent(self):
        script = "".join((WEB / name).read_text(encoding="utf-8") for name in ("tablet.js", "tablet-host.js"))
        self.assertNotIn("userAgent", script)
        self.assertNotIn("navigator.platform", script)


if __name__ == "__main__":
    unittest.main()
