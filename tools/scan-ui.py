#!/usr/bin/env python3
"""Extract candidate UI literals from a locally obtained Antigravity main.js.
Review candidates manually; this script never edits the input or app, executes JS,
or uploads data. Heuristic extraction, not complete i18n coverage.
Usage: python3 antigravity-scan-ui.py MAIN_JS DICTIONARY_JSON OUTPUT_JSON
"""
import argparse
import collections
import json
import pathlib
import re

p = argparse.ArgumentParser(description=__doc__)
p.add_argument('main_js', type=pathlib.Path)
p.add_argument('dictionary_json', type=pathlib.Path)
p.add_argument('output_json', type=pathlib.Path)
a = p.parse_args()
source = a.main_js.read_text(encoding='utf-8')
dictionary = json.loads(a.dictionary_json.read_text(encoding='utf-8'))
if not isinstance(dictionary, dict):
    p.error('dictionary must be a JSON object')
if a.output_json.resolve() in (a.main_js.resolve(), a.dictionary_json.resolve()):
    p.error('output must differ from inputs')
# The minifier changes variable names across versions. Support a generic React
# createElement receiver, and extract only simple literal props/text children.
q = r'"(?:[^"\\\r\n]|\\.)*"'
patterns = [
    ('prop', re.compile(r'(?:\b(?:label|title|description|placeholder|tooltip|buttonText|accessText|planSubtitle|emptyMessage|heading|message|subtext)|"aria-label")\s*:\s*(' + q + r')')),
    ('child', re.compile(r'\b[A-Za-z_$][\w$]*\.createElement\("(?:span|div|p|h[1-6]|button|label|a|strong|small)"\s*,\s*(?:null|\{[^{}\n]{0,450}\})\s*,\s*(' + q + r')')),
]
found = collections.defaultdict(set)
for kind, pattern in patterns:
    for match in pattern.finditer(source):
        try:
            t = json.loads(match[1]).strip()
        except (ValueError, TypeError):
            continue
        if (2 <= len(t) <= 300 and re.match(r'[A-Z][A-Za-z0-9 (\-]', t)
                and re.fullmatch(r'[\x20-\x7e\u2013\u2014\u2019\u2018\u2026]+', t)
                and not re.search(r'https?://|[{}<>\\]|[\w]+\.[\w]+\.[\w]+', t)):
            found[t].add(kind)
missing = [{'source': text, 'translation': '', 'match': sorted(kinds)}
           for text, kinds in sorted(found.items(), key=lambda item: item[0].lower())
           if not dictionary.get(text)]
a.output_json.write_text(json.dumps(missing, ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
print(f'候选 {len(found)} 条；已有译文 {len(found)-len(missing)} 条；待审核 {len(missing)} 条：{a.output_json}')
