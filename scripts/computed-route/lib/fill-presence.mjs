// Presence and content for Fill (FR-47-4): which elements a block shows, and the draft's words and links, decided
// from the setting record's `presence`, `text` and `link` keys (all optional; a block with none of a kind omits the key):
//   presence: { "<attr>": { shows: [paths], hides: [paths] }, "<variantAttr>=<value>": { shows, hides } }
//             what appears and disappears when that setting moves off its default (a boolean flips, a variant takes the value)
//   text:     { "<attr>": { path, reachedAt } }   the element a content setting prints its text in
//   link:     { "<attr>": { path, attr } }        the element a link setting makes a link
// A path is a selector path from the block root, BEM classes joined by ' > ' (the format of `elements` keys). Each
// function returns { writes: [{ attr, value, merge }], unmapped: [{ property, value, slot, reason }], notes }.
import { LOOSE } from './resolve.mjs';
import { hashRoutePermalink } from './fill-route.mjs';
import { linkShape } from './link-shape.mjs';

export const COVERAGE_WRITES = [
	'block-setting:boolean-visibility:boolean',
	'block-setting:link-href:string',
	'block-setting:presence-boolean:boolean',
	'block-setting:text-content:string',
	'construct:link',
	'html-attr:a.href',
	'html-attr:global.hidden',
];

const same = ( a, b ) => LOOSE( a ) === LOOSE( b );
const holds = ( list, p ) => ( list || [] ).some( ( x ) => same( x, p ) );
const empty = () => ( { writes: [], unmapped: [], notes: [] } );
const unset = ( v ) => undefined === v || null === v || '' === String( v ).trim();
const isBool = ( def ) => [].concat( def?.type || [] ).includes( 'boolean' );
const isNumber = ( def ) => [].concat( def?.type || [] ).some( ( t ) => 'number' === t || 'integer' === t );
// The first number in the draft's words (a thousands comma is no decimal point), or null.
const numberIn = ( text ) => {
	const m = /\d[\d,]*(?:\.\d+)?/.exec( String( text ) );
	return m ? Number( m[ 0 ].replace( /,/g, '' ) ) : null;
};

// The settings these three decisions can write for a block, from its calibration alone: { text, link, presence } (setting
// names). The decisions below take their settings from these functions, and lib/content-coverage.mjs asks them which
// settings a re-clone writes, so the check and the writer can never disagree. A link entry whose attr is `target` is the
// link's target, not an address, so it is no link setting; a presence key `<attr>=<value>` names the setting `<attr>`.
export const textSettings = ( calibration ) => Object.keys( calibration?.text || {} );
export const linkSettings = ( calibration ) => Object.entries( calibration?.link || {} ).filter( ( [ , d ] ) => 'target' !== d.attr ).map( ( [ attr ] ) => attr );
export const presenceSettings = ( calibration ) => [ ...new Set( Object.keys( calibration?.presence || {} ).map( ( k ) => k.split( '=' )[ 0 ] ) ) ];

