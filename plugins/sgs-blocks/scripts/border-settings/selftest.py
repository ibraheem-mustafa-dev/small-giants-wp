"""Border settings, part 4: the self-test. Every rule and every UI kind fails on a seeded wrong shape; a right shape
passes. survey.py passes in the census-level `problems` function it owns.
"""

import os
from names import PLUGIN, EXCLUDED, EXT_BLOCK, MENTIONS, build_groups, classify_name, exception_problems, is_regular, load_blocks, load_extension_attrs, one_part_apply, shape_misses
from render import BE, RenderIndex, assembler_calls, render_misses, render_path
from calls import (
    call_site_misses,
    call_site_record,
    jsx_elements,
    parse_props,
    reconcile_call_site,
    strip_js_comments,
    ui_exceptions_apply,
    ui_findings,
)

# ---------------------------------------------------------------------------------------------------------------
# Self-test: every rule fails on a seeded wrong shape, and a right shape passes.
# ---------------------------------------------------------------------------------------------------------------
def _d(*types, enum=None, default=None):
    return {'types': frozenset(types), 'enum': enum, 'default': default}


GOOD = {
    'xBorderWidth': _d('object'),
    'xBorderStyle': _d('string', 'object'),
    'xBorderColour': _d('string', 'object'),
    'xBorderColourHover': _d('string', 'object'),
    'xBorderColourGradient': _d('string', 'object'),
    'xBorderColourHoverGradient': _d('string', 'object'),
    'xBorderRadius': _d('object'),
}


def _misses(attrs, block='b'):
    groups, unr = build_groups(block, attrs)
    return [m['rule'] for g in groups for m in shape_misses(g)], unr


def _php_assembler(prefix, colour):
    return ("<?php $b = sgs_border_element_decls( $attributes, '%s', '.x', array( 'colour' => array( %s ) ) );"
            % (prefix, colour))


