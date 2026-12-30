// What a cloned form shows once it is sent (Spec 48 FR-48-100): the draft's sent view, read in a browser with the draft put in its
// sent state (lib/fill-form-behaviour.mjs::sentStateOf), written onto the form's success* settings: whether the view takes the
// form's place, its heading, message, reset button and icon, their type, the space above each, the icon's frame and tilt, the
// message's width and the panel's frame. A view's rows of word boxes (next-step cards) become blocks in its sgs/form-sent child;
// a form kept in place gets its message's box and place; a view that removes what sat beside the form asks the form to hide it.
// A word the visitor typed (`Thanks, {{ name }}`) is written as a `{field:name|there}`
// token when the draft's script reads it from a field of the form, and a number the submit handler makes up (a reference) as a
// `{reference:PREFIX}` token, printed from the message's own id. Every other word of the view is reported, never dropped
// silently. Nothing is submitted: the state is set, never the form sent.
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
import { normalLineBox } from './fill-normal-keywords.mjs';
import { shadowParts } from './motion-shadow.mjs';
import { PX_TOL } from './css-equivalence/tolerance.mjs';
import { mediaRule, TIER_RANGES } from './fill-width-gate.mjs';
import { pageBaseline } from './fill-page.mjs';

const GLYPHS = JSON.parse( fs.readFileSync( new URL( '../data/picture-glyphs.json', import.meta.url ), 'utf8' ) ).glyphs;

const SLOT = 'form-sent-read';
const WIDTHS = [ 1440, 768, 375 ];
const TIER = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const CLEAR = [ 'rgba(0, 0, 0, 0)', 'transparent' ];
const CORNERS = { topLeft: 'top-left', topRight: 'top-right', bottomRight: 'bottom-right', bottomLeft: 'bottom-left' };

// The Previous button's look settings the reset button wears on a form with no Previous button.
const RESET_SETTINGS = [ 'ColourText', 'ColourBackground', 'BorderWidth', 'BorderStyle', 'ColourBorder', 'BorderRadius', 'Padding', 'ColourTextHover' ].map( ( s ) => `prev${ s }` );
// The settings a frame takes from a box of the view (prefix success = the panel, successIcon = the icon's circle).
const frameSettings = ( prefix ) => [ 'BorderWidth', 'BorderStyle', 'BorderColour', 'Shadow', 'ShadowColour' ].map( ( s ) => prefix + s );
export const SENT_SETTINGS = [ ...RESET_SETTINGS,  'successDisplay', 'successHeading', 'successMessage', 'successResetLabel', 'successIcon', 'successIconSvg', 'successIconSize', 'successIconColour', 'successIconBackground', 'successPadding',
	...frameSettings( 'successIcon' ), 'successIconBorderRadius', 'successIconRotate', ...frameSettings( 'success' ), 'successBackground', 'successBorderRadius', 'successMessagePlace', 'successHidesBeside', 'successMaxWidth', 'successHeadingMarginTop', 'successTextMarginTop', 'successTextMaxWidth', 'successResetMarginTop', 'successResetMinHeight', 'navButtonFontSize', 'navButtonFontWeight', 'navButtonTextDecoration', 'navButtonLineHeight', 'navButtonLineHeightUnit',
	...[ 'successHeading', 'successText' ].flatMap( ( p ) => [ 'Colour', 'FontFamily', 'FontSize', 'FontWeight', 'LineHeight', 'LineHeightUnit', 'LetterSpacing', 'LetterSpacingUnit', 'TextAlign' ].map( ( s ) => p + s ) ) ];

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

// In-page: the space the draft draws between the items of the row holding the submit button of the form with the fields `tpls`,
// as the page stands: the column gap where they sit side by side, the row gap where they stack. Null where the button shares no
// flex row.
export function buttonRowGap( [ host, tpls ] ) {
	const fields = [ ...document.querySelectorAll( 'input, select, textarea' ) ].filter( ( el ) => el.closest( '.sc-host' )?.dataset.scName === host && tpls.some( ( t ) => el.closest( `[data-dc-tpl="${ t }"]` ) ) );
	const shown = ( el ) => el.getBoundingClientRect().width > 1 && el.getBoundingClientRect().height > 1;
	let form = fields[ 0 ];
	const submits = ( el ) => [ ...el.querySelectorAll( 'button:not([type="button"]):not([type="reset"]), input[type="submit"]' ) ].filter( shown );
	while ( form && ! ( fields.every( ( f ) => form.contains( f ) ) && submits( form ).length ) ) {
		form = form.parentElement;
	}
	for ( let row = form && submits( form ).at( -1 ).parentElement; row && ! fields.some( ( f ) => row.contains( f ) ); row = row.parentElement ) {
		const items = [ ...row.children ].filter( shown );
		if ( items.length < 2 ) {
			continue;
		}
		const s = getComputedStyle( row );
		if ( ! s.display.endsWith( 'flex' ) ) {
			return null;
		}
		const [ a, b ] = items.map( ( el ) => el.getBoundingClientRect() );
		return parseFloat( b.top >= a.bottom - 1 ? s.rowGap : s.columnGap ) || null;
	}
	return null;
}

