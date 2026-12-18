#!/usr/bin/env node
// Stage 1 of a client build (Spec 48 FR-48-17): intake, closed by the review (Bean's marks are optional: --go-through).
//   node scripts/computed-route/intake.mjs <client> [--record] [--widths 375,768,1440] [--surfaces a,b] [--all-stages] [--repo <path>]
//     reads sites/<client>/handoff/ and writes sites/<client>/build/intake/{intake.json,review.md} and
//     sites/<client>/build/page-map.json. --record (re)records the replay file; without it a missing one is an error.
//     --widths sets the replay check, runtime census, recording and draft-defect widths (the skeleton inventory always
//     reads 375, 768 and 1440); --surfaces reads only those surface slugs or surfaces.json ids again and keeps every other surface's saved skeleton (a full run is needed when the export changed). On an unchanged export a --surfaces run also takes the palette and the draft defects from the saved intake.json instead of reading them again (they are the longest stages and no surface reads them) when it read them clean, at the same widths and with the same code; --all-stages (or --rerun-defects) reads every stage.
//   node scripts/computed-route/intake.mjs --apply-review <client> [--section <row type>[,...]] [--go-through] [--repo <path>]
//     reads review.md back, writes the dated marks into intake.json and the confirmed page-map.json, and saves Bean's
//     block:<slug> marks and accepted finaliser picks to sites/<client>/build/skeleton/decisions.json. --section
//     checks and writes the marks of the named review sections only (not page-map or skeleton-block), leaving every
//     other row and its mark as it was. --go-through (Bean, 2026-11-18: a clone goes through by default) gives every row
//     with no mark of its own and no ticked Accept all the mark that section's Accept all would give it, saved with
//     `by: 'go-through'` (Bean's own marks always win; a saved default stays the row's mark on later applies while its
//     hash holds; a colour with no role takes accept); a row with no proposal to take (a skeleton row no block fits, a
//     Site Info key with no value, a missing feature with no block) stays unmarked, does
//     not stop the apply and is listed with what the route does with it in build/intake/go-through-open.json; review.md
//     gains one "Taken by default" line at the top. Without the flag an unmarked row fails the apply.
//   node scripts/computed-route/intake.mjs --finalise <client>      writes build/intake/finalise-request.json (the
//     low-confidence and unresolved skeleton rows) for an agent run with prompts/skeleton-finaliser.md.
//   node scripts/computed-route/intake.mjs --apply-picks <client>   applies that agent's finalise-picks.json to
//     intake.json and re-renders review.md (no browser stage); an invalid pick writes nothing.
//   node scripts/computed-route/intake.mjs --render <client>        re-renders review.md from intake.json.
//   node scripts/computed-route/intake.mjs --rerun-skeletons <client>   proposes the skeleton rows again offline from
//     the inventories the last run saved, with today's standing rules (no browser), carries the finaliser's earlier
//     picks for rows that still await it, and re-renders review.md.
//   node scripts/computed-route/intake.mjs --facts <client>         writes only build/intake/facts.json (FR-48-7) from the
//     export, the replay file and the inventories the last run saved, without the other intake stages.
//   node scripts/computed-route/intake.mjs --page-map <client>      rebuilds build/page-map.json offline from the
//     export, with Bean's saved page-map review marks and the current map's ids carried by row key, puts the same
//     proposal into intake.json's pageMap and re-renders review.md (so --apply-review confirms the regenerated map), and
//     prints every changed row (lib/intake-pagemap-regen.mjs).
//   node scripts/computed-route/intake.mjs --palette-only <client> [--record] [--into-intake]   writes build/intake/palette.json
//     (the palette proposal and its colour usage) from the draft tokens and one 1440 rest reading per route, without
//     the other stages; --record records the replay file first; --into-intake also replaces intake.json's palette block and
//     review.md's palette section, keeping a mark only where its slugs equal the new proposal's (lib/intake-palette-run.mjs).
//   node scripts/computed-route/intake.mjs --catalogue <client>     reads the draft catalogue (FR-48-92) offline from the
//     export and the page map into build/catalogue.json, puts its summary into intake.json and re-renders review.md
//     (lib/intake-catalogue-run.mjs).
//   node scripts/computed-route/intake.mjs --siteinfo <client>      reads the Site Info proposal again (routing, replay, a one-width
//     census and the site info stage, offline against the saved replay file), replaces intake.json's siteInfo block with
//     the review marks carried over, prints each changed row and re-renders review.md (lib/intake-siteinfo-run.mjs).
//   node scripts/computed-route/intake.mjs --nav-current <client>   reads, in the replayed draft, the header item each page and
//     product marks as its own (aria-current on a link that is not the page's own address) into build/nav-current.json
//     (lib/nav-current-run.mjs); the site build writes it to the posts (lib/site-build-nav-current.mjs).
// Exit 0 pass, 1 a failure (named on stderr), 2 usage. --repo points every path at another repository root (tests).
import { parseArgs, runIntake, applyIntakeReview, recordProblems, pathsFor, USAGE } from './lib/intake-run.mjs';
import { runFinalise, runApplyPicks, runRender, runRerunSkeletons } from './lib/intake-run-finalise.mjs';
import { runFacts } from './lib/intake-facts-run.mjs';
import { runPageMap } from './lib/intake-pagemap-regen.mjs';
import { runPaletteOnly } from './lib/intake-palette-run.mjs';
import { runCatalogue } from './lib/intake-catalogue-run.mjs';
import { runSiteInfo } from './lib/intake-siteinfo-run.mjs';
import { runNavCurrentRead } from './lib/nav-current-run.mjs';

const o = parseArgs( process.argv.slice( 2 ) );
if ( o.error ) {
	process.stderr.write( `${ o.error }\n${ USAGE }\n` );
	process.exit( 2 );
}
const at = pathsFor( o.repo, o.client );
const log = ( l ) => console.error( l );
const modes = {
	apply: () => applyIntakeReview( o ),
	finalise: () => runFinalise( at, o, { log } ),
	'apply-picks': () => runApplyPicks( at, o, { log, recordProblems } ),
	render: () => runRender( at, o, { log } ),
	'rerun-skeletons': () => runRerunSkeletons( at, o, { log, recordProblems } ),
	facts: () => runFacts( o, { log } ),
	'page-map': () => runPageMap( o, { log } ),
	'palette-only': () => runPaletteOnly( o, { log } ),
	catalogue: () => runCatalogue( o, { log } ),
	siteinfo: () => runSiteInfo( o, { log } ),
	'nav-current': () => runNavCurrentRead( o, { log } ),
	run: () => runIntake( o ),
};
process.exitCode = await modes[ o.mode ]();
