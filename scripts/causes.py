#!/usr/bin/env python3
"""The cause record: the questions every fault is asked, the check that each has an answer, and the gate that lets fix work start.

A record is one JSON file in `.claude/causes/`, one per list of faults put to Bean. Bean's table is printed from it, so a
question nobody answered cannot be left out unseen. The method is root CLAUDE.md, "Finding a cause".

    python scripts/causes.py form                          the blank record, each field with what it asks
    python scripts/causes.py check <record>                every missing or shallow answer (exit 1)
    python scripts/causes.py table <record>                the table for Bean
    python scripts/causes.py propose <record>              check, then stamp the time it was put to Bean
    python scripts/causes.py approve <record> --quote "…"  stamp Bean's yes: the words must be in a message Bean sent AFTER the proposal
    python scripts/causes.py open <record>                 this session builds these approved fixes
    python scripts/causes.py open --other <kind> "<what>"  this session's code work is no fault fix (kinds: OTHER)
    python scripts/causes.py open --trial "<what>"         edits in a throwaway copy, to prove a cause or try a fix; never committed
    python scripts/causes.py close <record>                after the build: refuses until each fault has its `after`
    python scripts/causes.py status                        what this session has open, and the lists waiting for Bean
    python scripts/causes.py --staged                      commit check (.githooks/sgs-gates.sh)
    python scripts/causes.py --hook                        Claude Code's hooks (.claude/settings.json): SessionStart, PreToolUse, Stop
    python scripts/causes.py --self-test

What is refused: an edit by the Edit or Write tool, or by a shell command that writes to the file, of route, block or theme code
(GUARDED) with no open work; a commit of it with no open work, on a trial, or on a record whose approval no longer covers it; a
builder agent with no open work (.claude/hooks/agent-reuse-brief.py); a reply that asks Bean to approve fixes no complete record
holds. It proves that each question was answered, never that
the answer is right: the `verifier` agent does that.
"""
import argparse
import copy
import datetime
import difflib
import glob
import hashlib
import importlib.util
import json
import os
import re
import subprocess
import tempfile
import sys

GUARDED = re.compile(r"""(?:scripts[/\\]computed-route[/\\](?!tests[/\\]|site-look[/\\]|README)|scripts[/\\]parity[/\\]lib[/\\]|(?<!\.claude[/\\])(?<!wp-content[/\\])plugins[/\\][\w-]+[/\\](?:src|includes|assets|scripts[/\\]dbschema)[/\\]|theme[/\\]sgs-theme[/\\](?!CLAUDE))[^\s"'<>|;]*""")
SLIP_LINES = 6
OTHER = {
    'feature': 'something new Bean asked for',
    'speed': 'the same result, sooner',
    'tooling': 'a tool, a gate or a test, no change to what a site shows',
    'tidy': 'comments, names, dead code, the same behaviour',
    'security': 'a security update',
    'slip': f'a typo, a wrong id or one mis-saved value that no rule or function produced, at most {SLIP_LINES} changed lines; seen cured on the page',
}
HERE = os.path.dirname(os.path.abspath(__file__))
LAYERS = ('draft', 'database', 'reading', 'filling', 'solving', 'building', 'comparison', 'block', 'theme', 'spec')
A_FAULT = re.compile(r"\b(fix\w*|issues?|problems?|(?:like|as in|match\w*) the draft|faults?|bugs?|wrong\w*|broken|regression\w*|mismatch\w*|does(?:n't| not) match)\b", re.I)
ASKS_YES = re.compile(r"\b(happy (?:for me|with|to proceed)|shall I|should I|(?:do you )?want me to|may I|can I|OK to|okay to|(?:please|to|you) approve\?|say (?:the word|yes|go)|your (?:yes|go|approval)|go ahead\?|waiting for your)(?!\w)", re.I)
SPEAKS_FIXES = re.compile(r"\b(root causes?|(?:the|its|each) causes?|(?:the|these|those|all) (?:\w+ )?fixes|cause and fix|(?:build|make) (?:the|this|these|them|it)\b)", re.I)
# Where a fix's value lives, in the order they are looked at. The first three carry a draft's value to a site for every
# item of its kind: the site stylesheet built from the draft's own files (tokens, page-wide rules, named sizes), a
# setting that exists, and the pipeline step that reads and writes a kind of difference (Spec 48, Spec 48A).
HOMES = ('none', 'stylesheet', 'existing', 'step', 'motion', 'custom-css', 'new')
ADDS_SETTING = re.compile(r"\b(new|own|separate|extra) (\w+ ){0,4}(setting|control|option)s?\b|\b(setting|control|option)s? of (its|their) own\b|\badds? an? (\w+ ){0,4}(setting|control|option)\b|\bbecomes? an? (\w+ ){0,2}setting\b", re.I)
SHALLOW = re.compile(r"\b(wrongly|incorrectly|fails? to|is broken|does(?:n't| not) work|overwrites)\b", re.I)
REASON = re.compile(r"\b(because|since|so that|so the|as the|which|when|where|while)\b|:", re.I)

