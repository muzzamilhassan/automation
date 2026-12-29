"""Checks a job before anything is drawn. KINDS is the one list of fields and text limits (LIMITS.md says the same in words)."""
import re

TITLE, BRAND, NOTE = 40, 26, 110
# upright films (tall: true): the limits that are smaller there, by place
TALL_TITLE = 48
TALL = {'words.a': 60, 'words.b': 60, 'big.value': 12, 'big.start': 12, 'fall.label': 40, 'falls.label': 40, 'bars.label': 40, 'list.label': 40, 'list.rows.text': 44,
        'quote.text': 130, 'paper.title': 24, 'paper.rows.text': 24, 'paper.rows.value': 10, 'talk.say.text': 40, 'years.big': 10}
SHAPES = ('three-dips', 'climb', 'crash', 'slow-back', 'bubble', 'flat')
DRAWS = ('house', 'bank', 'mill', 'man', 'woman', 'calendar', 'light', 'coins', 'rain', 'road', 'umbrella', 'scale', 'clock')
HAIR = {'dark': '#3B2E28', 'brown': '#6b4a2a', 'fair': '#C99A4B', 'grey': '#D5D5D5', 'red': '#A6522B'}


class Text:
    def __init__(self, most): self.most = most


class Num:
    def __init__(self, lo=None, hi=None): self.lo, self.hi = lo, hi


class One:
    def __init__(self, *of): self.of = of


class Many:
    def __init__(self, lo, hi, item): self.lo, self.hi, self.item = lo, hi, item


T, FLAG = 'time', 'flag'


class Hair: pass


# a name that ends in ? may be left out
def _fall(label, amount, pct, back):
    return {'label' + ('?' if label == 44 else ''): Text(label), 'hi': {'n': Num(0), 'text': Text(amount), 't': T},
            'lo': {'n': Num(0), 'text': Text(amount), 't': T}, 'pct?': {'text': Text(pct), 't': T}, 'back?': {'text': Text(back), 't': T}}


KINDS = {
    'words': {'a': Text(80), 't': T, 'b?': Text(80), 'tB?': T, 'tone?': One('gold', 'red')},
    'big': {'value': Text(14), 't': T, 'start?': Text(14), 'startT?': T, 'label?': Text(46), 'endLabel?': Text(46), 'tone?': One('gold', 'red')},
    'fall': _fall(44, 12, 8, 22),
    'falls': {'label?': Text(44), 'rows': Many(2, 4, _fall(16, 10, 7, 12))},
    'bars': {'label?': Text(44), 't?': T, 'rows': Many(2, 4, {'text': Text(26), 'value': Text(12), 'n': Num(0), 't': T, 'hl?': FLAG})},
    'recover': {'points': Many(1, 4, {'loss': Num(1, 95), 't': T, 'gainT': T}), 'run?': {'t': T, 'to': Num(5, 95)}},
    'path': {'shape': One(*SHAPES), 'marks?': Many(0, 4, {'text': Text(18), 't': T, 'at': Num(0, 1), 'tone?': One('gold', 'red', 'ink')})},
    'list': {'label?': Text(44), 't?': T, 'rows': Many(2, 5, {'text': Text(52), 't': T, 'hl?': FLAG})},
    'quote': {'text': Text(170), 'by': Text(64), 't': T, 'hot?': Text(40), 'hotT?': T, 'tone?': One('gold', 'red')},
    'paper': {'look': One('letter', 'newspaper'), 'title': Text(28), 't': T, 'rows?': Many(0, 5, {'text': Text(30), 'value?': Text(12), 't': T})},
    'talk': {'people': Many(1, 3, {'hair?': Hair(), 'hat?': FLAG, 'woman?': FLAG, 'mood': Num(-1, 1)}), 't': T, 'say': Many(1, 3, {'who': Num(0, 2), 'text': Text(44), 't': T})},
    'years': {'fromYear': Num(1000, 3000), 'toYear': Num(1000, 3000), 't': T, 'big?': Text(14), 'bigT?': T},
    'share': {'parts': Many(2, 3, {'text': Text(24), 'pct': Num(5, 100), 't': T, 'tone?': One('gold', 'blue', 'red', 'dim')}), 'loss?': {'pct': Num(1, 100), 't': T, 'text': Text(30)}},
    'many': {'count': Num(4, 12), 't': T, 'one?': {'t': T, 'text': Text(24)}, 'all?': {'t': T, 'text': Text(30)}},
    'picture': {'items': Many(1, 3, {'draw': One(*DRAWS), 'label?': Text(22), 't': T})},
}


