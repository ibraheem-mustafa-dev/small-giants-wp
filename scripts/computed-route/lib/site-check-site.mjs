// Where a site check (site-check.mjs) points: the site's address from its secrets file, the page-map rows it loads, and
// the client the scripted flows belong to. Only the site's address is read from a secrets file; nothing here prints one.
import fs from 'fs';
import path from 'path';
import { candidateRoots, parseEnv } from '../../parity/flows/lib/browser.mjs';
import { flowsOutRoot } from '../../parity/flows/lib/flow.mjs';
import { hasPost, rowKey, readIdsSite, readPageMap, rowsForSite, siteOf } from './site-build-map.mjs';
import { assertSiteContact } from './site-contact.mjs';
import { surfaceKey } from './manifest-build.mjs';
import { conventionalSecrets } from './site-targets.mjs';

// The calibration target of `site` (calibration-targets.json: envFile, envKey, mirrorOf, pluginDir), else the plain
// convention (lib/site-targets.mjs::conventionalSecrets: `.claude/secrets/<site>.env`) when a root holds that file. null when neither.
export function targetOf( site, targets, roots ) {
	if ( targets[ site ]?.envFile && targets[ site ]?.envKey ) {
		return { ...targets[ site ], site };
	}
	const { envFile, envKey } = conventionalSecrets( site );
	return roots.some( ( r ) => fs.existsSync( path.join( r, envFile ) ) ) ? { site, envFile, envKey } : null;
}

// The site's address (WP_URL_<key>) from the first root holding the secrets file: the repo, then, inside a worktree,
// the main checkout (a worktree has no gitignored secrets). Throws naming the file and key, never a value.
export function siteBase( target, roots ) {
	for ( const r of roots ) {
		const file = path.join( r, target.envFile );
		if ( fs.existsSync( file ) ) {
			const url = parseEnv( fs.readFileSync( file, 'utf8' ) )[ `WP_URL_${ target.envKey }` ];
			if ( ! url ) {
				throw new Error( `${ target.envFile } has no WP_URL_${ target.envKey }` );
			}
			return url.replace( /\/+$/, '' );
		}
	}
	throw new Error( `no ${ target.envFile } in ${ roots.join( ' or ' ) }` );
}

export { candidateRoots };

// The site-contact rule of a site check, called before its browser opens (lib/site-contact.mjs): the kill switch stops the run;
// on a protected site the checks that write are refused (the forms check submits each form once, --with-cart adds a basket line),
// naming the fix, while every page load stays allowed (it only reads). `ids` are the checks the run was asked for; `env` is for tests.
export function assertCheckContact( { site, target, ids, withCart = false, env = process.env } ) {
	assertSiteContact( { site, target, readOnly: true, env } );
	const writes = [ ids.includes( 'forms' ) && 'the forms check (one submission per form)', withCart && '--with-cart (one basket line)' ].filter( Boolean );
	try {
		writes.length && assertSiteContact( { site, target, env } );
	} catch ( e ) {
		throw new Error( `${ e.message }. Refused: ${ writes.join( ' and ' ) }; run the read-only checks with --only ${ ids.filter( ( id ) => 'forms' !== id ).join( ',' ) || 'pages' }${ withCart ? ' and without --with-cart' : '' }` );
	}
}

// The post types a visitor opens as a page of their own.
const PAGE_TYPES = { page: 'page_id', shop: 'page_id', post: 'p' };
// WooCommerce rows with no post of their own, opened through one example the Store API lists.
export const STORE_EXAMPLES = { product: '/wp-json/wc/store/v1/products?per_page=1', product_cat: '/wp-json/wc/store/v1/products/categories?per_page=1' };

