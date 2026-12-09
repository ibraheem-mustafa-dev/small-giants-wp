// How the draft lays out its opening hours (rules.hoursRows): the business-info block draws the week from Site Info, one row per
// day (`hoursLayout: 'rows'`) or consecutive days with the same hours grouped into one row (`'condensed'`, which alone reads
// `hoursDayNames`, `hoursShowClosed` and `hoursClosedLabel`). The draft's rows say which:
//   - condensed  a row's day cell names two or more days (a range, "Monday – Thursday", or a list), so the draft groups days;
//   - day names  `long` when every day word the rows print is a whole day name, else `short` (only written when condensed);
//   - closed     a row whose times read only "closed" lists a closed day, so the condensed table shows it, with the draft's
//                own words as the label (only written when condensed; the rows layout lists every day already).
// rows: [ { day: the day cell's words, time: the rest of the row's words } ] in draft order. Returns the block's attributes.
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
