// What a cloned form shows once it is sent (Spec 48 FR-48-100): the draft's sent view, read in a browser with the draft put in its
// sent state (lib/fill-form-behaviour.mjs::sentStateOf), written onto the form's success* settings: whether the view takes the
// form's place, its heading, message, reset button and icon, their type and the panel's padding. A word the visitor typed
// (`Thanks, {{ name }}`) is written as a `{field:name|there}` token when the draft's script reads it from a field of the form; a
// sentence holding any other value (a reference number) is left out. Nothing is submitted: the state is set, never the form sent.
import fs from 'node:fs';
import { settleAnimations } from '../../parity/lib/devtools.mjs';
import { setDraftState, readDraftState, snapshotDraftState, restoreDraftState } from './intake-state.mjs';
import { ROOT_HOST } from './state-route.mjs';
import { sentStateOf, formRecordOf } from './fill-form-behaviour.mjs';
import { templateKeyOf } from './form-scif-fields.mjs';
import { templateKey } from './fact-key.mjs';
import { keyName, propName, subtree } from './intake-ast.mjs';
import { pageInputs } from './fill-read-cache.mjs';
import { navIconOf } from './fill-icon.mjs';
import { colourValue } from './apply-probe-items.mjs';
import { snapFontFamily } from './normalise.mjs';

const GLYPHS = JSON.parse( fs.readFileSync( new URL( '../data/picture-glyphs.json', import.meta.url ), 'utf8' ) ).glyphs;

const SLOT = 'form-sent-read';
const WIDTHS = [ 1440, 768, 375 ];
const TIER = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const CORNERS = { topLeft: 'top-left', topRight: 'top-right', bottomRight: 'bottom-right', bottomLeft: 'bottom-left' };

// The Previous button's look settings the reset button wears on a form with no Previous button.
const RESET_SETTINGS = [ 'ColourText', 'ColourBackground', 'BorderWidth', 'BorderStyle', 'ColourBorder', 'BorderRadius', 'Padding', 'ColourTextHover' ].map( ( s ) => `prev${ s }` );
export const SENT_SETTINGS = [ ...RESET_SETTINGS,  'successDisplay', 'successHeading', 'successMessage', 'successResetLabel', 'successIcon', 'successIconSvg', 'successIconSize', 'successIconColour', 'successIconBackground', 'successPadding', ...[ 'successHeading', 'successText' ].flatMap( ( p ) => [ 'Colour', 'FontFamily', 'FontSize', 'FontWeight', 'LineHeight', 'LineHeightUnit', 'LetterSpacing', 'LetterSpacingUnit', 'TextAlign' ].map( ( s ) => p + s ) ) ];

