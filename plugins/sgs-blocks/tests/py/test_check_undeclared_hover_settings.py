"""The undeclared hover colour check, and the help note whose hover ground it was written for.

Run with: python plugins/sgs-blocks/tests/py/test_check_undeclared_hover_settings.py
"""
import importlib.util
import json
import pathlib
import unittest

PLUGIN = pathlib.Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('check_undeclared_hover_settings', PLUGIN / 'scripts' / 'check-undeclared-hover-settings.py')
det = importlib.util.module_from_spec(spec)
spec.loader.exec_module(det)

NOTE_GROUND = ('sgs/choice-flow', 'stageNoteHoverColour')
NOTE_GRADIENT = ('sgs/choice-flow', 'stageNoteHoverColourGradient')
PAINTED = {
    NOTE_GROUND: {('sgs-choice-flow__summary-note', 'background-color')},
    NOTE_GRADIENT: {('sgs-choice-flow__summary-note', 'background-image')},
}


def note_element() -> dict:
    data = json.loads((PLUGIN / 'src/blocks/choice-flow/block.json').read_text(encoding='utf-8'))
    return data['supports']['sgs']['elements']['note']


class DetectorTest(unittest.TestCase):
    def test_the_detector_can_fail(self):
        self.assertEqual(det.self_test(), 0)

    def test_the_note_is_listed_without_its_declarations(self):
        element = note_element()
        for setting in (NOTE_GROUND[1], NOTE_GRADIENT[1]):
            attr_map = element['states']['hover']['attrMap']
            element['states']['hover']['attrMap'] = {k: v for k, v in attr_map.items() if v != setting}
        found = det.undeclared(PAINTED, {'sgs/choice-flow': det.declared_settings({'note': element})})
        self.assertEqual(set(found), {NOTE_GROUND, NOTE_GRADIENT})


class HelpNoteTest(unittest.TestCase):
    def test_the_note_declares_its_hover_ground_and_gradient(self):
        attr_map = note_element()['states']['hover']['attrMap']
        self.assertEqual(attr_map.get('css:background-color'), NOTE_GROUND[1])
        self.assertEqual(attr_map.get('css:background-image'), NOTE_GRADIENT[1])
        self.assertEqual(det.undeclared(PAINTED, det.read_declared()), {})

    def test_the_note_declares_its_resting_ground_and_gradient(self):
        self.assertIn('stageNoteColour', json.dumps(note_element()['attrMap']))
        self.assertIn('stageNoteColourGradient', json.dumps(note_element()['attrMap']))


if __name__ == '__main__':
    unittest.main()
