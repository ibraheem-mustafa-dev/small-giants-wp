// The picture each option of a choice-flow question shows (Spec 43 FR-43-15, Spec 48 FR-48-6). A draft draws an option's picture in
// code, with a different drawing or colour per option, and the block shows a file: so the drawing is written out as an SVG
// file per option, uploaded like any other picture of the client (FR-48-58) and named in the option's `source`.
//   drawing   an inline `svg` in the option's picture band, with each bound attribute at the option's own value;
//   swatch    a band with no drawing, painted by the option's own background: one colour, or a straight gradient.
// Anything else (a bound attribute the item does not hold, another kind of background) gives no picture and a reason.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const BAND = { w: 160, h: 90 }; // The block's 16:9 picture band.
const esc = ( s ) => String( s ).replace( /&/g, '&amp;' ).replace( /"/g, '&quot;' ).replace( /</g, '&lt;' );
const COLOUR = /^(?:#[0-9a-f]{3,8}|(?:rgb|hsl)a?\([^()]*\))$/i;
// The comma-separated parts of a value, a comma inside brackets left alone.
const parts = ( s ) => s.split( /,(?![^(]*\))/ ).map( ( x ) => x.trim() );

// A colour or a straight gradient as an SVG the size of the band, or null. CSS draws the gradient's line through the box's
// centre, long enough for its corners to take the end colours.
export function swatchSvg( value ) {
	const open = `<svg xmlns="http://www.w3.org/2000/svg" width="${ BAND.w }" height="${ BAND.h }" viewBox="0 0 ${ BAND.w } ${ BAND.h }">`;
	const v = String( value ).trim();
	if ( COLOUR.test( v ) ) {
		return `${ open }<rect width="${ BAND.w }" height="${ BAND.h }" fill="${ v }"/></svg>`;
	}
	const [ angle, ...list ] = parts( /^linear-gradient\((.*)\)$/i.exec( v )?.[ 1 ] ?? '' );
	const turn = /^(-?[\d.]+)deg$/.exec( angle );
	const stops = list.map( ( s ) => /^(.*?)(?:\s+([\d.]+)%)?$/.exec( s ) );
	if ( ! turn || stops.length < 2 || stops.some( ( s ) => ! COLOUR.test( s[ 1 ] ) ) || stops.slice( 1, -1 ).some( ( s ) => ! s[ 2 ] ) ) {
		return null;
	}
	const a = Number( turn[ 1 ] ) * Math.PI / 180;
	const half = ( Math.abs( BAND.w * Math.sin( a ) ) + Math.abs( BAND.h * Math.cos( a ) ) ) / 2;
	const at = ( sign ) => [ BAND.w / 2 + sign * half * Math.sin( a ), BAND.h / 2 - sign * half * Math.cos( a ) ].map( ( n ) => Math.round( n * 100 ) / 100 + 0 );
	const [ [ x1, y1 ], [ x2, y2 ] ] = [ at( -1 ), at( 1 ) ];
	const offset = ( s, i ) => s[ 2 ] ?? ( 0 === i ? 0 : 100 );
	// A stop placed before the one ahead of it is drawn where that one is, as CSS draws it.
	return `${ open }<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="${ x1 }" y1="${ y1 }" x2="${ x2 }" y2="${ y2 }">${ stops.map( ( s, i ) => `<stop offset="${ offset( s, i ) }%" stop-color="${ s[ 1 ] }"/>` ).join( '' ) }</linearGradient></defs><rect width="${ BAND.w }" height="${ BAND.h }" fill="url(#g)"/></svg>`;
}

// The markup of an inline svg for one item. t, rec: the flow's record reading (lib/skeleton-choice-flow.mjs); as: the loop's item name;
// valueOf( field ): the item's own value. Null when an attribute reads something the item does not hold, or a part of the drawing
// is conditional, styled or worded.
export function drawnSvg( { t, rec, key, as, valueOf } ) {
	const draw = ( k, root ) => {
		const r = rec( k );
		if ( /^sc-/.test( r.realTag ) || r.words || r.style?.static?.length || r.style?.holes?.length ) {
			return null;
		}
		const attrs = Object.entries( r.attrs || {} ).filter( ( [ name ] ) => ! /^(?:aria-|data-|class$|role$|on)/i.test( name ) ).map( ( [ name, raw ] ) => {
			let read = true;
			const value = String( raw ).replace( /\{\{\s*([^}]*?)\s*\}\}/g, ( all, expr ) => {
				const v = expr.startsWith( `${ as }.` ) ? valueOf( expr.slice( as.length + 1 ) ) : null;
				read &&= [ 'string', 'number' ].includes( typeof v );
				return read ? String( v ) : '';
			} );
			return read ? ` ${ name }="${ esc( value ) }"` : null;
		} );
		const inner = t.kids( k ).map( ( c ) => draw( c, false ) );
		return [ ...attrs, ...inner ].includes( null ) ? null : `<${ r.realTag }${ root ? ' xmlns="http://www.w3.org/2000/svg"' : '' }${ attrs.join( '' ) }>${ inner.join( '' ) }</${ r.realTag }>`;
	};
	return draw( key, true );
}

// Each option's picture of one question: { band (the record key of the picture band, or null), svgs [per option: markup or null],
// why (a reason when no option has one) }. The band is the element of the option button holding the drawing or painted by the
// item's own background; read( path ) gives each option's value of a loop item path (lib/choice-flow-options.mjs::optionReader).
export function optionPictures( { t, rec, button, as, read } ) {
	const inside = t.desc( button );
	const drawing = inside.find( ( k ) => 'svg' === rec( k ).realTag );
	const painted = inside.find( ( k ) => rec( k ).holes.some( ( h ) => /^style:background(?:-color|-image)?$/.test( h.where ) && String( h.path ).startsWith( `${ as }.` ) ) );
	if ( drawing ) {
		const fields = [ ...new Set( [ drawing, ...t.desc( drawing ) ].flatMap( ( k ) => rec( k ).holes.map( ( h ) => h.path ) ) ) ];
		const values = Object.fromEntries( fields.map( ( f ) => [ f, read( f ) ] ) );
		const unread = fields.filter( ( f ) => ! values[ f ] );
		const count = Math.max( 0, ...Object.values( values ).filter( Boolean ).map( ( v ) => v.length ) );
		const svgs = unread.length || ! count ? [] : Array.from( { length: count }, ( _, i ) => drawnSvg( { t, rec, key: drawing, as, valueOf: ( f ) => values[ `${ as }.${ f }` ]?.[ i ] } ) );
		const band = bandOf( t, rec, drawing, button );
		return svgs.length && svgs.every( Boolean ) ? { band, svgs } : { band, svgs: [], why: unread.length ? `the drawing reads ${ unread.join( ', ' ) }, which the draft's code does not give for every option` : 'the drawing could not be written as a file' };
	}
	if ( painted ) {
		const path = rec( painted ).holes.find( ( h ) => /^style:background/.test( h.where ) ).path;
		const svgs = ( read( path ) || [] ).map( ( v ) => ( null === v ? null : swatchSvg( v ) ) );
		return svgs.length && svgs.every( Boolean ) ? { band: painted, svgs } : { band: painted, svgs: [], why: `the background ${ path } is not one colour or straight gradient on every option` };
	}
	return { band: null, svgs: [], why: 'no option picture' };
}

// The band a drawing sits in: its highest ancestor below the button.
function bandOf( t, rec, k, button ) {
	let b = k;
	while ( t.parent( b ) && t.parent( b ) !== button ) {
		b = t.parent( b );
	}
	return b;
}

// The folder a client's option pictures are written to, under the folder media-upload.mjs uploads.
export const pictureDir = ( client ) => `sites/${ client }/assets/flow-options`;

// A picture's file name: the flow, question and option it belongs to, and its bytes' hash (a changed drawing is a new file, so an
// upload never meets an older picture of the same name).
export const pictureFile = ( { flow, question, option, svg } ) => `${ flow }-${ question }-${ option }-${ createHash( 'sha256' ).update( svg ).digest( 'hex' ).slice( 0, 8 ) }.svg`;

// Writes a proposal's pictures (its `choiceFlow.pictures`: [{ file, svg }]) whose bytes changed. Returns their repo-relative paths.
export function writePictures( { repo, client, pictures } ) {
	return pictures.map( ( p ) => {
		const rel = `${ pictureDir( client ) }/${ p.file }`;
		const file = path.join( repo, rel );
		if ( ! fs.existsSync( file ) || p.svg !== fs.readFileSync( file, 'utf8' ) ) {
			fs.mkdirSync( path.dirname( file ), { recursive: true } );
			fs.writeFileSync( file, p.svg );
		}
		return rel;
	} );
}

// Puts a flow's option pictures in its skeleton (Spec 43 FR-43-15): the proposal's `choiceFlow.pictures` ([{ step, option, file, svg }],
// `step` the index of the flow's step and `option` of the question's option) are written under the client's assets, uploaded with the
// client's other pictures (lib/media-upload.mjs, which also saves the media map) and named in each option's `source` in the surface's
// skeleton (`skeletonFile`, made with `proposalFile`), which Fill builds from. Run by the site run after propose; `upload` is lib/media-upload.mjs::uploadMedia bound to the site
// (a test passes its own). Returns { placed, missing: [file] } (a file the map does not hold after the upload).
export async function placePictures( { repo, client, site, proposalFile, skeletonFile, upload, mapEntries, itemSource } ) {
	const proposal = JSON.parse( fs.readFileSync( proposalFile, 'utf8' ) );
	const pictures = proposal.choiceFlow?.pictures || [];
	if ( ! pictures.length ) {
		return { placed: 0, missing: [] };
	}
	writePictures( { repo, client, pictures } );
	const map = await upload();
	const skeleton = JSON.parse( fs.readFileSync( skeletonFile, 'utf8' ) );
	const flow = skeleton.find( ( n ) => 'sgs/choice-flow' === n.name );
	const missing = [];
	let placed = 0;
	for ( const p of pictures ) {
		const hits = mapEntries( map, site, `${ pictureDir( client ) }/${ p.file }` );
		const option = flow?.innerBlocks[ p.step ]?.innerBlocks.find( ( n ) => 'sgs/choice-flow-question' === n.name )?.attributes.options?.[ p.option ];
		if ( ! hits.length || ! option ) {
			missing.push( p.file );
			continue;
		}
		option.source = itemSource( hits[ 0 ] );
		placed++;
	}
	fs.writeFileSync( skeletonFile, `${ JSON.stringify( skeleton, null, '\t' ) }\n` );
	return { placed, missing };
}
