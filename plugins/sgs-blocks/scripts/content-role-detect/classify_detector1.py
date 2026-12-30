#!/usr/bin/env python3
"""
Detector 1 (step 2 of 2) — classify raw escaping-call facts extracted by
detector1_render_escaping.php into content categories.

The PHP tokenizer stage produces raw facts (which attribute key flows into
which escaping function, on which statement). Classification (is this
visible text / a11y metadata / SVG markup / link href / styling-exclude /
NOT-content) needs a wider text window than is convenient to hand-roll in
PHP regex, so it is a separate pass here — same detector, second stage.

Usage:
    php detector1_render_escaping.php --glob > d1_raw.ndjson
    python classify_detector1.py d1_raw.ndjson > d1_classified.ndjson
"""
import json
import re
import sys
from pathlib import Path
from typing import Callable

sys.path.insert(0, str(Path(__file__).resolve().parent))
from view_text_flow import view_script_writes_data_attr_as_text  # noqa: E402

FUNC_CATEGORY = {
    "esc_html": "visible-text",
    "esc_html__": "visible-text",  # added 2026-08-04, see wp_kses_post note below
    "esc_html_e": "visible-text",
    "esc_textarea": "visible-text",
    # The plugin's own word cleaner (detector1_render_escaping.php::OWN_WORD_CLEANERS). It cleans words, never a drawing, so it
    # takes no part in the "is it an SVG?" question asked of wp_kses.
    "sgs_rich_text_kses": "visible-text",
    "esc_url": "link-href",
    "esc_url_raw": "link-href",
    # NOT-content by construction, added 2026-08-06 (Task: D1 token-normaliser
    # gap; mirrors the PHP stage's classify_call() comment verbatim). These
    # are WordPress's TOKEN-NORMALISING functions, not its output-escaping
    # functions -- D1 tracked the latter but not the former, so an attribute
    # whose ONLY usage site reaches one of these three produced ZERO D1 rows
    # (no ::UNRESOLVED::, no error, just silence) and no veto could ever form.
    # Six rows measured stuck this way: sgs/post-grid.orderBy (sanitize_key
    # into WP_Query 'orderby'), sgs/option-picker.defaultSelected,
    # sgs/site-header-row.rowShrinkHideTarget, sgs/site-footer-row.
    # rowShrinkHideTarget (all sanitize_html_class -> an HTML class token),
    # sgs/nav-drawer.drawerRef (sanitize_html_class), sgs/form.successRedirect
    # (wp_validate_redirect -> a redirect target, not a visitor-followed
    # link). The escaping-vs-normalising function used at the one call site
    # decides whether D1 sees the attribute at all.
    "sanitize_key": "NOT-content",
    "sanitize_html_class": "NOT-content",
    "wp_validate_redirect": "NOT-content",
}

# CONFIRMED LIVE BUG (2026-08-04, independent verification): `wp_kses_post`
# was entirely absent from both this dict AND the PHP tokenizer stage's
# tracked-function regex, so `sgs/hero.svgContent`
# (hero/render.php:831 — `wp_kses_post( $svg_content )`) produced ZERO rows
# from Detector 1, with no error and no ::UNRESOLVED:: marker — it simply
# never appeared. This was a plain function-name-allowlist gap, not a hard
# dynamic-key/indirection case. Fixed in the PHP stage's call regex + here.
FUNC_WP_KSES_LIKE = {"wp_kses", "wp_kses_post"}

# Attribute-key name fragments that indicate the value feeds a CSS class /
# modifier token, not content — even though it is technically escaped with
# esc_attr() before being concatenated into a class string.
NOT_CONTENT_KEY_HINTS = re.compile(
    r"(style$|Position$|^direction$|Type$|Target$|^rel$|^anchor$|Shape$|"
    r"^wrap$|Direction$|Colour|Color|Unit$|Ref$|Key$|Scheme$|Format$|"
    r"Placement$|^orientation$)",
    re.IGNORECASE,
)

# attr-key hints that indicate a genuine CSS-value / motion-parameter feeding
# a `--sgs-*` custom property or a JS positioning/animation data-attr —
# STYLING or behavioural, not content.
STYLING_OR_BEHAVIOURAL_KEY_HINTS = re.compile(
    r"(Opacity$|Duration|Offset$|Easing$|^scaleHover$|Strength$|"
    r"^position[XY]|Width(Tablet|Mobile)?$|Rotation|Speed$|MinHeight$|"
    r"^aspectRatio$|^parallax)",
    re.IGNORECASE,
)