FORM = {
    'title': 'What this list is, and which run it reads',
    'bean': ["Bean's words, in full, one entry per message"],
    'points': {'P1': 'each point, value and question in those words'},
    'found': [{'what': 'every difference that was found, however small, one entry each', 'where': 'page, width and state', 'to': 'F1 | cured | not a fault', 'proof': 'for cured and not a fault: the numbers on both sides now, or the ruling',
               'rows': [{'what': 'the saved comparison rows this entry answers: each field given (page, width, step, region, kind, what, name, draft, clone) is a pattern the whole value must match'}]}],
    'compared': ['every folder scripts/parity/visitor-compare.mjs wrote for this list, or "none: why no page was compared"'],
    'notFaults': [{'points': ['P2'], 'what': 'what looked wrong', 'why': 'the proof that it is right, a ruling, or a mistake of our own tool'}],
    'faults': [{
        'id': 'F1',
        'points': ['P1'],
        'seen': 'what a visitor sees, on which pages and sites',
        'measured': {'draft': 'number', 'clone': 'number', 'finished': 'number on the finished site, or "none: why"'},
        'since': {'who': 'mine | older | draft', 'commit': 'the commit that made it show (mine), or that wrote the rule (older); "" for a draft slip',
                  'how': 'which kept runs have it and which do not; whether the wrong value was there all along and something hid it',
                  'verdict': "Bean's own words on this part, with the item's id and date (each site's divergences.json, then the reviewed register in git); or \"none: where that was looked up\"",
                  'kept': [{'on': '2026-12-01', 'value': 'the value on the oldest clone that still runs, and in the page records and saved builds dated between it and now: two dates at least; "the part was missing" or "not measured: why" where there is none', 'right': False},
                           {'on': '2026-12-20', 'value': 'the value in the records of that date', 'right': 'true | false, or null where there is no value'}]},
        'lastFix': 'the fix it was given last time, why that was chosen and why it missed; or "none: how that was checked"',
        'layer': ' | '.join(LAYERS),
        'faultPoint': 'the first record line where the value is wrong, and the function that wrote it',
        'cause': 'why that function does so: the decision or assumption behind it, and what let the value do harm',
        'twin': {'where': 'a place where the same thing comes out right, on these sites', 'difference': 'exactly what differs, in the draft, the record or the branch taken'},
        'reach': {'how': 'the script or query that counted', 'places': 'number: how often the rule acts on every site', 'right': 'number', 'wrong': 'number',
                  'rollback': 'what would break if the rule were taken out'},
        'fix': {'rule': 'the new rule, aimed at the difference above, in terms of the kind of input', 'reuses': 'the helper, setting or existing check it extends, or what was searched',
                'home': {'kind': ' | '.join(HOMES), 'name': 'the site token, the setting, the pipeline step, the motion target or the part it lands on; none: the fix needs none of them',
                         'tried': 'the handoff files, the site stylesheet and the settings database first, then what the earlier homes in that order drew on the page',
                         'whyNew': 'only for new: why no setting, motion value or Custom CSS rule can hold it, and the two or more places that need it'}},
        'tried': {'reported': 'what happened on the page', 'second': 'another real case', 'opposite': 'a case that properly does the opposite', 'invented': 'a made-up case; any of the four may be "not tried: why"'},
        'check': {'run': 'the check that fails today', 'today': 'what it says now'},
        'verifier': {'verdict': 'confirmed | corrected', 'said': 'what the verifier agent found'},
        'after': {'onPage': 'after the build: what the page shows', 'newlyShown': 'what the change newly lets through, each looked at', 'newlyLost': 'values the last run saved and this one does not'},
    }],
}


def text(v):
    return v.strip() if isinstance(v, str) else ''


def git(*args, cwd=None):
    r = subprocess.run(['git', *args], cwd=cwd, capture_output=True, text=True, encoding='utf-8', errors='replace')
    return r.stdout.strip() if 0 == r.returncode else None


def clients_in(words):
    """The client names in a text, by the repo's own list of them (check-no-client-names.py)."""
    spec = importlib.util.spec_from_file_location('client_names', os.path.join(HERE, 'check-no-client-names.py'))
    mod = importlib.util.module_from_spec(spec)
    sys.modules['client_names'] = mod
    spec.loader.exec_module(mod)
    return mod.names_in(words)


def number(v):
    return isinstance(v, int) and not isinstance(v, bool)


def fault_problems(f, closing=False):
    bad = []

    def need(path, least=12):
        v = f
        for k in path.split('.'):
            v = v.get(k) if isinstance(v, dict) else None
        if len(text(v)) < least or re.match(r'(not (yet )?(counted|checked|known|measured yet)|unknown|unclear|tbd|todo|\?|no verifier|to be |will )', text(v), re.I):
            bad.append(f'{path}: no answer')
            return ''
        return text(v)

    for p in ('seen', 'since.how', 'lastFix', 'faultPoint', 'twin.where', 'twin.difference', 'reach.how', 'reach.rollback', 'fix.reuses', 'check.run', 'verifier.said'):
        need(p)
    for p in ('measured.draft', 'measured.clone', 'measured.finished', 'check.today'):
        need(p, 1)
    since = f.get('since') if isinstance(f.get('since'), dict) else {}
    if since.get('who') not in ('mine', 'older', 'draft'):
        bad.append('since.who: say mine, older or draft')
    elif 'draft' != since['who'] and not (re.fullmatch(r'[0-9a-f]{7,40}', text(since.get('commit'))) and git('cat-file', '-e', since['commit'] + '^{commit}') is not None):
        bad.append('since.commit: no such commit; find the one that made it show, or that wrote the rule')
    if f.get('layer') not in LAYERS:
        bad.append('layer: one of ' + ', '.join(LAYERS))
    cause, rule = need('cause', 40), need('fix.rule', 25)
    if cause and difflib.SequenceMatcher(None, cause.lower(), text(f.get('faultPoint')).lower()).ratio() > .75:
        bad.append('cause: repeats the fault point; say why it does that')
    if cause and SHALLOW.search(cause) and not REASON.search(cause):
        bad.append(f'cause: "{SHALLOW.search(cause).group(0)}" with no reason after it')
    if rule and clients_in(rule):
        bad.append(f'fix.rule: names a client ({", ".join(clients_in(rule))}), so it is a spot fix; say what kind of input it is about')
    reach = f.get('reach') if isinstance(f.get('reach'), dict) else {}
    if not all(number(reach.get(k)) for k in ('places', 'right', 'wrong')):
        bad.append('reach: places, right and wrong are whole numbers, counted on every site')
    elif reach['wrong'] < 1 or reach['right'] + reach['wrong'] > reach['places']:
        bad.append('reach: at least one place is wrong, and right + wrong is never more than places')
    for k in ('reported', 'second', 'opposite', 'invented'):
        v = need('tried.' + k, 8)
        if v.lower().startswith('not tried') and 'reported' == k:
            bad.append('tried.reported: the reported case is always tried, in a browser tab or by running the function on the saved record')
        elif v.lower().startswith('not tried') and len(v) < 20:
            bad.append(f'tried.{k}: "not tried" needs its reason')
    if text((f.get('verifier') or {}).get('verdict') if isinstance(f.get('verifier'), dict) else '') not in ('confirmed', 'corrected'):
        bad.append('verifier.verdict: confirmed or corrected, by the verifier agent')
    if closing:
        for p in ('after.onPage', 'after.newlyShown', 'after.newlyLost'):
            need(p)
    return bad


def home_problems(f):
    """A new setting is the last resort: an existing one, the motion panel and the block's Custom CSS come first."""
    fix = f.get('fix') if isinstance(f.get('fix'), dict) else {}
    home = fix.get('home') if isinstance(fix.get('home'), dict) else {}
    kind = home.get('kind')
    if kind not in HOMES:
        return ['fix.home.kind: one of ' + ', '.join(HOMES) + ' (none: the fix needs no setting)']
    if 'none' != kind and len(text(home.get('name'))) < 3:
        return ['fix.home.name: which setting, motion target or part']
    if 'new' == kind and (len(text(home.get('tried'))) < 30 or len(text(home.get('whyNew'))) < 30):
        return ['fix.home: a new setting needs what the existing settings, the motion panel and Custom CSS drew when tried, and why none of them can hold it']
    if 'new' != kind and ADDS_SETTING.search(text(fix.get('rule'))):
        return [f'fix.home: the rule adds a setting ("{ADDS_SETTING.search(text(fix["rule"])).group(0)}") but its home is not "new"']
    return []