def is_num(x): return isinstance(x, (int, float)) and not isinstance(x, bool) and x == x


class Check:
    def __init__(self, tall=False): self.bad, self.warn, self.tall, self.kind = [], [], tall, ''

    def value(self, v, rule, at, span):
        if rule is T:
            if not is_num(v): self.bad.append(f'{at}: must be a time in seconds, got {v!r}')
            elif not span[0] <= v <= span[1]: self.bad.append(f'{at}: time {v} is outside {span[0]} to {span[1]}')
        elif rule is FLAG:
            if not isinstance(v, bool): self.bad.append(f'{at}: must be true or false, got {v!r}')
        elif isinstance(rule, Text):
            if not isinstance(v, str) or not v.strip(): self.bad.append(f'{at}: must be a text, got {v!r}')
            else:
                most = TALL.get(self.kind + re.sub(r'\[\d+\]', '', at.split(')')[-1]), rule.most) if self.tall else rule.most
                if len(v) > most: self.warn.append(f'{at}: {len(v)} characters, the limit is {most}')
        elif isinstance(rule, Num):
            if not is_num(v): self.bad.append(f'{at}: must be a number, got {v!r}')
            elif (rule.lo is not None and v < rule.lo) or (rule.hi is not None and v > rule.hi): self.bad.append(f'{at}: {v} is outside {rule.lo} to {rule.hi}')
        elif isinstance(rule, One):
            if v not in rule.of: self.bad.append(f'{at}: "{v}" is not one of {", ".join(rule.of)}')
        elif isinstance(rule, Hair):
            if not isinstance(v, str) or not (v in HAIR or re.fullmatch(r'#[0-9a-fA-F]{6}', v)): self.bad.append(f'{at}: "{v}" is not #rrggbb or one of {", ".join(HAIR)}')
        elif isinstance(rule, Many):
            if not isinstance(v, list): self.bad.append(f'{at}: must be a list')
            elif not rule.lo <= len(v) <= rule.hi: self.bad.append(f'{at}: has {len(v)}, must have {rule.lo} to {rule.hi}')
            else:
                for i, x in enumerate(v): self.value(x, rule.item, f'{at}[{i}]', span)
        else: self.fields(v, rule, at, span)

    def fields(self, v, rules, at, span):
        if not isinstance(v, dict): return self.bad.append(f'{at}: must be an object')
        names = {k.rstrip('?') for k in rules}
        for k, rule in rules.items():
            name = k.rstrip('?')
            if v.get(name) is None:
                v.pop(name, None)
                if not k.endswith('?'): self.bad.append(f'{at}: "{name}" is missing')
            else: self.value(v[name], rule, f'{at}.{name}', span)
        for k in v:
            if k not in names: self.bad.append(f'{at}: unknown field "{k}"')

    def scene(self, s, at, span):
        if not isinstance(s, dict): return self.bad.append(f'{at}: must be an object')
        kind = s.get('kind')
        if kind not in KINDS: return self.bad.append(f'{at}: unknown kind "{kind}"')
        at = f'{at} ({kind})'; self.kind = kind
        body = {k: v for k, v in s.items() if k not in ('kind', 'from', 'to', 'note', 's')}
        for k in ('from', 'to'):
            if not is_num(s.get(k)): return self.bad.append(f'{at}: "{k}" must be a time in seconds')
        if s['to'] <= s['from']: self.bad.append(f'{at}: "to" must be after "from"')
        if s.get('note') is not None: self.value(s['note'], Text(NOTE), f'{at}.note', span)
        before = len(self.bad)
        self.fields(body, KINDS[kind], at, span)
        if len(self.bad) == before: self.rules(kind, body, at)

    def rules(self, kind, s, at):
        no = self.bad.append
        def pair(a, b):
            if (a in s) != (b in s): no(f'{at}: "{a}" and "{b}" go together')
        if kind == 'words': pair('b', 'tB')
        if kind == 'quote':
            pair('hot', 'hotT')
            if 'hot' in s and s['hot'] not in s['text']: no(f'{at}: hot "{s["hot"]}" is not in the quote')
        if kind == 'big':
            pair('start', 'startT')
            if 'start' in s and not all(re.search(r'\d', s[k]) for k in ('start', 'value')): no(f'{at}: start and value need a number in them')
            if 'start' in s and s['startT'] > s['t']: no(f'{at}: startT must be before t')
        if kind in ('fall', 'falls'):
            for i, r in enumerate(s['rows'] if kind == 'falls' else [s]):
                if r['hi']['n'] <= r['lo']['n']: no(f'{at} row {i}: hi.n must be more than lo.n')
        if kind == 'bars' and max(r['n'] for r in s['rows']) <= 0: no(f'{at}: every n is 0')
        if kind == 'recover':
            l = sorted(p['loss'] for p in s['points'])
            gap = 15 if self.tall else 8
            if any(b - a < gap for a, b in zip(l, l[1:])): no(f'{at}: two losses are closer than {gap}')
        if kind == 'path':
            l = sorted(m['at'] for m in s.get('marks', []))
            if any(b - a < .149 for a, b in zip(l, l[1:])): no(f'{at}: two marks are closer than 0.15')
        if kind == 'talk' and any(x['who'] not in range(len(s['people'])) for x in s['say']): no(f'{at}: "who" is not one of the people')
        if kind == 'years':
            pair('big', 'bigT')
            if not 0 <= s['toYear'] - s['fromYear'] <= 30: no(f'{at}: must be 0 to 30 years')
        if kind == 'share' and abs(sum(p['pct'] for p in s['parts']) - 100) > .5: no(f'{at}: the parts do not make 100%')

    def part(self, p, at):
        if not isinstance(p, dict): return self.bad.append(f'{at}: must be an object')
        if not is_num(p.get('dur')) or p['dur'] <= 0: return self.bad.append(f'{at}: "dur" must be seconds above 0')
        if p.get('title') is not None: self.value(p['title'], Text(TALL_TITLE if self.tall else TITLE), f'{at}.title', None)
        if not isinstance(p.get('scenes'), list) or not p['scenes']: return self.bad.append(f'{at}: "scenes" is empty or missing')
        span = (1.45 if p.get('title') and not self.tall else 0, p['dur'])
        for i, s in enumerate(p['scenes']): self.scene(s, f'{at} scene {i + 1}', span)
        times = [s['from'] for s in p['scenes'] if isinstance(s, dict) and is_num(s.get('from'))]
        if times != sorted(times): self.bad.append(f'{at}: the scenes are not in order of time')


