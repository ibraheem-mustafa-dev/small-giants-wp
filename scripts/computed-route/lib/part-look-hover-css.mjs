// The hover looks of a surface's parts that no setting of its block holds, as rows in lib/fill-part-look.mjs::cssLooksOf's shape with `state`
// 'hover', for lib/fill-part-css.mjs. The draft read gives every located instance its own hover (lib/part-look-hover.mjs: `hovered`); a hover-state
// setting or a button preset that holds a look keeps it. A row is written for:
//   - each look a part's own hover changes and nothing on the block holds;
//   - the resting transition the draft gives a part whose hover this writes, a setting of its own holds or it wears from another part (`like`),
//     unless the block paints the part's transition itself (`timed`: a button preset, or a transition setting) or that other part's preset does;
//   - the resting look of a part whose live selector narrows such a part's, or that is beside it (`like`), and that the draft leaves still: the
//     wider rule would paint it too (the current tab beside the tabs that lift);
//   - the resting look of a part the draft leaves still and the block's own stylesheet hovers;
//   - each look the draft's press (`:active`, `pressed`) changes, with `state` 'active', where the block does not paint its button preset's press itself;
//   - the hovered look of a part the draft does not press, with `state` 'active', where the press of a part it narrows or wears (`like`) would reach it.
// Parts read from one draft element (a button, its wrapper and its words; a row and its cells) share its one hover: what a setting of any of them holds
// is held for all, a part whose live selector is inside another's leaves the hover to that outer one, and a part with no box settings leaves it to the
// one that has them (the button, not its wrapper), each only where the other was read from every element the part was.
// Pure: the located instances in, rows out.
import { HOVER_LOOKS } from './part-look-hover.mjs';
import { NOTHING } from './part-look-beyond.mjs';
import { sharedParts } from './fill-part-look.mjs';
import { WIDTHS } from './fill-regap.mjs';
import { transformShape } from './fill-builtin-button.mjs';

const WIDEST = 1440;
// The hover looks a button preset gives (theme.json custom buttonPresets: hover-background, hover-text, hover-border, hover-transform).
const MOVES = { translate: 'transform', 'translate-y': 'transform' };
const PRESET_HOVERS = [ 'background-color', 'color', 'border-color', 'transform' ];
const RAW = new Set( [ 'transform', 'opacity' ] );
const STILL = { ...NOTHING, transform: 'none', opacity: '1' };
const n2 = ( n ) => Math.round( n * 100 ) / 100;

// A computed transform as short CSS text: a pure move as translate().
export function transformText( computed ) {
	const t = transformShape( computed );
	return t?.pure ? ( t.tx || t.ty ? `translate(${ n2( t.tx ) }px, ${ n2( t.ty ) }px)` : 'none' ) : String( computed );
}

// The hover looks of a part the block's settings or its button preset hold. `rows`: the block's framework-database rows; `writes`: the surface's
// writes; `buttons`: lib/fill-builtin-button.mjs::applyBuiltinButtons' record of each built-in button.
export function heldHover( { part, rows, writes, buttons = [] } ) {
	const of = new Map( rows.filter( ( r ) => r.css_element === part && 'hover' === r.css_state && r.css_property ).map( ( r ) => [ r.attr_name, String( r.css_property ).split( ',' ).map( ( p ) => MOVES[ p.trim() ] ?? p.trim() ) ] ) );
	const named = ( w ) => ( w.part === part && ! w.companionOf ? /^(.+) \(hover\)$/.exec( String( w.property ) )?.[ 1 ] : null );
	return new Set( [
		...writes.flatMap( ( w ) => [ ...( of.get( w.attr ) || [] ), ...( named( w ) ? [ named( w ) ] : [] ) ] ),
		...( buttons.some( ( b ) => b.part === part && b.preset ) ? PRESET_HOVERS : [] ),
	] );
}

// The looks the block's stylesheet gives a class under the pointer (`rules`: lib/fill-part-css.mjs::sheetOf).
const SAID = { background: 'background-color', 'background-color': 'background-color', color: 'color', 'border-color': 'border-color', 'box-shadow': 'box-shadow', 'text-decoration': 'text-decoration', 'text-decoration-line': 'text-decoration', transform: 'transform', opacity: 'opacity' };
export function sheetHovers( rules, cls ) {
	const ends = new RegExp( `\\.${ cls.replace( /[-/]/g, '\\$&' ) }(?![\\w-])[^\\s>+~]*:hover$` );
	return new Set( rules.filter( ( r ) => r.selectors.some( ( s ) => ends.test( s ) ) ).flatMap( ( r ) => [ ...r.body.matchAll( /(?:^|;)\s*([a-z-]+)\s*:/g ) ].map( ( m ) => SAID[ m[ 1 ] ] ).filter( Boolean ) ) );
}

