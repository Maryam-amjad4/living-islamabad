"""Display English source names consistently across Islamabad map layers."""
import re
import unicodedata

LETTERS = {'بی':'B', 'سی':'C', 'ڈی':'D', 'ای':'E', 'ایف':'F', 'جی':'G', 'ایچ':'H', 'آئی':'I',
           'آئ':'I', 'جے':'J', 'کے':'K', 'ایل':'L', 'ایم':'M'}
KNOWN = {'اسلام آباد':'Islamabad', 'اسلام آباد':'Islamabad', 'فیصل مسجد':'Faisal Mosque',
         'شاہ فیصل مسجد':'Faisal Mosque', 'بلیو ایریا':'Blue Area', 'دامن کوہ':'Daman-e-Koh'}
SECTOR = re.compile(r'(?:سیکٹر|sector)?\s*([A-Za-z]|' + '|'.join(LETTERS) +
                    r')[\s‐‑–—-]*(\d{1,2})(?:\s*[/⁄]\s*(\d))?', re.I)

def english(*values):
    for value in values:
        if not value:
            continue
        value = ''.join(str(unicodedata.decimal(c)) if c.isdecimal() else c
                        for c in unicodedata.normalize('NFC', value)
                        if unicodedata.category(c) != 'Cf').strip()
        if value in KNOWN:
            return KNOWN[value]
        match = SECTOR.fullmatch(value)
        if match:
            letter, number, sub = match.groups()
            return LETTERS.get(letter, letter.upper()) + '-' + number + ('/' + sub if sub else '')
        # Retain the Latin portion of bilingual labels. Never invent a translation.
        if re.search('[A-Za-z]', value):
            if re.search(r'[\u0600-\u06ff]', value) or any(c.isalpha() and 'LATIN' not in unicodedata.name(c, '') for c in value):
                value = re.sub(r'[^\x20-\x7e]+', ' ', value).strip(' ()[]-/|,')
            return ' '.join(value.split())
    return ''
