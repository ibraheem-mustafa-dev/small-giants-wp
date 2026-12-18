// The header menu's button face (Spec 48 FR-48-8; sgs/nav-bar-menu `triggerMode` and `triggerLabel`, Spec 36) from the draft. A
// draft menu button draws its bars, its word or both, and which of them it draws changes with the width: one draft's shows the
// bars alone at 375 and the bars with "Menu" beside them at 768. The block sets that per device (`triggerMode`: icon, text or
// icon-and-text; desktop concrete, tablet inherits desktop, mobile inherits tablet), so the face the draft draws at each width the
// button is drawn at is written as the tiers where it changes, and the word the label holds is written as `triggerLabel` when
// it is not the block's own default. The face carries two more things the draft decides: which side the bars sit on
// (`triggerIconPosition`: before when the draft draws the bars ahead of the word at every width it draws both) and the width of
// the bars' box (`burgerIconWidth`, written at each width the draft's box is not the width the block paints it at: a draft's can be
// 22px where the block's is 24px).
//
// The three parts are read as the nav's own slots (`.sgs-nav-bar-menu__burger`, `__burger-icon`, `__burger-text`): a part is drawn
// at a width when its read has a box with width. A width the button is not drawn at (the bar shows instead) says nothing and
// inherits the tier above. A menu whose face already carries a value, or whose button the draft never reads, writes nothing.
import { setAttr } from './tree.mjs';

export const TRIGGER_MODE = 'triggerMode';
export const TRIGGER_LABEL = 'triggerLabel';
export const ICON_POSITION = 'triggerIconPosition';
export const ICON_WIDTH = 'burgerIconWidth';
const PX_TOL = 0.5;
const TIERS = [ [ 'desktop', 1440 ], [ 'tablet', 768 ], [ 'mobile', 375 ] ];
const PART = { button: /__burger$/, icon: /__burger-icon$/, text: /__burger-text$/ };

const drawn = ( snap ) => !! snap && ! snap.missing && Number( snap.rect?.w ) > 0;
const modeOf = ( icon, text ) => ( icon && text ? 'icon-and-text' : text ? 'text' : 'icon' );

// The mode the draft's button draws at each width it is drawn at: { 1440: 'icon', ... } (a width with no button is absent).
export function modesByWidth( { reads, parts } ) {
	const out = {};
	for ( const [ , w ] of TIERS ) {
		const at = ( t ) => ( t ? reads.widths?.[ w ]?.[ t.id ] : null );
		if ( ! drawn( at( parts.button ) ) ) {
			continue;
		}
		out[ w ] = modeOf( drawn( at( parts.icon ) ), drawn( at( parts.text ) ) );
	}
	return out;
}

// The tier object that gives each width its mode with the block's inheritance (tablet from desktop, mobile from tablet, desktop
// from `base`): only the tiers where the mode changes are named. null when no width is drawn or every drawn width is the base.
export function tiersOf( byWidth, base = 'icon' ) {
	const out = {};
	let inherited = base;
	for ( const [ tier, w ] of TIERS ) {
		const want = byWidth[ w ] ?? inherited;
		if ( want !== inherited ) {
			out[ tier ] = want;
		}
		inherited = want;
	}
	return Object.keys( out ).length ? out : null;
}

// The reads of a menu's button parts with the widths the menu's own breakpoint also covers added. The button decides which widths those
// are (`widen` over the widths it is drawn at); each part then takes its read at the button's widest drawn width there, a part not
// drawn at that width included (the word beside the bars at a width, not at another, stays as the draft draws it at the source width).
function widenedReads( rec, parts, reads, widen ) {
	const buttonAt = Object.fromEntries( TIERS.map( ( [ , w ] ) => [ w, reads.widths?.[ w ]?.[ parts.button.id ] ] ).filter( ( [ , s ] ) => drawn( s ) ) );
	const extra = Object.keys( widen( rec, buttonAt ) ).map( Number ).filter( ( w ) => ! ( w in buttonAt ) );
	const from = Math.max( ...Object.keys( buttonAt ).map( Number ) );
	if ( ! extra.length || ! Number.isFinite( from ) ) {
		return reads;
	}
	const widths = { ...reads.widths };
	for ( const w of extra ) {
		widths[ w ] = { ...widths[ w ], ...Object.fromEntries( Object.values( parts ).filter( Boolean ).map( ( t ) => [ t.id, reads.widths[ from ]?.[ t.id ] ?? { missing: true } ] ) ) };
	}
	return { ...reads, widths };
}

