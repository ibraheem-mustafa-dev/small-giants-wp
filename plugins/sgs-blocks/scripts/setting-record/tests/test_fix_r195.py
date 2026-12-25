"""R195: tileSelectedOffset (the picked tile's up-left shift) has no placement row in the form-field-tiles setting record.

Without the row the DB holds no (property translate, state checked, part tile) placement for it, so the clone's Fill finds no setting for a chosen tile's shift.
Passes once the record holds an entry for tileSelectedOffset that paints `translate` on the selected tile.
"""
import json
import unittest
from pathlib import Path

RECORD = Path(__file__).resolve().parents[2] / 'data' / 'setting-records' / 'form-field-tiles.json'


class TileSelectedOffsetPlacement(unittest.TestCase):
    def test_record_has_a_translate_placement_for_the_selected_offset(self):
        entries = json.loads(RECORD.read_text(encoding='utf-8'))['entries']
        rows = [e for e in entries if e.get('setting') == 'tileSelectedOffset']
        self.assertTrue(rows, 'expected a placement row for tileSelectedOffset in form-field-tiles.json, found 0 of %d entries' % len(entries))
        self.assertTrue(any('translate' in e.get('props', []) for e in rows), 'expected the row to paint translate, got %s' % [e.get('props') for e in rows])

    def test_control_the_sibling_selected_settings_have_rows(self):
        entries = json.loads(RECORD.read_text(encoding='utf-8'))['entries']
        self.assertTrue([e for e in entries if e.get('setting') == 'tileSelectedBackgroundColour'])


if __name__ == '__main__':
    unittest.main()
