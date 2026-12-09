// A Site Info brand icon's glyph colours (Spec 48 FR-48-131): how the draft paints each generated brand icon's mark decides
// the icon's colour mode, read from the draft's own glyph, never from the icon's file name or the client:
//   - the glyph is drawn in more than one colour, a gradient, or as a raster picture: it is the brand's full-colour mark, so the
//     icon takes `brand-glyph` (the glyph in the brand's colours, Google its four-colour mark, Instagram its gradient, on the
//     shape's own ground and border);
//   - the glyph is drawn in one colour that is the registry brand's own colour (lib/brand-registry.mjs, within the route's
//     colour tolerance): `brand-glyph` too;
//   - the glyph is drawn in white on the brand's own ground (the brand's colour, or a gradient): that is the default brand look
//     (a white glyph on the brand's ground), so the icon is left at the default and nothing is written;
//   - the glyph is drawn in one other colour (an ink outline, a deep green WhatsApp mark, a white mark on a dark ground):
//     `theme` (no brand colour) and that colour as the icon's own colour.
// The glyph is the one inline SVG the draft's icon link holds (its painted values and whether they follow the text colour,
// lib/fill-read-collect.mjs `svg`) or the one image it holds (`img.src`, an SVG file of the draft's folder read for its fill, stroke and gradient stop colours). A glyph
// that does not take the link's text colour (an image, or an SVG painted in fixed colours) shows none of the link's `color`, at
// rest or on hover: its colour and hover colour are owned (lib/fill-prop.mjs::OWNED), so no styling answer writes the link's
// text colour over the brand's paint: empty in brand-glyph mode, and the glyph's colour at rest and on hover in theme mode. The mode goes on the row when every icon of it takes the same one, as the
// row's colourMode, else on each icon. The glyph's size is read by the row lift at the glyph element (lib/fill-skeleton.mjs
// ROW_GLYPH_SLOT names the link's svg or img).
import fs from 'node:fs';
import path from 'node:path';
import { brandBySlug } from './brand-registry.mjs';
import { parseColour, toHex, deltaE, COLOUR_DE, snapColour } from './normalise.mjs';

