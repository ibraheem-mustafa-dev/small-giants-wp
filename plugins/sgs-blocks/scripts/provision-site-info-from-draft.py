#!/usr/bin/env python3
"""
provision-site-info-from-draft.py: fill a client site's Site Info from the clone pipeline's handover report.

Site Info is the site's stored business details (WordPress option `sgs_site_info`, class
SGS\\Blocks\\Sgs_Site_Info). The clone pipeline (scripts/computed-route/fill.mjs) writes a
`handover.json` per surface; entries with owner `site-info` name a Site Info key and the
address the draft shows (a social link, a tel: link, a mailto: link). This script proposes
those addresses as the site's Site Info values and, with --apply, writes them.

Entries with owner `wp-option` and key `blogname` (site title), `blogdescription` (tagline) or `timezone_string` (from --handoff) are the
WordPress options of those names; no other option is ever read or written. The draft's <title> tags give
both, and intake's `site_title` and `tagline` rows arrive the same way (the tagline also fills Site Info's
`tagline`).

Handover entries read (extra fields are tolerated):
  { owner: "site-info", kind: "link", key: "socials.instagram", address: "https://...", ref: "..." }
  { owner: "wp-option", kind: "text", key: "blogname", address: "Acme Bakery", ref: "..." }
  and the pipeline's evidence shape:
  { owner: "site-info", node: "...", evidence: { key: "...", draft: "https://...", ref: "..." } }
The file is a JSON list, or an object holding the list under `handover` or `entries`.

Rules (the dry run prints every decision):
  - a Site Info key that is already non-empty on the site is NEVER overwritten, except a value still exactly as this
    script wrote it (option sgs_site_info_from_draft), and an address holding the draft's lines joined by commas or without their line-end commas;
  - a WordPress option differs on purpose (a fresh install already has a blogname): a confirmed value that
    differs from the current option is WRITE (the dry run shows current and proposed; running --apply is the
    confirmation) and one equal to the current option is SKIP (already set);
  - a placeholder address is skipped with its reason (example.com/.org/.net hosts, path
    segments such as yourpage or username, "#", empty, a bare social host, a scheme other
    than http(s) for a social link, tel: for a phone, mailto: for an email);
  - two entries for one key (or option) with different addresses are both skipped (conflicting addresses), and an
    --apply run writes the rest, names the key and its values and exits 1; two postal addresses with the same postcode
    and street line, one only adding or leaving out a place part (a town, district or country), are one address and
    the fuller is written (same_address);
  - a WordPress option value is validated as text: no control characters, not empty, at most 300 characters,
    no URL, mail or script scheme.

A second input is the confirmed Site Info proposal from intake (FR-48-59): --intake <intake.json> reads
siteInfo.rows[] with Bean's review marks (accept, edit:<value>, drop; an unmarked row is refused and listed),
see site_info_intake.py. Facts Bean gives outside the draft arrive as --set key=value.

Usage:
  python plugins/sgs-blocks/scripts/provision-site-info-from-draft.py --site eye-care-test \\
      --handover sites/eye-care-ward-end/build/qa/header/handover.json            # dry run
  python plugins/sgs-blocks/scripts/provision-site-info-from-draft.py --site eye-care-test \\
      --handover <path> [--handover <path> ...] --apply
  python plugins/sgs-blocks/scripts/provision-site-info-from-draft.py --site indus-test \
      --intake sites/indus-foods/build/intake/intake.json --set maps_url=https://maps.app.goo.gl/...  # dry run

--site also takes a local mirror or scratch copy named in scripts/computed-route/calibration-targets.json (or its local file),
for example --site local-mediatest-acme: its wp-cli runs through WSL in the docroot its pluginDir sits in, and a target marked
protected is refused.

--apply first backs the whole option up to .claude/backups/<today>/<site>/sgs_site_info.json
(md5 printed), writes each proposed key through Sgs_Site_Info::set() under `wp --user=Claude`
(values travel base64-encoded on stdin-fed PHP's argument list, never interpolated into PHP),
then reads the option back and fails loudly when a read-back differs. WordPress option rows are backed up
(their current values) to .claude/backups/<today>/<site>/wp_options.json (md5 printed), written with
sanitize_option() + update_option(), and read back the same way; Site Info is untouched when there are none.
"""
from __future__ import annotations

import argparse
import base64
import datetime
import hashlib
import html
import importlib.util
import json
import re
import shlex
import subprocess
import sys
import zoneinfo
from pathlib import Path
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parent))
import site_info_intake  # noqa: E402  (beside this script)
from business_info.vocabulary import POSTCODE_RE  # noqa: E402

SCRIPTS = Path(__file__).resolve().parent
REPO_ROOT = SCRIPTS.parents[2]
DEFAULT_BACKUP_ROOT = REPO_ROOT / ".claude" / "backups"
WP_USER = "Claude"
CONFLICT = "conflicting addresses"
SAME_ADDRESS = "a shorter spelling of"
# The words a UK postal address shortens, shared with intake (scripts/computed-route/lib/intake-siteinfo-shape.mjs::placeOf).
ADDRESS_ABBREVIATIONS = json.loads((REPO_ROOT / "scripts" / "computed-route" / "data" / "address-abbreviations.json").read_text(encoding="utf-8"))

