"""The business-info record places the open-status display's settings on the parts the block draws them on, and proves the attribution hover colour.

The block draws displayType open-status as a pill (.sgs-open-status__pill) holding a dot (.sgs-open-status__dot), with a line (.sgs-open-status__line)
under it. Before the fixtures carried an open-status variant, no render drew that display, so openStatusOpenText, openStatusOpenBackground and
openStatusOpenDot sat in `accounted.testedNoPaint` with no entry, and a clone could pair the draft pill only with the block root (a second pill round
the block's own). Before the fixtures carried an attribution variant, attributionHoverColour was `unproved: rule-needs-absent-markup`.

The pill's text colour and background are placed on the pill part; the dot's colour is its own part (the dot sits inside the pill), so it is placed there.
Controls: the entries the record held before stay (link, label, hours, root), the pill and dot entries are on no other part, and the settings that
print words or order them only (labels, patterns, show flags) stay accounted as painting nothing.
"""
import json
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
RECORD = HERE.parents[1] / 'data' / 'setting-records' / 'business-info.json'
FIXTURES = HERE.parent / 'fixtures.json'


def load():
    return json.loads(RECORD.read_text(encoding='utf-8'))


def rows(record, setting):
    return [e for e in record['entries'] if e.get('setting') == setting]


class OpenStatusPlacements(unittest.TestCase):
    def test_pill_text_and_background_are_placed_on_the_pill_part(self):
        record = load()
        for setting, prop in (('openStatusOpenText', 'color'), ('openStatusOpenBackground', 'background-color')):
            found = rows(record, setting)
            self.assertTrue(found, '%s has no entry (accounted as: %s)' % (setting, [k for k, v in record['accounted'].items() if setting in v]))
            self.assertEqual({e['part'] for e in found}, {'sgs-open-status__pill'}, '%s is not only on the pill part: %s' % (setting, [e['part'] for e in found]))
            self.assertTrue(any(prop in e['props'] for e in found), '%s does not paint %s on the pill: %s' % (setting, prop, [e['props'] for e in found]))
            self.assertFalse([e for e in found if e.get('unproved')], '%s is unproved: %s' % (setting, [e.get('unproved') for e in found]))

    def test_dot_colour_is_placed_on_the_dot_part_inside_the_pill(self):
        found = rows(load(), 'openStatusOpenDot')
        self.assertTrue(found, 'openStatusOpenDot has no entry')
        self.assertEqual({e['part'] for e in found}, {'sgs-open-status__dot'}, [e['part'] for e in found])
        self.assertTrue(any('background-color' in e['props'] and not e.get('unproved') for e in found), 'the dot fill is not proved: %s' % [(e['props'], e.get('unproved')) for e in found])

    def test_open_status_settings_are_no_longer_accounted_as_painting_nothing(self):
        record = load()
        for setting in ('openStatusOpenText', 'openStatusOpenBackground', 'openStatusOpenDot'):
            self.assertNotIn(setting, record['accounted'].get('testedNoPaint', []), setting)

    def test_pill_and_line_typography_are_placed_on_their_own_parts(self):
        # MUST FAIL before the pill and the line under it had typography groups of their own: a draft's 14px bold pill text had no setting to land on.
        record = load()
        for setting, part, prop in (
            ('openStatusPillFontSize', 'sgs-open-status__pill', 'font-size'),
            ('openStatusPillFontWeight', 'sgs-open-status__pill', 'font-weight'),
            ('openStatusNextFontSize', 'sgs-open-status__line', 'font-size'),
            ('openStatusNextFontWeight', 'sgs-open-status__line', 'font-weight'),
            ('openStatusPillFontFamily', 'sgs-open-status__pill', 'font-family'),
            ('openStatusNextFontFamily', 'sgs-open-status__line', 'font-family'),
        ):
            found = rows(record, setting)
            self.assertTrue(found, '%s has no entry' % setting)
            self.assertEqual({e['part'] for e in found}, {part}, '%s: %s' % (setting, [e['part'] for e in found]))
            self.assertTrue(any(prop in e['props'] for e in found), '%s does not paint %s' % (setting, prop))
            self.assertFalse([e for e in found if e.get('unproved')], '%s is unproved' % setting)

    def test_pill_padding_and_gap_are_placed_on_the_pill_part(self):
        # MUST FAIL before the pill had padding and gap settings: a draft's 5px 12px pill had no setting to land on, so its height followed the pill's text size.
        record = load()
        for setting, prop in (('openStatusPillPadding', 'padding'), ('openStatusPillGap', 'gap')):
            found = rows(record, setting)
            self.assertTrue(found, '%s has no entry' % setting)
            self.assertEqual({e['part'] for e in found}, {'sgs-open-status__pill'}, '%s: %s' % (setting, [e['part'] for e in found]))
            self.assertTrue(any(prop in e['props'] or ('padding-top' in e['props'] and 'padding' == prop) for e in found), '%s does not paint %s: %s' % (setting, prop, [e['props'] for e in found]))
            self.assertFalse([e for e in found if e.get('unproved')], '%s is unproved' % setting)

    def test_attribution_hover_colour_is_proved_on_the_link_underline(self):
        found = rows(load(), 'attributionHoverColour')
        self.assertTrue(found, 'attributionHoverColour has no entry')
        self.assertEqual([e.get('unproved') for e in found if e.get('unproved')], [], 'attributionHoverColour is unproved')
        self.assertEqual({e['part'] for e in found}, {'sgs-business-info__link::after'}, [e['part'] for e in found])
        self.assertFalse([e for e in rows(load(), 'attributionHoverColourFallback') if e.get('unproved')], 'the older-browser fallback is unproved')

    def test_control_words_and_order_settings_still_paint_nothing(self):
        record = load()
        for setting in ('openStatusOpenLabel', 'openStatusClosedLabel', 'openStatusLinePattern', 'openStatusShowLine', 'openStatusShowPill'):
            self.assertFalse(rows(record, setting), '%s paints nothing yet has an entry' % setting)
            self.assertIn(setting, record['accounted'].get('testedNoPaint', []), setting)

    def test_control_entries_the_record_held_before_stay(self):
        record = load()
        parts = {e['part'] for e in record['entries']}
        for part in ('sgs-business-info__link', 'sgs-business-info__label', 'sgs-business-hours__row', 'ROOT'):
            self.assertIn(part, parts, part)
        self.assertGreaterEqual(len([e for e in record['entries'] if e['part'] == 'sgs-business-info__link']), 41)
        self.assertTrue(rows(record, 'attributionHoverColourFallback'))

    def test_fixtures_carry_the_open_status_and_attribution_variants(self):
        variants = json.loads(FIXTURES.read_text(encoding='utf-8'))['sgs/business-info']['variants']
        shown = [v.get('displayType') for v in variants]
        self.assertIn('open-status', shown)
        self.assertIn('attribution', shown)


if __name__ == '__main__':
    unittest.main()