const numberOf = ( key ) => String( key ).split( '/' ).pop().replace( /#\d+$/, '' );

// In-page: the number of form fields shown whose element, or one around it, is numbered in `tpls` (a form that gives way to its
// sent view draws fewer).
function shownFields( [ host, tpls ] ) {
	const within = ( el ) => {
		for ( let at = el; at; at = at.parentElement ) {
			if ( tpls.includes( at.getAttribute( 'data-dc-tpl' ) ) ) {
				return true;
			}
		}
		return false;
	};
	return [ ...document.querySelectorAll( 'input, select, textarea' ) ].filter( ( el ) => el.closest( '.sc-host' )?.dataset.scName === host && el.getBoundingClientRect().width > 1 && within( el ) ).length;
}

// In-page: whether any element of the sent view is shown.
function viewShown( [ host, tpls ] ) {
	return [ ...document.querySelectorAll( '[data-dc-tpl]' ) ].some( ( el ) => tpls.includes( el.getAttribute( 'data-dc-tpl' ) ) && el.closest( '.sc-host' )?.dataset.scName === host && el.getBoundingClientRect().height > 1 );
}

// In-page: raises the draft form's own submit event, for a handler whose state key is worked out when the page renders (a record
// names it from the source). The draft's handler cancels the event; nothing leaves the page.
function raiseSubmit( [ host, forms ] ) {
	const form = [ ...document.querySelectorAll( 'form[data-dc-tpl]' ) ].find( ( el ) => forms.includes( el.getAttribute( 'data-dc-tpl' ) ) && el.closest( '.sc-host' )?.dataset.scName === host );
	form?.addEventListener( 'submit', ( e ) => e.preventDefault(), { once: true } );
	form?.dispatchEvent( new Event( 'submit', { bubbles: true, cancelable: true } ) );
}

// In-page: the parts of the sent view among the elements numbered `tpls`: { heading, paragraphs, reset, icon, panel }. The heading
// and paragraphs are the view's h* and p elements; a view drawn in plain boxes gives the outermost elements holding words of
// their own instead, the first being the heading when it is drawn larger than the next. The icon is a drawing (svg), or a box
// holding only one character of `glyphs`. A text is
// its pieces in order: a string, or { n, i } for the i-th value element n fills in (`value` what it shows).
export function readView( [ host, tpls, glyphs = [] ] ) {
	const here = ( el ) => el.closest( '.sc-host' )?.dataset.scName === host;
	const shown = ( el ) => el.getBoundingClientRect().width > 1 && el.getBoundingClientRect().height > 1;
	const listed = [ ...document.querySelectorAll( '[data-dc-tpl]' ) ].filter( ( el ) => tpls.includes( el.getAttribute( 'data-dc-tpl' ) ) && here( el ) && shown( el ) );
	const pieces = ( root ) => {
		const seen = {};
		const out = [];
		const walk = ( el, n ) => {
			for ( const c of el.childNodes ) {
				if ( 3 === c.nodeType ) {
					out.push( c.textContent );
				} else if ( 1 === c.nodeType && 'BR' === c.tagName ) {
					out.push( '\n' );
				} else if ( 1 === c.nodeType && 'sc-interp' === c.getAttribute( 'class' ) && ! c.hasAttribute( 'data-dc-tpl' ) ) {
					seen[ n ] = ( seen[ n ] ?? -1 ) + 1;
					out.push( { n, i: seen[ n ], value: c.textContent } );
				} else if ( 1 === c.nodeType ) {
					walk( c, c.getAttribute( 'data-dc-tpl' ) ?? n );
				}
			}
		};
		walk( root, root.getAttribute( 'data-dc-tpl' ) );
		return out;
	};
	const look = ( el ) => {
		const s = getComputedStyle( el );
		const r = el.getBoundingClientRect();
		const of = ( names ) => Object.fromEntries( names.map( ( p ) => [ p, s.getPropertyValue( p ) ] ) );
		return { width: r.width, ...of( [ 'color', 'background-color', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-align',
			...[ 'top', 'right', 'bottom', 'left' ].flatMap( ( d ) => [ `padding-${ d }`, `border-${ d }-width`, `border-${ d }-color`, `border-${ d }-style` ] ),
			...[ 'top-left', 'top-right', 'bottom-right', 'bottom-left' ].map( ( c ) => `border-${ c }-radius` ) ] ) };
	};
	const part = ( el ) => ( el ? { n: el.getAttribute( 'data-dc-tpl' ), pieces: pieces( el ), look: look( el ) } : null );
	const isControl = ( el ) => [ 'BUTTON', 'A' ].includes( el.tagName );
	const inControl = ( el ) => listed.some( ( c ) => isControl( c ) && c !== el && c.contains( el ) );
	const ownWords = ( el ) => [ ...el.childNodes ].some( ( c ) => ( 3 === c.nodeType || ( 1 === c.nodeType && 'sc-interp' === c.getAttribute( 'class' ) && ! c.hasAttribute( 'data-dc-tpl' ) ) ) && /[\p{L}\p{N}]/u.test( c.textContent ) );
	const written = listed.filter( ( el ) => ! isControl( el ) && ! inControl( el ) && ownWords( el ) );
	const texts = written.filter( ( el ) => ! written.some( ( o ) => o !== el && o.contains( el ) ) );
	const ps = listed.filter( ( el ) => 'P' === el.tagName && ! inControl( el ) );
	const size = ( el ) => parseFloat( getComputedStyle( el ).fontSize );
	const heading = listed.find( ( el ) => /^H[1-6]$/.test( el.tagName ) ) ?? ( ! ps.length && texts.length > 1 && size( texts[ 0 ] ) > size( texts[ 1 ] ) ? texts[ 0 ] : undefined );
	const paragraphs = ps.length ? ps : texts.filter( ( el ) => el !== heading && ! /^H[1-6]$/.test( el.tagName ) && ! heading?.contains( el ) );
	const drawing = listed.find( ( el ) => ! inControl( el ) && el.querySelector( 'svg' ) && ! el.textContent.trim() );
	const boxed = ( el ) => ! [ 'rgba(0, 0, 0, 0)', 'transparent' ].includes( getComputedStyle( el ).backgroundColor ) || parseFloat( getComputedStyle( el ).borderTopWidth ) > 0;
	const typed = drawing ? undefined : listed.find( ( el ) => ! isControl( el ) && ! inControl( el ) && glyphs.includes( el.textContent.trim() ) && boxed( el ) );
	const icon = () => {
		if ( drawing ) {
			const svg = drawing.querySelector( 'svg' );
			return { look: look( drawing ), markup: svg.outerHTML, colour: getComputedStyle( svg ).color };
		}
		// A character's box is measured unturned: a tilted box's rectangle is wider than the box.
		return typed ? { look: { ...look( typed ), width: typed.offsetWidth }, glyph: typed.textContent.trim(), colour: getComputedStyle( typed ).color } : null;
	};
	const first = heading || paragraphs[ 0 ];
	const panel = first ? listed.find( ( el ) => el !== first && el.contains( first ) ) : null;
	return {
		heading: part( heading ),
		paragraphs: paragraphs.map( part ),
		reset: part( listed.find( ( el ) => 'BUTTON' === el.tagName ) ),
		icon: icon(),
		panel: panel ? { look: look( panel ) } : null,
	};
}

// The state keys as setState takes them: `sent.careers-2` is the key `careers-2` of the object held in `sent`.
async function statePatch( page, component, keys ) {
	const patch = {};
	for ( const [ key, value ] of Object.entries( keys ) ) {
		const [ top, ...rest ] = key.split( '.' );
		if ( ! rest.length ) {
			patch[ top ] = value;
			continue;
		}
		patch[ top ] ??= { ...( ( await readDraftState( page, { component, key: top } ) )[ 0 ] || {} ) };
		patch[ top ][ rest.join( '.' ) ] = value;
	}
	return patch;
}

// The sent views of a skeleton's forms: Map form record index -> { replaces, views: { desktop, tablet, mobile }, words, hovers,
// component }. words: element number -> the template words, whose holes name what the view's values are; hovers: element number
// -> its style-hover.
export async function discoverFormSent( { nodes, facts, rootComponent = null, opener = null, read, folder, cache = null, log = () => {} } ) {
	const out = new Map();
	const notes = [];
	for ( const form of opener || ! folder ? [] : nodes.filter( ( r ) => 'sgs/form' === r.name ) ) {
		const tpl = form.node.draftRef?.tpl || ( form.targets || [] ).find( ( t ) => '' === t.slot )?.finder?.tpl;
		const key = tpl ? templateKeyOf( { draftRef: { tpl } }, rootComponent ) : null;
		const record = key ? formRecordOf( facts, key ) : null;
		const { sent = null, form: draftForm = null } = record ? sentStateOf( { factRecord: facts, record, folder } ) : {};
		if ( ! sent ) {
			continue;
		}
		const templates = Object.values( facts.elements || {} ).map( ( e ) => e.template ).filter( Boolean );
		const underKeys = ( keys ) => templates.filter( ( t ) => keys.some( ( k ) => t.key === k || ( t.parentChain || [] ).includes( k ) ) );
		const under = underKeys( sent.st.sc_if_tpl_ids.map( ( id ) => templateKey( { dc: record.dc, tpl: id } ) ) );
		const tpls = [ ...new Set( under.map( ( t ) => numberOf( t.key ) ) ) ];
		const fields = [ ...new Set( underKeys( record.roots || [] ).map( ( t ) => numberOf( t.key ) ) ) ];
		const component = record.dc === rootComponent ? ROOT_HOST : record.dc;
		const readView_ = async ( page ) => {
			const size = page.viewportSize();
			await snapshotDraftState( page, SLOT );
			try {
				const before = await page.evaluate( shownFields, [ component, fields ] );
				if ( ! await setDraftState( page, { component, keys: await statePatch( page, component, sent.st.state_keys ) } ) ) {
					return null;
				}
				await settleAnimations( page, { floor: 400, cap: 4000 } );
				if ( draftForm && ! await page.evaluate( viewShown, [ component, tpls ] ) ) {
					await page.evaluate( raiseSubmit, [ component, [ numberOf( draftForm.key ) ] ] );
					await settleAnimations( page, { floor: 400, cap: 4000 } );
				}
				const replaces = ( await page.evaluate( shownFields, [ component, fields ] ) ) < before;
				const views = {};
				for ( const w of WIDTHS ) {
					await page.setViewportSize( { width: w, height: size?.height || 900 } );
					await settleAnimations( page, { floor: 200, cap: 3000 } );
					views[ TIER[ w ] ] = await page.evaluate( readView, [ component, tpls, Object.keys( GLYPHS ) ] );
				}
				return { replaces, views };
			} finally {
				size && await page.setViewportSize( size );
				await restoreDraftState( page, SLOT );
				await settleAnimations( page, { floor: 60, cap: 3000 } );
			}
		};
		const { withDraftPage } = await import( './fill-read.mjs' );
		const readIt = () => withDraftPage( read, readView_ );
		const seen = cache ? await cache.run( 'form sent view', { inputs: { ...pageInputs( read ), component, keys: sent.st.state_keys, tpls, fields }, read: readIt } ) : await readIt();
		if ( ! seen?.views?.desktop || ! ( seen.views.desktop.heading || seen.views.desktop.paragraphs.length ) ) {
			notes.push( `the sent view of ${ record.id } could not be shown (${ JSON.stringify( sent.st.state_keys ) }), so only the words the draft's source states are written` );
			continue;
		}
		out.set( form.index, {
			...seen,
			component: record.dc,
			words: Object.fromEntries( under.map( ( t ) => [ numberOf( t.key ), String( t.words || '' ) ] ) ),
			hovers: Object.fromEntries( under.filter( ( t ) => t.attrs?.[ 'style-hover' ] ).map( ( t ) => [ numberOf( t.key ), t.attrs[ 'style-hover' ] ] ) ),
		} );
		log( `form sent view: ${ record.id } read in state ${ JSON.stringify( sent.st.state_keys ) }` );
	}
	return { views: out, notes };
}

// What the draft's script puts in the hole `name`: { names (the state names its expression reads), lower, fallback }.
export function holeValue( idx, name ) {
	const out = { names: [], lower: false, fallback: '' };
	const text = ( n ) => ( 'string' === typeof n?.value ? n.value : null );
	for ( const p of ( idx?.all || [] ).filter( ( n ) => 'ObjectProperty' === n.type && keyName( n ) === name ) ) {
		const inner = subtree( idx, p.value );
		for ( const n of [ p.value, ...inner.filter( ( x ) => x !== p.value ) ] ) {
			if ( 'Identifier' === n.type ) {
				out.names.push( n.name );
			} else if ( 'CallExpression' === n.type && 'toLowerCase' === propName( n.callee ) ) {
				out.lower = true;
			} else if ( 'LogicalExpression' === n.type && '||' === n.operator ) {
				out.fallback ||= text( n.right ) || '';
			} else if ( 'ConditionalExpression' === n.type ) {
				out.fallback ||= text( n.alternate ) || '';
			}
		}
	}
	return out;
}

const htmlText = ( s ) => String( s ).replace( /&/g, '&amp;' ).replace( /</g, '&lt;' ).replace( />/g, '&gt;' );
const holesOf = ( words ) => [ ...String( words ).matchAll( /\{\{\s*([^{}]+?)\s*\}\}/g ) ].map( ( m ) => m[ 1 ] );
const LOST = '\u0000';

// A read text as a setting holds it. A hole named `list.item` is the draft's own data, so its words are kept; any other hole is a
// value the visitor gave: tokenOf( name ) gives its token, or null, which drops the sentence holding it.
export function sentText( part, words, tokenOf ) {
	const raw = ( part?.pieces || [] ).map( ( p ) => {
		if ( 'string' === typeof p ) {
			return p;
		}
		const name = holesOf( words[ p.n ] )[ p.i ];
		return ! name || name.includes( '.' ) ? p.value : ( tokenOf( name ) ?? LOST );
	} ).join( '' ).replace( /[ \t\r\f\v]*\n[ \t\r\f\v]*/g, ' ' ).replace( /\s+/g, ' ' ).trim();
	return raw.split( /(?<=[.!?])\s+/ ).filter( ( s ) => ! s.includes( LOST ) ).join( ' ' );
}

const px = ( v ) => ( /^-?[\d.]+px$/.test( String( v ) ) ? Math.round( parseFloat( v ) * 100 ) / 100 : null );
const box = ( look, name, keys ) => Object.fromEntries( keys.map( ( [ k, css ] ) => [ k, `${ px( look[ name( css ) ] ) ?? 0 }px` ] ) );
const sides = SIDES.map( ( s ) => [ s, s ] );
// The desktop value, with tablet and mobile where the draft draws another there.
const tiered = ( views, of ) => {
	const out = {};
	let last = null;
	for ( const tier of [ 'desktop', 'tablet', 'mobile' ] ) {
		const value = views[ tier ] ? of( views[ tier ] ) : null;
		if ( null !== value && undefined !== value && JSON.stringify( value ) !== last ) {
			out[ tier ] = value;
			last = JSON.stringify( value );
		}
	}
	return Object.keys( out ).length ? out : null;
};

// The settings one text of the sent view takes (prefix successHeading or successText) from its read at each width.
function typeWrites( prefix, views, partOf, snapshot ) {
	const look = partOf( views.desktop )?.look;
	if ( ! look ) {
		return [];
	}
	const of = ( fn ) => tiered( views, ( v ) => ( partOf( v ) ? fn( partOf( v ).look ) : null ) );
	const spacing = of( ( l ) => px( l[ 'letter-spacing' ] ) );
	const line = of( ( l ) => ( px( l[ 'line-height' ] ) && px( l[ 'font-size' ] ) ? Math.round( 1000 * px( l[ 'line-height' ] ) / px( l[ 'font-size' ] ) ) / 1000 : null ) );
	const family = look[ 'font-family' ];
	return [
		[ `${ prefix }Colour`, colourValue( look.color, snapshot ) ],
		...( family ? [ [ `${ prefix }FontFamily`, ( snapshot && snapFontFamily( family, snapshot ) ) || family ] ] : [] ),
		[ `${ prefix }FontSize`, of( ( l ) => px( l[ 'font-size' ] ) ) ],
		[ `${ prefix }FontWeight`, look[ 'font-weight' ] ],
		...( line ? [ [ `${ prefix }LineHeight`, line ], [ `${ prefix }LineHeightUnit`, '' ] ] : [] ),
		...( spacing ? [ [ `${ prefix }LetterSpacing`, spacing ], [ `${ prefix }LetterSpacingUnit`, 'px' ] ] : [] ),
		...( [ 'left', 'start', 'right', 'end' ].includes( look[ 'text-align' ] ) ? [ [ `${ prefix }TextAlign`, { desktop: [ 'right', 'end' ].includes( look[ 'text-align' ] ) ? 'right' : 'left' } ] ] : [] ),
	];
}

// The reset button wears the Previous button's settings; written only for a form with no Previous button of its own.
function resetWrites( reset, hover, snapshot ) {
	const l = reset.look;
	const bordered = SIDES.filter( ( s ) => px( l[ `border-${ s }-width` ] ) && 'none' !== l[ `border-${ s }-style` ] );
	const styles = Object.fromEntries( String( hover || '' ).split( ';' ).map( ( d ) => d.split( ':' ).map( ( x ) => x.trim() ) ).filter( ( d ) => 2 === d.length ) );
	return [
		[ 'prevColourText', colourValue( l.color, snapshot ) ],
		[ 'prevColourBackground', colourValue( l[ 'background-color' ], snapshot ) ],
		[ 'prevBorderWidth', { desktop: Object.fromEntries( SIDES.map( ( s ) => [ s, `${ bordered.includes( s ) ? px( l[ `border-${ s }-width` ] ) : 0 }px` ] ) ) } ],
		...( bordered.length ? [ [ 'prevBorderStyle', l[ `border-${ bordered[ 0 ] }-style` ] ], [ 'prevColourBorder', { desktop: Object.fromEntries( SIDES.map( ( s ) => [ s, colourValue( l[ `border-${ bordered.includes( s ) ? s : bordered[ 0 ] }-color` ], snapshot ) ] ) ) } ] ] : [] ),
		[ 'prevBorderRadius', { desktop: box( l, ( c ) => `border-${ c }-radius`, Object.entries( CORNERS ) ) } ],
		[ 'prevPadding', box( l, ( s ) => `padding-${ s }`, sides ) ],
		...( styles.color ? [ [ 'prevColourTextHover', colourValue( styles.color, snapshot ) ] ] : [] ),
	];
}

// The success settings of a form node from the sent view read for it: { writes, unmapped, notes, named }. tokenOf( name ) gives
// the token of a value the visitor gave, or null. hasBack: the form has a Previous button. has( block, attr ).
export function sentViewWrites( { block, attributes = {}, view, tokenOf, hasBack = false, snapshot = null, has } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	const { views, words, replaces, hovers = {} } = view;
	const at = views.desktop;
	const token = ( name ) => tokenOf( name );
	const heading = sentText( at.heading, words, token );
	const message = at.paragraphs.map( ( p ) => sentText( p, words, token ) ).filter( Boolean );
	const want = [];
	if ( ! replaces ) {
		const lines = [ heading, ...message ].filter( Boolean );
		lines.length && want.push( [ 'successMessage', lines.map( htmlText ).join( '<br>' ) ] );
	} else {
		want.push( [ 'successDisplay', 'replace' ], [ 'successHeading', htmlText( heading ) ], [ 'successMessage', message.map( htmlText ).join( '<br>' ) ] );
		heading && want.push( ...typeWrites( 'successHeading', views, ( v ) => v.heading, snapshot ) );
		message.length && want.push( ...typeWrites( 'successText', views, ( v ) => v.paragraphs[ 0 ], snapshot ) );
		if ( at.icon ) {
			const { slug, svg, reason } = at.icon.glyph ? { slug: GLYPHS[ at.icon.glyph ] } : navIconOf( at.icon.markup );
			if ( reason ) {
				out.unmapped.push( { property: 'sent icon', value: String( at.icon.markup ).slice( 0, 60 ), slot: '', reason: `${ block }'s sent icon is not written: ${ reason }` } );
			} else {
				const background = colourValue( at.icon.look[ 'background-color' ], snapshot );
				want.push( slug ? [ 'successIcon', slug ] : [ 'successIconSvg', svg ], [ 'successIconSize', tiered( views, ( v ) => ( v.icon ? Math.round( v.icon.look.width ) : null ) ) ], [ 'successIconColour', colourValue( at.icon.colour, snapshot ) ], [ 'successIconBackground', background ] );
			}
		}
		at.panel && want.push( [ 'successPadding', tiered( views, ( v ) => ( v.panel ? box( v.panel.look, ( s ) => `padding-${ s }`, sides ) : null ) ) ] );
		const reset = sentText( at.reset, words, token );
		if ( reset ) {
			want.push( [ 'successResetLabel', reset ] );
			hasBack ? out.notes.push( 'the reset button wears the look of the form\'s Previous button, which the draft\'s Back button gives' ) : want.push( ...resetWrites( at.reset, hovers[ at.reset.n ], snapshot ) );
		}
	}
	for ( const [ attr, value ] of want ) {
		if ( null === value || undefined === value || ( '' === value && undefined === attributes[ attr ] && ! attr.endsWith( 'Unit' ) ) ) {
			continue;
		}
		if ( ! has( block, attr ) ) {
			out.unmapped.push( { property: attr, value: JSON.stringify( value ), slot: '', reason: `${ block } holds no setting ${ attr } for the draft's sent view` } );
		} else if ( JSON.stringify( value ) !== JSON.stringify( attributes[ attr ] ) ) {
			out.writes.push( { attr, value, merge: 'replace' } );
		}
	}
	return out;
}
