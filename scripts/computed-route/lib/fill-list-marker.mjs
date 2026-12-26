// The item markers of a list block (Spec 48 FR-48-82, the marker part): each item's own marker, read at the draft element
// the skeleton gave that item's marker part (lib/skeleton-write-units.mjs::buildList, through `markerSlotAt`), is read with the
// icon reader (lib/fill-icon.mjs::iconDecisions) and written to that item; the list's marker type follows what the draft draws
// at every item. Nothing here names a block:
//   - the item array is the block's array setting whose item schema (`array_item_schema`) holds an icon setting the reader
//     writes (iconSource, iconName, iconSvg, brandName, iconFill);
//   - the marker part is the calibrated slot under a repeated item step that holds the block's svg (`markerPart`: a slot whose
//     `<slot> > svg` the calibration also names); copy k's marker is that slot with its last `:nth-of-type` set to k;
//   - what a marker draws, in every form: an svg is `icon`; a typed ordinal (1, 01, 1., (1), i., a)) is `numbered` with the number
//     style that prints it (decimal, decimal-leading-zero, lower-roman, ...) and must count up from 1; a dot or bar glyph, an empty
//     painted mark or a disc, circle or square list style is `bullet`; any other glyph is `emoji`, written to the item's icon-name
//     field (`array_item_schema.role` icon) with `iconSource` emoji; a list-style image is `image`; no marker at any item is `none`;
//   - the CSS an item's own element draws (its list-style type, its `::marker` content, or a glyph, counter or small painted dot
//     on its `::before` when its list style is none, `drawnByCss`) is read at the item part (`itemSlotAt`) and stands for the
//     block's `<item slot>::marker`; a copy with an svg or glyph part keeps that part as its marker;
//   - a numbered list's number paint: the typed ordinal's own colour, size and weight (read at the marker part, or from the item's
//     `::marker`) go to the block's number settings (the settings whose `css_element` names the number, `numberSettings`), each
//     only where every item agrees and the number differs from its item's own text;
//   - a typed ordinal is an element inside its item, which the block's native number (outside the item) is not: where every item
//     keeps the same space after it, that space, the mark after the digits and the item's own side padding go to the settings
//     that draw the number inside the item (`drawnNumberSettings`);
//   - the marker type is the block's enum setting whose allowed values (the framework DB's `enum_values`, never a list here)
//     include at least three of those kinds; the number style is the block's other enum setting whose values include `decimal`
//     (the default style is written only over another value). A value the DB does not list is a named UNMAPPED row, never written.
// A block whose calibration holds no marker part is not a list with markers: nothing is read or written for it.
// Returns { writes: [{ attr, value, merge }], unmapped: [{ property, value, slot, reason }], notes, decided }.
import { enumSettings } from './db.mjs';
import { iconDecisions, ICON_SETTINGS } from './fill-icon.mjs';
import { recordRows } from './setting-record.mjs';
import { parseColour, snapColour, toHex } from './normalise.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';

const NTH = /:nth-of-type\((\d+)\)/g;
export const MARKERS = [ 'icon', 'emoji', 'bullet', 'numbered', 'none' ];
const ICON_NAME_ROLES = [ 'icon-slug', 'icon' ];
// Glyphs that draw a dot or a bar: a bullet, whichever character draws it.
const BULLET_GLYPHS = /^[•·‧∙●○◦▪▫■□◆◇‣⁃–—\-|*]$/u;
const BULLET_TYPES = [ 'disc', 'circle', 'square', 'disclosure-open', 'disclosure-closed' ];
const ROMAN = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };

// The block's item array holding an icon setting the reader writes: { attr, fields, roles } or null.
export function iconItems( db, block ) {
	const rows = db.prepare( 'SELECT array_attr, field_key, role FROM array_item_schema WHERE block_slug = ?' ).all( block );
	const attr = rows.find( ( r ) => ICON_SETTINGS.includes( r.field_key ) )?.array_attr;
	const own = rows.filter( ( r ) => r.array_attr === attr );
	return attr ? { attr, fields: own.map( ( r ) => r.field_key ), roles: Object.fromEntries( own.map( ( r ) => [ r.field_key, r.role ?? null ] ) ) } : null;
}

// The calibrated marker part of a block as the first copy's slot (`settings`: the calibration's settings, each with its
// `slot` and `slots`), or null: the shortest slot under a repeated step that is not a pseudo-element and whose `<slot> > svg`
// the calibration also names (the part the block's own svg sits in).
export function markerPart( settings ) {
	return markerParts( settings )[ 0 ] ?? null;
}