// In-page: raises the draft form's own submit event, for a handler whose state key is worked out when the page renders (a record
// names it from the source). The draft's handler cancels the event; nothing leaves the page.
function raiseSubmit( [ host, forms ] ) {
	const form = [ ...document.querySelectorAll( 'form[data-dc-tpl]' ) ].find( ( el ) => forms.includes( el.getAttribute( 'data-dc-tpl' ) ) && el.closest( '.sc-host' )?.dataset.scName === host );
	form?.addEventListener( 'submit', ( e ) => e.preventDefault(), { once: true } );
	form?.dispatchEvent( new Event( 'submit', { bubbles: true, cancelable: true } ) );
}

// In-page: the template numbers of what shares a row with the form holding the fields `tpls`: of the outermost grid or row round
// all of them that has other children holding no field, those children.
function besideForm( [ host, tpls ] ) {
	const fields = [ ...document.querySelectorAll( 'input, select, textarea' ) ].filter( ( el ) => el.closest( '.sc-host' )?.dataset.scName === host && el.getBoundingClientRect().width > 1
		&& tpls.some( ( t ) => el.closest( `[data-dc-tpl="${ t }"]` ) ) );
	let form = fields[ 0 ];
	while ( form && ! fields.every( ( el ) => form.contains( el ) ) ) {
		form = form.parentElement;
	}
	let sharing = [];
	for ( let at = form; at?.parentElement && ! at.parentElement.matches( 'body, .sc-host, main' ); at = at.parentElement ) {
		const s = getComputedStyle( at.parentElement );
		const row = s.display.endsWith( 'grid' ) || ( s.display.endsWith( 'flex' ) && ! s.flexDirection.startsWith( 'column' ) );
		const others = [ ...at.parentElement.children ].filter( ( el ) => el !== at && el.getBoundingClientRect().height > 1 && ! el.querySelector( 'input, select, textarea' ) );
		if ( row && others.length ) {
			sharing = others.map( ( el ) => el.getAttribute( 'data-dc-tpl' ) ).filter( Boolean );
		}
	}
	return sharing;
}

