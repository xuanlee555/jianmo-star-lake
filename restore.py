"""运行 python3 restore.py，校验分卷和合并文件。已存在的文件不会被覆盖。"""
from pathlib import Path
import hashlib, json, tempfile
root = Path(__file__).resolve().parent
info = json.loads((root / "parts.json").read_text(encoding="utf-8"))
def local(name):
    p = (root / name).resolve()
    p.relative_to(root)
    return p

def checked(p, record):
    h = hashlib.sha256()
    with p.open("rb") as f:
        for block in iter(lambda: f.read(1024 * 1024), b""):
            h.update(block)
    if p.stat().st_size != record["size"] or h.hexdigest() != record["sha256"]:
        raise ValueError(f"文件校验失败 {p.name}")
target = local(info["path"])
with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as out:
    tmp = Path(out.name)
try:
    with tmp.open("wb") as out:
        for part in info["parts"]:
            p = local(part["path"])
            checked(p, part)
            out.write(p.read_bytes())
    checked(tmp, info)
    if not target.exists():
        target.hardlink_to(tmp)
    checked(target, info)
    print("校验成功", target.name, info["sha256"])
finally:
    tmp.unlink(missing_ok=True)
