import io
from pathlib import Path
import tarfile
import tempfile
import unittest

from publish import KEEP, publish


class ReleaseTest(unittest.TestCase):
    def test_release(self):
        data = Path("site.tar").read_bytes()
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            current = root / "current"
            for i in range(KEEP + 1):
                publish(root, f"{i:040x}", data)
                self.assertTrue(current.readlink().name.startswith(f"{i:040x}-"))
            self.assertEqual(len(list(root.glob("*-*"))), KEEP)
            dist = Path("dist")
            files = [p for p in dist.rglob("*") if p.is_file()]
            for asset in files:
                self.assertEqual((current / asset.relative_to(dist)).read_bytes(), asset.read_bytes())

            active = current.readlink()
            for missing in ("unexpected", ".js", ".css", ".svg", ".png", ".txt", ".html"):
                incomplete = io.BytesIO()
                with tarfile.open(fileobj=incomplete, mode="w") as archive:
                    for asset in files:
                        if asset.suffix != missing:
                            archive.add(asset, arcname=asset.relative_to(dist))
                    if missing == "unexpected":
                        archive.add("dist/index.html", arcname="unexpected.txt")
                with self.assertRaises(ValueError):
                    publish(root, "b" * 40, incomplete.getvalue())
                self.assertEqual(current.readlink(), active)
                self.assertEqual(len(list(root.glob("*-*"))), KEEP)


if __name__ == "__main__":
    unittest.main()
