#!/usr/bin/env python3
"""PreToolUse hook on the Agent tool: an agent that may write code starts only from a brief with a "Reuse first" section.

Why: Bean asks every time that agents use the framework's shared helpers, extensions, controls, atoms, injectors and the
check, migration and codemod scripts before writing anything new; briefs kept forgetting to say so, and agents rebuilt
what existed and wrote one-off scripts that were thrown away. The section must name both catalogues
(`.claude/catalogues/helpers.md`, `.claude/catalogues/tooling.md`) so the agent opens them.

Passes:
- read-only agent types (Explore, verifier, web-fetch, claude-code-guide, Plan) and forks;
- a prompt, or a brief file the prompt names (any `*.md` path in it that exists), holding a heading "Reuse first" and
  both catalogue names;
- a prompt carrying `[reuse-n/a: <reason>]` (work with nothing to reuse, such as docs only), reason required.
A `cloning-builder` also needs the session's work open (scripts/causes.py).
Refuses anything else with exit code 2 and says what to add.

    python .claude/hooks/agent-reuse-brief.py --self-test
"""
import json
import os
import re
import sys

READ_ONLY = {'explore', 'verifier', 'web-fetch', 'claude-code-guide', 'plan', 'fork', 'superpowers-chrome:browser-user'}
HEADING = re.compile(r'^\s{0,3}#{1,6}\s*Reuse first\b', re.I | re.M)
CATALOGUES = ('helpers.md', 'tooling.md')
ESCAPE = re.compile(r'\[reuse-n/a:\s*[^\]\s][^\]]*\]', re.I)
MD_PATH = re.compile(r'([A-Za-z]:[\\/][^\s"\'`<>|]+?\.md|(?:\.{0,2}/)?[\w.\-/\\]+\.md)')
REASON = ('Agent refused (reuse-first gate, .claude/hooks/agent-reuse-brief.py): the brief has no "Reuse first" section. '
          'Add a heading "## Reuse first" to the prompt or to the brief file it names, telling the agent to SEARCH (grep, '
          'never read whole: together about 120,000 tokens) .claude/catalogues/helpers.md and .claude/catalogues/tooling.md '
          'for the property, part or job it is about to build (shared helpers, extensions, injectors, atoms, shared controls, '
          'generators, check, migration and codemod scripts), and to run `python plugins/sgs-blocks/scripts/what-paints.py` '
          'for a paint question, before writing anything new; to list in its report the shared piece each change used, or why none fits; and to '
          'move any script that makes the same edit in more than 3 files into plugins/sgs-blocks/scripts/ with a self-test '
          'and a catalogue entry. For work with nothing to reuse (docs only), put [reuse-n/a: <reason>] in the prompt.')


def has_section(text):
    return bool(HEADING.search(text)) and all(c in text for c in CATALOGUES)


def brief_texts(prompt, cwd):
    for raw in MD_PATH.findall(prompt):
        path = raw.rstrip('.,;:)')
        full = path if os.path.isabs(path) else os.path.join(cwd, path)
        try:
            with open(full, encoding='utf-8', errors='replace') as fh:
                yield fh.read()
        except OSError:
            continue


def verdict(tool_input, cwd):
    """None to allow, else the refusal text."""
    kind = str(tool_input.get('subagent_type') or 'general-purpose').lower()
    if kind in READ_ONLY:
        return None
    prompt = str(tool_input.get('prompt') or '')
    if ESCAPE.search(prompt) or has_section(prompt):
        return None
    if any(has_section(t) for t in brief_texts(prompt, cwd)):
        return None
    return REASON


def no_open_work(session):
    """A builder starts only once the session's work is open (scripts/causes.py): an approved cause record, or no fault fix."""
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'scripts'))
    try:
        import causes
        return causes.refusal(session)
    except Exception:  # noqa: BLE001 - the check's own fault never stops an agent
        return None


def self_test():
    import tempfile
    fails = []

    def expect(name, ok):
        print(('ok    ' if ok else 'FAIL  ') + name)
        if not ok:
            fails.append(name)

    good = '## Reuse first\nRead .claude/catalogues/helpers.md and .claude/catalogues/tooling.md first.'
    expect('a bare build prompt is refused', verdict({'prompt': 'Build the thing.'}, '.') is not None)
    expect('a prompt with the section and both catalogues passes', verdict({'prompt': good}, '.') is None)
    expect('a section naming one catalogue is refused',
           verdict({'prompt': '## Reuse first\nsee helpers.md'}, '.') is not None)
    expect('read-only agents pass', verdict({'prompt': 'x', 'subagent_type': 'Explore'}, '.') is None)
    expect('the escape with a reason passes', verdict({'prompt': 'docs [reuse-n/a: docs only]'}, '.') is None)
    expect('the escape without a reason is refused', verdict({'prompt': 'docs [reuse-n/a: ]'}, '.') is not None)
    with tempfile.TemporaryDirectory() as d:
        brief = os.path.join(d, 'brief.md')
        with open(brief, 'w', encoding='utf-8') as fh:
            fh.write('# Task\n' + good)
        expect('a brief file holding the section passes', verdict({'prompt': 'Read and carry out %s.' % brief}, d) is None)
        with open(brief, 'w', encoding='utf-8') as fh:
            fh.write('# Task\nno section')
        expect('a brief file without it is refused', verdict({'prompt': 'Carry out %s.' % brief}, d) is not None)
    print('self-test: ' + ('FAILED' if fails else 'passed'))
    return 1 if fails else 0


def main():
    if '--self-test' in sys.argv:
        return self_test()
    try:
        event = json.load(sys.stdin)
    except ValueError:
        return 0
    if event.get('tool_name') != 'Agent':
        return 0
    refusal = verdict(event.get('tool_input') or {}, event.get('cwd') or os.getcwd())
    if not refusal and 'cloning-builder' == str((event.get('tool_input') or {}).get('subagent_type')).lower():
        refusal = no_open_work(event.get('session_id'))
    if refusal:
        print(refusal, file=sys.stderr)
        return 2
    return 0


if __name__ == '__main__':
    sys.exit(main())
