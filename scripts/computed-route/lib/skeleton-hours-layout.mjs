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
