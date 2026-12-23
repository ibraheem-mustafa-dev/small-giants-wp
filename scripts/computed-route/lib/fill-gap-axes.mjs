// One gap setting holds a grid's row gap and its column gap (lib/fill-resolve-state.mjs::gapAgreement), so writing one axis moves the
// other: an axis that equals the block's default is only right while the setting is unwritten. Once the other axis is written, each
// width shows the written value there, or the one it inherits from the nearest wider written width. This module says where that
// breaks the equal axis and writes both axes together, whichever of the two Fill reads first.
import { resolveProperty } from './fill-prop.mjs';
import { json, pairedGap } from './fill-resolve-state.mjs';

// The draft the shared setting must hold so that the equal axis stays right: `written` ({ width: value } of the axis written) plus
// the equal axis's value at each width where the setting would show another one. null when it shows the right one everywhere: a
// width wider than every written one keeps the default. The pair form ("<row> <column>") is used where both axes paint a width.
export function keepEqualAxis( { writtenProp, written, equalProp, equal } ) {
	const wide = Object.keys( written ).map( Number ).sort( ( a, b ) => a - b );
	const shows = ( w ) => written[ w ] ?? written[ wide.find( ( x ) => x > w ) ];
	const broken = Object.keys( equal ).filter( ( w ) => undefined !== shows( Number( w ) ) && String( shows( Number( w ) ) ) !== String( equal[ w ] ) );
	return broken.length ? pairedGap( writtenProp, written, equalProp, Object.fromEntries( broken.map( ( w ) => [ w, equal[ w ] ] ) ) ) : null;
}

const attrsOf = ( res ) => json( ( res?.writes ?? [] ).map( ( w ) => w.attr ) );

// Resolves the shared setting from both axes. written, equal: { prop, draft, input } of each axis (input: its resolveProperty input);
// attrs: the settings the written axis went to; gapBaseline: the baseline of `gap`. Returns { res, draft }, or null where the axes
// have settings of their own or the equal axis stays right.
export function joinAxes( { written, equal, attrs, gapBaseline } ) {
	const draft = keepEqualAxis( { writtenProp: written.prop, written: written.draft, equalProp: equal.prop, equal: equal.draft } );
	if ( ! draft || attrsOf( resolveProperty( { ...equal.input, log: [], baseline: () => null } ) ) !== json( attrs ) ) {
		return null;
	}
	const pairs = Object.values( draft ).some( ( v ) => /\s/.test( String( v ).trim() ) );
	const res = resolveProperty( pairs
		? { ...written.input, prop: 'gap', draft, declared: {}, declaredFluid: null, fluid: null, baseline: gapBaseline }
		: { ...written.input, draft } );
	return 'written' === res.status && attrsOf( res ) === json( attrs ) ? { res, draft } : null;
}
