"""Tests for instances.py: the setting-instance generator (pure data, nothing rendered).

Each MUST-FAIL test proves its assertion can fail: it runs the plan once with the rule under test switched off
(monkeypatched) and expects the property to be missing, then once as built and expects it present.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))

import instances as I  # noqa: E402

PLUGIN = HERE.parents[2]


def block(attrs: dict, sgs: dict | None = None, name: str = 'sgs/demo') -> dict:
    return {'name': name, 'attributes': attrs, 'supports': {'sgs': sgs or {}}}


def setting_instances(plan: dict, attr: str) -> list:
    return [i for i in plan['instances'] if i['attr'] == attr]


def partners(plan: dict, inst: dict) -> dict:
    default = next(i for i in plan['instances'] if i['isDefault'] and i['variant'] == inst['variant'])['attrs']
    return {k: v for k, v in inst['attrs'].items() if k != inst['attr'] and default.get(k) != v}


# ---------------------------------------------------------------- gating toggle
GATED = block({
    'showBadge': {'type': 'boolean', 'default': False},
    'badgeColour': {'type': 'string', 'default': ''},
}, {'elements': {'badge': {'attrMap': {'css:background-color': 'badgeColour'}}}})


def test_gating_toggle_turns_its_part_on():
    plan = I.plan_block(GATED, plugin=PLUGIN)
    [inst] = setting_instances(plan, 'badgeColour')
    assert partners(plan, inst) == {'showBadge': True}
    assert inst['baseKey'] and any(i['isBase'] and i['baseKey'] == inst['baseKey'] and i['attrs']['showBadge'] is True for i in plan['instances'])


def test_gating_toggle_must_fail_without_the_toggle_rule(monkeypatch):
    # Catches: gating_toggle() not applied, so badgeColour is rendered with its badge hidden and reads as dead.
    monkeypatch.setattr(I, 'gating_toggle', lambda *a, **k: {})
    plan = I.plan_block(GATED, plugin=PLUGIN)
    [inst] = setting_instances(plan, 'badgeColour')
    assert 'showBadge' not in partners(plan, inst)


def test_gating_toggle_already_on_is_not_a_partner():
    plan = I.plan_block(GATED, {'attributes': {'showBadge': True}, 'variants': [{}]}, plugin=PLUGIN)
    [inst] = setting_instances(plan, 'badgeColour')
    assert partners(plan, inst) == {}
    assert inst['baseKey'] is None


# ---------------------------------------------------------------- border partners
BORDERED = block({
    'cardBorderColour': {'type': 'string', 'default': ''},
    'cardBorderStyle': {'type': 'string', 'default': ''},
    'cardBorderWidth': {'type': 'string', 'default': ''},
    'cardBorderWidthUnit': {'type': 'string', 'default': 'px'},
}, {'elements': {'card': {'attrMap': {'css:border-color': 'cardBorderColour', 'css:border-style': 'cardBorderStyle', 'css:border-width': 'cardBorderWidth'}}}})


def test_border_colour_gets_width_and_style():
    plan = I.plan_block(BORDERED, plugin=PLUGIN)
    [inst] = setting_instances(plan, 'cardBorderColour')
    assert partners(plan, inst) == {'cardBorderStyle': 'solid', 'cardBorderWidth': '3', 'cardBorderWidthUnit': 'px'}


def test_border_colour_must_fail_without_border_partners(monkeypatch):
    # Catches: border_partners() not applied, so a border colour is rendered with no width or style and paints nothing.
    monkeypatch.setattr(I, 'border_partners', lambda *a, **k: {})
    plan = I.plan_block(BORDERED, plugin=PLUGIN)
    [inst] = setting_instances(plan, 'cardBorderColour')
    assert 'cardBorderWidth' not in partners(plan, inst) and 'cardBorderStyle' not in partners(plan, inst)


def test_border_style_carries_its_width_in_the_baseline():
    plan = I.plan_block(BORDERED, plugin=PLUGIN)
    insts = setting_instances(plan, 'cardBorderStyle')
    assert insts and all(i['attrs']['cardBorderWidth'] == '3' for i in insts)
    base = next(i for i in plan['instances'] if i['isBase'] and i['baseKey'] == insts[0]['baseKey'])
    assert base['attrs']['cardBorderWidth'] == '3' and base['attrs'].get('cardBorderStyle', '') == ''


def test_unit_companion_is_not_a_setting():
    plan = I.plan_block(BORDERED, plugin=PLUGIN)
    assert not setting_instances(plan, 'cardBorderWidthUnit')


# ---------------------------------------------------------------- tier objects and boxes
TIERED = block({'gap': {'type': 'object', 'default': {}}},
               {'elements': {'grid': {'attrMap': {'css:gap': 'gap'}}}})


def test_tier_object_gets_three_different_values():
    plan = I.plan_block(TIERED, plugin=PLUGIN)
    insts = setting_instances(plan, 'gap')
    [inst] = [i for i in insts if not i['key'].endswith('-desktop-only-v0')]  # beside the desktop-only shape
    value = inst['attrs']['gap']
    assert set(value) == {'desktop', 'tablet', 'mobile'}
    assert len(set(json.dumps(v) for v in value.values())) == 3


def test_a_stacking_number_per_device_gets_three_whole_numbers():
    # Catches: a per-device z-index left unvalued, so the setting has no placement and a draft's layer number cannot be saved in it.
    bj = block({'zIndex': {'type': 'object', 'default': {}, 'description': 'Stacking order per tier: a whole number.'}}, {'elements': {'wrapper': {'attrMap': {'css:z-index': 'zIndex'}}}})
    insts = setting_instances(I.plan_block(bj, plugin=PLUGIN, shapes={'zIndex': 'tier_object'}), 'zIndex')
    [inst] = [i for i in insts if not i['key'].endswith('-desktop-only-v0')]
    assert inst['attrs']['zIndex'] == {'desktop': 37, 'tablet': 23, 'mobile': 7}


def test_tier_object_must_fail_when_classified_flat(monkeypatch):
    # Catches: the tier-shape classifier not consulted, so a per-device setting gets one flat value and a dead tier hides.
    monkeypatch.setattr(I, 'tier_shapes', lambda attrs, *a, **k: {n: None for n in attrs})
    plan = I.plan_block(TIERED, plugin=PLUGIN)
    values = [i['attrs']['gap'] for i in setting_instances(plan, 'gap')]
    assert not any(isinstance(v, dict) and set(v) == {'desktop', 'tablet', 'mobile'} for v in values)


FOCAL = block({'layerFocal': {'type': 'object', '_generated': 'media-atoms'}},
              {'elements': {'picture': {'selector': '.sgs-media-el', 'attrMap': {'css:object-position': 'layerFocal'}}}})


def test_a_focal_point_setting_gets_an_xy_share_per_device():
    # Catches: a per-device focal setting left unvalued ("unknown kind"), so the record never places it and Fill cannot write it.
    plan = I.plan_block(FOCAL, plugin=PLUGIN)
    values = [i['attrs']['layerFocal'] for i in setting_instances(plan, 'layerFocal')]
    tiered = [v for v in values if isinstance(v, dict) and set(v) == {'desktop', 'tablet', 'mobile'}]
    assert tiered, values
    assert all(set(pt) == {'x', 'y'} and 0 <= pt['x'] <= 1 and 0 <= pt['y'] <= 1 for pt in tiered[0].values())
    assert len(set(json.dumps(v) for v in tiered[0].values())) == 3


def test_a_hand_written_object_beside_a_position_property_is_not_a_focal_point():
    # Catches: a setting of another shape (the basket's separator lines) tried with {x, y} points, so its real paint leaves the record.
    plan = I.plan_block(block({'lines': {'type': 'object', 'description': 'per device'}},
                              {'elements': {'row': {'selector': '.row', 'attrMap': {'css:object-position': 'lines'}}}}), plugin=PLUGIN)
    assert not any(i.get('label') == 'tiers-focal' or (isinstance(i['attrs'].get('lines'), dict) and any(isinstance(v, dict) and set(v) == {'x', 'y'} for v in i['attrs']['lines'].values())) for i in setting_instances(plan, 'lines'))


def test_a_focal_point_must_fail_without_the_focal_rule(monkeypatch):
    monkeypatch.setattr(I, 'FOCAL_PROPS', ())
    plan = I.plan_block(FOCAL, plugin=PLUGIN)
    values = [i['attrs'].get('layerFocal') for i in setting_instances(plan, 'layerFocal')]
    assert not any(isinstance(v, dict) and all(isinstance(pt, dict) and set(pt) == {'x', 'y'} for pt in v.values()) for v in values)


def test_box_family_gets_four_sides_per_tier():
    bj = block({'cardPadding': {'type': 'object', 'default': {}}}, {'boxFamilies': {'cardPadding': ['cardPadding']},
               'elements': {'card': {'attrMap': {'css:padding': 'cardPadding'}}}})
    plan = I.plan_block(bj, plugin=PLUGIN, shapes={'cardPadding': 'tier_object'})
    [inst] = [i for i in setting_instances(plan, 'cardPadding') if i['key'].endswith('-box-tiers-v0')]
    v = inst['attrs']['cardPadding']
    assert set(v) == {'desktop', 'tablet', 'mobile'} and all(set(v[t]) == {'top', 'right', 'bottom', 'left'} for t in v)
    assert len({json.dumps(v[t], sort_keys=True) for t in v}) == 3


def test_a_box_is_tried_in_both_forms_whatever_its_label():
    bj = block({'cardPadding': {'type': 'object', 'default': {}}, 'cardRadius': {'type': 'object', 'default': {}}},
               {'boxFamilies': {'cardPadding': ['cardPadding'], 'cardRadius': ['cardRadius']},
                'elements': {'card': {'attrMap': {'css:padding': 'cardPadding', 'css:border-radius': 'cardRadius'}}}})
    tiers = {'desktop', 'tablet', 'mobile'}
    for shape in ('box_only', 'tier_object'):
        plan = I.plan_block(bj, plugin=PLUGIN, shapes={'cardPadding': shape, 'cardRadius': shape})
        for attr in ('cardPadding', 'cardRadius'):
            values = [i['attrs'][attr] for i in setting_instances(plan, attr)]
            assert any(set(v) == tiers for v in values) and any(not set(v) & tiers for v in values), (shape, attr, values)


def test_a_per_device_border_colour_is_tried_per_device():
    bj = block({'cardBorderColour': {'type': ['string', 'object'], 'default': ''}},
               {'elements': {'card': {'attrMap': {'css:border-color': 'cardBorderColour'}}}})
    per = lambda shape: [i for i in setting_instances(I.plan_block(bj, plugin=PLUGIN, shapes={'cardBorderColour': shape}), 'cardBorderColour')
                         if isinstance(i['attrs']['cardBorderColour'], dict)]
    [inst] = [i for i in per('tier_object') if i['key'].endswith('-text-tiers-v0')]
    assert len(set(inst['attrs']['cardBorderColour'].values())) == 3
    assert [i['key'].split('-side-')[1].rsplit('-', 1)[0] for i in per(None)] == ['box', 'box-tiers']  # a box of sides only, never one colour per device


# ---------------------------------------------------------------- enums and booleans
ENUMS = block({'layoutStyle': {'type': 'string', 'enum': ['', 'plain', 'boxed', 'pill'], 'default': 'plain'},
               'showIcon': {'type': 'boolean', 'default': True}})


def test_enum_gets_one_instance_per_non_default_value():
    plan = I.plan_block(ENUMS, plugin=PLUGIN)
    got = sorted(i['attrs']['layoutStyle'] for i in setting_instances(plan, 'layoutStyle'))
    assert got == ['boxed', 'pill']
    assert all(i['discover'] is None for i in setting_instances(plan, 'layoutStyle'))


def test_enum_must_fail_when_values_collapse_to_one(monkeypatch):
    # Catches: an enum given a single test value (or discovery only), so the other choices' effects are never seen.
    real = I.values_for

    def one_value(row, d, schema, current):
        out = real(row, d, schema, current)
        return out[:1] if isinstance(out, list) else out
    monkeypatch.setattr(I, 'values_for', one_value)
    plan = I.plan_block(ENUMS, plugin=PLUGIN)
    assert len(setting_instances(plan, 'layoutStyle')) != 2


def test_enum_skips_the_fixture_value_and_offers_the_default():
    plan = I.plan_block(ENUMS, {'attributes': {'layoutStyle': 'boxed'}, 'variants': [{}]}, plugin=PLUGIN)
    assert sorted(i['attrs']['layoutStyle'] for i in setting_instances(plan, 'layoutStyle')) == ['pill', 'plain']


def test_boolean_is_flipped():
    plan = I.plan_block(ENUMS, plugin=PLUGIN)
    assert [i['attrs']['showIcon'] for i in setting_instances(plan, 'showIcon')] == [False]


def test_must_fail_fixture_values_value_a_setting_no_generic_rule_can():
    # Catches: a text setting whose only valid values are the ones its table lists (a select's option) getting 'Sample text',
    # a value no painter reads, so the record files the setting under testedNoPaint.
    bj = block({'chipLook': {'type': 'string', 'default': ''}})
    plain = I.plan_block(bj, plugin=PLUGIN)
    assert [i['attrs']['chipLook'] for i in setting_instances(plain, 'chipLook')] == ['Sample text']
    fixture = {'attributes': {}, 'variants': [{}], 'values': {'chipLook': ['pills', '']}}
    named = I.plan_block(bj, fixture, plugin=PLUGIN)
    assert [i['attrs']['chipLook'] for i in setting_instances(named, 'chipLook')] == ['pills'], 'a value equal to the baseline is no instance'


def test_must_fail_a_host_blocks_precondition_on_a_woocommerce_attribute_reaches_the_plan():
    # Catches: a precondition naming one of WooCommerce's own attributes (`customChipBackground`, read through a list of names, never as
    # `$attrs['customChipBackground']`) dropped as unknown, so the switch that paints it (`sgsChipPaintButtons`) is tried with nothing to paint.
    host = {'name': 'woocommerce/product-filter-chips', 'attributes': {'sgsChipPaintButtons': {'type': 'boolean', 'default': False}}}
    fixture = {'attributes': {}, 'variants': [{}], 'preconditions': {'sgsChipPaintButtons': {'customChipBackground': '#eeeeee'}}}
    plan = I.plan_block(host, fixture, plugin=PLUGIN)
    assert [i['attrs'] for i in setting_instances(plan, 'sgsChipPaintButtons')] == [{'customChipBackground': '#eeeeee', 'sgsChipPaintButtons': True}]
    own = {'name': 'sgs/not-a-host', 'attributes': host['attributes']}
    plain = I.plan_block(own, fixture, plugin=PLUGIN)
    assert [i['attrs'] for i in setting_instances(plain, 'sgsChipPaintButtons')] == [{'sgsChipPaintButtons': True}], 'a block of ours keeps the stricter test'


def test_fixture_values_leave_other_settings_to_the_generic_rules():
    bj = block({'chipLook': {'type': 'string', 'default': ''}, 'showIcon': {'type': 'boolean', 'default': False}})
    named = I.plan_block(bj, {'attributes': {}, 'variants': [{}], 'values': {'chipLook': ['pills']}}, plugin=PLUGIN)
    assert [i['attrs']['showIcon'] for i in setting_instances(named, 'showIcon')] == [True]


# ---------------------------------------------------------------- extensions, records, placeholders
def test_extension_attribute_is_listed_unvalued():
    bj = block({'label': {'type': 'string', 'default': ''}}, {'enabledExtensions': ['floatPosition']})
    roster = [{'id': 'floatPosition', 'rule': {'mode': 'allowlist', 'enabledSlug': 'floatPosition', 'requiresClassName': False},
               'attributes': {'sgsPosition': {'type': 'string'}}},
              {'id': 'responsiveVisibility', 'rule': {'mode': 'universal', 'requiresClassName': True, 'hideSlug': None},
               'attributes': {'sgsHideOnMobile': {'type': 'boolean'}}}]
    plan = I.plan_block(bj, plugin=PLUGIN, extensions=I.extension_attrs(bj, roster))
    unvalued = {u['setting']: u['why'] for u in plan['unvalued']}
    assert unvalued.get('sgsPosition') == I.EXTENSION_WHY and unvalued.get('sgsHideOnMobile') == I.EXTENSION_WHY
    assert not setting_instances(plan, 'sgsPosition')


def test_extension_attribute_must_fail_when_the_roster_rule_is_ignored():
    # Catches: extension_attrs() handing a block an allowlist extension it never enabled (or dropping one it did).
    bj = block({}, {'enabledExtensions': []})
    roster = [{'id': 'floatPosition', 'rule': {'mode': 'allowlist', 'enabledSlug': 'floatPosition'}, 'attributes': {'sgsPosition': {}}}]
    assert I.extension_attrs(bj, roster) == {}
    bj['supports']['sgs']['enabledExtensions'] = ['floatPosition']
    assert I.extension_attrs(bj, roster) == {'sgsPosition': 'floatPosition'}


def test_record_id_gets_a_stand_in_not_an_invented_number():
    plan = I.plan_block(block({'ref': {'type': 'number'}}), plugin=PLUGIN)
    assert not plan['unvalued'] and setting_instances(plan, 'ref')[0]['attrs']['ref'] == '{{post2}}'   # tests/test_values_from_code.py has the rest


def test_no_fixture_gives_one_plain_variant():
    plan = I.plan_block(ENUMS, None, plugin=PLUGIN)
    assert [i['key'] for i in plan['instances'] if i['isDefault']] == ['default-v0']


def test_layout_property_is_tried_under_each_layout_mode():
    bj = block({'layout': {'type': 'string', 'enum': ['stack', 'grid', 'row'], 'default': 'stack'},
                'itemsAlign': {'type': 'string', 'default': ''}},
               {'elements': {'list': {'attrMap': {'css:align-items': 'itemsAlign'}}}})
    plan = I.plan_block(bj, plugin=PLUGIN)
    modes = sorted(i['attrs'].get('layout', 'stack') for i in setting_instances(plan, 'itemsAlign'))
    assert modes == ['grid', 'row', 'stack']


def test_instance_shape_matches_the_trial_plans():
    plan = I.plan_block(GATED, plugin=PLUGIN)
    keys = {'key', 'attrs', 'variant', 'isDefault', 'isBase', 'baseKey', 'attr', 'state', 'prop', 'element', 'trigger', 'discover', 'paintState', 'marker'}
    assert all(keys <= set(i) for i in plan['instances'])
    assert {'fixture', 'instances', 'noMarker', 'rows', 'unvalued'} <= set(plan)


# ---------------------------------------------------------------- the seeded fixtures and the real blocks
def test_fixtures_switch_every_part_on():
    fx = I.load_fixtures()
    cart = I.check_fixture(fx['sgs/cart'])['attributes']  # the check's renders: the plain block with its extras over it
    assert cart['panelTaxNote'] and cart['panelShowViewCart'] is True
    nav = I.check_fixture(fx['sgs/nav-bar-menu'])
    post = json.loads((HERE.parent / nav['harness']['postFile']).read_text(encoding='utf-8'))
    post = post[0] if isinstance(post, list) else post  # the menu post comes first; the file also holds the mega panel and a second page
    for ident in nav['attributes']['featuredItemIds'] + nav['attributes']['disabledItemIds']:
        child = ident.split('>')[-1].replace('id:', '')
        assert child == '{{menuItem}}' or f'"id":{child}' in post['post_content']
    assert nav['post'][0]['set'] == {'aria-current': 'page'} and '/shop/cases/' in post['post_content']
    names = [c['name'] for c in fx['sgs/form']['inner']]
    assert names[-2:] == ['sgs/text', 'sgs/text']
    assert any(c['attributes'].get('floatingLabelPosition') == 'inside' for c in fx['sgs/form']['inner'])
    for b in fx.values():
        for k in ('renderFile', 'postFile', 'attachmentsFile'):
            if k in b.get('harness', {}):
                assert (HERE.parent / b['harness'][k]).is_file()
    assert 'E:/' not in (HERE.parent / 'fixtures' / 'cart-wc.php').read_text(encoding='utf-8')


@pytest.mark.parametrize('short', ['button'])
def test_real_block_plans_without_the_scanner(short):
    plan = I.plan(short, PLUGIN, scan=False)
    assert any(i['isDefault'] for i in plan['instances'])
    # Every extension setting is tried (the runner runs their render_block filters), behaviour ones included.
    assert {'sgsPosition', 'sgsHideOnMobile', 'sgsConditionLoggedIn'} <= {i['attr'] for i in plan['instances']}


def test_must_fail_per_device_value_differs_from_baseline_at_every_device():
    # Breaks if a per-device test value could equal what a device already shows: the cart fixture holds
    # panelEmptyTextAlign {desktop: center}, so a desktop test value of center changes nothing at desktop (and
    # tablet and mobile show center too, carried down).
    got = I.differ_per_tier({'desktop': 'center', 'tablet': 'right', 'mobile': 'left'}, {'desktop': 'center'}, ['left', 'center', 'right'])
    eff = I.effective_tiers({'desktop': 'center'})
    assert all(got[t] != eff[t] for t in got)
    assert got['tablet'] != got['desktop'] and got['mobile'] != got['tablet']


def test_must_fail_per_device_setting_also_tried_on_desktop_only():
    # Breaks if a per-device setting were only tried with every device set: a desktop-only value prints its rule with
    # no media query (the form's actionsTopPadding), a shape the all-devices value never shows.
    row = {'attr': 'gap', 'vprop': 'text-align', 'props': ['text-align'], 'shape': 'tier_object', 'box_family': False}
    d = {'type': 'object', 'default': {}}
    got = I.values_for(row, d, {'gap': d}, {})
    shapes = [m['attrs']['gap'] for m in got if isinstance(m.get('attrs', {}).get('gap'), dict)]
    assert any(set(v) == {'desktop'} for v in shapes) and any(len(v) == 3 for v in shapes)


def test_must_fail_one_sided_padding_gets_lengths_not_a_box():
    # Breaks if every padding setting were tried as a four-sided box: sgs/form's actionsTopPadding holds one length
    # per device, and its render prints nothing for a box value.
    bj = block({'actionsTopPadding': {'type': 'object', 'default': {}}}, {'elements': {'actions': {'attrMap': {'css:padding': 'actionsTopPadding'}}}})
    plan = I.plan_block(bj, plugin=PLUGIN, shapes={'actionsTopPadding': 'tier_object'})
    values = [i['attrs']['actionsTopPadding'] for i in setting_instances(plan, 'actionsTopPadding')]
    assert values and all(isinstance(v, dict) and all(not isinstance(x, dict) for x in v.values()) for v in values)


def test_must_fail_button_kit_border_colour_gets_a_colour_value():
    # Breaks if the button kit's <part>ColourBorder (a ["string","object"] setting no cluster member names) got no test
    # value: the check then lists the setting as unvalued and every record entry for it reads as removed.
    for attr in ('continueColourBorder', 'continueColourBorderHover'):
        assert I.name_prop(attr, PLUGIN) == 'border-color'
        row = {'attr': attr, 'vprop': 'border-color', 'props': [], 'shape': 'tier_object', 'box_family': False}
        d = {'type': ['string', 'object']}
        got = I.values_for(row, d, {attr: d}, {})
        assert got and not (isinstance(got, tuple) and got[0] is None)
    assert I.name_prop('continueColourBorderless', PLUGIN) is None


def test_must_fail_border_width_object_is_tried_flat_and_per_device():
    # Breaks if a border width that can be an object were tried in only the one shape its own PHP names: the assembler reads
    # a flat box and one box per device whatever the block's render says, so a per-device width (the arrows' tablet and
    # mobile widths) would drop out of the record as "removed".
    for shape in (None, 'box_only', 'tier_object'):
        row = {'attr': 'arrowBorderWidth', 'vprop': 'border-width', 'props': ['border-width'], 'shape': shape, 'box_family': True}
        d = {'type': 'object', 'default': {}}
        got = I.values_for(row, d, {'arrowBorderWidth': d}, {})
        values = [m['attrs']['arrowBorderWidth'] for m in got]
        assert any(set(v) == set(I.SIDES) for v in values), shape
        assert any(set(v) == set(I.TIERS) and all(set(x) == set(I.SIDES) for x in v.values()) for v in values), shape


def test_must_fail_border_style_without_an_enum_also_tries_none():
    # Breaks if a border style that lost its enum (type ["string","object"]) were tried with one keyword only: the assembler
    # prints `border-style:none;border-width:0` for `none`, so a record that never tries it loses that branch ("switched on by a
    # style" rows for about 65 blocks went missing when the enum went).
    row = {'attr': 'borderStyle', 'vprop': 'border-style', 'props': ['border-style'], 'shape': 'tier_object', 'box_family': True}
    d = {'type': ['string', 'object'], 'default': 'solid'}
    schema = {'borderStyle': d}
    got = I.values_for(row, d, schema, {})
    tried = [m['attrs']['borderStyle'] for m in got]
    assert 'none' in tried and len(tried) >= 2
    # A style already `none` (held or the default) is not tried twice.
    held = I.values_for(row, dict(d, default='none'), schema, {})
    assert [m['attrs']['borderStyle'] for m in held].count('none') == 0



# ---------------------------------------------------------------- per-device boxes a child unpacks from block context
def test_must_fail_a_box_relayed_to_a_child_is_proved_per_device(tmp_path):
    """A provider's padding box that only its child's render unpacks per tier (`$v = $block->context['k']` handed to
    sgs_responsive_normalise_object) is a per-device box: its instance is one box per device, never one flat box."""
    blocks = tmp_path / 'src' / 'blocks'
    (blocks / 'demo').mkdir(parents=True)
    (blocks / 'demo-item').mkdir()
    attrs = {'innerPadding': {'type': 'object', 'default': {}}}
    (blocks / 'demo' / 'block.json').write_text(json.dumps({'name': 'sgs/demo', 'attributes': attrs, 'providesContext': {'sgs/demoInnerPadding': 'innerPadding'}}), encoding='utf-8')
    (blocks / 'demo' / 'render.php').write_text('<?php echo "<div></div>";', encoding='utf-8')
    (blocks / 'demo-item' / 'render.php').write_text("<?php\n$pad = $block->context['sgs/demoInnerPadding'] ?? array();\n$tiers = sgs_responsive_normalise_object( $pad, true );\n", encoding='utf-8')
    (tmp_path / 'includes').mkdir()
    assert I.context_tier_attrs(blocks / 'demo') == {'innerPadding'}
    assert I.tier_shapes(attrs, blocks / 'demo', tmp_path)['innerPadding'] == 'tier_object'
    # Negative control: a child that reads the key without unpacking it per tier is no evidence.
    (blocks / 'demo-item' / 'render.php').write_text("<?php\n$pad = $block->context['sgs/demoInnerPadding'] ?? array();\necho esc_attr( $pad );\n", encoding='utf-8')
    I._context_tier_keys.cache_clear()
    assert I.context_tier_attrs(blocks / 'demo') == set()
    assert I.tier_shapes(attrs, blocks / 'demo', tmp_path)['innerPadding'] != 'tier_object'


def test_the_accordion_relays_its_padding_boxes_per_device():
    I._context_tier_keys.cache_clear()
    relayed = I.context_tier_attrs(PLUGIN / 'src' / 'blocks' / 'accordion')
    assert {'headerPadding', 'contentPadding'} <= relayed


def test_must_fail_a_px_size_per_device_is_also_tried_as_bare_numbers():
    # Breaks if a per-device size described "in px" were tried only as CSS lengths: the accordion's ring size render reads
    # each tier with is_numeric and prints nothing for "37px", so the record would hold no placement for it.
    row = {'attr': 'iconCircleSize', 'vprop': 'width', 'props': ['width', 'height'], 'shape': 'tier_object', 'box_family': False}
    d = {'type': 'object', 'default': {}, 'description': 'Ring around the toggle icon: its diameter in px, per device {desktop,tablet,mobile}.'}
    got = I.values_for(row, d, {'iconCircleSize': d}, {})
    leaves = [v for m in got for v in (m['attrs'].get('iconCircleSize') or {}).values()]
    assert any(isinstance(v, (int, float)) for v in leaves), 'a bare number per device is tried'
    assert any(isinstance(v, str) and v.endswith('px') for v in leaves), 'the CSS length is still tried'
    # Negative control: a size described as a CSS length is tried as lengths only.
    d2 = {**d, 'description': 'Ring diameter as a CSS length per device {desktop,tablet,mobile}.'}
    got2 = I.values_for(row, d2, {'iconCircleSize': d2}, {})
    assert not any(isinstance(v, (int, float)) for m in got2 for v in (m['attrs'].get('iconCircleSize') or {}).values())


def test_a_width_setting_the_render_folds_into_a_track_list_is_valued_with_a_length_not_a_track_list(monkeypatch):
    """container minColumnWidth: the source scanner places it on grid-template-columns (it sits inside the track's minmax()),
    but its value is one length per device; a track list ("repeat(4, 1fr)") is refused by sgs_container_tier_min_column_width
    and the setting then paints nothing, so the record lost its entries."""
    attrs = {'minColumnWidth': {'type': 'object', 'default': {}}}
    places = {'minColumnWidth': {'props': ['grid-template-columns'], 'state': None, 'element': 'inner', 'source': 'scanner'}}
    plan = I.plan_block(block(attrs), places=places, shapes={'minColumnWidth': 'tier_object'}, plugin=PLUGIN)
    got = setting_instances(plan, 'minColumnWidth')
    assert got, 'no instance for minColumnWidth'
    for inst in got:
        for tier_value in (inst['attrs'].get('minColumnWidth') or {}).values():
            assert re.fullmatch(r'\d+(\.\d+)?([a-z%]+)?', str(tier_value)), f'a track list, not a length: {tier_value}'


DIVIDER = block({'rowDivider': {'type': 'object'}},
                {'elements': {'row': {'attrMap': {'css:border-top-style': 'rowDivider'}}}})


def test_a_per_device_divider_line_gets_a_width_style_and_colour():
    # Catches: a per-device {width, style, colour} object filed under its border style left unvalued ("unknown kind"), so the
    # record never places it and the route writes the same line again as Custom CSS.
    plan = I.plan_block(DIVIDER, plugin=PLUGIN)
    values = [i['attrs']['rowDivider'] for i in setting_instances(plan, 'rowDivider')]
    tiered = [v for v in values if isinstance(v, dict) and set(v) == {'desktop', 'tablet', 'mobile'}]
    assert tiered, values
    assert all(set(line) == {'width', 'style', 'colour'} for line in tiered[0].values())
