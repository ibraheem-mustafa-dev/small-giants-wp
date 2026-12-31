// What Apply's last pass (apply-space.mjs) decides about its rules together: which of them stay once every view is read with all of them
// on the page, which ones a reading of the written page speaks against, and which block is no part of the pass because the owner has
// left it out of the clone.
import fs from 'node:fs';
import path from 'node:path';
import { DRAWN_PX } from '../../parity/lib/visitor-diff.mjs';
import { resolveFinder } from '../../parity/lib/collect.mjs';

// The measures of one view that stand further from the draft than on the page without the pass, as [ { key, id } ]. A space over `most` is
// a layout or a wrong pairing, which says nothing about a rule.
export const worseThan = ( none, now, most ) => Object.entries( none ).flatMap( ( [ key, was ] ) => Object.entries( was )
	.filter( ( [ id, n ] ) => ! ( /^(gap|inset)/.test( id ) && n > most ) && ! ( ( now[ key ]?.[ id ] ?? Infinity ) <= n + DRAWN_PX ) )
	.map( ( [ id ] ) => ( { key, id } ) ) );

// All kept rules of one width together in every view, as the block will print them. A view that stands worse than the page without the
// pass loses the one rule whose absence leaves the fewest measures worse, until none is worse or no single rule explains it. Every view is
// read again until a round drops nothing, so `off` always holds the rules that stay; a round only takes rules away, so it ends.
// `views( visit )` opens the views; `read( pages, rules )` resolves { key: { id: distance } }. Resolves the rules that stay and, for the
// check after the write, what every view reads with exactly those: { rules, off: { view: distances } }.
// Where no single rule explains what stands worse, the rules the pressed states added are all left out and the others are judged
// again without them, so a pressed state never leaves a page further out than the pass without it.
export async function keepTogether( { views, rules, read, most, log = () => {} } ) {
	let stuck = false;
	let kept = rules;
	let off;
	let before;
	do {
		before = kept.length;
		off = {};
		await views( async ( { draft, live, view } ) => {
			const pages = { draft, live, view };
			const none = await read( pages, [] );
			let now = await read( pages, kept );
			let worse = worseThan( none, now, most );
			while ( worse.length ) {
				let best = null;
				// The rules of the blocks that stand worse are asked first.
				const own = new Set( worse.map( ( w ) => w.key ) );
				for ( const rule of [ ...kept ].sort( ( a, b ) => own.has( b.key ) - own.has( a.key ) ) ) {
					const left = await read( pages, kept.filter( ( r ) => r !== rule ) );
					const still = worseThan( none, left, most );
					if ( still.length < ( best?.still ?? worse ).length ) {
						best = { rule, left, still };
					}
					if ( best && ! best.still.length ) {
						break;
					}
				}
				if ( ! best ) {
					log( view, `${ worse.length } measures stand worse than without the pass and no single rule explains it: ${ worse.slice( 0, 3 ).map( ( w ) => `${ w.key } ${ w.id }` ).join( ', ' ) }` );
					stuck = true;
					break;
				}
				const { rule } = best;
				log( view, `${ rule.key }: ${ rule.selector }{${ rule.prop }:${ rule.value }} is dropped, it leaves ${ worse.length - best.still.length } measures worse here` );
				kept = kept.filter( ( r ) => r !== rule );
				[ now, worse ] = [ best.left, best.still ];
			}
			off[ view ] = now;
		} );
	} while ( kept.length < before );
	const unpressed = rules.filter( ( r ) => ! /^(opened |signed in$)/.test( r.view ?? '' ) );
	if ( stuck && unpressed.length < rules.length ) {
		log( 'every view', `the ${ rules.length - unpressed.length } rules the pressed states added are left out: the check gave up with them in place` );
		return keepTogether( { views, rules: unpressed, read, most, log } );
	}
	return { rules: kept, off };
}

// The rules of one block that failed readings of the written page speak against: a reading names the rule that closed exactly it, and
// every rule closed on a part it measures, in the same view. `results`: judgeSpaces's [ { width, view, prop } ]; a rule's `on` holds its
// parts by their element's number on each side (apply-space.mjs::spaceRead).
export function rulesNamed( rules, results ) {
	const parts = ( id ) => {
		const [ , look ] = /^(\d+):/.exec( id ) ?? [];
		return look ? { d: [], c: [ Number( look ) ] } : { d: ( id.match( /\d+/g ) ?? [] ).map( Number ), c: [] };
	};
	return rules.filter( ( rule ) => results.some( ( r ) => {
		if ( String( rule.width ) !== String( r.width ) || rule.view !== r.view ) {
			return false;
		}
		const of = parts( r.prop );
		return rule.id === r.prop || [ 'd', 'c' ].some( ( side ) => of[ side ].some( ( n ) => rule.on?.[ side ]?.includes( n ) ) );
	} ) );
}

// The parts of a surface the owner has a builder of his own for, which the clone leaves out (page-map.json): [ { tag, label } ].
export function leftOutIn( build, surface ) {
	const file = path.join( build, 'page-map.json' );
	const map = fs.existsSync( file ) ? JSON.parse( fs.readFileSync( file, 'utf8' ) ) : [];
	return ( Array.isArray( map ) ? map : [] ).filter( ( row ) => surface === row.slug ).flatMap( ( row ) => row.parts ?? [] )
		.filter( ( p ) => 'builder' === p.kind ).map( ( p ) => ( { tag: /<([a-z][\w-]*)/i.exec( p.draftId ?? '' )?.[ 1 ]?.toLowerCase() ?? '*', label: p.label } ) );
}

// The blocks a draft page draws in those parts: for each part, the smallest measured block holding all its controls, with the blocks in it.
export async function leftOutOf( page, { parts, roots } ) {
	const keys = ! parts.length ? [] : await page.evaluate( ( { wanted, finders, resolveSrc } ) => {
		// eslint-disable-next-line no-new-func
		const resolve = new Function( `return ${ resolveSrc }` )();
		const said = ( e ) => e.textContent.replace( /\s+/g, ' ' ).trim().toLowerCase();
		const drawn = finders.map( ( f ) => ( { key: f.key, e: resolve( f.finder ) } ) ).filter( ( f ) => f.e );
		return wanted.flatMap( ( { tag, label } ) => {
			const part = [ ...document.querySelectorAll( tag ) ].filter( ( e ) => [ ...e.querySelectorAll( 'h1,h2,h3,h4,h5,h6' ) ].some( ( h ) => said( h ) === String( label ).trim().toLowerCase() ) ).at( -1 );
			const controls = part ? [ ...part.querySelectorAll( 'button,input,select,textarea' ) ] : [];
			const holder = controls.length ? drawn.filter( ( f ) => part.contains( f.e ) && controls.every( ( k ) => f.e.contains( k ) ) ).sort( ( a, b ) => a.e.contains( b.e ) - b.e.contains( a.e ) )[ 0 ] : null;
			return holder ? drawn.filter( ( f ) => holder.e.contains( f.e ) ).map( ( f ) => f.key ) : [];
		} );
	}, { wanted: parts, finders: roots.map( ( r ) => ( { key: r.key, finder: r.draft } ) ), resolveSrc: resolveFinder.toString() } );
	return new Set( keys );
}
