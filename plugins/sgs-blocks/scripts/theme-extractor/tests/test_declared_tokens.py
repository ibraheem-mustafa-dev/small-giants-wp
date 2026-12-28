"""FR-33-1: the typography, gutter and focus values a Spec 48A export's tokens/*.css declare reach the snapshot,
and verify_against_draft.py reports every snapshot value that disagrees with them.

Built from the three real exports in sites/*/handoff and the committed snapshots (each re-extraction merges onto
it). Before declared_tokens.py, a re-extraction kept the committed gutter (1.5rem on every tier, where the redesign
and wholesale drafts declare 20/32/40px), the committed focus ring (#815311 where the redesign draft declares a 3px
#3A2A22 outline), the rendered first paragraph as the body size (17px / 1.65 where the redesign draft declares 16px
/ 1.55; 16px / 1.6 where the wholesale draft's body rule says 19px / 1.55), black body text on the wholesale draft
(its body rule says #4A5563), single desktop heading sizes, and one heading level's px tracking on every level.

Run:  cd plugins/sgs-blocks/scripts/theme-extractor && python -m pytest tests/test_declared_tokens.py -q
"""
from __future__ import annotations

import copy
import json
import pathlib
import sys

PKG = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PKG))
REPO = PKG.parents[3]

import declared_tokens  # noqa: E402
import confirmed_palette  # noqa: E402
import extract  # noqa: E402
import verify_against_draft  # noqa: E402

REDESIGN, WHOLESALE, OPTICIAN = "mamas-munches-redesign", "indus-foods", "eye-care-ward-end"


def _handoff(client: str) -> pathlib.Path:
    return REPO / "sites" / client / "handoff"


def _committed(client: str) -> dict:
    return json.loads((REPO / "sites" / client / "theme-snapshot.json").read_text(encoding="utf-8"))


def _expected(client: str) -> dict:
    return {r["path"]: r["value"] for r in declared_tokens.expectations(declared_tokens.read_roles(_handoff(client)))}


def _applied(client: str) -> dict:
    return declared_tokens.apply(copy.deepcopy(_committed(client)), _handoff(client), [])


def _intake(client: str) -> dict:
    return json.loads((REPO / "sites" / client / "build" / "intake" / "intake.json").read_text(encoding="utf-8"))


def test_gutter_per_tier_from_each_export():
    for client, tiers in ((REDESIGN, ("20px", "32px", "40px")), (WHOLESALE, ("20px", "32px", "40px")),
                          (OPTICIAN, ("20px", "52px", "52px"))):  # --gutter holds every tier but --gutter-mobile's
        got = _expected(client)
        assert tuple(got[f"settings.custom.gutter.{t}"] for t in declared_tokens.TIERS) == tiers, client


def test_heading_sizes_per_device_stay_per_device():
    got = _expected(REDESIGN)
    assert got["styles.elements.h1.typography.fontSize"] == "82px"
    assert got["settings.custom.headingSizes.h1.tablet"] == "54px"
    assert got["settings.custom.headingSizes.h1.mobile"] == "46px"
    assert got["styles.elements.h3.typography.fontSize"] == "32px"
    # a range the draft writes is kept word for word
    assert _expected(WHOLESALE)["styles.elements.h2.typography.fontSize"] == "clamp(28px,3.4vw,40px)"
    # --size-lens-h2 is a lens-section size, not the h2; a tier that matches the wider one is not restated
    optician = _expected(OPTICIAN)
    assert optician["styles.elements.h2.typography.fontSize"] == "46px"
    assert "settings.custom.headingSizes.h2.tablet" not in optician
    assert optician["settings.custom.headingSizes.h2.mobile"] == "32px"