def found_problems(found, ids):
    """Every difference found ends in a fault, cured or not a fault, so none is left out for its size."""
    if not isinstance(found, list) or not found:
        return ['record: found, every difference that was found and where each one went']
    out = []
    for n, d in enumerate(found, 1):
        name = f"found {n} ({text(d.get('what'))[:40]})"
        if len(text(d.get('what'))) < 8 or len(text(d.get('where'))) < 4:
            out.append(f'{name}: what differs, and on which page, width and state')
        if d.get('to') in ('cured', 'not a fault'):
            if len(text(d.get('proof'))) < 12:
                out.append(f'{name}: no proof')
        elif d.get('to') not in ids:
            out.append(f'{name}: goes to a fault on this list, "cured" or "not a fault"')
    return out + [f'{i}: no difference in found leads to it' for i in ids if i and i not in {d.get('to') for d in found}]


ROW_FIELDS = ('page', 'width', 'step', 'region', 'kind', 'what', 'name', 'draft', 'clone')


def compared_problems(compared, found):
    """Every difference the page comparison saved has a place in `found`: a list cannot be called whole while one is unanswered."""
    if isinstance(compared, str) and re.match(r'none: .{12,}', compared):
        return []
    if not isinstance(compared, list) or not compared:
        return ['record: compared, the folders the page comparison saved, or "none: why"']
    out, rows = [], []
    for folder in compared:
        files = sorted(glob.glob(os.path.join(folder, '*.json')))
        if not files:
            out.append(f'compared {folder}: no saved comparison there')
        for path in files:
            try:
                page = load(path)
            except (OSError, ValueError):
                page = {'error': 'the file cannot be read'}
            if page.get('error'):
                out.append(f"compared {os.path.basename(path)}: the page was not read ({text(page['error'])[:80]})")
            rows += [{**row, **{k: page.get(k) for k in ('page', 'width', 'step')}} for row in page.get('rows') or []]
    answered = [False] * len(rows)
    for n, entry in enumerate(found if isinstance(found, list) else [], 1):
        for p in entry.get('rows') or []:
            name = f"found {n} ({text(entry.get('what'))[:40]})"
            if set(p) - set(ROW_FIELDS):
                out.append(f"{name}: rows takes only {', '.join(ROW_FIELDS)}")
                continue
            if not p.get('what') or not any(p.get(k) for k in ('name', 'draft', 'clone')):
                out.append(f'{name}: a rows pattern names what differs and the thing or the values, so it cannot swallow other differences')
                continue
            try:
                hits = [i for i, row in enumerate(rows) if all(re.fullmatch(str(v), str(row.get(k, '')), re.S) for k, v in p.items())]
            except re.error as e:
                out.append(f'{name}: a rows pattern that is no pattern ({e})')
                continue
            if not hits:
                out.append(f'{name}: a rows pattern no saved difference matches')
            for i in hits:
                answered[i] = True
    left = {}
    for row, done in zip(rows, answered):
        if not done:
            left.setdefault((row.get('kind'), row.get('what'), str(row.get('draft'))[:40], str(row.get('clone'))[:40]), []).append(row)
    if left:
        out.append(f'compared: {sum(map(len, left.values()))} saved difference(s) of {len(left)} kinds have no place in found')
        out += [f"  {k[0]} {k[1]}: {k[2]} > {k[3]} ({len(v)}x, {v[0]['page']} {v[0]['width']} '{text(v[0].get('name'))[:30]}')" for k, v in sorted(left.items(), key=lambda x: -len(x[1]))]
    return out


def committed(commit):
    return git('show', '-s', '--format=%ad', '--date=format:%Y-%m-%d', commit)


def history_problems(f):
    """When the part was last right: a fault is called old, or new, only on Bean's verdict and on dated values, and the commit
    that is blamed lies between the last right date and the first wrong one after it."""
    since = f.get('since') if isinstance(f.get('since'), dict) else {}
    bad = []
    if len(text(since.get('verdict'))) < 12:
        bad.append("since.verdict: no answer; Bean's own words on this part, or \"none: where that was looked up\"")
    kept = since.get('kept') if isinstance(since.get('kept'), list) else []
    kept = [k for k in kept if isinstance(k, dict) and re.fullmatch(r'\d{4}-\d\d-\d\d', text(k.get('on'))) and text(k.get('value')) and k.get('right') in (True, False, None)]
    if len({k['on'] for k in kept}) < 2:
        bad.append('since.kept: the value on two dates at least, the oldest clone that still runs and a record between it and now, each right true, false or null')
        return bad
    bad += [f"since.kept {k['on']}: right is null, so say why there is no value" for k in kept if k['right'] is None and len(text(k['value'])) < 12]
    right = max((k['on'] for k in kept if k['right'] is True), default=None)
    if right is None:
        return bad
    if 'older' == since.get('who'):
        bad.append(f'since.who: it was right on {right}, so it is not older: name the change after that date')
        return bad
    wrong = min((k['on'] for k in kept if k['right'] is False and k['on'] >= right), default=None)
    day = committed(text(since.get('commit'))) if text(since.get('commit')) else None
    if day and (day < right or wrong and day > wrong):
        bad.append(f"since.commit: made on {day}, but the part was still right on {right}" + (f' and already wrong on {wrong}' if wrong else ''))
    return bad


def problems(rec, closing=False):
    out = []
    if not rec.get('points'):
        out.append("record: points, each point of Bean's words")
    faults = rec.get('faults') if isinstance(rec.get('faults'), list) else []
    if not text(rec.get('title')) or not rec.get('bean'):
        out.append("record: title and Bean's own words are needed")
    if not faults:
        out.append('record: no fault')
    ids = [f.get('id') for f in faults]
    if len(set(ids)) != len(ids) or not all(ids):
        out.append('record: each fault has an id of its own')
    for f in faults:
        if not f.get('points'):
            out.append(f"{f.get('id')} points: which of Bean's points this answers")
        out += [f"{f.get('id')} {p}" for p in fault_problems(f, closing)]
        # A list Bean has said yes to is held to the rule it was approved under.
        if not (rec.get('approval') or {}).get('quote'):
            out += [f"{f.get('id')} {p}" for p in history_problems(f) + home_problems(f)]
    out += found_problems(rec.get('found'), ids)
    # A list already put to Bean is held to the rule it was put under.
    if not rec.get('proposed'):
        out += compared_problems(rec.get('compared'), rec.get('found'))
    said = {p for f in faults for p in f.get('points') or []} | {p for n in rec.get('notFaults') or [] for p in n.get('points') or []}
    out += [f'point {p}: in no fault and not among notFaults' for p in rec.get('points') or {} if p not in said]
    out += [f"notFaults {n.get('what')}: no proof" for n in rec.get('notFaults') or [] if len(text(n.get('why'))) < 12]
    return out


