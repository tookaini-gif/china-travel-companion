"""Fingerprint application code, never configuration or private user data."""
import hashlib
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
def source_build_id():
    files=list((ROOT/'backend').rglob('*.py'))+list((ROOT/'classic/backend').glob('*.py'))+[ROOT/'classic/frontend/dist/index.html',ROOT/'web/chat.js',ROOT/'web/chat.css',ROOT/'web/preview.js']
    digest=hashlib.sha256()
    for path in sorted(files,key=lambda p:p.as_posix()):
        if path.is_file():
            digest.update(path.relative_to(ROOT).as_posix().encode('utf-8'))
            digest.update(path.read_bytes())
    return digest.hexdigest()[:16]
