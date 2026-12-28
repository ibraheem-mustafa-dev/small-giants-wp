// A block's paint states (the setting record's fixtures.json `paintStates`, drawn by the site look into its `paintStates`):
// ways the block renders whose resting paint differs from its default instance's. An empty Floating layer renders as an
// inert shape (pointer-events none) while the default instance holds blocks (pointer-events auto); judged against the
// default paint, the empty layer's draft row read as a missing setting though the page already matched. Fill judges a
// node that matches a state against that state's paint.
//
// A state's `when`: { inner (true: the node holds inner blocks; false: it holds none), has: [ attributes of which at least
// one is set ], lacks: [ attributes of which none is set ], equals: { attribute: value each must hold } }; a key left out
// is not tested. `equals` names a way a block's variant setting draws it (a split hero, `{ variant: 'split' }`), whose
// resting paint differs from the default variant's on the elements both draw. The first state that matches wins.
// A state with `replaces: true` is a way of drawing whose parts are not the default's (a card grid's card style draws a body
// under each item where its default overlay style draws an image wrap with a caption): the node draws only the state's own
// elements, and a setting's slots narrow to the paths the node draws (`drawnSettings`).
import { withNodeValues } from './setting-record.mjs';
import { LOOSE } from './resolve.mjs';
import { deviceModes, modeKeys, attributesAt, MODE_WIDTHS } from './fill-device-mode.mjs';

const isSet = ( v ) => ! ( null === v || undefined === v || '' === v || ( Array.isArray( v ) && ! v.length ) || ( 'object' === typeof v && ! Array.isArray( v ) && ! Object.keys( v ).length ) );

// Whether a tree node (`{ attributes, innerBlocks }`) matches a paint state's `when`.
export function matchesPaintState( when = {}, node = {} ) {
	const attrs = node.attributes || {};
	const holds = ( node.innerBlocks || [] ).length > 0;
	if ( 'boolean' === typeof when.inner && when.inner !== holds ) {
		return false;
	}
	if ( Array.isArray( when.has ) && ! when.has.some( ( a ) => isSet( attrs[ a ] ) ) ) {
		return false;
	}
	if ( when.equals && Object.entries( when.equals ).some( ( [ a, v ] ) => JSON.stringify( attrs[ a ] ) !== JSON.stringify( v ) ) ) {
		return false;
	}
	return ! ( Array.isArray( when.lacks ) && when.lacks.some( ( a ) => isSet( attrs[ a ] ) ) );
}

// The parts of the look a node never draws. The look reads every way the block draws (its default variants merged, and each
// paint state alone), so it holds parts only some nodes print: a layer's own picture is printed when the layer has a source,
// not when it holds blocks instead (`.sgs-media-el` beside `.sgs-decorative-image__content`). A part one state draws when an
// attribute is set (`has`) and another state leaves out when that attribute is unset (`lacks`) depends on the attribute; a
// node that sets none of the attributes that draw it and none of those the leaving state lacks never prints it.
export function undrawnParts( states, attrs = {} ) {
	const list = Object.values( states || {} );
	const out = new Set();
	for ( const off of list ) {
		const lacks = Array.isArray( off?.when?.lacks ) ? off.when.lacks : [];
		if ( ! lacks.length || lacks.some( ( a ) => isSet( attrs[ a ] ) ) ) {
			continue;
		}
		for ( const on of list ) {
			const has = Array.isArray( on?.when?.has ) ? on.when.has : [];
			if ( has.some( ( a ) => lacks.includes( a ) ) && ! has.some( ( a ) => isSet( attrs[ a ] ) ) ) {
				Object.keys( on.elements || {} ).filter( ( p ) => ! Object.hasOwn( off.elements || {}, p ) ).forEach( ( p ) => out.add( p ) );
			}
		}
	}
	return [ ...out ].sort();
}

