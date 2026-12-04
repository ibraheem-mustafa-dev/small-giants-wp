"""--self-test for the shop-setting detector: each rule must fail on a seeded wrong shape and pass on a clean one, and the
readers it reports must be the right ones. Hermetic: it builds small fixture themes in a scratch folder (E:/sgs-tmp when
that exists, else the system temp) and never reads the real theme's state, so it stays green after the move is done."""
import json
import os
import shutil
import tempfile

import assets
import phpscan

SEED_A = r"""<?php
namespace T;
function register_seed( \WP_Customize_Manager $c ): void {
	$c->add_setting( 'sgs_shop_seeded', array( 'default' => 5, 'sanitize_callback' => 'absint' ) );
	$c->add_control( 'sgs_shop_seeded', array( 'section' => 'sgs_shop_filters', 'type' => 'number', 'label' => 'Seed' ) );
	$c->add_setting( 'sgs_other_thing', array( 'default' => '' ) );
	$c->add_control( 'sgs_other_thing', array( 'section' => 'other', 'type' => 'text', 'label' => 'Not a shop setting' ) );
}
add_action( 'customize_register', __NAMESPACE__ . '\register_seed' );
function seeded_style(): void {
	$v   = get_theme_mod( 'sgs_shop_seeded', 5 );
	$css = '--sgs-seed:' . $v . 'px';
	wp_add_inline_style( 'x', ':root{' . $css . '}' );
	$tpl = '{{label}} }}}';
}
function after_braces_string() {
	return get_theme_mod( 'sgs_shop_after', 1 );
}
add_action( 'wp_enqueue_scripts', __NAMESPACE__ . '\seeded_style' );
"""

SEED_B = r"""<?php
namespace T;
function spec_numbers(): array {
	return array( 'sgs_shop_loop_a' => 'Label A', 'sgs_shop_loop_b' => 'Label B' );
}
function spec_colours(): array {
	return array( 'sgs_shop_col_c' => array( 'Label C', '--sgs-col-c' ) );
}
function register_loop( \WP_Customize_Manager $c ): void {
	foreach ( spec_numbers() as $id => $label ) {
		$c->add_setting( $id, array( 'default' => '', 'sanitize_callback' => 'absint' ) );
		$c->add_control( $id, array( 'section' => 'sgs_shop_filters', 'type' => 'number', 'label' => $label ) );
	}
	foreach ( spec_colours() as $id => $spec ) {
		$c->add_setting( $id, array( 'default' => '', 'sanitize_callback' => 'sanitize_hex_color' ) );
		$c->add_control( new \WP_Customize_Color_Control( $c, $id, array( 'section' => 'sgs_shop_filters', 'label' => $spec[0] ) ) );
	}
}
add_action( 'customize_register', __NAMESPACE__ . '\register_loop' );
function print_loop(): void {
	foreach ( spec_numbers() as $id => $label ) {
		$v = get_theme_mod( $id, '' );
	}
	foreach ( spec_colours() as $id => $spec ) {
		$decls[] = $spec[1] . ':' . get_theme_mod( $id, '' );
	}
	wp_add_inline_style( 'x', implode( ';', $decls ) );
}
add_action( 'wp_enqueue_scripts', __NAMESPACE__ . '\print_loop' );
function helper_flag(): bool {
	return (bool) get_theme_mod( 'sgs_shop_flag', false );
}
function body_cls( array $classes ): array {
	if ( helper_flag() ) {
		$classes[] = 'sgs-shop-flagged';
	}
	return $classes;
}
add_filter( 'body_class', __NAMESPACE__ . '\body_cls' );
function js_data(): void {
	$s = array( 'flagKey' => get_theme_mod( 'sgs_shop_flag2', true ) );
	wp_localize_script( 'h', 'o', $s );
}
add_action( 'wp_enqueue_scripts', __NAMESPACE__ . '\js_data' );
"""

CLEAN = r"""<?php
namespace T;
function register_other( \WP_Customize_Manager $c ): void {
	$c->add_setting( 'sgs_other_thing', array( 'default' => '' ) );
	$c->add_control( 'sgs_other_thing', array( 'section' => 'other', 'type' => 'text', 'label' => 'Not a shop setting' ) );
}
add_action( 'customize_register', __NAMESPACE__ . '\register_other' );
function reads_other() {
	return get_theme_mod( 'sgs_other_thing', '' );
}
"""

CSS = """
/* a comment { with braces } */
.a .b { width: var(--p-one, 1px); color: red; }
@media (max-width: 767.98px) { .c { gap: var(--p-two, 2px); } }
@container x (min-width: 1280px) { @media print { .d, .e { margin: var(--p-three); } } }
body.cls-on .f { top: 0; }
"""