def verifier_ran(record, session):
    """Whether a verifier agent was given this record file in this session."""
    name = os.path.basename(record)
    try:
        with open(os.path.join(transcripts(), f'{session}.jsonl'), encoding='utf-8', errors='replace') as fh:
            for line in fh:
                if '"subagent_type":"verifier"' in line.replace(': ', ':') and name in line:
                    return True
    except OSError:
        return False
    return False


def stamp(rec):
    """What Bean's yes covers: the faults with their causes and fixes. A changed fix or a new fault needs a new yes."""
    core = [[f.get('id'), f.get('cause'), (f.get('fix') or {}).get('rule')] for f in rec.get('faults') or []]
    return hashlib.sha256(json.dumps(core, sort_keys=True).encode()).hexdigest()[:16]


def unapproved(rec):
    a = rec.get('approval') or {}
    if not rec.get('proposed'):
        return 'it was never put to Bean (`propose`)'
    if not a.get('quote'):
        return "Bean has not said yes (`approve --quote` with Bean's words)"
    if a.get('covers') != stamp(rec):
        return 'a fault, cause or fix changed after Bean said yes; put it to Bean again'
    return None


# --- Bean's words ------------------------------------------------------------------------------------------------------------

def bean_messages(folder):
    """(time, words) of what Bean typed, from this project's session transcripts: never a tool result, a notice or a summary."""
    for path in glob.glob(os.path.join(folder, '*.jsonl')):
        with open(path, encoding='utf-8', errors='replace') as fh:
            for line in fh:
                if '"type":"user"' not in line and '"queued_command"' not in line:
                    continue
                try:
                    d = json.loads(line)
                except ValueError:
                    continue
                a = d.get('attachment') or {}
                # Only a message whose origin is a person: another session's, an agent's and a notice carry another kind.
                if d.get('isSidechain') or d.get('isMeta') or d.get('isCompactSummary') or 'human' != (d.get('origin') or a.get('origin') or {}).get('kind'):
                    continue
                if 'user' == d.get('type'):
                    c = (d.get('message') or {}).get('content')
                    words = c if isinstance(c, str) else ' '.join(x.get('text', '') for x in c or [] if isinstance(x, dict) and 'text' == x.get('type'))
                else:
                    if 'queued_command' != a.get('type') or 'prompt' != a.get('commandMode', 'prompt'):
                        continue
                    c = a.get('prompt')
                    words = c if isinstance(c, str) else ' '.join(x.get('text', '') for x in c or [] if isinstance(x, dict))
                words = own_words(words)
                if words and not re.match(r'\[SYSTEM|<command-|<local-command|This session is being continued', words):
                    yield d.get('timestamp', ''), words


def own_words(words):
    """What Bean typed, without what the harness or a paste put round it."""
    return re.sub(r'<(system-reminder|task-notification|pasted_content|ide_\w+)\b.*?</\1[^>]*>', '', words, flags=re.S).strip()


def squash(s):
    return re.sub(r'[^\w ]+', '', re.sub(r"\s+", ' ', s.replace("n't", ' not').replace('n’t', ' not'))).strip().lower()


NO = re.compile(r"\b(not|no|never|stop|wait|before you|until)\b")


def find_yes(quote, after, messages):
    """The message holding the quote, sent after the proposal. A quote of under 4 words must be a whole sentence of it, and the
    sentence it stands in neither refuses nor asks."""
    q = squash(quote)
    for when, words in messages:
        if when <= after or not q:
            continue
        for sentence in re.split(r'(?<=[.!?])\s+|\n+', own_words(words)):
            w = squash(sentence)
            if (q == w or (len(q.split()) > 3 and q in w)) and not NO.search(w) and not sentence.strip().endswith('?'):
                return when, words
    return None


def transcripts():
    home = os.path.expanduser('~/.claude/projects')
    main = os.path.dirname(git('rev-parse', '--path-format=absolute', '--git-common-dir', cwd=HERE) or '').replace('/', '\\')
    return os.path.join(home, re.sub(r'[^A-Za-z0-9]', '-', main[:1].lower() + main[1:]))


# --- what this session is working on -----------------------------------------------------------------------------------------

def work_file(session):
    common = git('rev-parse', '--path-format=absolute', '--git-common-dir', cwd=HERE)
    return os.path.join(common, 'sgs-work', f'{session}.json') if common and session else None


def refusal(session, committing=False):
    """None when this session may change guarded code, else what to do."""
    path = work_file(session)
    how = ('For a fault: fill a cause record (`python scripts/causes.py form`), have the verifier try to break it, `propose` it to Bean, wait for the yes, '
           '`approve`, then `open`. For anything else: `python scripts/causes.py open --other <kind> "<what>"`. To try something in a throwaway copy: `open --trial "<what>"`. '
           'Method: root CLAUDE.md, "Finding a cause".')
    try:
        with open(path, encoding='utf-8') as fh:
            work = json.load(fh)
    except (OSError, ValueError, TypeError):
        return 'Refused (scripts/causes.py): no work is open for this session, and this is route, block or theme code. ' + how
    if 'trial' == work.get('kind'):
        return f"Refused (scripts/causes.py): this session's open work is a trial ({work['what']}), which is never committed. " + how if committing else None
    if 'record' != work.get('kind'):
        return None
    try:
        rec = load(work['record'])
    except (OSError, ValueError):
        return f"Refused (scripts/causes.py): the open record {work['record']} cannot be read. " + how
    if rec.get('closed'):
        return f"Refused (scripts/causes.py): {work['record']} is closed; its work is done. " + how
    bad = problems(rec)
    why = f'{len(bad)} answer(s) missing: {bad[0]}' if bad else unapproved(rec)
    return f"Refused (scripts/causes.py): {work['record']}: {why}." if why else None


# Commands that write the files named in the same part of the line.
WRITERS = re.compile(r"""(?:\bsed\b[^\n]*?\s-\w*i|\bperl\b[^\n]*?\s-\w*i|\bprettier\b[^\n]*--write|\beslint\b[^\n]*--fix|\bgit\s+(?:-C\s+\S+\s+)?(?:checkout\b[^\n]*\s--\s|restore\b|apply\b)|\bpatch\s|\btee\b|\b(?:Set-Content|Add-Content|Out-File|New-Item|Clear-Content)\b|WriteAllText)""", re.I)
COPIES = re.compile(r'\b(?:cp|mv|Copy-Item|Move-Item)\b', re.I)
REDIRECT = re.compile(r"""(?<![0-9&=-])>{1,2}(?!=)\s*(["']?[^\s"'&|;]+)""")
SCRIPT_WRITE = re.compile(r"""(?:\bopen\(\s*([^,()]+(?:\([^()]*\))?[^,()]*),\s*(?:mode=)?['"][wa]|\b(?:writeFileSync|os\.replace)\(\s*([^,]+),|([\w.()'"/:\\-]+)\.(?:write_text|write_bytes|open\(\s*['"][wa]))""")
CD = re.compile(r"""\b(?:cd|pushd|Set-Location)\s+["']?([^\s"'&;]+)""")


