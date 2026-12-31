"""The saved stylesheet is the extractor's answer plus the client's hand file (hand_values.py)."""
import copy
import json
import pathlib
import sys

import pytest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
import hand_values  # noqa: E402

SITES = hand_values.REPO / "sites"


def test_must_fail_hand_values_win_over_the_extraction():
    snap = {"settings": {"custom": {"focus": {"width": "3px"}}, "typography": {"fontSizes": [{"slug": "small", "size": "14px"}]}},
            "styles": {"elements": {"heading": {"typography": {"letterSpacing": "-1.24px", "fontWeight": "700"}}}}}
    idle = hand_values.apply_hand(snap, [
        {"path": "settings.custom.focus.width", "value": "1px", "why": "w"},
        {"path": "settings.typography.fontSizes[small].size", "value": "13px", "why": "w"},
        {"path": "settings.custom.email.lineStyle", "value": "dashed", "why": "w"},
        {"path": "styles.elements.heading.typography.letterSpacing", "remove": True, "why": "w"},
        {"path": "styles.elements.h6.typography.letterSpacing", "remove": True, "why": "w"},
        {"path": "settings.custom.focus.width", "value": "1px", "why": "w"}])
    assert snap["settings"]["custom"] == {"focus": {"width": "1px"}, "email": {"lineStyle": "dashed"}}
    assert snap["settings"]["typography"]["fontSizes"] == [{"slug": "small", "size": "13px"}]
    assert snap["styles"]["elements"] == {"heading": {"typography": {"fontWeight": "700"}}}
    assert idle == ["styles.elements.h6.typography.letterSpacing", "settings.custom.focus.width"]


def test_must_fail_a_hand_value_without_a_reason_is_refused(tmp_path):
    path = tmp_path / hand_values.HAND_FILE
    path.write_text(json.dumps({"values": [{"path": "settings.custom.focus.width", "value": "1px"}]}), encoding="utf-8")
    with pytest.raises(ValueError, match="needs a path and a why"):
        hand_values.load_hand(path)


def test_must_fail_a_stylesheet_that_no_longer_matches_its_inputs_is_named(tmp_path):
    tool = tmp_path / "plugins" / "sgs-blocks" / "scripts" / "theme-extractor" / "extract.py"
    site = tmp_path / "sites" / "acme"
    tool.parent.mkdir(parents=True)
    site.mkdir(parents=True)
    tool.write_text("one\n", encoding="utf-8")
    hand = hand_values.hand_path("acme", tmp_path)
    hand.write_text('{"values": []}\n', encoding="utf-8")
    snap = {"settings": {"custom": {"a": "1"}}}
    hand_values.stamp(snap, hand, tmp_path)

    def reasons(sheet, **kw):
        (site / "theme-snapshot.json").write_text(json.dumps(sheet, indent=4), encoding="utf-8")
        return "; ".join(hand_values.stale_reasons("acme", tmp_path, **kw))

    assert reasons(snap) == ""
    edited = copy.deepcopy(snap)
    edited["settings"]["custom"]["a"] = "2"
    assert "values were edited" in reasons(edited)
    assert reasons(edited, inputs_only=True) == "", "a run lays its own site-wide values over the file"
    hand.write_bytes(b'{"values": []}\r\n')
    assert reasons(snap) == "", "line endings are not a change"
    hand.write_text('{"values": [], "_readme": "x"}\n', encoding="utf-8")
    assert "hand.json has changed" in reasons(snap)
    tool.write_text("two\n", encoding="utf-8")
    assert "extractor has changed" in reasons(snap)


@pytest.mark.parametrize("client", hand_values.clients_with_hand())
def test_must_fail_every_saved_stylesheet_is_the_extraction_plus_its_hand_file(client):
    # Fails after a change to the extractor or theme.json until extract.py is run again for the client, and after a direct edit.
    assert hand_values.stale_reasons(client) == []
    snap = json.loads((SITES / client / "theme-snapshot.json").read_text(encoding="utf-8"))
    entries = hand_values.load_hand(hand_values.hand_path(client))
    assert len(hand_values.apply_hand(snap, entries)) == len(entries), "every hand value is the saved value"


def test_must_fail_the_sites_with_hand_values_are_known():
    assert hand_values.clients_with_hand(), "no hand file found: the test above checked nothing"
