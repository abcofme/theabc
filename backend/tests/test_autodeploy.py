import os
from pathlib import Path
import subprocess
import tempfile
import unittest


SCRIPT = Path(__file__).resolve().parents[2] / "deploy" / "autodeploy.sh"
BUILD = ["compose build web", "compose build stt", "compose build migrate"]
UP = "compose up --no-build --remove-orphans --wait --wait-timeout 600"

# Run the real control flow in an empty directory, with no access to Git or Docker.
HARNESS = """
cd() { test "$1" = /opt/theabc; }
git() { if [ "$1" = rev-parse ]; then echo next; fi; }
python3() { echo "$BUILD_OPTION"; }
docker() {
    echo "$*" >> calls
    test "$*" != "$FAIL_COMMAND"
}
source "$1"
"""


class AutodeployTests(unittest.TestCase):
    def run_deploy(self, option="--build", fail=""):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        directory = Path(tmp.name)
        deployed = directory / ".deployed-commit"
        failed = directory / ".failed-commit"
        deployed.write_text("previous\n")
        result = subprocess.run(
            ["bash", "-c", HARNESS, "test", str(SCRIPT)], cwd=directory,
            env={**os.environ, "BUILD_OPTION": option, "FAIL_COMMAND": fail},
            text=True, capture_output=True,
        )
        self.assertEqual(result.returncode, int(bool(fail)), result.stderr)
        self.assertEqual(deployed.read_text().strip(), "previous" if fail else "next")
        if fail:
            self.assertEqual(failed.read_text().strip(), "next")
        else:
            self.assertFalse(failed.exists())
        return (directory / "calls").read_text().splitlines()

    def test_builds_each_image_once_before_starting_services(self):
        self.assertEqual(self.run_deploy(), [*BUILD, UP, "image prune -f"])

    def test_approved_images_skip_all_builds(self):
        self.assertEqual(self.run_deploy("--no-build"), [UP, "image prune -f"])

    def test_build_failure_leaves_running_services_alone(self):
        for i, command in enumerate(BUILD):
            with self.subTest(command=command):
                self.assertEqual(self.run_deploy(fail=command), BUILD[:i + 1])