// Every marker part the calibration names, shortest first: one setting can also list the part as measured from another anchor
// (a hover reading's `.x__item:nth-of-type(1) > .x__icon` beside the block's `.x > .x__item:nth-of-type(1) > .x__icon`), so a
// reader matching the node's measured slots tries each.
export function markerParts( settings ) {
	const all = new Set();
	for ( const s of Object.values( settings || {} ) ) {
		[ s?.slot, ...( s?.slots || [] ) ].filter( ( p ) => 'string' === typeof p ).forEach( ( p ) => all.add( p ) );
	}
	return [ ...all ].filter( ( p ) => /:nth-of-type\(\d+\)/.test( p ) && ! p.includes( '::' ) && all.has( `${ p } > svg` ) ).sort( ( a, b ) => a.length - b.length || a.localeCompare( b ) );
}

// The part's slot for item copy `k`: its last repeated step set to k.
export function markerSlotAt( part, k ) {
	const at = [ ...String( part ).matchAll( NTH ) ].at( -1 );
	return at ? `${ part.slice( 0, at.index ) }:nth-of-type(${ k })${ part.slice( at.index + at[ 0 ].length ) }` : part;
}

// The item part of copy `k`: the marker part cut after its last repeated step, that step set to k (the element a list item's
// own CSS marker belongs to), or null when the part has no repeated step.
export function itemSlotAt( part, k ) {
	const at = [ ...String( part ).matchAll( NTH ) ].at( -1 );
	return at ? `${ part.slice( 0, at.index ) }:nth-of-type(${ k })` : null;
}

const romanValue = ( s ) => {
	const d = [ ...s.toLowerCase() ].map( ( c ) => ROMAN[ c ] );
	return d.every( Boolean ) ? d.reduce( ( t, v, i ) => t + ( v < ( d[ i + 1 ] ?? 0 ) ? -v : v ), 0 ) : null;
};

// A typed ordinal ("1", "01", "1.", "(1)", "i.", "a)"): { n, formats } (the number styles that print it; `n` is the number each
// style reads it as), else null.
export function ordinal( words ) {
	const hit = /^\(?([0-9]{1,3}|[ivxlcdm]{1,6}|[a-z])[.):]?$/i.exec( String( words || '' ).trim() );
	if ( ! hit ) {
		return null;
	}
	const t = hit[ 1 ];
	if ( /^\d+$/.test( t ) ) {
		return { n: parseInt( t, 10 ), formats: [ t.length > 1 && t.startsWith( '0' ) ? 'decimal-leading-zero' : 'decimal' ] };
	}
	const upper = t === t.toUpperCase();
	const out = [];
	const r = romanValue( t );
	r && out.push( { n: r, format: upper ? 'upper-roman' : 'lower-roman' } );
	1 === t.length && out.push( { n: t.toLowerCase().charCodeAt( 0 ) - 96, format: upper ? 'upper-alpha' : 'lower-alpha' } );
	return out.length ? { n: out.map( ( o ) => o.n ), formats: out.map( ( o ) => o.format ) } : null;
}

// What a glyph draws: numbered (with its number), bullet or emoji.
export function glyph( text ) {
	const w = String( text ).trim();
	const o = ordinal( w );
	if ( o ) {
		return { kind: 'numbered', n: o.n, formats: o.formats };
	}
	return BULLET_GLYPHS.test( w ) ? { kind: 'bullet' } : { kind: 'emoji', glyph: w };
}

