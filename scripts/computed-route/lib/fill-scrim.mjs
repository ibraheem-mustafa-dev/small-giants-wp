// Fill's writer of the page dimming behind a drawer or the basket panel (Spec 48 FR-48-8, plan RF1): the draft draws one
// backdrop element beside its drawers (a fixed, inset-0 `div` with `background: rgba(58, 42, 34, .45)` and an opacity
// transition; the fact record's surface part of kind `backdrop`), and the framework's drawers and basket panel paint their own
// scrim from `scrimColour` (opaque), `scrimOpacity` (per device), `scrimBlur` and `scrimFadeDuration` (css_element `scrim`).
// The draft states colour and strength as one rgba(), so the colour is written opaque and its alpha, times any opacity the
// backdrop declares itself, is the strength: written as the one value the block would otherwise multiply a second time.
// Whoever writes a colour that has an opacity setting of its own (the look reader writes the draft's rgba() as it stands), oneAlpha
// leaves the alpha in the opacity setting alone.
// A value equal to the setting's default is not written. A block with no such settings is skipped (the framework DB names them).
import { blockSchema, percentOpacity } from './resolve.mjs';
import { colourHex } from './tokens.mjs';
import { setAttr } from './tree.mjs';

const json = ( v ) => JSON.stringify( v ?? null );
const num = ( v ) => Math.round( Number( v ) * 1000 ) / 1000;

// The declared static values of a template element of the fact record: { property: value }.
const declaredOf = ( tpl ) => Object.fromEntries( ( tpl?.style?.static || [] ).map( ( [ p, v ] ) => [ p, v ] ) );

// The seconds or milliseconds of a CSS time as milliseconds.
const ms = ( t ) => {
	const m = String( t ?? '' ).trim().match( /^([\d.]+)(ms|s)$/ );
	return m ? Math.round( Number( m[ 1 ] ) * ( 's' === m[ 2 ] ? 1000 : 1 ) ) : null;
};

// The alpha a colour function states: the fourth comma argument, or the argument after `/`; `rgb(r, g, b)` states none, so 1
// (its blue is not an alpha). A hex digit pair only quantises the alpha, so it is the fallback for an 8-digit hex.
function alphaOf( value, hex ) {
	const fn = String( value ).match( /^(?:rgba?|hsla?)\(\s*([^)]*?)\s*\)$/i );
	if ( fn ) {
		const args = fn[ 1 ].split( ',' );
		const arg = fn[ 1 ].includes( '/' ) ? fn[ 1 ].split( '/' )[ 1 ] : 4 === args.length ? args[ 3 ] : null;
		const m = String( arg ?? '' ).trim().match( /^([\d.]+)(%?)$/ );
		return m ? Number( m[ 1 ] ) / ( m[ 2 ] ? 100 : 1 ) : 1;
	}
	return hex && 9 === hex.length ? Math.round( parseInt( hex.slice( 7 ), 16 ) / 2.55 ) / 100 : 1;
}

// The blocks whose scrim is the page dimming behind a drawer or the basket panel, from the framework DB: the interactive
// overlay blocks (category sgs-interactive: nav-drawer, cart) that hold a scrim colour and a scrim fade. The other scrim
// blocks dim something else (a gallery's lightbox, an open dropdown or mega panel, the product search), which the draft's
// drawer backdrop does not style.
export const drawerScrimBlocks = ( db ) => new Set( db.prepare(
	"SELECT DISTINCT a.block_slug FROM block_attributes a JOIN block_attributes f ON f.block_slug = a.block_slug AND f.attr_name = 'scrimFadeDuration' AND f.css_element = 'scrim' JOIN blocks b ON b.slug = a.block_slug WHERE a.css_element = 'scrim' AND a.attr_name = 'scrimColour' AND b.category = 'sgs-interactive'"
).all().map( ( r ) => r.block_slug ) );

// The draft's backdrop element: the first `backdrop` part of the fact record's surfaces, or the first surface of its own kind `backdrop` (one the
// drawer and the menus share), { roots, ... }; null when the draft draws none.
export function backdropPart( facts ) {
	const els = facts?.elements || {};
	const parts = Object.values( facts?.surfaces || {} ).map( ( surface ) => ( surface.parts || [] ).find( ( p ) => 'backdrop' === p.kind ) ?? ( 'backdrop' === surface.kind ? surface : null ) );
	return parts.find( ( part ) => part && els[ part.roots?.[ 0 ] ]?.template ) ?? null;
}

