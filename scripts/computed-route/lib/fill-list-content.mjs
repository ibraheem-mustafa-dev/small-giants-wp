// List content for Fill (Spec 48 FR-48-82, the item-array part): a block that holds a list (a timeline's entries, a
// process's steps, a slider's testimonials) gets the items the draft draws (lib/fill-list-items.mjs), never its default
// items. Where the block keeps its list comes from the framework DB, never a per-block table:
//   - an attribute: the block's one `array` setting whose role is `content` (block_attributes), each item's keys and
//     their types from the block.json item schema (`items.properties`), else from the setting's default first item;
//   - inner blocks: a block whose `block_composition.accepts_allowed_blocks` names one block, each item one such child
//     whose content settings (roles text-content, content and image-object, no css_property) take the item's fields.
// A draft field goes to the item key with the same name, else to the key of the same role, read from the words of both
// names (data/item-roles.json, read as ITEM_ROLES); a tie goes to the key sharing a word with the field. A picture goes through the media map
// (lib/fill-media.mjs: a draft file or a stock preview the map holds); a picture the draft chooses at run time, a field no
// key takes and a value the key's type cannot hold are named handover rows. A setting that already holds a value (the
// skeleton wrote the items) is kept, and skeleton children are filled only where they are the list's items, one per item.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadAjv, schemaProblems } from './handoff.mjs';
import { setAttr, REF_PREFIX } from './tree.mjs';
import { handoverEntry } from './fill-handover.mjs';
import { draftPath, mapEntries, stockEntries } from './fill-media.mjs';
import { itemSource } from './media/write.mjs';
import { stockKey } from './media-stock.mjs';
import { normaliseHref } from './fill-presence.mjs';
import { templateKeyOf, parseTemplateKey } from './fact-key.mjs';
import { cssBlocks, cssDecls } from './intake-inventory-css.mjs';
import { hoverDeclarations } from './apply-hover-span.mjs';
import { loadDraft } from './intake-ast.mjs';
import { listItems } from './fill-list-items.mjs';
import { parseColour, snapColour, toHex } from './normalise.mjs';
import { DECISIONS_FILE, MAIN_SETTINGS } from './skeleton-facts.mjs';
import { variantSpec, coveringVariant } from './fill-item-variant.mjs';
import { NO_PAINT_SQL, paintsCss } from './db.mjs';
import { readDraftText } from '../../parity/lib/text-colour-ruling.mjs';

// The clone-coverage IDs this module writes (lib/clone-coverage.mjs::declaredWrites holds each entry's write to it).
export const COVERAGE_WRITES = [
	'block-setting:content:array',
];

// The roles an item key or draft field can play (data/item-roles.json, shape data/item-roles.schema.json): [[ role, words ]]
// in priority order. Throws on a file that breaks the schema or names one role twice.
export const ITEM_ROLES_FILE = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'data', 'item-roles.json' );
function readItemRoles( file ) {
	const data = JSON.parse( fs.readFileSync( file, 'utf8' ) );
	const problems = schemaProblems( loadAjv(), file.replace( /\.json$/, '.schema.json' ), data );
	const names = data.roles?.map( ( r ) => r.role ) ?? [];
	names.filter( ( r, i ) => names.indexOf( r ) !== i ).forEach( ( r ) => problems.push( `/roles names "${ r }" twice` ) );
	data.roles?.filter( ( r ) => r.takesUnmatched ).length > 1 && problems.push( '/roles: more than one role has takesUnmatched' );
	if ( problems.length ) {
		throw new Error( `${ file } does not match item-roles.schema.json:\n${ problems.join( '\n' ) }` );
	}
	return data;
}
export const loadItemRoles = ( file = ITEM_ROLES_FILE ) => readItemRoles( file ).roles.map( ( r ) => [ r.role, new Set( r.words ) ] );
// The role that also takes a draft field no other key matched (`takesUnmatched` in the roles data): { role, skip: Set of the roles a
// field must not play } or null.
export function loadUnmatchedRole( file = ITEM_ROLES_FILE ) {
	const r = readItemRoles( file ).roles.find( ( x ) => x.takesUnmatched );
	return r ? { role: r.role, skip: new Set( r.takesUnmatched.skipRoles ) } : null;
}
export const ITEM_ROLES = loadItemRoles();
const UNMATCHED_ROLE = loadUnmatchedRole();

export const wordsOf = ( name ) => String( name ).split( '.' ).pop().replace( /([a-z0-9])([A-Z])/g, '$1 $2' ).split( /[\s_-]+/ ).map( ( w ) => w.toLowerCase() ).filter( Boolean );
// Every role a name's words name, in priority order: a field may take each; a key's first is its primary role.
export const fieldRoles = ( name ) => ITEM_ROLES.filter( ( [ , words ] ) => wordsOf( name ).some( ( w ) => words.has( w ) ) ).map( ( [ r ] ) => r );
export const keyRole = ( name ) => fieldRoles( name )[ 0 ] ?? null;
// The roles an item key plays, by the block's declared role before its name: a picture key (`image-object`, a slot's `source`) is
// the image key, and a colour key holds a colour whatever its words name (`avatarColour` is no picture), so it plays no name role
// and takes a style field by its own role (STYLE_FIELD_KEY_ROLE). Any other key takes the roles its words name.
export const keyRoles = ( k ) => ( 'image-object' === k.role ? [ 'image' ] : COLOUR_KEY_ROLES.has( k.role ) ? [] : fieldRoles( k.key ) );
// Whether an item key plays `role` as a later role through the words that give it its primary one: a team member's `name` is an
// author and, by the same word, a title; an `orgName` is an organisation, and its `name` only says which of the organisation's
// words it holds, so it never takes a title.
const viaWords = ( name, role ) => wordsOf( name ).filter( ( w ) => ITEM_ROLES.find( ( [ r ] ) => r === role )?.[ 1 ].has( w ) );
export const laterRole = ( k, role ) => keyRoles( k ).slice( 1 ).includes( role ) && viaWords( k.key, role ).every( ( w ) => viaWords( k.key, keyRoles( k )[ 0 ] ).includes( w ) );

