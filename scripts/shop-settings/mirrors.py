"""The saved theme mods of each local mirror, read (never written) with the mirror's own WP-CLI inside WSL
(scripts/local-wp/README.md). A mirror whose WP-CLI does not answer is recorded as such and the survey goes on."""
import json
import subprocess

MIRRORS = ('local-mamas', 'local-eye-care', 'local-indus', 'local-sandybrown')
PHP = 'echo wp_json_encode( array( "theme" => get_stylesheet(), "mods" => get_theme_mods() ) );'


def read_mirror(name):
    """{'ok': True, 'theme': slug, 'mods': {...}} or {'ok': False, 'error': text}."""
    cmd = "cd /var/www/%s && wp eval '%s' --skip-plugins --allow-root" % (name, PHP)
    try:
        out = subprocess.run(['wsl', '-d', 'Ubuntu', '-u', 'root', '--', 'bash', '-lc', cmd], capture_output=True, text=True, timeout=120)
    except (FileNotFoundError, subprocess.TimeoutExpired) as e:
        return {'ok': False, 'error': 'WSL did not answer: %s' % e}
    text = out.stdout.strip()
    try:
        data = json.loads(text[text.index('{'):])
    except (ValueError, json.JSONDecodeError):
        return {'ok': False, 'error': (out.stderr or out.stdout or 'no output')[:300]}
    mods = data.get('mods')
    return {'ok': True, 'theme': data.get('theme'), 'mods': mods if isinstance(mods, dict) else {}}


def read_all(names=MIRRORS):
    return {n: read_mirror(n) for n in names}
