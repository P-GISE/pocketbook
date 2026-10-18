"""Validate the numbered documentation, local links, and task references."""

from pathlib import Path
import re
from urllib.parse import unquote

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
DOCUMENTS = [
    "00_문서_가이드.md", "01_시스템_개요.md", "02_기능_설계.md",
    "03_데이터베이스_설계.md", "04_API_명세.md", "05_업무_플로우.md",
    "06_프런트엔드_구조.md", "07_백엔드_구조.md", "08_운영_배포.md",
    "09_위험요소_및_개선포인트.md", "10_파일_점검_현황.md", "99_해야할일..md",
]


def check():
    errors = []
    bodies = {}
    for name in DOCUMENTS:
        path = DOCS / name
        if not path.is_file():
            errors.append(f"Missing document: {name}")
            continue
        body = bodies[name] = path.read_text(encoding="utf-8")
        if "문서 상태:" not in body:
            errors.append(f"Missing document status: {name}")
        if not re.search(r"^## .*완료 기준", body, re.MULTILINE):
            errors.append(f"Missing completion criteria: {name}")

    links = 0
    for path in [*(DOCS / name for name in bodies), ROOT / "README.md", DOCS / "AGENTS.md", DOCS / "development-tools.md", DOCS / "file-inventory.md"]:
        for target in re.findall(r"\]\(([^)]+)\)", path.read_text(encoding="utf-8")):
            if "://" in target or target.startswith("mailto:"):
                continue
            local = unquote(target.split("#", 1)[0])
            if local:
                links += 1
                if not (path.parent / local).exists():
                    errors.append(f"Broken local link in {path.name}: {target}")

    tasks = bodies.get(DOCUMENTS[-1], "")
    known_tasks = set(re.findall(r"^\| (TASK-\d{3}) \|", tasks, re.MULTILINE))
    for name, body in bodies.items():
        if name in {DOCUMENTS[0], DOCUMENTS[-1]}:
            continue
        for task in set(re.findall(r"TASK-\d{3}", body)):
            if task not in known_tasks:
                errors.append(f"Unknown task in {name}: {task}")

    guide = bodies.get(DOCUMENTS[0], "")
    for name in DOCUMENTS[1:]:
        if f"]({name})" not in guide:
            errors.append(f"Guide has no link to {name}")
    agents = (DOCS / "AGENTS.md").read_text(encoding="utf-8")
    for name in [DOCUMENTS[0], DOCUMENTS[-1], DOCUMENTS[-2]]:
        if name not in agents:
            errors.append(f"AGENTS has no entry point for {name}")

    if errors:
        raise SystemExit("\n".join(errors))
    print(f"CHK-006 passed: {len(bodies)} documents, {links} local links, status/completion sections, task references, AGENTS entry points")


if __name__ == "__main__":
    check()
