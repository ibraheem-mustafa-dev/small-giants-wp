// Applier family: forms. One value on the form block serves every field (fieldBackground, fieldTextColour, labelColour and the
// focus settings), so every field of every step is read (lib/apply-probes.mjs: the draft's steps through its component's
// setState) and each property goes through the resolver at the field's part. Where the draft's fields differ among themselves
// the item is a no-setting row naming the values. The first field is also read under keyboard focus.
import { READ_WIDTHS, partWidth } from './per-width.mjs';
import { CONSENT_PROPS, FIELD_REST_PROPS, LABEL_PROPS } from './apply-probes.mjs';
import { colourValue, partItems } from './apply-probe-items.mjs';
import { fieldWidths } from './apply-form-width.mjs';
import { attrRow } from './db.mjs';
import { matches } from './apply-ops.mjs';
import { parseColour } from './normalise.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';

const FOCUS = [ 'background-color', 'border-top-color', 'border-top-width', 'box-shadow' ];
const col = ( fields, key, prop ) => fields.map( ( f ) => f[ key ]?.[ prop ] );

// A focus shadow that is one solid ring, as computed styles print it: `rgba(10, 126, 168, 0.14) 0px 0px 0px 4px`.
export const ringOf = ( shadow ) => {
	const m = /^(rgba?\([^)]+\)) 0px 0px 0px ([\d.]+)px$/.exec( String( shadow ?? '' ).trim() );
	return m ? { colour: m[ 1 ].replace( /,\s+/g, ', ' ), width: Number( m[ 2 ] ) } : null;
};

// The ring goes through the focus settings by name: the shadow they print is not a calibrated reading.
function focusRing( { saved, d, l } ) {
	const ring = ringOf( d.focus?.[ 'box-shadow' ] );
	if ( ! ring ) {
		return [];
	}
	const held = saved.fieldFocusRingColour === ring.colour && Number( saved.fieldFocusRingWidth ) === ring.width;
	const live = ringOf( l.focus?.[ 'box-shadow' ] );
	const sameColour = ( a, b ) => JSON.stringify( parseColour( a ) ) === JSON.stringify( parseColour( b ) );
	if ( held || ( live && live.width === ring.width && sameColour( live.colour, ring.colour ) ) ) {
		return [ { status: 'equal', prop: 'fieldFocusRingWidth', state: 'focus', why: 'the focus ring gives the draft ring' } ];
	}
	return [ { status: 'op', prop: 'fieldFocusRingWidth', state: 'focus', why: `focus ring ${ d.focus[ 'box-shadow' ] }`, writes: [ { attr: 'fieldFocusRingColour', value: ring.colour }, { attr: 'fieldFocusRingWidth', value: ring.width } ], checks: [] } ];
}

// The look the draft gives a field its own validation refuses (lib/apply-probes.mjs::errorProbe, read last): the border colour is
// `errorColour` and the field's tint `errorFieldBackground`, each written only for the property the draft changed, and only where the
// live form's wrong field differs from it. A draft whose form shows no error look reads none, and nothing is written.
const ERROR_SETTINGS = [ [ 'errorColour', 'border-top-color', 'error border' ], [ 'errorFieldBackground', 'background-color', 'error tint' ] ];
export function errorLook( { db, block, saved, d, l, snapshot, at = READ_WIDTHS[ 0 ] } ) {
	const items = [];
	for ( const [ attr, prop, name ] of ERROR_SETTINGS ) {
		const want = d.error?.[ prop ];
		const value = want ? colourValue( want, snapshot ) : null;
		if ( ! value ) {
			continue;
		}
		const have = l.error?.[ prop ];
		if ( have && JSON.stringify( parseColour( want ) ) === JSON.stringify( parseColour( have ) ) ) {
			items.push( { status: 'equal', prop: attr, state: 'error', why: `the wrong field's ${ name } is ${ have }, as in the draft` } );
		} else if ( ! attrRow( db, block, attr ) ) {
			items.push( { status: 'no-setting', prop: attr, state: 'error', why: `${ block } holds no ${ attr } setting, and the draft's wrong field has ${ name } ${ want }` } );
		} else if ( String( saved?.[ attr ] ?? '' ) === String( value ) ) {
			items.push( { status: 'no-setting', prop: attr, state: 'error', why: `${ attr } already holds ${ value }, yet the live wrong field's ${ name } is ${ have ?? 'unchanged' }, not the draft's ${ want }: another rule wins` } );
		} else {
			items.push( { status: 'op', prop: attr, state: 'error', why: `the draft's wrong field has ${ name } ${ want }`, writes: [ { attr, value } ], checks: [ { width: at, prop, want, probe: [ 'error' ] } ] } );
		}
	}
	return [ ...items, ...errorRing( { db, block, saved, d, l, at } ), ...errorType( { db, block, saved, d, l, at } ) ];
}

