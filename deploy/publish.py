#!/usr/bin/python3 -I
"""Forced SSH command for the Collider 118 site. Accept only a static Vite build."""

import fcntl
import hashlib
import io
import os
from pathlib import Path
import re
import shutil
import sys
import tarfile
import tempfile


RELEASES = Path("/var/www/collider-118.summonsense.com/releases")
LIMIT = 16 * 1024 * 1024
KEEP = 5


def unpack(data, dest):
    files = set()
    with tarfile.open(fileobj=io.BytesIO(data), mode="r:") as archive:
        for item in archive:
            if item.isdir() and item.name == "assets":
                continue
            if not item.isfile() or not re.fullmatch(
                r"index\.html|favicon\.svg|collider-118\.png|three-LICENSE\.txt|assets/index-[\w-]+\.(?:js|css)",
                item.name, re.ASCII
            ) or not 0 < item.size <= LIMIT or item.sparse is not None:
                raise ValueError(f"Unexpected build entry: {item.name!r}")
            files.add(item.name)
            target = dest / item.name
            target.parent.mkdir(exist_ok=True)
            with target.open("xb") as output:
                shutil.copyfileobj(archive.extractfile(item), output)

    required = {"index.html", "favicon.svg", "collider-118.png", "three-LICENSE.txt"}
    if not required <= files:
        raise ValueError("Incomplete static website")
    html = (dest / "index.html").read_text(encoding="utf-8")
    bundle = re.search(r'src="/(assets/index-[\w-]+\.js)"', html)
    styles = re.search(r'href="/(assets/index-[\w-]+\.css)"', html)
    if not bundle or not styles or files != required | {bundle[1], styles[1]}:
        raise ValueError("Game assets do not match index.html")


def publish(root, revision, data):
    os.umask(0o022)
    with (root / ".lock").open("a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        release = Path(tempfile.mkdtemp(prefix=revision + "-", dir=root))
        try:
            unpack(data, release)
            release.chmod(0o755)
            pending = root / ".next"
            pending.unlink(missing_ok=True)
            pending.symlink_to(release.name)
            pending.replace(root / "current")
        except Exception:
            shutil.rmtree(release)
            raise

        older = sorted(
            (p for p in root.iterdir() if p != release and re.fullmatch(r"[a-f0-9]{40}-[\w-]+", p.name)),
            key=lambda p: p.stat().st_mtime_ns, reverse=True
        )
        for path in older[KEEP - 1:]:
            shutil.rmtree(path)
        print(f"Published {release.name}")


if __name__ == "__main__":
    match = re.fullmatch(r"publish ([a-f0-9]{40}) ([a-f0-9]{64})", os.environ.get("SSH_ORIGINAL_COMMAND", ""))
    if not match:
        sys.exit("Expected a release revision and SHA-256 checksum")
    data = sys.stdin.buffer.read(LIMIT + 1)
    if len(data) > LIMIT or hashlib.sha256(data).hexdigest() != match[2]:
        sys.exit("Archive too large or checksum mismatch")
    publish(RELEASES, match[1], data)
