import io
import os
import unittest
from unittest.mock import patch

from app.cli import _read_password
from app import cli


class ProvisioningCliTests(unittest.TestCase):
    def test_password_confirmation_uses_hidden_prompt(self):
        terminal = io.StringIO()
        terminal.isatty = lambda: True
        with patch("app.cli.sys.stdin", terminal), patch(
            "app.cli.getpass.getpass", side_effect=["NotARealPassphrase9", "NotARealPassphrase9"]
        ) as prompt:
            self.assertEqual(_read_password(), "NotARealPassphrase9")
            self.assertEqual(prompt.call_count, 2)

    def test_mismatch_and_noninteractive_input_fail_closed(self):
        terminal = io.StringIO()
        terminal.isatty = lambda: True
        with patch("app.cli.sys.stdin", terminal), patch(
            "app.cli.getpass.getpass", side_effect=["NotARealPassphrase9", "AnotherRealPassphrase9"]
        ):
            with self.assertRaisesRegex(ValueError, "did not match"):
                _read_password()
        with patch("app.cli.sys.stdin", io.StringIO()), patch("app.cli.getpass.getpass") as prompt:
            with self.assertRaisesRegex(RuntimeError, "interactive terminal"):
                _read_password()
            prompt.assert_not_called()

    def test_demo_seed_requires_both_explicit_development_guards(self):
        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop("ARG_ERP_ENV", None)
            os.environ.pop("ARG_ERP_ALLOW_DEMO_SEED", None)
            with self.assertRaisesRegex(RuntimeError, "Demo data is disabled"):
                cli.seed_cash_demo()

    def test_demo_database_path_guard_accepts_only_local_project_sqlite(self):
        with patch.dict(os.environ, {"ARG_ERP_ENV":"development", "ARG_ERP_ALLOW_DEMO_SEED":"YES"}):
            cli._require_local_development_database()
            with patch("app.cli.DATABASE_URL", "sqlite:///C:/temp/other.db"):
                with self.assertRaisesRegex(RuntimeError, "restricted to this project"):
                    cli._require_local_development_database()


if __name__ == "__main__":
    unittest.main()