// The colours an SVG's markup paints with: { colours: [hex, distinct], gradient, current }. `current` is a paint of
// currentColor (resolved to `currentColour` when given); `gradient` is a paint server reference or a gradient stop. A drawing
// that names no paint at all is the SVG default, black.
export function svgPaints( markup, currentColour = null ) {
	const src = String( markup ?? '' ).replace( /<metadata[\s\S]*?<\/metadata>/gi, '' ).replace( /<!--[\s\S]*?-->/g, '' );
	const values = [
		...[ ...src.matchAll( /\s(fill|stroke|stop-color)\s*=\s*"([^"]*)"/gi ) ].map( ( m ) => [ m[ 1 ].toLowerCase(), m[ 2 ] ] ),
		...[ ...src.matchAll( /\s(fill|stroke|stop-color)\s*=\s*'([^']*)'/gi ) ].map( ( m ) => [ m[ 1 ].toLowerCase(), m[ 2 ] ] ),
		...[ ...src.matchAll( /(?:^|[;"'\s{])(fill|stroke|stop-color)\s*:\s*([^;"'}]+)/gi ) ].map( ( m ) => [ m[ 1 ].toLowerCase(), m[ 2 ] ] ),
	];
	const colours = new Set();
	let gradient = /<(linear|radial)Gradient\b/i.test( src );
	let current = false;
	for ( const [ prop, raw ] of values ) {
		const v = String( raw ).trim();
		if ( /^(none|transparent|inherit|initial|unset)$/i.test( v ) || '' === v ) {
			continue;
		}
		if ( /^url\(/i.test( v ) ) {
			gradient = true;
			continue;
		}
		if ( /^currentcolor$/i.test( v ) ) {
			current = true;
			const c = currentColour ? parseColour( currentColour ) : null;
			c && c.a > 0 && colours.add( toHex( c ) );
			continue;
		}
		const c = parseColour( v );
		if ( c && c.a > 0 ) {
			colours.add( toHex( c ) );
		} else if ( 'stop-color' === prop ) {
			gradient = true;
		}
	}
	if ( ! colours.size && ! gradient && ! current ) {
		colours.add( '#000000' );
	}
	return { colours: [ ...colours ], gradient, current };
}

// The file an image address of the draft names inside the draft's folder, or null (another host, a data address, a path
// that leaves the folder). The draft's page sits at the folder's root, so a relative address is read from there.
export function draftFile( src, draftFolder, origin = '' ) {
	if ( ! draftFolder || ! src || /^data:/i.test( src ) ) {
		return null;
	}
	let rel;
	try {
		const base = origin ? `${ origin.replace( /\/$/, '' ) }/` : 'http://draft.invalid/';
		const url = new URL( src, base );
		if ( new URL( base ).origin !== url.origin ) {
			return null;
		}
		rel = decodeURIComponent( url.pathname );
	} catch {
		return null;
	}
	const root = path.resolve( draftFolder );
	const file = path.resolve( root, `.${ rel }` );
	return file.startsWith( root + path.sep ) ? file : null;
}

// The draft glyph of one brand icon, from its link's read: { kind: 'svg' | 'image', paints, takesLinkColour, why } or null when
// the link draws no glyph Fill can see. paints is null for a raster picture (its colours are its own).
export function readGlyph( snap, { draftFolder = null, origin = '', readFile = ( f ) => fs.readFileSync( f, 'utf8' ) } = {} ) {
	if ( ! snap || snap.missing ) {
		return null;
	}
	if ( snap.svg?.markup ) {
		const paints = svgPaints( snap.svg.markup, snap.styles?.color ?? null );
		// The read's own test (lib/fill-read-collect.mjs `followsColour`) wins over the markup: the read writes a paint that only
		// equals the text colour at rest as currentColor too.
		return { kind: 'svg', paints, takesLinkColour: 'boolean' === typeof snap.svg.followsColour ? snap.svg.followsColour : paints.current, why: 'an inline svg' };
	}
	const src = snap.img?.src;
	if ( ! src ) {
		return null;
	}
	const svgData = /^data:image\/svg\+xml(;base64)?,(.*)$/i.exec( src );
	if ( svgData ) {
		const text = svgData[ 1 ] ? Buffer.from( svgData[ 2 ], 'base64' ).toString( 'utf8' ) : decodeURIComponent( svgData[ 2 ] );
		return { kind: 'image', paints: svgPaints( text ), takesLinkColour: false, why: 'an svg image' };
	}
	if ( ! /\.svg([?#]|$)/i.test( src ) ) {
		return { kind: 'image', paints: null, takesLinkColour: false, why: `a picture (${ src })` };
	}
	const file = draftFile( src, draftFolder, origin );
	let text = null;
	try {
		text = file ? readFile( file ) : null;
	} catch {
		text = null;
	}
	return text ? { kind: 'image', paints: svgPaints( text ), takesLinkColour: false, why: `the svg image ${ src }` } : null;
}

const sameColour = ( a, b ) => {
	const [ x, y ] = [ parseColour( a ), parseColour( b ) ];
	return !! x && !! y && deltaE( x, y ) <= COLOUR_DE;
};

// Whether a link's ground is the brand's own: a gradient, or a colour within the route's tolerance of the brand's colour.
// ground: the link's computed `background-color` and `background-image`.
const brandGround = ( brand, ground ) => /gradient\(/i.test( ground?.[ 'background-image' ] ?? '' ) || ( !! brand.colour && !! ground?.[ 'background-color' ] && ( parseColour( ground[ 'background-color' ] )?.a ?? 0 ) > 0 && sameColour( ground[ 'background-color' ], brand.colour ) );

// The colour mode a brand's glyph look asks for: { mode: 'brand-glyph' | 'theme' | 'default', colour (hex, theme only), why };
// 'default' is the white glyph on the brand's own ground that an icon draws with no colour mode set.
export function glyphMode( brand, glyph, ground = null ) {
	const p = glyph.paints;
	if ( ! p ) {
		return { mode: 'brand-glyph', colour: null, why: `the draft draws the ${ brand.slug } mark as ${ glyph.why }, in its own colours` };
	}
	if ( p.gradient || p.colours.length > 1 ) {
		return { mode: 'brand-glyph', colour: null, why: `the draft draws the ${ brand.slug } mark as ${ glyph.why } in ${ p.gradient ? 'a gradient' : `${ p.colours.length } colours` }` };
	}
	const [ c ] = p.colours;
	if ( brand.colour && sameColour( c, brand.colour ) ) {
		return { mode: 'brand-glyph', colour: null, why: `the draft draws the ${ brand.slug } mark as ${ glyph.why } in the brand's own colour ${ c }` };
	}
	if ( sameColour( c, '#FFFFFF' ) && brandGround( brand, ground ) ) {
		return { mode: 'default', colour: null, why: `the draft draws the ${ brand.slug } mark as ${ glyph.why } in white on the brand's own ground` };
	}
	return { mode: 'theme', colour: c, why: `the draft draws the ${ brand.slug } mark as ${ glyph.why } in ${ c }, not the brand's colour` };
}

// The brand a generated Site Info icon stands for: its brandName with a link bound to Site Info, or null.
const boundBrand = ( attributes = {} ) => ( attributes.brandName && Object.values( attributes.metadata?.bindings || {} ).some( ( b ) => 'sgs/site-info' === b?.source ) ? brandBySlug( String( attributes.brandName ) ) : null );

const ICON_COLOURS = [ 'iconColour', 'iconColourGradient' ];
const ROW_COLOURS = [ 'childIconColour', 'childIconColourGradient' ];
const ROW_HOVER = [ 'childIconColourHover', 'childIconColourHoverGradient' ];

// The decisions for one Site Info row. icons: [{ index, attributes, snap }] for each generated icon (snap: its link's read at
// the content width). schemas: { row, icon } block settings. Returns { row: { writes, owned }, icons: Map(index -> { writes,
// owned }), notes }; writes are { attr, value }, owned the settings no styling answer may change. An icon whose glyph is not
// seen leaves the row's mode to the icons that are, and is not given one.
export function brandGlyphRow( { icons, schemas, snapshot = null, draftFolder = null, origin = '', readFile } ) {
	const out = { row: { writes: [], owned: {} }, icons: new Map(), notes: [] };
	const has = ( schema, attr ) => !! schema && attr in schema;
	const looks = icons.map( ( icon ) => {
		const brand = boundBrand( icon.attributes );
		const glyph = brand ? readGlyph( icon.snap, { draftFolder, origin, readFile } ) : null;
		const look = brand && glyph ? glyphMode( brand, glyph, icon.snap?.styles ) : null;
		return look && 'default' !== look.mode ? { icon, brand, glyph, ...look } : null;
	} );
	const seen = looks.filter( Boolean );
	if ( ! seen.length ) {
		return out;
	}
	const oneMode = seen.length === icons.length && seen.every( ( l ) => l.mode === seen[ 0 ].mode ) && has( schemas.row, 'colourMode' );
	if ( oneMode ) {
		out.row.writes.push( { attr: 'colourMode', value: seen[ 0 ].mode } );
		out.row.owned.colourMode = seen[ 0 ].mode;
	}
	const colourOf = ( hex ) => ( snapshot?.palette ? snapColour( hex, snapshot ).value : hex );
	for ( const l of seen ) {
		const mine = { writes: [], owned: {} };
		const own = ( attr, value, write = true ) => {
			if ( has( schemas.icon, attr ) ) {
				mine.owned[ attr ] = value;
				write && ( l.icon.attributes?.[ attr ] ?? '' ) !== value && mine.writes.push( { attr, value } );
			}
		};
		! oneMode && own( 'colourMode', l.mode );
		if ( 'theme' === l.mode ) {
			own( 'iconColour', colourOf( l.colour ) );
			own( 'iconColourGradient', '' );
		} else {
			ICON_COLOURS.forEach( ( a ) => own( a, '' ) );
		}
		// A glyph that does not take the link's text colour keeps its resting colour on hover. A theme-mode icon with a ground
		// turns an unset hover glyph the surface colour (blocks/icon/style.css, the has-bg hover rule), so its hover colour is
		// the resting one; a brand-glyph icon keeps its brand glyph through the ring rule (blocks/icon/render.php), so it
		// holds none.
		if ( ! l.glyph.takesLinkColour ) {
			own( 'iconColourHover', 'theme' === l.mode ? colourOf( l.colour ) : '' );
			own( 'iconColourHoverGradient', '' );
		}
		out.icons.set( l.icon.index, mine );
		out.notes.push( `${ l.why }: colourMode ${ l.mode }${ oneMode ? ' on the row' : '' }${ 'theme' === l.mode ? `, iconColour ${ colourOf( l.colour ) }` : '' }${ l.glyph.takesLinkColour ? '' : '; the glyph does not take the link\'s text colour, so its hover colour is its resting one' }` );
	}
	// Each icon holds its own glyph colour, so the row's group colours stay unset; where no glyph takes the link's colour, the
	// row's hover colours too.
	if ( seen.length === icons.length ) {
		ROW_COLOURS.filter( ( a ) => has( schemas.row, a ) ).forEach( ( a ) => ( out.row.owned[ a ] = '' ) );
		seen.every( ( l ) => ! l.glyph.takesLinkColour ) && ROW_HOVER.filter( ( a ) => has( schemas.row, a ) ).forEach( ( a ) => ( out.row.owned[ a ] = '' ) );
	}
	return out;
}
