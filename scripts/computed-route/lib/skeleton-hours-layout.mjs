// How the draft lays out its opening hours (rules.hoursRows): the business-info block draws the week from Site Info, one row per
// day (`hoursLayout: 'rows'`) or consecutive days with the same hours grouped into one row (`'condensed'`, which alone reads
// `hoursDayNames`, `hoursShowClosed` and `hoursClosedLabel`). The draft's rows say which:
//   - condensed  a row's day cell names two or more days (a range, "Monday – Thursday", or a list), so the draft groups days;
//   - day names  `long` when every day word the rows print is a whole day name, else `short` (only written when condensed);
//   - closed     a row whose times read only "closed" lists a closed day, so the condensed table shows it, with the draft's
//                own words as the label (only written when condensed; the rows layout lists every day already).
// rows: [ { day: the day cell's words, time: the rest of the row's words } ] in draft order. Returns the block's attributes.
// A draft that prints the whole week as one line of text ("Mon–Sat 9.30–17.30", no day cell) is the condensed layout on one line
// (`hoursCondensedInline`), read by hoursLineLayout from the line's own words.
import { DAYS } from './intake-siteinfo-shape.mjs';
import { parseColour, toHex } from './normalise.mjs';

const DAY_WORD = /\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/gi;
const CLOSED = /^\s*closed\s*$/i;

// The day words a day cell prints, lower-cased, each with whether it is a whole day name.
const dayWords = ( text ) => [ ...String( text ?? '' ).matchAll( DAY_WORD ) ].map( ( m ) => m[ 0 ].toLowerCase() ).map( ( w ) => ( { word: w, whole: DAYS.includes( w ) } ) );

export function hoursLayoutOf( rows = [] ) {
	const words = rows.map( ( r ) => dayWords( r.day ) );
	if ( ! words.some( ( w ) => w.length >= 2 ) ) {
		return { hoursLayout: 'rows' };
	}
	const out = { hoursLayout: 'condensed', hoursDayNames: words.flat().every( ( w ) => w.whole ) ? 'long' : 'short' };
	const closed = rows.find( ( r ) => CLOSED.test( r.time ?? '' ) );
	return closed ? { ...out, hoursShowClosed: true, hoursClosedLabel: String( closed.time ).trim() } : out;
}

// The line the draft draws under each hours row, as the block's row separator setting (`separators.row`, drawn as a line before
// every row but the first): the border-bottom every row of the list shares, { style, width: { desktop }, colour }, or null when a row
// draws none or the rows draw different lines. The last row's own line sits at the foot of the block, which the block's root takes
// from the row it reads (border-bottom). rows: the row elements ( { resolved: { <width>: { <property>: value } } } ) in draft order;
// widths 375, 768 and 1440 are the mobile, tablet and desktop tiers, and a tier equal to the one it falls back to is not written.
const TIER = { 1440: 'desktop', 768: 'tablet', 375: 'mobile' };
export function hoursRowSeparator( rows = [] ) {
	const lineAt = ( e, w ) => {
		const r = e.resolved?.[ w ] ?? {};
		const colour = parseColour( r[ 'border-bottom-color' ] ?? '' );
		const width = parseFloat( r[ 'border-bottom-width' ] );
		const style = String( r[ 'border-bottom-style' ] ?? '' ).trim();
		return width > 0 && colour && colour.a > 0 && style && ! [ 'none', 'hidden' ].includes( style ) ? { width: `${ Math.round( width * 100 ) / 100 }px`, style, colour: toHex( colour ) } : null;
	};
	if ( rows.length < 2 ) {
		return null;
	}
	const perTier = {};
	for ( const w of [ 1440, 768, 375 ] ) {
		const lines = rows.map( ( e ) => lineAt( e, w ) );
		if ( lines.some( ( l ) => ! l ) || lines.some( ( l ) => JSON.stringify( l ) !== JSON.stringify( lines[ 0 ] ) ) ) {
			return null;
		}
		perTier[ TIER[ w ] ] = lines[ 0 ];
	}
	const { desktop } = perTier;
	if ( [ perTier.tablet, perTier.mobile ].some( ( l ) => l.style !== desktop.style || l.colour !== desktop.colour ) ) {
		return null;
	}
	const width = { desktop: desktop.width };
	perTier.tablet.width !== desktop.width && ( width.tablet = perTier.tablet.width );
	perTier.mobile.width !== ( width.tablet ?? desktop.width ) && ( width.mobile = perTier.mobile.width );
	return { row: { style: desktop.style, width, colour: desktop.colour } };
}

