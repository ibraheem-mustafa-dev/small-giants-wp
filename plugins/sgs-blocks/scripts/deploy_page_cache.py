"""deploy_page_cache.py - page caching on every SGS site, set up and proved by each deploy.

LiteSpeed Cache runs on every target with page caching ONLY: a visitor gets a ready-made copy of a page instead of
waiting for WordPress to build it. Its CSS, JS, HTML, image and lazy-load optimisation stays off, because SGS owns
delivery (Spec 32 FR-32-32) and image loading and formats (Spec 49 FR-49-42).

Each deploy installs and activates the plugin when it is missing, writes the settings that differ from SETTINGS, and then
asks the home page for a second copy to see that it comes from the cache. A site already set up is only read.
"""
from __future__ import annotations

import json
import shlex
import subprocess
import time
import urllib.error
import urllib.request

from deploy_common import err, log, note, ssh_base_cmd, urlopen_tls

# 10 hours: under WordPress's 12-hour minimum nonce life, because forms and the shop's sign-in page print nonces into
# the cached HTML.
TTL_SECONDS = 36000

# LiteSpeed option (without its `litespeed.conf.` prefix) -> the value every SGS site holds.
SETTINGS: dict[str, int] = {
    "cache": 1,
    "cache-ttl_pub": TTL_SECONDS,
    "cache-ttl_frontpage": TTL_SECONDS,
    **dict.fromkeys(
        (
            # Signed-in visitors, commenters and REST replies always get a fresh answer: a kept copy of one would carry one
            # person's details, or an admin's list, to the next.
            "cache-priv", "cache-commenter", "cache-rest",
            "cache-mobile", "cache-browser", "esi", "object", "crawler", "guest", "cdn", "auto_upgrade",
            "optm-css_min", "optm-css_comb", "optm-css_async", "optm-ucss", "optm-js_min", "optm-js_comb", "optm-js_defer",
            "optm-html_min", "optm-qs_rm", "optm-ggfonts_rm", "optm-ggfonts_async", "optm-emoji_rm",
            "media-lazy", "media-iframe_lazy", "img_optm-auto", "img_optm-webp",
        ),
        0,
    ),
}

# Runs inside WordPress. Prints one line: SGS-PAGE-CACHE <json {"wrote": [...], "values": {option: value or null}}>.
REMOTE_PHP = r"""<?php
$want = json_decode( '%s', true );
if ( ! class_exists( 'LiteSpeed\Conf' ) ) { echo 'SGS-PAGE-CACHE ', json_encode( [ 'missing' => true ] ); return; }
$read = static function () use ( $want ) {
	wp_cache_delete( 'alloptions', 'options' );
	$out = [];
	foreach ( $want as $k => $v ) { $now = get_option( 'litespeed.conf.' . $k, null ); $out[ $k ] = is_scalar( $now ) ? (int) $now : null; }
	return $out;
};
$wrote = [];
foreach ( $read() as $k => $now ) { if ( null !== $now && $now !== $want[ $k ] ) { $wrote[ $k ] = $want[ $k ]; } }
// Copies made under the old settings go too.
if ( $wrote ) { \LiteSpeed\Conf::cls()->update_confs( $wrote ); do_action( 'litespeed_purge_all' ); }
echo 'SGS-PAGE-CACHE ', json_encode( [ 'wrote' => array_keys( $wrote ), 'values' => $read() ] );
"""


def remote_command(webroot: str) -> str:
    """Install and activate the plugin when it is missing, then run REMOTE_PHP (sent on stdin)."""
    return (
        f"cd {shlex.quote(webroot)} && "
        "{ wp plugin is-active litespeed-cache </dev/null 2>/dev/null || wp plugin install litespeed-cache --activate </dev/null 2>&1; } && "
        "wp eval-file - 2>/dev/null"
    )


def parse_reply(stdout: str) -> dict | None:
    """The JSON after the last SGS-PAGE-CACHE marker, or None when the reply holds none."""
    _, marker, tail = stdout.rpartition("SGS-PAGE-CACHE ")
    if not marker:
        return None
    try:
        return json.loads(tail.strip().splitlines()[0])
    except (ValueError, IndexError):
        return None


def setting_problems(reply: dict | None) -> list[str]:
    """What keeps the site from holding SETTINGS. An option this plugin version does not have (null) is off; a null `cache`
    or lifetime is a fault, since those must be set."""
    if reply is None:
        return ["the site gave no readable answer"]
    if reply.get("missing"):
        return ["the LiteSpeed Cache plugin is not running"]
    values = reply.get("values") or {}
    return [
        f"{option} is {values.get(option)}, expected {want}"
        for option, want in SETTINGS.items()
        if (values.get(option) or 0) != want
    ]


def cache_verdict(answers: list[tuple[int, str]]) -> str:
    """'hit' when any reply came from the page cache, 'unknown' when the host refused the requests (its bot challenge
    answers 403 or 429, which says nothing about the cache), else 'miss'. Each answer is (status, x-litespeed-cache)."""
    if any(status == 200 and "hit" in cache.lower() for status, cache in answers):
        return "hit"
    if answers and all(status in (0, 403, 429) for status, _ in answers):
        return "unknown"
    return "miss"


