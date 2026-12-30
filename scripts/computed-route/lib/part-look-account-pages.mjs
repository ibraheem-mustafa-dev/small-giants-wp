// The account's signed-in words, switches and places that no single part's look decides, from the draft's signed-in read
// (lib/part-look-signed-in.mjs): the page header inside the account area, the menu's width and lines per device, the orders list's date
// format, item count and icon, the status badge colours, the order page's parts and wording, the address cards' words, and the details
// form's labels and password group. Each part is found by structure (data/part-locators.json `accountIn`); this module only reads the
// located parts' words, boxes and styles. A value the draft states and the block holds no setting for is a gap row, never a guess.
// Pure: reads in, { writes, gaps, settings } out, in lib/part-look-modes.mjs::evaluateModes' shape.
import fs from 'node:fs';
import { partLayouts } from './fill-part-layout.mjs';
import { isLine, placeOf } from './part-look-modes.mjs';
import { WIDTHS } from './fill-part-look.mjs';
import { parseColour, snapColour } from './normalise.mjs';
import { formErrorModes } from './part-look-form-errors.mjs';

// The arrangement rule that writes the order page's head as a row (data/part-layouts.json `row`).
const HEAD_ROW = JSON.parse( fs.readFileSync( new URL( '../data/part-layouts.json', import.meta.url ), 'utf8' ) ).blocks?.[ 'sgs/account' ]?.filter( ( l ) => 'orderHeadRow' === l.row ) ?? [];

const TIER = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
const SIDES = [ 'top', 'right', 'bottom', 'left' ];
const MONTHS = 'January|February|March|April|May|June|July|August|September|October|November|December';
const SHORT = MONTHS.split( '|' ).map( ( m ) => m.slice( 0, 3 ) ).join( '|' );
const DAYS = 'Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday';
const SHORT_DAYS = 'Mon|Tue|Wed|Thu|Fri|Sat|Sun';
// A written date, longest names first: an optional weekday, the day, the month and an optional year ("Sat 5 Dec", "2 October 2026").
const DATE = new RegExp( `(?:\\b(${ DAYS }|${ SHORT_DAYS })(,?) )?\\b(\\d{1,2})(st|nd|rd|th)? (${ MONTHS }|${ SHORT })\\b(?:(,?) (\\d{4}))?` );

const MONTH_YEAR = new RegExp( `\\b(${ MONTHS }|${ SHORT })\\b(,?) \\d{4}\\b` );

const text = ( i ) => String( i?.text ?? '' ).replace( /\s+/g, ' ' ).trim();
const num = ( v ) => {
	const n = parseFloat( v );
	return Number.isFinite( n ) ? n : null;
};
const px = ( n ) => `${ Math.round( n * 10 ) / 10 }px`;
const inside = ( outer, el ) => String( el.key ).startsWith( `${ outer.key }>` );

// The date every line holds, as the PHP date format that prints it: { format, date, lead, rest, all } (`lead` and `rest` the words before
// and after it), or null where a line holds none or the lines differ in form.
export function dateFormatOf( lines ) {
	const hits = ( lines || [] ).map( ( l ) => ( { l, m: DATE.exec( l ) } ) );
	if ( ! hits.length || hits.some( ( h ) => ! h.m ) ) {
		return monthYearFormatOf( lines );
	}
	const day = hits.some( ( h ) => /^0/.test( h.m[ 3 ] ) ) ? 'd' : 'j';
	const all = hits.map( ( { l, m } ) => {
		const [ date, weekday, dayComma, , suffix, month, yearComma, year ] = m;
		const format = `${ weekday ? `${ weekday.length > 3 ? 'l' : 'D' }${ dayComma || '' } ` : '' }${ day }${ suffix ? 'S' : '' } ${ month.length > 3 ? 'F' : 'M' }${ year ? `${ yearComma || '' } Y` : '' }`;
		return { format, date, month, lead: l.slice( 0, m.index ).trim(), rest: l.slice( m.index + date.length ).trim() };
	} );
	return oneFormatOf( all );
}

// The one format a list of read dates shares, or null.
function oneFormatOf( all ) {
	// "May" reads as a short and a full name alike, so the format is the one another month of the same list states.
	const main = all.find( ( a ) => 'May' !== a.month ) || all[ 0 ];
	return all.every( ( a ) => a.lead === main.lead && ( a.format === main.format || 'May' === a.month ) ) ? { ...main, all } : null;
}

// The same for lines that date by month and year alone ("Feb 2026").
function monthYearFormatOf( lines ) {
	const all = ( lines || [] ).map( ( l ) => ( { l, m: MONTH_YEAR.exec( l ) } ) ).map( ( { l, m } ) => m && ( { format: `${ m[ 1 ].length > 3 ? 'F' : 'M' }${ m[ 2 ] } Y`, date: m[ 0 ], month: m[ 1 ], lead: l.slice( 0, m.index ).trim(), rest: l.slice( m.index + m[ 0 ].length ).trim() } ) );
	return all.length && all.every( Boolean ) ? oneFormatOf( all ) : null;
}