// In-page: the parts of the sent view among the elements numbered `tpls`: { heading, paragraphs, reset, icon, panel }. The heading
// and paragraphs are the view's h* and p elements; a view drawn in plain boxes gives the outermost elements holding words of
// their own instead, the first being the heading when it is drawn larger than the next. The icon is a drawing (svg), or a box
// holding only one character of `glyphs`. Each part's look carries its layout box (turning aside) and `above`, the space between
// it and the nearest thing drawn above it (null when nothing is). `rest` is the words of every other element and control. A text is
// its pieces in order: a string, or { n, i } for the i-th value element n fills in (`value` what it shows).
export function readView( [ host, tpls, glyphs, tol ] ) {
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
	// An element's layout box: its own height about its centre, which turning leaves where it is.
	const layout = ( el ) => {
		const r = el.getBoundingClientRect();
		const height = el.offsetHeight ?? r.height;
		return { top: r.top + ( r.height - height ) / 2, height };
	};
	const above = ( el ) => {
		const { top } = layout( el );
		const ends = listed.filter( ( o ) => o !== el && ! o.contains( el ) && ! el.contains( o ) ).map( ( o ) => layout( o ) ).map( ( b ) => b.top + b.height ).filter( ( end ) => end <= top + tol );
		return ends.length ? Math.max( 0, Math.round( top - Math.max( ...ends ) ) ) : null;
	};
	const turned = ( s ) => {
		const m = 'none' === s.transform ? null : new DOMMatrix( s.transform );
		return Math.round( 10 * ( ( m ? Math.atan2( m.b, m.a ) * 180 / Math.PI : 0 ) + ( parseFloat( s.rotate ) || 0 ) ) ) / 10;
	};
	const look = ( el ) => {
		const s = getComputedStyle( el );
		const r = el.getBoundingClientRect();
		const of = ( names ) => Object.fromEntries( names.map( ( p ) => [ p, s.getPropertyValue( p ) ] ) );
		return { width: r.width, height: layout( el ).height, above: above( el ), turn: turned( s ), ...of( [ 'color', 'background-color', 'font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-align', 'box-shadow', 'max-width', 'text-decoration-line',
			...[ 'top', 'right', 'bottom', 'left' ].flatMap( ( d ) => [ `padding-${ d }`, `border-${ d }-width`, `border-${ d }-color`, `border-${ d }-style` ] ),
			...[ 'top-left', 'top-right', 'bottom-right', 'bottom-left' ].map( ( c ) => `border-${ c }-radius` ) ] ) };
	};
	// Where line-height is `normal`, the px of one line box of the element's own font, so the clone does not inherit the form's.
	const lined = ( el, l ) => {
		const box = 'normal' === l[ 'line-height' ] ? window.__sgsNormalLineBox?.( el ) : null;
		return box ? { ...l, 'line-height': `${ box }px` } : l;
	};
	const part = ( el ) => ( el ? { n: el.getAttribute( 'data-dc-tpl' ), pieces: pieces( el ), look: lined( el, look( el ) ) } : null );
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
	const reset = listed.find( ( el ) => 'BUTTON' === el.tagName );
	const taken = [ heading, ...paragraphs, reset, drawing ?? typed ].filter( Boolean );
	const free = ( el ) => ! taken.some( ( t ) => t.contains( el ) || el.contains( t ) );
	// A row of boxes holding only words (next-step cards): the outermost listed elements of that shape.
	const boxes = ( el ) => [ ...el.children ].filter( shown );
	const wordy = ( el ) => 'inline' !== getComputedStyle( el ).display && el.textContent.trim() && ! el.querySelector( 'input, select, textarea, button, a, svg, img' ) && el.children.length > 0;
	const rows = listed.filter( ( el ) => free( el ) && boxes( el ).length > 1 && boxes( el ).every( wordy ) );
	const groups = rows.filter( ( el ) => ! rows.some( ( o ) => o !== el && o.contains( el ) ) ).map( ( el ) => {
		const s = getComputedStyle( el );
		const columns = new Set( boxes( el ).map( ( b ) => Math.round( b.getBoundingClientRect().left ) ) ).size;
		return {
			el,
			columns,
			gap: parseFloat( columns > 1 ? s.columnGap : s.rowGap ) || 0,
			above: above( el ),
			align: s.textAlign,
			items: boxes( el ).map( ( card ) => {
				const written = [ card, ...card.querySelectorAll( '*' ) ].filter( ( o ) => listed.includes( o ) && ownWords( o ) );
				const leaves = written.filter( ( o ) => ! written.some( ( w ) => w !== o && w.contains( o ) ) );
				return {
					look: look( card ),
					texts: leaves.map( ( leaf, i ) => ( { ...part( leaf ), above: i ? Math.max( 0, Math.round( layout( leaf ).top - layout( leaves[ i - 1 ] ).top - layout( leaves[ i - 1 ] ).height ) ) : 0 } ) ),
				};
			} ),
		};
	} );
	const rest = [ ...texts, ...listed.filter( ( el ) => isControl( el ) && el !== reset ) ].filter( ( el ) => free( el ) && ! groups.some( ( g ) => g.el.contains( el ) ) );
	// A message sharing its line with a button sits beside it.
	const beside = !! first && [ ...( first.parentElement?.children || [] ) ].some( ( c ) => {
		const b = c.getBoundingClientRect();
		const m = first.getBoundingClientRect();
		return 'BUTTON' === c.tagName && c !== first && shown( c ) && b.right <= m.left + tol && b.top < m.bottom && b.bottom > m.top;
	} );
	return {
		heading: part( heading ),
		paragraphs: paragraphs.map( part ),
		reset: part( reset ),
		rest: [ ...new Set( rest.map( ( el ) => el.textContent.replace( /\s+/g, ' ' ).trim() ).filter( Boolean ) ) ],
		icon: icon(),
		panel: panel ? { look: look( panel ) } : null,
		groups: groups.map( ( { el, ...g } ) => g ),
		beside,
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
			await page.evaluate( `window.__sgsNormalLineBox = ${ normalLineBox.toString() }` );
			await snapshotDraftState( page, SLOT );
			try {
				const before = await page.evaluate( shownFields, [ component, fields ] );
			const sharing = await page.evaluate( besideForm, [ component, fields ] );
				if ( ! await setDraftState( page, { component, keys: await statePatch( page, component, sent.st.state_keys ) } ) ) {
					return null;
				}
				await settleAnimations( page, { floor: 400, cap: 4000 } );
				if ( draftForm && ! await page.evaluate( viewShown, [ component, tpls ] ) ) {
					await page.evaluate( raiseSubmit, [ component, [ numberOf( draftForm.key ) ] ] );
					await settleAnimations( page, { floor: 400, cap: 4000 } );
				}
				const replaces = ( await page.evaluate( shownFields, [ component, fields ] ) ) < before;
				const hidesBeside = sharing.length > 0 && ! await page.evaluate( viewShown, [ component, sharing ] );
				const views = {};
				const rowGaps = {};
				for ( const w of WIDTHS ) {
					await page.setViewportSize( { width: w, height: size?.height || 900 } );
					await settleAnimations( page, { floor: 200, cap: 3000 } );
					views[ TIER[ w ] ] = await page.evaluate( readView, [ component, tpls, Object.keys( GLYPHS ), PX_TOL ] );
					rowGaps[ TIER[ w ] ] = replaces ? null : await page.evaluate( buttonRowGap, [ component, fields ] );
				}
				return { replaces, views, hidesBeside, rowGaps };
			} finally {
				size && await page.setViewportSize( size );
				await restoreDraftState( page, SLOT );
				await settleAnimations( page, { floor: 60, cap: 3000 } );
			}
		};
		const { withDraftPage } = await import( './fill-read.mjs' );
		const readIt = () => withDraftPage( read, readView_ );
		const seen = cache ? await cache.run( 'form sent view', { inputs: { ...pageInputs( read ), component, keys: sent.st.state_keys, tpls, fields, read: 6 }, read: readIt } ) : await readIt();
		if ( ! seen?.views?.desktop || ! ( seen.views.desktop.heading || seen.views.desktop.paragraphs.length ) ) {
			notes.push( `the sent view of ${ record.id } could not be shown (${ JSON.stringify( sent.st.state_keys ) }), so only the words the draft's source states are written` );
			continue;
		}
		out.set( form.index, {
			...seen,
			// Whether the draft shows the sent view outside the element the form block stands for (its card).
			outsideCard: under.length > 0 && ! under.some( ( t ) => t.key === key || ( t.parentChain || [] ).includes( key ) ),
			component: record.dc,
			words: Object.fromEntries( under.map( ( t ) => [ numberOf( t.key ), String( t.words || '' ) ] ) ),
			hovers: Object.fromEntries( under.filter( ( t ) => t.attrs?.[ 'style-hover' ] ).map( ( t ) => [ numberOf( t.key ), t.attrs[ 'style-hover' ] ] ) ),
		} );
		log( `form sent view: ${ record.id } read in state ${ JSON.stringify( sent.st.state_keys ) }` );
	}
	return { views: out, notes };
}