// The view with `undrawn` (undrawnParts) added when the node leaves any part undrawn, built once per view and part list.
// A view with no node names no undrawn parts: with no attributes to read, an attribute-gated state would look undrawn.
function withUndrawn( view, raw, node ) {
	if ( ! node ) {
		return view;
	}
	const undrawn = undrawnParts( raw?.paintStates, node.attributes || {} );
	if ( ! view || ! undrawn.length ) {
		return view;
	}
	const byView = views.get( view ) || new Map();
	views.set( view, byView );
	const key = `undrawn:${ undrawn.join( '|' ) }`;
	if ( ! byView.has( key ) ) {
		byView.set( key, { ...view, undrawn } );
	}
	return byView.get( key );
}

// The state's paint laid over the default property by property, per element and width: a property the state does not
// carry (a state that keeps only what its render shape changes) keeps the default's value.
function overlay( base, top ) {
	const out = { ...base };
	for ( const [ p, widths ] of Object.entries( top ) ) {
		out[ p ] = { ...( base[ p ] || {} ) };
		for ( const [ w, styles ] of Object.entries( widths || {} ) ) {
			out[ p ][ w ] = { ...( base[ p ]?.[ w ] || {} ), ...( styles || {} ) };
		}
	}
	return out;
}

const views = new WeakMap();

// The state's paint laid over the default at one read width only.
function overlayAt( base, top, width ) {
	const one = Object.fromEntries( Object.entries( top || {} ).map( ( [ p, widths ] ) => [ p, widths?.[ width ] ? { [ width ]: widths[ width ] } : {} ] ) );
	return overlay( base, one );
}

// The calibration as Fill judges `node` with it: the default paint with the first matching paint state's elements laid
// over it, or the calibration itself when no state matches (or the block has none). The view is built once per state.
// A node whose way of drawing differs by device (lib/fill-device-mode.mjs::deviceModes, given the block's `fixture` and
// `schema`) is judged per read width: each width's paint is the state matching the node as it draws there, and the view
// carries `modeAt`, the fixture variants in force at each width. A view of a node that never draws some of the look's
// parts carries them as `undrawn` (undrawnParts), which lib/fill-same-box.mjs::calSameBox never counts as the root's box.
export function calibrationForNode( raw, node, { fixture = null, schema = null } = {} ) {
	const { look, unsure } = splitUnsure( foldPartsOnly( raw ) );
	const view = withUndrawn( stateView( look, node, { fixture, schema } ), look, node );
	return unsure.length && node && view ? withUnsure( view, unsure ) : view;
}

// An `unsure` state is a way the block draws that nothing on the node names (a product card for a product with options: its
// product is read by the server). No node is judged against it; where it paints a property otherwise than the node's own
// view does, the view lists that property as unsure (`unsure[ path ][ width ]`), so Fill has no baseline for it and writes
// the draft's value (lib/fill-resolve-state.mjs::baselineSourceFn).
const splits = new WeakMap();
function splitUnsure( raw ) {
	if ( ! raw || ! Object.values( raw.paintStates || {} ).some( ( s ) => s?.unsure ) ) {
		return { look: raw, unsure: [] };
	}
	if ( ! splits.has( raw ) ) {
		const all = Object.entries( raw.paintStates );
		const paintStates = Object.fromEntries( all.filter( ( [ , s ] ) => ! s?.unsure ) );
		splits.set( raw, { look: { ...raw, paintStates }, unsure: all.filter( ( [ , s ] ) => s?.unsure ).map( ( [ , s ] ) => s ) } );
	}
	return splits.get( raw );
}

const sureViews = new WeakMap();
function withUnsure( view, states ) {
	if ( ! sureViews.has( view ) ) {
		const map = {};
		for ( const state of states ) {
			for ( const [ path, widths ] of Object.entries( state.elements || {} ) ) {
				for ( const [ w, styles ] of Object.entries( widths || {} ) ) {
					const own = view.elements?.[ path ]?.[ w ];
					// `_own:<prop>` marks a property the block's stylesheet sets: a difference in it is a difference in the property.
					const names = Object.keys( styles || {} ).filter( ( k ) => own && ( ! k.startsWith( '_' ) || k.startsWith( '_own:' ) ) && styles[ k ] !== own[ k ] ).map( ( k ) => k.replace( /^_own:/, '' ) );
					names.length && ( ( map[ path ] ??= {} )[ w ] = [ ...new Set( [ ...( map[ path ]?.[ w ] || [] ), ...names ] ) ] );
				}
			}
		}
		sureViews.set( view, Object.keys( map ).length ? { ...view, unsure: map } : view );
	}
	return sureViews.get( view );
}