// The draft's backdrop look: { colour, opacity, blur, fade } from its backdrop element, or null when the draft draws none. `colour` is null when the declared background is not a plain colour (a gradient, a var()).
export function backdropLook( facts ) {
	const part = backdropPart( facts );
	if ( ! part ) {
		return null;
	}
	const css = declaredOf( facts.elements[ part.roots[ 0 ] ].template );
	const hex = /^#(?:[0-9a-f]{6}|[0-9a-f]{8})$/i.test( colourHex( css[ 'background-color' ] ) ?? '' ) ? colourHex( css[ 'background-color' ] ).toLowerCase() : null;
	const alpha = alphaOf( css[ 'background-color' ], hex );
	const blur = String( css[ 'backdrop-filter' ] ?? '' ).match( /blur\(\s*([\d.]+(?:px|rem|em))\s*\)/ )?.[ 1 ] ?? null;
	const fades = /\b(opacity|all)\b/.test( css[ 'transition-property' ] ?? '' );
	// A static opacity is the backdrop's strength only when it stays: 0 is its hidden rest (a class or state shows it later),
	// and a transitioned opacity is a rest value the open state replaces, so neither multiplies the colour's own alpha.
	const own = undefined === css.opacity || fades || 0 === Number( css.opacity ) ? 1 : Number( css.opacity );
	return { colour: hex ? hex.slice( 0, 7 ) : null, opacity: hex && Number.isFinite( own ) ? num( alpha * own ) : null, blur, fade: fades ? ms( css[ 'transition-duration' ] ) : null };
}

// Whether the draft's backdrop paints above its header: the backdrop is a positioned element with a whole-number z-index and the header
// element of the same component is not positioned above it (a header with no z-index stacks at 0, one that is positioned and states a
// z-index at that number). false where the draft has no backdrop, no header or a backdrop that states no z-index; the dimming then stays
// behind the header, as the framework's drawers draw it.
export function backdropCoversHeader( facts ) {
	const part = backdropPart( facts );
	const els = facts?.elements || {};
	const key = part?.roots?.[ 0 ];
	if ( ! key || ! els[ key ]?.template ) {
		return false;
	}
	const z = ( key2 ) => ( ( v ) => ( /^-?\d+$/.test( String( v ?? '' ).trim() ) ? Number( v ) : null ) )( declaredOf( els[ key2 ].template )[ 'z-index' ] );
	const positioned = ( key2 ) => 'static' !== ( declaredOf( els[ key2 ].template ).position ?? 'static' );
	const above = z( key );
	const dc = key.slice( 0, key.lastIndexOf( '/' ) );
	const headers = Object.keys( els ).filter( ( k ) => k.startsWith( `${ dc }/` ) && 'header' === els[ k ].template?.tag );
	return null !== above && positioned( key ) && headers.length > 0 && headers.every( ( k ) => above > ( positioned( k ) ? z( k ) ?? 0 : 0 ) );
}

// A colour the block would multiply by an opacity setting of its own: `#rrggbbaa` (or `#rgba`) with an alpha below 1.
const SEE_THROUGH = /^#(?:[0-9a-f]{6}(?!ff)[0-9a-f]{2}|[0-9a-f]{3}(?!f)[0-9a-f])$/i;

// The (colour, opacity) setting pairs of each block, from the framework DB: two settings of one element and state, the opacity named as
// the colour is (scrimColour and scrimOpacity, backgroundOverlayColour and backgroundOverlayOpacity), so the block multiplies the two.
export const alphaPairs = ( db ) => new Map( db.prepare(
	"SELECT c.block_slug, c.attr_name AS colour, o.attr_name AS opacity FROM block_attributes c JOIN block_attributes o ON o.block_slug = c.block_slug AND o.css_element IS c.css_element AND o.css_state IS c.css_state AND o.attr_name = REPLACE( c.attr_name, 'Colour', 'Opacity' ) WHERE c.css_property = 'background-color' AND o.css_property = 'opacity' AND c.attr_name LIKE '%Colour'"
).all().map( ( r ) => [ `${ r.block_slug }|${ r.colour }`, r.opacity ] ) );