# attr-key hints for text genuinely rendered to the visitor via a data-*
# attribute consumed by JS (e.g. counter's data-prefix/-suffix, countdown's
# data-expired-message) rather than server-escaped HTML.
JS_RENDERED_TEXT_KEY_HINTS = re.compile(
    r"(Message$|Label$|Title$|^text$)", re.IGNORECASE
)
JS_RENDERED_ADORNMENT_KEY_HINTS = re.compile(r"^(prefix|suffix|separator)$", re.IGNORECASE)


_DATA_ATTR_NAME = re.compile(r"(data-[a-z0-9]+(?:-[a-z0-9]+)*)[ '\"\]=>]*$", re.IGNORECASE)


def _data_attr_before_value(window: str) -> str | None:
    """The `data-*` attribute name the escaped value is printed into, or None when the window does not end in one."""
    match = _DATA_ATTR_NAME.search(window.rstrip(" .\t\n"))
    return match.group(1).lower() if match else None


def _classify_esc_attr_core(
    before: str,
    after: str,
    stmt: str,
    key: str,
    written_as_text: Callable[[str], bool] | None = None,
) -> str:
    """Core esc_attr classification given an explicit 'before' window.

    Factored out 2026-08-05 (D1 forward variable-tracking fix) so the SAME
    rule set can be retried against PHP's `printf_context`/`forward_context`
    fallback windows without duplicating the rules. Unchanged from the
    pre-2026-08-05 body except: (a) the a11y match narrowed from a blanket
    `aria-[a-z]+` to `aria-label` specifically, and (b) two PHP
    associative-array-literal ('aria-label' => ..., 'style' => ...,
    'name' => ...) branches added alongside the existing HTML-attribute
    (`aria-label="..."`) branches — see the module docstring update below.
    """
    # 1) STYLING exclude — feeds a style="" attribute (HTML or PHP array-key form).
    if re.search(r"style\s*=\s*['\"]?[^'\";]{0,80}$", before, re.IGNORECASE):
        return "STYLING-exclude"
    # `style="` closed by a string-concatenation quote before the esc_attr()
    # call — e.g. `'style="color:' . esc_attr( $x ) . '"'` — found by the
    # negative-control fixture (plant_forward_and_printf.php) 2026-08-05:
    # the pattern above requires NO quote character in the tail, so it never
    # matched this (very common) concatenation shape; the aria-label/alt/
    # title branch below already tolerates it via `['"]{0,2}\s*\.?\s*$` and
    # style needed the same tolerance.
    if re.search(r"style\s*=\s*['\"][^'\";]{0,80}['\"]{0,2}\s*\.?\s*$", before, re.IGNORECASE):
        return "STYLING-exclude"
    if re.search(r"['\"]style['\"]\s*=>\s*$", before, re.IGNORECASE):
        return "STYLING-exclude"
    if "sgsCustomCss" in stmt or "sgs_custom_css" in stmt:
        return "STYLING-exclude"

    # 2) a11y-metadata — feeds aria-label=, alt=, title=, placeholder=.
    # Narrowed 2026-08-05 from a blanket `aria-[a-z]+` to `aria-label`
    # specifically: most other aria-* attributes (aria-describedby,
    # aria-controls, aria-owns, aria-hidden...) hold ID REFERENCES or
    # boolean state, not accessible TEXT. This was previously moot (the
    # broader pattern never got REACHED for those rows because the
    # printf/forward resolution below didn't exist yet) but the new
    # fallback windows make some of those rows reachable, so the pattern
    # must not over-claim them as a11y-metadata (e.g.
    # sgs/form-field-address's aria-describedby, built from `fieldName`).
    # SPLIT 2026-08-05 (Bean challenged the lumping; mirrors the PHP-side
    # split in detector1_render_escaping.php's classify_call()). `alt` and
    # `placeholder` were classified 'a11y-metadata' alongside aria-label/
    # title. That routes them to the a11y-text role, classification
    # styling-behaviour — EXCLUDED from content lifting. Both
    # are wrong there:
    #   * alt         — a client AUTHORS alt text and edits it; it must
    #                    transfer from a draft.
    #   * placeholder — an earlier change ruled explicitly "a placeholder is content" and
    #                    reclassified 13 rows from 'behaviour' to content on
    #                    exactly that basis.
    # aria-label/title ARE functional accessible names, often DERIVED in
    # render.php rather than authored (responsive-logo builds a fallback
    # from the site name), so they stay a11y-metadata. One coarse category
    # made two real content shapes invisible.
    window = before[-80:]
    if re.search(r"(alt|placeholder)\s*=\s*['\"]{0,2}\s*\.?\s*$", window, re.IGNORECASE):
        return "authored-alt-text"
    if re.search(r"(aria-label|title)\s*=\s*['\"]{0,2}\s*\.?\s*$", window, re.IGNORECASE):
        return "a11y-metadata"
    # PHP associative-array literal form: 'aria-label' => esc_attr( $x ) —
    # the SGS_Container_Wrapper::render() `extra_attrs` shape.
    if re.search(r"['\"](alt|placeholder)['\"]\s*=>\s*$", window, re.IGNORECASE):
        return "authored-alt-text"
    if re.search(r"['\"](aria-label|title)['\"]\s*=>\s*$", window, re.IGNORECASE):
        return "a11y-metadata"
    # Sometimes the attribute name appears just AFTER, e.g.
    # `. esc_attr($x) . '" aria-label="' ...` (rare, but check).
    windowAfter = after[:80]
    if re.search(r"^\)\s*\.\s*['\"][^'\"]*\balt\s*=", windowAfter, re.IGNORECASE):
        return "authored-alt-text"
    if re.search(r"^\)\s*\.\s*['\"][^'\"]*\b(aria-label|title)\s*=", windowAfter, re.IGNORECASE):
        return "a11y-metadata"

    # 3) STYLING/behavioural — feeds a `--sgs-*` custom property or a JS
    # positioning/animation data-attr (parallax, path-draw, rotation...).
    if "--sgs-" in window or STYLING_OR_BEHAVIOURAL_KEY_HINTS.search(key):
        return "STYLING-exclude"

    # 4) JS-rendered text — a data-* attribute whose VALUE is genuinely
    # shown to the visitor by frontend JS (counter's data-prefix, the
    # countdown's data-expired-message) rather than server-escaped HTML.
    if re.search(r"data-[a-z-]+\s*[\]'\"]?\s*(\]|=)\s*$", window, re.IGNORECASE) or "data-" in window[-40:]:
        if JS_RENDERED_ADORNMENT_KEY_HINTS.search(key):
            return "numeric-adornment"
        if JS_RENDERED_TEXT_KEY_HINTS.search(key):
            return "visible-text"
        # The key's spelling gives no hint, so follow the value: a view script that reads this
        # data attribute and writes it into the page makes it visible text (view_text_flow.py).
        data_attr = _data_attr_before_value(window)
        if data_attr and written_as_text is not None and written_as_text(data_attr):
            return "visible-text"
        return "NOT-content"

    # 5) NOT-content — class/modifier tokens, ids, enum-like settings.
    if NOT_CONTENT_KEY_HINTS.search(key):
        return "NOT-content"
    if re.search(r"class(name)?s?\s*(\[|=|\.)", window, re.IGNORECASE) or "'sgs-" in window:
        return "NOT-content"
    if key == "anchor" or re.search(r"\bid\s*(\]|=)\s*$", window, re.IGNORECASE):
        return "NOT-content"
    # Any aria-* attribute OTHER than aria-label is an ID reference or
    # boolean state (aria-describedby, aria-controls, aria-owns,
    # aria-hidden, aria-expanded...), never accessible TEXT — added
    # 2026-08-05 alongside the aria-label narrowing above. Needed so
    # sgs/form-field-address.fieldName's aria-describedby row (built from
    # `$base_fid`, which the multi-variable resolution also attributes to
    # `fieldName`) resolves to an explicit NOT-content veto rather than
    # staying an ambiguous 'esc_attr-unresolved' — the aggregation in
    # fingerprint_content_roles.py picks content_cats[0] over any
    # unresolved leftover, which is exactly the trap that hid
    # button.ariaLabel's correct a11y-metadata verdict behind an unrelated
    # unresolved row on 2026-08-04/05 (see report).
    if re.search(r"aria-(?!label\b)[a-z]+\s*=\s*['\"]{0,2}\s*\.?\s*$", window, re.IGNORECASE):
        return "NOT-content"
    if re.search(r"['\"]aria-(?!label['\"])[a-z]+['\"]\s*=>\s*$", window, re.IGNORECASE):
        return "NOT-content"
    # Technical HTML form/input attributes — never visible content. `rel`
    # and `value` added 2026-08-05: `rel` is a machine-readable
    # link-relationship token (sgs/icon.linkRel, sgs/media.linkRel), never
    # visible content; `value` on a hidden field is the raw submitted
    # payload (sgs/form-field-hidden.defaultValue) rather than displayed
    # text — verified narrow (only 2 render.php files in the whole plugin
    # feed an esc_attr()'d value into a `value="` placeholder; the other,
    # sgs/option-picker, binds an array element outside this detector's
    # tracked pool, so this addition is scoped to the one row it targets).
    if re.search(
        r"\b(name|id|min|max|step|accept|for|method|type|autocomplete|rel|value)\s*=\s*['\"]{0,2}\s*\.?\s*$",
        window,
        re.IGNORECASE,
    ):
        return "NOT-content"
    # PHP associative-array literal form of the same technical-attribute set.
    if re.search(
        r"['\"](name|id|min|max|step|accept|for|method|type|autocomplete|rel|value)['\"]\s*=>\s*$",
        window,
        re.IGNORECASE,
    ):
        return "NOT-content"

    return "esc_attr-unresolved"