// A CSS `content` value's text: the quoted string, '' for an empty string, null for none, normal or a non-string value.
const quoted = ( c ) => {
	const hit = /^"((?:[^"\\]|\\.)*)"$/.exec( String( c || '' ).trim() );
	return hit ? hit[ 1 ].replace( /\\(.)/g, '$1' ) : null;
};
const COUNTER = /^counters?\(\s*[^,)]+(?:,\s*(?:"[^"]*"\s*,\s*)?([a-z-]+))?\s*\)/;
const clear = ( v ) => ! v || /^(transparent|rgba\(0, 0, 0, 0\)|none)$/.test( String( v ).trim() );
const px = ( v ) => parseFloat( v ) || 0;

// What a marker part's own read draws (an element standing for the marker): its svg, its words, or a painted mark.
export function drawnByPart( r ) {
	if ( r.svg?.markup ) {
		return { kind: 'icon' };
	}
	return r.words ? glyph( r.words ) : { kind: 'bullet' };
}

// What the CSS on an item's own element draws as its marker, or null when it draws none: its ::marker (list-style type,
// image and ::marker content), else, with no list style, a glyph, counter or painted dot on its ::before.
export function drawnByCss( r ) {
	const m = r?.marker;
	if ( m && m.image && 'none' !== m.image ) {
		return { kind: 'image' };
	}
	if ( m && m.type && 'none' !== m.type ) {
		const own = quoted( m.content );
		if ( null !== own && '' !== own.trim() ) {
			return glyph( own );
		}
		const typed = quoted( m.type );
		if ( null !== typed ) {
			return '' === typed.trim() ? null : glyph( typed );
		}
		return BULLET_TYPES.includes( m.type ) ? { kind: 'bullet' } : { kind: 'numbered', n: null, formats: [ m.type ] };
	}
	const b = r?.pseudo?.[ '::before' ];
	if ( ! b ) {
		return null;
	}
	const counter = COUNTER.exec( String( b.content || '' ).trim() );
	if ( counter ) {
		return { kind: 'numbered', n: null, formats: [ counter[ 1 ] || 'decimal' ] };
	}
	const text = quoted( b.content );
	if ( null === text ) {
		return null;
	}
	if ( '' !== text.trim() ) {
		return glyph( text );
	}
	// An empty ::before is a marker when it paints a small mark: a dot or a bar.
	const paints = ! clear( b[ 'background-color' ] ) || ! clear( b[ 'background-image' ] ) || px( b[ 'border-top-width' ] ) > 0;
	const small = px( b.width ) > 0 && px( b.width ) <= 24 && px( b.height ) > 0 && px( b.height ) <= 24;
	return paints && small ? { kind: 'bullet' } : null;
}

// Each item copy's marker among `slots` (the node's measured slots): { <copy number>: slot }. A copy's marker part is its
// marker; a copy with none pairs its own item part's CSS marker with the block's `::marker` (`<item slot>::marker`) where `reads`
// shows the item's element drawing one.
export function markerSlots( { cal, slots, reads = {} } ) {
	const copy = ( s ) => Number( [ ...s.matchAll( NTH ) ].at( -1 )?.[ 1 ] ?? NaN );
	// The part among the calibration's that the node's measured slots hold the most copies of.
	const hits = ( part ) => slots.filter( ( s ) => Number.isFinite( copy( s ) ) && markerSlotAt( part, copy( s ) ) === s ).length;
	const part = markerParts( cal?.settings ).map( ( p ) => [ p, hits( p ) ] ).sort( ( a, b ) => b[ 1 ] - a[ 1 ] )[ 0 ]?.[ 0 ] ?? null;
	const out = {};
	if ( ! part ) {
		return out;
	}
	for ( const s of slots ) {
		Number.isFinite( copy( s ) ) && markerSlotAt( part, copy( s ) ) === s && ( out[ copy( s ) ] = s );
	}
	for ( const s of slots ) {
		const r = reads[ s ];
		Number.isFinite( copy( s ) ) && itemSlotAt( part, copy( s ) ) === s && ! out[ copy( s ) ] && r && ! r.missing && drawnByCss( r ) && ( out[ copy( s ) ] = `${ s }::marker` );
	}
	return out;
}

// The read a paired marker slot stands for: { slot, read, drawn }, or null when the read is missing.
const readAt = ( slot, reads ) => {
	const own = slot.endsWith( '::marker' );
	const r = reads[ own ? slot.slice( 0, -'::marker'.length ) : slot ];
	return r && ! r.missing ? { slot, read: r, drawn: own ? drawnByCss( r ) : drawnByPart( r ) } : null;
};

// The one number style every numbered item allows, and whether the typed numbers count up from 1: { format, counts }.
function numberStyle( seen ) {
	const all = seen.map( ( s ) => s.drawn.formats );
	const format = all[ 0 ].find( ( f ) => all.every( ( fs ) => fs.includes( f ) ) ) ?? null;
	const counts = seen.every( ( s, i ) => {
		const n = s.drawn.n;
		if ( null === n || undefined === n ) {
			return true;
		}
		const at = Array.isArray( n ) ? n[ s.drawn.formats.indexOf( format ) ] : n;
		return at === i + 1;
	} );
	return { format, counts };
}

// A stored JSON value, or undefined when there is none or it does not parse.
const parsed = ( v ) => {
	try {
		return null === v || undefined === v ? undefined : JSON.parse( v );
	} catch {
		return undefined;
	}
};

// From a block's enum setting rows (`{ attr_name, enum_values, default_value }`): the setting whose allowed values include at
// least three marker kinds, and the one (another) whose values include `decimal`: { marker, number } (each
// { attr_name, values, fallback } or null).
export function markerSettingsFrom( list ) {
	const rows = list.map( ( r ) => {
		try {
			return { attr_name: r.attr_name, values: [].concat( JSON.parse( r.enum_values ) ), fallback: parsed( r.default_value ) };
		} catch {
			return null;
		}
	} ).filter( Boolean );
	const marker = rows.find( ( r ) => r.values.filter( ( v ) => MARKERS.includes( v ) ).length >= 3 ) ?? null;
	const number = rows.find( ( r ) => r !== marker && r.values.includes( 'decimal' ) ) ?? null;
	return { marker, number };
}

// The painted dot a bullet list's draft draws at every item: { size (px), colour (the fill as the draft's computed colour text) },
// or null. A dot is a small painted box, as wide as it is high, round, with a fill; every item draws the same one. A mark a part
// draws is read at its own element; one the item's CSS draws, at its `::before`. The list style's own disc has no size or fill
// of its own (nothing is read for it).
export function dotOf( seen ) {
	const dots = seen.map( ( s ) => {
		if ( ! s?.read ) {
			return null;
		}
		const css = s.slot.endsWith( '::marker' );
		const b = css ? s.read.pseudo?.[ '::before' ] : s.read.styles;
		const w = css ? px( b?.width ) : s.read.rect?.w;
		const h = css ? px( b?.height ) : s.read.rect?.h;
		const fill = b?.[ 'background-color' ];
		const radius = b?.[ 'border-top-left-radius' ] ?? b?.[ 'border-radius' ];
		return b && w > 0 && w <= 24 && Math.abs( w - h ) <= PX_TOL && ! clear( fill ) && round( radius, w ) ? { size: Math.round( w * 100 ) / 100, colour: String( fill ).trim() } : null;
	} );
	const first = dots[ 0 ];
	return first && dots.every( ( d ) => d && Math.abs( d.size - first.size ) <= PX_TOL && d.colour === first.colour ) ? first : null;
}

// How far a dotted row's text starts from the row's content edge, px, or null: the dot's place in the row, its size and the row's own gap,
// where every item whose row was read lays its dot and text out beside each other and all say the same.
export function dotOffset( seen, reads ) {
	const each = seen.filter( ( s ) => s && reads[ itemSlotOf( s.slot ) ] ).map( ( s ) => {
		const item = s.slot.endsWith( '::marker' ) ? null : reads[ itemSlotOf( s.slot ) ];
		const gap = /^(inline-)?(flex|grid)$/.test( item?.styles?.display ?? '' ) ? px( item.styles[ 'column-gap' ] ) : null;
		const inset = s.read?.rect?.x - item?.rect?.x - px( item?.styles?.[ 'padding-left' ] );
		return Number.isFinite( gap ) && Number.isFinite( inset ) ? inset + s.read.rect.w + gap : null;
	} );
	return each.length && each.every( ( v ) => null !== v && Math.abs( v - each[ 0 ] ) <= PX_TOL ) ? Math.round( each[ 0 ] * 100 ) / 100 : null;
}

// A computed fill as a setting holds it: a palette slug (or hex) for an opaque colour, the colour text itself for a translucent one.
function fillOf( colour, snapshot ) {
	const c = parseColour( colour );
	return c && c.a >= 1 ? ( snapshot?.palette ? snapColour( toHex( c ), snapshot ).value : toHex( c ) ) : colour;
}

// A computed font weight as its number ('normal' 400, 'bold' 700), null where there is none.
const weightOf = ( w ) => ( null === w || undefined === w || '' === String( w ).trim() ? null : { normal: '400', bold: '700' }[ String( w ).trim() ] ?? String( w ).trim() );

// The number's own look at every numbered item: { colour, size (px), weight } with each key null where the items do not all say the
// same. A typed ordinal's element gives its computed colour, size and weight; an item's CSS `::marker` its colour and size.
export function numberPaint( seen ) {
	const looks = seen.map( ( s ) => {
		if ( ! s?.read ) {
			return null;
		}
		const css = s.slot.endsWith( '::marker' );
		return { colour: ( css ? s.read.marker?.color : s.read.styles?.color ) ?? null, size: px( css ? s.read.marker?.fontSize : s.read.styles?.[ 'font-size' ] ) || null, weight: css ? null : weightOf( s.read.styles?.[ 'font-weight' ] ) };
	} );
	const first = looks[ 0 ];
	const same = ( key, eq ) => first && null !== first[ key ] && looks.every( ( l ) => l && null !== l[ key ] && eq( l[ key ], first[ key ] ) ) ? first[ key ] : null;
	const hex = ( c ) => ( parseColour( c ) ? toHex( parseColour( c ) ) : String( c ).trim() );
	return { colour: same( 'colour', ( a, b ) => hex( a ) === hex( b ) ), size: same( 'size', ( a, b ) => Math.abs( a - b ) <= PX_TOL ), weight: same( 'weight', ( a, b ) => a === b ) };
}

// The settings that paint a numbered list's numbers, from the framework DB: the block's settings whose `css_element` names the
// number, by the property each paints: { colour, size, weight } (a key is null where the block has no such setting).
export function numberSettings( db, block ) {
	const rows = db.prepare( "SELECT attr_name, css_property FROM block_attributes WHERE block_slug = ? AND css_element LIKE '%number%' AND css_state IS NULL" ).all( block );
	const by = ( prop ) => rows.find( ( r ) => r.css_property === prop )?.attr_name ?? null;
	return { colour: by( 'color' ), size: by( 'font-size' ), weight: by( 'font-weight' ) };
}

// Whether a computed radius (`50%`, or px) makes a box of `size` px round.
function round( radius, size ) {
	const m = /^(-?\d*\.?\d+)(px|%)$/.exec( String( radius ?? '' ).trim().split( /\s+/ )[ 0 ] );
	return !! m && ( '%' === m[ 2 ] ? Number( m[ 1 ] ) >= 50 : Number( m[ 1 ] ) >= size / 2 - PX_TOL );
}

// The settings that draw a bullet list's dot, from the setting record: the one whose placements on a `::before` set both width and
// height (the dot's size), the other that sets the background colour of that same part (the dot's fill), and the one that sets only
// its margin (how far the text starts from the row's edge; null where the block has none): { size, colour, offset } or null. A `::before` of another part (the block root's gradient border) never counts.
export function dotSettings( db, block ) {
	const placed = recordRows( db, block ).rows.filter( ( r ) => ! r.state && ! r.tiers.length && ! r.unproved && /::before$/.test( r.part ) );
	const own = placed.filter( ( r ) => 'value' === r.kind );
	const sets = ( setting, part, prop ) => own.some( ( r ) => r.setting === setting && r.part === part && r.props.includes( prop ) );
	const sized = own.find( ( r ) => sets( r.setting, r.part, 'width' ) && sets( r.setting, r.part, 'height' ) );
	const colour = sized ? own.find( ( r ) => r.part === sized.part && r.setting !== sized.setting && r.props.includes( 'background-color' ) )?.setting : null;
	// The margin is taken whatever kind the record gives it: one that paints only while the dot is drawn is filed `switched-on`.
	const offset = sized ? placed.find( ( r ) => r.part === sized.part && r.setting !== sized.setting && r.props.includes( 'margin' ) )?.setting ?? null : null;
	return sized && colour ? { size: sized.setting, colour, offset } : null;
}

// The setting that says where the dot sits against its row, from the framework DB: the one that aligns the marker.
export function dotAlignSetting( db, block ) {
	return db.prepare( "SELECT attr_name, css_element, css_property FROM block_attributes WHERE block_slug = ? AND css_state IS NULL" ).all( block ).find( ( r ) => String( r.css_element ?? '' ).includes( 'marker' ) && 'align-items' === r.css_property )?.attr_name ?? null;
}

// Whether every row of the draft starts its marker at the top of the row or on the text's baseline: a flex row or grid whose
// marker is aligned there (`normal` and `stretch` stand a sized marker at the top), or a row laid out in the text's own flow.
const TOP_ALIGNS = [ 'normal', 'stretch', 'flex-start', 'start', 'self-start', 'baseline', 'first baseline' ];
function rowsTop( seen, reads ) {
	const rows = seen.map( ( s ) => ( s ? { item: reads[ itemSlotOf( s.slot ) ]?.styles, mark: s.read?.styles } : null ) ).filter( ( r ) => r?.item );
	return rows.length > 0 && rows.every( ( { item, mark } ) => {
		if ( ! /^(inline-)?(flex|grid)$/.test( item.display ?? '' ) ) {
			return true;
		}
		const own = mark?.[ 'align-self' ];
		return ! String( item[ 'flex-direction' ] ?? '' ).startsWith( 'column' ) && TOP_ALIGNS.includes( own && 'auto' !== own && 'normal' !== own ? own : item[ 'align-items' ] ?? 'normal' );
	} );
}

// The row alignment a list's markers take: 'first-line' where the draft starts every marker at the top or on the baseline,
// 'center' where it holds a painted dot in the middle of the row, else nothing (the block's own look).
function alignWrite( { db, block, kind, dot, seen, reads, attributes, out, slot } ) {
	const attr = dotAlignSetting( db, block );
	if ( ! attr || ! [ 'icon', 'emoji', 'image', 'bullet' ].includes( kind ) ) {
		return;
	}
	const value = rowsTop( seen, reads ) ? 'first-line' : dot && rowsCentred( seen, reads ) ? 'center' : null;
	if ( ! value || attributes[ attr ] === value ) {
		return;
	}
	const allowed = [].concat( JSON.parse( db.prepare( 'SELECT enum_values FROM block_attributes WHERE block_slug = ? AND attr_name = ?' ).get( block, attr )?.enum_values || '[]' ) );
	if ( 'first-line' === value && ! allowed.includes( value ) ) {
		out.unmapped.push( { property: 'align-items', value, slot, reason: `the draft starts each marker on its first line and ${ block }'s ${ attr } has no value for that in the framework DB, so the row alignment is not written` } );
		return;
	}
	out.writes.push( { attr, value, merge: 'replace' } );
	out.decided[ attr ] = value;
}

// Whether the dotted rows of the draft hold the dot and text in the middle of the row (a flex row or grid with
// `align-items: center`), rather than level with the first line: every row that was read says so.
function rowsCentred( seen, reads ) {
	const rows = seen.map( ( s ) => ( s ? reads[ itemSlotOf( s.slot ) ]?.styles : null ) ).filter( Boolean );
	return rows.length > 0 && rows.every( ( st ) => /^(inline-)?(flex|grid)$/.test( st.display ?? '' ) && ! String( st[ 'flex-direction' ] ?? '' ).startsWith( 'column' ) && 'center' === st[ 'align-items' ] );
}

// A numbered list's number paint written to the block's number settings: each of the number's colour, size and weight the items all
// say, unless every item's own text already draws it (the number then inherits it).
function numberWrites( { db, block, seen, reads, attributes, snapshot, out } ) {
	const set = numberSettings( db, block );
	const paint = numberPaint( seen );
	const hex = ( c ) => ( parseColour( c ) ? toHex( parseColour( c ) ) : String( c ).trim() );
	// What the item's own text draws, at the item the number sits in (null where the item was not read).
	const texts = seen.map( ( s ) => {
		const item = s ? itemSlotOf( s.slot ) : null;
		const st = item ? reads[ item ]?.styles : null;
		return st ? { colour: st.color ?? null, size: px( st[ 'font-size' ] ) || null, weight: weightOf( st[ 'font-weight' ] ) } : null;
	} );
	const inherits = ( key, eq ) => texts.every( ( t ) => t && null !== t[ key ] && eq( t[ key ], paint[ key ] ) );
	const want = [
		[ 'colour', () => ! inherits( 'colour', ( a, b ) => hex( a ) === hex( b ) ), () => fillOf( paint.colour, snapshot ) ],
		[ 'size', () => ! inherits( 'size', ( a, b ) => Math.abs( a - b ) < 0.01 ), () => `${ Math.round( paint.size * 100 ) / 100 }px` ],
		[ 'weight', () => ! inherits( 'weight', ( a, b ) => a === b ), () => paint.weight ],
	];
	for ( const [ key, differs, value ] of want ) {
		if ( null === paint[ key ] || ! set[ key ] || ! differs() ) {
			continue;
		}
		const v = value();
		attributes[ set[ key ] ] !== v && out.writes.push( { attr: set[ key ], value: v, merge: 'replace' } );
		out.decided[ set[ key ] ] = v;
	}
}

// The settings that draw a number inside its item, from the framework DB: the space after it, the mark printed after it, and
// the item's side padding (a key is null where the block has no such setting).
export function drawnNumberSettings( db, block ) {
	const rows = db.prepare( 'SELECT attr_name, tier_shape, css_element, css_property FROM block_attributes WHERE block_slug = ? AND css_state IS NULL' ).all( block );
	const by = ( element, prop ) => rows.find( ( r ) => element( String( r.css_element ?? '' ) ) && r.css_property === prop )?.attr_name ?? null;
	const number = ( e ) => e.includes( 'number' );
	const gap = by( number, 'margin-inline-end' );
	return { gap, gapPerDevice: 'tier_object' === rows.find( ( r ) => r.attr_name === gap )?.tier_shape, mark: by( number, 'content' ), padding: by( ( e ) => 'item' === e, 'padding-inline' ) };
}

// A draft number typed as its own element sits inside the item: where every item keeps the same space after it (the element's end
// margin, plus the item's column gap), the block draws the number inside too, with the draft's space, mark and side padding.
function drawnNumberWrites( { db, block, seen, reads, attributes, out } ) {
	const set = drawnNumberSettings( db, block );
	const each = seen.map( ( s ) => {
		const mark = s && ! s.slot.endsWith( '::marker' ) ? /^\d+([.):]?)$/.exec( String( s.read.words ?? '' ).trim() )?.[ 1 ] : undefined;
		const item = undefined === mark ? null : reads[ itemSlotOf( s.slot ) ]?.styles;
		if ( ! item ) {
			return null;
		}
		const column = /^(inline-)?(flex|grid)$/.test( item.display ?? '' ) ? px( item[ 'column-gap' ] ) : 0;
		return { mark, gap: px( s.read.styles?.[ 'margin-right' ] ) + column, left: px( item[ 'padding-left' ] ), right: px( item[ 'padding-right' ] ) };
	} );
	const same = ( key ) => each.every( ( e ) => e && ( 'mark' === key ? e.mark === each[ 0 ].mark : Math.abs( e[ key ] - each[ 0 ][ key ] ) <= PX_TOL ) );
	// Numbers with no space of their own after them are spaced by the text itself, so the block's own number stays.
	if ( ! set.gap || ! set.mark || ! each.length || ! same( 'gap' ) || ! same( 'mark' ) || each[ 0 ].gap <= 0 ) {
		return;
	}
	const { mark, gap, left, right } = each[ 0 ];
	const round2 = ( n ) => Math.round( n * 100 ) / 100;
	const want = { [ set.gap ]: `${ round2( gap ) }px`, [ set.mark ]: mark };
	if ( set.padding && same( 'left' ) && same( 'right' ) && ( left > 0 || right > 0 ) ) {
		want[ set.padding ] = Math.abs( left - right ) <= PX_TOL ? `${ round2( left ) }px` : `${ round2( left ) }px ${ round2( right ) }px`;
	}
	// The draft is read at desktop, so a per-device space is written as the desktop value the narrower devices inherit.
	if ( set.gapPerDevice ) {
		want[ set.gap ] = { desktop: want[ set.gap ] };
	}
	for ( const [ attr, value ] of Object.entries( want ) ) {
		JSON.stringify( attributes[ attr ] ?? '' ) !== JSON.stringify( value ) && out.writes.push( { attr, value, merge: 'replace' } );
	}
	Object.assign( out.decided, want );
}

