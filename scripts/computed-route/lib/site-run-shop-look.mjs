// The shop-look stage of a site run (Spec 48 FR-48-87): part-look.mjs --write for each shop part the client has that Fill does not write
// (the account, the header's basket drawer, the product, the shop and the order confirmation: the basket and the checkout are Fill's, a
// part-locators `fillTemplate` surface), after apply and before the walk. The decisions are here, pure, so a test can prove each without a site; site-run.mjs::shopLookStage runs the command.
//   shopLookPlan     which part-look surfaces the run takes, and for each: run it (verified or not, and why not) or record it skipped
//   shopLookArgs     the part-look.mjs command line of one planned surface (after `node`)
//   shopLookOutcome  a finished part-look process read into the stage's record: { ok, detail, written? }
//   shopSeedOf       the --shop-seed file as an absolute path, or why there is none
//   shopLookMayMark  whether the stage may store the owner post's content marker after part-look wrote into it
import fs from 'node:fs';
import path from 'node:path';
import { roleOfRow } from './skeleton-commerce-region.mjs';

export const SHOP_LOOK = 'shop-look';

// Whether the client has a basket, checkout, account, shop or product surface: a row of its page map that plays a commerce role
// (lib/skeleton-commerce-region.mjs::roleOfRow) or is a product. A client with none (a brochure site) has no shop look to read.
export const hasShop = ( rows ) => ( rows || [] ).some( ( r ) => roleOfRow( r ) || 'product' === r?.postType );

// The surface of surfaces.json a part-look surface reads and writes (data/part-locators.json `entryOf`, else the surface's own name).
const ownerOf = ( surface, loc ) => loc?.entryOf || surface;

// The plan of one run. `locators`: data/part-locators.json (its `surfaces`, in the order they run); `surfaces`: the client's surfaces.json;
// `rows`: its page map; `keys`: the surfaces the run covers; `only`: the run's --only list or null; `asked`: whether --stages names the
// stage; `refusal`: why part-look --write would refuse this site (a mirror, a protected site, SGS_NO_SITE), or null; `seed`: { file, why }
// (part-look's --seed file, or why there is none); `login`: the seeded customer for the signed-in views or null; `blocked( owner )`: why
// the owner surface's earlier stage failed this run, or null.
// An owner the manifest marks `noDraft` (one of WooCommerce's own pages the draft has no page for) has no look to copy or check.
// Returns { none, items }. `none` is { reason, na } when the stage has nothing to run (recorded once, under `run`); each item is
// { surface, owner, action: 'run' | 'skip', reason?, na?, signedIn, verify, why }: `verify` is whether --verify goes with the write and
// `why` the reason it does not.
export function shopLookPlan( { locators, surfaces, rows, keys, only = null, asked = true, refusal = null, seed = { file: null, why: 'no seed was given' }, login = null, blocked = () => null } ) {
	if ( ! asked ) {
		return { none: { reason: 'not in --stages', na: false }, items: [] };
	}
	if ( ! hasShop( rows ) ) {
		return { none: { reason: 'the client has no basket, checkout, account, shop or product surface in its page map', na: true }, items: [] };
	}
	// A surface Fill writes into a template's tree (`fillTemplate`: the basket, the checkout, the gift switch) is no part of this stage.
	const all = Object.entries( locators.surfaces ).filter( ( [ , loc ] ) => ! loc.fillTemplate ).map( ( [ surface, loc ] ) => ( { surface, loc, owner: ownerOf( surface, loc ) } ) );
	const present = all.filter( ( c ) => Object.hasOwn( surfaces, c.owner ) );
	if ( ! present.length ) {
		return { none: { reason: `surfaces.json holds none of the surfaces the shop look belongs to (${ [ ...new Set( all.map( ( c ) => c.owner ) ) ].join( ', ' ) })`, na: true }, items: [] };
	}
	const covered = present.filter( ( c ) => keys.includes( c.owner ) );
	if ( ! covered.length ) {
		return { none: { reason: `--only leaves out every surface the shop look belongs to (${ [ ...new Set( present.map( ( c ) => c.owner ) ) ].join( ', ' ) })`, na: true }, items: [] };
	}
	// What surfaces.json lacks is named, never dropped; a run restricted by --only covers a few surfaces and names none of the rest.
	const items = only ? [] : all.filter( ( c ) => ! present.includes( c ) ).map( ( c ) => ( { surface: c.surface, owner: c.owner, action: 'skip', na: true, reason: `the client's surfaces.json has no ${ c.owner } surface`, signedIn: false, verify: false, why: null } ) );
	for ( const { surface, loc, owner } of covered ) {
		const signedIn = Boolean( loc.signedIn );
		const failed = blocked( owner );
		const base = { surface, owner, signedIn };
		if ( surfaces[ owner ].noDraft ) {
			items.push( { ...base, action: 'skip', na: true, reason: String( surfaces[ owner ].noDraft ), verify: false, why: null } );
		} else if ( failed ) {
			items.push( { ...base, action: 'skip', na: false, reason: `its ${ owner } surface failed this run (${ failed }), so there is no finished post to write the look into`, verify: false, why: null } );
		} else if ( refusal ) {
			items.push( { ...base, action: 'skip', na: false, reason: refusal, verify: false, why: null } );
		} else {
			const why = false === loc.verify ? 'its page shows only at a real order\'s address' : ! seed?.file ? seed?.why || 'no seed was given' : signedIn && ! login ? 'the signed-in views need --shop-login <user:pass>' : null;
			items.push( { ...base, action: 'run', verify: ! why, why } );
		}
	}
	return { none: null, items };
}