// Words kept as they are inside a PHP date format: each letter behind a backslash.
export const literal = ( words ) => String( words ).replace( /[A-Za-z\\]/g, ( c ) => `\\${ c }` );

// `reads` are the signed-in reads, `rows` the block's database rows, `tabs` the menu tabs per width, `stringKeys` the wording keys the block
// supports, `snapshot` the site's design tokens, `statusTable` the draft's own status table in its progress order ([ { label, colour } ],
// lib/part-look-account-views.mjs::statusTableOf), `icons` a map of glyph to icon name, `linkOf` what a draft link's address is on the site, or null
// (lib/draft-link.mjs), `errors` what the account's forms say sent empty (lib/part-look-form-errors.mjs).
export function accountPageModes( { block = 'sgs/account', reads = {}, rows = [], tabs = {}, stringKeys = [], snapshot = null, statusTable = [], icons = {}, linkOf = null, errors = [] } ) {
	const out = { writes: [], gaps: [], settings: {} };
	const known = new Set( rows.map( ( r ) => r.attr_name ) );
	const at = ( part, w = 1440 ) => reads[ part ]?.[ w ] || [];
	const first = ( part, w = 1440 ) => at( part, w )[ 0 ] ?? null;
	const gap = ( setting, what, evidence = null ) => out.gaps.push( { block, setting, what, evidence } );
	const write = ( setting, value, evidence ) => {
		const key = /^strings\.(.+)$/.exec( setting )?.[ 1 ];
		if ( key ? ! ( known.has( 'strings' ) && stringKeys.includes( key ) ) : ! known.has( setting ) ) {
			gap( setting, 'the framework database holds no such setting for this block (or the wording class no such key)', evidence );
			return;
		}
		out.writes.push( { attr: setting, value, part: null, property: '(content)', mode: true, evidence, draft: { 1440: value } } );
		out.settings[ setting ] = { code: 'written' };
	};
	const colour = ( v ) => {
		const c = parseColour( String( v ?? '' ) );
		return c && c.a > 0 ? ( snapshot ? snapColour( String( v ), snapshot )?.value ?? null : String( v ) ) : null;
	};
	const say = ( setting, part, words = text( first( part ) ) ) => words && write( setting, words, `the draft's ${ part } says ${ JSON.stringify( words ) }` );
	const style = ( el, p ) => num( el?.styles?.[ p ] ) ?? 0;
	const steps = at( 'orderStepLabel' ).map( text );
	const dates = dateFormatOf( at( 'order-date' ).map( text ) );
	// The stage of WooCommerce's four (placed, processing, dispatched, delivered) a drawn step stands for: the first, the last, the one before the
	// last and, with four, the second. Any other is null.
	const stageOf = ( i ) => ( 0 === i ? 0 : i === steps.length - 1 ? 3 : i === steps.length - 2 ? 2 : 4 === steps.length ? 1 : null );

	header();
	menu();
	ordersList();
	statusColours();
	emptyLists();
	orderPage();
	addresses();
	details();
	formErrorModes( { forms: errors, write, gap } );
	return out;

	// The header: the customer's own details, read from the fields the draft fills with them, are put back as the setting's tokens.
	function header() {
		const tokens = [ [ 'email', first( 'detailsEmail' )?.value ], [ 'first_name', first( 'detailsGiven' )?.value ] ];
		for ( const [ setting, part ] of [ [ 'headerAccountEyebrow', 'header-eyebrow' ], [ 'headerAccountTitle', 'header-title' ], [ 'headerAccountMeta', 'headerMeta' ] ] ) {
			say( setting, part, tokens.reduce( ( t, [ token, v ] ) => ( v ? t.split( v ).join( `{${ token }}` ) : t ), text( first( part ) ) ) );
		}
		const line = style( first( 'headerRule' ), 'border-bottom-width' );
		line > 0 && write( 'headerAccountRule', true, `the draft's account header ends in a ${ px( line ) } line` );
	}

	// The menu: its width beside the content, its lines down the side and along a row, the space under the row and the current tab's line.
	function menu() {
		const sideAt = Object.fromEntries( WIDTHS.map( ( w ) => {
			const list = tabs[ w ] || [];
			return [ w, list.length > 1 ? list.some( ( t ) => Math.abs( t.top - list[ 0 ].top ) > 2 ) : null ];
		} ) );
		const tiersOf = ( side, read ) => {
			const tiers = {};
			let above = null;
			for ( const w of [ 1440, 768, 375 ] ) {
				const v = side === sideAt[ w ] && first( 'menuNav', w ) ? read( w ) : null;
				if ( null !== v && JSON.stringify( v ) !== above ) {
					tiers[ TIER[ w ] ] = v;
					above = JSON.stringify( v );
				}
			}
			return Object.keys( tiers ).length ? tiers : null;
		};
		const lines = ( w ) => Object.fromEntries( SIDES.map( ( s ) => [ s, px( style( first( 'menuNav', w ), `border-${ s }-width` ) ) ] ) );
		const put = ( setting, value, evidence ) => value && write( setting, value, evidence );
		put( 'navWidth', tiersOf( true, ( w ) => px( first( 'menuNav', w ).box.w ) ), 'the width the draft draws its menu at beside the content' );
		put( 'menuSidebarBorderWidth', tiersOf( true, lines ), 'the lines the draft draws round its menu where it runs down the side' );
		put( 'menuTabRowBorderWidth', tiersOf( false, lines ), 'the lines the draft draws round its menu where it is a row of tabs' );
		put( 'menuTabRowMarginBottom', tiersOf( false, ( w ) => {
			const nav = first( 'menuNav', w ).box;
			const next = first( 'heading', w )?.box;
			return next && next.y >= nav.y + nav.h ? px( Math.round( next.y - nav.y - nav.h ) ) : null;
		} ), 'the space the draft leaves between its row of tabs and the view\'s heading' );
		put( 'gap', tiersOf( true, ( w ) => {
			const nav = first( 'menuNav', w ).box;
			const room = first( 'accountContent', w )?.box;
			return room && room.x >= nav.x + nav.w ? px( Math.round( room.x - nav.x - nav.w ) ) : null;
		} ), 'the space the draft leaves between its menu and the view beside it' );
		const mark = String( first( 'menuActive' )?.styles?.[ 'box-shadow' ] ?? '' );
		if ( isLine( mark ) ) {
			const offset = ( mark.replace( /rgba?\([^)]*\)/g, '' ).match( /-?[\d.]+px/g ) || [] ).map( parseFloat ).find( ( n ) => 0 !== n );
			write( 'menuActiveIndicatorWidth', { desktop: px( Math.abs( offset ) ) }, `the draft's current tab is marked by a line (${ mark })` );
			put( 'menuActiveIndicatorColour', colour( /rgba?\([^)]*\)|#[0-9a-f]{3,8}/i.exec( mark )?.[ 0 ] ), `the draft's current tab is marked by a line (${ mark })` );
		} else if ( first( 'menuActive' ) ) {
			write( 'menuActiveIndicatorWidth', { desktop: '0px' }, 'the draft marks its current tab by its own look, with no line beside it' );
		}
		// What the menu says after its last tab is its way out.
		const last = text( at( 'menuItem' ).at( -1 ) );
		const said = text( first( 'menuNav' ) );
		const end = last ? said.lastIndexOf( last ) : -1;
		const out = end >= 0 ? said.slice( end + last.length ).trim() : '';
		/^\p{L}[\p{L} ]{2,24}$/u.test( out ) && write( 'strings.signOut', out, `the draft's menu ends ${ JSON.stringify( out ) }` );
		( tabs[ 1440 ] || [] ).some( ( t ) => t.texts?.heading ) && write( 'tabHeadings', true, 'the draft heads each account view' );
	}

	function ordersList() {
		const said = at( 'order-date' ).map( text );
		if ( said.length ) {
			// Words before the date ("Placed Sat 5 Dec") have no setting of their own, so the date format carries them.
			dates ? write( 'ordersDateFormat', `${ dates.lead ? `${ literal( dates.lead ) } ` : '' }${ dates.format }`, `the draft's orders are dated ${ JSON.stringify( said ) }` ) : gap( 'ordersDateFormat', 'the orders\' dates do not all read in one form', JSON.stringify( said ) );
		}
		const counts = ( dates?.all || [] ).map( ( d ) => /^(\D*?)(\d+)( \p{L}+)$/u.exec( d.rest ) );
		if ( counts.length && counts.every( ( c ) => c && c[ 1 ] === counts[ 0 ]?.[ 1 ] ) ) {
			const many = counts.find( ( c ) => 1 !== Number( c[ 2 ] ) ) || counts[ 0 ];
			const word = ( c ) => `${ c[ 1 ] }{count}${ c[ 3 ] }`;
			const single = counts.find( ( c ) => 1 === Number( c[ 2 ] ) && c[ 3 ] !== many[ 3 ] );
			const evidence = `the draft counts each order's items after its date: ${ JSON.stringify( dates.all.map( ( d ) => d.rest ) ) }`;
			write( 'ordersRowItemCount', true, evidence );
			write( 'ordersRowItemCountMany', word( many ), evidence );
			write( 'ordersRowItemCountOne', single ? word( single ) : word( many ).replace( /s$/, '' ), single ? evidence : `${ evidence }; one item takes the word without its plural s` );
		}
		first( 'order-summary' ) && write( 'ordersSummary', true, `the draft names what was bought in each row (${ JSON.stringify( text( first( 'order-summary' ) ) ) })` );
		const ground = colour( first( 'ordersListGround' )?.styles?.[ 'background-color' ] );
		ground && write( 'ordersRowBorderColour', ground, 'the draft\'s order rows are joined, parted by the ground of their list' );
		const view = text( first( 'order-view' ) );
		const glyph = icons[ /[^\p{L}\p{N}\s]$/u.exec( view )?.[ 0 ] ];
		glyph && write( 'ordersRowViewIcon', glyph, `the draft's order-view ends ${ JSON.stringify( view.slice( -1 ) ) }` );
		const totals = at( 'order-total' ).map( text ).filter( Boolean );
		if ( totals.length && totals.every( ( t ) => ! /[.,]\d{2}\D*$/.test( t ) ) ) {
			write( 'ordersTrimZeros', true, `the draft writes whole amounts without pence: ${ JSON.stringify( totals ) }` );
		}
	}

	// The status badge: the colours of a status the draft draws apart. The draft's own table names each status's colour; without one, a badge
	// whose words are the last step's is a finished order and one whose words are an earlier step's is an order in progress.
	function statusColours() {
		if ( statusTable.length ) {
			[ 'Processing', 'Completed' ].forEach( ( s, i ) => {
				const fill = colour( statusTable[ i ]?.colour );
				fill && write( `ordersPill${ s }Background`, fill, `the draft's status table paints ${ JSON.stringify( statusTable[ i ].label ) } ${ statusTable[ i ].colour }` );
			} );
			return;
		}
		const pills = at( 'ordersPill' );
		const look = ( i ) => [ colour( i.styles?.[ 'background-color' ] ), colour( i.styles?.color ) ];
		if ( pills.length < 2 || pills.every( ( p ) => String( look( p ) ) === String( look( pills[ 0 ] ) ) ) ) {
			return;
		}
		const names = steps.map( ( s ) => s.toLowerCase() );
		const open = pills.find( ( p ) => names.slice( 0, -1 ).includes( text( p ).toLowerCase() ) );
		const done = pills.find( ( p ) => names.length && names.at( -1 ) === text( p ).toLowerCase() );
		if ( ! open || ! done ) {
			gap( 'ordersPillBackground', 'the draft paints its status badges differently and its steps do not say which is an order in progress and which a finished one', JSON.stringify( pills.map( text ) ) );
			return;
		}
		for ( const [ pill, prefix, what ] of [ [ open, 'ordersPill', 'an order in progress' ], [ done, 'ordersPillCompleted', 'a finished order' ] ] ) {
			const [ fill, ink ] = look( pill );
			const evidence = `the draft's badge ${ JSON.stringify( text( pill ) ) } is ${ what } (its place in the steps)`;
			fill && write( `${ prefix }Background`, fill, evidence );
			ink && write( `${ prefix }Text`, ink, evidence );
		}
		// An order in progress takes the badge's words only where they name the stage WooCommerce calls processing: a step between stages is true
		// of some orders and not of others.
		const atStage = 1 === stageOf( names.indexOf( text( open ).toLowerCase() ) );
		write( 'orderStatusLabels', { ...( atStage ? { processing: text( open ) } : {} ), completed: text( done ) }, `the draft's badge on a finished order says ${ JSON.stringify( text( done ) ) }` );
		atStage || gap( 'orderStatusLabels', 'the badge of an order in progress names a step between WooCommerce\'s stages, so the processing status keeps its own word', text( open ) );
	}

	// What the orders tab and the saved list say while they are empty (the tab's `empty` words: heading, line, button). One look covers both
	// cards, and the block draws it only with its orders card on.
	function emptyLists() {
		const wide = tabs[ 1440 ] || [];
		const orders = wide.find( ( t ) => t.empty && ( t.parts || [] ).includes( 'ordersRows' ) );
		const saved = wide.find( ( t ) => t.empty && t.list );
		for ( const [ tab, prefix ] of [ [ orders, 'ordersEmpty' ], [ saved, 'wishlistEmpty' ] ] ) {
			if ( ! tab ) {
				continue;
			}
			const evidence = `the draft's ${ JSON.stringify( tab.label ) } view says ${ JSON.stringify( tab.empty ) } while it is empty`;
			'ordersEmpty' === prefix && write( 'ordersEmptyState', true, evidence );
			[ 'Heading', 'Text', 'ButtonLabel' ].forEach( ( end, i ) => tab.empty[ i ] && write( `${ prefix }${ end }`, tab.empty[ i ], evidence ) );
		}
		// A saved view that draws each product with the draft's own card component takes the site's own product card.
		if ( saved ) {
			write( 'wishlistLayout', 'product-cards', `the draft's ${ JSON.stringify( saved.label ) } view draws each saved product with its own card component` );
			saved.hint && write( 'strings.savedItemsHint', saved.hint, `the draft's ${ JSON.stringify( saved.label ) } view says ${ JSON.stringify( saved.hint ) } under its list` );
		}
		const count = /^\d+( \p{L}+)$/u.exec( text( first( 'savedCount' ) ) );
		if ( count ) {
			const one = 1 === parseInt( text( first( 'savedCount' ) ), 10 );
			one || write( 'wishlistCountText', `{count}${ count[ 1 ] }`, `the draft's saved list counts ${ JSON.stringify( text( first( 'savedCount' ) ) ) } beside its heading` );
			write( 'wishlistCountOneText', `{count}${ one ? count[ 1 ] : count[ 1 ].replace( /s$/, '' ) }`, `the draft's saved list counts ${ JSON.stringify( text( first( 'savedCount' ) ) ) } beside its heading; one item takes the word without its plural s` );
		}
	}

	function orderPage() {
		const placed = first( 'orderDetailPlacedLine' );
		if ( placed ) {
			const line = text( placed );
			const whole = dateFormatOf( [ line ] );
			if ( whole ) {
				const lead = dates?.lead && whole.lead.endsWith( dates.lead ) ? whole.lead.slice( 0, -dates.lead.length ).trim() : whole.lead;
				// What follows the date after a divider is the order's delivery method, the one other live value the line holds.
				const tail = /^([·•|,–-]\s*)(\p{L}.*)$/u.exec( whole.rest );
				write( 'orderDetailPlacedText', `${ lead ? `${ lead } ` : '' }{date}${ tail ? ` ${ tail[ 1 ] }{method}` : '' }`, `the draft's od-placed says ${ JSON.stringify( line ) }` );
			} else {
				gap( 'orderDetailPlacedText', 'the line under the order page title holds no date the route reads', line );
			}
			const title = first( 'od-title' )?.box;
			if ( title && placed.box && 'below' === placeOf( title, placed.box ) ) {
				// Where the head is written as a wrapping row (lib/fill-part-layout.mjs, `row`), the row's own gap already stands between the two.
				const head = first( 'orderHeadRow' )?.styles;
				const wraps = /flex/.test( head?.display ?? '' ) && /^row/.test( head[ 'flex-direction' ] ?? '' ) && 'wrap' === head[ 'flex-wrap' ];
				const written = wraps && partLayouts( { layouts: HEAD_ROW, reads } ).rules.length > 0;
				const gapped = written ? num( head[ 'row-gap' ] ) ?? 0 : 0;
				write( 'orderDetailTitleMarginBottom', { desktop: px( Math.max( 0, Math.round( placed.box.y - title.y - title.h - gapped ) ) ) }, 'the space the draft leaves between the order page title and the line under it' );
			}
		}
		if ( steps.length ) {
			write( 'orderDetailProgress', true, `the draft draws ${ steps.length } steps: ${ JSON.stringify( steps ) }` );
			const posted = steps.findIndex( ( s, i ) => 2 === stageOf( i ) && s.toLowerCase() === statusTable[ 1 ]?.label.toLowerCase() );
			stepWords( posted >= 0 );
			posted >= 0 && write( 'orderCompletedStep', 'dispatched', `the draft's completed status and its step ${ posted + 1 } of ${ steps.length } both say ${ JSON.stringify( steps[ posted ] ) }` );
		}
		if ( first( 'orderItem' ) ) {
			write( 'orderDetailItems', true, 'the draft lists the order\'s items with their pictures' );
			say( 'orderDetailItemsHeading', 'orderItemsHeading' );
			const names = at( 'orderItemName' ).map( text );
			names.length && names.every( ( n ) => /^\d+\s*[×x]\s/.test( n ) ) && write( 'orderDetailItemQtyFirst', true, `the draft puts the quantity before the name (${ JSON.stringify( names[ 0 ] ) })` );
		}
		if ( first( 'orderAddressTitle' ) ) {
			write( 'orderDetailBoxes', true, `the draft draws the order's details in boxes (${ JSON.stringify( at( 'orderDetailBoxTitle' ).map( text ) ) })` );
			say( 'orderDetailAddressTitle', 'orderAddressTitle' );
			say( 'orderDetailPaymentTitle', 'orderPaymentTitle' );
			say( 'orderDetailTotalTitle', 'orderDetailLastBoxTitle' );
		}
		say( 'orderDetailTotalLabel', 'orderTotalLabel' );
		feeRows();
		if ( first( 'orderAgain' ) ) {
			write( 'orderDetailOrderAgain', true, 'the draft draws the order\'s own button under its total' );
			say( 'orderDetailOrderAgainLabel', 'orderAgain' );
			first( 'orderAgain' ).always && write( 'orderDetailOrderAgainWhen', 'paid', 'the draft draws the button on every order, one still being made included, where WooCommerce offers it on completed orders only' );
		}
		if ( first( 'giftNoteCard' ) ) {
			write( 'giftNote', true, 'the draft draws the note of an order placed as a gift on the order page' );
			say( 'giftNoteHeading', 'giftNoteTitle' );
		}
		const help = text( first( 'orderHelpLink' ) );
		if ( help ) {
			// Every word is the link's own, a question it opens with included: the lead-in setting is for words the draft draws outside the link.
			write( 'orderDetailHelpLabel', help, `the draft's orderHelpLink says ${ JSON.stringify( help ) }` );
			const href = first( 'orderHelpLink' ).href ?? '';
			const to = linkOf?.( href ) ?? null;
			to ? write( 'orderDetailHelpUrl', to, `the draft's orderHelpLink opens ${ href }` ) : gap( 'orderDetailHelpUrl', 'the help link goes to no page of the site, so the live page does not print it', href || null );
		}
		chat();
	}

	// The panel that opens a chat: its number is the one its own link opens.
	function chat() {
		const panel = first( 'orderChatLink' );
		if ( ! panel ) {
			return;
		}
		const number = /(?:wa\.me\/|whatsapp\.com\/send\?phone=)\+?(\d{6,15})/.exec( panel.href ?? '' )?.[ 1 ];
		if ( ! number ) {
			gap( 'orderDetailWhatsApp', 'the boxed link after the total opens no WhatsApp number', panel.href ?? null );
			return;
		}
		const sub = text( first( 'orderChatSub' ) );
		const all = text( first( 'orderDetailChatText' ) );
		const own = at( 'order-number' ).map( text ).find( ( n ) => n && sub.includes( n ) );
		write( 'orderDetailWhatsApp', true, `the draft's chat panel opens ${ panel.href }` );
		write( 'orderDetailWhatsAppNumber', number, `the draft's chat panel opens ${ panel.href }` );
		write( 'orderDetailWhatsAppTitle', ( sub && all.endsWith( sub ) ? all.slice( 0, -sub.length ) : all ).trim(), `the draft's chat panel says ${ JSON.stringify( all ) }` );
		sub && write( 'orderDetailWhatsAppText', own ? sub.replace( own, '{order}' ) : sub, `the draft's chat panel says ${ JSON.stringify( all ) }` );
	}

	// Each step's words go to WooCommerce's four stages: the first is the order placed, the last the order delivered, the one before it the order
	// posted, and with four the second is the order being prepared. More steps than stages leave the ones between as a gap.
	// Where a finished order stands on the posted step, no order reaches the step after it: that step is saved empty, which leaves it off the page.
	function stepWords( endsPosted ) {
		const KEYS = [ 'orderStepPlaced', 'orderStepProcessing', 'orderStepDispatched', 'orderStepDelivered' ];
		if ( steps.length < 3 ) {
			gap( 'orderStepPlaced', 'the draft draws fewer steps than an order passes through, so which stage each names is not shown', JSON.stringify( steps ) );
			return;
		}
		at( 'orderStep' ).forEach( ( step, i ) => {
			if ( null === stageOf( i ) || ! steps[ i ] ) {
				return;
			}
			const key = KEYS[ stageOf( i ) ];
			if ( endsPosted && 3 === stageOf( i ) ) {
				write( key, '', `a finished order stands on ${ JSON.stringify( steps[ i - 1 ] ) }, so no order reaches ${ JSON.stringify( steps[ i ] ) }` );
				return;
			}
			write( key, steps[ i ], `the draft's step ${ i + 1 } of ${ steps.length } says ${ JSON.stringify( steps[ i ] ) }` );
			const note = text( at( 'orderStepNote' ).find( ( n ) => inside( step, n ) ) );
			const date = DATE.exec( note );
			if ( note && 0 === i && date?.[ 0 ] === note ) {
				write( `${ key }Note`, '{date}', `the draft dates the first step (${ JSON.stringify( note ) })` );
			} else if ( note && ! date ) {
				write( `${ key }Note`, note, `the draft's step ${ i + 1 } adds ${ JSON.stringify( note ) }` );
			} else if ( note ) {
				gap( `${ key }Note`, 'the line holds a date of its own (not the day the order was placed), which the block has no value for', note );
			}
		} );
		const left = steps.filter( ( s, i ) => null === stageOf( i ) );
		left.length && gap( 'orderStepProcessing', 'the draft draws more steps than WooCommerce has order stages, so the ones between are not shown', JSON.stringify( left ) );
	}

	// The rows above the total: the last is delivery, the first of several the subtotal. A lone row holding an amount could be either.
	function feeRows() {
		const cells = at( 'orderFeeRow' ).map( ( r ) => ( { label: text( at( 'orderFeeLabel' ).find( ( i ) => inside( r, i ) ) ), value: text( at( 'orderFeeValue' ).find( ( i ) => inside( r, i ) ) ) } ) );
		const last = cells.at( -1 );
		if ( ! last?.label ) {
			return;
		}
		const free = last.value && ! /\d/.test( last.value ) ? last.value : null;
		if ( 1 === cells.length && ! free ) {
			gap( 'orderDetailShippingLabel', 'one row above the total holds an amount, which may be the subtotal or the delivery', last.label );
			return;
		}
		write( 'orderDetailShippingLabel', last.label, `the draft's row above the total says ${ JSON.stringify( last.label ) }` );
		free && write( 'orderDetailShippingFreeText', free, `the draft's delivery row says ${ JSON.stringify( free ) } where nothing is charged` );
		cells.length > 1 && cells[ 0 ].label && write( 'orderDetailSubtotalLabel', cells[ 0 ].label, `the draft's first row above the total says ${ JSON.stringify( cells[ 0 ].label ) }` );
	}

	// The address cards' words. WooCommerce has two: where the order goes, then who pays.
	function addresses() {
		const cards = at( 'addressCard' );
		const held = ( part, card ) => at( part ).filter( ( i ) => inside( card, i ) );
		const links = cards.map( ( c ) => text( held( 'addressEditLink', c )[ 0 ] ) );
		links[ 0 ] && write( 'addressEditLabel', links[ 0 ], `the draft's first address card says ${ JSON.stringify( links[ 0 ] ) }` );
		const other = links.findIndex( ( l ) => l && l !== links[ 0 ] );
		// A draft that starts a new address with a control of its own (a card with a plus) says there what the card of an unsaved address does.
		const add = text( at( 'addressAdd' )[ 0 ] )?.replace( /^[^\p{L}\p{N}]+/u, '' );
		other < 0 && add && write( 'addressAddLabel', add, `the draft's control that starts a new address says ${ JSON.stringify( add ) }` );
		if ( other > 0 ) {
			const same = held( 'addressText', cards[ other ] ).map( text );
			write( 'addressAddLabel', links[ other ], `the draft's address card with no address of its own says ${ JSON.stringify( links[ other ] ) }` );
			1 === same.length && write( 'addressSameText', same[ 0 ], `the draft's address card with no address of its own says ${ JSON.stringify( same[ 0 ] ) }` );
		}
		// A title sharing a row with its Edit link names the card's address; a card headed by the customer's name states no title.
		const titles = cards.map( ( c ) => ( held( 'addressTitleRow', c ).length ? text( held( 'addressTitle', c )[ 0 ] ) : '' ) );
		titles[ 0 ] && write( 'strings.shippingAddress', titles[ 0 ], `the draft's first address card is titled ${ JSON.stringify( titles[ 0 ] ) }` );
		titles[ 1 ] && write( 'strings.billingAddress', titles[ 1 ], `the draft's second address card is titled ${ JSON.stringify( titles[ 1 ] ) }` );
		say( 'addressHelperText', 'addressHelper' );
		addressForm();
	}

	// The address form, read with a card's form open: the words of its fields and buttons, the fields that share a row, and the fields
	// WooCommerce offers that the draft does not draw (the country is never one: the block prints it wherever the shop sells to several countries, and a customer there needs it).
	function addressForm() {
		if ( ! first( 'addressPostcodeField' ) ) {
			return;
		}
		const FIELDS = [ [ 'company', 'addressCompanyField' ], [ 'address_1', 'addressLine1Field' ], [ 'address_2', 'addressLine2Field' ], [ 'city', 'addressTownField' ], [ 'state', 'addressCountyField' ], [ 'postcode', 'addressPostcodeField' ], [ 'phone', 'addressPhoneField' ] ];
		const drawn = FIELDS.filter( ( [ , part ] ) => first( part ) );
		const shares = ( a ) => drawn.some( ( [ , other ] ) => {
			const b = first( other ).box;
			return b !== a && Math.abs( b.y - a.y ) <= 2 && ( b.x >= a.x + a.w || a.x >= b.x + b.w );
		} );
		const pairs = drawn.filter( ( [ , part ] ) => shares( first( part ).box ) ).map( ( [ name ] ) => name );
		pairs.length && write( 'addressPairs', pairs.join( ', ' ), `the draft's address form draws ${ pairs.join( ', ' ) } side by side` );
		const out = FIELDS.filter( ( [ , part ] ) => ! first( part ) ).map( ( [ name ] ) => name );
		out.length && write( 'addressHideFields', out.join( ', ' ), `the draft's address form draws no ${ out.join( ', ' ) } field` );
		[ [ 'addressLine1Label', 'addressLine1Field' ], [ 'addressLine2Label', 'addressLine2Field' ], [ 'addressCityLabel', 'addressTownField' ], [ 'addressSaveLabel', 'addressSaveButton' ], [ 'addressCancelLabel', 'addressCancel' ] ].forEach( ( [ setting, part ] ) => say( setting, part ) );
		first( 'addressFullNameField' ) && ! first( 'addressFirstField' ) && gap( 'addressHideFields', 'the draft asks for the whole name in one field, and WooCommerce keeps a first and a last name', text( first( 'addressFullNameField' ) ) );
	}

	function details() {
		const hint = text( first( 'mobileHint' ) );
		const mobile = text( first( 'detailsPhoneLabel' ) );
		mobile && write( 'accountMobileLabel', ( hint && mobile.endsWith( hint ) ? mobile.slice( 0, -hint.length ) : mobile ).trim(), `the draft's mobile field is labelled ${ JSON.stringify( mobile ) }` );
		say( 'accountMobileHint', 'mobileHint' );
		say( 'accountMarketingOptInLabel', 'detailsOptInLabel' );
		say( 'accountPasswordHelper', 'accountPasswordHelperText' );
		say( 'strings.passwordChange', 'accountSection' );
		say( 'strings.currentPasswordLabel', 'detailsCurrentLabel' );
		say( 'strings.newPasswordLabel', 'detailsNewLabel' );
		const inside = first( 'detailsNewLabel' )?.hint;
		inside && write( 'strings.newPasswordPlaceholder', inside, `the draft's new password box says ${ JSON.stringify( inside ) } while it is empty` );
		say( 'strings.confirmPasswordLabel', 'detailsConfirmLabel' );
		say( 'strings.updatePassword', 'detailsPasswordSave' );
		passwordGroup();
		passwordPlaces();
	}

	// A password card of its own: the space under its heading and between its boxes.
	function passwordCard() {
		const [ title, current, fresh ] = [ 'accountSection', 'detailsCurrentLabel', 'detailsNewLabel' ].map( ( p ) => first( p )?.box );
		if ( title && current && current.y >= title.y + title.h ) {
			write( 'accountLegendMargin', { desktop: { top: '0px', right: '0px', bottom: px( Math.round( current.y - title.y - title.h ) ), left: '0px' } }, 'the space between the password card\'s heading and its first box' );
		}
		const between = current && fresh ? Math.max( fresh.x - current.x - current.w, fresh.y - current.y - current.h ) : 0;
		between > 0 && write( 'accountFieldsetGap', { desktop: px( Math.round( between ) ) }, 'the space between the password card\'s boxes' );
	}

	// Which password boxes share a row, and which side of them the helper line is on.
	function passwordPlaces() {
		const [ current, fresh, again ] = [ 'detailsCurrentLabel', 'detailsNewLabel', 'detailsConfirmLabel' ].map( ( p ) => first( p )?.box );
		const beside = ( a, b ) => a && b && Math.abs( a.y - b.y ) <= 2 && b.x >= a.x + a.w;
		beside( current, fresh ) && write( 'accountPasswordPairs', 'current-new', 'the draft draws the current and the new password side by side' );
		beside( fresh, again ) && write( 'accountPasswordPairs', 'new-repeat', 'the draft draws the new password and its repeat side by side' );
		const helper = first( 'accountPasswordHelperText' )?.box;
		const last = again ?? fresh;
		helper && last && helper.y >= last.y + last.h - 2 && write( 'accountPasswordHelperPlacement', 'below-fields', 'the draft draws the password helper line under the boxes' );
	}

	// The password fields' group inside the details form: WooCommerce draws it as a fieldset with a legend, and the block draws the group's line on the
	// legend. The line and the space under it go to the legend, the fieldset keeps none, and the space the draft leaves round the group, less the
	// gap the form's own rows already leave, is the fieldset's margin.
	function passwordGroup() {
		const group = first( 'accountSectionRule' );
		const form = first( 'detailsFormBox' );
		if ( ! group && form ) {
			passwordCard();
		}
		if ( ! group || ! form ) {
			return;
		}
		const sides = ( v ) => ( { desktop: { top: '0px', right: '0px', bottom: '0px', left: '0px', ...v } } );
		const why = 'the draft\'s password group: ';
		const rule = style( group, 'border-top-width' );
		const between = style( first( 'accountForm' ), 'row-gap' );
		const over = px( Math.max( 0, style( form, 'row-gap' ) - between ) );
		write( 'accountFieldsetBorderWidth', sides( {} ), `${ why }its line is drawn on its heading` );
		write( 'accountFieldsetPadding', sides( {} ), `${ why }the space under its line is its heading's` );
		write( 'accountFieldsetMargin', sides( { top: over, bottom: over } ), `${ why }${ px( style( form, 'row-gap' ) ) } from its neighbours, less the ${ px( between ) } between fields` );
		write( 'accountLegendPadding', sides( { top: px( style( group, 'padding-top' ) ) } ), `${ why }the space between its line and its heading` );
		write( 'accountLegendMargin', sides( { bottom: px( style( group, 'row-gap' ) ) } ), `${ why }the space between its heading and its first field` );
		write( 'accountLegendRuleWidth', { desktop: px( rule ) }, `${ why }a ${ px( rule ) } line above it` );
		const ink = colour( group.styles?.[ 'border-top-color' ] );
		rule > 0 && ink && write( 'accountSectionRuleColour', ink, `${ why }the colour of its line` );
	}
}
