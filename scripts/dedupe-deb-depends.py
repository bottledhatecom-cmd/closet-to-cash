#!/usr/bin/env python3
"""Rewrite a .deb control Depends line so each package appears once, in order."""
import sys
from pathlib import Path

control_path = Path(sys.argv[1])
text = control_path.read_text()
out = []
for line in text.splitlines():
    if line.startswith('Depends:'):
        raw = line.split(':', 1)[1]
        parts = [p.strip() for p in raw.split(',') if p.strip()]
        seen = []
        for part in parts:
            name = part.split('|', 1)[0].split('(', 1)[0].strip()
            if name not in [p.split('|', 1)[0].split('(', 1)[0].strip() for p in seen]:
                seen.append(part)
        line = 'Depends: ' + ', '.join(seen)
    out.append(line)
control_path.write_text('\n'.join(out) + '\n')
print('depends deduped')