// The item key role a draft item colour (a style field: `background:{{ st.bg }}`) goes to, by the property the colour paints: the
// key the block declares as a background colour or as a text colour (block.json item property `role`).
export const STYLE_FIELD_KEY_ROLE = { background: 'colour-background', 'background-color': 'colour-background', color: 'color' };
const COLOUR_KEY_ROLES = new Set( Object.values( STYLE_FIELD_KEY_ROLE ) );

// Each draft field's item key: { map: { field: key }, unmatched: [field] }. fields: [{ name, image, style? }]; keys: [{ key, role? }].
// A style field (an item's own colour, `style` the property it paints) takes the open key whose role is that of the colour it
// paints (STYLE_FIELD_KEY_ROLE), by role alone: no word of its name is read.
// A field takes the key of its own name first. Then every field, for each role it plays in order, takes an open key whose
// primary role that is, so a key takes the field named for it before any field takes it by a later role (a testimonial's `name`
// field is its reviewer's name even when a `title` field comes first). Only then does a field left over take a key that plays one
// of its roles as a later one through the words of its primary role (laterRole: a team member's `name`, primary role author, takes
// a draft `title` when the item has no title key; an `orgName` never does). Within either
// tier a tie goes to the key sharing a word with the field. Last, a field still unmatched that the draft prints as visible words
// (`text`: a field only an attribute carries, a path or an alt text, is never words), not a picture or a colour, and whose roles
// include none of the unmatched role's `skipRoles` (a picture, a glyph, an address, an identity, a title or button label) takes an
// open string key whose primary role is the unmatched role (a card's `subtitle`, data/item-roles.json `takesUnmatched`): a count, a
// price, a tag. A field matched above is never moved; when several leftovers compete for one key the first in draft order wins.
// primaryOnly stops after the primary roles (lib/skeleton-part-content.mjs: a part is paired only where the field is that setting's
// own content). `used` names the fields whose words a setting of the block already holds (heldFields): the unmatched role's key does
// not print them a second time.
export function matchFields( fields, keys, { primaryOnly = false, used: taken = null } = {} ) {
	const map = {};
	const used = new Set();
	const take = ( f, k ) => {
		map[ f.name ] = k.key;
		used.add( k.key );
	};
	for ( const f of fields ) {
		const k = keys.find( ( x ) => x.key === f.name && ! used.has( x.key ) );
		k && take( f, k );
	}
	for ( const f of fields.filter( ( x ) => x.style && ! ( x.name in map ) ) ) {
		const k = keys.find( ( x ) => ! used.has( x.key ) && x.role === STYLE_FIELD_KEY_ROLE[ f.style ] );
		k && take( f, k );
	}
	const pick = ( f, open ) => open.find( ( k ) => wordsOf( k.key ).some( ( w ) => wordsOf( f.name ).includes( w ) ) ) ?? open[ 0 ];
	const tier = ( plays ) => {
		for ( const f of fields.filter( ( x ) => ! ( x.name in map ) && ! x.style ) ) {
			for ( const role of f.image ? [ 'image' ] : fieldRoles( f.name ) ) {
				const open = keys.filter( ( k ) => ! used.has( k.key ) && plays( k, role ) );
				if ( open.length ) {
					take( f, pick( f, open ) );
					break;
				}
			}
		}
	};
	tier( ( k, role ) => keyRoles( k )[ 0 ] === role );
	primaryOnly || tier( laterRole );
	primaryOnly || Object.assign( map, takeUnmatched( fields.filter( ( x ) => ! ( x.name in map ) && ! taken?.has( x.name ) ), keys.filter( ( k ) => ! used.has( k.key ) ) ) );
	return { map, unmatched: fields.filter( ( f ) => ! ( f.name in map ) ).map( ( f ) => f.name ) };
}

// The draft fields a setting of the block already holds: every item that has the field shows the same words, and those words are the
// value of one of the block's own settings (a picture tile's "no photo" note, written to its placeholder label). Map( field: setting ).
export function heldFields( fields, items, attributes = {} ) {
	const held = new Map();
	for ( const f of fields ) {
		const values = [ ...new Set( items.map( ( it ) => String( it[ f.name ] ?? '' ).trim() ).filter( Boolean ) ) ];
		const attr = 1 === values.length && Object.keys( attributes ).find( ( k ) => attributes[ k ] === values[ 0 ] );
		attr && held.set( f.name, attr );
	}
	return held;
}

// The draft fields no key matched by name or role that the unmatched role's key takes (a card's `subtitle`: a count, a price, a
// tag): each field the draft prints as visible words (`text`), not a picture or a colour, whose roles include none of the role's
// `skipRoles`, takes an open string key whose primary role is the unmatched role; when several compete for one key the first in
// draft order wins. fields: [{ name, text, image?, style? }]; keys: the open keys. Returns { field: key }. matchFields' last step,
// and lib/skeleton-part-content.mjs's for a part whose field plays a role no key of the block matched.
export function takeUnmatched( fields, keys ) {
	const map = {};
	const used = new Set();
	if ( UNMATCHED_ROLE ) {
		for ( const f of fields.filter( ( x ) => ! x.style && ! x.image && true === x.text && ! fieldRoles( x.name ).some( ( r ) => UNMATCHED_ROLE.skip.has( r ) ) ) ) {
			const k = keys.find( ( x ) => ! used.has( x.key ) && ( null == x.type || 'string' === x.type ) && keyRoles( x )[ 0 ] === UNMATCHED_ROLE.role );
			k && ( map[ f.name ] = k.key, used.add( k.key ) );
		}
	}
	return map;
}

const typeOf = ( v ) => ( Array.isArray( v ) ? 'array' : null === v ? null : 'number' === typeof v ? 'number' : typeof v );
const one = ( t ) => [].concat( t ?? [] )[ 0 ] ?? null;

