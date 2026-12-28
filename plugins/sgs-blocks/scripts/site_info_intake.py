"""
site_info_intake.py: the confirmed Site Info proposal from intake as provision-site-info-from-draft.py entries.

Intake (scripts/computed-route/lib/intake-siteinfo.mjs) writes `siteInfo.rows[]` ({ rowId, key, value, normalised })
into intake.json, and Bean's review marks sit in `review[]` ({ rowId, rowType: 'site-info', mark }). A row reaches
the handover only through its mark:
  - `accept`          the row's value (an email in its normalised form; a day's hours as the draft spells its times,
                      "9.30–17.30", and in the normalised form, "09:30–17:30", only when the draft gives no spelling,
                      as intake's handoverFor() does);
  - `edit:<value>`    the edited value replaces the row's;
  - `drop`            not applied;
  - missing or empty  refused: an unreviewed row is never written;
  - anything else     refused as an unknown mark.
Intake names hours `hours.<day>` (it renames sync-business-info.py's `opening_hours.<day>` on the way in); Site
Info stores them as `opening_hours.<mon..sun>` (Sgs_Site_Info::build_sanitisers), so the name is mapped back here.

Two intake keys name WordPress options rather than Site Info keys (the draft's <title> tags give them):
`site_title` becomes the wp-option entry `blogname`, and `tagline` becomes two entries, Site Info `tagline` and
the wp-option `blogdescription`. Every entry carries its `owner` (`site-info` or `wp-option`).

Facts Bean gives outside the draft arrive as `--set key=value` entries (ref `--set`).
"""
from __future__ import annotations

import json
from pathlib import Path

SITE_INFO_DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
DAY_NAMES = {name: name[:3] for name in ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")}
DAY_NAMES.update({d: d for d in SITE_INFO_DAYS})


def site_info_key(intake_key: str) -> str:
    """Intake's key as the Site Info key: `hours.monday` -> `opening_hours.mon`. Only an exact day name maps; a range
    or anything else (`hours.mon-fri`) is returned unchanged, so the script's key check refuses it."""
    if intake_key.startswith("hours."):
        day = intake_key.split(".", 1)[1].strip().lower()
        if day in DAY_NAMES:
            return f"opening_hours.{DAY_NAMES[day]}"
    return intake_key


def entries_for(intake_key: str, value: str, ref: str, source: str) -> list[dict]:
    """The handover entries a confirmed intake value yields: usually one Site Info entry, see the module docstring."""
    if intake_key == "site_title":
        return [{"owner": "wp-option", "key": "blogname", "address": value, "ref": ref, "source": source}]
    entries = [{"owner": "site-info", "key": site_info_key(intake_key), "address": value, "ref": ref, "source": source}]
    if intake_key == "tagline":
        entries.append({"owner": "wp-option", "key": "blogdescription", "address": value, "ref": ref, "source": source})
    return entries


def _value_for(row: dict, mark: str) -> tuple[str | None, str]:
    """The value a mark confirms, or None and the reason the row is not applied."""
    if mark == "drop":
        return None, "dropped in review"
    if mark.startswith("edit:"):
        edited = mark[len("edit:"):].strip()
        return (edited, "") if edited else (None, "edit mark holds no value")
    if mark != "accept":
        return None, f"unknown review mark {mark!r}"
    if row.get("valid") is False:
        return None, f"intake refused it: {row.get('reason') or 'failed shape validation'}"
    value = row.get("normalised") if row.get("key") == "email" else row.get("value")
    if str(row.get("key")).startswith("hours.") and not (isinstance(value, str) and value.strip()):
        value = row.get("normalised")
    if not isinstance(value, str) or not value.strip():
        return None, "row holds no text value"
    return _on_its_lines(row, value), ""


def _on_its_lines(row: dict, value: str) -> str:
    """An address the draft draws on several lines, as those lines (Site Info stores a break as `<br>`); any other value as it is.

    Only where the row's `lines` are the value itself joined with commas. A line keeps the comma the draft ends it with."""
    lines = row.get("lines")
    if row.get("key") != "address" or not isinstance(lines, list) or len(lines) < 2 or not all(isinstance(line, str) and line.strip() for line in lines):
        return value
    lines = [line.strip() for line in lines]
    return "<br>".join(lines) if ", ".join(line.rstrip(",") for line in lines) == value.strip() else value


def _spelling(row: dict) -> str | None:
    """The draft's own spelling of an hours row's times, or None when the row only holds the normalised form."""
    value = row.get("value")
    if isinstance(value, str) and value.strip() and value != row.get("normalised"):
        return value
    return None


def read_intake(path: Path) -> tuple[list[dict], list[dict]]:
    """(entries, refused): handover entries for the marked rows, and every row not applied with its reason."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    site_info = data.get("siteInfo") if isinstance(data, dict) else None
    if not isinstance(site_info, dict) or not isinstance(site_info.get("rows"), list):
        raise ValueError(f"{path} holds no siteInfo.rows list")
    marks: dict = {}
    for r in data.get("review", []):
        if isinstance(r, dict) and r.get("rowType") == "site-info":
            if r.get("rowId") in marks:
                raise ValueError(f"{path} marks {r.get('rowId')} twice in review[]: one row, one mark")
            marks[r.get("rowId")] = r.get("mark")
    entries: list[dict] = []
    refused: list[dict] = []
    for row in site_info["rows"]:
        if not isinstance(row, dict) or not isinstance(row.get("key"), str):
            continue
        row_id = str(row.get("rowId", ""))
        key = "blogname" if row["key"] == "site_title" else site_info_key(row["key"])
        if row_id not in marks:
            refused.append({"rowId": row_id, "key": key, "reason": "no review entry"})
            continue
        mark = marks[row_id]
        if not isinstance(mark, str) or not mark.strip():
            refused.append({"rowId": row_id, "key": key, "reason": "not marked in review"})
            continue
        value, reason = _value_for(row, mark.strip())
        if value is None:
            refused.append({"rowId": row_id, "key": key, "reason": reason})
            continue
        if mark.strip() == "accept" and str(row["key"]).startswith("hours.") and _spelling(row) is None:
            # Two rows for one day (`hours.monday` and `hours.mon`) that read the same hours: the draft's spelling wins over the
            # normalised form, so a run that reads the hours twice writes one value.
            same = [s for r in site_info["rows"] if isinstance(r, dict) and r is not row and site_info_key(str(r.get("key"))) == key
                    and r.get("normalised") == row.get("normalised") for s in [_spelling(r)] if s]
            value = same[0] if same else value
        entries += entries_for(row["key"], value, row_id, str(path))
    return entries, refused


def parse_sets(items: list[str]) -> list[dict]:
    """`--set key=value` arguments as handover entries; a malformed item raises ValueError."""
    entries: list[dict] = []
    for item in items:
        key, sep, value = item.partition("=")
        if not sep or not key.strip() or not value.strip():
            raise ValueError(f"--set needs key=value, got {item!r}")
        entries.append({"owner": "site-info", "key": key.strip(), "address": value.strip(), "ref": "--set", "source": "--set"})
    return entries


def format_refused(refused: list[dict]) -> str:
    """One line per intake row that is not applied."""
    return "\n".join(f"  {r['rowId']} ({r['key']}): {r['reason']}" for r in refused)