// The ring around a wrong field (`errorRing`, on by default): turned off where the draft marks the field by its border or tint
// alone and the live wrong field also takes a shadow.
function errorRing( { db, block, saved, d, l, at } ) {
	const marked = ERROR_SETTINGS.some( ( [ , prop ] ) => d.error?.[ prop ] );
	const ring = l.error?.[ 'box-shadow' ];
	if ( ! marked || d.error[ 'box-shadow' ] || ! ring || 'none' === ring ) {
		return [];
	}
	const item = { prop: 'errorRing', state: 'error' };
	if ( ! attrRow( db, block, 'errorRing' ) || false === saved?.errorRing ) {
		return [ { ...item, status: 'no-setting', why: `the live wrong field takes the shadow ${ ring }, which the draft's does not` } ];
	}
	return [ { ...item, status: 'op', why: 'the draft\'s wrong field takes no ring', writes: [ { attr: 'errorRing', value: false } ], checks: [ { width: at, prop: 'box-shadow', want: 'none', probe: [ 'error' ] } ] } ];
}

// The error line's size and weight, each written where the live line's differs from the draft's.
const ERROR_TYPE = [ [ 'errorTextFontSize', 'font-size', 'size', 'errorTextFontSizeUnit' ], [ 'errorTextFontWeight', 'font-weight', 'weight' ] ];
function errorType( { db, block, saved, d, l, at } ) {
	return ERROR_TYPE.flatMap( ( [ attr, prop, name, unit ] ) => {
		const want = d.error?.line?.[ prop ];
		const have = l.error?.line?.[ prop ];
		if ( ! want || ! have ) {
			return [];
		}
		if ( want === have ) {
			return [ { status: 'equal', prop: attr, state: 'error', why: `the error line's ${ name } is ${ have }, as in the draft` } ];
		}
		if ( ! attrRow( db, block, attr ) ) {
			return [ { status: 'no-setting', prop: attr, state: 'error', why: `${ block } holds no ${ attr } setting, and the draft's error line has ${ name } ${ want }` } ];
		}
		const sized = Boolean( unit );
		const value = sized ? { ...( saved?.[ attr ] ?? {} ), desktop: parseFloat( want ) } : String( want );
		if ( JSON.stringify( saved?.[ attr ] ?? '' ) === JSON.stringify( value ) ) {
			return [ { status: 'no-setting', prop: attr, state: 'error', why: `${ attr } already holds ${ want }, yet the live error line's ${ name } is ${ have }: another rule wins` } ];
		}
		const writes = [ { attr, value }, ...( saved?.[ unit ] && 'px' !== saved[ unit ] ? [ { attr: unit, value: 'px' } ] : [] ) ];
		return [ { status: 'op', prop: attr, state: 'error', why: `the draft's error line has ${ name } ${ want }`, writes, checks: [ { width: at, prop, want, probe: [ 'error', 'line' ] } ] } ];
	} );
}

// The floated label (the first floating label under focus) takes three settings, each written only where the live label differs from the
// draft's: the size when the label shrinks as it floats up (the floated size holds the floated state alone; the resting size stays the
// label size setting's), the focused colour, and the top offset.
export function floatedLabel( { saved, d, l, snapshot, items = [], at = READ_WIDTHS[ 0 ] } ) {
	return [ ...floatedSize( { saved, d, l, items, at } ), ...floatedColour( { saved, d, l, snapshot, at } ), ...floatedOffset( { saved, d, l, at } ) ];
}