// The page map's ids belong to the site its `page-map.site` names. A mirror and its test site share ids both ways
// (calibration-targets.json `mirrorOf`): checking the mirror keeps the test site's ids, and checking the test site keeps
// ids written on its mirror (the clone is built on the mirror and copied with push-to-remote.sh, which keeps post ids).
// A scratch copy (`scratchOf`) counts as the site it copies, so a copy of a mirror shares with the mirror's test site and with the
// mirror itself. Any other site's ids are dropped (lib/site-build-map.mjs::rowsForSite).
export function rowsFor( rows, idsSite, target, targets = {} ) {
	const as = ( name ) => siteOf( name, targets );
	const shared = idsSite && ( as( target.mirrorOf ) === as( idsSite ) || as( targets[ idsSite ]?.mirrorOf ) === as( target.site ) );
	return rowsForSite( rows, idsSite, shared ? idsSite : target.site, targets );
}

// The rows the page check loads: { pages: [{ key, slug, title, url, menus }], examples: [{ key, slug, kind, url }],
// skipped: [{ key, reason }] }. A page row opens at `?page_id=<id>` (WordPress redirects it to the permalink), a post
// row at `?p=<id>`; a product or category row opens one example the Store API lists; a template row and a layout or
// saved-part post (header, form, choice flow) are not pages a visitor opens.
export function pageTargets( rows, base ) {
	const out = { pages: [], examples: [], skipped: [] };
	for ( const r of rows ) {
		const key = rowKey( r );
		if ( PAGE_TYPES[ r.postType ] ) {
			if ( null == r.id ) {
				out.skipped.push( { key, reason: 'no id in the page map (not built on this site)', row: r } );
			} else {
				out.pages.push( { key, slug: r.slug, title: r.title, url: `${ base }/?${ PAGE_TYPES[ r.postType ] }=${ r.id }`, menus: r.menus || [], template: r.template, row: r } );
			}
		} else if ( STORE_EXAMPLES[ r.postType ] ) {
			out.examples.push( { key, slug: r.slug, title: r.title, kind: r.postType, url: `${ base }${ STORE_EXAMPLES[ r.postType ] }`, menus: r.menus || [], row: r } );
		} else {
			out.skipped.push( { key, reason: hasPost( r ) ? `a ${ r.postType } post, not a page a visitor opens` : 'a template with no page of its own' } );
		}
	}
	return out;
}

// The pages a run of a few surfaces checks: those whose page-map row one of `keys` names; when none does (a header, a drawer or a
// template part), the front page, which carries them.
export function pagesNamed( pages, keys, base ) {
	const named = pages.filter( ( p ) => p.row && keys.includes( surfaceKey( p.row ) ) );
	return named.length ? named : [ pages.find( ( p ) => 'front-page' === p.template ) || { key: 'home', slug: 'home', title: 'Home', url: `${ base }/`, menus: [], row: null } ];
}

// The rows the page map holds no id of on this site (a scratch clone whose ids another site owns), found by their slug: `find( type, slug )` answers
// the site's own { id, link } or null. A row found becomes a page to load; one the site does not have stays skipped.
export async function findBySlug( targets, find ) {
	const skipped = [];
	for ( const s of targets.skipped ) {
		const got = s.row?.slug ? await find( 'post' === s.row.postType ? 'posts' : 'pages', s.row.slug ) : null;
		got ? targets.pages.push( { key: s.key, slug: s.row.slug, title: s.row.title, url: got.link, permalink: got.link, menus: s.row.menus || [], template: s.row.template, row: { ...s.row, id: got.id } } ) : skipped.push( s );
	}
	targets.skipped = skipped;
}

// The page map and its ids for `target`: { rows, idsSite }. `targets` is calibration-targets.json, for the mirror pairs.
export function readRows( repo, client, target, targets = {} ) {
	const file = path.join( repo, 'sites', client, 'build', 'page-map.json' );
	const idsSite = readIdsSite( file );
	return { rows: rowsFor( readPageMap( file ), idsSite, target, targets ), idsSite };
}

// The client whose functional flows live in scripts/parity/flows: the `sites/<client>` folder their own results go to
// (scripts/parity/flows/lib/flow.mjs::flowsOutRoot), so the flows' owner is read from the flows, never named here.
export function flowsClient( outRoot = flowsOutRoot( {} ) ) {
	const parts = path.normalize( outRoot ).split( path.sep );
	const at = parts.lastIndexOf( 'sites' );
	return at >= 0 ? parts[ at + 1 ] ?? null : null;
}
