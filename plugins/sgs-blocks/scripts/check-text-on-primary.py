#!/usr/bin/env python3
"""
check-text-on-primary.py — text on a primary-coloured ground must use the palette's
text-on-primary colour.

A rule whose ground is the `primary` preset (alone, or as the fallback of a setting's variable) must take its
`color` from `primary-text`, the palette's slot for text on `primary`. `text-inverse` (text on the dark text colour),
`surface` (the page ground) and a literal white are each right on some palettes and unreadable on others: a cream
page ground on a light yellow brand colour measures 1.3:1. The accepted form keeps another colour only as the fallback:
    color: var(--wp--preset--color--primary-text, var(--wp--preset--color--text-inverse, #fff));

Two more rules keep a button in the site's button preset (`settings.custom.buttonPresets`), whoever draws it:
  - a rule for WordPress's button block leaves WooCommerce's buttons out:
    `:where(.wp-block-button) .wp-block-button__link:where(:not(.wc-block-components-button))`. WooCommerce puts
    `wp-block-button__link` on its own basket and checkout buttons and wraps the basket's in `.wp-block-button`, so
    neither class alone tells the two apart, and the rule would paint over the ones that give them the preset;
  - a rule that gives a WordPress or WooCommerce button (`wp-block-button__link`, `wp-element-button`,
    `wc-block-components-button`) the primary ground reads the preset first:
    background-color: var(--wp--custom--button-presets--primary--background, var(--wp--preset--color--primary));

Not judged: a tint (`color-mix`), a gradient, text in the `primary` colour itself or that inherits, and a rule that
sets no `color`. Scans every stylesheet of the blocks, the plugin's assets/css and the theme's assets/css. Flat rules
only (a SCSS nested rule is read as its own block, which is enough for these files).

Usage:
    python scripts/check-text-on-primary.py           # report
    python scripts/check-text-on-primary.py --check   # exit 1 on any finding
    python scripts/check-text-on-primary.py --self-test
"""
import glob
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
THEME_CSS = os.path.join(ROOT, '..', '..', 'theme', 'sgs-theme', 'assets', 'css')
PRIMARY = r'--wp--preset--color--primary(?![\w-])'
GROUND = re.compile(r'(?<![\w-])background(?:-color)?\s*:\s*([^;]*)')
COLOUR = re.compile(r'(?<![\w-])color\s*:\s*([^;]*)')
KEYWORD = re.compile(r'^(?:inherit|unset|initial|revert|currentcolor|transparent)\b', re.I)
COMMENT = re.compile(r'/\*.*?\*/', re.S)
RULE = re.compile(r'([^{}]+)\{([^{}]*)\}')


def on_primary(value):
    return bool(re.search(PRIMARY, value)) and 'color-mix' not in value and 'gradient' not in value


def wrong_text(value):
    """The first palette colour in the chain is the one that paints, so it has to be primary-text."""
    first = re.search(r'--wp--preset--color--([\w-]+)', value)
    if first:
        return first.group(1) not in ('primary-text', 'primary')
    return not KEYWORD.match(value.strip())


BUTTON_CLASS = r'\.(?:wp-block-button__link|wp-element-button|wc-block-components-button)(?![\w-])'
BUTTON = re.compile(BUTTON_CLASS + r'[^\s>+~]*$')
BARE_LINK = re.compile(r'(?::where\(\s*)?(?:(?::where\()?\.wp-block-button\)?\s+)?\.wp-block-button__link(?![\w-])')
NOT_WOO = ':not(.wc-block-components-button)'
TOUCH_SCOPE = re.compile(r'^:where\(:root:not\(\.sgs-touch-input\)\)\s*')
PRESET = re.compile(r'^\s*var\(\s*--(?:wp--custom--button-presets--|sgs-)')
TEXT, BARE, NO_PRESET = (
    'text on a primary ground takes primary-text first (another colour only as its fallback)',
    "reaches WooCommerce's own buttons; write :where(.wp-block-button) .wp-block-button__link:where(:not(.wc-block-components-button))",
    'a button on the primary ground reads --wp--custom--button-presets--primary--background first',
)


def selectors_of(prelude):
    """The rule's selectors, split at the commas outside brackets."""
    out, depth, start = [], 0, 0
    for i, ch in enumerate(prelude):
        depth += (ch in '([') - (ch in ')]')
        if ch == ',' and depth == 0:
            out.append(prelude[start:i])
            start = i + 1
    return [x.strip() for x in out + [prelude[start:]] if x.strip()]


def findings_in(text):
    text = COMMENT.sub(lambda m: '\n' * m.group().count('\n'), text)
    out = []
    for m in RULE.finditer(text):
        grounds, colours = GROUND.findall(m.group(2)), COLOUR.findall(m.group(2))
        selectors = selectors_of(m.group(1).split(';')[-1])
        line = text.count('\n', 0, m.start(2)) + 1
        if grounds and colours and on_primary(grounds[-1]) and wrong_text(colours[-1]):
            out.append((line, selectors[-1] if selectors else '', TEXT))
        bare = [x for x in selectors if BARE_LINK.match(TOUCH_SCOPE.sub('', x)) and NOT_WOO not in x]
        if bare:
            out.append((line, bare[0], BARE))
        button = [x for x in selectors if BUTTON.search(re.sub(r'\([^()]*\)', '', x))]
        if button and grounds and on_primary(grounds[-1]) and not PRESET.match(grounds[-1]):
            out.append((line, button[0], NO_PRESET))
    return out