// The label size this run writes, in px, where it writes one: an empty labelFloatedFontSize falls back to the label size, so the floated
// label the live page shows at the stylesheet's own size takes the written size once the write lands.
const plannedLabelPx = ( items ) => {
	const write = items.find( ( i ) => 'labelFontSize' === i.prop && 'op' === i.status )?.writes?.find( ( w ) => 'labelFontSize' === w.attr );
	const px = parseFloat( write?.value?.desktop ?? write?.value );
	return Number.isFinite( px ) ? px : null;
};

function floatedSize( { saved, d, l, items, at } ) {
	const want = d.focusLabel?.[ 'font-size' ];
	const rest = d.fields?.find( ( f ) => f.label )?.label?.[ 'font-size' ];
	const planned = saved.labelFloatedFontSize?.desktop ? null : plannedLabelPx( items );
	const have = null === planned || ! l.focusLabel?.[ 'font-size' ] ? l.focusLabel?.[ 'font-size' ] : `${ planned }px`;
	if ( ! want || ! rest || parseFloat( want ) >= parseFloat( rest ) || ! have || matches( have, want ) ) {
		return [];
	}
	const value = `${ parseFloat( want ) }px`;
	if ( saved.labelFloatedFontSize?.desktop === value ) {
		return [ { status: 'no-setting', prop: 'labelFloatedFontSize', state: 'focus', why: `labelFloatedFontSize already holds ${ value }, yet the live floated label is ${ have }, not the draft's ${ want }: another rule wins` } ];
	}
	return [ { status: 'op', prop: 'labelFloatedFontSize', state: 'focus', why: `the draft's label shrinks from ${ rest } to ${ want } as it floats`, writes: [ { attr: 'labelFloatedFontSize', value: { ...( saved.labelFloatedFontSize ?? {} ), desktop: value } } ], checks: [ { width: at, prop: 'font-size', want, probe: [ 'focusLabel' ] } ] } ];
}

function floatedColour( { saved, d, l, snapshot, at } ) {
	const want = d.focusLabel?.color;
	const have = l.focusLabel?.color;
	const value = want && have ? colourValue( want, snapshot ) : null;
	if ( ! value || JSON.stringify( parseColour( want ) ) === JSON.stringify( parseColour( have ) ) ) {
		return [];
	}
	if ( saved.labelFloatedColour === value ) {
		return [ { status: 'no-setting', prop: 'labelFloatedColour', state: 'focus', why: `labelFloatedColour already holds ${ value }, yet the live floated label is ${ have }, not the draft's ${ want }: another rule wins` } ];
	}
	return [ { status: 'op', prop: 'labelFloatedColour', state: 'focus', why: `the draft's floated label turns ${ want } on focus`, writes: [ { attr: 'labelFloatedColour', value } ], checks: [ { width: at, prop: 'color', want, probe: [ 'focusLabel' ] } ] } ];
}

function floatedOffset( { saved, d, l, at } ) {
	const want = d.focusLabel?.top;
	const have = l.focusLabel?.top;
	if ( ! want || ! have || Math.abs( parseFloat( want ) - parseFloat( have ) ) < PX_TOL ) {
		return [];
	}
	const value = `${ Math.round( parseFloat( want ) * 100 ) / 100 }px`;
	if ( saved.labelFloatedOffset === value ) {
		return [ { status: 'no-setting', prop: 'labelFloatedOffset', state: 'focus', why: `labelFloatedOffset already holds ${ value }, yet the live floated label sits ${ have } from the field top, not the draft's ${ want }: another rule wins` } ];
	}
	return [ { status: 'op', prop: 'labelFloatedOffset', state: 'focus', why: `the draft's floated label sits ${ want } from the field top`, writes: [ { attr: 'labelFloatedOffset', value } ], checks: [ { width: at, prop: 'top', want, probe: [ 'focusLabel' ] } ] } ];
}

