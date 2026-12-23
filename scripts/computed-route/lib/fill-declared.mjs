// Declared values for Fill (Spec 48 FR-48-8, code first): what the draft's code sets on each target, beyond Fill's own
// property list. readDraft reads every author-declared longhand from Chrome's matched styles
// (scripts/parity/lib/devtools.mjs::declaredValues with every name); this module picks the ones Fill must also judge
// (`extraProps`) and reads their rendered values in the page (`readExtras`), so a property the draft authors is read
// from its code and confirmed by its render, never dropped because it is not on the list.

import { createRequire } from 'module';

// mdn-data's property list: a shorthand's `computed` is the list of longhands it sets.
const MDN = createRequire( import.meta.url )( 'mdn-data/css/properties.json' );
export const isShorthand = ( p ) => Array.isArray( MDN[ p ]?.computed ) && MDN[ p ].computed.some( ( l ) => l !== p );

// A CSS-wide keyword states the property's default (an implied longhand of a shorthand reads `initial`): nothing to
// write unless the block overrides it, which the block's calibrated default shows.
export const CSS_WIDE = /^(?:initial|inherit|unset|revert|revert-layer)$/i;
// Motion timings belong to the motion writer (lib/fill-motion.mjs), which reads them from the animation inventory.
const MOTION = /^(?:transition|animation)(?:-|$)/;

// The properties whose rendered value is a used value (CSSOM's resolved value: the laid-out size or offset), so a
// rendered pixel figure is never the draft's intent: they are written only from a declared value the code states.
// `width` keeps its own rule (lib/fill-resolve-element.mjs, usedValueTarget) and the column tracks theirs (the computed tracks
// read as ratios, lib/normalise.mjs::tracksSetting).
export const USED_VALUE = [ 'height', 'top', 'right', 'bottom', 'left', 'grid-template-rows' ];

// The declared properties of one target that Fill does not read already: { prop: declared } (motion timings, CSS-wide
// keywords and shorthands left out: a shorthand is read through its longhands, and one written with var() reaches
// Chrome without them). `read` is Fill's own list (lib/fill-read.mjs::PROPS).
export function extraProps( declared, read ) {
	return Object.fromEntries( Object.entries( declared || {} ).filter( ( [ p, v ] ) => ! read.includes( p ) && ! MOTION.test( p ) && ! isShorthand( p ) && ! CSS_WIDE.test( String( v ).trim() ) ) );
}

// The properties to read rendered beside a target's snapshot at one width: every one its code declares (extraProps) that
// the snapshot holds no value for. A property of Fill's list the collector reads only in some layouts (`left` and `top`
// only on an absolutely or fixed positioned element) is read here when the code declares it anyway (a sticky `top`).
// styles: the snapshot's styles; read: Fill's own list.
export const unreadDeclared = ( declared, styles, read ) => extraProps( declared, read.filter( ( p ) => undefined !== styles?.[ p ] ) );

// The extra properties a target's code declares at some read width but whose rendered value is not read at another:
// { id: { width: [prop] } }. result: lib/fill-read.mjs::readDraft's result so far; read: Fill's own list.
export function missingExtras( result, read, widths ) {
	const out = {};
	const union = {};
	for ( const w of widths ) {
		for ( const [ id, declared ] of Object.entries( result.declared?.[ w ] || {} ) ) {
			Object.keys( extraProps( declared, read ) ).forEach( ( p ) => ( union[ id ] ??= new Set() ).add( p ) );
		}
	}
	for ( const [ id, props ] of Object.entries( union ) ) {
		for ( const w of widths ) {
			const snap = result.widths?.[ w ]?.[ id ];
			const lack = snap && ! snap.missing ? [ ...props ].filter( ( p ) => undefined === snap.styles?.[ p ] ) : [];
			if ( lack.length ) {
				( out[ id ] ??= {} )[ w ] = lack;
			}
		}
	}
	return out;
}

// In-page: the rendered value of each extra property of each job's element: { id: { prop: value } }.
function computedOf( [ list, resolveSrc ] ) {
	// eslint-disable-next-line no-new-func
	const resolve = new Function( `return (${ resolveSrc });` )();
	const out = {};
	for ( const { id, finder, props } of list ) {
		const el = resolve( finder );
		if ( el ) {
			const cs = getComputedStyle( el );
			out[ id ] = Object.fromEntries( props.map( ( p ) => [ p, cs.getPropertyValue( p ).trim() ] ) );
		}
	}
	return out;
}

// The rendered values of every target's extra properties at the page's current width. jobs: [{ id, finder }];
// extras: { id: { prop: declared } }. Returns { id: { prop: rendered } }.
export async function readExtras( page, jobs, extras, resolveSrc ) {
	const list = jobs.filter( ( j ) => Object.keys( extras[ j.id ] || {} ).length ).map( ( j ) => ( { id: j.id, finder: j.finder, props: Object.keys( extras[ j.id ] ) } ) );
	return list.length ? page.evaluate( computedOf, [ list, resolveSrc ] ) : {};
}

