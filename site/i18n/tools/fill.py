# Builds a batch file from a table of translations: entries not in the table are kept as they are
# (selectors, file headers, time zones, brand names). Usage: fill.py cNN table.json
import json, sys
c, table = sys.argv[1], json.load(open(sys.argv[2], encoding='utf-8'))
en = json.load(open(f'/home/claude/onceqr/site/i18n/src/en/{c}.json', encoding='utf-8'))
out = {lang: [table.get(e, {}).get(lang, e) if isinstance(table.get(e), dict) else e for e in en] for lang in ('es', 'pt', 'de')}
unknown = [k for k in table if k not in en]
if unknown: print('not in batch:', unknown)
json.dump(out, open(f'/home/claude/onceqr/site/i18n/src/tr/{c}.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(c, 'translated', sum(1 for e in en if e in table), 'kept', sum(1 for e in en if e not in table))
