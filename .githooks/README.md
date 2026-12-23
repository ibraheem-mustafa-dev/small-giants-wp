# Git hooks (`.githooks/`)

Version-controlled commit and push hooks. The per-machine wrapper `.git/hooks/pre-commit` (untracked; it holds the machine-specific Gitleaks path) runs, in order:

1. **Gitleaks** — blocks a commit that contains a secret.
2. **`sgs-gates.sh`** — the slot for commit-time gates; it runs none at present. A new gate goes in as a thin call to a script.
3. **`pre-commit`** — when extension JS or `includes/extension-attributes.generated.php` is staged, checks the generated attribute list is in sync (`node plugins/sgs-blocks/scripts/generate-extension-attributes.js --check`). A stale file breaks ServerSideRender previews with "Invalid parameter(s): attributes". When a `.md` file is staged, refuses one that is hard-wrapped (`python scripts/check-md-wrap.py --check`; every paragraph and list item is one line) and prints the `--write` command that fixes it.

Do NOT run `git config core.hooksPath .githooks`: it would bypass the wrapper and disable Gitleaks. Everything else (block uniformity, inspector scan, the fast gate tier) runs in the build's `prebuild` via `plugins/sgs-blocks/scripts/run-gates.py`.

## Background check after a commit or push

**`background-check`** — after a commit on `main`, and before a push to `main` from any worktree, queues `build-deploy.py --gate-only` for that commit in the background, so a deploy finds the pass waiting (`plugins/sgs-blocks/scripts/background_check.py`, `.claude/deploy-architecture.md`). It never stops the commit or push; `SGS_BG_CHECK=off` turns it off for one command. Its two per-machine wrappers are installed once per machine, and every worktree shares them: `.git/hooks/post-commit` and `.git/hooks/pre-push`, each executable:

```sh
#!/bin/sh
[ -f .githooks/background-check ] && sh .githooks/background-check post-commit
exit 0
```

In `pre-push`, the argument is `pre-push` instead of `post-commit`.
