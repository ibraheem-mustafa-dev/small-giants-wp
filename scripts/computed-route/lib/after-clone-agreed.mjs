// The differences agreed with the owner and the known false readings that the pipeline itself has no use for, each tied to the thing it is about.
//
// data/agreed-everywhere.json holds the rulings that stand for every site, sites/<client>/build/qa/after-clone-agreed.json one site's own.
// (sites/<client>/build/qa/divergences.json is read as well, by `agreed` in after-clone-judge.mjs: the pipeline works from that one too.)
//
// An entry holds only where everything it names holds:
//   side       'draft' | 'clone': the thing is drawn on that side only, so it is taken out thing by thing, before neighbours are joined in one row
//   name       the thing's words                                    on       its block, part and element ("block part ref"), as a pattern
//   line       all the words on its line, read across               notOn    as `on`, and must not match
//   apart      true: there is nothing for it on the other side at all, so it is taken out, with everything in it, before the two sides are paired
//   what       the kind of difference (rows only)                   now      what the clone has (rows only), as a pattern
//   look       true: the ruling is about the thing being there and not about how it looks, so its look is handed to a person (with `side` only)
//   unchecked  true: no ruling but a gap: the clone holds nothing to draw it with yet, so it is left out of the list and handed to a person
//   kind     words, box, field, picture, icon, control …
//   surfaces   the pages it holds for                               numbers  true: the two sides differ in their figures only
//   pence      true: the two sides write one price, with and without ".00"
//   whole      true: the whole page is left out by the ruling, so it is neither opened nor a gap (with `surfaces` only)
//   within     { draft, live }: a part of the page left out by the ruling, as a selector on each side, so nothing in it is read or pressed (with `surfaces`)
// `covers` and `not` are one thing or row each that the entry takes out and that it must leave: the self-test tries both.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { everySite } from './ledger.mjs';

const HERE = path.dirname( fileURLToPath( import.meta.url ) );
const list = ( file ) => {
	try {
		return JSON.parse( readFileSync( file, 'utf8' ) );
	} catch ( e ) {
		if ( 'ENOENT' === e.code ) {
			return [];
		}
		throw new Error( `${ file } cannot be read: ${ e.message }` );
	}
};
export const everywhere = () => everySite( 'comparing' );
export const ofSite = ( siteDir ) => list( path.join( siteDir, 'qa', 'after-clone-agreed.json' ) );

const hit = ( pattern, text ) => ! pattern || new RegExp( pattern, 'iu' ).test( text ?? '' );
const figures = ( v ) => String( v ).replace( /\d[\d,]*(\.\d+)?/g, '#' );
const whole = ( v ) => String( v ).replace( /\.00\b/g, '' );
const holds = ( e, { surface, kind, name, on, line, what, draft, clone } ) =>
	hit( e.surfaces, surface ) && hit( e.kind, kind ) && hit( e.name, name ) && hit( e.on, on ) && ! ( e.notOn && hit( e.notOn, on ) ) && hit( e.line, line ) && hit( e.what, what ) && hit( e.now, clone )
	&& ( ! e.numbers || ( figures( draft ) === figures( clone ) && /\d/.test( draft ) ) )
	&& ( ! e.pence || ( String( draft ) !== String( clone ) && whole( draft ) === whole( clone ) ) );

// The words on a thing's own line, in reading order, as far as they follow one another closely.
export function lineOf( i, items ) {
	if ( 'words' !== i.kind ) {
		return '';
	}
	const level = items.filter( ( o ) => 'words' === o.kind && 'all' !== o.cut && Math.abs( o.y + o.h / 2 - i.y - i.h / 2 ) < 8 ).sort( ( a, b ) => a.x - b.x );
	const at = level.findIndex( ( o ) => o === i || ( Math.abs( o.x - i.x ) < 1 && Math.abs( o.y - i.y ) < 1 ) );
	if ( at < 0 ) {
		return i.name;
	}
	let [ from, to ] = [ at, at ];
	while ( from > 0 && level[ from ].x - level[ from - 1 ].x - level[ from - 1 ].w < 24 ) {
		from--;
	}
	while ( to < level.length - 1 && level[ to + 1 ].x - level[ to ].x - level[ to ].w < 24 ) {
		to++;
	}
	return level.slice( from, to + 1 ).map( ( o ) => o.name ).join( ' ' );
}

// The ruling that leaves a whole page out of the check, or null.
export const leftOut = ( entries, surface ) => entries.find( ( e ) => e.whole && e.surfaces && hit( e.surfaces, surface ) ) ?? null;

// The parts of a page its rulings leave out, beside those the walker leaves out: { cfg, missing }, the walker configuration to read this
// surface by and a line for each part left out.
export function partsOut( entries, surface, cfg ) {
	const here = entries.filter( ( e ) => e.within && hit( e.surfaces, surface ) );
	const exclude = ( side ) => [ ...( cfg.auto?.exclude?.[ side ] ?? [] ), ...here.map( ( e ) => e.within[ side ] ) ];
	return { cfg: here.length ? { ...cfg, auto: { ...cfg.auto, exclude: { draft: exclude( 'draft' ), live: exclude( 'live' ) } } } : cfg, missing: here.map( ( e ) => ( { surface, state: 'one part of the page', width: null, agreed: e.id, why: `left out by a ruling: ${ e.reason }` } ) ) };
}

const about = ( x ) => [ x.block, x.part, x.ref ].filter( Boolean ).join( ' ' );

// { thing( item, side, items ), row( row ) }: the entry that takes it out, or null. The things of one page only (`surface`).
export function agreedOn( entries, surface ) {
	const here = entries.filter( ( e ) => ! e.whole && ! e.within && hit( e.surfaces, surface ) );
	const [ sided, rows ] = [ here.filter( ( e ) => e.side ), here.filter( ( e ) => ! e.side ) ];
	return {
		thing: ( i, side, items = [] ) => {
			const mine = sided.filter( ( e ) => e.side === side || 'either' === e.side );
			return mine.length ? mine.find( ( e ) => holds( e, { surface, kind: i.kind, name: i.name, on: about( i.id ?? {} ), line: e.line ? lineOf( i, items ) : '' } ) ) ?? null : null;
		},
		row: ( r ) => rows.find( ( e ) => holds( e, { surface, kind: r.kind, name: r.name, on: about( r ), line: r.name, what: r.what, draft: r.draft, clone: r.clone } ) ) ?? null,
	};
}