ABSOLUTE = re.compile(r'[A-Za-z]:|/|~|\$')
QUOTED = re.compile(r"""['"]([\w:./\\-]+\.\w{2,4})['"]""")


def edits_guarded(tool, tool_input):
    """Whether a tool call writes guarded code: an Edit's or Write's file, or a shell command that writes a file it names.

    An inline script is judged by what it opens for writing: a path it states, or the one its variable was given; failing both, any
    path it names whole. Not read: a script file the command runs. The commit check is the last word."""
    if tool in ('Edit', 'Write', 'MultiEdit', 'NotebookEdit'):
        return bool(GUARDED.search(str(tool_input.get('file_path') or '')))
    cmd = str(tool_input.get('command') or '')
    if not re.search(r'computed-route|parity|plugins|sgs-theme', cmd):
        return False
    folder = ''

    def guarded(path):
        path = path.strip('"\'')
        return bool(GUARDED.search(path) or (folder and not ABSOLUTE.match(path) and GUARDED.search(f'{folder}/{path}')))

    # A heredoc's text is what the command writes or feeds, not commands of its own; a script in it is judged below.
    lines = re.sub(r"""(<<-?\s*["']?(\w+)["']?[^\n]*\n).*?\n\2(?=\n|$)""", r'\1', cmd, flags=re.S)
    for part in re.split(r'\n|&&|\|\||;|(?<!>)\|(?!\|)', re.sub(r"'[^'\n]*[|;][^'\n]*'", "''", lines)):
        moved = CD.search(part)
        if moved:
            folder = moved.group(1).rstrip('/\\') if ABSOLUTE.match(moved.group(1)) or not folder else f'{folder}/{moved.group(1)}'
        # A quoted text with a space or a sign no path holds is a pattern or a message, never the file written.
        words = [w.strip('"\'') for w in re.findall(r"""'[^']*'|"[^"]*"|\S+""", part) if re.fullmatch(r"""["']?[\w:./\\@$~*{}+-]+["']?""", w)] or ['']
        if any(guarded(t) for t in REDIRECT.findall(part)) or (WRITERS.search(part) and any(guarded(w) for w in words)) or (COPIES.search(part) and guarded(words[-1])):
            return True
    for m in SCRIPT_WRITE.finditer(cmd):
        target = next(g for g in m.groups() if g).strip()
        said = re.findall(r"""['"]([^'"\s]*[/\\.][^'"\s]*)['"]""", target)
        if not said and re.fullmatch(r'\w+', target):
            said = re.findall(r'\b' + target + r"""\s*=\s*[rf]?['"]([^'"\n]+)['"]""", cmd)
        if any(guarded(t) for t in said or QUOTED.findall(cmd)):
            return True
    return False


# --- the record ----------------------------------------------------------------------------------------------------------------

def load(path):
    with open(path, encoding='utf-8') as fh:
        return json.load(fh)


def save(path, data):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    with open(path + '.tmp', 'w', encoding='utf-8', newline='\n') as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)
        fh.write('\n')
    os.replace(path + '.tmp', path)


def table(rec):
    cell = lambda s: str(s).replace('|', '/').replace('\n', ' ')
    who = {'mine': 'My work', 'older': 'Older', 'draft': 'Draft mistake'}
    dates = lambda s: '; '.join(f"{k['on']}: {k['value']}" + {True: ' (right)', False: ' (wrong)'}.get(k['right'], '') for k in s.get('kept') or [])
    rows = ['| # | What you see | Whose; when it was right | Where it goes wrong, and why | Why here and not elsewhere | How often the rule is right; what undoing it breaks | The fix | Tried |', '|---|---|---|---|---|---|---|---|']
    for f in rec['faults']:
        r, t = f['reach'], f['tried']
        tried = [k for k, v in t.items() if not v.lower().startswith('not tried')]
        rows.append('| ' + ' | '.join(cell(x) for x in (
            f['id'], f['seen'], ' '.join(x for x in (who[f['since']['who']] + '.', dates(f['since'])) if x), f"{f['layer'].capitalize()}: {f['cause']}", f"{f['twin']['where']}: {f['twin']['difference']}",
            f"{r['places']} places, {r['right']} right, {r['wrong']} wrong. {r['rollback']}", f['fix']['rule'], ', '.join(tried) or 'not tried')) + ' |')
    for n in rec.get('notFaults') or []:
        rows.append(f"\nNot a fault: {cell(n['what'])}. {cell(n['why'])}")
    return '\n'.join(rows)


def now():
    return datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.000Z')


def records():
    for path in sorted(glob.glob(os.path.join(HERE, '..', '.claude', 'causes', '*.json'))):
        try:
            yield os.path.basename(path), load(path)
        except (OSError, ValueError):
            continue


def status(session):
    try:
        work = load(work_file(session))
        line = f"Open work: {work['kind']}: {work.get('record') or work['what']}"
    except (OSError, ValueError, TypeError):
        line = 'No work is open for this session'
    out = [line + '.']
    for name, rec in records():
        if rec.get('closed'):
            continue
        why = unapproved(rec)
        out.append(f".claude/causes/{name}: {len(rec.get('faults') or [])} fault(s), " + (why or 'approved by Bean, not closed') + '.')
    return '\n'.join(out)


METHOD = """Any fault, wrong look or "why does it ...": nothing is built until Bean says yes to the list it is on; an earlier "go" never covers a new fault.
Answer every question of the record (python scripts/causes.py form): what a visitor sees with numbers; the last fix and why it missed; the record line where the value goes wrong; whose change made it show; why the code does that; where the same thing works and exactly what differs; how often the rule is right on every site and what undoing it breaks; a rule about the kind of input; the four cases tried on a page; the verifier's verdict.
Then one list for Bean, printed by `table`, and wait. Method: root CLAUDE.md, "Finding a cause"."""


def hook():
    """One entry for the three Claude Code events. A crash of its own lets the call through."""
    event = json.load(sys.stdin)
    name, session = event.get('hook_event_name'), event.get('session_id')
    if 'SessionStart' == name:
        print(METHOD + '\n' + status(session))
    elif 'UserPromptSubmit' == name:
        # Bean reports a fault: work opened as no fault ends here, and the method is put in front of the next step.
        if A_FAULT.search(own_words(event.get('prompt') or '')):
            print(METHOD + '\n' + reported(session))
    elif 'PreToolUse' == name:
        why = edits_guarded(event.get('tool_name'), event.get('tool_input') or {}) and refusal(session)
        if why:
            print(why, file=sys.stderr)
            return 2
    elif 'Stop' == name and not event.get('stop_hook_active'):
        why = asks_too_early(event.get('last_assistant_message') or '', [r for _, r in records()])
        if why:
            print(why, file=sys.stderr)
            return 2
    return 0


