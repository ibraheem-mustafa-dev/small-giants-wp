// The mark a block draws for a draft's own mark (a plus, a cross, an arrow beside a question), whether the draft types it as a
// character or draws it as an svg, alone or inside a ring. data/glyph-parts.json `mark` names the settings; the draft element read is
// the drawing itself (the svg inside the part) or the typed character, never the ring around it.
//   - size: the draft's ink divided by the share of its box the block's glyph fills (lib/fill-glyph-ink.mjs::sizeOfInk);
//   - stroke: the line width the draft paints, in the units of the block's 24 unit Lucide drawing at that size;
//   - colour: a mark with no colour of its own takes the colour of the words beside it in every state, so it is written as
//     currentColor and no hover colour of its own is kept;
//   - row height: a typed mark's line is often taller than the drawing that replaces it, and the draft's row is as tall as that line,
//     so where the block draws no ring the row's minimum height holds the line, its padding and its border.
import fs from 'node:fs';
import { setAttr } from './tree.mjs';
import { sizeOfInk } from './fill-glyph-ink.mjs';
import { strokeRendered } from './fill-caret-stroke.mjs';
import { answer } from './fill-regap.mjs';

const PARTS = JSON.parse( fs.readFileSync( new URL( '../data/glyph-parts.json', import.meta.url ), 'utf8' ) ).parts;
const WIDTHS = [ [ 1440, 'desktop' ], [ 768, 'tablet' ], [ 375, 'mobile' ] ];
const VIEWBOX = 24;
const STROKE_DEFAULT = 2;

const round2 = ( v ) => Math.round( v * 100 ) / 100;
const px = ( v ) => parseFloat( v ) || 0;
const stepsOf = ( slot ) => String( slot ?? '' ).split( /\s*>\s*|\s+/ ).filter( Boolean );
const isDrawing = ( step ) => /^(?:svg|img)$/i.test( step ?? '' );
const partOf = ( slot ) => stepsOf( slot ).filter( ( s ) => ! isDrawing( s ) ).at( -1 )?.replace( /^\./, '' );

// Per device values as the block stores them: a narrower device is kept only where it differs from the wider one.
function perDevice( values ) {
	const out = {};
	let wider;
	for ( const [ , device ] of WIDTHS ) {
		if ( undefined !== values[ device ] && values[ device ] !== wider ) {
			out[ device ] = values[ device ];
			wider = values[ device ];
		}
	}
	return out;
}

// The first target that reads a mark, the drawing inside the part before the part itself (a typed character is the part).
function markTarget( targets, part, reads ) {
	const named = targets.filter( ( t ) => partOf( t.slot ) === part );
	named.sort( ( a, b ) => Number( isDrawing( stepsOf( b.slot ).at( -1 ) ) ) - Number( isDrawing( stepsOf( a.slot ).at( -1 ) ) ) );
	return named.find( ( t ) => WIDTHS.some( ( [ w ] ) => {
		const ink = reads.widths?.[ w ]?.[ t.id ]?.glyphInk;
		return ink && ( ink.text || ink.markup );
	} ) ) ?? null;
}