const lastOf = ( sel ) => String( sel ?? '' ).trim().split( /\s+/ ).pop();
// Whether a selector finds only elements another one finds too: the same last element with more classes, states or attributes.
const within = ( sel, wider ) => {
	const [ a, b ] = [ lastOf( sel ), lastOf( wider ) ];
	return sel !== wider && !! b && a.startsWith( b ) && /^([.:[]|$)/.test( a.slice( b.length ) );
};

// `reads` { part: { width: [ instance ] } }, `selectors` each part's live selector (null: the CSS writer finds it), `beyond` the block's
// `beyondSettings`, `held( part )` the hover looks its settings hold, `boxed( part )` whether its settings draw a box, `sheet` its stylesheet's rules, and `read( part, instances )` a part's looks as no
// setting held any of them. `presses( part )`: whether the block paints the part's pressed look itself (a button preset's active-* tokens).
// `timed( part )`: whether it paints the part's transition itself. `shifted( part )`: whether a setting holds the part's resting move
// through `translate`, so the live part's resting `transform` is none.
export function hoverLooks( { block, reads, selectors = {}, beyond = {}, held = () => new Set(), boxed = () => false, presses = () => false, timed = () => false, shifted = () => false, sheet = [], read } ) {
	const out = [];
	const notes = [];
	const entryOf = ( part ) => ( 'string' === typeof beyond[ part ] ? { selector: beyond[ part ] } : beyond[ part ] ?? {} );
	const at = ( part ) => entryOf( part ).selector ?? entryOf( part ).hover ?? selectors[ part ] ?? null;
	// A part that wears another's settings (`like`) with the same hover keeps it through them.
	const worn = ( part, property, draft ) => {
		const other = entryOf( part ).like;
		const its = other && held( other ).has( property ) ? valuesOf( other, shown( other, () => true ), ( i ) => i.hovered.styles, [ property ] )[ 0 ][ 1 ] : null;
		return !! its && JSON.stringify( its ) === JSON.stringify( draft );
	};
	const put = ( part, property, draft, more = {} ) => out.push( { block, part, selector: at( part ), property, draft, state: 'hover', beyond: true, direct: true, ...more } );
	const pushed = ( part ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, ( reads[ part ]?.[ w ] || [] ).filter( ( i ) => i.pressed ) ] ) );
	const shown = ( part, keep ) => Object.fromEntries( WIDTHS.map( ( w ) => [ w, ( reads[ part ]?.[ w ] || [] ).filter( ( i ) => i.hovered && keep( i ) ) ] ) );
	// The value of each named look per width, from the instances `styles` gives; null where the instances differ.
	const valuesOf = ( part, instances, styles, properties ) => {
		const views = Object.fromEntries( Object.entries( instances ).map( ( [ w, l ] ) => [ w, l.map( ( i ) => ( { ...i, styles: styles( i ) } ) ) ] ) );
		const looks = read( part, views );
		return properties.map( ( property ) => {
			const look = looks.find( ( l ) => l.property === property );
			const raw = ( i ) => ( 'transform' === property ? transformText( i.styles.transform ?? 'none' ) : String( i.styles.opacity ?? 1 ) );
			const agreed = ( w ) => [ ...new Set( views[ w ].map( raw ) ) ];
			if ( RAW.has( property ) ? WIDTHS.some( ( w ) => agreed( w ).length > 1 ) : look?.conflicts?.length ) {
				return [ property, null ];
			}
			return [ property, Object.fromEntries( WIDTHS.filter( ( w ) => views[ w ].length ).map( ( w ) => [ w, RAW.has( property ) ? agreed( w )[ 0 ] : look?.draft?.[ w ] ?? STILL[ property ] ?? null ] ) ) ];
		} );
	};
	const lined = ( i ) => parseFloat( i.styles[ 'border-top-width' ] ) > 0 && ! /^(none|hidden)$/.test( i.styles[ 'border-top-style' ] );
	const moves = new Map();
	const presser = new Map();
	const sharing = sharedParts( reads );
	const outer = ( part, other ) => !! at( part ) && !! at( other ) && /^\s*[\s>]/.test( at( part ).slice( at( other ).length ) ) && at( part ).startsWith( at( other ) );
	const named = ( part ) => !! at( part ) && ! at( part ).includes( ',' );
	const drawnBy = ( part, other ) => boxed( other ) && ! boxed( part ) && named( other ) && lastOf( at( part ) ) !== lastOf( at( other ) );
	for ( const part of Object.keys( reads ) ) {
		const hovering = shown( part, ( i ) => i.hovered.changed.length );
		const all = Object.values( hovering ).flat();
		const { at: from, shares } = sharing( part );
		const same = shares.filter( ( other ) => from.every( ( e ) => sharing( other ).at.includes( e ) ) );
		if ( same.some( ( other ) => outer( part, other ) || drawnBy( part, other ) ) ) {
			continue;
		}
		const pushing = pushed( part );
		const down = Object.values( pushing ).flat();
		down.length && presser.set( part, new Set( down.flatMap( ( i ) => i.pressed.changed ) ) );
		if ( down.length && ! presses( part ) ) {
			const looks = HOVER_LOOKS.filter( ( p ) => down.some( ( i ) => i.pressed.changed.includes( p ) && ( 'border-color' !== p || lined( i ) ) ) );
			const press = ( name ) => valuesOf( name, pushed( name ), ( i ) => i.pressed.styles, looks );
			// A part that wears the settings of a button whose preset presses it (`like`) presses through them where the draft presses both the same.
			const { like } = entryOf( part );
			const values = press( part );
			! ( like && presses( like ) && JSON.stringify( press( like ) ) === JSON.stringify( values ) ) && values.forEach( ( [ property, draft ] ) => ( draft ? put( part, property, draft, { state: 'active' } ) : notes.push( `${ part }: its copies differ in ${ property } when pressed, so that press is not written` ) ) );
		}
		const taken = new Set( [ part, ...shares ].flatMap( ( p ) => [ ...held( p ) ] ) );
		const changed = HOVER_LOOKS.filter( ( p ) => ! taken.has( p ) && all.some( ( i ) => i.hovered.changed.includes( p ) && ( 'border-color' !== p || lined( i ) ) ) );
		const values = changed.length ? valuesOf( part, hovering, ( i ) => i.hovered.styles, changed ) : [];
		values.filter( ( [ , v ] ) => ! v ).forEach( ( [ p ] ) => notes.push( `${ part }: its copies differ in ${ p } under the pointer, so that hover is not written` ) );
		const agreed = values.filter( ( [ property, v ] ) => v && ! worn( part, property, v ) );
		// A hover worn from another part (`like`) changes through that part's settings, whose transition reaches this part only where a preset paints it.
		const wears = values.some( ( [ property, v ] ) => v && worn( part, property, v ) ) && ! timed( entryOf( part ).like );
		// A hovered transform is absolute: the part's resting transform goes with it (`rest`, per width, null where the copies differ), so a writer
		// that holds the move as a change from rest (lib/part-hover-motion.mjs) can tell a move from a transform the part already wears.
		const resting = agreed.some( ( [ property ] ) => 'transform' === property ) ? valuesOf( part, hovering, ( i ) => i.styles, [ 'transform' ] )[ 0 ][ 1 ] : null;
		agreed.forEach( ( [ property, draft ] ) => put( part, property, draft, 'transform' === property ? { rest: resting } : {} ) );
		agreed.length && moves.set( part, new Set( agreed.map( ( [ p ] ) => p ) ) );
		const mine = held( part );
		const eased = agreed.length || wears || HOVER_LOOKS.some( ( p ) => mine.has( p ) && all.some( ( i ) => i.hovered.changed.includes( p ) ) );
		const timing = [ ...new Set( all.map( ( i ) => i.hovered.transition ) ) ];
		eased && ! timed( part ) && 1 === timing.length && timing[ 0 ] && put( part, 'transition', { [ WIDEST ]: timing[ 0 ] }, { state: 'rest' } );
	}
	for ( const part of Object.keys( reads ) ) {
		const resting = shown( part, () => true );
		if ( ! at( part ) || ! Object.values( resting ).flat().length ) {
			continue;
		}
		const cls = /\.([\w-]+)(?:\[[^\]]*\])*$/.exec( at( part ) )?.[ 1 ];
		const reaching = ( map ) => [ ...new Set( [ ...map ].filter( ( [ other ] ) => other !== part && ( entryOf( part ).like === other || within( at( part ), at( other ) ) ) ).flatMap( ( [ , props ] ) => [ ...props ] ) ) ];
		const wider = reaching( moves );
		const changes = new Set( Object.values( resting ).flat().flatMap( ( i ) => i.hovered.changed ) );
		const still = [ ...new Set( [ ...wider, ...( cls ? sheetHovers( sheet, cls ) : [] ) ] ) ].filter( ( p ) => ! changes.has( p ) && ! held( part ).has( p ) );
		still.length && valuesOf( part, resting, ( i ) => i.styles, still ).filter( ( [ , v ] ) => v ).forEach( ( [ property, draft ] ) => put( part, property, 'transform' === property && shifted( part ) ? Object.fromEntries( Object.keys( draft ).map( ( w ) => [ w, 'none' ] ) ) : draft, { still: true } ) );
		const unpressed = reaching( presser ).filter( ( p ) => ! presser.get( part )?.has( p ) );
		unpressed.length && valuesOf( part, resting, ( i ) => i.hovered.styles, unpressed ).filter( ( [ , v ] ) => v ).forEach( ( [ property, draft ] ) => put( part, property, draft, { state: 'active' } ) );
	}
	return { looks: out, notes };
}