// The SQL for a block's content settings an item's fields can fill, with the block slug as its one parameter: the text-content,
// content and image-object settings that paint no CSS property (lib/db.mjs::NO_PAINT_SQL), in declaration order; `types` narrows
// attr_type. A block's stated main words (lib/skeleton-facts.mjs::MAIN_SETTINGS) come first of its text-content settings. The one
// definition the list pass, the current-slide reader and the slider reader share.
const MAIN_WORDS = `( block_slug || ' ' || attr_name ) IN ( ${ Object.entries( MAIN_SETTINGS[ 'text-content' ] ).map( ( [ block, name ] ) => `'${ block } ${ name }'` ).join( ', ' ) } ) AND role = 'text-content'`;
const FIRST_WORDS = `( SELECT MIN( first.rowid ) FROM block_attributes first WHERE first.block_slug = block_attributes.block_slug AND first.role = 'text-content' AND ( first.css_property IS NULL OR first.css_property LIKE 'input:%' OR first.css_property = '' ) )`;
export const contentKeysSql = ( types = null ) => "SELECT attr_name, attr_type, role FROM block_attributes WHERE block_slug = ? AND role IN ( 'text-content', 'content', 'image-object' ) AND ( " + NO_PAINT_SQL + " OR css_property = '' )"
	+ ( types ? ` AND attr_type IN ( ${ types.map( ( t ) => `'${ t }'` ).join( ', ' ) } )` : '' ) + ` ORDER BY CASE WHEN ${ MAIN_WORDS } THEN ${ FIRST_WORDS } ELSE rowid END, CASE WHEN ${ MAIN_WORDS } THEN 0 ELSE 1 END`;

// Where a block keeps its list: { kind: 'attr', attr, keys } or { kind: 'children', child, keys }, keys [{ key, type, html }];
// null when it keeps none. schemaOf( block ): the block.json attributes.
// A content array the DB also lists a CSS property for (process steps' `steps`, read as `left,right` because the steps place
// the connector) is still the list when its block.json items name text-content fields: the items are words, not a style.
export function listTarget( db, block, schemaOf ) {
	const itemText = ( attr ) => Object.values( ( schemaOf( block ) || {} )[ attr ]?.items?.properties || {} ).some( ( p ) => 'text-content' === p?.role );
	const arrays = db.prepare( "SELECT attr_name, css_property FROM block_attributes WHERE block_slug = ? AND attr_type = 'array' AND role = 'content' ORDER BY attr_name" ).all( block )
		.filter( ( r ) => ! paintsCss( r ) || itemText( r.attr_name ) );
	if ( 1 === arrays.length ) {
		const attr = arrays[ 0 ].attr_name;
		const def = ( schemaOf( block ) || {} )[ attr ] || {};
		const props = def.items?.properties;
		const first = Array.isArray( def.default ) && def.default[ 0 ] && 'object' === typeof def.default[ 0 ] ? def.default[ 0 ] : {};
		const keys = props ? Object.entries( props ).map( ( [ key, p ] ) => ( { key, type: one( p.type ), role: p.role ?? null } ) ) : Object.entries( first ).map( ( [ key, v ] ) => ( { key, type: typeOf( v ) } ) );
		return { kind: 'attr', attr, keys: keys.map( ( k ) => ( { ...k, html: /^<p>[\s\S]*<\/p>$/.test( String( first[ k.key ] ?? '' ) ) } ) ) };
	}
	const row = db.prepare( 'SELECT accepts_allowed_blocks FROM block_composition WHERE block_slug = ?' ).get( block );
	let allowed = [];
	try {
		allowed = JSON.parse( row?.accepts_allowed_blocks || '[]' );
	} catch {
		allowed = [];
	}
	if ( 1 !== allowed.length ) {
		return null;
	}
	const child = allowed[ 0 ];
	const keys = db.prepare( contentKeysSql( [ 'string', 'object', 'number', 'integer' ] ) ).all( child )
		.map( ( r ) => ( { key: r.attr_name, type: r.attr_type, role: r.role, html: false } ) );
	// A child block with an accessible-name setting of its own (`ariaLabel`, `...AriaLabel`) keeps a name-only draft field there
	// (lib/fill-link-attrs.mjs), so the field is no visible words for its text keys.
	const named = db.prepare( "SELECT attr_name FROM block_attributes WHERE block_slug = ? AND attr_type = 'string'" ).all( child ).some( ( r ) => /^(aria[-_]?label|.*AriaLabel)$/i.test( r.attr_name ) );
	return keys.length ? { kind: 'children', child, keys, ...( named ? { named: true } : {} ) } : null;
}

// Whether matchFields can take a draft field into the item key: the key plays a role a draft field names (keyRoles), or is a colour
// key a style field paints (STYLE_FIELD_KEY_ROLE). A key of neither kind takes a field only by its exact name, which no draft
// states ahead of the run, so a re-clone does not fill it.
export const mappableKey = ( k ) => keyRoles( k ).length > 0 || COLOUR_KEY_ROLES.has( k.role );

// The settings a list target takes the draft's items into, as [{ block, attr }]: the one array setting of the host block, or
// each content setting of the single child block the host allows that matchFields can map (mappableKey). Fill's list pass writes
// exactly these (listDecisions takes `target.attr` and `target.keys`); lib/content-coverage.mjs asks here which settings a re-clone
// writes, so a key no draft field can reach stays a gap row, never a claim.
export function listClaims( block, target ) {
	if ( ! target ) {
		return [];
	}
	return 'attr' === target.kind ? [ { block, attr: target.attr } ] : target.keys.filter( mappableKey ).map( ( k ) => ( { block: target.child, attr: k.key } ) );
}

const escapeText = ( s ) => String( s ).replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' );

// The attachment a picture field's value names in the media map, or null: a draft file path or a stock preview address.
export function itemPicture( value, media = {} ) {
	const file = draftPath( value, media.origin );
	const stock = null === file ? stockKey( value ) : null;
	const hits = null !== file && /\.(?:png|jpe?g|gif|webp|avif|svg)$/i.test( file ) ? mapEntries( media.map, media.site, file ) : null !== stock ? stockEntries( media.map, media.site, stock ) : [];
	return 1 === new Set( hits.map( ( h ) => h.id ) ).size ? hits[ 0 ] : null;
}