def classify_esc_attr(row: dict) -> str:
    stmt = row["statement"]
    key = row["attr_key"]
    idx = stmt.find("esc_attr")
    before = stmt[:idx] if idx != -1 else ""
    after = stmt[idx:] if idx != -1 else ""

    # printf_context OUTRANKS the raw statement window (2026-08-05). The PHP
    # stage computes printf_context STRUCTURALLY: it counts placeholders in the
    # format string to find which `%s` this positional argument fills, and
    # returns the format-string text immediately before that placeholder. When
    # it exists it therefore names the exact HTML attribute the value lands in
    # — strictly better evidence than "whatever text precedes the esc_attr call
    # in the flattened statement", which for a sprintf is the format string's
    # OPENING, not the value's actual slot.
    #
    # Previously both windows were tried in the order (statement, printf,
    # forward) with the statement always first, so a loose heuristic firing on
    # the statement window PRE-EMPTED the structural answer. Measured live:
    #     sgs/icon.ariaLabel, icon/render.php:380
    #     $output = sprintf( '<span class="sgs-icon__emoji" role="img"
    #                         aria-label="%s">%s</span>',
    #                        esc_attr( $emoji_aria_label ), ... );
    # The statement window contains `class="sgs-icon__emoji"`, so the
    # class-token rule returned NOT-content — and because that is a decision,
    # not an "unresolved", the printf fallback never ran. Its printf_context is
    # exactly `...role="img" aria-label="`, which the a11y-metadata rule matches
    # on sight. One row, two windows, opposite verdicts, resolved by ORDER
    # rather than by a stated rule — the same position-vs-rule trap as the
    # `content_cats[0]` document-order tie-break.
    #
    # The tie-break is now STATED: structural placeholder resolution beats
    # textual proximity. The statement window remains the fallback for every
    # non-printf call site, which is the overwhelming majority.
    render_file = row.get("file")

    def written_as_text(data_attr: str) -> bool:
        return bool(render_file) and view_script_writes_data_attr_as_text(render_file, data_attr, row.get("block_slug"))

    printf_ctx = row.get("printf_context")
    if printf_ctx:
        printf_result = _classify_esc_attr_core(printf_ctx, "", printf_ctx, key, written_as_text)
        if printf_result != "esc_attr-unresolved":
            return printf_result

    result = _classify_esc_attr_core(before, after, stmt, key, written_as_text)
    if result != "esc_attr-unresolved":
        return result

    # Fallback windows (2026-08-05, D1 forward variable-tracking fix). The
    # same statement's immediate text couldn't place this value into an
    # HTML/array attribute context — retry against the two context windows
    # detector1_render_escaping.php computed structurally:
    #   printf_context  — Blind Spot #3 closure: printf()/sprintf() split
    #                      the HTML attribute name (in the format string)
    #                      from the escaped value (a positional argument),
    #                      so "the text immediately before this call" was
    #                      never the right place to look.
    #   forward_context — the value was escaped INTO a variable at
    #                      assignment time; the attribute name it becomes
    #                      lives in a LATER (or earlier) statement where
    #                      that variable is read. D1 already tracked
    #                      attribute->variable; this is the other
    #                      direction, variable->use-site.
    # Same rule set, same order of trust — a real classification from
    # either fallback wins; if both are absent or also inconclusive, the
    # row stays exactly what it was: an honest, reported gap.
    for ctx_field in ("printf_context", "forward_context"):
        ctx = row.get(ctx_field)
        if not ctx:
            continue
        ctx_result = _classify_esc_attr_core(ctx, "", ctx, key, written_as_text)
        if ctx_result != "esc_attr-unresolved":
            return ctx_result

    return result