TOGGLE = "export const TOGGLE_MODS = [ 'enabled', 'label' ].map( ( k ) => `sgs_shop_filter_boolean_${ k }` );\n"


def scratch():
    base = 'E:/sgs-tmp' if os.path.isdir('E:/sgs-tmp') else None
    return tempfile.mkdtemp(prefix='shop-settings-selftest-', dir=base)


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(text)


def owners_integrity(path):
    """owners.json: no duplicate id, every entry complete and consistent with its status."""
    problems = []

    def no_dupes(pairs):
        keys = [k for k, _ in pairs]
        problems.extend('duplicate key %s' % k for k in set(keys) if keys.count(k) > 1)
        return dict(pairs)

    with open(path, encoding='utf-8') as f:
        data = json.load(f, object_pairs_hook=no_dupes)
    for sid, o in data['owners'].items():
        for field in ('element', 'owner_block', 'owner_status', 'attribute', 'shape', 'control', 'native'):
            if field not in o:
                problems.append('%s lacks %s' % (sid, field))
        st = o.get('owner_status')
        if st not in ('clear', 'anchored', 'none'):
            problems.append('%s has status %r' % (sid, st))
        if st in ('clear', 'anchored') and not (o.get('owner_block') and o.get('attribute') and o.get('control')):
            problems.append('%s is %s but lacks an owner block, attribute or control' % (sid, st))
        if st == 'none' and o.get('owner_block'):
            problems.append('%s is none but names a block' % sid)
        if st != 'clear' and not o.get('note'):
            problems.append('%s is %s with no note saying what was found' % (sid, st))
    return problems