// The Custom CSS that takes the form block's card off once the form is sent: the fill, edge, shadow and padding of its root and
// the padding of the container inside it (where the block's padding setting lands). `styles`: the card's computed styles in the
// draft, one entry per width. Null when the sent view is drawn inside the card, or the card draws nothing.
export function sentFrameCss( view, styles = [] ) {
	const drawn = styles.filter( Boolean );
	const lengthy = ( s, names ) => names.some( ( n ) => parseFloat( s[ n ] ) > 0 );
	const image = drawn.some( ( s ) => s[ 'background-image' ] && 'none' !== s[ 'background-image' ] );
	const framed = image || drawn.some( ( s ) => ( s[ 'background-color' ] && ! [ 'rgba(0, 0, 0, 0)', 'transparent' ].includes( s[ 'background-color' ] ) )
		|| ( s[ 'box-shadow' ] && 'none' !== s[ 'box-shadow' ] )
		|| lengthy( s, SIDE_NAMES.map( ( side ) => `border-${ side }-width` ) )
		|| lengthy( s, SIDE_NAMES.map( ( side ) => `padding-${ side }` ) ) );
	if ( ! view?.outsideCard || ! framed ) {
		return null;
	}
	return `&.sgs-form--sent { background-color: transparent;${ image ? ' background-image: none;' : '' } border: 0; box-shadow: none; padding: 0; } &.sgs-form--sent > .sgs-container__inner { padding: 0; }`;
}
const SIDE_NAMES = [ 'top', 'right', 'bottom', 'left' ];