// A `partsOnly` state (a note beside a form's buttons, its step counter and saved notice: parts only a partner setting switches on)
// draws elements the default paint lacks and none it has, so it never replaces a paint. It is laid into the block's elements for
// every node, before any state is matched: Fill pairs a part the draft draws against its calibrated slot while the partner setting
// is still unwritten (the form pass that writes `stepCounter` runs after the pairing), and the part's setting is written beside it.
// Built once per calibration.
const folded = new WeakMap();
function foldPartsOnly( raw ) {
	if ( ! raw || ! Object.values( raw.paintStates || {} ).some( ( s ) => s?.partsOnly ) ) {
		return raw;
	}
	if ( ! folded.has( raw ) ) {
		const states = Object.values( raw.paintStates ).filter( ( s ) => s?.partsOnly );
		const laid = ( base, key ) => {
			const out = { ...( base || {} ) };
			states.forEach( ( s ) => Object.entries( s[ key ] || {} ).forEach( ( [ p, v ] ) => ! Object.hasOwn( out, p ) && ( out[ p ] = v ) ) );
			return out;
		};
		folded.set( raw, { ...raw, elements: laid( raw.elements, 'elements' ), secondPlaces: states.flatMap( ( s ) => Object.keys( s.elements || {} ) ), pathClasses: laid( raw.pathClasses, 'pathClasses' ), paintStates: Object.fromEntries( Object.entries( raw.paintStates ).filter( ( [ , s ] ) => ! s?.partsOnly ) ) } );
	}
	return folded.get( raw );
}

// The view `calibrationForNode` gives before the parts the node never draws are named.
function stateView( raw, node, { fixture, schema } ) {
	const cal = raw && node ? withNodeValues( raw, node.attributes || {}, schema ) : raw;
	const modeAt = cal && node && fixture ? deviceModes( fixture, schema, node.attributes || {} ) : null;
	if ( modeAt ) {
		return perWidthView( cal, node, modeAt, modeKeys( fixture, schema ), schema );
	}
	const states = cal?.paintStates;
	if ( ! states || ! node ) {
		return cal;
	}
	const name = Object.keys( states ).find( ( k ) => matchesPaintState( states[ k ].when, node ) );
	const byState = views.get( cal ) || new Map();
	views.set( cal, byState );
	if ( undefined === name ) {
		// A node that matches no state draws the default look alone: its settings are the ones that look gives (`defaultSettings`)
		// where a state replaces the default's parts, else the settings narrowed to the paths the node draws.
		byState.has( '' ) || byState.set( '', cal.defaultSettings ? { ...cal, settings: cal.defaultSettings } : drawnSettings( cal, states ) );
		return byState.get( '' );
	}
	if ( ! byState.has( name ) ) {
		const view = states[ name ].replaces
			? { ...cal, elements: states[ name ].elements || {}, pathClasses: states[ name ].pathClasses || {}, paintState: name }
			: { ...cal, elements: overlay( cal.elements || {}, states[ name ].elements || {} ), paintState: name };
		byState.set( name, drawnSettings( view, states ) );
	}
	return byState.get( name );
}