// nodes: Fill's records ({ index, name, targets }); flat: the tree's nodes by index; refOf( node ): its ref; reads: Fill's draft
// reads; declares( block, attr ): whether the block has that setting. Returns { writes, notes, floors }, `floors` the rows whose
// minimum height was raised ({ index, part }).
export function glyphMarkWrites( { nodes, flat, refOf, reads, declares } ) {
	const out = { writes: [], notes: [], floors: [] };
	for ( const rec of nodes ) {
		for ( const [ part, { mark } ] of Object.entries( PARTS[ rec.name ] ?? {} ) ) {
			const target = mark ? markTarget( rec.targets, part, reads ) : null;
			if ( ! target ) {
				continue;
			}
			const node = flat[ rec.index ];
			const put = ( attr, value, prop, widths, why ) => {
				if ( ! declares( rec.name, attr ) || JSON.stringify( node.attributes?.[ attr ] ) === JSON.stringify( value ) ) {
					return;
				}
				const { before, after } = setAttr( node, { attr, value, merge: 'replace' } );
				out.writes.push( { node: refOf( node ), index: rec.index, block: rec.name, slot: target.slot, prop, attr, before, after, widths, how: 'glyph-mark' } );
				out.notes.push( `${ refOf( node ) } ${ rec.name }: ${ why }, so ${ attr } is ${ JSON.stringify( after ) }` );
			};
			const snaps = WIDTHS.map( ( [ w, device ] ) => ( { w, device, s: reads.widths?.[ w ]?.[ target.id ] } ) );
			const sized = snaps.map( ( x ) => ( { ...x, j: sizeOfInk( { block: rec.name, slot: target.slot, attributes: node.attributes, read: x.s?.glyphInk, box: x.s?.rect?.w } ) } ) ).filter( ( x ) => x.j?.size > 0 );
			if ( ! sized.length ) {
				continue;
			}
			const widths = sized.map( ( x ) => x.w );
			put( mark.size, perDevice( Object.fromEntries( sized.map( ( x ) => [ x.device, x.j.size ] ) ) ), 'width', widths, `the draft mark draws ${ round2( sized[ 0 ].j.ink ) }px of ink` );

			const [ first ] = sized;
			const line = first.s.glyphInk.text?.stroke ?? strokeRendered( first.s.stroke );
			if ( line > 0 ) {
				const value = Math.min( 4, Math.max( 0.25, round2( ( line * VIEWBOX ) / first.j.size ) ) );
				if ( Math.abs( value - STROKE_DEFAULT ) > 0.1 || undefined !== node.attributes?.[ mark.stroke ] ) {
					put( mark.stroke, value, 'stroke-width', [ first.w ], `the draft mark's line paints ${ round2( line ) }px` );
				}
			}

			const headers = mark.row ? rec.targets.filter( ( t ) => partOf( t.slot ) === mark.row.part ) : [];
			const headerAt = ( w ) => headers.map( ( t ) => reads.widths?.[ w ]?.[ t.id ] ).find( ( s ) => s?.rect );

			// The mark follows the words: it, and the part it sits in, declare no colour, and it paints in the header's colour.
			const header = headerAt( first.w );
			const colourSet = rec.targets.filter( ( t ) => partOf( t.slot ) === part ).some( ( t ) => undefined !== reads.declared?.[ first.w ]?.[ t.id ]?.color );
			const followsInk = first.s.glyphInk.text || first.s.svg?.followsColour;
			if ( header && ! colourSet && followsInk && header.styles?.color && header.styles.color === ( first.s.styles?.color ?? header.styles.color ) && declares( rec.name, mark.colour ) ) {
				put( mark.colour, 'currentColor', 'color', [ first.w ], 'the draft mark has no colour of its own and takes the colour of the words beside it' );
				if ( node.attributes?.[ mark.colourHover ] ) {
					put( mark.colourHover, '', 'color', [ first.w ], 'the draft mark follows the words when they are hovered' );
				}
			}

			if ( ! mark.row || node.attributes?.[ mark.row.ring ] || ! declares( rec.name, mark.row.setting ) ) {
				continue;
			}
			const held = node.attributes?.[ mark.row.setting ] ?? {};
			const heights = {};
			let inherited;
			let raised = false;
			for ( const { w, device, s, j } of sized ) {
				const row = headerAt( w );
				inherited = held[ device ] ?? inherited;
				const height = s.glyphInk.text && ! s.glyphInk.boxed && s.rect?.h > j.size && row ? Math.round( s.rect.h + [ 'padding-top', 'padding-bottom', 'border-top-width', 'border-bottom-width' ].reduce( ( sum, p ) => sum + px( row.styles?.[ p ] ), 0 ) ) : null;
				const least = null !== height && height <= row.rect.h + 1 && height > px( inherited ?? row.styles?.[ 'min-height' ] ) ? height : inherited;
				raised = raised || least !== inherited;
				undefined !== least && ( heights[ device ] = least );
			}
			if ( raised ) {
				put( mark.row.setting, perDevice( heights ), 'min-height', widths, 'the draft row is as tall as the typed mark\'s line with its padding' );
				out.floors.push( { index: rec.index, part: mark.row.part } );
			}
		}
	}
	return out;
}

// A raised floor holds every row under that block: a row's own lower declared minimum height must not reach Custom CSS, where it
// would beat the setting. Returns { unmapped, answered } for passSettled, under `held-by-setting`.
export function floorHeld( { unmapped, nodes, flat, refOf, floors } ) {
	const byIndex = new Map( nodes.map( ( n ) => [ n.index, n ] ) );
	const rows = new Set();
	for ( const rec of nodes ) {
		for ( let above = rec; above; above = byIndex.get( above.parent ) ) {
			floors.filter( ( f ) => f.index === above.index ).forEach( ( f ) => rows.add( `${ refOf( flat[ rec.index ] ) }|${ f.part }` ) );
		}
	}
	const held = ( u ) => 'min-height' === u.property && ! u.state && rows.has( `${ u.node }|${ partOf( u.slot ) }` );
	return {
		unmapped: unmapped.filter( ( u ) => ! held( u ) ),
		answered: unmapped.filter( held ).map( ( u ) => ( { ...answer( u, u.widths ?? [] ), settledDetail: `the row's minimum height is held by the setting of the block above (was: ${ u.reason })` } ) ),
	};
}
