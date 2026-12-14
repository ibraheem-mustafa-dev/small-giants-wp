# Mama's Munches blog: route run folder

This folder exists only so the cloning route (Spec 48), which reads drafts from `sites/<client>/handoff/`, can build Mama's blog page and post template from the blog drafts. It is not a client site of its own: the live shop's truth, its rules and its brief are `sites/mamas-munches-redesign/` (`CLAUDE.md` there), and the plan is `.claude/plans/2026-12-14-mamas-blog-addition.md`.

- `handoff/` is Bean's blog export (`sites/mamas-munches-redesign/blog-addition-handoff/`) exactly as Claude Design wrote it: the copy there carries one extra `<script src="../_runtime/open-from-disk.js">` tag per draft, added after export by the tool that opened the drafts on disk, which is removed here so every file matches `MANIFEST.json` byte for byte. `Blog SEO spec.md` stays in the original folder (a handoff holds only draft files, Spec 48A FR-48A-3).
- `theme-snapshot.json` is a copy of the live shop's (`sites/mamas-munches-redesign/theme-snapshot.json`); never push it from here.
- The route runs only on the scratch copy `local-mediatest-mm-blog` (http://localhost:8181), never on `mamas-test`, `local-mamas` or any other site. Finished trees reach the live shop by `scripts/wp-build-page.js`, as the plan's last task says.
- Delete this folder once the blog is live and its trees are kept under `sites/mamas-munches-redesign/build/`.