def self_test(problems):
    failed = 0

    def expect(label, cond):
        nonlocal failed
        print(('ok    ' if cond else 'FAIL  ') + label)
        if not cond:
            failed += 1

    rules, unr = _misses(GOOD)
    expect('a group on the target shape has no miss and nothing unrecognised', rules == [] and unr == [])
    seeded = {
        'width-shape': ('xBorderWidth', _d('string')),
        'style-shape': ('xBorderStyle', _d('string')),
        'style-enum': ('xBorderStyle', _d('string', 'object', enum=['solid', 'dashed'])),
        'colour-shape': ('xBorderColour', _d('string')),
        'colour-hover-shape': ('xBorderColourHover', _d('string')),
        'gradient-shape': ('xBorderColourGradient', _d('string')),
        'hover-gradient-shape': ('xBorderColourHoverGradient', _d('string')),
        'radius-shape': ('xBorderRadius', _d('string')),
    }
    for rule, (attr, wrong) in seeded.items():
        rules, _ = _misses(dict(GOOD, **{attr: wrong}))
        expect('%s fails on a seeded wrong shape' % rule, rule in rules)
    no_hover = {k: v for k, v in GOOD.items() if not k.endswith('ColourHover')}
    expect('colour-hover-missing fails when the Hover sibling is absent', 'colour-hover-missing' in _misses(no_hover)[0])
    no_hover_grad = {k: v for k, v in GOOD.items() if not k.endswith('HoverGradient')}
    expect('hover-gradient-missing fails when the hover gradient is absent',
           'hover-gradient-missing' in _misses(no_hover_grad)[0])
    expect('composite-border fails on a {prefix}Border object',
           'composite-border' in _misses({'badgeBorder': _d('object')})[0])
    comp_groups, _ = build_groups('b', {'badgeBorder': _d('object')})
    reasoned = {'composite_border': [{'block': 'b', 'attr': 'badgeBorder', 'reason': 'saved on a mirror'}]}
    expect('composite-border is cleared by a reasoned exception for that block and attribute',
           [m['rule'] for g in comp_groups for m in shape_misses(g, reasoned)] == [])
    expect('composite-border is not cleared by an exception for another block',
           [m['rule'] for g in comp_groups for m in shape_misses(g, {'composite_border': [{'block': 'other', 'attr': 'badgeBorder', 'reason': 'x'}]})] == ['composite-border'])
    expect('composite-border is not cleared by an exception with no reason',
           [m['rule'] for g in comp_groups for m in shape_misses(g, {'composite_border': [{'block': 'b', 'attr': 'badgeBorder', 'reason': ' '}]})] == ['composite-border'])
    expect('an exception with no reason is reported', len(exception_problems({'composite_border': [{'block': 'b', 'attr': 'badgeBorder'}]}, comp_groups)) == 1)
    expect('an exception that names no composite attribute is reported as stale',
           len(exception_problems({'composite_border': [{'block': 'b', 'attr': 'gone', 'reason': 'x'}]}, comp_groups)) == 1)
    expect('a valid exception is not reported', exception_problems(reasoned, comp_groups) == [])
    def line(attrs, entry):
        g = build_groups('b', attrs)[0][0]
        g['misses'] = shape_misses(g)
        found = [{'kind': 'd', 'block': 'b', 'attrs': ['tickBorderColour']}, {'kind': 'd', 'block': 'b', 'attrs': ['tickBorderColour', 'xBorderColour']}]
        kept, probs = one_part_apply({'one_part': [entry]}, [g], found)
        return len(g['misses']), len(kept), len(probs)
    why = {'block': 'b', 'prefix': 'tick', 'reason': 'recolours the line the block draws'}
    expect('a one_part entry clears a colour-only group and the editor finding that names only its settings', line({'tickBorderColour': _d('string')}, why) == (0, 1, 0))
    expect('a one_part entry with no reason clears nothing', line({'tickBorderColour': _d('string')}, dict(why, reason='')) == (2, 2, 1))
    expect('a one_part entry stops holding once the group gains a style',
           line({'tickBorderColour': _d('string'), 'tickBorderStyle': _d('string')}, why)[1:] == (2, 1))
    expect('a one_part entry for a missing group is stale', line({'tickBorderColour': _d('string')}, dict(why, prefix='gone'))[2] == 1)
    expect('radius-shape fails on a bare scalar Radius', _misses({'cardRadius': _d('string')})[0] == ['radius-shape'])

    # names: each irregular spelling in use lands in the group it belongs to
    cases = {
        'borderWidth': ('', 'width'), 'borderRadius': ('', 'radius'), 'radius': ('', 'radius'),
        'addToCartColourBorderHover': ('addToCart', 'colourHover'), 'cardRadius': ('card', 'radius'),
        'gridItemBorderGradientHover': ('gridItem', 'hoverGradient'), 'itemBorderHoverGradient': ('item', 'hoverGradient'),
        'actionsBorderTopWidth': ('actionsTop', 'width'), 'actionsBorderTopColourHover': ('actionsTop', 'colourHover'), 'sgsSortHoverBorderColour': ('sgsSort', 'colourHover'),
        'itemBorderColourCurrent': ('item', 'extra'), 'featuredRadiusHover': ('featured', 'radiusHover'),
        'groupBorderColourGradientHover': ('group', 'hoverGradient'), 'sgsOptionChosenBorderColour': ('sgsOption', 'extra'),
    }
    for name, want in cases.items():
        expect('name rule: %s -> %s' % (name, want), classify_name(name) == want)
    expect('name rule: an unrelated word is not a border', classify_name('boardMember') is None)
    expect('regular spelling is recognised, ColourBorder is irregular', is_regular('ctaBorderColourHover') and not is_regular('ctaColourBorder'))

    # the corpus control: a border or radius attribute that fits no group is reported, never dropped
    expect('an unrecognised border attribute is reported', _misses({'borderlineThing': _d('string')})[1] == ['borderlineThing'])
    expect('an excluded attribute is skipped only for its own block',
           build_groups('nav-bar-menu', {'triggerMagnetRadius': _d('number')})[1] == []
           and build_groups('other', {'triggerMagnetRadius': _d('number')})[0][0]['roles']['radius']['name'] == 'triggerMagnetRadius')

    # call sites
    jsx = ("<SgsBorderControl widthValues={ a.xBorderWidth ?? {} } onWidthChange={ ( n ) => setAttributes( { xBorderWidth: n } ) }"
           " styleValue={ xBorderStyle } onStyleChange={ ( v ) => setAttributes( { xBorderStyle: v } ) }"
           " colourValue={ xBorderColour } onColourChange={ ( v ) => setAttributes( { xBorderColour: v } ) } />")
    el = jsx_elements(jsx)
    expect('the call-site parser reads one element and its props', len(el) == 1 and 'styleValue' in el[0][1])
    rec = call_site_record('f.js', 1, el[0][1], set(GOOD))
    expect('the call site edits width, style and colour attributes',
           {a for _, _, a in rec['edits']} == {'xBorderWidth', 'xBorderStyle', 'xBorderColour'})
    expect('a call site without colourStates passes no hover', rec['passes_hover'] is False)
    groups, _ = build_groups('b', GOOD)
    expect('site-hover fails on a site that passes no hover', [m['rule'] for m in call_site_misses(groups[0], [rec])].count('site-hover') == 1)
    expect('site-style-options fails on a site that passes style without styleOptions',
           'site-style-options' in [m['rule'] for m in call_site_misses(groups[0], [rec])])
    full = call_site_record('f.js', 1, dict(el[0][1], colourStates='[]', styleOptions='ALL'), set(GOOD))
    expect('a site passing colourStates and styleOptions has no site miss', call_site_misses(groups[0], [full]) == [])
    direct = call_site_record('f.js', 1, dict(el[0][1], colourHoverValue='h', onColourHoverChange='f', styleOptions='ALL'), set(GOOD))
    expect('a site passing colourHoverValue and onColourHoverChange passes the hover', direct['passes_hover'] is True)
    nocolour = call_site_record('f.js', 1, dict(el[0][1], showColour='{ false }'), set(GOOD))
    expect('a site that hides the colour row has no hover to pass', nocolour['passes_hover'] is True)
    two = ("<SgsBorderControl widthValues={ aBorderWidth } colourValue={ bBorderColour } onColourChange={ f } />")
    rec2 = reconcile_call_site(call_site_record('g.js', 1, jsx_elements(two)[0][1], {'aBorderWidth', 'bBorderColour'}) | {'block': 'b'}, {'b': {'attrs': {}}}, {})
    expect('a call site spanning two prefixes is reported', any('span 2 groups' in d for d in rec2['disagreements']))
    rec3 = reconcile_call_site(call_site_record('g.js', 1, jsx_elements("<SgsBorderControl widthValues={ aBorderColour } />")[0][1], {'aBorderColour'}) | {'block': 'b'}, {'b': {'attrs': {}}}, {})
    expect('a prop given an attribute of another role is a disagreement', any('reads as colour' in d for d in rec3['disagreements']))

    # render paths
    calls_ = assembler_calls(_php_assembler('cta', "'base' => 'ctaBorderColour', 'gradient' => 'ctaBorderColourGradient'"))
    expect('the assembler call is read with its prefix and colour map',
           calls_ == [{'prefix': 'cta', 'radius': 'true', 'colour': {'base': 'ctaBorderColour', 'gradient': 'ctaBorderColourGradient'}}])
    g = {'block': 'b', 'prefix': 'cta', 'roles': {k: dict(v, name=k) for k, v in {'colour': GOOD['xBorderColour'], 'colourHover': GOOD['xBorderColourHover']}.items()}, 'extras': [], 'composites': []}
    idx = RenderIndex()
    idx._raw['p'] = idx._clean['p'] = BE.ASSEMBLER
    idx._calls['p'] = assembler_calls(_php_assembler('cta', "'base' => 'colour'"))
    idx._q['p'] = set()
    r = render_path(g, idx, php_files=['p'])
    expect('render-hover-unmapped fails when the colour map omits the Hover attribute',
           [m['rule'] for m in render_misses(g, r, {})] == ['render-hover-unmapped'])
    expect('render-not-assembler fails for a group painted outside the assembler and an exception clears it',
           [m['rule'] for m in render_misses(g, dict(r, kind='other', how='hand-built', not_in_assembler=['colour'], hover_unmapped=[]), {})] == ['render-not-assembler']
           and render_misses(g, dict(r, kind='other', how='hand-built', not_in_assembler=['colour'], hover_unmapped=[]),
                             {'render_path': [{'block': 'b', 'prefix': 'cta', 'reason': 'x'}]}) == [])

    # a shared kit's group is painted through the assembler when its painter file calls it, or a block calls the kit with the prefix
    kg = {'block': 'b', 'prefix': 'cta', 'roles': {'colour': dict(GOOD['xBorderColour'], name='ctaColourBorder'),
                                                   'colourHover': dict(GOOD['xBorderColourHover'], name='ctaColourBorderHover', generated='button-kit')},
          'extras': [], 'composites': []}
    kit_idx = RenderIndex()
    painter = os.path.join(PLUGIN, 'includes/helpers-button-style.php')
    kit_idx._raw[painter] = kit_idx._clean[painter] = BE.ASSEMBLER
    kit_idx._calls[painter] = assembler_calls(_php_assembler('', "'base' => 'borderColour', 'hover' => 'borderColourHover'"))
    kit_idx._q[painter] = set()
    kit_r = render_path(kg, kit_idx, php_files=[])
    expect("a group with one generated role is the kit's: every role is painted through the kit's assembler call that maps it",
           kit_r['kind'] == 'assembler' and kit_r['hover_unmapped'] == [] and render_misses(kg, kit_r, {}) == [])
    kit_idx._calls[painter] = assembler_calls(_php_assembler('', "'base' => 'borderColour'"))
    kit_r = render_path(kg, kit_idx, php_files=[])
    expect("a kit painter that maps the colour but not its hover leaves the group's hover unpainted (planted fault: render-hover-unmapped)",
           [m['rule'] for m in render_misses(kg, kit_r, {})] == ['render-hover-unmapped'])
    kit_idx._calls[painter] = assembler_calls(_php_assembler('', "'hover' => 'borderColourHover'"))
    kit_r = render_path(kg, kit_idx, php_files=[])
    expect("a kit painter that maps only the hover leaves the group's colour unpainted (planted fault: render-not-assembler)",
           kit_r['kind'] != 'assembler' and 'render-not-assembler' in [m['rule'] for m in render_misses(kg, kit_r, {})])
    kit_idx._calls[painter] = assembler_calls(_php_assembler('', "'base' => 'borderColour', 'hover' => 'borderColourHover'"))
    kit_idx._calls[painter] = []
    expect('a kit whose painter file no longer calls the assembler leaves the group unpainted by it',
           render_path(kg, kit_idx, php_files=[])['kind'] != 'assembler')
    dg = {'block': 'b', 'prefix': 'dot', 'roles': {'colour': dict(GOOD['xBorderColour'], name='dotBorderColour', generated='carousel-dots'),
                                                   'colourHover': dict(GOOD['xBorderColourHover'], name='dotBorderColourHover', generated='carousel-dots')},
          'extras': [], 'composites': []}
    dots = os.path.join(PLUGIN, 'includes/helpers-carousel-dots.php')
    dots_code = "sgs_border_element_decls(); sgs_border_value_tiers( $read( 'BorderColourHover' ) ); sgs_border_colour_decls( $v );"
    kit_idx._raw[dots] = kit_idx._clean[dots] = dots_code
    kit_idx._calls[dots] = assembler_calls(_php_assembler('', "'base' => 'borderColour'"))
    kit_idx._q[dots] = set()
    expect("a carousel dot's hover painted with the assembler's value helpers counts as painted",
           render_misses(dg, render_path(dg, kit_idx, php_files=[]), {}) == [])
    kit_idx._raw[dots] = kit_idx._clean[dots] = dots_code.replace('sgs_border_colour_decls', 'sgs_nothing')
    expect("a carousel dot painter that no longer prints the hover colour fails (planted fault: render-hover-unmapped)",
           [m['rule'] for m in render_misses(dg, render_path(dg, kit_idx, php_files=[]), {})] == ['render-hover-unmapped'])
    kit_idx._raw[dots] = kit_idx._clean[dots] = dots_code
    caller = 'caller.php'
    kit_idx._raw[caller] = "sgs_button_element_style_css( $attributes, 'cta', '.x' );"
    kit_idx._clean[caller] = kit_idx._raw[caller]
    kit_idx._calls[caller] = []
    kit_idx._q[caller] = set()
    kit_idx._calls[painter] = assembler_calls(_php_assembler('', "'base' => 'borderColour'"))
    plain = {'block': 'b', 'prefix': 'cta', 'roles': {'colour': dict(GOOD['xBorderColour'], name='ctaColourBorder')}, 'extras': [], 'composites': []}
    expect('a block that calls the button kit with the group prefix has the kit paint the group',
           render_path(plain, kit_idx, php_files=[caller])['kind'] == 'assembler')
    kit_caller = 'kit-caller.php'
    kit_idx._raw[kit_caller] = kit_idx._clean[kit_caller] = ("$css .= sgs_button_kit_css(\n\t$attributes,\n\t'cta',\n"
                                                             "\t'.x',\n\tarray( 'preset' => false )\n);")
    kit_idx._calls[kit_caller] = []
    kit_idx._q[kit_caller] = set()
    expect('a block that calls sgs_button_kit_css with the group prefix has the kit paint the group',
           render_path(plain, kit_idx, php_files=[kit_caller])['kind'] == 'assembler')
    other = 'other-caller.php'
    kit_idx._raw[other] = kit_idx._clean[other] = "sgs_button_kit_css( $attributes, 'cta2', '.x' );"
    kit_idx._calls[other] = []
    kit_idx._q[other] = set()
    expect('a kit call with another prefix does not paint the group',
           render_path(plain, kit_idx, php_files=[other])['kind'] != 'assembler')

    # border UI that is not SgsBorderControl: one seeded case of each kind
    blk = {'x': {'attrs': {'xBorderStyle': _d('string'), 'xBorderWidth': _d('object'), 'xRadius': _d('string')},
                 'native': False, 'path': 'src/blocks/x/block.json'}}
    covered = [('src/blocks/x/edit.js', 1, 'SgsBorderControl', {'styleValue': 'xBorderStyle'})]

    def ui(elements, blocks=blk, sites=(), wrappers=None):
        return ui_findings(blocks, {}, list(sites), wrappers or {}, elements)

    def kinds(found):
        return sorted(f['kind'] for f in found)

    expect('ui-a fails on a BorderStyleControl mounted outside the colour popover',
           kinds(ui(covered + [('src/blocks/x/edit.js', 9, 'BorderStyleControl', {'value': 'xBorderStyle'})])) == ['a'])
    expect('ui-a ignores the colour popover internals',
           ui(covered + [('src/components/DesignTokenPicker.js', 9, 'BorderStyleControl', {'value': 'borderStyle'})]) == [])
    seeded = ui(covered + [('src/blocks/x/edit.js', 9, 'BorderStyleControl', {'value': 'xBorderStyle'})])
    kept, ui_probs = ui_exceptions_apply(seeded, {'ui': [{'kind': 'a', 'file': 'src/blocks/x/edit.js', 'reason': 'a line, not a border'}]})
    expect('a reasoned ui exception clears the finding of its kind in its file', kept == [] and ui_probs == [])
    expect('a ui exception with no reason clears nothing and is a problem',
           len(ui_exceptions_apply(seeded, {'ui': [{'kind': 'a', 'file': 'src/blocks/x/edit.js'}]})[0]) == 1)
    expect('a ui exception that clears nothing is stale', len(ui_exceptions_apply([], {'ui': [{'kind': 'a', 'file': 'f', 'reason': 'r'}]})[1]) == 1)
    nav = {'nav-bar-menu': {'attrs': {'triggerMagnetRadius': _d('number')}, 'native': False, 'path': 'p'}}
    expect('ui-radius skips an excluded attribute', ui([('src/blocks/nav-bar-menu/edit.js', 9, 'RangeControl', {'value': 'triggerMagnetRadius'})], nav) == [])
    expect('ui-b fails on a native BorderBoxControl element',
           kinds(ui(covered + [('src/blocks/x/edit.js', 9, 'BorderBoxControl', {'value': 'xBorderWidth'})])) == ['b'])
    expect('ui-b fails on native border support in block.json',
           kinds(ui(covered, dict(blk, x=dict(blk['x'], native=True)))) == ['b'])
    expect('ui-c fails on a block with border attributes and no SgsBorderControl', kinds(ui([])) == ['c'])
    expect('ui-c is cleared by an SgsBorderControl in the block folder', ui(covered) == [])
    gen = {'y': {'attrs': {'yBorderWidth': dict(_d('object'), generated='media-atoms')}, 'native': False, 'path': 'y'}}
    expect('ui-c names a shared kit that mounts no SgsBorderControl',
           [f['kind'] for f in ui([], gen)] == ['c'] and 'media-atoms (no SgsBorderControl)' in ui([], gen)[0]['how'])
    kit = [('src/components/MediaElementPanel.js', 1, 'SgsBorderControl', {})]
    expect('ui-c is cleared by a shared kit that mounts SgsBorderControl', ui(kit, gen) == [])
    expect('ui-d fails on a SelectControl editing a border style',
           kinds(ui(covered + [('src/blocks/x/edit.js', 9, 'SelectControl', {'value': 'xBorderStyle', 'label': 'xBorderWidth'})])) == ['d'])
    expect('ui-radius fails on a radius edited by SgsLengthControl (and is not counted as d)',
           kinds(ui(covered + [('src/blocks/x/edit.js', 9, 'SgsLengthControl', {'value': 'xRadius'})])) == ['radius'])
    expect('a wrapper around SgsBorderControl is not a finding',
           ui(covered + [('src/blocks/x/edit.js', 9, 'PillBorder', {'xBorderStyle': 'xBorderStyle'})], wrappers={'PillBorder': 'f'}) == [])
    expect('a commented-out element is not read',
           'BorderStyleControl' not in strip_js_comments('a /* <BorderStyleControl value={ x } /> */ b // <BorderBoxControl />'))
    expect('a quoted prefix literal is marked as a string prop', parse_props(' prefix="cta" label={ x }')['prefix'] == "'cta'")
    fake = {'groups': [], 'blocks': {}, 'sites': [], 'unrecognised': [], 'excluded_missing': [], 'ui': ui(covered + [('f.js', 1, 'BorderStyleControl', {'value': 'xBorderStyle'})])}
    expect('--check fails while a border UI that is not SgsBorderControl exists', any('ui-a' in p for p in problems(fake)))
    radius_only = dict(fake, ui=ui(covered + [('src/blocks/x/edit.js', 9, 'SgsLengthControl', {'value': 'xRadius'})]))
    expect('--check fails while a radius is edited outside SgsBorderControl', any('ui-radius' in p for p in problems(radius_only)))
    expect('--check passes on a clean census', problems(dict(fake, ui=[])) == [])

    # the real tree: every exclusion still names an attribute, and the corpus reconciles
    blocks = load_blocks()
    ext = load_extension_attrs()
    expect('every EXCLUDED attribute still exists', all(a in (ext if b == EXT_BLOCK else blocks.get(b, {}).get('attrs', {})) for b, a in EXCLUDED))
    expect('block.json files were found', len(blocks) > 50)
    wide = sum(1 for d in blocks.values() for a in d['attrs'] if MENTIONS.search(a))
    placed = 0
    for block, data in blocks.items():
        gs, unr = build_groups(block, data['attrs'])
        placed += sum(len(g['roles']) + len(g['extras']) + len(g['composites']) for g in gs) + len(unr)
    placed += sum(1 for (b, a) in EXCLUDED if a in blocks.get(b, {}).get('attrs', {}))
    expect('every attribute that mentions border or radius is in a group, unrecognised or excluded (%d)' % wide, placed == wide)
    print('self-test: %s' % ('FAILED (%d)' % failed if failed else 'passed'))
    return 1 if failed else 0