// One item's settings from the draft item: { attrs, rows } where rows are [{ field, value, reason }] the item cannot hold (a picture
// to choose carries `picture: true`).
export function itemAttrs( item, { map, keys, media, pages = null, label, snapshot = null } ) {
	const attrs = {};
	const rows = [];
	for ( const [ field, key ] of Object.entries( map ) ) {
		const k = keys.find( ( x ) => x.key === key );
		const v = item[ field ];
		if ( 'image' === keyRoles( k )[ 0 ] || ( ! COLOUR_KEY_ROLES.has( k.role ) && 'image' === keyRole( field ) ) ) {
			// A copy the draft draws without that picture (its condition hides the element) has no value at all: nothing to hand over.
			if ( undefined === v ) {
				continue;
			}
			const hit = null === v || undefined === v ? null : itemPicture( v, media );
			if ( ! hit ) {
				rows.push( { field, value: v ?? '', picture: true, reason: `${ label }'s picture (${ field }${ v ? ` "${ v }"` : '' }) is chosen by the draft at run time or is no uploaded file: choose it in the item's ${ key } setting` } );
			} else {
				attrs[ key ] = 'object' === k.type ? itemSource( hit ) : 'string' === k.type ? hit.url : hit.id;
			}
			continue;
		}
		if ( null === v || undefined === v || '' === v ) {
			continue;
		}
		// A colour key takes the draft's colour as the palette token it is, else as hex; a gradient or a transparent paint is no colour.
		if ( COLOUR_KEY_ROLES.has( k.role ) ) {
			const c = parseColour( v );
			if ( ! c || 0 === c.a ) {
				rows.push( { field, value: v, reason: `${ label }'s ${ field } "${ v }" is no solid colour, and ${ key } holds one` } );
			} else {
				attrs[ key ] = snapshot?.palette ? snapColour( toHex( c ), snapshot ).value : toHex( c );
			}
			continue;
		}
		if ( 'link' === keyRole( key ) ) {
			// A draft address as the site holds it (a hash route is its page's permalink); one that links nowhere is a row.
			const href = normaliseHref( v, media.origin, pages );
			null === href ? rows.push( { field, value: v, reason: `${ label }'s link "${ v }" goes to no page of the site (no page-map page for the route, or no address)` } ) : ( attrs[ key ] = href );
			continue;
		}
		if ( 'number' === k.type || 'integer' === k.type ) {
			Number.isFinite( Number( v ) ) ? ( attrs[ key ] = Number( v ) ) : rows.push( { field, value: v, reason: `${ label }'s ${ field } "${ v }" is not a number, and ${ key } holds a number` } );
		} else if ( 'string' === k.type || null === k.type ) {
			attrs[ key ] = k.html ? `<p>${ escapeText( v ) }</p>` : String( v );
		} else {
			rows.push( { field, value: v, reason: `${ label }'s ${ field } "${ v }" is words, and ${ key } holds ${ k.type }` } );
		}
	}
	return { attrs, rows };
}

// The item keys a block names its items by: a string key the block declares technical (block.json role `technical`) whose
// primary role is identity (data/item-roles.json: `key`, `_key`, `value`, `code`). The draft never draws them, and a block
// may skip an item without one (sgs/option-picker renders no pill with an empty `key`).
export const identityKeys = ( keys ) => keys.filter( ( k ) => 'technical' === k.role && 'string' === k.type && 'identity' === keyRoles( k )[ 0 ] );

// Each built item's identity keys the draft left empty, written from the item's own words as a slug unique in the list
// (`Ordering & delivery` -> `ordering-delivery`, a repeat -> `-2`), else `item-<n>`. A key the draft filled is kept.
// Each item names the keys made up for it (`madeUp`), which are nothing the block shows.
export function withIdentity( built, keys ) {
	const ids = identityKeys( keys );
	if ( ! ids.length ) {
		return built;
	}
	const wordsOfItem = ( attrs ) => keys.filter( ( k ) => ! ids.includes( k ) && [ 'title', 'author', 'description', 'quote' ].includes( keyRoles( k )[ 0 ] ) ).map( ( k ) => attrs[ k.key ] ).find( ( v ) => 'string' === typeof v && v.trim() ) ?? '';
	const slug = ( s ) => String( s ).replace( /<[^>]+>/g, '' ).toLowerCase().replace( /[^a-z0-9]+/g, '-' ).replace( /^-+|-+$/g, '' );
	const out = [];
	for ( const [ i, b ] of built.entries() ) {
		const attrs = { ...b.attrs };
		const madeUp = [];
		for ( const k of ids.filter( ( x ) => undefined === attrs[ x.key ] || '' === attrs[ x.key ] ) ) {
			const base = slug( wordsOfItem( attrs ) ) || `item-${ i + 1 }`;
			const taken = new Set( [ ...out, ...built.slice( i + 1 ) ].map( ( x ) => x.attrs[ k.key ] ).filter( Boolean ) );
			let id = base;
			for ( let n = 2; taken.has( id ); n++ ) {
				id = `${ base }-${ n }`;
			}
			attrs[ k.key ] = id;
			madeUp.push( k.key );
		}
		out.push( { ...b, attrs, madeUp } );
	}
	return out;
}

// The list with each item's picture the draft draws: where the list has one picture field and the element draws exactly one
// picture per item (lib/fill-read-collect.mjs `pictures`, in document order), an item whose own value names no uploaded
// picture (an image placeholder the draft fills at run time) takes the picture drawn in its place.
export function withPictures( list, pictures, media = {}, backgrounds = null ) {
	const image = list.fields.filter( ( f ) => ! f.style && ( f.image || 'image' === keyRole( f.name ) ) );
	if ( 1 === image.length && image[ 0 ].background ) {
		return withBackgrounds( list, image[ 0 ], backgrounds, media );
	}
	if ( 1 !== image.length || ! Array.isArray( pictures ) || pictures.length !== list.items.length ) {
		return list;
	}
	const [ f ] = image;
	return { ...list, items: list.items.map( ( it, i ) => ( itemPicture( it[ f.name ], media ) ? it : { ...it, [ f.name ]: pictures[ i ] } ) ) };
}

// A picture field drawn as a CSS background (`background-image:url({{ s.img }})`, fields[].background): only the copies that draw
// the element have the field (a copy whose condition hides it has none), and the element's drawn backgrounds (lib/fill-read-collect.mjs
// `backgroundPictures`, in document order) are one per such copy, so each takes its own. A count that differs leaves the list as it is.
function withBackgrounds( list, field, backgrounds, media ) {
	const holders = list.items.map( ( it, i ) => ( null === it[ field.name ] ? i : -1 ) ).filter( ( i ) => i >= 0 );
	if ( ! Array.isArray( backgrounds ) || ! holders.length || backgrounds.length !== holders.length ) {
		return list;
	}
	return { ...list, items: list.items.map( ( it, i ) => ( holders.includes( i ) && ! itemPicture( it[ field.name ], media ) ? { ...it, [ field.name ]: backgrounds[ holders.indexOf( i ) ] } : it ) ) };
}