# Sgs_Site_Info_Binding::EDITOR_KEYS (the contact and social keys a draft can show), plus the text and link keys
# intake proposes or Bean confirms (Sgs_Site_Info::build_sanitisers): copyright, tagline, per-day hours and maps_url.
OPENING_HOURS_KEYS = tuple(f"opening_hours.{d}" for d in ("mon", "tue", "wed", "thu", "fri", "sat", "sun"))
TEXT_KEYS = ("copyright", "tagline", *OPENING_HOURS_KEYS)
LINK_KEYS = ("maps_url",)
ALLOWED_KEYS = (
    "phone", "email", "address",
    "socials.whatsapp", "socials.facebook", "socials.instagram", "socials.twitter",
    "socials.linkedin", "socials.youtube", "socials.tiktok", "socials.google",
    *TEXT_KEYS, *LINK_KEYS,
)
# The WordPress options this script may read or write (owner `wp-option`): the site title and tagline.
WP_OPTION_KEYS = ("blogname", "blogdescription", "timezone_string")
# An IANA zone name as a handoff spells it (Europe/London); WordPress's sanitize_option() checks it against its own list.
TIMEZONE = re.compile(r"\b((?:Africa|America|Antarctica|Asia|Atlantic|Australia|Europe|Indian|Pacific)/[A-Za-z_]+(?:/[A-Za-z_]+)?)\b")
SITE_INFO_OWNER = "site-info"
WP_OPTION_OWNER = "wp-option"
MAX_URL = 2000
MAX_TEXT = 300
PLACEHOLDER_HOSTS = ("example.com", "example.org", "example.net")
PLACEHOLDER_SEGMENT = re.compile(r"^(your-?[a-z0-9-]*|username|handle|user-?name|page-?name|business-?name|company-?name)$")
SCHEME = re.compile(r"^([a-z][a-z0-9+.\-]*):", re.I)
DANGEROUS_SCHEMES = ("javascript", "data", "vbscript", "file", "http", "https", "mailto", "tel", "ftp", "blob")
CONTROL = re.compile(r"[\x00-\x1F\x7F]")


class ApplyError(RuntimeError):
    """A write or read-back did not match: the run stops loudly."""


# --------------------------------------------------------------------------------------
# Pure functions
# --------------------------------------------------------------------------------------

def _strip_scheme(value: str, scheme: str) -> str:
    return re.sub(rf"^{scheme}:", "", value.strip(), flags=re.I).strip()


def stored_value(key: str, address: str) -> str:
    """The value Site Info should hold for a draft address (tel:/mailto: wrappers removed)."""
    value = address.strip()
    if key == "phone":
        return _strip_scheme(value, "tel")
    if key == "email":
        return _strip_scheme(value, "mailto").split("?", 1)[0].strip()
    return value