def reported(session):
    path = work_file(session)
    try:
        work = load(path)
    except (OSError, ValueError, TypeError):
        return status(session)
    if work['kind'] not in ('record', 'trial'):
        os.remove(path)
        return f"The open work ({work['kind']}: {work['what']}) is closed by this message. If it goes on and this is no fault, open it again."
    return status(session)


def asks_too_early(words, recs):
    """A reply that asks Bean's yes to build fixes while no complete, proposed record is waiting."""
    near = 300  # the ask and what it is about stand close together
    if not any(SPEAKS_FIXES.search(words[max(0, m.start() - near):m.end() + near]) for m in ASKS_YES.finditer(words)):
        return None
    if any(r.get('proposed') and not r.get('closed') and not (r.get('approval') or {}).get('quote') and not problems(r) for r in recs):
        return None
    return ('Refused (scripts/causes.py): this reply asks Bean to approve fixes, and no complete cause record has been proposed. '
            'Fill it (`form`, `check`), have the verifier try to break it, `propose` it, and give Bean the table it prints.')


def staged():
    if not os.environ.get('CLAUDE_CODE_SESSION_ID'):
        return 0
    if git('rev-parse', '-q', '--verify', 'MERGE_HEAD'):
        return 0
    names = (git('diff', '--cached', '--name-only') or '').splitlines()
    hit = [n for n in names if GUARDED.search(n)]
    why = hit and refusal(os.environ['CLAUDE_CODE_SESSION_ID'], committing=True)
    if hit and not why:
        work = load(work_file(os.environ['CLAUDE_CODE_SESSION_ID']))
        lines = sum(int(n) for row in (git('diff', '--cached', '--numstat', '--', *hit) or '').splitlines() for n in row.split('\t')[:2] if n.isdigit())
        if 'slip' == work['kind'] and lines > 2 * SLIP_LINES:
            why = f'Refused (scripts/causes.py): a slip changes at most {SLIP_LINES} lines, this changes more. It is a fault: it needs a record.'
    if why:
        print(f'{why}\n  In this commit: {", ".join(hit[:3])}{" and more" if len(hit) > 3 else ""}', file=sys.stderr)
        return 1
    return 0