// The glyph pictures the site run uploaded for a picture-tile grid (lib/tile-glyphs.mjs, `node.tileGlyphs`: one { id, url } or null per
// tile, in tile order) given to the items as `glyphImage`. Only a list of exactly that many items takes them, only where the block's
// items hold a `glyphImage` setting, and an item that already holds one keeps it. Returns { items, notes }.
export function withTileGlyphs( { items, tileGlyphs, keys } ) {
	const out = { items, notes: [] };
	if ( ! Array.isArray( tileGlyphs ) || ! tileGlyphs.some( Boolean ) ) {
		return out;
	}
	if ( ! keys.some( ( k ) => 'glyphImage' === k.key ) ) {
		out.notes.push( 'the uploaded tile glyphs have no place: the block\'s items hold no glyphImage setting' );
		return out;
	}
	if ( ! Array.isArray( items ) || items.length !== tileGlyphs.length ) {
		out.notes.push( `the ${ tileGlyphs.length } uploaded tile glyphs are not placed: the items written are ${ Array.isArray( items ) ? items.length : 0 }` );
		return out;
	}
	out.items = items.map( ( it, i ) => ( tileGlyphs[ i ] && ! it.glyphImage ? { ...it, glyphImage: { id: tileGlyphs[ i ].id, url: tileGlyphs[ i ].url, alt: '' } } : it ) );
	return out;
}

// The standing rule for the link a block draws under one of its items (data/skeleton-decisions.json `rules.itemLink`):
// { [block]: { key, show, label } }: the item key holding the address, the switch that draws the link and its words' setting.
export function itemLinkRules( decisions = JSON.parse( fs.readFileSync( DECISIONS_FILE, 'utf8' ) ).rules?.itemLink ) {
	return decisions?.blocks ?? {};
}

// The draft file's own text (its stylesheets are read from it); null without one.
export const draftSheet = ( folder, index ) => ( index && fs.existsSync( path.join( folder, index ) ) ? readDraftText( path.join( folder, index ) ) : null );

// The text decoration a draft link states at rest and when pointed at: its own style and style-hover, then the draft file's plain
// `a` and `a:hover` rules (`sheet` is the file's text), then the browser's underline. Null where that cannot be told: no draft file,
// a link with a class (a rule of its own may paint it) or a start tag the inventory cut short.
export function linkDecoration( link, sheet ) {
	if ( ! sheet || ! link || link.classed || ! /^\s*<(?:"[^"]*"|[^">])*>/.test( link.snippet ) ) {
		return null;
	}
	const css = [ ...String( sheet ).matchAll( /<style[^>]*>([\s\S]*?)<\/style>/g ) ].map( ( m ) => m[ 1 ] ).join( '\n' );
	const rules = cssBlocks( css ).filter( ( r ) => ! r.media );
	const of = ( decls ) => {
		const d = Object.fromEntries( decls );
		return /none|underline|line-through/.exec( d[ 'text-decoration' ] ?? d[ 'text-decoration-line' ] ?? '' )?.[ 0 ] ?? null;
	};
	const rule = ( selector ) => of( rules.filter( ( r ) => r.selector.split( ',' ).some( ( s ) => selector === s.trim() ) ).flatMap( ( r ) => r.decls ) );
	const own = of( cssDecls( link.style ) );
	const rest = own ?? rule( 'a' ) ?? 'underline';
	return { rest, hover: of( Object.entries( hoverDeclarations( { source: { code: link.snippet } } ) ) ) ?? own ?? rule( 'a:hover' ) ?? rest };
}

// What a copy shows that no field of the item prints (lib/fill-list-items.mjs `literal`), placed by the block's keys: a star run in
// the key of role `rating`, an item's own link in the key the block's link rule names (with the rule's switch and words, and, in the
// setting the rule's `hold` names, the decoration of a link that does not change it when pointed at). Returns
// { map: { field: key }, writes: [ { attr, value } ] }; a block with no such key takes nothing.
function literalFields( fields, keys, { rule, attributes = {}, taken, sheet = null } ) {
	const out = { map: {}, writes: [] };
	for ( const f of fields.filter( ( x ) => x.literal ) ) {
		const key = 'rating' === f.literal ? keys.find( ( k ) => 'rating' === k.role )?.key : keys.find( ( k ) => k.key === rule?.key )?.key;
		if ( ! key || taken.has( key ) ) {
			continue;
		}
		out.map[ f.name ] = key;
		if ( 'link' === f.literal ) {
			const deco = rule.hold ? linkDecoration( f.draft, sheet ) : null;
			const held = deco && deco.rest === deco.hover ? deco.rest : null;
			out.writes.push( ...[ { attr: rule.show, value: true }, { attr: rule.label, value: f.words }, { attr: rule.hold, value: held } ].filter( ( w ) => w.value && undefined === attributes[ w.attr ] ) );
		}
	}
	return out;
}

