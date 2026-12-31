"""Button presets are counted over every surface: each distinct button once, per property, a tie keeping today's."""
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


def test_the_look_most_buttons_write_wins():
    readings = [button("a", "0px 28px 0px 28px"), button("b"), button("c"), button("d")]
    trace = []
    out = presets.presets_over_surfaces(TODAY, readings, trace)
    assert out["primary"]["padding"] == "0px 26px 0px 26px"
    assert [row["keys"] for row in trace] == ["padding"]


def test_a_button_counts_once_however_many_surfaces_draw_it():
    readings = [button("a", "0px 26px 0px 26px")] * 9 + [button("b", "0px 22px 0px 22px")]
    assert presets.presets_over_surfaces(TODAY, readings, []) == TODAY


def test_must_fail_two_buttons_are_too_few():
    assert presets.presets_over_surfaces(TODAY, [button("a"), button("b")], []) == TODAY


def test_must_fail_three_that_are_not_more_than_half_change_nothing():
    readings = [button("a"), button("b"), button("c")] + [button(f"d{n}", f"0px {n}px 0px {n}px") for n in (16, 18, 20)]
    assert presets.presets_over_surfaces(TODAY, readings, []) == TODAY


def test_padding_the_browser_gave_casts_no_vote():
    readings = [button("a", None), button("b", None), button("c"), button("d"), button("e")]
    assert presets.presets_over_surfaces(TODAY, readings, [])["primary"]["padding"] == "0px 26px 0px 26px"


def test_must_fail_small_controls_never_vote():
    small = [button(f"c{n}", "0px 16px 0px 16px", size="11px", h="44px") for n in range(5)]
    main = [button(f"m{n}", "0px 28px 0px 28px", h="52px") for n in range(6)]
    assert presets.presets_over_surfaces(TODAY, main + small, []) == TODAY


def test_a_token_file_value_beats_the_count():
    readings = [button("a"), button("b"), button("c")]
    out = presets.presets_over_surfaces(TODAY, readings, [], tokens={"--button-padding": "0px 30px 0px 30px",
                                                                   "--button-h-compact": "48px",
                                                                   "--track-button": ".1em"})
    assert out["primary"]["padding"] == "0px 30px 0px 30px"
    assert out["primary"]["letter-spacing"] == "1.3px"
    assert "min-height" not in out["primary"]


def test_a_component_drafts_presets_are_not_counted_over():
    readings = [button("a"), button("b"), button("c")]
    assert presets.presets_over_surfaces(TODAY, readings, [], component=True) == TODAY


def test_header_and_icon_buttons_never_vote():
    readings = [button("a", inChrome=True), button("b", textLen=0), button("c", external=True), button("d")]
    assert presets.presets_over_surfaces(TODAY, readings, []) == TODAY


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
