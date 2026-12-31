// Draft buttons no inventory reading covers (Spec 48 FR-48-7). Such a button reaches the clone with no measured
// value of its own, so its saved look is its token's; the run names each one instead of leaving that unsaid.
//
// Button-like: a <button>, an element with role="button", a link or span whose written style has both padding and a
// ground or border, and the import of a component that draws one of these. A link styled only through a script value
// (`style="{{ x }}"`) has no written style to judge, so it is not counted.

const attr = ( el, name ) => ( el.attrs || [] ).find( ( [ n ] ) => n === name )?.[ 1 ] ?? '';

const declarations = ( style ) => String( style ).split( ';' ).map( ( d ) => [ d.slice( 0, d.indexOf( ':' ) ).trim().toLowerCase(), d.slice( d.indexOf( ':' ) + 1 ).trim() ] );

const NOTHING = /^(0(px)?(\s|$)|none|transparent|initial|unset)/;

function boxed( el ) {
	const all = declarations( attr( el, 'style' ) );
	const ground = all.some( ( [ p, v ] ) => /^(background(-color|-image)?|border(-top|-bottom|-left|-right)?(-width|-style|-color)?)$/.test( p ) && ! NOTHING.test( v ) );
	const padded = all.some( ( [ p, v ] ) => p.startsWith( 'padding' ) && ! /^(0(px)?\s*)+$/.test( v ) );
	return ground && padded;
}

const isButton = ( el ) => 'button' === el.tag || 'button' === attr( el, 'role' ) || ( [ 'a', 'span' ].includes( el.tag ) && boxed( el ) );

// A component whose outermost elements (under conditions only) are buttons or links, one of them a button: its import
// is a button. A header or card that merely holds buttons is not.
function isButtonComponent( elements ) {
	const at = new Map( elements.map( ( e ) => [ e.n, e ] ) );
	const condition = ( e ) => e.tag.startsWith( 'sc-' );
	const outermost = ( e ) => {
		let up = at.get( e.parent );
		while ( up && condition( up ) ) {
			up = at.get( up.parent );
		}
		return ! up || 'x-dc' === up.tag;
	};
	const tops = elements.filter( ( e ) => ! e.inHelmet && ! condition( e ) && ! [ 'x-dc', 'helmet', 'link', 'style', 'script' ].includes( e.tag ) && outermost( e ) );
	return tops.some( isButton ) && tops.every( ( e ) => isButton( e ) || 'a' === e.tag );
}

// The `component:tpl` of every element an inventory holds as visible at some width, at the opening state (`elements`) or in
// a state a click reaches (`revealed`). `served` is the component of the
// file the page was served from, which the inventory calls `Root`. A key's `Component@tpl` step is the import that drew
// the elements below it, so that import is read too.
export function readKeys( inventory, served ) {
	const named = ( c ) => ( 'Root' === c ? served : c );
	const keys = [];
	for ( const e of [ ...inventory.elements, ...( inventory.revealed || [] ) ] ) {
		if ( e.visible && ! Object.values( e.visible ).some( Boolean ) ) {
			continue;
		}
		keys.push( `${ named( e.template ) }:${ e.tpl }` );
		const steps = String( e.key ).split( '>' );
		for ( let i = 1; i < steps.length; i++ ) {
			const at = steps[ i ].match( /@(\d+)/ );
			at && keys.push( `${ named( steps[ i - 1 ].split( /[@/]/ )[ 0 ] ) }:${ at[ 1 ] }` );
		}
	}
	return keys;
}

// `sources` is the census' component list; `read` is the set of `component:tpl` any surface's inventory holds.
export function unreadButtons( { sources, read } ) {
	const elements = ( s ) => s.stamped?.elements || [];
	const drawsButtons = new Set( sources.filter( ( s ) => isButtonComponent( elements( s ) ) ).map( ( s ) => s.component ) );
	const out = [];
	for ( const s of sources ) {
		for ( const el of elements( s ) ) {
			const imported = 'dc-import' === el.tag && drawsButtons.has( attr( el, 'name' ) );
			if ( el.inHelmet || ( ! imported && ! isButton( el ) ) || read.has( `${ s.component }:${ el.n }` ) ) {
				continue;
			}
			const name = String( el.words || '' ).trim() || attr( el, 'aria-label' ) || attr( el, 'label' ) || `<${ el.tag }>`;
			out.push( { component: s.component, tpl: String( el.n ), name } );
		}
	}
	return out;
}
