// A site's register may rule the draft's words (Spec 48 FR-48-137): an entry holding `wording`, in one of two shapes.
//   { draft, written }  the draft's own source text, and what is written in its place ("" leaves it out).
//   { fill, answer }    a text the draft's code fills, and what stands in the clone: 'keep' (its rendered words) or 'data' (real data).
// A `draft` ruling is applied where the draft is read (lib/text-colour-ruling.mjs::ruleDraftText), so no reader holds a rule of its own.

import fs from 'node:fs';

// The `property` of a register entry holding `wording`.
const WORDING = 'wording';
const ANSWERS = [ 'keep', 'data' ];
const filled = ( v ) => 'string' === typeof v && '' !== v.trim();

// What is wrong with an entry's `wording`, one line each.
export function wordingProblems( entry ) {
	const w = entry.wording;
	if ( undefined === w ) {
		return [];
	}
	const out = [];
	const words = undefined !== w?.draft;
	if ( words === ( undefined !== w?.fill ) ) {
		out.push( `entry ${ entry.id } wording needs exactly one of draft or fill` );
	} else if ( words && ( ! filled( w.draft ) || 'string' !== typeof w.written ) ) {
		out.push( `entry ${ entry.id } wording.draft must be the draft's text and wording.written the words written in its place ("" leaves it out)` );
	} else if ( ! words && ( ! String( w.fill ).includes( '{{' ) || ! ANSWERS.includes( w.answer ) ) ) {
		out.push( `entry ${ entry.id } wording.fill must be a text the draft's code fills and wording.answer one of ${ ANSWERS.join( ', ' ) }` );
	}
	// No CSS property is named so, and no reader matching entries by property takes this one.
	if ( WORDING !== entry.property || '*' !== entry.node ) {
		out.push( `entry ${ entry.id } holds wording, so its property must be "${ WORDING }" and its node "*"` );
	}
	return out;
}

// The register's word rulings as [ draft text, written text ] pairs, the longest draft text first.
export const wordingRules = ( entries ) => entries.filter( ( e ) => undefined !== e.wording?.draft ).map( ( e ) => [ e.wording.draft, e.wording.written ] );

// A note to whoever builds the site (data/skeleton-decisions.json briefOnlyLines `swap-note`) is no part of the design: an element
// holding nothing but such a note is emptied and not displayed in the draft as read, so no reader measures its words or the room it
// takes. The element itself stays: every later element keeps its template number, which site records name. Rules, as above.
const BRIEF_ONLY = JSON.parse( fs.readFileSync( new URL( '../../computed-route/data/skeleton-decisions.json', import.meta.url ), 'utf8' ) ).briefOnlyLines;
const NOTE = BRIEF_ONLY.find( ( l ) => 'swap-note' === l.id );
const isNote = ( text ) => NOTE.patterns.some( ( p ) => new RegExp( p, NOTE.flags ).test( text ) );
const LEAF = /<(p|div|span|small|em|figcaption)\b([^<>]*)>([^<>{}]*)<\/\1>/g;
// An opening tag's attributes with `display:none` as its one display declaration.
const hidden = ( style ) => [ ...style.split( ';' ).filter( ( d ) => d.trim() && ! /^\s*display\s*:/.test( d ) ), 'display:none' ].join( ';' );
const undisplayed = ( attrs ) => ( /\sstyle="/.test( attrs )
	? attrs.replace( /(\sstyle=")([^"]*)"/, ( all, open, style ) => `${ open }${ hidden( style ) }"` )
	: `${ attrs } style="display:none"` );
export const noteRules = ( markup ) => [ ...markup.matchAll( LEAF ) ].filter( ( m ) => isNote( m[ 3 ] ) ).map( ( [ element, tag, attrs ] ) => [ element, `<${ tag }${ undisplayed( attrs ) }></${ tag }>` ] );

// A draft file's text with every ruled text written as ruled, in one pass so written words are never ruled again.
export function ruleWords( text, rules ) {
	if ( ! rules.length ) {
		return text;
	}
	const written = new Map( rules );
	// The longest first, so a ruled text holding another is ruled whole.
	const found = new RegExp( [ ...written.keys() ].sort( ( a, b ) => b.length - a.length ).map( ( draft ) => draft.replace( /[.*+?^${}()|[\]\\]/g, '\\$&' ) ).join( '|' ), 'g' );
	return text.replace( found, ( draft ) => written.get( draft ) );
}

// The texts the draft's code fills that a skeleton saves as fixed words (a handover row's `fills`) and no register entry answers.
export function unansweredFills( tree, entries ) {
	const answered = new Set( entries.map( ( e ) => e.wording?.fill ).filter( Boolean ) );
	const out = new Set();
	const walk = ( node ) => {
		if ( node && 'object' === typeof node ) {
			( node.fills ?? [] ).forEach( ( text ) => answered.has( text ) || out.add( text ) );
			Object.values( node ).forEach( walk );
		}
	};
	walk( tree );
	return [ ...out ];
}
