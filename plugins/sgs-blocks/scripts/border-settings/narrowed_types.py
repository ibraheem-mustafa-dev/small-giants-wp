#!/usr/bin/env python3
"""Border settings: every block attribute whose type on a branch lacks a type the base ref declares (WordPress drops a saved
value of an undeclared type, so a narrowed type silently loses saved content).

Usage: python scripts/border-settings/narrowed_types.py <repo> <base-ref> <head-ref>
       python scripts/border-settings/narrowed_types.py --self-test
Exit 1 when any attribute narrowed. A removed attribute is a different question (the dead-pattern-attrs gate).
"""
import json
import subprocess
import sys


def types(t):
    if t is None:
        return set()
    return set(t) if isinstance(t, list) else {t}


def narrowed(old_attrs, new_attrs):
    """[(name, old type, new type)] for each attribute present in both whose declared types lost a member."""
    out = []
    for name, spec in old_attrs.items():
        if not isinstance(spec, dict) or not isinstance(new_attrs.get(name), dict):
            continue
        new_type = new_attrs[name].get('type')
        if new_type is not None and types(spec.get('type')) - types(new_type):
            out.append((name, spec.get('type'), new_type))
    return out


def git(repo, *args):
    return subprocess.run(['git', '-C', repo, *args], capture_output=True, text=True, encoding='utf-8', check=True).stdout


def blocks(repo, ref):
    out = {}
    for path in git(repo, 'ls-tree', '-r', '--name-only', ref, '--', 'plugins/sgs-blocks/src').splitlines():
        if path.endswith('block.json'):
            try:
                out[path] = json.loads(git(repo, 'show', f'{ref}:{path}')).get('attributes', {})
            except (json.JSONDecodeError, subprocess.CalledProcessError):
                pass
    return out


def self_test():
    old = {'a': {'type': 'string'}, 'b': {'type': ['string', 'object']}, 'c': {'type': 'object'}, 'd': {'type': 'number'}}
    new = {'a': {'type': ['string', 'object']}, 'b': {'type': 'string'}, 'c': {}, 'e': {'type': 'string'}}
    got = narrowed(old, new)
    results = {
        'widening is not narrowing': all(n != 'a' for n, _, _ in got),
        'dropping a member is narrowing': ('b', ['string', 'object'], 'string') in got,
        'an untyped new attribute is not flagged': all(n != 'c' for n, _, _ in got),
        'a removed attribute is not flagged': all(n != 'd' for n, _, _ in got),
    }
    for name, good in results.items():
        print(('ok   ' if good else 'FAIL ') + name)
    return 0 if all(results.values()) else 1


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        sys.exit(self_test())
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(2)
    repo, base, head = sys.argv[1:4]
    old, new = blocks(repo, base), blocks(repo, head)
    found = 0
    for path, attrs in old.items():
        if path not in new:
            print('block.json gone:', path)
            continue
        for name, was, now in narrowed(attrs, new[path]):
            found += 1
            print(f'{path}::{name}: lost {sorted(types(was) - types(now))} ({was} -> {now})')
    print(f'{found} narrowed attribute types')
    sys.exit(1 if found else 0)
