// A short piece of draft text written inline and alone on its line (Spec 48 FR-48-8; a small heading label above a title). The
// draft draws it inside its parent's line box, where its own line height and its top and bottom margins do nothing; the block that
// holds it prints a box of its own, as high as its own line height, with the letters in its middle. This pass, made on the draft
// reads before Fill resolves anything or works out any space (fill.mjs, before the other folds), reads the piece as its whole line
// (`lineBox`, lib/fill-read-collect.mjs::collectMany): its box is the line's, its line height the line's where the piece's own
// differs, and its top and bottom margins 0, so the space above and below it is measured from the line and written once. Letters
// the draft draws elsewhere than a block with that line height would (`lineBox.shift`, read off both) keep that distance as
// padding on one side, taken off the margin on the other; a block that draws itself as an inline-level box on a line (`calFor`,
// its calibrated display, and its parent lays no flex or grid) gets neither, since the pair moves nothing there. A block whose
// calibration record says its padding setting changes its own display (it draws a box, and hugs its words, once padded, so words
// centred or right by their alignment would go left) keeps the distance as a pair of margins instead. A piece that paints
// a box or pads above or below is left as read, since a taller box would stretch what it draws. Solve and the walker compare the
// block with the draft's own element, so the values written that differ from it are named in the divergence ledger. Mutates
// `reads`; returns { lines, ledger }.
import { paintedProps } from './css-families.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { paintsNoBox } from './fill-cross-start.mjs';
import { nextId } from './ledger.mjs';
import { defaultPaint } from './fill-prop.mjs';
import { needsArgument } from './needs-argument.mjs';

const px = ( v ) => parseFloat( v ) || 0;
const WALKED = { 1440: [ 1440, 1920 ] };

// Whether a read is an inline piece that can be read as its line.
export const standsAsLine = ( snap ) => !! snap?.lineBox && paintsNoBox( snap.styles ) && 0 === px( snap.styles[ 'padding-top' ] ) && 0 === px( snap.styles[ 'padding-bottom' ] );

export function foldInlineLine( { reads, nodes, flat, refOf, calFor = needsArgument( 'foldInlineLine', 'calFor' ), scope = '', entries = [], date = new Date().toISOString().slice( 0, 10 ) } ) {
	const out = { lines: [], ledger: [] };
	const rootOf = ( rec ) => rec?.targets.find( ( t ) => '' === ( t.slot ?? '' ) && ! t.state );
	const drawnAs = ( rec, w ) => ( rec && calFor ? defaultPaint( calFor( rec.name, rec ), '', w, 'display' ) : undefined );
	// Whether the block's own element stands on a line of text, where padding and margin move no letter up or down.
	const standsOnLine = ( rec, w ) => {
		const parent = nodes.find( ( n ) => n.index === rec.parent );
		const holder = reads.widths[ w ]?.[ rootOf( parent )?.id ]?.styles?.display ?? drawnAs( parent, w );
		return /^inline/.test( drawnAs( rec, w ) ?? '' ) && ! /(flex|grid)$/.test( holder ?? '' );
	};
	// Whether padding alone makes the block draw itself another way (its record: the padding setting's effects name its display).
	const paddingBoxes = ( rec ) => !! calFor && Object.values( calFor( rec.name, rec )?.settings ?? {} )
		.some( ( s ) => s && paintedProps( s ).includes( 'padding' ) && ! s.slot && ! s.state && s.effects?.includes( '|display' ) );
	for ( const rec of nodes ) {
		const root = rootOf( rec );
		const folded = [];
		for ( const w of root ? Object.keys( reads?.widths || {} ).map( Number ) : [] ) {
			const snap = reads.widths[ w ]?.[ root.id ];
			if ( ! standsAsLine( snap ) ) {
				continue;
			}
			const { y, h, own, shift } = snap.lineBox;
			const move = standsOnLine( rec, w ) ? 0 : Math.round( shift );
			// The distance is room above or below the line: padding, or for a block padding would box, the same pair as margins.
			const margins = !! move && paddingBoxes( rec );
			const room = margins ? 0 : Math.abs( move );
			const box = { y: y + ( margins ? move : Math.min( move, 0 ) ), h: h + room };
			snap.layoutRect = { ...snap.layoutRect, ...box };
			snap.rect = { ...snap.rect, ...box };
			const set = margins ? { 'margin-top': `${ move }px`, 'margin-bottom': `${ -move }px` } : { 'margin-top': '0px', 'margin-bottom': '0px' };
			Math.abs( h - own ) >= PX_TOL && ( set[ 'line-height' ] = `${ h }px` );
			if ( room ) {
				const [ pad, margin ] = move > 0 ? [ 'padding-top', 'margin-bottom' ] : [ 'padding-bottom', 'margin-top' ];
				set[ pad ] = `${ room }px`;
				set[ margin ] = `-${ room }px`;
			}
			const changed = Object.entries( set ).filter( ( [ prop, value ] ) => undefined !== snap.styles[ prop ] && snap.styles[ prop ] !== value );
			changed.forEach( ( [ prop, value ] ) => folded.push( { w, prop, value } ) );
			Object.assign( snap.styles, set );
			const declared = reads.declared?.[ w ]?.[ root.id ];
			declared && Object.assign( declared, set );
		}
		if ( ! folded.length ) {
			continue;
		}
		// The 16px sweep read the piece's own values: none of them is what the line draws.
		for ( const prop of new Set( [ 'line-height', 'margin-top', 'margin-bottom', ...folded.map( ( f ) => f.prop ) ] ) ) {
			reads.sweep?.[ root.id ] && delete reads.sweep[ root.id ][ prop ];
		}
		const node = refOf( flat[ rec.index ] );
		const groups = new Map();
		folded.forEach( ( f ) => groups.set( `${ f.prop }|${ f.value }`, [ ...( groups.get( `${ f.prop }|${ f.value }` ) ?? [] ), f.w ] ) );
		for ( const [ key, widths ] of groups ) {
			const [ property, value ] = key.split( '|' );
			const stated = [ ...new Set( widths.flatMap( ( w ) => WALKED[ w ] ?? [ w ] ) ) ].sort( ( a, b ) => a - b );
			const taken = [ ...entries, ...out.ledger ];
			taken.some( ( e ) => e.scope === scope && e.node === node && ! e.path && e.property === property && e.expected?.value === value && JSON.stringify( e.widths ) === JSON.stringify( stated ) )
				|| out.ledger.push( { id: nextId( taken ), scope, node, path: '', state: '*', property, widths: stated, expected: { value }, reason: 'the draft writes these words inline, alone on their line, so they take the line\'s height and stand where its letters stand; the block that holds them prints that line', decided: `${ date } FR-48-8` } );
		}
		out.lines.push( `node ${ rec.index } ${ rec.name }: inline words alone on their line are read as the line (${ [ ...groups ].map( ( [ key, widths ] ) => `${ key.replace( '|', ' ' ) } at ${ widths.join( ', ' ) }px` ).join( '; ' ) })` );
	}
	return out;
}
