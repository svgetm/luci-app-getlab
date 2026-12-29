import { load_catalog, translate } from 'luci.core';
import { readfile } from 'fs';

assert(load_catalog('ru', 'usr/lib/lua/luci/i18n'));
let entries = split(trim(readfile(ARGV[0])), '\n\n');
shift(entries);
for (let entry in entries) {
    let lines = split(entry, '\n');
    assert(lines[0] == 'msgctxt "getlab"');
    let key = json(substr(lines[1], 6));
    assert(translate(key, 'getlab') == json(substr(lines[2], 7)), key);
}
print('Translations verified: ', length(entries), '\n');