// Text as a visitor reads it: markup removed, entities decoded, whitespace collapsed.
export const plainText = ( s ) => String( s ?? '' ).replace( /<[^>]*>/g, ' ' ).replace( /&amp;/g, '&' ).replace( /&lt;/g, '<' ).replace( /&gt;/g, '>' ).replace( /&quot;/g, '"' ).replace( /&#0?39;/g, "'" ).replace( /&nbsp;/g, ' ' ).replace( /\s+/g, ' ' ).trim();

// How well one presence entry matches the draft: +1 for each element it shows that the draft shows and each it hides that
// the draft lacks, -1 for each the other way. evidence: { path: true | false } for the elements the skeleton named. A path
// the evidence names exactly is read there (the third of a repeated part is not the first); any other is read at the first
// evidence path of the same part at any position. An element the draft lacks inside a part of the same list that no read
// reached says nothing about that part (the responsive logo's draft draws its picture as an inline drawing, so the picture's
// image is absent while the link around it exists): only an absence under a part the evidence names counts.
function margin( entry, evidence ) {
	const at = ( p ) => ( Object.prototype.hasOwnProperty.call( evidence, p ) ? evidence[ p ] : Object.entries( evidence ).find( ( [ k ] ) => same( k, p ) )?.[ 1 ] );
	const inside = ( p, q ) => LOOSE( p ).startsWith( `${ LOOSE( q ) } > ` );
	const wrapperUnread = ( p ) => [ ...( entry.shows || [] ), ...( entry.hides || [] ) ].some( ( q ) => inside( p, q ) && undefined === at( q ) );
	let score = 0;
	const phrases = [];
	for ( const p of entry.shows || [] ) {
		if ( true === at( p ) ) {
			score++;
			phrases.push( `shows ${ p }` );
		} else if ( false === at( p ) && ! wrapperUnread( p ) ) {
			score--;
		}
	}
	for ( const p of entry.hides || [] ) {
		if ( false === at( p ) ) {
			if ( ! wrapperUnread( p ) ) {
				score++;
				phrases.push( `lacks ${ p }` );
			}
		} else if ( true === at( p ) ) {
			score--;
		}
	}
	return { score, phrases };
}

// The values of a mode setting (a block's variant) that hide a part the draft draws: { attr: [ value ] }. A layout row of the draft
// (its display) may be answered by a value of such a setting only while that value still shows every part the draft shows
// (lib/resolve.mjs::resolveDiscovered `vetoed`), so a card's display never picks the variant that drops its stars or its reviewer.
// A hidden path counts as drawn when the evidence says so at that path, or, for a row of hidden glyphs (a rating's stars), when the
// draft's own element holds at least as many glyphs as the row (`glyphs`). A part the value shows elsewhere (the reviewer's name in
// a footer rather than in its meta group) is not hidden by it.
export function hidingValues( { calibration, evidence = {}, glyphs = null } ) {
	const out = {};
	const lastOf = ( p ) => LOOSE( p ).split( ' > ' ).pop();
	const isGlyph = ( p ) => /(^| > )svg$/.test( LOOSE( p ) );
	// What the evidence says of a path: read at the path itself, else at the first evidence path of the same part at any position.
	const drawn = ( p ) => ( Object.prototype.hasOwnProperty.call( evidence, p ) ? evidence[ p ] : Object.entries( evidence ).find( ( [ k ] ) => same( k, p ) )?.[ 1 ] );
	for ( const [ key, entry ] of Object.entries( calibration?.presence || {} ) ) {
		const [ attr, ...rest ] = key.split( '=' );
		const hides = entry.hides || [];
		const row = hides.filter( isGlyph ).length;
		const hidden = hides.filter( ( p ) => ! ( entry.shows || [] ).some( ( q ) => lastOf( q ) === lastOf( p ) ) );
		const seen = ( p ) => true === drawn( p ) || ( isGlyph( p ) && row >= 2 && null !== glyphs && glyphs >= row && false !== drawn( p ) );
		rest.length && hidden.some( seen ) && ( out[ attr ] ??= [] ).push( rest.join( '=' ) );
	}
	return out;
}

// Visibility and variant settings from `presence`. schema: the block's block.json attributes ({ type, default }).
// attributes: what the node already holds (a skeleton's value is kept; a contradiction with the draft is reported).
// evidence: { path: true | false } for each declared slot (true: the draft shows it, false: the draft has none).
export function presenceDecisions( { calibration, schema, attributes = {}, evidence = {} } ) {
	const out = empty();
	const presence = calibration?.presence;
	if ( ! presence ) {
		return out;
	}
	const setTo = ( attr, value, phrases ) => {
		if ( undefined !== attributes[ attr ] ) {
			if ( JSON.stringify( attributes[ attr ] ) !== JSON.stringify( value ) ) {
				out.notes.push( `${ attr } is ${ JSON.stringify( attributes[ attr ] ) } in the skeleton; the draft ${ phrases.join( ' and ' ) }, which needs ${ attr }=${ JSON.stringify( value ) }` );
			}
			return;
		}
		out.writes.push( { attr, value, merge: 'replace' } );
	};
	const variants = new Map();
	for ( const [ key, entry ] of Object.entries( presence ) ) {
		const m = margin( entry, evidence );
		if ( key.includes( '=' ) ) {
			const [ attr, ...rest ] = key.split( '=' );
			variants.set( attr, [ ...( variants.get( attr ) || [] ), { value: rest.join( '=' ), ...m } ] );
		} else if ( m.score > 0 ) {
			if ( isBool( schema?.[ key ] ) ) {
				setTo( key, ! schema[ key ].default, m.phrases );
			} else {
				out.unmapped.push( { property: 'presence', value: m.phrases.join( ' and ' ), slot: [ ...( entry.shows || [] ), ...( entry.hides || [] ) ][ 0 ] ?? '', reason: `${ key } is a ${ [].concat( schema?.[ key ]?.type || 'unknown' ).join( '/' ) } setting, not a boolean: calibration's presence key without "=" must name a boolean` } );
			}
		}
	}
	for ( const [ attr, options ] of variants ) {
		const best = Math.max( ...options.map( ( o ) => o.score ) );
		const top = options.filter( ( o ) => o.score === best );
		if ( best <= 0 ) {
			continue;
		}
		if ( top.length > 1 ) {
			out.notes.push( `${ attr }: values ${ top.map( ( o ) => o.value ).join( ', ' ) } fit the draft equally well; none written` );
			continue;
		}
		// The value comes from the calibration key's text: a number setting takes it as a number (burgerBarCount=2 is 2).
		const numeric = [].concat( schema?.[ attr ]?.type || [] ).some( ( t ) => [ 'number', 'integer' ].includes( t ) ) && '' !== top[ 0 ].value.trim() && Number.isFinite( Number( top[ 0 ].value ) );
		setTo( attr, numeric ? Number( top[ 0 ].value ) : top[ 0 ].value, top[ 0 ].phrases );
	}
	const known = Object.keys( calibration.elements || {} );
	const listed = Object.values( presence );
	for ( const [ p, shown ] of Object.entries( evidence ) ) {
		if ( '' === p ) {
			continue;
		}
		if ( shown && ! holds( known, p ) && ! listed.some( ( e ) => holds( e.shows, p ) ) ) {
			out.unmapped.push( { property: 'presence', value: 'shown', slot: p, reason: `the draft shows "${ p }" and no setting of the block shows it (calibration found it in no default render and in no presence list)` } );
		} else if ( ! shown && holds( known, p ) && ! listed.some( ( e ) => holds( e.hides, p ) ) ) {
			out.unmapped.push( { property: 'presence', value: 'hidden', slot: p, reason: `the draft hides "${ p }" and no setting of the block hides it (calibration found it in the default render and in no presence list)` } );
		}
	}
	return out;
}

// The draft's words into the content settings calibration's `text` ties to each element. slots: { path: the draft
// element's text }. leaf: false for a block holding other blocks (their words are theirs, so its root text is skipped).
// A setting that already holds words is never overwritten; a difference is a note. A number setting (a score, a count: `schema`
// says its type) takes the first number of the draft's words (`4.7`, `15 reviews`, `1,204 reviews`) and is unset while it holds 0,
// its default; the block prints its own wording around the number.
export function textDecisions( { calibration, attributes = {}, slots = {}, leaf = true, schema = null } ) {
	const out = empty();
	const text = calibration?.text;
	if ( ! text ) {
		return out;
	}
	const draft = Object.entries( slots ).filter( ( [ p, t ] ) => ( leaf || '' !== p ) && ! unset( plainText( t ) ) ).map( ( [ p, t ] ) => [ p, plainText( t ) ] );
	const claimed = new Set();
	for ( const attr of textSettings( calibration ) ) {
		const def = text[ attr ];
		const hit = draft.find( ( [ p ] ) => same( p, def.path ) );
		if ( ! hit ) {
			continue;
		}
		const number = isNumber( schema?.[ attr ] ) ? numberIn( hit[ 1 ] ) : null;
		if ( isNumber( schema?.[ attr ] ) ) {
			if ( null === number ) {
				continue;
			}
			claimed.add( hit[ 0 ] );
			if ( ! attributes[ attr ] ) {
				out.writes.push( { attr, value: number, merge: 'replace' } );
			} else if ( Number( attributes[ attr ] ) !== number ) {
				out.notes.push( `${ attr } holds ${ attributes[ attr ] }; the draft shows ${ number }` );
			}
			continue;
		}
		claimed.add( hit[ 0 ] );
		if ( unset( attributes[ attr ] ) ) {
			out.writes.push( { attr, value: hit[ 1 ], merge: 'replace' } );
		} else if ( plainText( attributes[ attr ] ) !== hit[ 1 ] ) {
			out.notes.push( `${ attr } holds "${ plainText( attributes[ attr ] ) }"; the draft shows "${ hit[ 1 ] }"` );
		}
	}
	const strings = Object.values( attributes ).filter( ( v ) => 'string' === typeof v ).map( plainText );
	for ( const [ p, t ] of draft ) {
		if ( ! claimed.has( p ) && ! strings.some( ( s ) => s.includes( t ) ) ) {
			out.unmapped.push( { property: 'text', value: t, slot: p, reason: `no setting of the block prints text in "${ p }" (calibration's text lists ${ Object.keys( text ).join( ', ' ) })` } );
		}
	}
	return out;
}

// A draft href as a WordPress site can hold it, or null for one that links nowhere (#, empty, javascript:) or to a draft
// file (a relative page name). A hash route (`#/apply`) is the permalink of the page map's page for that route, or null
// with no such page (lib/fill-route.mjs). A link into the draft's own origin keeps its path, query and fragment.
export function normaliseHref( href, origin, pages = null ) {
	const h = String( href ?? '' ).trim();
	if ( h.startsWith( '#/' ) ) {
		return hashRoutePermalink( h, pages );
	}
	if ( ! h || h.startsWith( '#' ) || /^javascript:/i.test( h ) ) {
		return null;
	}
	if ( h.startsWith( '/' ) && ! h.startsWith( '//' ) ) {
		return h;
	}
	let u;
	try {
		u = new URL( h, h.startsWith( '//' ) ? 'https://x/' : undefined );
	} catch {
		return null;
	}
	return u.origin === origin ? `${ u.pathname }${ u.search }${ u.hash }` : h;
}

// The Site Info key a node's own binding gives a setting (`metadata.bindings.<attr>.args.key` with source sgs/site-info), or null.
const siteInfoKey = ( attributes, attr ) => {
	const b = attributes?.metadata?.bindings?.[ attr ];
	return 'sgs/site-info' === b?.source && 'string' === typeof b?.args?.key && '' !== b.args.key ? b.args.key : null;
};

// The draft's links into the link settings calibration's `link` ties to each element. slots: { path: href | null }.
// A setting bound to Site Info still receives the draft address (it is the fallback shown when Site Info is blank) and
// also yields a `handover` row { attr, slot, siteInfoKey, address } so the clone reports the address for Site Info.
// draftLink( href ): the draft-page resolver (lib/draft-link.mjs::resolveDraftLink over the page map), which gives a link to
// another page of the draft (`Contact.dc.html`, or a route name) its site address; a page the map does not hold writes nothing.
// What one link setting takes of the draft's address. A setting that is the only one reaching its link element holds the whole
// address, whatever its name. Where several do, the block builds the address from them (lib/link-shape.mjs::linkShape): a number
// takes the address without its query and fragment, where no number lives; a part of the address (a prefilled message) takes
// the draft's one query value, '' when the draft's address has none (the block then prints none, not its default), and null
// when it has several, as which one is its part is not known. `shared`: the other link settings reaching the same element.
export function heldPart( attr, address, shared = [] ) {
	const shape = linkShape( attr );
	if ( ! shared.some( ( o ) => [ 'address', 'phone' ].includes( linkShape( o ) ) ) && 'phone' !== shape ) {
		return address;
	}
	if ( 'part' !== shape ) {
		return 'phone' === shape ? String( address ).replace( /[?#].*$/, '' ) : address;
	}
	let values = [];
	try {
		values = [ ...new URL( address, 'http://draft.invalid' ).searchParams.values() ];
	} catch {
		values = [];
	}
	return values.length > 1 ? null : values[ 0 ] ?? '';
}

export function linkDecisions( { calibration, attributes = {}, slots = {}, origin = '', pages = null, draftLink = null } ) {
	const out = { ...empty(), handover: [] };
	const link = calibration?.link;
	if ( ! link ) {
		return out;
	}
	const draftPage = ( href ) => {
		const h = String( href ?? '' ).trim();
		if ( ! draftLink || ! h ) {
			return null;
		}
		const r = draftLink( h );
		return [ 'address', 'site' ].includes( r?.kind ) ? r.value : null;
	};
	const site = ( h ) => normaliseHref( h, origin, pages ) ?? draftPage( h );
	const draft = Object.entries( slots ).map( ( [ p, h ] ) => [ p, site( h ) ] ).filter( ( [ , h ] ) => null !== h );
	const claimed = new Set();
	// A block with one link element (one distinct path) takes the address the draft's root element carries when no slot
	// names that element: the draft's own anchor IS the element the node copies, while the block nests its anchor.
	const onlyOnePath = new Set( Object.values( link ).filter( ( d ) => 'target' !== d.attr ).map( ( d ) => d.path ) ).size === 1;
	for ( const attr of linkSettings( calibration ) ) {
		const def = link[ attr ];
		const hit = draft.find( ( [ p ] ) => same( p, def.path ) ) || ( onlyOnePath ? draft.find( ( [ p ] ) => '' === p ) : undefined );
		if ( ! hit ) {
			continue;
		}
		claimed.add( hit[ 0 ] );
		if ( siteInfoKey( attributes, attr ) ) {
			out.handover.push( { attr, slot: hit[ 0 ], siteInfoKey: siteInfoKey( attributes, attr ), address: hit[ 1 ] } );
		}
		const value = heldPart( attr, hit[ 1 ], linkSettings( calibration ).filter( ( o ) => o !== attr && same( link[ o ].path, def.path ) ) );
		if ( null === value ) {
			out.notes.push( `${ attr } holds a part of the address and the draft's "${ hit[ 1 ] }" carries several query values, so which is its part is not known; left as it is` );
			continue;
		}
		if ( unset( attributes[ attr ] ) ) {
			out.writes.push( { attr, value, merge: 'replace' } );
		} else if ( String( attributes[ attr ] ) !== value ) {
			out.notes.push( `${ attr } holds "${ attributes[ attr ] }"; the draft links to "${ hit[ 1 ] }"` );
		}
	}
	for ( const [ p, h ] of draft ) {
		if ( ! claimed.has( p ) ) {
			out.unmapped.push( { property: 'link', value: h, slot: p, reason: `no setting of the block makes "${ p }" a link (calibration's link lists ${ Object.keys( link ).join( ', ' ) })` } );
		}
	}
	return out;
}