// The id a sent view quotes: the hole `name` reads a value the draft's script makes up when it sends (from chance or the clock),
// such as `'ABC-' + Math.random()`. Returns the fixed words before it ('' for none), or null when the hole is no such value.
export function madeUpPrefix( idx, name ) {
	const names = [ name, ...holeValue( idx, name ).names ];
	const made = ( n ) => subtree( idx, n ).some( ( x ) => 'CallExpression' === x.type && [ 'random', 'now', 'randomUUID' ].includes( propName( x.callee ) ) );
	const declared = ( idx?.all || [] ).find( ( n ) => 'VariableDeclarator' === n.type && names.includes( n.id?.name ) && n.init && made( n.init ) );
	if ( ! declared ) {
		return null;
	}
	let head = declared.init;
	while ( 'BinaryExpression' === head.type && '+' === head.operator ) {
		head = head.left;
	}
	return 'string' === typeof head.value ? head.value.replace( /[^A-Za-z0-9#_./ -]/g, '' ) : '';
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

// The settings one text of the sent view takes (prefix successHeading or successText) from its read at each width. `tag` is the
// element the block prints it in and `rawSnapshot` the site's theme snapshot: where the draft draws `normal` letter spacing and the
// site's stylesheet spaces that element, 0 is written, since writing nothing would leave the site's spacing on it.
function typeWrites( prefix, views, partOf, snapshot, { tag, rawSnapshot } ) {
	const look = partOf( views.desktop )?.look;
	if ( ! look ) {
		return [];
	}
	const of = ( fn ) => tiered( views, ( v ) => ( partOf( v ) ? fn( partOf( v ).look ) : null ) );
	const site = rawSnapshot ? pageBaseline( rawSnapshot, tag ) : null;
	const spacedBySite = ( l ) => !! parseFloat( site?.value( 'letter-spacing', null, px( l[ 'font-size' ] ) ) );
	const spacing = of( ( l ) => ( 'normal' === l[ 'letter-spacing' ] && spacedBySite( l ) ? 0 : px( l[ 'letter-spacing' ] ) ) );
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

// The border and shadow of one box of the view as the settings named `prefix` hold them; nothing where the draft draws neither.
function frameWrites( prefix, look, snapshot ) {
	const bordered = SIDES.filter( ( s ) => px( look[ `border-${ s }-width` ] ) && 'none' !== look[ `border-${ s }-style` ] );
	const shadow = shadowParts( look[ 'box-shadow' ] );
	return [
		...( bordered.length ? [
			[ `${ prefix }BorderWidth`, { desktop: Object.fromEntries( SIDES.map( ( s ) => [ s, `${ bordered.includes( s ) ? px( look[ `border-${ s }-width` ] ) : 0 }px` ] ) ) } ],
			[ `${ prefix }BorderStyle`, look[ `border-${ bordered[ 0 ] }-style` ] ],
			[ `${ prefix }BorderColour`, colourValue( look[ `border-${ bordered[ 0 ] }-color` ], snapshot ) ],
		] : [] ),
		...( shadow ? [
			[ `${ prefix }Shadow`, `${ shadow.inset ? 'inset ' : '' }${ shadow.x }px ${ shadow.y }px ${ shadow.blur }px ${ shadow.spread }px` ],
			[ `${ prefix }ShadowColour`, colourValue( shadow.colour, snapshot ) ],
		] : [] ),
	];
}

// The icon box's corners, where the draft draws a box that is not a circle (the block's own shape).
function iconCorners( look ) {
	const drawn = ! [ undefined, ...CLEAR ].includes( look[ 'background-color' ] ) || Object.keys( look ).some( ( k ) => /^border-\w+-width$/.test( k ) && px( look[ k ] ) );
	const radii = Object.values( CORNERS ).map( ( c ) => look[ `border-${ c }-radius` ] );
	const circle = radii.every( ( r ) => ( /%$/.test( r ) ? parseFloat( r ) >= 50 : px( r ) >= look.width / 2 ) );
	return ! drawn || circle ? [] : [ [ 'successIconBorderRadius', { desktop: box( look, ( c ) => `border-${ c }-radius`, Object.entries( CORNERS ) ) } ] ];
}

// The panel's own frame: its fill, border, corners, shadow and width cap, each only where the draft draws one.
function panelWrites( look, snapshot ) {
	const round = Object.entries( CORNERS ).some( ( [ , c ] ) => px( look[ `border-${ c }-radius` ] ) );
	const ground = look[ 'background-color' ];
	return [
		...( ground && ! [ 'rgba(0, 0, 0, 0)', 'transparent' ].includes( ground ) ? [ [ 'successBackground', colourValue( ground, snapshot ) ] ] : [] ),
		...frameWrites( 'success', look, snapshot ),
		...( round ? [ [ 'successBorderRadius', { desktop: box( look, ( c ) => `border-${ c }-radius`, Object.entries( CORNERS ) ) } ] ] : [] ),
		...( look[ 'max-width' ] && 'none' !== look[ 'max-width' ] ? [ [ 'successMaxWidth', look[ 'max-width' ] ] ] : [] ),
	];
}

// The space above one part of the view, at each width where it differs.
const spaceWrite = ( attr, views, partOf ) => {
	const value = tiered( views, ( v ) => ( 'number' === typeof partOf( v )?.look?.above ? `${ partOf( v ).look.above }px` : null ) );
	return value ? [ [ attr, value ] ] : [];
};

// The reset button's own type and height. Its type is the step buttons' setting, so a form with a Back button keeps that one's.
function resetTypeWrites( reset, views, hasBack ) {
	const l = reset.look;
	const line = tiered( views, ( v ) => ( v.reset && px( v.reset.look[ 'line-height' ] ) && px( v.reset.look[ 'font-size' ] ) ? Math.round( 1000 * px( v.reset.look[ 'line-height' ] ) / px( v.reset.look[ 'font-size' ] ) ) / 1000 : null ) );
	return [
		...( hasBack ? [] : [
			[ 'navButtonFontSize', tiered( views, ( v ) => ( v.reset ? px( v.reset.look[ 'font-size' ] ) : null ) ) ],
			[ 'navButtonFontWeight', l[ 'font-weight' ] ],
			[ 'navButtonTextDecoration', String( l[ 'text-decoration-line' ] || '' ).includes( 'underline' ) ? 'underline' : null ],
			...( line ? [ [ 'navButtonLineHeight', line ], [ 'navButtonLineHeightUnit', '' ] ] : [] ),
		] ),
		// The stylesheet holds buttons to 44px; a shorter draft button saves its own height.
		...( l.height && l.height < 44 ? [ [ 'successResetMinHeight', Math.round( l.height ) ] ] : [] ),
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

// The box of a message shown with the form in place: the box round it where the draft draws one, else the text's own.
const messageLook = ( v ) => v.panel?.look ?? ( v.paragraphs[ 0 ] || v.heading )?.look;

// The block of one row of word boxes (a grid of containers, each holding its texts), from the row at index `i` of each width.
function groupBlock( views, i, words, token, snapshot ) {
	const group = ( v ) => v.groups?.[ i ];
	const at = group( views.desktop );
	const of = ( fn ) => tiered( views, ( v ) => ( group( v ) ? fn( group( v ) ) : null ) );
	const set = ( entries ) => Object.fromEntries( entries.filter( ( [ , v ] ) => null !== v && undefined !== v && '' !== v ) );
	const text = ( c, t ) => {
		const read = ( fn ) => of( ( g ) => ( g.items[ c ]?.texts[ t ] ? fn( g.items[ c ].texts[ t ] ) : null ) );
		const { look } = at.items[ c ].texts[ t ];
		const line = read( ( p ) => ( px( p.look[ 'line-height' ] ) && px( p.look[ 'font-size' ] ) ? Math.round( 1000 * px( p.look[ 'line-height' ] ) / px( p.look[ 'font-size' ] ) ) / 1000 : null ) );
		return {
			name: 'sgs/text',
			attributes: set( [
				[ 'text', htmlText( sentText( at.items[ c ].texts[ t ], words, token ) ) ],
				[ 'textColour', colourValue( look.color, snapshot ) ],
				[ 'fontSize', read( ( p ) => px( p.look[ 'font-size' ] ) ) ],
				[ 'fontSizeUnit', 'px' ],
				[ 'fontWeight', look[ 'font-weight' ] ],
				[ 'fontFamily', ( snapshot && snapFontFamily( look[ 'font-family' ], snapshot ) ) || look[ 'font-family' ] ],
				...( line ? [ [ 'lineHeight', line ] ] : [] ),
				[ 'margin', read( ( p ) => ( { top: `${ p.above }px`, bottom: '0px' } ) ) ],
			] ),
			innerBlocks: [],
		};
	};
	const card = ( item, c ) => {
		const read = ( fn ) => of( ( g ) => ( g.items[ c ] ? fn( g.items[ c ].look ) : null ) );
		const ground = item.look[ 'background-color' ];
		const round = Object.values( CORNERS ).some( ( corner ) => px( item.look[ `border-${ corner }-radius` ] ) );
		return {
			name: 'sgs/container',
			attributes: set( [
				[ 'tagName', 'div' ],
				[ 'layout', 'stack' ],
				[ 'gap', { desktop: '0px' } ],
				[ 'backgroundColour', ground && ! CLEAR.includes( ground ) ? colourValue( ground, snapshot ) : null ],
				[ 'borderRadius', round ? read( ( l ) => box( l, ( x ) => `border-${ x }-radius`, Object.entries( CORNERS ) ) ) : null ],
				[ 'padding', read( ( l ) => box( l, ( s ) => `padding-${ s }`, sides ) ) ],
			] ),
			innerBlocks: item.texts.map( ( _, t ) => text( c, t ) ),
		};
	};
	return {
		name: 'sgs/container',
		attributes: set( [
			[ 'tagName', 'div' ],
			[ 'layout', 'grid' ],
			[ 'gridTemplateColumns', of( ( g ) => `repeat(${ g.columns }, minmax(0px, 1fr))` ) ],
			[ 'gap', of( ( g ) => `${ g.gap }px` ) ],
			[ 'margin', of( ( g ) => ( 'number' === typeof g.above ? { top: `${ g.above }px` } : null ) ) ],
			[ 'textAlign', [ 'left', 'start', 'right', 'end' ].includes( at.align ) ? { desktop: [ 'right', 'end' ].includes( at.align ) ? 'right' : 'left' } : null ],
		] ),
		innerBlocks: at.items.map( card ),
	};
}

// The Custom CSS that prints a mark the draft types as that character, at the draft's type, with the icon drawing hidden. The
// drawing stays written: it is what makes the block print the mark's box.
export function typedMarkCss( views, glyph ) {
	const content = [ ...glyph ].map( ( c ) => `\\${ c.codePointAt( 0 ).toString( 16 ) } ` ).join( '' );
	const type = ( v ) => [ 'font-family', 'font-size', 'font-weight' ].flatMap( ( p ) => ( v?.icon?.look?.[ p ] ? [ `${ p }: ${ v.icon.look[ p ] };` ] : [] ) ).join( ' ' );
	const rule = ( v, more = '' ) => `& .sgs-form__sent-icon::before { ${ more }${ type( v ) } }`;
	const base = type( views.desktop );
	return [
		'& .sgs-form__sent-icon > svg { display: none; }',
		rule( views.desktop, `content: "${ content }"; line-height: 1; ` ),
		...[ 'tablet', 'mobile' ].filter( ( t ) => views[ t ]?.icon && type( views[ t ] ) !== base ).map( ( t ) => mediaRule( TIER_RANGES[ t ], rule( views[ t ] ) ) ),
	].join( ' ' );
}

// The success settings of a form node from the sent view read for it: { writes, unmapped, notes, named }, with `blocks` where
// the view holds blocks of its own. tokenOf( name ) gives
// the token of a value the visitor gave, or null. hasBack: the form has a Previous button. has( block, attr ).
export function sentViewWrites( { block, attributes = {}, view, tokenOf, hasBack = false, snapshot = null, rawSnapshot = null, has } ) {
	const out = { writes: [], unmapped: [], notes: [] };
	const { views, words, replaces, hovers = {} } = view;
	const at = views.desktop;
	const lost = new Set();
	// A row holding one button as the form loads gets its space between items from the sent view, where the draft's row holds two;
	// a gap the form already holds stays.
	const gaps = Object.fromEntries( Object.entries( view.rowGaps || {} ).filter( ( [ , gap ] ) => gap ) );
	const actionsGap = Object.keys( attributes.actionsGap || {} ).length ? null : tiered( gaps, ( gap ) => `${ gap }px` );
	const token = ( name ) => tokenOf( name ) ?? ( lost.add( name ), null );
	const heading = sentText( at.heading, words, token );
	const message = at.paragraphs.map( ( p ) => sentText( p, words, token ) ).filter( Boolean );
	const want = [];
	if ( ! replaces ) {
		const lines = [ heading, ...message ].filter( Boolean );
		lines.length && want.push( [ 'successMessage', lines.map( htmlText ).join( '<br>' ) ] );
		const boxed = lines.length ? messageLook( at ) : null;
		if ( boxed ) {
			const ground = boxed[ 'background-color' ];
			const filled = ground && ! CLEAR.includes( ground );
			want.push( ...typeWrites( 'successText', views, ( v ) => v.paragraphs[ 0 ] || v.heading, snapshot, { tag: 'div', rawSnapshot } ),
				[ 'successBackground', filled ? colourValue( ground, snapshot ) : 'transparent' ],
				[ 'successPadding', tiered( views, ( v ) => ( messageLook( v ) ? box( messageLook( v ), ( s ) => `padding-${ s }`, sides ) : null ) ) ],
				...( filled || Object.values( CORNERS ).some( ( c ) => px( boxed[ `border-${ c }-radius` ] ) ) ? [ [ 'successBorderRadius', { desktop: box( boxed, ( c ) => `border-${ c }-radius`, Object.entries( CORNERS ) ) } ] ] : [] ),
				...frameWrites( 'success', boxed, snapshot ),
				...( at.beside ? [ [ 'successMessagePlace', 'beside' ] ] : [] ) );
		}
	} else {
		want.push( [ 'successDisplay', 'replace' ], [ 'successHeading', htmlText( heading ) ], [ 'successMessage', message.map( htmlText ).join( '<br>' ) ] );
		heading && want.push( ...typeWrites( 'successHeading', views, ( v ) => v.heading, snapshot, { tag: 'h3', rawSnapshot } ) );
		message.length && want.push( ...typeWrites( 'successText', views, ( v ) => v.paragraphs[ 0 ], snapshot, { tag: 'div', rawSnapshot } ) );
		if ( at.icon ) {
			const { slug, svg, reason } = at.icon.glyph ? { slug: GLYPHS[ at.icon.glyph ] } : navIconOf( at.icon.markup );
			if ( reason ) {
				out.unmapped.push( { property: 'sent icon', value: String( at.icon.markup ).slice( 0, 60 ), slot: '', reason: `${ block }'s sent icon is not written: ${ reason }` } );
			} else {
				const background = colourValue( at.icon.look[ 'background-color' ], snapshot );
				want.push( slug ? [ 'successIcon', slug ] : [ 'successIconSvg', svg ], [ 'successIconSize', tiered( views, ( v ) => ( v.icon ? Math.round( v.icon.look.width ) : null ) ) ], [ 'successIconColour', colourValue( at.icon.colour, snapshot ) ], [ 'successIconBackground', background ] );
				at.icon.glyph && has( block, 'sgsCustomCss' ) && ( out.css = typedMarkCss( views, at.icon.glyph ) );
				want.push( ...frameWrites( 'successIcon', at.icon.look, snapshot ), ...iconCorners( at.icon.look ), ...( at.icon.look.turn ? [ [ 'successIconRotate', at.icon.look.turn ] ] : [] ) );
			}
		}
		at.panel && want.push( [ 'successPadding', tiered( views, ( v ) => ( v.panel ? box( v.panel.look, ( s ) => `padding-${ s }`, sides ) : null ) ) ], ...panelWrites( at.panel.look, snapshot ) );
		heading && want.push( ...spaceWrite( 'successHeadingMarginTop', views, ( v ) => v.heading ) );
		if ( message.length ) {
			const cap = at.paragraphs[ 0 ].look[ 'max-width' ];
			want.push( ...spaceWrite( 'successTextMarginTop', views, ( v ) => v.paragraphs[ 0 ] ) );
			cap && want.push( [ 'successTextMaxWidth', cap ] );
		}
		const reset = sentText( at.reset, words, token );
		if ( reset ) {
			want.push( [ 'successResetLabel', reset ] );
			hasBack ? out.notes.push( 'the reset button wears the look of the form\'s Previous button, which the draft\'s Back button gives' ) : want.push( ...resetWrites( at.reset, hovers[ at.reset.n ], snapshot ) );
			want.push( ...spaceWrite( 'successResetMarginTop', views, ( v ) => v.reset ), ...resetTypeWrites( at.reset, views, hasBack ) );
		}
		if ( at.groups?.length ) {
			out.blocks = [ { name: 'sgs/form-sent', attributes: {}, innerBlocks: at.groups.map( ( _, i ) => groupBlock( views, i, words, token, snapshot ) ) } ];
		}
	}
	view.hidesBeside && want.push( [ 'successHidesBeside', true ] );
	actionsGap && want.push( [ 'actionsGap', actionsGap ] );
	const unbuilt = ( property, value, reason ) => out.unmapped.push( { property, value, slot: '', reason } );
	( at.rest || [] ).forEach( ( text ) => unbuilt( 'sent view words', text.slice( 0, 80 ), `${ block }'s sent view holds a heading, one message and one button, so these words are not built` ) );
	lost.forEach( ( name ) => unbuilt( 'sent view value', name, `no field or reference gives the value {{ ${ name } }}, so the sentence quoting it is left out` ) );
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