def self_test():
    fails = []

    def expect(name, ok):
        print(('ok    ' if ok else 'FAIL  ') + name)
        ok or fails.append(name)

    head = git('rev-parse', 'HEAD')
    good = copy.deepcopy(FORM)
    good.pop('notFaults')
    today, before = committed(head), '2026-01-01'
    good['faults'][0].update({'since': {'who': 'mine', 'commit': head[:9], 'how': 'absent on two runs, there on the third', 'verdict': 'none: no ruling and no register item names the title',
                                        'kept': [{'on': before, 'value': '12px', 'right': True}, {'on': today, 'value': '4px', 'right': False}]}, 'layer': 'filling',
                              'reach': {'how': 'a count over three sites', 'places': 9, 'right': 7, 'wrong': 2, 'rollback': 'seven right places'},
                              'verifier': {'verdict': 'confirmed', 'said': 'checked against the records'}})
    good['faults'][0]['fix']['home'] = {'kind': 'none'}
    good['found'] = [{'what': 'the title sits low', 'where': 'home, 375, at rest', 'to': 'F1'}]
    good['compared'] = 'none: a made-up record compares no page'
    expect('a full record passes', [] == problems(good))

    client = next(n for n in (os.path.basename(d).replace('-', ' ').title() for d in sorted(glob.glob(os.path.join(HERE, '..', 'sites', '*')))) if clients_in(n))

    def broken(name, change, word):
        rec = copy.deepcopy(good)
        change(rec, rec['faults'][0])
        got = problems(rec)
        expect(f'refused: {name}', any(word in g for g in got))

    broken('no working twin', lambda r, f: f.pop('twin'), 'twin.where')
    broken('no word on who caused it', lambda r, f: f['since'].update(who='unknown'), 'since.who')
    broken('a commit that does not exist', lambda r, f: f['since'].update(commit='deadbeef1'), 'since.commit')
    broken('no word on what Bean said of the part', lambda r, f: f['since'].pop('verdict'), 'since.verdict')
    broken('no dated values', lambda r, f: f['since'].pop('kept'), 'since.kept')
    broken('one date only', lambda r, f: f['since'].update(kept=f['since']['kept'][:1]), 'two dates')
    broken('a date with no value and no reason', lambda r, f: f['since']['kept'][0].update(value='none', right=None), 'say why')
    broken('called older though it was right once', lambda r, f: f['since'].update(who='older'), 'not older')
    broken('a commit made after the part was already wrong', lambda r, f: f['since']['kept'][1].update(on='2026-01-02'), 'already wrong on 2026-01-02')
    broken('a commit made before the part was last right', lambda r, f: f['since'].update(kept=[{'on': before, 'value': '4px', 'right': False}, {'on': '9999-01-01', 'value': '12px', 'right': True}]), 'still right on')
    unasked = copy.deepcopy(good)
    [unasked['faults'][0]['since'].pop(k) for k in ('verdict', 'kept')]
    unasked['faults'][0]['fix'].pop('home')
    expect('a list Bean approved before the dates were asked still passes', [] == problems({**unasked, 'proposed': now(), 'approval': {'quote': 'go'}}))
    expect('a list proposed but not approved is asked for them', any('since.kept' in p for p in problems({**unasked, 'proposed': now()})))
    broken('no count of the rule', lambda r, f: f['reach'].update(places='many'), 'reach')
    broken('a cause that repeats the fault point', lambda r, f: f.update(cause=f['faultPoint'] + '.'), 'repeats')
    broken('"fails to" with no reason', lambda r, f: f.update(cause='The reader fails to take the label on every one of these fields'), 'no reason')
    broken('a fix that names a client', lambda r, f: f['fix'].update(rule=f'On the {client} product page the title takes no height'), 'spot fix')
    broken('no word on where the value lives', lambda r, f: f['fix'].pop('home'), 'fix.home.kind')
    broken('a new setting with nothing tried before it', lambda r, f: f['fix'].update(home={'kind': 'new', 'name': 'tileHoverOffsetY'}), 'Custom CSS drew when tried')
    broken('a rule that adds a setting and does not say so', lambda r, f: f['fix'].update(rule='The tiles get their own hover movement setting, empty by default'), 'adds a setting')
    broken('a bare "not tried"', lambda r, f: f['tried'].update(second='not tried'), 'needs its reason')
    broken('the reported case not tried', lambda r, f: f['tried'].update(reported='not tried: will be checked after the build'), 'always tried')
    broken('no list of what was found', lambda r, f: r.pop('found'), 'record: found')
    broken('a small difference left without an answer', lambda r, f: r['found'].append({'what': 'an icon 2px low', 'where': 'help, 375', 'to': 'later'}), 'goes to a fault')
    broken('a difference called cured without numbers', lambda r, f: r['found'].append({'what': 'an icon 2px low', 'where': 'help, 375', 'to': 'cured'}), 'no proof')
    broken('no word on what was compared', lambda r, f: r.pop('compared'), 'record: compared')
    with tempfile.TemporaryDirectory() as seen:
        row = {'kind': 'words', 'region': 'page', 'name': 'Our story', 'at': 40, 'what': 'space above', 'draft': 27, 'clone': 18}
        save(os.path.join(seen, 'home-375.json'), {'page': 'home', 'width': 375, 'step': 1, 'rows': [row, {**row, 'name': 'Basket', 'what': 'x', 'draft': 1, 'clone': 2}]})
        title, basket = {'what': 'space above', 'name': 'Our story'}, {'what': 'x', 'name': 'Basket', 'page': 'home'}

        def compared(rows, folder=seen):
            return lambda r, f: (r.update(compared=[folder]), r['found'][0].update(rows=rows))

        broken('a saved difference with no place', compared([title]), 'have no place in found')
        broken('a pattern that would swallow every difference', compared([title, {'what': '.*'}]), 'cannot swallow')
        broken('a pattern nothing matches', compared([title, basket, {'what': 'gone', 'name': 'x'}]), 'no saved difference matches')
        broken('an empty comparison folder', compared([title], os.path.join(seen, 'none')), 'no saved comparison')
        whole = copy.deepcopy(good)
        compared([title, basket])(whole, None)
        expect('a record that answers every saved difference passes', [] == problems(whole))
        save(os.path.join(seen, 'shop-375.json'), {'page': 'shop', 'width': 375, 'step': 1, 'error': 'timed out', 'rows': []})
        broken('a page that could not be read', compared([title, basket]), 'was not read')
    broken('no points', lambda r, f: r.pop('points'), 'points')
    broken('a count that is not made', lambda r, f: f['reach'].update(how='not counted yet, later'), 'reach.how')
    broken('no verifier', lambda r, f: f.update(verifier={}), 'verifier')
    broken('a point nobody answered', lambda r, f: r['points'].update(P9='a question'), 'point P9')
    expect('closing asks what the change let through', any('after.newlyShown' in p for p in problems({**good, 'faults': [{**good['faults'][0], 'after': {}}]}, closing=True)))
    expect('a proposal is not a yes', 'not said yes' in (unapproved({**good, 'proposed': now()}) or ''))
    ok = {**copy.deepcopy(good), 'proposed': now()}
    ok['approval'] = {'quote': 'go', 'covers': stamp(ok)}
    expect('an approved record is open for building', unapproved(ok) is None)
    ok['faults'].append({**ok['faults'][0], 'id': 'F2'})
    expect('a fault added after the yes needs a new yes', 'again' in (unapproved(ok) or ''))
    mixed = 'No, do not build the fixes yet. Are you going to build all of them today?'
    expect('a refusal is no yes', find_yes('build the fixes yet', '2026-01-01T11:00', [('2026-01-01T12:00', mixed)]) is None)
    expect('a question is no yes', find_yes('going to build all of them today', '2026-01-01T11:00', [('2026-01-01T12:00', mixed)]) is None)
    expect('a pasted yes is no yes', find_yes('go ahead and build', '2026-01-01T11:00', [('2026-01-01T12:00', '<pasted_content id="1">go ahead and build it</pasted_content id="1"> what is this')]) is None)
    expect('"yes" matches "Yes."', find_yes('yes', '2026-01-01T11:00', [('2026-01-01T12:00', 'Yes.')]) is not None)
    msgs = [('2026-01-01T10:00', 'Go'), ('2026-01-01T12:00', 'Yes, build the whole list please')]
    expect('a yes from before the proposal does not count', find_yes('go', '2026-01-01T11:00', msgs) is None)
    expect('a yes after it does', find_yes('build the whole list', '2026-01-01T11:00', msgs) is not None)
    expect('a word or two lifted from a longer message does not', find_yes('build', '2026-01-01T11:00', msgs) is None)
    ask = 'Root cause: the label wins. Shall I build the fixes?'
    expect('asking for a yes with no record is refused', asks_too_early(ask, []) is not None)
    expect('asking for it with a proposed record passes', asks_too_early(ask, [{**good, 'proposed': now()}]) is None)
    for words in ('The causes are listed. Say the word and I will build them.', 'Those are the fixes. Do you approve?', 'All ten fixes are ready. Want me to\ncrack on?'):
        expect(f'refused with no record: {words[-32:]!r}', asks_too_early(words, []) is not None)
    expect('an old approved record does not cover a new ask', asks_too_early(ask, [{**good, 'proposed': now(), 'approval': {'quote': 'go'}}]) is not None)
    expect('an ordinary question passes', asks_too_early('Shall I start the reclone?', []) is None)
    for name, tool, inp, want in (
            ('an edit of route code', 'Edit', {'file_path': 'A:\\x\\scripts\\computed-route\\lib\\fill.mjs'}, True),
            ('an edit of a route test', 'Edit', {'file_path': 'A:/x/scripts/computed-route/tests/fill.test.mjs'}, False),
            ('an edit of a plan', 'Write', {'file_path': 'A:/x/.claude/plans/a.md'}, False),
            ('a shell write to block code', 'Bash', {'command': "python - <<'E'\np='plugins/sgs-blocks/src/blocks/form/render.php'\nopen(p,'w').write(s)\nE"}, True),
            ('sed -i on route code', 'Bash', {'command': 'sed -i s/a/b/ scripts/computed-route/lib/resolve.mjs'}, True),
            ('reading route code into a file elsewhere', 'Bash', {'command': 'grep -n x scripts/computed-route/lib/resolve.mjs > /a/tmp/out.txt'}, False),
            ('running a route tool with errors dropped', 'Bash', {'command': 'node scripts/computed-route/site-run.mjs 2>/dev/null'}, False),
            ('a write after moving into the folder', 'Bash', {'command': "cd scripts/computed-route/lib && sed -i 's|a|b|' fill.mjs"}, True),
            ('sed on a scratch file with a route path in its pattern', 'Bash', {'command': """sed -i "s#a#import('scripts/computed-route/lib/resolve.mjs'); b#" /a/tmp/f.mjs"""}, False),
            ('perl in place', 'Bash', {'command': 'perl -pi -e s/a/b/ scripts/computed-route/lib/resolve.mjs'}, True),
            ('one file from another branch', 'Bash', {'command': 'git checkout br -- scripts/computed-route/lib/resolve.mjs'}, True),
            ('prettier over block code', 'Bash', {'command': 'npx prettier --write plugins/sgs-blocks/src/a.js'}, True),
            ('PowerShell', 'PowerShell', {'command': "Set-Content scripts/computed-route/lib/resolve.mjs 'a'"}, True),
            ('a copy in from scratch', 'Bash', {'command': 'cp /a/tmp/x.mjs scripts/computed-route/lib/resolve.mjs'}, True),
            ('Path.write_bytes', 'Bash', {'command': "python -c \"p=Path('scripts/computed-route/lib/resolve.mjs'); p.write_bytes(b'')\""}, True),
            ('a script that reads route code and writes a report', 'Bash', {'command': "python - <<'E'\ns=open('scripts/computed-route/lib/resolve.mjs').read()\nopen('A:/tmp/out.txt','w').write(s)\nE"}, False),
            ('a plan that mentions route code', 'Bash', {'command': "python - <<'E'\np='.claude/plans/a.md'\ns='see `scripts/computed-route/lib/resolve.mjs` for it'\nopen(p,'w').write(s)\nE"}, False),
            ('a helper that writes the file it is given', 'Bash', {'command': "python - <<'E'\ndef ed(f,a):\n open(f,'w').write(a)\ned('scripts/computed-route/lib/resolve.mjs','a')\nE"}, True),
            ('a relative path inside the folder', 'Bash', {'command': "cd scripts/computed-route; python - <<'E'\np='lib/resolve.mjs'\nopen(p,'w').write('a')\nE"}, True),
            ('a note whose text shows a command', 'Bash', {'command': "cat > /a/tmp/n.md <<'E'\nsed -i s/a/b/ scripts/computed-route/lib/resolve.mjs\nE"}, False),
            ('a heredoc written into route code', 'Bash', {'command': "cat > scripts/computed-route/lib/resolve.mjs <<'E'\na\nE"}, True),
            ('a sed print', 'Bash', {'command': "cd scripts/computed-route && sed -n 1,20p fill.mjs | grep -i x"}, False),
            ('the route tests', 'Bash', {'command': 'cd scripts/computed-route && node --test tests/*.test.mjs > /a/tmp/t.log 2>&1'}, False),
            ('another site\'s plugin', 'Edit', {'file_path': 'C:/x/wp-content/plugins/foo/includes/a.php'}, False),
            ('copying block code out', 'Bash', {'command': 'cp plugins/sgs-blocks/src/a.php /a/tmp/a.php'}, False)):
        expect(f'{name}: {"guarded" if want else "free"}', want == edits_guarded(tool, inp))
    print('SELF-TEST ' + (f'FAILED ({len(fails)})' if fails else 'PASSED'))
    return 1 if fails else 0


