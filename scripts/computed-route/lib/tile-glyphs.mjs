// The glyph each card of a picture-tile grid draws (Spec 48 FR-48-6; Bean's ruling Z1#4, 2026-12-13). A draft draws a tile's symbol as an
// inline `svg` whose strokes carry their own colour (a stroked outline per shape), and sgs/card-grid
// already shows an uploaded image in its glyph slot (`items[].glyphImage`: {id, url, alt}, sized by the block-wide `glyphSize`). So the
// drawing is written out as an SVG file per tile, uploaded like any other picture of the client (lib/media-upload.mjs, whose sanitiser
// the plugin's includes/svg-upload.php applies) and named in the card's `glyphImage`; no new setting.
//   propose   lib/skeleton-picture-tiles.mjs reads each tile's one inline svg from the rendered inventory (`svg`: the markup with its
//             computed paint, lib/skeleton-inventory.mjs) into { svg, file, width } and the proposal carries them
//             (`pictureTileGrids.glyphs`, keyed by the grid's draft element);
//   place     placeTileGlyphs (run by the site run after propose, as lib/choice-flow-pictures.mjs::placePictures) writes each file under
//             the client's assets, uploads them with the client's other pictures and names each hit in the grid node's `tileGlyphs`;
//   fill      lib/fill-list-content.mjs::withTileGlyphs gives item k the glyphImage of tile k.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { judgedWidth } from './per-width.mjs';

// The folder a client's tile glyphs are written to, under the folder media-upload.mjs uploads.
export const glyphDir = ( client ) => `sites/${ client }/assets/tile-glyphs`;

// A glyph's file name: its bytes' hash (a changed drawing is a new file, so an upload never meets an older drawing of the same name).
export const glyphFile = ( svg ) => `tile-glyph-${ createHash( 'sha256' ).update( svg ).digest( 'hex' ).slice( 0, 12 ) }.svg`;

// The markup as a standalone file: the namespace an <img> needs, and nothing else changed.
const standalone = ( svg ) => ( /^\s*<svg\b[^>]*\sxmlns=/i.test( svg ) ? svg : svg.replace( /^\s*<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"' ) ).trim();

// The height the drawings share where it differs from their shared width, as a CSS length, or null: a drawing wider than tall keeps
// its own box, not a square one.
export function glyphHeightOf( glyphs ) {
	const sizes = [ ...new Set( glyphs.filter( Boolean ).map( ( g ) => `${ g.width }/${ g.height }` ) ) ];
	const [ width, height ] = 1 === sizes.length ? sizes[ 0 ].split( '/' ).map( Number ) : [];
	return height > 0 && width > 0 && Math.abs( width - height ) >= 1 ? `${ height }px` : null;
}

// The glyph of one tile from the tile's shown elements: { svg, file, width, height } when the tile draws exactly one inline svg with readable
// markup (`width`: its drawn width at the widest width it is shown at, px), null when it draws none, several, or one whose markup the inventory did not read.
export function tileGlyph( els ) {
	const drawn = els.filter( ( d ) => 'svg' === d.tag );
	const [ one ] = drawn;
	if ( 1 !== drawn.length || ! /^\s*<svg\b/i.test( one.svg ?? '' ) ) {
		return null;
	}
	const svg = standalone( one.svg );
	const [ width, height ] = [ 'w', 'h' ].map( ( side ) => {
		const n = Number( one.box?.[ judgedWidth( one ) ]?.[ side ] );
		return Number.isFinite( n ) && n > 0 ? Math.round( n * 100 ) / 100 : null;
	} );
	return { svg, file: glyphFile( svg ), width, height };
}

// The block-wide glyph size the tiles' drawn width asks for, as the CSS length the setting holds, or null: every tile that draws a
// glyph draws it at one width (the block sizes one glyph treatment for all its cards).
export function glyphSizeOf( glyphs ) {
	const widths = [ ...new Set( glyphs.filter( Boolean ).map( ( g ) => g.width ) ) ];
	return 1 === widths.length && null !== widths[ 0 ] ? `${ widths[ 0 ] }px` : null;
}

// Writes a proposal's glyphs ([{ file, svg }], null for a tile with none) whose bytes changed under the client's assets. Returns their
// repo-relative paths.
export function writeGlyphs( { repo, client, glyphs } ) {
	return glyphs.filter( Boolean ).map( ( g ) => {
		const rel = `${ glyphDir( client ) }/${ g.file }`;
		const file = path.join( repo, rel );
		if ( ! fs.existsSync( file ) || g.svg !== fs.readFileSync( file, 'utf8' ) ) {
			fs.mkdirSync( path.dirname( file ), { recursive: true } );
			fs.writeFileSync( file, g.svg );
		}
		return rel;
	} );
}

// The skeleton node whose draft element is `key` (its `draftRef.tpl`), searched through the inner blocks.
const nodeOf = ( nodes, key ) => {
	for ( const n of nodes || [] ) {
		const hit = n?.draftRef?.tpl === key ? n : nodeOf( n.innerBlocks, key );
		if ( hit ) {
			return hit;
		}
	}
	return null;
};

// Places a surface's tile glyphs: the proposal's `pictureTileGrids.glyphs` ({ grid key: [{ file, svg } | null per tile] }) are written
// under the client's assets, uploaded with the client's other pictures (`upload` is lib/media-upload.mjs::uploadMedia bound to the site,
// which also saves the media map; a test passes its own) and each grid node in the skeleton (`skeletonFile`) names its tiles' hits in
// `tileGlyphs` ([{ id, url } | null per tile]), which Fill's list pass writes into the cards. Returns { placed, missing: [file] }
// (a file the map does not hold after the upload).
export async function placeTileGlyphs( { repo, client, site, proposalFile, skeletonFile, upload, mapEntries } ) {
	const grids = JSON.parse( fs.readFileSync( proposalFile, 'utf8' ) ).pictureTileGrids?.glyphs || {};
	const keys = Object.keys( grids );
	if ( ! keys.length ) {
		return { placed: 0, missing: [] };
	}
	keys.forEach( ( k ) => writeGlyphs( { repo, client, glyphs: grids[ k ] } ) );
	const map = await upload();
	const skeleton = JSON.parse( fs.readFileSync( skeletonFile, 'utf8' ) );
	const missing = [];
	let placed = 0;
	for ( const k of keys ) {
		const node = nodeOf( skeleton, k );
		const tiles = grids[ k ].map( ( g ) => {
			if ( ! g ) {
				return null;
			}
			const hits = mapEntries( map, site, `${ glyphDir( client ) }/${ g.file }` );
			if ( ! hits.length ) {
				missing.push( g.file );
				return null;
			}
			placed++;
			return { id: hits[ 0 ].id, url: hits[ 0 ].url };
		} );
		node && ( node.tileGlyphs = tiles );
		node || missing.push( ...grids[ k ].filter( Boolean ).map( ( g ) => g.file ) );
	}
	fs.writeFileSync( skeletonFile, `${ JSON.stringify( skeleton, null, '\t' ) }\n` );
	return { placed, missing };
}