def test_a_range_is_never_made_from_two_sizes_and_an_earlier_tier_does_not_survive():
    assert declared_tokens.device_sizes({"mobile": "34px", "default": "48px"}) == ("48px", {"mobile": "34px"})
    assert declared_tokens.device_sizes({"default": "clamp(36px,5vw,62px)"}) == ("clamp(36px,5vw,62px)", {})
    assert declared_tokens.device_sizes({"mobile": "20px"}) == ("20px", {})
    assert declared_tokens.device_sizes({"tablet": "30px", "desktop": "40px", "mobile": "40px"}) == ("40px", {"tablet": "30px", "mobile": "40px"})
    snap = json.loads(json.dumps(_applied(REDESIGN)))
    snap["settings"]["custom"]["headingSizes"]["h1"] = {"tablet": "99px", "mobile": "99px"}
    declared_tokens.apply(snap, _handoff(REDESIGN), [])
    assert snap["settings"]["custom"]["headingSizes"]["h1"] == {"tablet": "54px", "mobile": "46px"}


def test_a_page_wide_selection_rule_is_read_and_a_scoped_one_is_not():
    snap = {"settings": {"color": {"palette": [{"slug": "taupe", "color": "#9C8B78"}]}}}
    declared_tokens.apply_selection(snap, {}, "a{}\n::selection{background:var(--acc,#9C8B78);color:#fff}", [])
    assert snap["settings"]["custom"]["selection"] == {"background": "var(--wp--preset--color--taupe)", "colour": "#ffffff"}
    for css in ("p::selection{background:#000;color:#fff}", ".x ::selection{background:#000;color:#fff}",
                "::selection{background:#000}"):
        other = {}
        declared_tokens.apply_selection(other, {}, css, [])
        assert other == {}, css


def test_heading_tracking_stated_in_em_is_kept_per_level():
    facts = {"headings": {"h1": {"letterSpacing": "-1.24px", "statedLetterSpacing": "-.02em"},
                          "h2": {"letterSpacing": "-0.4px", "statedLetterSpacing": ""},
                          "h3": {"letterSpacing": "normal"}}}
    snap = {"styles": {"elements": {"heading": {"typography": {"letterSpacing": "-1.24px"}}}}}
    extract.apply_heading_tracking(snap, facts, [])
    assert snap["styles"]["elements"] == {"heading": {"typography": {}},
                                          "h1": {"typography": {"letterSpacing": "-.02em"}},
                                          "h2": {"typography": {"letterSpacing": "-0.4px"}}}
    untouched = {"styles": {"elements": {"heading": {"typography": {"letterSpacing": "-1px"}}}}}
    extract.apply_heading_tracking(untouched, {"headings": {"h1": {"letterSpacing": "-1px"}}}, [])
    assert untouched["styles"]["elements"] == {"heading": {"typography": {"letterSpacing": "-1px"}}}
    # no one value for every level (most headings are normal): one heading's em is not given to its whole level
    none_held = {"styles": {"elements": {"heading": {"typography": {}}}}}
    extract.apply_heading_tracking(none_held, facts, [])
    assert none_held["styles"]["elements"] == {"heading": {"typography": {}}}


def test_the_redesign_snapshot_takes_its_declared_body_heading_and_focus_values():
    snap = _applied(REDESIGN)
    custom, styles = snap["settings"]["custom"], snap["styles"]
    assert custom["gutter"] == {"mobile": "20px", "tablet": "32px", "desktop": "40px"}
    assert verify_against_draft.resolve(snap, custom["focus"]["ring"]).upper() == "#3A2A22"
    assert custom["focus"]["width"] == "3px"
    assert verify_against_draft.resolve(snap, styles["typography"]["fontSize"]) == "16px"
    assert styles["typography"]["lineHeight"] == "1.55"
    h = styles["elements"]
    assert h["h1"]["typography"]["letterSpacing"] == "-0.025em" and h["h2"]["typography"]["letterSpacing"] == "-0.015em"
    assert h["h1"]["typography"]["lineHeight"] == "1.02" and h["h2"]["typography"]["lineHeight"] == "1.05"
    assert "letterSpacing" not in h["heading"]["typography"]  # one level's px tracking never spreads to the others


def test_the_wholesale_body_rule_gives_the_body_size_and_text_colour():
    snap = _applied(WHOLESALE)
    assert snap["styles"]["color"]["text"] == "var:preset|color|grey-body"  # the draft's own shade holding #4A5563 (FR-32-28)
    assert verify_against_draft.resolve(snap, snap["styles"]["color"]["text"]).upper() == "#4A5563"
    assert verify_against_draft.resolve(snap, snap["styles"]["typography"]["fontSize"]) == "19px"


