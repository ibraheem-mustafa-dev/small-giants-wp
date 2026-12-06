"""Applies Eye Care's shop settings to a site over SSH: the reproducible record of those settings, re-run after a site rebuild.
Values follow the draft's shop (Eye Care Birmingham.dc.html): 270px filter column 40px from a grid of 18px gaps, "16 frames",
the draft's five sort options, and "Polarised only" (a product tag) at the bottom of the panel.

It saves them as the shop theme mods. On a site still on the older code that is all: that theme reads them. On a site whose
plugin has `wp sgs shop-settings-migrate` (the theme reads no shop theme mod since the shop settings moved onto the blocks),
it then copies them onto the shop template's blocks with the same safety steps as the deploy and the mirror sync:
  1. a database export in the account's home folder (its restore command is printed);
  2. a dry run, shown in full; it stops, writing no template, when the copy refuses a value or when a block already holds a
     value (the copy keeps a block's own value and would still delete the theme mod, so a changed value here would be lost:
     change it in the Site Editor instead, then delete the theme mods this run saved, as printed);
  3. the copy, then a second dry run, which must report nothing left to move.

Usage: python apply_shop_settings.py [--path domains/<site>/public_html] [--user <administrator login>]
(default: eye-care-test as Claude)"""
import argparse
import re
import shlex
import subprocess
import time

SETTINGS = {
    'sgs_shop_hide_zero_decimals': '1',
    'sgs_shop_card_min_width': '250',
    'sgs_shop_col_gap': '18',
    'sgs_shop_row_gap': '18',
    'sgs_shop_narrow_layout': 'grid',
    'sgs_shop_filter_desktop_heading': '0',
    'sgs_shop_result_count_enabled': '1',
    'sgs_shop_result_count_label': 'Show %d frames',
    'sgs_shop_clear_label': 'Clear',
    'sgs_shop_filter_option_size': '13',
    'sgs_shop_filter_swatch_hover': '112',
    'sgs_shop_sort_arrow': 'browser',
    'sgs_shop_sort_size': '13.5',
    'sgs_shop_toggle_look': 'outlined',
    'sgs_shop_toggle_place': 'toolbar',
    'sgs_shop_filter_list_size': '14.5',
    'sgs_shop_filter_list_row': '7',
    'sgs_shop_filter_list_weight': '500',
    # The drawer's "Filter" heading at the draft's 22px (Bean 2026-09-28).
    'sgs_shop_filter_heading_size': '22',
    'sgs_shop_active_look': 'pills',
    'sgs_shop_active_prefix': '0',
    'sgs_shop_active_place': 'bar',
    'sgs_shop_toggle_count': '1',
    # The draft has no floating Filter button after scrolling (Bean 2026-09-27).
    'sgs_shop_sticky_trigger': '0',
    'sgs_shop_price_look': 'thin',
    'sgs_shop_gap_phone': '10',
    # The draft pins its filter column 110px from the top: the 77px header plus 33px.
    'sgs_shop_filter_sticky_gap': '33',
    'sgs_shop_drawer_caps': '1',
    'sgs_shop_filter_panel_style': 'plain',
    'sgs_shop_filters_width': '270',
    'sgs_shop_layout_gap': '40',
    'sgs_shop_count_label': '%d frames',
    'sgs_shop_count_label_single': '%d frame',
    'sgs_shop_sort_biggest_saving_enabled': '1',
    'sgs_shop_sort_rrp_meta_key': '_sgs_rrp',
    'sgs_shop_sort_brand_az_enabled': '1',
    'sgs_shop_sort_menu': '\n'.join([
        'menu_order|Featured',
        'price|Price: low to high',
        'price-desc|Price: high to low',
        'sgs_biggest_saving|Biggest saving',
        'sgs_brand_az|Brand A–Z',
    ]),
    'sgs_shop_filter_boolean_enabled': '1',
    'sgs_shop_filter_boolean_source': 'tag',
    'sgs_shop_filter_boolean_term': 'polarised',
    'sgs_shop_filter_boolean_label': 'Polarised only',
    'sgs_shop_filter_boolean_position': 'bottom',
}

SSH = ['ssh', '-i', '~/.ssh/id_ed25519', '-p', '65002', 'u945238940@141.136.39.73']
COUNT_RE = re.compile(r'(\d+) theme mod\(s\) to delete, (\d+) refused, (\d+) template\(s\) to write\.')


def remote(path: str, command: str) -> tuple[int, str]:
    """Run a command in the site's folder; returns its exit code and stdout and stderr together (WP-CLI warns on stderr)."""
    r = subprocess.run(SSH + [f'cd {shlex.quote(path)} && {command} 2>&1'], capture_output=True, text=True, encoding='utf-8')
    return r.returncode, (r.stdout + r.stderr).strip()


def counts(out: str):
    found = COUNT_RE.findall(out)
    return tuple(int(n) for n in found[-1]) if found else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--path', default='domains/darkcyan-grouse-898606.hostingersite.com/public_html')
    ap.add_argument('--user', default='Claude', help='an administrator login on the site, for the copy')
    args = ap.parse_args()

    rc, out = remote(args.path, 'wp cli has-command "sgs shop-settings-migrate" && echo yes || echo no')
    if rc != 0 or out.splitlines()[-1:] not in (['yes'], ['no']):
        raise SystemExit(f'could not ask the site whether it has the shop settings copy: {out}')
    copies = out.splitlines()[-1] == 'yes'

    dump = ''
    if copies:
        dump = f'~/apply-shop-settings-{time.strftime("%Y%m%d-%H%M%S")}.sql'
        rc, out = remote(args.path, f'wp db export {dump} --quiet')
        if rc != 0:
            raise SystemExit(f'the database export failed, so nothing was changed: {out}')
        print(f'database exported to {dump} (restore: cd {args.path} && wp db import {dump})')

    rc, out = remote(args.path, ' && '.join(f'wp theme mod set {shlex.quote(k)} {shlex.quote(v)}' for k, v in SETTINGS.items()))
    if rc != 0:
        raise SystemExit(f'saving the theme mods failed: {out}')
    print(f'{len(SETTINGS)} shop theme mods saved')
    if not copies:
        print('this site has no shop settings copy (older code): its theme reads the theme mods, so nothing more to do')
        return

    undo = 'wp theme mod remove ' + ' '.join(shlex.quote(k) for k in SETTINGS)
    rc, out = remote(args.path, 'wp sgs shop-settings-migrate --dry-run')
    print(out)
    c = counts(out)
    kept = [line for line in out.splitlines() if 'kept as the block holds it' in line]
    if rc != 0 or c is None or c[1] or kept:
        why = ('the dry run gave no count line' if c is None else f'{c[1]} value(s) refused' if c[1]
               else f'{len(kept)} value(s) are already on the blocks and would not change' if kept else f'the dry run failed (exit {rc})')
        raise SystemExit(f'STOPPED before the copy: {why}; no template was written. Change values already on the blocks in the '
                         f'Site Editor. To take back the theme mods this run saved: cd {args.path} && {undo}')

    rc, out = remote(args.path, f'wp sgs shop-settings-migrate --user={shlex.quote(args.user)}')
    print(out)
    _, again = remote(args.path, 'wp sgs shop-settings-migrate --dry-run')
    left = counts(again)
    if rc != 0 or left != (0, 0, 0):
        print(again)
        raise SystemExit(f'the copy did not finish clean (exit {rc}, left {left}); restore with: cd {args.path} && wp db import {dump}')
    print("copied onto the shop template's blocks; nothing left to move")


if __name__ == '__main__':
    main()
