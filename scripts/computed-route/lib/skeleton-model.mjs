// The skeleton writer's reading of an inventory (lib/skeleton-inventory.mjs): the element tree, which elements are parts of
// another (a glyph and everything in it, an element never shown), the words and links an element carries, whether a run of
// siblings is stacked. Pure functions over the inventory JSON, so they run offline.
import { judgedWidth } from './per-width.mjs';
import fs from 'node:fs';
import { parseTplKey } from './fill-skeleton.mjs';
import { fingerprintOf } from './identity.mjs';
import { revealId } from './reveal-merge.mjs';

const ws = ( s ) => String( s ?? '' ).replace( /\s+/g, ' ' ).trim();
// The most characters of an element's rendered text (`allText`) the inventory keeps (lib/skeleton-inventory.mjs::collect): a
// reader comparing words with it compares only that many.
export const ALL_TEXT_CAP = 120;
// The smallest drawn side, px, at which a named svg is a picture of its own (data/skeleton-decisions.json rules.drawing).
const DRAWING_MIN_SIDE = JSON.parse( fs.readFileSync( new URL( '../data/skeleton-decisions.json', import.meta.url ), 'utf8' ) ).rules.drawing.minSide;

export function inventoryModel( inventory ) {
	// The model's own list: addRecords puts the elements a draft state shows into it, and the inventory's `elements` stay as they are.
	const els = [ ...inventory.elements ];
	const byKey = Object.fromEntries( els.map( ( e ) => [ e.key, e ] ) );
	const revealed = inventory.revealed || [];
	// The children of an element only a state shows are that state's own.
	const kids = ( e ) => ( e.reveal && byKey[ e.key ] !== e ? revealed.filter( ( c ) => c.parentKey === e.key && revealId( c.reveal ) === revealId( e.reveal ) ) : els.filter( ( c ) => c.parentKey === e.key ) );
	const inSvg = ( e ) => {
		for ( let p = byKey[ e.parentKey ]; p; p = byKey[ p.parentKey ] ) {
			if ( 'svg' === p.tag ) {
				return true;
			}
		}
		return false;
	};
	const shownAnywhere = ( e ) => Object.values( e.visible ).some( Boolean );
	// A link, a button or anything with a button's role at or above the element.
	const inControl = ( e ) => !! e && ( 'a' === e.tag || 'button' === e.tag || 'button' === e.attrs?.role || inControl( byKey[ e.parentKey ] ) );
	// A drawing that is content rather than a part: an svg the draft names as a picture (role=img and a label), larger than an
	// icon at some width, outside every control.
	const isDrawing = ( e ) => 'svg' === e.tag && 'img' === e.attrs?.role && !! ws( e.attrs[ 'aria-label' ] ) && ! inSvg( e ) && ! inControl( e )
		&& Object.entries( e.box || {} ).some( ( [ w, b ] ) => e.visible?.[ w ] && Math.min( b?.w ?? 0, b?.h ?? 0 ) >= DRAWING_MIN_SIDE );
	// Part of its parent rather than a block: an svg and everything in it, or an element never shown at any width (a br).
	const isPart = ( e ) => ( 'svg' === e.tag && ! isDrawing( e ) ) || inSvg( e ) || ! shownAnywhere( e );
	// The widest width an element renders at (1440, else 768, else 375), the width its own classification is read at.
	const refWidth = ( e ) => [ 1440, 768, 375 ].find( ( w ) => e?.visible?.[ w ] ) ?? null;
	// A child that does not render where its parent does (an sc-if on a width: a label shown only on a phone): an alternative
	// of its parent, never part of what the parent is classified on.
	const widthOnly = ( c ) => {
		const ref = refWidth( byKey[ c.parentKey ] );
		return null !== ref && ! c.visible?.[ ref ] && shownAnywhere( c );
	};
	const blockKids = ( e ) => kids( e ).filter( ( c ) => ! isPart( c ) && ! widthOnly( c ) );
	const widthKids = ( e ) => kids( e ).filter( ( c ) => ! isPart( c ) && widthOnly( c ) );
	// The widths an element renders at, as the 375, 768 and 1440 it is visible at.
	const shownAt = ( e ) => [ 375, 768, 1440 ].filter( ( w ) => e.visible?.[ w ] );
	const words = ( e ) => ws( e.words );
	// The element's own text with its never-shown br children kept as <br>, read from the annotated source.
	const textWithBreaks = ( e ) => ws( ( e.snippet || '' ).replace( /^<[^>]*>/, '' ).replace( /<\/[a-z]+>\s*$/i, '' ).replace( /<br[^>]*>/gi, '<br>' ).replace( /<(?!br>)[^>]+>/g, '' ) );
	// The element's own words, with its line breaks where the source holds nothing but them (a child's words are never its own).
	const ownWords = ( e ) => {
		const broken = textWithBreaks( e );
		return broken.includes( '<br>' ) && broken.replace( /<br>/g, '' ).replace( /\s/g, '' ) === words( e ).replace( /\s/g, '' ) ? broken : words( e );
	};
	// The draft's own placeholders in the element's opening tag and own text ({{ phone }}), not those of its children.
	const placeholders = ( e ) => {
		const first = /^<[^>]*>/.exec( e.snippet || '' )?.[ 0 ] || '';
		const own = ( e.snippet || '' ).slice( first.length ).replace( /<[^>]*data-dc-tpl[^>]*>[\s\S]*$/, '' );
		return [ ...( first + own ).matchAll( /\{\{\s*[^}]+?\s*\}\}/g ) ].map( ( m ) => m[ 0 ].replace( /\s+/g, ' ' ) );
	};
	const box = ( e ) => e.box?.[ judgedWidth( e ) ] || null;
	// An element of a record branch (Spec 48 FR-48-116) is measured on another record's page, so its box says nothing about
	// where its siblings sit: it takes part only among the elements read with it.
	const readWith = ( e ) => e.branch?.record ?? null;
	// Whether the elements sit one above the next (each starts at or below the previous one's bottom edge).
	const stacked = ( list ) => list.filter( ( e ) => readWith( e ) === readWith( byKey[ e.parentKey ] || e ) ).every( ( e, i, own ) => {
		const a = i ? box( own[ i - 1 ] ) : null;
		const b = box( e );
		return ! i || ( a && b && b.y >= a.y + a.h - 1 );
	} );
	const isTextLink = ( e ) => 'a' === e.tag && !! words( e ) && ! blockKids( e ).length;
	const isIconLink = ( e ) => 'a' === e.tag && ! words( e ) && kids( e ).some( ( k ) => 'svg' === k.tag );
	// The slot of an element in the draft's own naming: the copy of its tag among its parent's block children.
	const childIndex = ( e ) => blockKids( byKey[ e.parentKey ] || { key: null } ).indexOf( e );
	// The fingerprint Fill's origin map keeps (lib/identity.mjs::fingerprintOf): tag, class, a hash of the style attribute (only a hash, never a value), the ancestor tags, a hash of the element's own words and its template line.
	const fingerprint = ( e ) => fingerprintOf( e, byKey );
	// The elements only a draft state shows (the inventory's `revealed`, each with the state in `reveal`), and the way to put the ones a
	// widget rule takes (a tab's panel) into the model: after `after` (an element key) and everything under it, in the order given.
	// A record whose key an element of the model already has is left out and returned, since a key names one element in the model.
	const addRecords = ( records, after = null ) => {
		const have = records.filter( ( r ) => ! byKey[ r.key ] );
		const under = ( e, key ) => {
			for ( let x = e; x; x = byKey[ x.parentKey ] ) {
				if ( x.key === key ) {
					return true;
				}
			}
			return false;
		};
		let at = null === after ? els.length - 1 : els.findIndex( ( e ) => e.key === after );
		while ( null !== after && at >= 0 && els[ at + 1 ] && under( els[ at + 1 ], after ) ) {
			at++;
		}
		els.splice( at < 0 ? els.length : at + 1, 0, ...have );
		have.forEach( ( r ) => ( byKey[ r.key ] = r ) );
		return { added: have, skipped: records.filter( ( r ) => ! have.includes( r ) ) };
	};
	return { uaPadding: inventory.uaPadding, els, byKey, revealed, addRecords, kids, isDrawing, isPart, blockKids, widthKids, widthOnly, shownAt, words, textWithBreaks, ownWords, placeholders, box, stacked, isTextLink, isIconLink, childIndex, fingerprint, root: els.find( ( e ) => 0 === e.depth ) || els[ 0 ], tplFinder: ( e ) => ( parseTplKey( e.key ) ? { tpl: e.key } : null ) };
}