// The part-look.mjs command line (after `node`) of one planned surface: it opens the draft by the client's part-look.json or, where that names
// nothing, by what intake read (--derive), writes the settings, and with `item.verify` reads the
// copy's own page afterwards. `out` is the report folder; the login goes only to a signed-in surface.
export function shopLookArgs( { client, item, site, out, seed = null, login = null } ) {
	return [
		'scripts/computed-route/part-look.mjs', '--client', client, '--surface', item.surface, '--site', site, '--write', '--derive',
		...( item.verify ? [ '--verify', '--seed', seed, ...( item.signedIn && login ? [ '--login', login ] : [] ) ] : [] ),
		'--out', out,
	];
}

// The --shop-seed file as part-look reads it: `file` is the absolute path (resolved once against `cwd`, the folder the run was started
// from, because the stage spawns part-look from the repository root, where a relative path would name another file), or null with
// `why` when there is none or it does not exist. `exists` is injected so a test needs no disk.
export function shopSeedOf( { given, cwd = process.cwd(), exists = fs.existsSync } ) {
	if ( ! given ) {
		return { file: null, why: 'no --shop-seed was given' };
	}
	const file = path.resolve( cwd, given );
	return exists( file ) ? { file, why: null } : { file: null, why: `the --shop-seed file ${ file } does not exist` };
}

// Whether the stage may store the post's content marker after part-look wrote into it: the post's marker matched its content before
// the write (`markedBefore`: the clone's own content, not a person's edit or a post it never built), WooCommerce does not keep the
// post's content (`kept`), and part-look wrote values (`outcome.written`, set when its write finished, whether or not its verify matched).
// Marking over a hand edit would present it as the clone's own, so the marker is stored only when this run owned the content before.
export const shopLookMayMark = ( { outcome, markedBefore, kept } ) => ! kept && true === markedBefore && Number( outcome?.written ) > 0;

// A finished part-look process as the stage's record: { ok, detail, written? } (`written`: the values part-look wrote, present once its
// write finished). Exit 0 with a totals line and, where a verify was asked, an all-match verdict is a pass: the detail names the values
// written and either that verdict or why none was asked. A verify that is not a full match FAILS the stage, with the write count and
// part-look's verdict in the detail, because a pass hiding a mismatch is not done (the plan: a shop is not done until it passes verify
// --strict). A REFUSED surface, a VERIFY FAILED line or any other exit fails with part-look's own words; a run that printed no totals
// read no block, which passes nothing.
export function shopLookOutcome( { code, log, item } ) {
	const lines = String( log ).split( /\r?\n/ ).map( ( l ) => l.trim() ).filter( Boolean );
	const problems = lines.filter( ( l ) => /^(REFUSED|VERIFY FAILED|STRICT) /.test( l ) );
	const said = ( text, extra = {} ) => ( { ok: false, detail: String( text ).slice( 0, 600 ), ...extra } );
	if ( problems.length ) {
		return said( problems.join( '; ' ) );
	}
	if ( 0 !== code ) {
		return said( `exit ${ code }: ${ lines.at( -1 ) ?? 'no output' }` );
	}
	const totals = [ ...String( log ).matchAll( /^[^\s:]+: (\d+) values to write/gm ) ];
	if ( ! totals.length ) {
		return said( 'part-look read no block for this surface (it printed no totals)' );
	}
	const written = totals.reduce( ( n, m ) => n + Number( m[ 1 ] ), 0 );
	if ( ! item.verify ) {
		return { ok: true, detail: `${ written } values written, not verified (${ item.why })`, written };
	}
	const verdict = /^[^\s:]+: verify (.+)$/m.exec( String( log ) );
	if ( ! verdict ) {
		return said( `${ written } values written; the verify pass printed no verdict`, { written } );
	}
	const detail = `${ written } values written; verify ${ verdict[ 1 ] }`;
	return /^compared every part with settings: all match/.test( verdict[ 1 ] ) ? { ok: true, detail: detail.slice( 0, 600 ), written } : said( detail, { written } );
}