def classify_wp_kses(row: dict) -> str:
    stmt = row["statement"].lower()
    if "svg" in stmt or "allowed_svg" in stmt or "svgcontent" in row["attr_key"].lower():
        return "svg-markup"
    return "wp_kses-other"


def self_test() -> int:
    """Prove the multi-hop provenance chain can FAIL.

    Runs the REAL PHP extractor over `fixtures/multihop_provenance.php` and the
    REAL classifier over its output, then asserts the four shapes that chain was
    built for. This is deliberately end-to-end: the 2026-08-05 defects lived in
    the seam between the two stages (a provenance clobber in PHP, a window
    precedence bug in Python), and testing either half alone would have passed
    both times.

    Vacuity guard first: if the fixture yields no rows at all, every
    "expected category" assertion below would be checking an empty world.
    """
    import subprocess
    from pathlib import Path

    here = Path(__file__).resolve().parent
    fixture = here / "fixtures" / "multihop_provenance.php"
    if not fixture.is_file():
        print(f"FAIL: fixture missing at {fixture}")
        return 1

    proc = subprocess.run(
        ["php", str(here / "detector1_render_escaping.php"), str(fixture)],
        capture_output=True, text=True,
    )
    if proc.returncode != 0:
        print(f"FAIL: PHP extractor exited {proc.returncode}\n{proc.stderr[:1500]}")
        return 1

    rows = []
    for line in proc.stdout.splitlines():
        line = line.strip()
        if not line:
            continue
        row = json.loads(line)
        row["final_category"] = resolve_final_category(row, row["func"].lower())
        rows.append(row)

    if not rows:
        print("FAIL: fixture produced ZERO rows — the test cannot fail, so it "
              "proves nothing. Check the extractor's statement splitter.")
        return 1

    by_key: dict[str, set[str]] = {}
    for r in rows:
        by_key.setdefault(r["attr_key"], set()).add(r["final_category"])

    # (attr_key, category that MUST appear, why it is load-bearing)
    expected = [
        ("qaAriaLabel", "a11y-metadata",
         "2-hop ternary into a sprintf'd aria-label (sgs/icon.ariaLabel). Needs "
         "multi-hop provenance AND printf_context outranking the statement window."),
        ("qaCartLabel", "visible-text",
         "2-hop sanitiser+ternary into esc_html (sgs/buybox.addToCartLabel)."),
        ("qaPhoneNumber", "value-fragment",
         "literal-prefixed concatenation into esc_url (sgs/whatsapp-cta.phoneNumber) "
         "must be a fragment veto, never link-href."),
        ("qaNavLabel", "a11y-metadata",
         "a DIRECT binding must survive a later conditional reassignment from "
         "unrelated locals."),
        ("qaFieldName", "NOT-content",
         "a fragment landing in `name=` is a form-processing key, NOT content — "
         "fragmentation must suppress CONTENT categories only (the 2026-08-06 fix). "
         "If the fragment short-circuit is restored ahead of the func dispatch this "
         "goes back to 'value-fragment' and the seven delegating sgs/form-field-* "
         "blocks silently lose their D1 veto again."),
        ("qaOrderBy", "NOT-content",
         "a WHOLE-VALUE sanitize_key() call (sgs/post-grid.orderBy's real shape) — "
         "the token-normaliser addition (2026-08-06). If FUNC_CATEGORY's "
         "sanitize_key/sanitize_html_class/wp_validate_redirect entries are removed, "
         "this row disappears entirely (falls to 'unclassified'), which is the "
         "PLANTED-BREAK case this assertion exists to catch."),
    ]

    failures = []
    for key, want, why in expected:
        got = by_key.get(key)
        if got is None:
            failures.append(f"{key}: NO rows extracted — expected {want!r}. {why}")
        elif want not in got:
            failures.append(f"{key}: got {sorted(got)}, expected to include {want!r}. {why}")

    # Negative assertion: the fragment must NOT also surface as a whole-value
    # category. Without this the test would pass on an implementation that
    # emitted BOTH verdicts, and the aggregator takes any content verdict over
    # a non-content one — so link-href would win and the veto would be lost.
    phone_cats = by_key.get("qaPhoneNumber", set())
    if phone_cats - {"value-fragment"}:
        failures.append(
            f"qaPhoneNumber ALSO produced whole-value verdict(s) "
            f"{sorted(phone_cats - {'value-fragment'})}; any content verdict beats "
            f"the veto in fingerprint_content_roles.py, so the fragment rule is inert."
        )

    # Paired negative assertion for Shape E: the technical-attribute exemption
    # must be NARROW. qaFieldName is a fragment that lands in `name=`, so it is
    # exempt; it must NOT also acquire a whole-value content verdict, or the
    # exemption has leaked past NOT-content into the categories the fragment rule
    # exists to suppress.
    field_cats = by_key.get("qaFieldName", set())
    if field_cats - {"NOT-content"}:
        failures.append(
            f"qaFieldName ALSO produced {sorted(field_cats - {'NOT-content'})}; the "
            f"NOT-content exemption must not admit a content category — that would "
            f"reopen the exact hole the fragment rule was written to close."
        )

    # Cross-contamination guard: qaOtherAttr exists only to be the wrong answer
    # for Shape D. If it picked up the aria-label verdict, provenance leaked.
    if "a11y-metadata" in by_key.get("qaOtherAttr", set()):
        failures.append(
            "qaOtherAttr was credited with the aria-label verdict that belongs to "
            "qaNavLabel — inherited provenance clobbered a direct binding."
        )

    # NEGATIVE CONTROL for the 2026-08-06 token-normaliser addition (Shape G).
    # qaDualUse reaches BOTH sanitize_html_class() (NOT-content) and esc_html()
    # (visible-text) at two different usage sites in the fixture. This is the
    # guard the task brief demanded: adding sanitize_key/sanitize_html_class/
    # wp_validate_redirect to D1 must only ever ADD evidence, never let a
    # NOT-content verdict silently outrank a genuine content verdict for the
    # same attribute.
    #
    # This detector stage produces raw PER-USAGE-SITE facts only — the actual
    # "content wins" decision is made one stage downstream, in
    # fingerprint_content_roles.py's `content_cats = [c for c in cats if c not
    # in NON_CONTENT_CATEGORIES]` (line ~365) followed by `min(content_cats,
    # key=_category_rank)` (line ~382). So the real proof imports and runs
    # THAT logic against this fixture's actual raw output, rather than
    # re-asserting an assumption about it here.
    dual_cats = by_key.get("qaDualUse", set())
    if not {"NOT-content", "visible-text"} <= dual_cats:
        failures.append(
            f"qaDualUse: got {sorted(dual_cats)}, expected raw facts to include "
            f"BOTH 'NOT-content' (the sanitize_html_class site) and 'visible-text' "
            f"(the esc_html site) — if either is missing this fixture no longer "
            f"exercises the dual-reach shape the negative control depends on."
        )
    else:
        try:
            sys.path.insert(0, str(here))
            from fingerprint_content_roles import NON_CONTENT_CATEGORIES, _category_rank  # noqa: E402
        except ImportError as exc:
            failures.append(f"qaDualUse: could not import the real aggregator to "
                             f"verify the win — {exc}")
        else:
            survivors = [c for c in dual_cats if c not in NON_CONTENT_CATEGORIES]
            if not survivors:
                failures.append(
                    "qaDualUse: fingerprint_content_roles.NON_CONTENT_CATEGORIES "
                    "filtered out EVERY category, including 'visible-text' — the "
                    "content verdict would be lost, not just outranked."
                )
            else:
                winner = min(survivors, key=_category_rank)
                if winner != "visible-text":
                    failures.append(
                        f"qaDualUse: the real aggregator's tie-break picked "
                        f"{winner!r}, not 'visible-text' — the token-sanitiser "
                        f"addition would let a NOT-content verdict beat real "
                        f"visible content for the same attribute."
                    )

    # 4 non-`expected`-list checks: phone-fragment negative, field-name-fragment
    # negative, qaOtherAttr cross-contamination guard, qaDualUse negative control.
    total_checks = len(expected) + 4
    if failures:
        print(f"SELF-TEST FAILED ({len(failures)} of {total_checks} checks)")
        for f in failures:
            print(f"  - {f}")
        return 1

    print(f"SELF-TEST PASSED — {len(rows)} rows from the fixture; "
          f"{total_checks} checks green.")
    return 0