// The decisions for one list block. node: the tree node; list: lib/fill-list-items.mjs::listItems. Returns { writes:
// [{ attr, value }], children: [node] | null, childWrites: [{ position, attr, value }], rows: [{ field, value, reason }], notes }.
// A host whose skeleton children are all its item block, one per item, is the list already: each child takes only the
// item values it does not hold (its own draft element is read for the rest), and nothing is a row but a count that differs.
// A host holding any other child is not drawing this list.
export function listDecisions( { block, target, node, list, media = {}, pages = null, template = false, snapshot = null, linkRules = itemLinkRules(), sheet = null } ) {
	const out = { writes: [], children: null, childWrites: [], rows: [], notes: [] };
	// A skeleton child that stands for every item (`itemTemplate`) is no item: each item becomes a copy of it (expandTemplate).
	const kids = 'children' === target.kind && ! template ? node.innerBlocks || [] : [];
	if ( kids.some( ( k ) => k.name !== target.child ) ) {
		return out;
	}
	// A draft field only an aria-label prints (a wordless dot or arrow button) is the item's accessible name, never its visible words,
	// where the child block has a setting for the name: it goes to that setting (lib/fill-link-attrs.mjs), not to the label key.
	const ariaNames = target.named ? list.fields.filter( ( f ) => f.nameOnly ).map( ( f ) => f.name ) : [];
	ariaNames.length && out.notes.push( `the draft's ${ ariaNames.join( ', ' ) } name${ 1 === ariaNames.length ? 's' : '' } wordless ${ target.child } items by aria-label only: it is their accessible name, not visible words` );
	const held = heldFields( list.fields, list.items, node.attributes );
	const { map, unmatched: all } = matchFields( list.fields.filter( ( f ) => ! f.literal && ! ariaNames.includes( f.name ) ), target.keys, { used: held } );
	const literal = literalFields( list.fields, target.keys, { rule: linkRules[ block ], attributes: node.attributes, taken: new Set( Object.values( map ) ), sheet } );
	Object.assign( map, literal.map );
	const unmatched = all.filter( ( name ) => ! held.has( name ) );
	all.filter( ( name ) => held.has( name ) ).forEach( ( name ) => out.notes.push( `the draft's item field "${ name }" is the words ${ block }'s ${ held.get( name ) } holds, so no item prints them again` ) );
	const built = withIdentity( list.items.map( ( item, i ) => itemAttrs( item, { map, keys: target.keys, media, pages, label: `draft item ${ i + 1 }`, snapshot } ) ), target.keys );
	const fields = Object.entries( map ).map( ( [ f, k ] ) => `${ f } -> ${ k }` ).join( ', ' ) || 'none matched';
	for ( const reason of new Set( ( list.unlinked || [] ).map( ( u ) => u.reason ) ) ) {
		out.rows.push( { field: 'href', value: list.unlinked.find( ( u ) => u.reason === reason ).value, reason } );
	}
	if ( kids.length ) {
		if ( kids.length !== built.length ) {
			out.rows.push( { field: '(items)', value: String( built.length ), reason: `the draft draws ${ built.length } items and the skeleton holds ${ kids.length } ${ target.child } children, so the items are not placed` } );
			return out;
		}
		kids.forEach( ( k, position ) => {
			for ( const [ attr, value ] of Object.entries( built[ position ].attrs ) ) {
				const held = k.attributes?.[ attr ];
				undefined === held || null === held || '' === held ? out.childWrites.push( { position, attr, value } ) : JSON.stringify( held ) !== JSON.stringify( value ) && out.notes.push( `child ${ position + 1 } ${ attr } holds ${ JSON.stringify( held ) }; the draft's item has ${ JSON.stringify( value ) }` );
			}
		} );
		out.notes.push( `${ kids.length } skeleton children are the draft's ${ list.source }, fields ${ fields }` );
		return out;
	}
	const where = 'attr' === target.kind ? target.attr : `${ target.child } blocks`;
	// An item colour no key of the block holds (a card's own background the block has no setting for) is a note: the element's own
	// look is read at its part, never lost to a row per item.
	const styled = new Set( list.fields.filter( ( f ) => f.style ).map( ( f ) => f.name ) );
	unmatched.filter( ( name ) => styled.has( name ) ).forEach( ( name ) => out.notes.push( `the draft's item colour "${ name }" has no colour key in ${ block }'s ${ target.kind === 'attr' ? target.attr : target.child } items` ) );
	for ( const f of unmatched.filter( ( name ) => ! styled.has( name ) && list.items.some( ( it ) => null != it[ name ] && '' !== it[ name ] ) ) ) {
		out.rows.push( { field: f, value: list.items.map( ( it ) => it[ f ] ).filter( ( v ) => null != v ).join( ' | ' ), reason: `the draft's item field "${ f }" has no place in ${ block }'s ${ where } (no item key of its name or role)` } );
	}
	// A list is never dropped (Bean 2026-10-28, register ruling S7; FR-48-97): items carrying a link are written as they are, and a
	// picture field the block's items hold no setting for is one row naming the pictures to choose (one row a field, so a field
	// whose pictures were read keeps its "no place" row alone). Items holding nothing but their
	// identity keys (a slug Fill made itself) would replace the block's items with empty ones: one row names the list, never a
	// row per item the block does not take.
	const named = new Set( identityKeys( target.keys ).map( ( k ) => k.key ) );
	if ( ! built.some( ( b ) => Object.keys( b.attrs ).some( ( k ) => ! named.has( k ) ) ) ) {
		out.rows.push( { field: '(items)', value: String( built.length ), reason: `the draft's ${ built.length } items carry no words, link or uploaded picture ${ block } can show, so its ${ where } are not written` } );
		return out;
	}
	for ( const f of list.fields.filter( ( x ) => unmatched.includes( x.name ) && ! x.style && ( x.image || 'image' === keyRole( x.name ) ) && ! out.rows.some( ( r ) => r.field === x.name ) ) ) {
		out.rows.push( { field: f.name, value: '', reason: `the draft draws a picture in each of its ${ built.length } items (${ f.name }: an image the draft fills at run time, or a placeholder) and ${ block }'s ${ where } hold no picture setting Fill can write: choose each picture in the editor` } );
	}
	built.forEach( ( b ) => out.rows.push( ...b.rows ) );
	// An item holding nothing the block shows (no setting but an identity key Fill made up) and no picture to choose is left out, never written
	// as a blank item; a link of it that goes to no page keeps its row (above).
	const kept = built.filter( ( b ) => Object.keys( b.attrs ).some( ( k ) => ! b.madeUp?.includes( k ) ) || b.rows.some( ( r ) => r.picture ) );
	out.notes.push( `${ list.items.length } items from the draft's ${ list.source }, fields ${ fields }${ kept.length < built.length ? `; ${ built.length - kept.length } item(s) holding nothing to show and no picture to choose left out` : '' }` );
	out.writes.push( ...literal.writes );
	if ( 'attr' === target.kind ) {
		out.writes.push( { attr: target.attr, value: kept.map( ( b ) => b.attrs ) } );
	} else {
		out.children = kept.map( ( b ) => ( { name: target.child, attributes: b.attrs, innerBlocks: [] } ) );
	}
	return out;
}

// The draft logic of one component, read once per run from the draft folder (null without a folder or a file).
export function logicReader( folder ) {
	const cache = new Map();
	return ( component ) => {
		if ( ! folder || ! component ) {
			return null;
		}
		if ( ! cache.has( component ) ) {
			const file = `${ component }.dc.html`;
			cache.set( component, fs.existsSync( path.join( folder, file ) ) ? loadDraft( folder, file ).idx : null );
		}
		return cache.get( component );
	};
}