def test_the_optician_focus_ring_is_its_accent():
    snap = _applied(OPTICIAN)
    assert snap["settings"]["custom"]["focus"]["ring"] == "var(--wp--preset--color--acc)"  # the draft's own accent shade (FR-32-28)
    assert verify_against_draft.resolve(snap, snap["settings"]["custom"]["focus"]["ring"]).upper() == "#9C8B78"


def test_the_gate_reports_a_snapshot_without_the_declared_tokens_and_passes_it_once_applied(tmp_path):
    baseline = json.loads((REPO / "theme" / "sgs-theme" / "theme.json").read_text(encoding="utf-8"))
    # a frozen copy of the redesign snapshot as it stood before the draft's declared tokens were read
    stale = json.loads((pathlib.Path(__file__).parent / "fixtures" / "mamas-redesign-pre-reextract.snapshot.json").read_text(encoding="utf-8"))
    before = verify_against_draft.compare(stale, _handoff(REDESIGN), _intake(REDESIGN), {}, baseline)
    open_before = {r["path"] for r in before if r["verdict"] == "mismatch"}
    assert {"settings.custom.gutter.mobile", "settings.custom.focus.ring", "styles.typography.lineHeight"} <= open_before
    after = verify_against_draft.compare(_applied(REDESIGN), _handoff(REDESIGN), _intake(REDESIGN), {}, baseline)
    # the committed snapshot predates the confirmed palette marks (apply_confirmed rewrites the palette on a run)
    open_after = {r["path"] for r in after if r["verdict"] == "mismatch" and not r["path"].startswith("palette.")}
    # the draft's section tokens are the section padding default (FR-32-29), so nothing is left open
    assert open_after == set()
    accepted = {p: "the route writes each section's padding" for p in open_after}
    final = verify_against_draft.compare(_applied(REDESIGN), _handoff(REDESIGN), None, accepted, baseline)
    assert not [r for r in final if r["verdict"] == "mismatch"]


def test_the_gate_exits_non_zero_on_an_open_mismatch_and_zero_when_accepted(tmp_path):
    snap_path = tmp_path / "snap.json"
    snap = _applied(WHOLESALE)
    snap["settings"]["custom"]["section"]["padding"]["mobile"] = "1px"
    snap_path.write_text(json.dumps(snap), encoding="utf-8")
    none = tmp_path / "none.json"
    none.write_text(json.dumps({"accepted": []}), encoding="utf-8")
    args = ["--client", WHOLESALE, "--snapshot", str(snap_path)]
    assert verify_against_draft.main(args + ["--accepted", str(none)]) == 1
    accepted = tmp_path / "accepted.json"
    accepted.write_text(json.dumps({"accepted": [{"path": "settings.custom.section.padding.mobile", "reason": "route"}]}), encoding="utf-8")
    assert verify_against_draft.main(args + ["--accepted", str(accepted)]) == 0


def test_a_palette_colour_that_differs_from_its_confirmed_mark_is_a_mismatch():
    baseline = json.loads((REPO / "theme" / "sgs-theme" / "theme.json").read_text(encoding="utf-8"))
    snap = _applied(OPTICIAN)
    intake_path = REPO / "sites" / OPTICIAN / "build" / "intake" / "intake.json"
    marked = confirmed_palette.effective_marks(_intake(OPTICIAN), confirmed_palette.framework_slugs(baseline), confirmed_palette.read_key(intake_path))
    verdict = lambda: next(r["verdict"] for r in verify_against_draft.compare(snap, _handoff(OPTICIAN), marked, {}, baseline) if r["path"] == "palette.primary")
    assert verdict() == "match"
    for entry in snap["settings"]["color"]["palette"]:
        if entry["slug"] == "ink":  # the draft's own shade holds primary's colour (FR-32-28)
            entry["color"] = "#1F7A7A"
    assert verdict() == "mismatch"
