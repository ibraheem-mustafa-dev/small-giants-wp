"""Button presets come from the first main button of each kind: the homepage's, else the next page's."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import button_components  # noqa: E402
import presets  # noqa: E402


def button(identity, pad="0px 26px 0px 26px", bg="rgb(20, 20, 20)", size="13px", width=1440, **extra):
    sides = (pad or "1px 6px 1px 6px").split()
    rest = {"backgroundColor": bg, "paddingTop": sides[0], "paddingRight": sides[1], "paddingBottom": sides[2],
            "paddingLeft": sides[3], "fontSize": size, "fontWeight": "400", "borderTopLeftRadius": "0px",
            "borderTopWidth": "0px", "minHeight": "auto", "letterSpacing": "normal", "textTransform": "none",
            "borderTopColor": bg}
    return dict({"identity": identity, "width": width, "rest": rest, "padding": pad, "textLen": 8,
                 "w": 120, "h": 52}, **extra)


TODAY = {"primary": {"background": "#141414", "padding": "0px 28px 0px 28px", "font-size": "13px", "font-weight": "400",
                     "border-radius": "0px", "border-width": "0px"}}


def on(page, position, identity, *a, **k):
    return button(identity, *a, order=(page, position), **k)


def test_the_first_button_of_the_kind_on_the_homepage_leads_however_many_write_otherwise():
    readings = [on(1, 1, "shop-a"), on(1, 2, "shop-b"), on(1, 3, "shop-c"), on(0, 9, "hero", "15px 28px 15px 28px")]
    trace = []
    out = presets.presets_over_surfaces(TODAY, readings, trace)
    assert out["primary"]["padding"] == "15px 28px 15px 28px"
    assert [row["keys"] for row in trace] == ["padding"] and "hero" in trace[0]["reason"]


def test_a_later_page_leads_only_when_the_homepage_draws_none_of_the_kind():
    cream = on(0, 1, "home-cream", "0px 40px 0px 40px", bg="rgb(250, 248, 245)")
    readings = [on(2, 1, "lenses", "0px 22px 0px 22px"), on(1, 5, "shop"), cream]
    assert presets.presets_over_surfaces(TODAY, readings, [])["primary"]["padding"] == "0px 26px 0px 26px"


def test_the_earlier_button_of_one_page_leads():
    readings = [on(0, 7, "card", "0px 18px 0px 18px"), on(0, 2, "hero")]
    assert presets.presets_over_surfaces(TODAY, readings, [])["primary"]["padding"] == "0px 26px 0px 26px"


def test_must_fail_a_header_nav_or_icon_button_never_leads():
    readings = [on(0, 1, "a", "0px 9px 0px 9px", inChrome=True), on(0, 2, "b", "0px 8px 0px 8px", textLen=0),
                on(0, 3, "c", "0px 7px 0px 7px", external=True), on(0, 4, "d")]
    assert presets.presets_over_surfaces(TODAY, readings, [])["primary"]["padding"] == "0px 26px 0px 26px"


def test_must_fail_a_small_control_never_leads():
    small = [on(0, n, f"c{n}", "0px 16px 0px 16px", size="11px", h="44px") for n in range(2)]
    main = [on(0, 10 + n, f"m{n}", "0px 28px 0px 28px", h="52px") for n in range(6)]
    assert presets.presets_over_surfaces(TODAY, main + small, []) == TODAY


def test_must_fail_padding_lopsided_around_an_icon_is_not_the_kinds_padding():
    readings = [on(0, 1, "icon", "0px 10px 0px 28px", size="15px"), on(0, 2, "plain")]
    out = presets.presets_over_surfaces(TODAY, readings, [])
    assert out["primary"]["padding"] == TODAY["primary"]["padding"]
    assert out["primary"]["font-size"] == "15px"


def test_padding_the_lead_does_not_write_keeps_the_presets():
    readings = [on(0, 1, "wide", None), on(1, 1, "shop")]
    assert presets.presets_over_surfaces(TODAY, readings, []) == TODAY


def test_each_kind_has_its_own_lead():
    outlined = on(0, 3, "ghost", "0px 24px 0px 24px", bg="transparent")
    outlined["rest"].update(borderTopWidth="1px", borderTopColor="rgb(20, 20, 20)")
    today = dict(TODAY, outline={"background": "transparent", "padding": "0px 28px 0px 28px"})
    out = presets.presets_over_surfaces(today, [on(0, 1, "hero"), outlined], [])
    assert out["primary"]["padding"] == "0px 26px 0px 26px" and out["outline"]["padding"] == "0px 24px 0px 24px"


def facts_of(*buttons):
    """A fact record holding ``(key, page surfaces, padding)`` buttons under two page surfaces."""
    elements = {}
    for key, surfaces, pad in buttons:
        sides = dict(zip(("top", "right", "bottom", "left"), pad.split()))
        elements[key] = {"surfaces": [{"id": s} for s in surfaces], "template": {
            "tag": "button", "style": {"static": [[f"padding-{k}", v] for k, v in sides.items()]
                                      + [["background-color", "rgb(20, 20, 20)"]]}}}
    return {"elements": elements, "surfaces": {"S-1": {"kind": "drawer", "name": "Bag"},
                                               "S-2": {"kind": "page", "name": "Shop"},
                                               "S-3": {"kind": "page", "name": "Home"}}}


def test_a_reading_is_ordered_homepage_first_then_the_pages_then_the_parts_no_page_holds():
    facts = facts_of(("drawer", ["S-1"], "1px 1px 1px 1px"), ("shop", ["S-2"], "2px 2px 2px 2px"),
                     ("home", ["S-1", "S-3"], "3px 3px 3px 3px"))
    readings = presets.draft_button_readings(facts)
    assert [(r["identity"], r["page"]) for r in sorted(readings, key=lambda r: r["order"])] == [
        ("home", "Home"), ("shop", "Shop"), ("drawer", "")]


def test_a_token_file_value_beats_the_lead():
    readings = [button("a"), button("b"), button("c")]
    out = presets.presets_over_surfaces(TODAY, readings, [], tokens={"--button-padding": "0px 30px 0px 30px",
                                                                   "--button-h-compact": "48px",
                                                                   "--track-button": ".1em"})
    assert out["primary"]["padding"] == "0px 30px 0px 30px"
    assert out["primary"]["letter-spacing"] == "1.3px"
    assert "min-height" not in out["primary"]


def test_a_component_drafts_presets_are_left_alone():
    readings = [button("a"), button("b"), button("c")]
    assert presets.presets_over_surfaces(TODAY, readings, [], component=True) == TODAY


@pytest.mark.parametrize("quote", ["'", "&quot;"])
def test_a_button_component_is_found_in_either_quote(tmp_path, quote):
    props = '{"version":{"editor":"enum","options":["primary","secondary"],"default":"primary"}}'
    attr = f"'{props}'" if quote == "'" else '"' + props.replace('"', quote) + '"'
    (tmp_path / "Button.dc.html").write_text(
        f"<x-dc><button>x</button></x-dc><script data-dc-script data-props={attr}></script>", encoding="utf-8")
    assert list(button_components.find_components(tmp_path)) == ["Button"]


@pytest.mark.parametrize("mounts,kept", [(5, True), (1, False)])
def test_a_component_states_the_buttons_only_where_it_draws_most_of_them(mounts, kept):
    facts = {"componentButtons": [{"component": "Button", "version": "primary", "mounts": mounts, "painted": True}]}
    out = presets.component_as_drawn(facts, [button("a"), button("b"), button("c")], [])
    assert bool(out.get("componentButtons")) is kept