// Keeps the alpha of every see-through colour this run writes in one place: the colour is rewritten opaque and the alpha goes to its
// opacity setting, unless a writer or the skeleton already states that opacity (then that value is the strength). Changes `writes` and
// the nodes in place. writes: the run's writes; flat: the tree's nodes by index; pairs: alphaPairs'; defaultOf: scrimWrites'.
// The alpha is written on the opacity setting's own scale; a fully transparent colour stays as written, having no colour to keep.
export function oneAlpha( { writes, flat, pairs, defaultOf } ) {
	const added = [];
	for ( const write of writes ) {
		const opacity = pairs.get( `${ write.block }|${ write.attr }` );
		if ( ! opacity || ! SEE_THROUGH.test( String( write.after ) ) ) {
			continue;
		}
		const node = flat[ write.index ];
		const hex = String( write.after ).slice( 1 );
		const long = hex.length < 6 ? [ ...hex ].map( ( c ) => c + c ).join( '' ) : hex;
		const share = Math.round( parseInt( long.slice( 6 ), 16 ) / 2.55 );
		if ( 0 === share ) {
			continue;
		}
		const value = { desktop: percentOpacity( blockSchema( write.block )?.[ opacity ] ) ? share : share / 100 };
		write.after = `#${ long.slice( 0, 6 ) }`;
		setAttr( node, { attr: write.attr, value: write.after } );
		if ( undefined !== node.attributes?.[ opacity ] || json( value ) === json( defaultOf( write.block, opacity ) ) ) {
			continue;
		}
		const { before, after } = setAttr( node, { attr: opacity, value } );
		added.push( { ...write, prop: opacity, attr: opacity, before, after, note: `the alpha of ${ write.attr }, held by its opacity setting alone` } );
	}
	writes.push( ...added );
}

// nodes: Fill's records ({ index, name }); flat: the tree's nodes by index; refOf( node ): its ref; facts: the fact record;
// scrimBlocks: the blocks whose scrim sits behind a drawer or the basket panel (drawerScrimBlocks); defaultOf( block, attr ): the
// setting's default, parsed; declares( block, attr ): whether the block has that setting (a block without it is never written it).
// Returns { writes, unmapped, notes }.
export function scrimWrites( { nodes, flat, refOf, facts, scrimBlocks, defaultOf, declares } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	const look = backdropLook( facts );
	const targets = nodes.filter( ( r ) => scrimBlocks.has( r.name ) );
	if ( ! look || ! targets.length ) {
		return out;
	}
	const values = {
		scrimColour: look.colour,
		scrimOpacity: null === look.opacity ? null : { desktop: look.opacity },
		scrimBlur: look.blur ? { desktop: look.blur } : null,
		scrimFadeDuration: look.fade,
	};
	const covers = backdropCoversHeader( facts );
	for ( const rec of targets ) {
		const node = flat[ rec.index ];
		const ref = refOf( node );
		// The dimming covers the header too: the drawer's option for it (off by default) is switched on.
		if ( covers && declares( rec.name, 'scrimCoversHeader' ) && undefined === node.attributes?.scrimCoversHeader ) {
			const { before, after } = setAttr( node, { attr: 'scrimCoversHeader', value: true } );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'scrimCoversHeader', attr: 'scrimCoversHeader', before, after, widths: [], how: 'scrim', note: 'the draft\'s backdrop paints above its header (its z-index is higher than the header\'s)' } );
		}
		for ( const [ attr, value ] of Object.entries( values ) ) {
			// (a strength equal to the default is still written beside a see-through colour, whose alpha oneAlpha would otherwise put there)
			const needed = 'scrimOpacity' === attr && SEE_THROUGH.test( String( node.attributes?.scrimColour ) );
			if ( null === value || ! declares( rec.name, attr ) || ( ! needed && json( value ) === json( defaultOf( rec.name, attr ) ) ) || undefined !== node.attributes?.[ attr ] ) {
				continue;
			}
			const { before, after } = setAttr( node, { attr, value } );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: attr, attr, before, after, widths: [], how: 'scrim', note: 'the draft\'s backdrop beside its drawers (a surface part of kind backdrop)' } );
		}
		look.colour || out.notes.push( `${ ref }: the draft's backdrop paints no plain colour, so ${ rec.name } keeps its own scrim colour` );
	}
	return out;
}