// The standing rule for a slider's visible-slides setting (data/skeleton-decisions.json `rules.slider`): { blocks: [ block ],
// attr, value } or null. A list the draft draws as a current-item display shows one item at a time, so the slider block that
// holds it shows one slide, where its default shows several side by side.
export function currentItemRule( decisions = JSON.parse( fs.readFileSync( DECISIONS_FILE, 'utf8' ) ).rules?.slider ) {
	const attr = decisions?.settings?.visible;
	const value = decisions?.currentItem?.visible;
	return attr && undefined !== value ? { blocks: ( decisions.blocks || [] ).map( ( b ) => b.block ), attr, value } : null;
}

// Marks each skeleton node whose block draws its items as child blocks (`itemChildren`) while the skeleton holds none of them
// yet (a slider: Fill places one child block per item once the read is done). Its draft element's text styles are its own, read
// with the element's computed style (lib/fill-read.mjs::jobsFor), as for a node with children: the first text beneath it belongs
// to an item (a quote mark, the quote's words), never to the block's root. nodes: lib/fill-skeleton.mjs::skeletonNodes.
export function markItemChildren( { nodes, db, schemaOf } ) {
	for ( const rec of nodes ) {
		if ( ! rec.children.length && rec.targets.length && 'children' === listTarget( db, rec.name, schemaOf )?.kind ) {
			rec.itemChildren = true;
		}
	}
	return nodes;
}

// Fill's list pass over every node with a draft element. inventory: the surface's skeleton inventory (null when absent);
// idxFor( component ): logicReader's reader; picturesOf( targetId ): the pictures the draft read found in a target's element; backgroundsOf( targetId ): the pictures its elements draw as CSS backgrounds. Writes into the tree and returns { writes, children: [{ index, nodes }],
// unmapped, handover, notes, variantPicks }; the caller places `children` (applyChildren) once nothing else walks the tree.
export function listContentWrites( { nodes, flat, refOf, facts, inventory, idxFor = () => null, db, schemaOf, media = {}, pages = null, rootComponent = null, picturesOf = () => null, backgroundsOf = () => null, chipsOf = () => null, startOf = () => null, oneAtATime = currentItemRule(), snapshot = null, linkOf = null, sheet = null } ) {
	const out = { writes: [], children: [], unmapped: [], handover: [], notes: [], variantPicks: [] };
	for ( const rec of nodes ) {
		const root = rec.targets.find( ( t ) => '' === t.slot && t.finder?.tpl );
		const target = root && listTarget( db, rec.name, schemaOf );
		if ( ! target ) {
			continue;
		}
		const node = flat[ rec.index ];
		const ref = refOf( node );
		if ( 'attr' === target.kind && undefined !== node.attributes?.[ target.attr ] ) {
			continue;
		}
		if ( ! facts ) {
			out.unmapped.push( { node: ref, block: rec.name, slot: '', property: target.attr ?? '(items)', value: '', reason: `${ rec.name } holds a list and there is no fact record (run intake), so the draft's items are not read` } );
			continue;
		}
		const list = listItems( { inventory, facts, rootKey: root.finder.tpl, rootComponent, idx: idxFor( parseTemplateKey( templateKeyOf( root.finder.tpl, rootComponent ) )?.dc ), linkOf } );
		if ( ! list || ! list.items.length ) {
			// A host whose children the skeleton built from the draft's own elements holds its items already.
			if ( 'attr' === target.kind || list?.reason ) {
				out.unmapped.push( { node: ref, block: rec.name, slot: '', property: target.attr ?? '(items)', value: '', reason: list?.reason ?? `${ rec.name } holds its items in ${ target.attr }; the draft element draws no loop or current-item list${ inventory ? '' : ' (no skeleton inventory beside the skeleton)' }, so the block keeps its default items` } );
			}
			continue;
		}
		// A slider's one slide node that stands for every item of a current-item display (lib/skeleton-current-slide.mjs).
		const template = 1 === rec.children?.length && !! nodes[ rec.children[ 0 ] ]?.node.itemTemplate;
		const d = listDecisions( { block: rec.name, target, node, list: withPictures( list, picturesOf( root.id ), media, backgroundsOf( root.id ) ), media, pages, template, snapshot, sheet } );
		for ( const w of d.writes ) {
			if ( w.attr === target.attr && node.tileGlyphs ) {
				const g = withTileGlyphs( { items: w.value, tileGlyphs: node.tileGlyphs, keys: target.keys } );
				w.value = g.items;
				out.notes.push( ...g.notes.map( ( n ) => `${ ref } ${ rec.name }: ${ n }` ) );
			}
			const { before, after } = setAttr( node, { attr: w.attr, value: w.value, merge: 'replace' } );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: '(content)', attr: w.attr, before, after, widths: [], how: 'content' } );
		}
		for ( const w of d.childWrites ) {
			const kid = node.innerBlocks[ w.position ];
			const { before, after } = setAttr( kid, { attr: w.attr, value: w.value, merge: 'replace' } );
			out.writes.push( { node: refOf( kid ) ?? ref, index: rec.index, block: kid.name, slot: '', prop: '(content)', attr: w.attr, before, after, widths: [], how: 'content' } );
		}
		const start = startingChoice( { items: d.writes.find( ( w ) => w.attr === target.attr )?.value, keys: target.keys, chips: chipsOf( root.id ) } );
		if ( start && Object.hasOwn( schemaOf( rec.name ) || {}, 'defaultSelected' ) && ! node.attributes?.defaultSelected ) {
			const { before, after } = setAttr( node, { attr: 'defaultSelected', value: start, merge: 'replace' } );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: '(the choice drawn chosen at load)', attr: 'defaultSelected', before, after, widths: [], how: 'content' } );
		}
		// A form choice block no drawn chip marks starts on the value its component gives the state the chips set.
		const first = startOf( rec.index );
		const tile = first && Object.hasOwn( schemaOf( rec.name ) || {}, 'defaultValue' ) && ! node.attributes?.defaultValue ? startingTile( node.attributes?.tiles, first ) : null;
		if ( tile ) {
			const { before, after } = setAttr( node, { attr: 'defaultValue', value: tile, merge: 'replace' } );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: '(the choice the draft starts on)', attr: 'defaultValue', before, after, widths: [], how: 'content' } );
		}
		// The variant of the item block that prints every setting the items write (the headline and the date only some variants print),
		// whether the items are built here or are the skeleton's own children.
		const items = d.children ?? ( 'children' === target.kind && ! template ? ( node.innerBlocks || [] ).filter( ( k ) => k.name === target.child ) : [] );
		const spec = items.length && target.child ? variantSpec( db, target.child ) : null;
		if ( spec ) {
			const slide = template ? flat[ nodes[ rec.children[ 0 ] ].index ] : null;
			const written = {};
			for ( const attrs of [ slide?.attributes, ...items.map( ( c ) => c.attributes ) ] ) {
				Object.entries( attrs || {} ).forEach( ( [ k, v ] ) => ! written[ k ] && ( written[ k ] = v ) );
			}
			const held = slide?.attributes?.[ spec.attr ] || node.attributes?.[ spec.attr ] || ( d.children ? '' : items[ 0 ].attributes?.[ spec.attr ] ) || '';
			const pick = coveringVariant( { spec, written, held } );
			if ( pick?.value ) {
				items.forEach( ( c ) => ( c.attributes = { ...c.attributes, [ spec.attr ]: pick.value } ) );
				const rows = ( d.children ? [ null ] : items ).map( ( c ) => ( { node: c ? refOf( c ) ?? ref : ref, index: rec.index, block: target.child, slot: '', prop: '(variant the drawn items need)', attr: spec.attr, before: held, after: pick.value, widths: [], how: 'content' } ) );
				out.writes.push( ...rows );
				out.variantPicks.push( { holder: rec.index, slide: template ? nodes[ rec.children[ 0 ] ].index : null, child: target.child, attr: spec.attr, value: pick.value, writes: rows } );
			}
			pick && out.notes.push( `${ ref } ${ rec.name }: ${ pick.note }` );
		}
		// A current-item display shows one item at a time: the slider block holding it shows one slide.
		if ( list.current && oneAtATime?.blocks.includes( rec.name ) && ( d.children || d.writes.length ) && undefined === node.attributes?.[ oneAtATime.attr ] && Object.hasOwn( schemaOf( rec.name ) || {}, oneAtATime.attr ) ) {
			const { before, after } = setAttr( node, { attr: oneAtATime.attr, value: oneAtATime.value, merge: 'replace' } );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: '(one item shown at a time)', attr: oneAtATime.attr, before, after, widths: [], how: 'content' } );
			out.notes.push( `${ ref } ${ rec.name }: the draft shows one item at a time, so ${ oneAtATime.attr } is ${ oneAtATime.value }` );
		}
		if ( d.children ) {
			out.children.push( { index: rec.index, nodes: d.children, template } );
			out.writes.push( { node: ref, index: rec.index, block: rec.name, slot: '', prop: '(content)', attr: 'innerBlocks', before: [], after: d.children.map( ( c ) => ( { name: c.name, attributes: c.attributes } ) ), widths: [], how: 'content' } );
		}
		for ( const r of d.rows ) {
			out.handover.push( handoverEntry( { owner: 'content-page', kind: 'presence', node: ref, block: rec.name, slot: '', evidence: { key: r.field, draft: String( r.value ?? '' ), width: 1440 }, reason: r.reason } ) );
		}
		out.notes.push( ...d.notes.map( ( n ) => `${ ref } ${ rec.name }: ${ n }` ) );
	}
	return out;
}