// The item part a marker slot sits in: the slot cut after its last repeated step (an item's `::marker` is read at the item).
function itemSlotOf( slot ) {
	const own = String( slot ).replace( /::marker$/, '' );
	const at = [ ...own.matchAll( NTH ) ].at( -1 );
	return at ? own.slice( 0, at.index + at[ 0 ].length ) : null;
}

// db; block; cal: the node's calibration; attributes: the node's settings; reads: { <slot>: the read at the content width };
// snapshot: the site's palette, for the dot's colour.
export function listMarkerDecisions( { db, block, cal, attributes = {}, reads = {}, snapshot = null } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	const list = iconItems( db, block );
	const items = list ? attributes[ list.attr ] : null;
	if ( ! Array.isArray( items ) || ! items.length || ! markerPart( cal?.settings ) ) {
		return out;
	}
	const at = markerSlots( { cal, slots: Object.keys( reads ), reads } );
	const seen = items.map( ( _, i ) => ( at[ i + 1 ] ? readAt( at[ i + 1 ], reads ) : null ) );
	const schema = Object.fromEntries( list.fields.map( ( f ) => [ f, {} ] ) );
	const glyphField = list.fields.find( ( f ) => ICON_NAME_ROLES.includes( list.roles[ f ] ) ) ?? null;
	let changed = false;
	const next = items.map( ( item, i ) => {
		const s = seen[ i ];
		if ( s?.read.svg?.markup && ! s.slot.endsWith( '::marker' ) ) {
			const d = iconDecisions( { svg: s.read.svg, schema, attributes: item, requireSvg: false } );
			out.unmapped.push( ...d.unmapped.map( ( u ) => ( { ...u, slot: s.slot, reason: `item ${ i + 1 }: ${ u.reason }` } ) ) );
			// An item that holds no `iconSvg` cannot draw the client's own mark: the source `custom` would blank its icon, so the
			// item keeps the icon it holds (the skeleton's registry glyph for its Site Info kind) and the row above names the gap.
			if ( ! d.writes.length || ( 'custom' === d.decided?.iconSource && ! ( 'iconSvg' in schema ) ) ) {
				return item;
			}
			changed = true;
			return { ...item, ...Object.fromEntries( d.writes.map( ( w ) => [ w.attr, w.value ] ) ) };
		}
		// A glyph marker is the item's emoji: the glyph in the field whose role is an icon name, its source emoji.
		if ( 'emoji' === s?.drawn?.kind && glyphField && list.fields.includes( 'iconSource' ) ) {
			const want = { iconSource: 'emoji', [ glyphField ]: s.drawn.glyph };
			if ( Object.entries( want ).some( ( [ k, v ] ) => item[ k ] !== v ) ) {
				changed = true;
				return { ...item, ...want };
			}
		}
		return item;
	} );
	changed && out.writes.push( { attr: list.attr, value: next, merge: 'replace' } );
	// The marker type: one kind at every item (numbered ones sharing a number style and counting up from 1), or no marker at any item.
	const kinds = seen.map( ( s ) => s?.drawn?.kind ?? null );
	const style = 'numbered' === kinds[ 0 ] && kinds.every( ( k ) => 'numbered' === k ) ? numberStyle( seen ) : null;
	const same = kinds.every( ( k ) => k && k === kinds[ 0 ] ) && ( ! style || ( style.format && style.counts ) );
	const kind = kinds.every( ( k ) => null === k ) ? 'none' : same ? kinds[ 0 ] : null;
	if ( ! kind ) {
		const why = style && ! style.format ? 'number styles' : style && ! style.counts ? 'numbers (they do not count up from 1)' : 'item markers';
		out.notes.push( `the draft's ${ why } differ (${ seen.map( ( s ) => ( s?.drawn ? [ s.drawn.kind, ...( s.drawn.formats || [] ) ].join( ' ' ) : 'none' ) ).join( ', ' ) }), so the list's marker type is not chosen` );
		return out;
	}
	const { marker, number } = markerSettingsFrom( enumSettings( db, block ) );
	const slot = at[ 1 ] ?? '';
	if ( ! marker || ! marker.values.includes( kind ) ) {
		out.unmapped.push( { property: 'marker', value: kind, slot, reason: `the draft draws a ${ kind } marker at every item and ${ block } has no setting whose allowed values in the framework DB include ${ kind }, so the list's marker type is not written` } );
		return out;
	}
	attributes[ marker.attr_name ] !== kind && out.writes.push( { attr: marker.attr_name, value: kind, merge: 'replace' } );
	out.decided = { [ marker.attr_name ]: kind };
	// A bullet list's painted dot: its size, its fill and the distance to the text go to the block's dot settings (the block draws the dot itself, so the
	// part's own colour and fill settings paint nothing on a bullet list).
	const dot = 'bullet' === kind ? dotOf( seen ) : null;
	const dotSet = dot ? dotSettings( db, block ) : null;
	if ( dot && dotSet ) {
		const fill = fillOf( dot.colour, snapshot );
		const from = dotSet.offset ? dotOffset( seen, reads ) : null;
		const want = { [ dotSet.size ]: `${ dot.size }px`, [ dotSet.colour ]: fill, ...( null === from ? {} : { [ dotSet.offset ]: `${ from }px` } ) };
		for ( const [ attr, value ] of Object.entries( want ) ) {
			attributes[ attr ] !== value && out.writes.push( { attr, value, merge: 'replace' } );
		}
		Object.assign( out.decided, want );
	}
	alignWrite( { db, block, kind, dot: dot && dotSet, seen, reads, attributes, out, slot } );
	if ( style ) {
		numberWrites( { db, block, seen, reads, attributes, snapshot, out } );
		if ( number?.values.includes( style.format ) ) {
			// An absent setting holds its default: the default style is written only over another value.
			const held = attributes[ number.attr_name ] ?? number.fallback;
			held !== style.format && out.writes.push( { attr: number.attr_name, value: style.format, merge: 'replace' } );
			out.decided[ number.attr_name ] = style.format;
			drawnNumberWrites( { db, block, seen, reads, attributes, out } );
		} else if ( number || 'decimal' !== style.format ) {
			out.unmapped.push( { property: 'list-style-type', value: style.format, slot, reason: `the draft numbers its items ${ style.format } and ${ block } has no setting whose allowed values in the framework DB include ${ style.format }, so the list's number style is not written` } );
		}
	}
	return out;
}