// sgs/form-field-consent: a tick box whose painted size differs from the draft's takes boxSize (width and height together).
export function consentBox( { block, draft, live, saved } ) {
	const at = partWidth( draft );
	const d = draft[ at ]?.probes?.box;
	const l = live[ at ]?.probes?.box;
	if ( 'sgs/form-field-consent' !== block || ! d || ! l ) {
		return [];
	}
	if ( matches( l.width, d.width ) ) {
		return [ { status: 'equal', prop: 'boxSize', why: `the tick box is ${ l.width }, as in the draft` } ];
	}
	if ( saved?.boxSize === d.width ) {
		return [ { status: 'no-setting', prop: 'boxSize', why: `boxSize already holds ${ d.width }, yet the live box is ${ l.width }: another rule wins` } ];
	}
	return [ { status: 'op', prop: 'boxSize', why: `the draft's tick box is ${ d.width } square; live is ${ l.width }`, writes: [ { attr: 'boxSize', value: d.width } ], checks: [ { width: at, prop: 'width', want: d.width, probe: [ 'box' ] } ] } ];
}

export const form = {
	name: 'form',
	// grid-column: the span each field reads (the draft's cells are grid items whose placement the field width settings decide).
	props: [ 'grid-column' ],
	decide( ctx ) {
		const { draft, live, block } = ctx;
		const at = partWidth( draft );
		const d = draft[ at ]?.probes;
		const l = live[ at ]?.probes;
		if ( 'sgs/form-field-consent' === block ) {
			return consentBox( ctx );
		}
		if ( 'sgs/form' !== block || ! d?.fields || ! l?.fields ) {
			return [];
		}
		const items = [];
		// The honeypot is never seen, so only the visible fields speak for the draft's and the live page's looks.
		const dReal = d.fields.filter( ( f ) => ! f.honeypot );
		const lReal = l.fields.filter( ( f ) => ! f.honeypot );
		const why = d.steps > 1 ? ` (${ d.steps } steps read)` : '';
		for ( const prop of FIELD_REST_PROPS.filter( ( p ) => ! /^border-top-(color|width|style)$/.test( p ) ) ) {
			items.push( ...partItems( { ctx, element: 'field-input', prop, drafts: col( dReal, 'field', prop ), lives: col( lReal, 'field', prop ), check: { all: 'field' }, why } ) );
		}
		// A unitless line height and an em letter spacing are held against the part's own font size, the draft's (the size this run writes).
		const dLabels = dReal;
		const lLabels = lReal;
		const labelPx = parseFloat( col( dLabels, 'label', 'font-size' ).find( Boolean ) ) || null;
		const normals = [ ...new Set( col( dLabels, 'label', 'normalLineHeight' ).map( Number ).filter( Boolean ) ) ];
		for ( const prop of LABEL_PROPS ) {
			items.push( ...partItems( { ctx, element: 'field-label', prop, drafts: col( dLabels, 'label', prop ), lives: col( lLabels, 'label', prop ), check: { all: 'label' }, why, fontPx: labelPx, normalPx: 1 === normals.length ? normals[ 0 ] : null, normalAll: normals } ) );
		}
		for ( const prop of CONSENT_PROPS ) {
			items.push( ...partItems( { ctx, element: 'consent-text', prop, drafts: [ d.consent?.[ prop ] ], lives: [ l.consent?.[ prop ] ], check: { probe: [ 'consent' ] }, fontPx: parseFloat( d.consent?.[ 'font-size' ] ) || null, normalPx: Number( d.consent?.normalLineHeight ) || null } ) );
		}
		items.push( ...focusRing( { saved: ctx.saved, d, l } ) );
		for ( const prop of FOCUS.filter( ( p ) => 'box-shadow' !== p || ! ringOf( d.focus?.[ p ] ) ).filter( () => d.focus && l.focus ) ) {
			items.push( ...partItems( { ctx, element: 'field-input', prop, state: 'focus', drafts: [ d.focus[ prop ] ], lives: [ l.focus[ prop ] ], check: { probe: [ 'focus' ] } } ) );
		}
		return [ ...items, ...floatedLabel( { saved: ctx.saved, d, l, snapshot: ctx.snapshot, items, at } ), ...errorLook( { db: ctx.db, block, saved: ctx.saved, d, l, snapshot: ctx.snapshot, at } ), ...fieldWidths( ctx ) ];
	},
};