// The look the draft gives today's row against the usual rows, as the block's today settings (`hoursTodayColour`, `hoursTodayWeight`,
// `hoursTodayBackground`: the block marks today's row from the clock and paints it with these, so the usual rows keep the block's own
// colour and weight). `today` and `usual` are row elements ( { resolved, attrs: { style } } ): a value is the row's resolved value at
// 1440 or else its inline declaration (the draft's `color:{{ hr.color }}` is written on the row), and a setting is written only where
// today's value differs from the usual row's (a colour with no alpha, a weight the block's setting offers, a background that paints).
const TODAY_WEIGHTS = [ '300', '400', '500', '600', '700', '800', '900' ];
const inlineValue = ( e, prop ) => String( e?.attrs?.style ?? '' ).split( ';' ).map( ( d ) => d.split( ':' ) ).filter( ( [ k ] ) => k?.trim().toLowerCase() === prop ).map( ( [ , ...v ] ) => v.join( ':' ).trim() ).pop();
const rowValue = ( e, prop ) => e?.resolved?.[ 1440 ]?.[ prop ] ?? inlineValue( e, prop );
export function hoursTodayLook( { today, usual } = {} ) {
	if ( ! today || ! usual ) {
		return {};
	}
	const out = {};
	const paint = ( prop ) => {
		const now = parseColour( rowValue( today, prop ) ?? '' );
		const was = parseColour( rowValue( usual, prop ) ?? '' );
		return now && now.a > 0 && ( ! was || toHex( now ) !== toHex( was ) ) ? toHex( now ) : null;
	};
	const colour = paint( 'color' );
	colour && ( out.hoursTodayColour = colour );
	const weight = String( rowValue( today, 'font-weight' ) ?? '' ).trim();
	TODAY_WEIGHTS.includes( weight ) && weight !== String( rowValue( usual, 'font-weight' ) ?? '' ).trim() && ( out.hoursTodayWeight = weight );
	const ground = paint( 'background-color' );
	ground && ( out.hoursTodayBackground = ground );
	return out;
}

// The time format the draft prints its hours in. A clock written with am or pm ("9:30am – 5pm") is the block's twelve-hour format
// (`hoursTimeFormat: '12h'`), which turns saved 24-hour times into that text and leaves times already written that way as they
// are; times with no am or pm write nothing (the block prints the saved text). rows: the same rows as hoursLayoutOf; text: the
// words of a one-line week (hoursLineLayout's input), used when there are no rows with a time cell.
const TWELVE_HOUR = /\d\s*(?:am|pm)\b/i;

export function hoursTimeFormatOf( rows = [], text = '' ) {
	return rows.some( ( r ) => TWELVE_HOUR.test( r.time ?? '' ) ) || TWELVE_HOUR.test( String( text ?? '' ) ) ? { hoursTimeFormat: '12h' } : {};
}

// A day range directly before a clock time: "Mon–Sat 9.30–17.30", "Monday to Friday: 9am". One day or a list is no range.
const RANGE_LINE = /\b(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*\s*(?:-|–|—|to|through|thru|till|until)\s*(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*\b\W{0,3}\d/i;

// The block's attributes for a line of text that prints a day range and its times (the week on one line), else {}.
export function hoursLineLayout( text ) {
	const range = RANGE_LINE.exec( String( text ?? '' ) );
	return range ? { hoursLayout: 'condensed', hoursCondensedInline: true, hoursDayNames: dayWords( range[ 0 ] ).every( ( w ) => w.whole ) ? 'long' : 'short' } : {};
}

// An hours line's words split into the hours themselves (an optional day range, then the clock times) and the words after them
// ("Mon–Sat 9.30–17.30 Collections by arrangement"): { hours, note }. The note is '' when nothing follows the times, and the
// whole line is the hours when it does not open with a time span (no split is guessed).
const DAY = '(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*';
const TIME = '\\d{1,2}(?:[.:]\\d{2})?\\s*(?:am|pm)?';
const SPAN = `${ TIME }(?:\\s*(?:-|–|—|to)\\s*${ TIME })?`;
const HOURS_OPEN = new RegExp( `^\\s*(?:${ DAY }(?:\\s*(?:-|–|—|to|,|&|and)\\s*${ DAY })*\\W{0,3})?${ SPAN }(?:\\s*(?:,|&|and)\\s*${ SPAN })*`, 'i' );

export function hoursSplitLine( text ) {
	const line = String( text ?? '' );
	const hit = HOURS_OPEN.exec( line );
	if ( ! hit || ! /\d/.test( hit[ 0 ] ) ) {
		return { hours: line.trim(), note: '' };
	}
	return { hours: hit[ 0 ].trim(), note: line.slice( hit[ 0 ].length ).replace( /^[\s,;:.\-–—]+/, '' ).trim() };
}