// The identity key of the one item the draft draws chosen at load: `chips` are the element's choice buttons ([{ label, on }],
// lib/fill-read-collect.mjs), and the item is the one holding the pressed button's words. null where none or several are on.
export function startingChoice( { items, keys, chips } ) {
	const on = ( chips || [] ).filter( ( c ) => c.on );
	const id = identityKeys( keys || [] )[ 0 ]?.key;
	const words = ( v ) => String( v ).replace( /\s+/g, ' ' ).trim();
	const item = 1 === on.length && id && Array.isArray( items ) ? items.find( ( it ) => Object.entries( it ).some( ( [ k, v ] ) => k !== id && 'string' === typeof v && words( v ) === words( on[ 0 ].label ) ) ) : null;
	return item?.[ id ] || null;
}

// The value of the choice the draft's component starts on: `first` is that state's text, which names a tile's value or label.
export function startingTile( tiles, first ) {
	return ( tiles || [] ).find( ( t ) => [ t.value, t.label ].includes( first ) )?.value ?? null;
}

// The variant each list's items are drawn in, set on the tree before any look is judged: the style pass compares a node with the
// paint of the variant it holds (lib/paint-state.mjs), so a card only a later variant prints is never judged against the default
// card's paint. The list pass runs on a copy and only its variant picks land here. args: listContentWrites's. Returns their rows.
export function itemVariantsFirst( args ) {
	const copy = structuredClone( { nodes: args.nodes, flat: args.flat } );
	return listContentWrites( { ...args, ...copy } ).variantPicks.flatMap( ( p ) => {
		const items = ( args.flat[ p.holder ].innerBlocks || [] ).filter( ( k ) => k.name === p.child );
		for ( const node of new Set( [ ...( null === p.slide ? [] : [ args.flat[ p.slide ] ] ), ...items ] ) ) {
			node.attributes = { ...node.attributes, [ p.attr ]: p.value };
		}
		return p.writes;
	} );
}

// Places the children listContentWrites decided: each list host's inner blocks become its items.
export function applyChildren( flat, children ) {
	for ( const c of children ) {
		flat[ c.index ].innerBlocks = c.template ? expandTemplate( flat[ c.index ].innerBlocks[ 0 ], c.nodes ) : c.nodes;
	}
}

// One copy of the template child (the slide Fill wrote the card's look into) per item: the item's words and picture over the
// template's settings. The first item keeps the template's own reference class (the draft element it was read from); a later
// copy carries none, so every reference on the page stays unique.
export function expandTemplate( template, items ) {
	return items.map( ( item, i ) => {
		const copy = structuredClone( template );
		if ( i > 0 && 'string' === typeof copy.attributes?.className ) {
			copy.attributes.className = copy.attributes.className.split( /\s+/ ).filter( ( c ) => c && ! c.startsWith( REF_PREFIX ) ).join( ' ' );
			'' === copy.attributes.className && delete copy.attributes.className;
		}
		copy.attributes = { ...copy.attributes, ...item.attributes };
		return copy;
	} );
}