def ask_home_page(url: str, attempts: int = 4) -> list[tuple[int, str]]:
    """Ask for the page up to `attempts` times, as a visitor with no cookies, stopping at the first cached copy."""
    answers: list[tuple[int, str]] = []
    for attempt in range(attempts):
        if attempt:
            time.sleep(1)
        request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (sgs-build-deploy)", "Accept": "text/html"})
        try:
            with urlopen_tls(request, "page-cache") as reply:
                answers.append((reply.status, reply.headers.get("x-litespeed-cache") or ""))
        except urllib.error.HTTPError as e:
            answers.append((e.code, ""))
        except Exception as e:  # noqa: BLE001 - network, DNS or timeout
            log(f"[page-cache] request failed: {e}")
            answers.append((0, ""))
        if cache_verdict(answers) == "hit":
            break
    return answers


def step_page_cache(dry_run: bool, use_alias: bool, wp_content: str, url: str) -> int:
    """Set page caching up on the target and prove it serves. Returns 0 when it does (or the host would not let us look)."""
    if dry_run:
        log("[page-cache] SKIPPED (--dry-run); would check LiteSpeed Cache's settings and ask the home page twice")
        return 0
    webroot = wp_content[: -len("/wp-content")] if wp_content.endswith("/wp-content") else wp_content
    try:
        done = subprocess.run(
            ssh_base_cmd(use_alias) + [remote_command(webroot)], check=False, capture_output=True, text=True,
            encoding="utf-8", errors="replace", input=REMOTE_PHP % json.dumps(SETTINGS), timeout=180,
        )
    except subprocess.TimeoutExpired:
        err("[page-cache] the site did not answer within 180s")
        return 1
    reply = parse_reply(done.stdout or "")
    problems = setting_problems(reply)
    if problems:
        for problem in problems:
            err(f"[page-cache] {problem}")
        tail = ((done.stdout or "") + (done.stderr or "")).strip()[-400:]
        if reply is None and tail:
            err(f"[page-cache] it said: {tail}")
        return 1
    wrote = reply.get("wrote") or []
    log("[page-cache] settings " + (f"written: {', '.join(wrote)}" if wrote else "already right"))

    verdict = cache_verdict(ask_home_page(url))
    if verdict == "hit":
        log(f"[page-cache] OK: {url} is served from the cache")
        return 0
    if verdict == "unknown":
        note("page-cache", f"settings are right, but the host refused the check of {url}; open it in a browser twice and "
             "look for the reply header `x-litespeed-cache: hit`")
        return 0
    err(f"[page-cache] the settings are right, but {url} is still built afresh for every visitor")
    return 1


def self_test() -> list[str]:
    """Fixtures for the settings check, the reply reader and the verdict (no network)."""
    failures: list[str] = []

    def check(label: str, ok: bool) -> None:
        if not ok:
            failures.append(f"page cache: {label}")

    right = {"wrote": [], "values": dict(SETTINGS)}
    check("a site holding every setting has no problem", setting_problems(right) == [])
    missing_option = {"values": {**SETTINGS, "optm-qs_rm": None}}
    check("an optimisation option the plugin lacks counts as off", setting_problems(missing_option) == [])
    check("caching switched off is a problem", len(setting_problems({"values": {**SETTINGS, "cache": 0}})) == 1)
    check("a lifetime past the nonce life is a problem", len(setting_problems({"values": {**SETTINGS, "cache-ttl_pub": 604800}})) == 1)
    lazy = setting_problems({"values": {**SETTINGS, "media-lazy": 1, "img_optm-webp": 1}})
    check("LiteSpeed's lazy load and image optimisation are each a problem", len(lazy) == 2)
    kept = setting_problems({"values": {**SETTINGS, "cache-priv": 1, "cache-rest": 1, "cache-commenter": 1}})
    check("keeping signed-in pages, comments or REST replies is each a problem", len(kept) == 3)
    check("a missing plugin is a problem", setting_problems({"missing": True}) != [])
    check("no readable answer is a problem", setting_problems(parse_reply("Error: something else")) != [])
    noisy = 'Plugin installed.\nDeprecated: x\nSGS-PAGE-CACHE {"wrote":["cache"],"values":{"cache":1}}\n'
    check("the reply is read past install messages", (parse_reply(noisy) or {}).get("wrote") == ["cache"])
    check("a second copy from the cache passes", cache_verdict([(200, "miss"), (200, "hit")]) == "hit")
    check("a page never served from the cache fails", cache_verdict([(200, "miss"), (200, "")]) == "miss")
    check("a bot challenge is unknown, not a failure", cache_verdict([(403, ""), (403, "")]) == "unknown")
    check("a server error is a failure", cache_verdict([(500, ""), (403, "")]) == "miss")
    check("the lifetime stays under 12 hours", TTL_SECONDS < 12 * 3600)
    return failures


if __name__ == "__main__":
    problems_found = self_test()
    print("\n".join(problems_found) or "page cache self-test: all passed")
    raise SystemExit(1 if problems_found else 0)