// A block with a state that replaces the default's parts (`replaces`) lists a setting at every path any of its ways of drawing gives
// the part (lib/setting-record.mjs::partPaths); the node's view keeps the slots it draws. A setting none of whose slots is drawn
// keeps them all, so a part the way of drawing leaves out is still named.
export function drawnSettings( view, states ) {
	if ( ! Object.values( states || {} ).some( ( s ) => s?.replaces ) || ! view?.settings ) {
		return view;
	}
	const drawn = new Set( Object.keys( view.elements || {} ).map( ( p ) => LOOSE( p ) ) );
	const isDrawn = ( p ) => 'string' === typeof p && drawn.has( LOOSE( String( p ).replace( /::[a-z-]+$/, '' ) ) );
	const settings = Object.fromEntries( Object.entries( view.settings ).map( ( [ attr, s ] ) => {
		const all = ( s.slots?.length ? s.slots : [ s.slot ] ).filter( ( p ) => 'string' === typeof p );
		const kept = all.filter( isDrawn );
		return [ attr, kept.length && kept.length < all.length ? { ...s, slots: kept, slot: isDrawn( s.slot ) ? s.slot : kept[ 0 ] } : s ];
	} ) );
	return { ...view, settings };
}

// The per-width view of a node whose mode differs by device: built once per set of states and modes.
function perWidthView( cal, node, modeAt, keys, schema ) {
	const states = cal.paintStates || {};
	const at = Object.fromEntries( MODE_WIDTHS.map( ( w ) => [ w, Object.keys( states ).find( ( k ) => matchesPaintState( states[ k ].when, { ...node, attributes: attributesAt( node.attributes, keys, w, schema ) } ) ) ?? null ] ) );
	const key = JSON.stringify( [ at, modeAt ] );
	const byState = views.get( cal ) || new Map();
	views.set( cal, byState );
	if ( ! byState.has( key ) ) {
		const elements = MODE_WIDTHS.reduce( ( els, w ) => ( at[ w ] ? overlayAt( els, states[ at[ w ] ].elements, w ) : els ), cal.elements || {} );
		// `paintState` names the state of the widest read width, where Fill judges a value that holds at every width.
		byState.set( key, { ...cal, elements, modeAt, paintStateAt: at, ...( at[ 1440 ] ? { paintState: at[ 1440 ] } : {} ) } );
	}
	return byState.get( key );
}

// A part the block draws in more than one place (a card's badge in its text, or laid over its photo) is measured in each place
// (a `partsOnly` state adds the second, listed in `secondPlaces`) and compared in the place the draft draws it: where the draft's
// element is out of flow and the path its setting names was measured in flow, that path reads the paint of the second place.
const OUT_OF_FLOW = /^(absolute|fixed)$/;
const LEAF = ( path ) => String( path ).split( /\s*>\s*/ ).pop();
const placedViews = new WeakMap();

export function placedParts( cal, rec, reads ) {
	if ( ! cal?.secondPlaces?.length || ! rec?.targets || ! reads?.widths ) {
		return cal;
	}
	const moves = [];
	rec.targets.forEach( ( target ) => {
		const leaf = LEAF( target.slot );
		if ( ! leaf.startsWith( '.sgs-' ) ) {
			return;
		}
		MODE_WIDTHS.forEach( ( w ) => {
			const own = cal.elements[ target.slot ]?.[ w ];
			if ( ! OUT_OF_FLOW.test( reads.widths[ w ]?.[ target.id ]?.position ?? '' ) || ! own?._position || OUT_OF_FLOW.test( own._position ) ) {
				return;
			}
			const other = cal.secondPlaces.find( ( path ) => path !== target.slot && LEAF( path ) === leaf && OUT_OF_FLOW.test( cal.elements[ path ]?.[ w ]?._position ?? '' ) );
			other && moves.push( [ target.slot, w, other ] );
		} );
	} );
	if ( ! moves.length ) {
		return cal;
	}
	const byMoves = placedViews.get( cal ) || new Map();
	placedViews.set( cal, byMoves );
	const key = JSON.stringify( moves );
	if ( ! byMoves.has( key ) ) {
		const elements = { ...cal.elements };
		moves.forEach( ( [ slot, w, other ] ) => ( elements[ slot ] = { ...elements[ slot ], [ w ]: cal.elements[ other ][ w ] } ) );
		byMoves.set( key, { ...cal, elements } );
	}
	return byMoves.get( key );
}