// The draft value Fill judges for a used-value property: the declared value where the code states a plain length or
// percentage, never the rendered pixels; null when the code states none at that width (a keyword, a calc, a variable).
export function usedValueDraft( declared ) {
	const v = String( declared ?? '' ).trim();
	return /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:px|%|rem|em|vh|vw)$/.test( v ) || '0' === v ? v : null;
}

// A used-value property's draft per width: { draft, notPlain }. `draft` keeps the widths whose code states a plain
// value; `notPlain` lists the widths whose code states another form (a keyword such as auto, a track list, calc()), so
// the caller names them rather than writing pixels or dropping them unseen. A width the code states nothing at keeps the
// block's default. declaredAt(width) → the declared value there.
export function usedValueDrafts( draft, declaredAt ) {
	const out = { draft: {}, notPlain: [] };
	for ( const w of Object.keys( draft ) ) {
		const declared = declaredAt( w );
		const plain = usedValueDraft( declared );
		if ( null !== plain ) {
			out.draft[ w ] = plain;
		} else if ( null != declared && ! CSS_WIDE.test( String( declared ).trim() ) && 'auto' !== String( declared ).trim() ) {
			out.notPlain.push( { width: Number( w ), declared } );
		}
	}
	return out;
}

// Chrome snaps a border or outline width to whole pixels at computed-value time (1.5px reads 1px, 0.5px reads 1px) at
// every device scale, so the width a draft states is taken from its declared value. `declaredLine` returns the declared
// width where it is a fraction of a px and the computed value is that width snapped, else the computed value as read.
// Self-contained: the in-page readers run its source.
export function declaredLine( prop, computed, declared ) {
	if ( ! /^(?:border-(?:top|right|bottom|left)|outline|column-rule)-width$/.test( prop ) ) {
		return computed;
	}
	const stated = /^\s*(?:calc\(\s*)?(\d*\.?\d+)px(?:\s*\))?\s*$/i.exec( String( declared ?? '' ) );
	const px = stated ? Number( stated[ 1 ] ) : 0;
	return px > 0 && ! Number.isInteger( px ) && parseFloat( computed ) === Math.max( 1, Math.floor( px ) ) ? `${ px }px` : computed;
}

// The computed styles of one element with each line width read as declared (declaredLine): `styles` is changed in place
// and returned. declared: { prop: value } as parity/lib/devtools.mjs::declaredValues reads it.
export function declaredLines( styles, declared ) {
	for ( const p of Object.keys( styles || {} ) ) {
		const value = declaredLine( p, styles[ p ], declared?.[ p ] );
		value !== styles[ p ] && ( styles[ p ] = value );
	}
	return styles;
}

// In-page, for the readers that hold no devtools session: the same rule, the declared width taken from the element's
// inline style, else the last stylesheet rule that matches it and states one (the longhand, else the px a shorthand
// opens with: a shorthand written with var() has no longhands). lineSrc: declaredLine's source.
export function lineStylesInPage( el, styles, lineSrc ) {
	// eslint-disable-next-line no-new-func
	const line = new Function( `return (${ lineSrc });` )();
	const rules = [];
	const walk = ( list ) => {
		for ( const r of list ) {
			if ( r.media && ! window.matchMedia( r.media.mediaText ).matches ) {
				continue;
			}
			r.style && r.selectorText && el.matches( r.selectorText ) && rules.push( r.style );
			r.cssRules && ! r.selectorText && walk( r.cssRules );
		}
	};
	for ( const sheet of document.styleSheets ) {
		try {
			walk( sheet.cssRules );
		} catch ( e ) {
			// A stylesheet of another origin cannot be read; its rules state nothing here.
		}
	}
	const sources = [ el.style, ...rules.reverse() ];
	for ( const prop of Object.keys( styles ) ) {
		const names = /^(border-(?:top|right|bottom|left))-width$/.exec( prop );
		const shorthands = names ? [ prop, 'border-width', names[ 1 ], 'border' ] : [ prop, prop.replace( /-width$/, '' ) ];
		let stated = null;
		for ( const style of sources ) {
			for ( const name of shorthands ) {
				const text = style.getPropertyValue( name ).trim();
				const first = 'border-width' === name ? ( /^\S+$/.test( text ) ? text : '' ) : /^(?:calc\([^)]*\)|\S+)/.exec( text )?.[ 0 ] ?? '';
				if ( /px\)?$/i.test( first ) ) {
					stated = first;
					break;
				}
			}
			if ( stated ) {
				break;
			}
		}
		const value = line( prop, styles[ prop ], stated );
		value !== styles[ prop ] && ( styles[ prop ] = value );
	}
	return styles;
}

// The two sources an in-page reader runs lineStylesInPage with.
export const LINE_SOURCES = Object.freeze( { styles: lineStylesInPage.toString(), line: declaredLine.toString() } );