def run():
    import survey
    failures, passed = [], 0

    def ok(cond, msg):
        nonlocal passed
        if cond:
            passed += 1
        else:
            failures.append(msg)

    tmp = scratch()
    try:
        seeded = os.path.join(tmp, 'seeded')
        write(os.path.join(seeded, 'inc', 'a.php'), SEED_A)
        write(os.path.join(seeded, 'inc', 'b.php'), SEED_B)
        clean = os.path.join(tmp, 'clean')
        write(os.path.join(clean, 'inc', 'c.php'), CLEAN)

        # 1. The recorder finds every registration shape: direct, a loop over a spec function, a colour control object.
        reg = phpscan.record_registrations(seeded)
        by_id = {s['id']: s for s in reg['settings']}
        ok(not reg['errors'], 'recorder reported errors: %s' % reg['errors'])
        ok(set(by_id) == {'sgs_shop_seeded', 'sgs_other_thing', 'sgs_shop_loop_a', 'sgs_shop_loop_b', 'sgs_shop_col_c'}, 'recorder ids: %s' % sorted(by_id))
        ok(by_id.get('sgs_shop_col_c', {}).get('control') == 'color', 'colour control object not recorded as color')
        ok(by_id.get('sgs_shop_loop_a', {}).get('control') == 'number' and by_id['sgs_shop_loop_a'].get('label') == 'Label A', 'loop registration lost its control or label')
        ok(by_id.get('sgs_shop_seeded', {}).get('default') == 5 and by_id['sgs_shop_seeded'].get('sanitiser') == 'absint', 'direct registration lost default or sanitiser')
        ok(not survey.is_shop(by_id['sgs_other_thing']), 'a non-shop setting in another section counted as a shop setting')
        ok(survey.is_shop({'id': 'x', 'section': 'sgs_shop_filters'}), 'a setting in the shop section did not count')

        # 2. --check fails on the seeded registrations and readers, naming the right rules.
        found, _ = survey.findings(seeded, [seeded], tmp, {})
        rules = {}
        for f in found:
            rules.setdefault(f['rule'], set()).add(f['id'])
        shop_ids = {'sgs_shop_seeded', 'sgs_shop_loop_a', 'sgs_shop_loop_b', 'sgs_shop_col_c'}
        ok(rules.get('customizer-registration') == shop_ids, 'customizer-registration ids: %s' % rules.get('customizer-registration'))
        ok(rules.get('owner-missing') == shop_ids, 'owner-missing ids: %s' % rules.get('owner-missing'))
        ok({'sgs_shop_seeded', 'sgs_shop_after', 'sgs_shop_flag', 'sgs_shop_flag2', '(variable id)'} <= rules.get('theme-mod-reader', set()), 'theme-mod-reader ids: %s' % rules.get('theme-mod-reader'))
        found_owned, _ = survey.findings(seeded, [seeded], tmp, {i: {} for i in shop_ids})
        ok('owner-missing' not in {f['rule'] for f in found_owned}, 'owner-missing fired with owners present')

        # 3. A theme with no shop registration and no shop read is green.
        found_clean, _ = survey.findings(clean, [clean], tmp, {})
        ok(found_clean == [], 'clean theme has findings: %s' % found_clean)

        # 4. The readers: the function, what it does, the property, class and script key tied to the setting.
        files = survey.scan_php([seeded], tmp)
        ids = sorted(by_id)
        rd = phpscan.find_readers(files, ids)

        def reader(sid, fn):
            return next((r for r in rd[sid] if r['function'] == fn), None)

        r = reader('sgs_shop_seeded', 'seeded_style')
        ok(r and r['kind'] == ['css'] and r['css_properties'] == ['--sgs-seed'], 'seeded reader: %s' % r)
        fn_names = [f[0] for pf in files for f in pf.funcs]
        ok('after_braces_string' in fn_names, 'the function after a string holding braces was lost by the tokeniser')
        r = reader('sgs_shop_col_c', 'print_loop')
        ok(r and r['kind'] == ['css'] and r['css_properties'] == ['--sgs-col-c'], 'spec-loop colour reader: %s' % r)
        r = reader('sgs_shop_loop_a', 'print_loop')
        ok(r is not None and r['css_properties'] == [], 'spec-loop number reader: %s' % r)
        ok(all(reader(i, 'register_loop') is None for i in ('sgs_shop_loop_a', 'sgs_shop_col_c')), 'a registering function was listed as a reader')
        rd2 = phpscan.find_readers(files, ['sgs_shop_flag', 'sgs_shop_flag2'])
        r = next((x for x in rd2['sgs_shop_flag'] if x['function'] == 'body_cls'), None)
        ok(r and r['kind'] == ['body-class'] and r['body_classes'] == ['sgs-shop-flagged'] and r['via'] == ['helper_flag'], 'helper-to-hook body class chain: %s' % r)
        r = next((x for x in rd2['sgs_shop_flag2'] if x['function'] == 'js_data'), None)
        ok(r and r['kind'] == ['script-data'] and r['script_keys'] == ['flagKey'], 'script-data key: %s' % r)
        ok(phpscan.literal_reads(files) and ('sgs_shop_after' in {x[2] for x in phpscan.literal_reads(files)}), 'literal read of a non-hooked function missed')

        # 5. The stylesheet scan: nested at-rules, comments, a var() use and a body class.
        rules_css = assets.css_rules(CSS)
        ok(len(rules_css) == 4 and any(x[1] == '.d, .e' and x[0] == ['@container x (min-width: 1280px)', '@media print'] for x in rules_css), 'css rule scan: %s' % rules_css)
        idx = [{'file': 'f.css', 'context': c, 'selector': s, 'body': b} for c, s, b in rules_css]
        ok([x['selector'] for x in assets.painted_by_property(idx, '--p-two')] == ['.c'] and assets.painted_by_property(idx, '--p-two')[0]['properties'] == ['gap'], 'painted_by_property')
        ok([x['selector'] for x in assets.painted_by_class(idx, 'cls-on')] == ['body.cls-on .f'] and not assets.painted_by_class(idx, 'cls'), 'painted_by_class must match whole class names')

        # 6. The cloning step's writers: the options file and the catalogue toggle's generated ids.
        write(os.path.join(tmp, 'root', 'scripts/computed-route/data/shop-options.json'), json.dumps({'options': [
            {'option': 'sgs_shop_a', 'read': 'readA', 'evidence': 'e'}, {'option': 'sgs_shop_b', 'read': None, 'why': 'w'}]}))
        write(os.path.join(tmp, 'root', 'scripts/computed-route/lib/site-build-catalogue-toggle.mjs'), TOGGLE)
        co = assets.clone_options(os.path.join(tmp, 'root'))
        ok(co['sgs_shop_a']['written_by'] and not co['sgs_shop_b']['written_by'] and co['sgs_shop_b']['why_not_written'] == 'w', 'shop-options.json parse')
        ok(set(co) == {'sgs_shop_a', 'sgs_shop_b', 'sgs_shop_filter_boolean_enabled', 'sgs_shop_filter_boolean_label'}, 'toggle ids: %s' % sorted(co))

        # 7. The owner table is complete and consistent (the corpus control on the proposals).
        problems = owners_integrity(survey.OWNERS)
        ok(not problems, 'owners.json: %s' % problems[:5])
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    for f in failures:
        print('FAIL: ' + f)
    print('shop-settings --self-test: %d passed, %d failed' % (passed, len(failures)))
    return 1 if failures else 0