def check_job(job, key):
    """Returns (part, problems, warnings)."""
    c = Check(bool(job.get('tall')))
    for k in ('fps', 'width', 'height'):
        if not is_num(job.get(k)) or job[k] <= 0: c.bad.append(f'job: "{k}" is missing')
    for k in ('brand', 'out'):
        if not isinstance(job.get(k), str) or not job[k].strip(): c.bad.append(f'job: "{k}" is missing')
    parts = [p for p in job.get('parts') or [] if isinstance(p, dict)]
    part = next((p for p in parts if str(p.get('key')) == key), None)
    if part is None: c.bad.append(f'job: no part "{key}" (it has {", ".join(str(p.get("key")) for p in parts) or "none"})')
    else:
        if c.tall:  # one part; its title and words may stand at the job
            part['title'] = part.get('title') or job.get('title'); part['words'] = part.get('words') or job.get('words') or []
            if not part['title']: c.bad.append('job: "title" is missing (tall)')
            if not isinstance(part['words'], list) or not all(isinstance(w, dict) and isinstance(w.get('w'), str) and is_num(w.get('t0')) and is_num(w.get('t1')) for w in part['words']): c.bad.append('job: "words" must be a list of {w, t0, t1}')
        c.part(part, f'part {key}')
    return part, c.bad, c.warn
