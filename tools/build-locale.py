#!/usr/bin/env python3
"""Build the preload localization module from its source and JSON dictionary."""
import sys, json
from pathlib import Path
from importlib.machinery import SourceFileLoader
loader = SourceFileLoader('locale_validator', str(Path(__file__).with_name('update-locale.py')))
validator = loader.load_module()
source, locale, output = map(Path, sys.argv[1:])
text = source.read_text(encoding='utf-8')
raw = locale.read_text(encoding='utf-8').rstrip('\n')
validator.load(raw.encode('utf-8'))
marker = '/*__AGY_ZH_DICTIONARY__*/ {}'
if text.count(marker) != 1:
    raise ValueError('Dictionary marker missing or repeated')
output.write_text(text.replace(marker, raw), encoding='utf-8')
