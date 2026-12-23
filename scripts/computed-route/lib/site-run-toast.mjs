// The toast stage of a site run (Spec 48 FR-48-87, EC-027): the draft's add-to-bag message read into the site's toast look and words, after
// the builds and before the Solves and applies. The toast is one page-level element the whole site shares (assets/toast/toast.css reads
// `settings.custom.toast.*`; the words are the `addedToBag` key of the `sgs_cart_line_summary` option), so it belongs to no surface: the
// stage reads the draft only, writes no site, and leaves the same three files the standalone toast-read.mjs does in the run folder.
//   toastPlan       pure: whether the run takes the stage, and the draft pages to look for the message on (one per draft file)
//   toastOf         pure: the reads at each width as { tokens, words, notes, unmapped } (the first width's tokens are the site's)
//   writeToastFiles the run folder's `theme-snapshot.patch.json`, `site-options.json` and `toast-read.json`
//   runToastStage   finds the first page whose add button shows a message, reads it at every width and writes the files
import fs from 'node:fs';
import path from 'node:path';
import { toastTokens } from './draft-toast.mjs';
import { roleOfRow } from './skeleton-commerce-region.mjs';

export const TOAST = 'toast';

// Whether the client has a basket, checkout, account, shop or product surface: a row of its page map that plays a commerce role
// (lib/skeleton-commerce-region.mjs::roleOfRow) or is a product. A client with none (a brochure site) has no add-to-bag message to read.
export const hasShop = ( rows ) => ( rows || [] ).some( ( r ) => roleOfRow( r ) || 'product' === r?.postType );
const WIDTHS = [ 1440, 768, 375 ];

// The plan of one run. `asked`: whether --stages names the stage; `rows`: the client's page map; `surfaces`: its surfaces.json; `keys`: the
// surfaces the run covers. Returns { none: { reason, na } } when the stage has nothing to run, else { pages: [ { key, entry } ] }: the first
// surface of each draft page the run covers, in the run's order.
export function toastPlan( { asked = true, rows, surfaces, keys } ) {
	if ( ! asked ) {
		return { none: { reason: 'not in --stages', na: false } };
	}
	if ( ! hasShop( rows ) ) {
		return { none: { reason: 'the client has no basket, checkout, account, shop or product surface in its page map, so its draft has no add-to-bag message', na: true } };
	}
	const seen = new Set();
	const pages = [];
	for ( const key of keys ) {
		const entry = surfaces[ key ];
		const page = entry?.draftDir ? `${ entry.draftDir }|${ entry.draftIndex }` : null;
		if ( page && ! seen.has( page ) ) {
			seen.add( page );
			pages.push( { key, entry } );
		}
	}
	return pages.length ? { pages } : { none: { reason: 'the run covers no surface with a draft page', na: true } };
}

// The site's toast from the reads at each width ({ [width]: { found, read, why } }): the first width's tokens and words, with a note where
// another width reads differently (a toast has one look). `widths`: the widths in the order they were read.
export function toastOf( { reads, widths = WIDTHS, snapshot = null } ) {
	const first = reads[ widths[ 0 ] ];
	const result = first?.found ? toastTokens( { read: first.read, snapshot } ) : { tokens: {}, words: null, notes: [ `the draft's add-to-bag message could not be read: ${ first?.why }` ], unmapped: [] };
	for ( const w of widths.slice( 1 ) ) {
		const other = reads[ w ]?.found ? toastTokens( { read: reads[ w ].read, snapshot } ) : null;
		const differs = other && JSON.stringify( other.tokens ) !== JSON.stringify( result.tokens );
		differs && result.notes.push( `at ${ w }px the toast reads differently from ${ widths[ 0 ] }px (${ JSON.stringify( other.tokens ) }): the tokens are site-wide, so the first width's are written` );
	}
	return result;
}

// Writes the run folder's files: the tokens as the snapshot patch the theme extractor lays over the client's snapshot (`--patch`), the words
// as the option file `site-build.mjs --promote-options` promotes, and every width's read. A file whose content the read did not give is not
// written. Returns the file names written.
export function writeToastFiles( { out, reads, result } ) {
	fs.mkdirSync( out, { recursive: true } );
	const json = ( name, value, indent = 2 ) => {
		fs.writeFileSync( path.join( out, name ), `${ JSON.stringify( value, null, indent ) }\n` );
		return name;
	};
	return [
		Object.keys( result.tokens ).length ? json( 'theme-snapshot.patch.json', { settings: { custom: { toast: result.tokens } } } ) : null,
		result.words ? json( 'site-options.json', { option: 'sgs_cart_line_summary', records: [ 'draft add-to-bag message' ], value: { addedToBag: result.words } } ) : null,
		json( 'toast-read.json', { reads, ...result }, 1 ),
	].filter( Boolean );
}

// Looks for the message on each page in turn at the widest width, and on the first page that shows one reads it at every width and writes
// the files. `pages`: [ { key, url } ]; `readToast( { draft, widths } )` resolves { [width]: { found, read, why } } (toast-read.mjs::readToast).
// Returns { found: false, notes, tried } when no page shows a message, else { found: true, key, files, result, reads }.
export async function runToastStage( { pages, readToast, out, snapshot = null, widths = WIDTHS } ) {
	const tried = [];
	for ( const page of pages ) {
		const probe = await readToast( { draft: page.url, widths: [ widths[ 0 ] ] } );
		tried.push( page.key );
		if ( ! probe[ widths[ 0 ] ]?.found ) {
			continue;
		}
		const reads = await readToast( { draft: page.url, widths } );
		const result = toastOf( { reads, widths, snapshot } );
		return { found: true, key: page.key, files: writeToastFiles( { out, reads, result } ), result, reads };
	}
	return { found: false, tried, notes: [ `no draft page showed an add-to-bag message after its add button was pressed (looked at ${ tried.join( ', ' ) })` ] };
}