def _address_part(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[.']", "", text.lower())).strip()


def address_parts(address: str) -> tuple[str, str, frozenset[str]] | None:
    """A postal address as (postcode, street line, place parts), or None when it holds no postcode or no street line.

    The street line is the first comma part with the postcode taken out, its shortened words written out as intake does
    (never the first word, which is the number or the name; a compass letter only as the last word). The place parts are
    the other comma parts (a town, district or country), compared as lower-case words."""
    text = re.sub(r",?\s*<br\s*/?>\s*", ", ", address, flags=re.I)  # a line break separates parts as a comma does
    text = re.sub(r"\s+", " ", text.replace("–", "-").replace("—", "-")).strip()
    match = POSTCODE_RE.search(text)
    if not match:
        return None
    parts = [_address_part(p) for p in (text[: match.start()] + "," + text[match.end():]).split(",")]
    parts = [re.sub(r"\s*-\s*", "-", p) for p in parts if p]
    if not parts:
        return None
    words = parts[0].split(" ")
    last = len(words) - 1
    street = " ".join(w if not i else ADDRESS_ABBREVIATIONS["words"].get(w) or (ADDRESS_ABBREVIATIONS["last"].get(w) if i == last else None) or w
                      for i, w in enumerate(words))
    return re.sub(r"\s", "", match.group(0)).upper(), street, frozenset(parts[1:])


def same_address(fuller: str, other: str) -> bool:
    """True when `other` is `fuller` with place parts left out: the same postcode and street line, and every place part
    of `other` also in `fuller`. Another street, house number or postcode, or a place part only `other` names, is not."""
    a, b = address_parts(fuller), address_parts(other)
    return bool(a and b) and a[0] == b[0] and a[1] == b[1] and b[2] <= a[2]


def merge_same_addresses(valid: dict[str, list]) -> tuple[dict[str, list], dict[str, str]]:
    """The address values left once each one that is another with place parts left out is folded into that fuller one,
    plus {folded value: the fuller value it went into}. Fullest first: most place parts, then longest."""
    def size(value: str) -> tuple[int, int]:
        parts = address_parts(value)
        return (len(parts[2]) if parts else -1, len(value))
    kept: dict[str, list] = {}
    folded: dict[str, str] = {}
    for value in sorted(valid, key=size, reverse=True):
        into = next((k for k in kept if same_address(k, value)), None)
        if into is None:
            kept[value] = list(valid[value])
        else:
            folded[value] = into
    return kept, folded


def _scheme(value: str) -> str:
    match = SCHEME.match(value.strip())
    return match.group(1).lower() if match else ""


def _social_problem(key: str, value: str) -> str | None:
    scheme = _scheme(value)
    if scheme not in ("http", "https"):
        return f"scheme {scheme or 'missing'} is not a web address"
    parts = urlsplit(value)
    host = (parts.hostname or "").lower()
    if not host:
        return "no host"
    for placeholder in PLACEHOLDER_HOSTS:
        if host == placeholder or host.endswith("." + placeholder):
            return f"placeholder host {placeholder}"
    segments = [s for s in parts.path.split("/") if s]
    if not segments:
        return "no profile path (bare host)"
    for segment in segments:
        cleaned = segment.lstrip("@").lower().replace("_", "-")
        if PLACEHOLDER_SEGMENT.match(cleaned):
            return f"placeholder path segment {segment}"
    if key == "socials.whatsapp" and host in ("wa.me", "www.wa.me") and not re.fullmatch(r"\+?[0-9]{6,}", segments[0]):
        return "whatsapp number is not digits"
    return None


def _link_problem(value: str) -> str | None:
    """A place link (maps_url): a web address on a real host that names a place by its path (maps.app.goo.gl/<id>,
    google.com/maps/dir/...) or its query (maps.google.com/?q=<address>); a bare host names no place."""
    if _scheme(value) not in ("http", "https"):
        return f"scheme {_scheme(value) or 'missing'} is not a web address"
    parts = urlsplit(value)
    host = (parts.hostname or "").lower()
    if not host:
        return "no host"
    for placeholder in PLACEHOLDER_HOSTS:
        if host == placeholder or host.endswith("." + placeholder):
            return f"placeholder host {placeholder}"
    if not [s for s in parts.path.split("/") if s] and not parts.query:
        return "no place (bare host, no path or query)"
    return None


def _phone_problem(value: str) -> str | None:
    scheme = _scheme(value)
    if scheme and scheme != "tel":
        return f"scheme {scheme} not allowed for a phone"
    number = stored_value("phone", value)
    if not number or not re.fullmatch(r"\+?[0-9()\s.\-]+", number):
        return "phone is not a number"
    digits = re.sub(r"\D", "", number)
    if not 7 <= len(digits) <= 15:
        return "phone digit count out of range"
    if len(set(digits)) == 1 or digits in ("1234567", "12345678", "123456789", "1234567890"):
        return "placeholder phone number"
    return None


def _email_problem(value: str) -> str | None:
    scheme = _scheme(value)
    if scheme and scheme != "mailto":
        return f"scheme {scheme} not allowed for an email"
    address = stored_value("email", value)
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", address):
        return "email is not an address"
    local, host = address.rsplit("@", 1)
    host = host.lower()
    for placeholder in PLACEHOLDER_HOSTS:
        if host == placeholder or host.endswith("." + placeholder):
            return f"placeholder host {placeholder}"
    if PLACEHOLDER_SEGMENT.match(local.lower()):
        return f"placeholder email name {local}"
    return None


def address_problem(key: str, address: str) -> str | None:
    """Why a draft address must not be written for this key, or None when it is acceptable."""
    if key not in ALLOWED_KEYS:
        return "not a Site Info key this script fills"
    raw = address if isinstance(address, str) else ""
    if CONTROL.search(raw):
        return "control characters (CR/LF) in address"
    value = raw.strip()
    if value in ("", "#"):
        return "empty address"
    if len(value) > (MAX_TEXT if key in ("phone", "email", "address", *TEXT_KEYS) else MAX_URL):
        return "address too long"
    if key == "phone":
        return _phone_problem(value)
    if key == "email":
        return _email_problem(value)
    if key == "address" or key in TEXT_KEYS:
        scheme = _scheme(value)
        if scheme in DANGEROUS_SCHEMES:
            return f"scheme {scheme} is not {'a postal address' if key == 'address' else 'text'}"
        return None
    if key in LINK_KEYS:
        return _link_problem(value)
    return _social_problem(key, value)


def wp_option_problem(key: str, value: str) -> str | None:
    """Why a value must not be written to this WordPress option, or None when it is acceptable (validated as text)."""
    if key not in WP_OPTION_KEYS:
        return "not a WordPress option this script fills"
    if key == "timezone_string" and not (isinstance(value, str) and TIMEZONE.fullmatch(value.strip())):
        return "not an IANA zone name"
    raw = value if isinstance(value, str) else ""
    if CONTROL.search(raw):
        return "control characters (CR/LF) in value"
    text = raw.strip()
    if not text:
        return "empty value"
    if len(text) > MAX_TEXT:
        return "value too long"
    scheme = _scheme(text)
    if scheme in DANGEROUS_SCHEMES:
        return f"scheme {scheme} is not text"
    return None


def handoff_timezone(handoff: Path) -> str | None:
    """The one time zone a client handoff states, or None (the site's zone is then left alone; no default is guessed).

    A structured `timezone` key at the top of surfaces.json wins; otherwise the zone the handoff's README and surfaces.json
    name in their text, when they name exactly one."""
    surfaces = Path(handoff) / "surfaces.json"
    if surfaces.is_file():
        try:
            data = json.loads(surfaces.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            data = None
        stated = data.get("timezone") if isinstance(data, dict) else None
        if isinstance(stated, str) and TIMEZONE.fullmatch(stated.strip()):
            return stated.strip()
    zones = set()
    for name in ("README.md", "surfaces.json"):
        file = Path(handoff) / name
        if file.is_file():
            zones.update(TIMEZONE.findall(file.read_text(encoding="utf-8", errors="replace")))
    # Prose can hold a slash pair that is no zone ("Indian/South Asian"): only names the time zone database knows count, and
    # with no database on this machine only the structured key does.
    known = zoneinfo.available_timezones()
    zones = {z for z in zones if z in known}
    return zones.pop() if len(zones) == 1 else None


def owner_of(entry: dict) -> str:
    """The owner of a handover entry: wp-option for a WordPress option, otherwise site-info."""
    return WP_OPTION_OWNER if entry.get("owner") == WP_OPTION_OWNER else SITE_INFO_OWNER


def read_entries(paths: list[Path]) -> tuple[list[dict], int]:
    """Handover entries owned by site-info or wp-option that carry a key and an address, plus how many were ignored."""
    kept: list[dict] = []
    ignored = 0
    for path in paths:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
        if isinstance(data, dict):
            data = data.get("handover", data.get("entries", []))
        for item in data if isinstance(data, list) else []:
            if not isinstance(item, dict) or item.get("owner") not in (SITE_INFO_OWNER, WP_OPTION_OWNER):
                ignored += 1
                continue
            evidence = item.get("evidence") if isinstance(item.get("evidence"), dict) else {}
            key = item.get("key") or evidence.get("key")
            address = item.get("address") if "address" in item else evidence.get("draft")
            if not isinstance(key, str) or not key or not isinstance(address, str):
                ignored += 1
                continue
            ref = item.get("ref") or evidence.get("ref") or item.get("node") or ""
            kept.append({"owner": item["owner"], "key": key, "address": address, "ref": str(ref), "source": str(path)})
    return kept, ignored


def _lost_in_writing(have: str, address: str) -> bool:
    """True when the site holds the draft's lines joined with commas, or on their lines without their line-end commas: the
    same address, to be written again as the draft draws it."""
    if "<br>" not in address or have.strip() == address.strip():
        return False
    lines = [line.strip().rstrip(",") for line in address.strip().split("<br>")]
    return have.strip() in (", ".join(lines), "<br>".join(lines))


def plan(entries: list[dict], current: dict, wp_current: dict | None = None, wrote: dict | None = None,
         refresh: bool = False) -> list[dict]:
    """One row per distinct (owner, key, address): owner, key, current, address, value, action, reason, refs.

    `current` holds the Site Info values, `wp_current` the WordPress options' values, `wrote` what earlier runs wrote
    (RECORD_OPTION, a WordPress option's key prefixed `option:`): a value nobody has changed since follows the draft.
    With `refresh` (a later run on a site already set up) a WordPress option changed on the site is kept."""
    rows: list[dict] = []
    wp_current = wp_current or {}
    wrote = wrote or {}
    groups = list(dict.fromkeys((owner_of(e), e["key"]) for e in entries))
    for owner, key in groups:
        is_option = owner == WP_OPTION_OWNER
        have = str((wp_current if is_option else current).get(key, "") or "")
        distinct: dict[str, list[str]] = {}
        for e in entries:
            if owner_of(e) == owner and e["key"] == key:
                distinct.setdefault(e["address"].strip(), []).append(e["ref"])

        def row(address: str, refs: list[str], action: str, reason: str = "", value: str = "") -> dict:
            return {"owner": owner, "key": key, "current": have, "address": address, "value": value,
                    "action": action, "reason": reason, "refs": refs}

        ours = bool(have.strip()) and wrote.get(f"option:{key}" if is_option else key) == have
        if have.strip() and not is_option and not ours and not (key == "address" and any(_lost_in_writing(have, a) for a in distinct)):
            rows += [row(a, r, "SKIP", "already set") for a, r in distinct.items()]
            continue
        valid: dict[str, list[tuple[str, list[str]]]] = {}
        for address, refs in distinct.items():
            problem = wp_option_problem(key, address) if is_option else address_problem(key, address)
            if problem:
                rows.append(row(address, refs, "SKIP", problem))
            else:
                value = address.strip() if is_option else stored_value(key, address)
                valid.setdefault(value, []).append((address, refs))
        if key == "address" and len(valid) > 1:
            whole = valid
            valid, folded = merge_same_addresses(whole)
            for value, into in folded.items():
                rows += [row(a, r, "SKIP", f"{SAME_ADDRESS} {into}, which is written", into) for a, r in whole[value]]
        if len(valid) > 1:
            for value, group in valid.items():
                rows += [row(a, r, "SKIP", CONFLICT, value) for a, r in group]
        elif valid:
            value, group = next(iter(valid.items()))
            refs = [ref for _, rs in group for ref in rs]
            # sanitize_option() stores the site title and tagline HTML-escaped (Mama's -> Mama&#039;s).
            if value == (html.unescape(have.strip()) if is_option else have):
                rows.append(row(group[0][0], refs, "SKIP", "already set", value))
            elif is_option and refresh and have.strip() and not ours:
                rows.append(row(group[0][0], refs, "SKIP", "changed on the site", value))
            else:
                rows.append(row(group[0][0], refs, "WRITE", "", value))
    return rows


def conflict_problem(rows: list[dict]) -> str:
    """What to settle when a key was left empty because its confirmed values differ, or an empty string."""
    keys: dict[str, list[str]] = {}
    for r in rows:
        if r["reason"] == CONFLICT:
            keys.setdefault(_label(r), []).append(f"{r['address']!r} ({', '.join(r['refs'])})")
    return "\n".join(f"{key} is not written, its confirmed values differ: {'; '.join(values)}. Mark all but one `drop` in the review." for key, values in keys.items())


def _clip(text: str, width: int = 48) -> str:
    text = text.replace("\n", " ")
    return text if len(text) <= width else text[: width - 1] + "…"


def _label(row: dict) -> str:
    """The key as the table shows it: a WordPress option is prefixed `option:` to tell it from Site Info."""
    return f"option:{row['key']}" if row.get("owner") == WP_OPTION_OWNER else row["key"]


def format_table(rows: list[dict]) -> str:
    """key | current value | proposed address | WRITE or SKIP (reason); a WordPress option's key reads `option:<name>`."""
    header = ("key", "current value", "proposed address", "result")
    body = [(_label(r), _clip(r["current"]) or "-", _clip(r["address"]) or "-",
             "WRITE" if r["action"] == "WRITE" else f"SKIP ({r['reason']})") for r in rows]
    widths = [max(len(line[i]) for line in [header, *body]) for i in range(4)]
    lines = [" | ".join(cell.ljust(widths[i]) for i, cell in enumerate(line)).rstrip() for line in [header, *body]]
    lines.insert(1, "-+-".join("-" * w for w in widths))
    return "\n".join(lines)


def flatten(option: dict, prefix: str = "") -> dict:
    """Nested option array to dotted keys, so 'socials' => ['instagram' => x] compares as socials.instagram."""
    out: dict = {}
    for name, value in option.items():
        dotted = f"{prefix}{name}"
        if isinstance(value, dict):
            out.update(flatten(value, dotted + "."))
        else:
            out[dotted] = value
    return out


def written_record(rows: list[dict], report: dict) -> dict:
    """What the site holds because of this script after a run: every value written, and every one already as confirmed."""
    record: dict[str, str] = {}
    for r in rows:
        if r["action"] == "SKIP" and r["reason"] == "already set" and r["value"]:
            record[_label(r)] = r["current"]
    record.update(report["written"])
    record.update({f"option:{k}": v for k, v in report["wp_written"].items()})
    return record


def serialise(option: dict) -> bytes:
    """The backup bytes: UTF-8, LF, two-space indent, no trailing newline."""
    return json.dumps(option, ensure_ascii=False, indent=2).encode("utf-8")


def _backup(path: Path, data: dict) -> tuple[str, str]:
    """Write `data` to `path` (UTF-8, LF), check it reads back identically and return (path, md5)."""
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = serialise(data)
    path.write_bytes(payload)
    digest = hashlib.md5(payload).hexdigest()
    if hashlib.md5(path.read_bytes()).hexdigest() != digest:
        raise ApplyError(f"backup {path} did not read back identically")
    return str(path), digest


def _apply_site_info(site, writes: dict, folder: Path) -> dict:
    """Back up the Site Info option, write `writes` through Sgs_Site_Info::set(), read back and compare."""
    before = site.read_option()
    backup, backup_md5 = _backup(folder / "sgs_site_info.json", before)
    before_values = site.read_values(list(writes))
    results = site.write_values(writes, {k: before_values.get(k, "") for k in writes})
    for key in writes:
        if not results.get(key, {}).get("ok"):
            raise ApplyError(f"Sgs_Site_Info::set refused {key}; backup is at {backup} (md5 {backup_md5})")

    after = site.read_option()
    finals = site.read_values(list(writes))
    for key in writes:
        if not str(finals.get(key, "")).strip():
            raise ApplyError(f"{key} reads back empty after set()")
        if finals[key] != results[key]["value"]:
            raise ApplyError(f"{key} read-back {finals[key]!r} differs from the value set() reported {results[key]['value']!r}")
    was, now = flatten(before), flatten(after)
    for key in set(was) | set(now):
        if key not in writes and was.get(key) != now.get(key):
            raise ApplyError(f"{key} changed during the write although it was not a proposed key")
    return {
        "written": finals, "backup": backup, "backup_md5": backup_md5,
        "new_md5": hashlib.md5(serialise(after)).hexdigest(),
        "sanitised": {k: finals[k] for k in writes if finals[k] != writes[k]},
    }


def _apply_wp_options(site, writes: dict, folder: Path) -> dict:
    """Back up the current values of the options being written, write them, read back and compare."""
    before = site.read_wp_options(list(writes))
    backup, backup_md5 = _backup(folder / "wp_options.json", before)
    results = site.write_wp_options(writes)
    for key in writes:
        if not results.get(key, {}).get("ok"):
            raise ApplyError(f"the option {key} was not written; backup is at {backup} (md5 {backup_md5})")
    finals = site.read_wp_options(list(writes))
    for key in writes:
        if not str(finals.get(key, "")).strip():
            raise ApplyError(f"option {key} reads back empty after the write")
        if finals[key] != results[key]["value"]:
            raise ApplyError(f"option {key} read-back {finals[key]!r} differs from the value written {results[key]['value']!r}")
    return {
        "wp_written": finals, "wp_backup": backup, "wp_backup_md5": backup_md5,
        "wp_sanitised": {k: finals[k] for k in writes if finals[k] != writes[k]},
    }


def apply_rows(site, name: str, rows: list[dict], backup_root: Path, today: str) -> dict:
    """Back up, write every WRITE row, read back, and raise ApplyError on any difference.

    Site Info rows and WordPress option rows are written separately; Site Info's path is skipped when there are none."""
    writes = {r["key"]: r["value"] for r in rows if r["action"] == "WRITE" and r.get("owner") != WP_OPTION_OWNER}
    wp_writes = {r["key"]: r["value"] for r in rows if r["action"] == "WRITE" and r.get("owner") == WP_OPTION_OWNER}
    report = {"written": {}, "backup": None, "backup_md5": None, "new_md5": None, "sanitised": {},
              "wp_written": {}, "wp_backup": None, "wp_backup_md5": None, "wp_sanitised": {}}
    folder = Path(backup_root) / today / name
    if writes:
        report.update(_apply_site_info(site, writes, folder))
    if wp_writes:
        report.update(_apply_wp_options(site, wp_writes, folder))
    return report


# --------------------------------------------------------------------------------------
# SSH layer (thin; tests replace the site with a fake)
# --------------------------------------------------------------------------------------

def load_targets() -> tuple[dict, list[str], str]:
    # TARGETS and the SSH settings live in deploy_common.py, beside build-deploy.py.
    sys.path.insert(0, str(SCRIPTS))
    import deploy_common
    return deploy_common.TARGETS, deploy_common.SSH_FALLBACK, deploy_common.SSH_USER_HOST


READ_OPTION_PHP = r"""
echo wp_json_encode( (object) (array) \SGS\Blocks\Sgs_Site_Info::all() );
"""

READ_VALUES_PHP = r"""
$keys = json_decode( base64_decode( (string) ( $args[0] ?? '' ), true ), true );
$out  = array();
foreach ( (array) $keys as $k ) {
	$v         = \SGS\Blocks\Sgs_Site_Info::get( (string) $k );
	$out[ $k ] = is_scalar( $v ) ? (string) $v : '';
}
echo wp_json_encode( (object) $out );
"""

WRITE_VALUES_PHP = r"""
$sent  = json_decode( base64_decode( (string) ( $args[0] ?? '' ), true ), true );
$out   = array();
foreach ( (array) ( $sent['values'] ?? array() ) as $k => $v ) {
	$k = (string) $k;
	if ( ! is_string( $v ) || ! in_array( $k, \SGS\Blocks\Sgs_Site_Info::known_keys(), true ) ) {
		$out[ $k ] = array( 'ok' => false, 'value' => '' );
		continue;
	}
	$existing = \SGS\Blocks\Sgs_Site_Info::get( $k );
	// A value is replaced only while the site still holds what the plan read.
	$replaces = (string) ( $sent['replaces'][ $k ] ?? '' );
	if ( is_scalar( $existing ) && '' !== trim( (string) $existing ) && (string) $existing !== $replaces ) {
		$out[ $k ] = array( 'ok' => false, 'value' => (string) $existing );
		continue;
	}
	$ok        = \SGS\Blocks\Sgs_Site_Info::set( $k, $v );
	$now       = \SGS\Blocks\Sgs_Site_Info::get( $k );
	$out[ $k ] = array( 'ok' => $ok, 'value' => is_scalar( $now ) ? (string) $now : '' );
}
echo wp_json_encode( (object) $out );
"""


READ_RECORD_PHP = r"""
echo wp_json_encode( (object) get_option( 'sgs_site_info_from_draft', array() ) );
"""

WRITE_RECORD_PHP = r"""
$items = json_decode( base64_decode( (string) ( $args[0] ?? '' ), true ), true );
$now   = array_merge( (array) get_option( 'sgs_site_info_from_draft', array() ), array_filter( (array) $items, 'is_string' ) );
update_option( 'sgs_site_info_from_draft', $now, false );
echo wp_json_encode( (object) $now );
"""


READ_WP_OPTIONS_PHP = r"""
$keys    = json_decode( base64_decode( (string) ( $args[0] ?? '' ), true ), true );
$allowed = array( 'blogname', 'blogdescription', 'timezone_string' );
$out     = array();
foreach ( (array) $keys as $k ) {
	$k = (string) $k;
	if ( ! in_array( $k, $allowed, true ) ) {
		$out[ $k ] = '';
		continue;
	}
	$v         = get_option( $k, '' );
	$out[ $k ] = is_scalar( $v ) ? (string) $v : '';
}
echo wp_json_encode( (object) $out );
"""

WRITE_WP_OPTIONS_PHP = r"""
$items   = json_decode( base64_decode( (string) ( $args[0] ?? '' ), true ), true );
$allowed = array( 'blogname', 'blogdescription', 'timezone_string' );
$out     = array();
foreach ( (array) $items as $k => $v ) {
	$k = (string) $k;
	if ( ! is_string( $v ) || ! in_array( $k, $allowed, true ) ) {
		$out[ $k ] = array( 'ok' => false, 'value' => '' );
		continue;
	}
	$clean     = sanitize_option( $k, $v );
	update_option( $k, $clean );
	$now       = get_option( $k, '' );
	$out[ $k ] = array( 'ok' => is_string( $now ) && $now === $clean, 'value' => is_scalar( $now ) ? (string) $now : '' );
}
echo wp_json_encode( (object) $out );
"""


# A local mirror or scratch copy (an entry of scripts/computed-route/calibration-targets.json, or of the gitignored
# calibration-targets.local.json beside it, whose `pluginDir` is a WSL path) is reached through WSL, never through the hosting
# account: its docroot is the folder `pluginDir` sits in, the same place lib/calibration-refs.mjs::wpCommand runs wp-cli.
WSL_PLUGIN_DIR = re.compile(r"^//wsl\.localhost/([^/]+)(/.+)/wp-content/plugins/sgs-blocks/?$")
CALIBRATION_TARGETS = REPO_ROOT / "scripts" / "computed-route" / "calibration-targets.json"


def read_calibration_targets(committed: Path = CALIBRATION_TARGETS) -> dict:
    """The committed site targets merged with the machine's local ones (a scratch copy's entry); a local entry never replaces a committed one."""
    out = json.loads(committed.read_text(encoding="utf-8")) if committed.is_file() else {}
    local = committed.with_name("calibration-targets.local.json")
    if local.is_file():
        for name, entry in json.loads(local.read_text(encoding="utf-8")).items():
            out.setdefault(name, entry)
    return out


def local_wp_command(target: str, targets: dict) -> list[str] | None:
    """The wp-cli command prefix for a local mirror or scratch copy, or None when `target` is not one.

    A protected target is refused: this script writes the site.
    """
    entry = targets.get(target)
    match = WSL_PLUGIN_DIR.match(str((entry or {}).get("pluginDir", "")))
    if not entry or not match:
        return None
    if entry.get("protected"):
        raise SystemExit(f"ERROR: {target} is protected: {entry['protected']}")
    return ["wsl", "-d", match.group(1), "-u", "root", "--", "wp", f"--path={match.group(2)}", "--allow-root"]


class Site:
    def __init__(self, target: str):
        self.local = local_wp_command(target, read_calibration_targets())
        if self.local is not None:
            return
        targets, ssh_fallback, user_host = load_targets()
        if target not in targets:
            sys.exit(f"ERROR: unknown site {target!r}; known: {', '.join(targets)}")
        root = targets[target]["wp_content"].rsplit("/wp-content", 1)[0]
        self.ssh = ["ssh", *ssh_fallback, "-o", "BatchMode=yes", user_host]
        self.cd = f"cd {shlex.quote(root)} && "

    def command(self, args: tuple[str, ...], user: str = "") -> list[str]:
        """The process that runs `wp eval-file - <args>` (as `user` when given): through WSL on a local copy, else over SSH."""
        if self.local is not None:
            return [*self.local, *([f"--user={user}"] if user else []), "eval-file", "-", *args]
        quoted = " ".join(shlex.quote(a) for a in args)
        flag = f"--user={shlex.quote(user)} " if user else ""
        return [*self.ssh, self.cd + f"wp {flag}eval-file - {quoted}"]

    def php(self, code: str, *args: str, user: str = "") -> dict:
        """Run PHP through `wp eval-file -`; the code echoes one JSON object."""
        result = subprocess.run(
            self.command(args, user),
            input=("<?php\n" + code).encode("utf-8"), capture_output=True, timeout=180,
        )
        stdout = result.stdout.decode("utf-8", "replace")
        try:
            return json.loads(stdout.strip().splitlines()[-1])
        except (IndexError, json.JSONDecodeError):
            sys.exit(f"ERROR: remote PHP failed\n{stdout}\n{result.stderr.decode('utf-8', 'replace')}")

    @staticmethod
    def _encode(data) -> str:
        return base64.b64encode(json.dumps(data).encode("utf-8")).decode("ascii")

    def read_option(self) -> dict:
        return self.php(READ_OPTION_PHP)

    def read_values(self, keys: list[str]) -> dict:
        return self.php(READ_VALUES_PHP, self._encode(keys))

    def write_values(self, values: dict, replaces: dict | None = None) -> dict:
        return self.php(WRITE_VALUES_PHP, self._encode({"values": values, "replaces": replaces or {}}), user=WP_USER)

    def read_record(self) -> dict:
        return self.php(READ_RECORD_PHP)

    def write_record(self, values: dict) -> dict:
        return self.php(WRITE_RECORD_PHP, self._encode(values), user=WP_USER)

    def read_wp_options(self, keys: list[str]) -> dict:
        return self.php(READ_WP_OPTIONS_PHP, self._encode(keys))

    def write_wp_options(self, values: dict) -> dict:
        return self.php(WRITE_WP_OPTIONS_PHP, self._encode(values), user=WP_USER)


# --------------------------------------------------------------------------------------

def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--site", "--target", dest="site", required=True, help="a build-deploy.py TARGETS key, or a local mirror or scratch copy named in calibration-targets.json")
    parser.add_argument("--handover", type=Path, action="append", default=[], nargs="+",
                        help="one or more handover.json paths")
    parser.add_argument("--intake", type=Path, help="intake.json: the confirmed siteInfo rows with Bean's review marks")
    parser.add_argument("--handoff", type=Path, help="the client's handoff folder: its stated time zone becomes the timezone_string option")
    parser.add_argument("--set", dest="sets", action="append", default=[], metavar="KEY=VALUE",
                        help="a confirmed fact the draft does not hold (repeatable), e.g. maps_url=https://...")
    parser.add_argument("--apply", action="store_true", help="write the proposed keys (default: dry run)")
    parser.add_argument("--refresh", action="store_true", help="a later run on a set-up site: a WordPress option changed there is kept")
    parser.add_argument("--backup-root", type=Path, default=DEFAULT_BACKUP_ROOT, help=argparse.SUPPRESS)
    args = parser.parse_args()

    paths = [p for group in args.handover for p in group]
    if not paths and not args.intake and not args.sets and not args.handoff:
        parser.error("give --handover, --intake, --set or --handoff")
    missing = [str(p) for p in [*paths, *([args.intake] if args.intake else [])] if not p.is_file()]
    if missing:
        sys.exit(f"ERROR: input file not found: {', '.join(missing)}")
    entries, ignored = read_entries(paths)
    if paths:
        print(f"{len(entries)} site-info entries with a key and an address ({ignored} other entries ignored)")
    try:
        if args.intake:
            intake_entries, refused = site_info_intake.read_intake(args.intake)
            entries += intake_entries
            print(f"{len(intake_entries)} confirmed intake rows from {args.intake}; {len(refused)} not applied")
            if refused:
                print(site_info_intake.format_refused(refused))
        set_entries = site_info_intake.parse_sets(args.sets)
    except ValueError as error:
        sys.exit(f"ERROR: {error}")
    entries += set_entries
    if args.handoff:
        zone = handoff_timezone(args.handoff)
        print(f"handoff time zone: {zone or 'none stated, the site zone is left alone'}")
        if zone:
            entries.append({"owner": WP_OPTION_OWNER, "key": "timezone_string", "address": zone, "ref": "handoff", "source": str(args.handoff)})
    if set_entries:
        print(f"{len(set_entries)} --set entries")
    if not entries:
        return 0

    site = Site(args.site)
    keys = [k for k in dict.fromkeys(e["key"] for e in entries if owner_of(e) == SITE_INFO_OWNER) if k in ALLOWED_KEYS]
    option_keys = [k for k in dict.fromkeys(e["key"] for e in entries if owner_of(e) == WP_OPTION_OWNER) if k in WP_OPTION_KEYS]
    current = site.read_values(keys) if keys else {}
    wp_current = site.read_wp_options(option_keys) if option_keys else {}
    rows = plan(entries, current, wp_current, site.read_record(), args.refresh)
    print(format_table(rows))
    writes = sum(1 for r in rows if r["action"] == "WRITE")
    print(f"\n{writes} to write, {len(rows) - writes} skipped.")
    if not args.apply:
        print("DRY RUN: nothing written. Re-run with --apply to write.")
        return 0

    try:
        report = apply_rows(site, args.site, rows, args.backup_root, datetime.date.today().isoformat())
    except ApplyError as error:
        print(f"FAILED: {error}", file=sys.stderr)
        return 1
    record = written_record(rows, report)
    if record:
        site.write_record(record)
    problem = conflict_problem(rows)
    if not report["backup"] and not report["wp_backup"]:
        print("Nothing to write.")
    if report["backup"]:
        print(f"backup: {report['backup']} (md5 {report['backup_md5']})")
        print(f"option md5 after write: {report['new_md5']}")
        for key, value in report["written"].items():
            print(f"  {key} = {value}")
        for key, value in report["sanitised"].items():
            print(f"  note: set() sanitised {key} to {value!r}")
    if report["wp_backup"]:
        print(f"backup: {report['wp_backup']} (md5 {report['wp_backup_md5']})")
        for key, value in report["wp_written"].items():
            print(f"  option {key} = {value}")
        for key, value in report["wp_sanitised"].items():
            print(f"  note: sanitize_option() changed {key} to {value!r}")
    if problem:
        print(f"FAILED: {problem}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