def main():
    if '--self-test' in sys.argv:
        return self_test()
    if '--hook' in sys.argv:
        try:
            return hook()
        except Exception as e:  # noqa: BLE001 - the gate's own fault never stops the session
            print(f'causes.py --hook: {e!r}', file=sys.stderr)
            return 0
    if '--staged' in sys.argv:
        return staged()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('do', choices=('form', 'check', 'table', 'propose', 'approve', 'open', 'close', 'status'))
    ap.add_argument('record', nargs='?')
    ap.add_argument('--quote')
    ap.add_argument('--other', nargs=2, metavar=('KIND', 'WHAT'))
    ap.add_argument('--trial', metavar='WHAT')
    o = ap.parse_args()
    if 'form' == o.do:
        print(json.dumps(FORM, ensure_ascii=False, indent=1))
        return 0
    if 'status' == o.do:
        print(status(os.environ.get('CLAUDE_CODE_SESSION_ID', 'terminal')))
        return 0
    if 'open' == o.do and (o.other or o.trial):
        if o.other and (o.other[0] not in OTHER or len(o.other[1]) < 10):
            print('kinds: ' + '; '.join(f'{k} ({v})' for k, v in OTHER.items()) + '. Say what the work is.', file=sys.stderr)
            return 1
        kind, what = o.other or ('trial', o.trial)
        if kind not in ('slip', 'trial', 'security') and A_FAULT.search(what):
            print(f'"{A_FAULT.search(what).group(0)}" names a fault, and a fault needs a record. If this is no fault, say what the work adds or changes.', file=sys.stderr)
            return 1
        save(work_file(os.environ.get('CLAUDE_CODE_SESSION_ID', 'terminal')), {'kind': kind, 'what': what, 'opened': now()})
        with open(os.path.join(os.path.dirname(work_file('x')), 'opened.log'), 'a', encoding='utf-8') as fh:
            fh.write(f"{now()[:16]} {kind}: {what}\n")
        print(f'open: {kind}, {what}. Say so in the final message to Bean.')
        return 0
    if not o.record:
        ap.error('which record?')
    rec = load(o.record)
    if 'table' == o.do:
        print(table(rec))
        return 0
    if 'propose' == o.do:
        rec.pop('approval', None)
    bad = problems(rec, closing='close' == o.do)
    if bad:
        print('\n'.join(bad) + f'\n{o.record}: {len(bad)} problem(s)', file=sys.stderr)
        return 1
    if 'propose' == o.do:
        if not verifier_ran(o.record, os.environ.get('CLAUDE_CODE_SESSION_ID')):
            print(f'no verifier agent was given {os.path.basename(o.record)} in this session: name the file in its brief', file=sys.stderr)
            return 1
        rec['proposed'] = now()
        save(o.record, rec)
    elif 'approve' == o.do:
        yes = rec.get('proposed') and find_yes(o.quote or '', rec['proposed'], bean_messages(transcripts()))
        if not yes:
            print('no message from Bean after the proposal holds those words (under four words, they must be the whole message)', file=sys.stderr)
            return 1
        rec['approval'] = {'quote': yes[1][:1500], 'at': yes[0], 'covers': stamp(rec)}
        save(o.record, rec)
        print(f"Bean, {yes[0][:16]}: {yes[1][:300]}\nRead it: does it say yes to THIS list?")
    elif 'open' == o.do:
        why = unapproved(rec)
        if why:
            print(f'{o.record}: {why}', file=sys.stderr)
            return 1
        save(work_file(os.environ.get('CLAUDE_CODE_SESSION_ID', 'terminal')), {'kind': 'record', 'record': os.path.abspath(o.record), 'opened': now()})
    elif 'close' == o.do:
        rec['closed'] = now()
        save(o.record, rec)
    print(f'{o.record}: {o.do} ok, {len(rec["faults"])} fault(s)')
    return 0


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
    sys.exit(main())
