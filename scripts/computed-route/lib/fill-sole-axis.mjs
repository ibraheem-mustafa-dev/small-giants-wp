// A flex box holding one item draws the same in either direction once its two alignments trade places: a row that puts its
// one item at the cross end (`align-items: flex-end`, text at the foot of a picture card) is a column that puts it at the main
// end (`justify-content: flex-end`). A block whose stylesheet lays its root out as a column and has a setting for the main-axis
// alignment only (sgs/mega-aside's `asideJustify`) can then draw a draft that lays the same box out as a row, with no Custom CSS
// for the direction and none for the alignment.
//
// soleAxis( st, rec, ref, cal )   Fill's pass for one node, after its looks are written. It acts where an `align-items` row of the
//   node's root is unmapped for want of a setting, and at every width that row states: the draft's root is a flex row with at most one
//   item in flow, whose `justify-content` leaves that item at the start; and the block's default root is a flex column whose
//   `align-items` stretches or starts its item (so the item's other edge stays where the row puts it). The value is asked of the
//   resolver as `justify-content`; once written, the align-items row and the draft's `flex-direction` row are settled. Returns the
//   settings written.
import { resolveProperty, defaultPaint } from './fill-prop.mjs';
import { visibleChildren } from './fill-width-ladder.mjs';
import { apply, settled } from './fill-resolve-element.mjs';

const START = /^(?:normal|flex-start|start)$/;
const STRETCH = /^(?:normal|stretch|flex-start|start)$/;
const FLEX = /^(?:inline-)?flex$/;

export function soleAxis( st, rec, ref, cal ) {
	const root = rec.targets.find( ( t ) => '' === t.slot );
	const at = ( p ) => st.out.unmapped.findIndex( ( u ) => u.node === ref && '' === ( u.slot ?? '' ) && p === u.property && ! u.state && /^no-setting:/.test( String( u.reason ) ) );
	const i = root && st.db ? at( 'align-items' ) : -1;
	if ( i < 0 ) {
		return [];
	}
	// The widths whose styles the draft read: a state can measure its boxes at more widths (1024, 1920) than it reads styles at.
	const widths = Object.keys( st.reads.widths || {} ).map( Number ).filter( ( w ) => st.reads.widths[ w ]?.[ root.id ] && ! st.reads.widths[ w ][ root.id ].missing && undefined !== st.reads.widths[ w ][ root.id ].styles?.[ 'align-items' ] );
	const draw = ( w ) => st.reads.widths[ w ][ root.id ].styles || {};
	const fits = ( w ) => FLEX.test( draw( w ).display ?? '' ) && 'row' === draw( w )[ 'flex-direction' ] && START.test( draw( w )[ 'justify-content' ] ?? 'normal' ) &&
		( visibleChildren( { nodes: st.nodes, reads: st.reads }, rec, w ) ?? 0 ) <= 1 &&
		FLEX.test( defaultPaint( cal, '', w, 'display' ) ?? '' ) && 'column' === defaultPaint( cal, '', w, 'flex-direction' ) && STRETCH.test( defaultPaint( cal, '', w, 'align-items' ) ?? 'normal' );
	if ( ! widths.length || ! widths.every( fits ) ) {
		return [];
	}
	const draft = Object.fromEntries( widths.map( ( w ) => [ w, draw( w )[ 'align-items' ] ] ) );
	const res = resolveProperty( { node: st.flat[ rec.index ], block: rec.name, prop: 'justify-content', draft, baseline: ( w ) => defaultPaint( cal, '', w, 'justify-content' ), slots: [ '' ], calibration: cal, db: st.db, snapshot: st.snapshot, log: st.snaps } );
	if ( 'written' !== res.status ) {
		return [];
	}
	apply( st, rec, ref, root, 'justify-content', { ...res, how: 'sole-axis', answers: widths }, '' );
	const detail = `one item in flow: the draft's row with align-items ${ [ ...new Set( Object.values( draft ) ) ].join( ', ' ) } is the block's column with justify-content ${ res.writes.map( ( w ) => w.attr ).join( ', ' ) } (lib/fill-sole-axis.mjs)`;
	for ( const p of [ 'align-items', 'flex-direction' ] ) {
		const k = at( p );
		if ( k >= 0 ) {
			const [ row ] = st.out.unmapped.splice( k, 1 );
			settled( st, rec, ref, { slot: '', property: p, value: row.value, widths, reason: 'held-by-setting', detail } );
		}
	}
	return res.writes.map( ( w ) => w.attr );
}