// nodes: Fill's records ({ index, name, targets }); flat: the tree's nodes by index; refOf( node ): its ref; reads: Fill's draft reads;
// declares( block, attr ): whether the block has that setting; defaultOf( block, attr ): the setting's default (parsed) or undefined;
// paintedWidthOf( rec, target, width ): the width in px the block paints that part at, or undefined when its calibration has none;
// widen( rec, snaps ): a part's reads by width ({ width: snap }, drawn widths only) with the widths its block's own breakpoint also
// covers added (the default leaves them as read).
// Returns { writes, notes }.
export function burgerTriggerWrites( { nodes, flat, refOf, reads: draftReads, declares, defaultOf, paintedWidthOf = () => undefined, widen = ( rec, snaps ) => snaps } ) {
	const out = { writes: [], notes: [] };
	for ( const rec of nodes ) {
		if ( ! declares( rec.name, TRIGGER_MODE ) ) {
			continue;
		}
		const node = flat[ rec.index ];
		const parts = Object.fromEntries( Object.entries( PART ).map( ( [ key, re ] ) => [ key, rec.targets.find( ( t ) => re.test( String( t.slot ?? '' ) ) ) ] ) );
		if ( ! parts.button || ! parts.icon ) {
			continue;
		}
		const reads = widenedReads( rec, parts, draftReads, widen );
		const byWidth = modesByWidth( { reads, parts } );
		if ( ! Object.keys( byWidth ).length ) {
			continue;
		}
		const ref = refOf( node );
		const base = defaultOf( rec.name, TRIGGER_MODE )?.desktop ?? 'icon';
		const tiers = undefined === node.attributes?.[ TRIGGER_MODE ] ? tiersOf( byWidth, base ) : null;
		if ( tiers ) {
			const { before, after } = setAttr( node, { attr: TRIGGER_MODE, value: { desktop: base, ...tiers }, merge: 'replace' } );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'display', attr: TRIGGER_MODE, before, after, widths: Object.keys( byWidth ).map( Number ), how: 'burger-trigger' } );
			out.notes.push( `${ ref } ${ rec.name }: the draft's menu button draws ${ Object.entries( byWidth ).map( ( [ w, m ] ) => `${ m } at ${ w }` ).join( ', ' ) }, so ${ TRIGGER_MODE } is ${ JSON.stringify( after ) }` );
		}
		if ( declares( rec.name, TRIGGER_LABEL ) && undefined === node.attributes?.[ TRIGGER_LABEL ] && parts.text ) {
			const words = TIERS.map( ( [ , w ] ) => reads.widths?.[ w ]?.[ parts.text.id ] ).filter( ( s ) => drawn( s ) && s.words ).map( ( s ) => s.words )[ 0 ];
			if ( words && words !== defaultOf( rec.name, TRIGGER_LABEL ) ) {
				const { before, after } = setAttr( node, { attr: TRIGGER_LABEL, value: words, merge: 'replace' } );
				out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'content', attr: TRIGGER_LABEL, before, after, widths: [], how: 'burger-trigger' } );
			}
		}
		if ( declares( rec.name, ICON_POSITION ) && undefined === node.attributes?.[ ICON_POSITION ] && parts.text && 'before' !== defaultOf( rec.name, ICON_POSITION ) ) {
			const both = TIERS.map( ( [ , w ] ) => [ reads.widths?.[ w ]?.[ parts.icon.id ], reads.widths?.[ w ]?.[ parts.text.id ] ] ).filter( ( [ i, t ] ) => drawn( i ) && drawn( t ) );
			if ( both.length && both.every( ( [ i, t ] ) => i.rect.x < t.rect.x ) ) {
				const { before, after } = setAttr( node, { attr: ICON_POSITION, value: 'before', merge: 'replace' } );
				out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: 'order', attr: ICON_POSITION, before, after, widths: [], how: 'burger-trigger' } );
			}
		}
		if ( declares( rec.name, ICON_WIDTH ) && undefined === node.attributes?.[ ICON_WIDTH ] ) {
			const value = {};
			for ( const [ tier, w ] of TIERS ) {
				const icon = reads.widths?.[ w ]?.[ parts.icon.id ];
				const painted = drawn( icon ) ? paintedWidthOf( rec, parts.icon, w ) : undefined;
				if ( undefined !== painted && Math.abs( icon.rect.w - painted ) > PX_TOL ) {
					value[ tier ] = `${ Math.round( icon.rect.w * 100 ) / 100 }px`;
				}
			}
			if ( Object.keys( value ).length ) {
				const { before, after } = setAttr( node, { attr: ICON_WIDTH, value, merge: 'replace' } );
				out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: parts.icon.slot, prop: 'width', attr: ICON_WIDTH, before, after, widths: [], how: 'burger-trigger' } );
			}
		}
	}
	return out;
}