# Categories that a FRAGMENT verdict does NOT suppress.
#
# Fragmentation's rationale (see resolve_final_category) is a statement about
# CONTENT roles only: "every content-bearing role is a whole-value contract, so a
# fragment can never satisfy one". `NOT-content` makes no whole-value claim -- it
# says the value is machine-facing wherever it lands -- so concatenation is simply
# irrelevant to it, and suppressing it discards real evidence.
#
# DELIBERATELY NARROW: `STYLING-exclude` is also non-content but is NOT listed,
# because zero fragment rows currently resolve to it (measured 2026-08-06: of 33
# fragment rows, 31 -> NOT-content, 1 -> visible-text, 1 -> link-href). Add it when
# a real row needs it, with the measurement, rather than pre-emptively widening a
# rule whose whole value is that it is narrow and right.
FRAGMENT_EXEMPT_CATEGORIES = frozenset({"NOT-content"})


def resolve_final_category(row: dict, func: str) -> str:
    """Resolve one D1 row's `final_category`, applying the fragment rule correctly.

    A value that only ever reached the escaping call as a CONCATENATED PIECE of a
    larger string is not that string, so it cannot satisfy a whole-value content
    contract -- `esc_url` on `'https://wa.me/' . $clean_phone` reads as link-href
    for all three of its pieces, which is the bug the fragment rule exists to stop.

    THE FIX (2026-08-06): fragmentation now suppresses CONTENT categories ONLY.
    Previously `fragment` short-circuited BEFORE the func dispatch, so the explicit
    `NOT-content` rule for `name=`/`id=`/`for=` HTML attributes (classify_esc_attr)
    could never run on a concatenated value. Live consequence, measured: the seven
    blocks sgs/form-field-{date,email,number,phone,select,text,textarea} delegate
    their whole render to includes/forms/field-render-helpers.php, whose submission
    key is built by concatenation (`'sgs-field-' . $field_slug`) and emitted as
    `name=""`. Their ONLY D1 row was therefore stamped `value-fragment`, so
    fragmentation was "D1's whole story" and fingerprint_content_roles.py filed them
    as content GAPS. The other seven form-field blocks read `fieldName` directly in
    their own render.php, produced a non-fragment row, earned a NOT-content veto and
    were already seeded `technical`. Identical attribute, identical meaning, opposite
    classification -- decided purely by whether the block inlines or delegates.

    The two rows this must NOT change are real rows, not fixtures, and are the
    built-in negative control (both resolve to CONTENT categories, so both stay
    `value-fragment`): sgs/whatsapp-cta.phoneNumber (`esc_url` -> link-href, the
    grounding case for the whole rule, and the row Task A5's `link-content` work
    depends on) and sgs/counter.prefix (`esc_html` -> visible-text).
    """
    if func in FUNC_CATEGORY:
        category = FUNC_CATEGORY[func]
    elif func in ("esc_attr", "esc_attr_e", "esc_attr__"):
        category = classify_esc_attr(row)
    elif func in FUNC_WP_KSES_LIKE:
        category = classify_wp_kses(row)
    else:
        category = "unclassified"

    if row.get("fragment") and category not in FRAGMENT_EXEMPT_CATEGORIES:
        # Reported as its own category rather than dropped: a dropped row is
        # indistinguishable from an attribute no detector ever reached.
        return "value-fragment"
    return category


def main() -> None:
    if "--self-test" in sys.argv[1:]:
        raise SystemExit(self_test())
    path = sys.argv[1] if len(sys.argv) > 1 else None
    lines = open(path, encoding="utf-8") if path else sys.stdin
    for line in lines:
        line = line.strip()
        if not line:
            continue
        row = json.loads(line)
        row["final_category"] = resolve_final_category(row, row["func"].lower())
        print(json.dumps(row))


if __name__ == "__main__":
    main()