def scan():
    files = sorted(
        glob.glob(os.path.join(ROOT, 'src', '**', '*.css'), recursive=True)
        + glob.glob(os.path.join(ROOT, 'src', '**', '*.scss'), recursive=True)
        + glob.glob(os.path.join(ROOT, 'assets', 'css', '**', '*.css'), recursive=True)
        + glob.glob(os.path.join(THEME_CSS, '**', '*.css'), recursive=True)
    )
    results = []
    for f in files:
        with open(f, encoding='utf-8') as fh:
            for line, sel, why in findings_in(fh.read()):
                results.append((os.path.relpath(f, ROOT).replace('\\', '/'), line, sel, why))
    return results


def self_test():
    ground = 'background:var(--wp--preset--color--primary);'
    text = 'var(--wp--preset--color--primary-text,var(--wp--preset--color--text-inverse,#fff))'
    wrong = [
        ground + 'color:var(--wp--preset--color--text-inverse,#fff);',
        'background-color:var(--wp--preset--color--primary, #0a7ea8);color:var(--wp--preset--color--surface, #fff) !important;',
        ground + 'color:#fff;',
        ground + 'color:var(--wp--preset--color--text, var(--wp--preset--color--primary-text));',
        'background:var(--sgs-x-bg, var(--wp--preset--color--primary));color:var(--sgs-x-fg, var(--wp--preset--color--text-inverse));',
    ]
    right = [
        ground + 'color:' + text + ';',
        ground + 'border-color:#fff;',
        ground + 'color:inherit;',
        'background:color-mix(in srgb, var(--wp--preset--color--primary) 8%, transparent);color:var(--wp--preset--color--text);',
        'background:var(--wp--preset--color--surface);color:var(--wp--preset--color--text-inverse);',
        'background:var(--wp--preset--color--primary-dark);color:#fff;',
    ]
    bad = [b for b in wrong if len(findings_in('.x{' + b + '}')) != 1] + [g for g in right if findings_in('.x{' + g + '}')]
    preset = 'background-color:var(--wp--custom--button-presets--primary--background, var(--wp--preset--color--primary));color:' + text + ';'
    link = '.wp-block-button__link'
    own = link + ':where(:not(.wc-block-components-button))'
    touch = ':where(:root:not(.sgs-touch-input)) '
    buttons = [
        (link + ':not([style*="background"])', 'color:red;', [BARE]),
        (touch + link + ':hover::before', 'transform:none;', [BARE]),
        (':where(' + link + '.has-text-color)', 'color:unset;', [BARE]),
        ('.x, ' + link + ' svg', 'color:red;', [BARE]),
        (':where(.wp-block-button) ' + link, preset, [BARE]),
        (touch + ':where(.wp-block-button) ' + link + ':hover', 'color:red;', [BARE]),
        (':where(.wp-block-button) ' + own, preset, []),
        (touch + ':where(.wp-block-button) ' + own + ':hover::before', 'color:red;', []),
        (':where(.wp-block-button ' + link + '.has-text-color)', 'color:unset;', [BARE]),
        ('.wp-block-button.is-style-outline ' + link, 'color:red;', []),
        ('.x a:not(' + link + ')', 'color:red;', []),
        ('.x .wc-block-components-button', ground + 'color:' + text + ';', [NO_PRESET]),
        ('.x .wp-element-button:hover', ground + 'color:' + text + ';', [NO_PRESET]),
        ('.x .wc-block-components-button', preset, []),
        ('.x .wc-block-components-button__text', ground + 'color:' + text + ';', []),
        ('.x a:not(.wp-element-button)', ground + 'color:' + text + ';', []),
    ]
    bad += [sel for sel, body, want in buttons if [f[2] for f in findings_in(sel + '{' + body + '}')] != want]
    for b in bad:
        print('  misjudged:', b)
    # A scan that no longer reaches the theme would pass on nothing.
    if not glob.glob(os.path.join(THEME_CSS, '*.css')):
        bad.append('theme')
        print('  the theme stylesheets were not found')
    print('self-test', 'FAIL' if bad else 'PASS')
    return 1 if bad else 0


def main():
    if '--self-test' in sys.argv:
        return self_test()
    if '--check' in sys.argv and self_test():
        return 1
    results = scan()
    for path, line, sel, why in results:
        print(f'{path}:{line}  {sel}  {why}')
    print(f'[text-on-primary] {len(results)} finding(s).')
    return 1 if results and '--check' in sys.argv else 0


if __name__ == '__main__':
    sys.exit(main())
