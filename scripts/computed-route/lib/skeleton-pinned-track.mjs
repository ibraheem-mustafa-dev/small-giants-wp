// The pieces of a pinned sideways track the block that draws the track draws itself (data/skeleton-decisions.json
// `rules.pinnedPanelRow`, Spec 48 FR-48-6). The draft's own code names them: the scroll writer that slides the track while its
// stage is held (lib/motion-behaviour-settings.mjs::pinnedSectionOf) also prints the counter (a text write) and fills the bar (a
// scaleX), and pinnedTimelineOf turns each write into the block's setting; `rules.pinnedPanelRow.roles` names which setting is
// which piece. The row holding the counter and the bar (their lowest shared element, inside the stage and outside the track)
// is the block's header row: the row, the counter, the bar's track and fill, and one wordy element beside them (the hint) are
// read at the block's own parts, and the hint's words are the block's hint setting. The touch strips the stage gives way to on
// narrow screens (touchStripsBeside) are the block's width alternatives: its own narrow form draws them.
import { pinnedSectionOf, pinnedTimelineOf, touchStripsBeside, templateOfRecord, templateOf } from './motion-behaviour-settings.mjs';
import { attrsFor } from './db.mjs';

// The pinned tracks of the draft, in the fact record's template keys: [ { section, track, counter?, bar?, row, barTrack,
// strips } ], one per held stage whose writer slides a track. A role two elements claim is null. records: the intake motion
// inventory's records; factRecord: the client's fact record; rule: `rules.pinnedPanelRow`.
export function pinnedTracks( { records = [], factRecord = null, rule = null } ) {
	if ( ! rule?.block || ! rule.roles || ! factRecord || ! records.length ) {
		return [];
	}
	const template = templateOf( factRecord );
	const ctx = { records, template };
	const by = new Map();
	for ( const r of records ) {
		const section = pinnedSectionOf( r, ctx );
		const key = section ? templateOfRecord( r, ctx )?.key : null;
		const attrs = key ? ( pinnedTimelineOf( r, ctx )?.blocks?.[ rule.block ] || [] ).map( ( x ) => x.attr ) : [];
		const role = Object.entries( rule.roles ).find( ( [ attr ] ) => attrs.includes( attr ) )?.[ 1 ];
		if ( ! role ) {
			continue;
		}
		const p = by.get( section ) || { section };
		p[ role ] = undefined === p[ role ] || p[ role ] === key ? key : null;
		by.set( section, p );
	}
	return [ ...by.values() ].filter( ( p ) => p.track ).map( ( p ) => ( { ...p, ...panelRow( p, template.elements ), strips: touchStripsBeside( p.section, ctx ) } ) );
}

// The header row of a pinned track: the lowest element holding the counter and the bar (the bar's track when the fill is its
// only child), inside the stage and not holding the track. { row, barTrack }, row null when there is none.
function panelRow( p, els ) {
	const chain = ( k ) => els[ k ]?.parentChain || [];
	const kids = ( k ) => Object.keys( els ).filter( ( c ) => chain( c )[ 0 ] === k );
	const up = p.bar ? chain( p.bar )[ 0 ] : null;
	const barTrack = up && up !== p.section && 1 === kids( up ).length ? up : null;
	const tops = [ p.counter, barTrack ?? p.bar ].filter( Boolean );
	const row = tops.length > 1 ? chain( tops[ 0 ] ).find( ( a ) => tops.slice( 1 ).every( ( t ) => chain( t ).includes( a ) ) ) : tops.length ? chain( tops[ 0 ] )[ 0 ] : null;
	const ok = !! row && row !== p.section && chain( row ).includes( p.section ) && row !== p.track && ! chain( p.track ).includes( row );
	return { row: ok ? row : null, barTrack };
}

// Whether inventory element `a` holds `b`.
const holds = ( m, a, b ) => {
	for ( let x = m.byKey[ b.parentKey ]; x; x = m.byKey[ x.parentKey ] ) {
		if ( x === a ) {
			return true;
		}
	}
	return false;
};

// The header row an inventory element is, with the track's element it belongs beside and its pieces:
// { plan, track, pieces: { row, counter, barTrack, bar, hint } } (inventory elements), or null. Every child of the row must be
// a piece: the counter, the bar (or its track) and at most one element printing words with no children of its own (the hint).
// tplOf( element ): the element's template key.
export function panelRowFor( { e, plans, m, tplOf } ) {
	const t = tplOf( e );
	const plan = t ? plans.find( ( p ) => p.row === t ) : null;
	const parent = plan ? m.byKey[ e.parentKey ] : null;
	const track = parent ? m.els.find( ( x ) => tplOf( x ) === plan.track && holds( m, parent, x ) ) : null;
	if ( ! track ) {
		return null;
	}
	const at = ( k ) => ( k ? m.els.find( ( x ) => tplOf( x ) === k && holds( m, e, x ) ) ?? null : null );
	const pieces = { row: e, counter: at( plan.counter ), barTrack: at( plan.barTrack ), bar: at( plan.bar ), hint: null };
	const taken = new Set( [ pieces.counter, pieces.barTrack ?? pieces.bar ].filter( Boolean ) );
	const rest = m.kids( e ).filter( ( k ) => ! taken.has( k ) );
	const wordy = rest.filter( ( k ) => m.words( k ) && ! m.kids( k ).length );
	if ( rest.length > 1 || rest.length !== wordy.length ) {
		return null;
	}
	pieces.hint = wordy[ 0 ] ?? null;
	return { plan, track, pieces };
}

// The touch strips of a pinned track as inventory elements: the ones their template key names once. pin: pinnedTracks' entry;
// tplOf( element ): the element's template key.
export const stripElements = ( { pin, m, tplOf } ) => pin.strips.map( ( k ) => m.els.filter( ( x ) => tplOf( x ) === k ) ).filter( ( list ) => 1 === list.length ).map( ( [ x ] ) => x );

// The prompt a draft prints beside its touch strip (a swipe hint where the pinned form says "scroll"): an element in the strip's
// parent that prints words with no wordy child of its own (an arrow glyph beside the words is fine), drawn at exactly the widths the
// strip is and at none the track is. Read only where the pinned form has a hint of its own, so a paragraph that happens to be drawn
// on narrow screens only is never taken for one. panel: panelRowFor's answer; strips: stripElements' answer; own: the widths the
// track is shown at. Each element once, in document order.
export function stripHints( { panel, strips, own, m } ) {
	if ( ! panel?.pieces.hint ) {
		return [];
	}
	const found = [];
	for ( const s of strips ) {
		const shown = m.shownAt( s );
		if ( ! shown.length || shown.some( ( w ) => own.includes( w ) ) ) {
			continue;
		}
		for ( const x of m.els ) {
			const widths = m.shownAt( x );
			x !== s && ! strips.includes( x ) && x.parentKey === s.parentKey && ! found.includes( x ) && m.words( x ) && m.kids( x ).every( ( k ) => ! m.words( k ) )
				&& widths.length === shown.length && widths.every( ( w, i ) => w === shown[ i ] ) && found.push( x );
		}
	}
	return found;
}

// The hint's words per device tier, `{ desktop?, tablet?, mobile? }`, or null when the draft prints none: the words drawn at 1440,
// at 768 only where they differ from what tablet takes from desktop, and at 375 only where they differ from what mobile takes
// from tablet (an unset device takes the wider device's words). The candidates are the pinned row's hint and the strip's prompts
// (stripHints); a width that two of them are drawn at is ambiguous and reads nothing, with a note. A hint the inventory records
// at no width keeps its words for desktop. hint: the row's hint element; prompts: stripHints' answer.
export function hintWords( { hint, prompts = [], m } ) {
	const out = { words: {}, notes: [] };
	if ( ! hint ) {
		return out;
	}
	const all = [ hint, ...prompts ];
	let before = '';
	for ( const [ tier, w ] of [ [ 'desktop', 1440 ], [ 'tablet', 768 ], [ 'mobile', 375 ] ] ) {
		const drawn = all.filter( ( x ) => m.shownAt( x ).includes( w ) );
		if ( drawn.length > 1 ) {
			out.notes.push( `${ drawn.map( ( x ) => x.key ).join( ' and ' ) } are all drawn at ${ w }px, so the hint's ${ tier } words are not read` );
			continue;
		}
		const words = drawn.length ? m.words( drawn[ 0 ] ) : 'desktop' === tier && ! m.shownAt( hint ).length ? m.words( hint ) : '';
		words && words !== before && ( out.words[ tier ] = words );
		before = words || before;
	}
	return out;
}

// The drawing a swipe prompt opens with (an arrow before its words): the SVG the inventory records at the start of the prompt, or of
// a wordless element inside it; '' when it opens with none. prompts: stripHints' answer.
export function hintIcon( { prompts = [], m } ) {
	for ( const p of prompts ) {
		const lead = [ p, ...m.kids( p ).filter( ( k ) => ! m.words( k ) ) ].map( ( x ) => x.drawnLead ).find( ( d ) => d?.svg && 0 === d.at );
		if ( lead ) {
			return lead.svg;
		}
	}
	return '';
}

// What the block built at a pinned track reads beyond its own element: { slots, notes, attributes, widthAlternatives }.
// panel: panelRowFor's answer for the row absorbed into it (null when none was); strips: the touch strips' inventory elements.
// own: the slots the block already reads at the pinned form's elements ({ path: finder }); partsOf( strip ): the slots the same
// rules read at that strip's own elements ({ path: finder }, lib/skeleton-item-field-slots.mjs at the strip's loop).
// Each piece is read at the calibrated slot of every resting setting the framework DB places on its part (`rules.pinnedPanelRow.parts`);
// the hint's words per device are the block's hint setting (hintWords). A touch strip drawn only where the track is not is a width alternative, and each part
// the pinned form reads at one of its elements (the year, the title, the card, the photo's frame, the row of cards) is read at the
// strip's own element for that part where the strip is drawn: the alternative's `slots` ({ path: the strip element's key }). The
// prompt printed beside a strip is the alternative's `beside` (its key).
export function trackReads( { rule, db, block, e, panel = null, strips = [], m, finder, calibrated = {}, own: pinned = {}, partsOf = () => ( {} ) } ) {
	const out = { slots: {}, notes: [], attributes: {}, widthAlternatives: [] };
	let prompts = [];
	if ( panel && db ) {
		const rows = attrsFor( db, block ).filter( ( r ) => ! r.css_state );
		for ( const [ piece, part ] of Object.entries( rule.parts || {} ) ) {
			const el = panel.pieces[ piece ];
			if ( ! el ) {
				continue;
			}
			const paths = [ ...new Set( rows.filter( ( r ) => r.css_element === part ).map( ( r ) => calibrated[ r.attr_name ]?.slot ).filter( ( s ) => 'string' === typeof s && '' !== s && ! s.includes( '::' ) ) ) ];
			paths.forEach( ( p ) => ( out.slots[ p ] = finder( el ) ) );
			! paths.length && out.notes.push( `${ el.key } is the ${ part } part of ${ block }, but the setting record has no drawn slot for its settings, so its look is not read` );
		}
		prompts = stripHints( { panel, strips, own: m.shownAt( e ), m } );
		const read = hintWords( { hint: panel.pieces.hint, prompts, m } );
		Object.keys( read.words ).length && rule.hint && ( out.attributes[ rule.hint ] = read.words );
		const icon = hintIcon( { prompts, m } );
		icon && rule.hintIcon && ( out.attributes[ rule.hintIcon ] = icon );
		out.notes.push( ...read.notes );
	}
	const own = new Set( m.shownAt( e ) );
	for ( const s of strips ) {
		const shown = m.shownAt( s );
		if ( ! ( shown.length && shown.every( ( w ) => ! own.has( w ) ) && finder( s )?.tpl ) ) {
			continue;
		}
		const parts = partsOf( s );
		const slots = Object.fromEntries( Object.entries( parts ).filter( ( [ path, f ] ) => pinned[ path ] && f?.tpl ).map( ( [ path, f ] ) => [ path, f.tpl ] ) );
		const prompt = prompts.find( ( x ) => shown.every( ( w ) => m.shownAt( x ).includes( w ) ) && finder( x )?.tpl );
		// The prompt is drawn by the block too, beside its strip (`beside`): the space round the block is measured to it.
		out.widthAlternatives.push( { key: finder( s ).tpl, shown, ...( Object.keys( slots ).length ? { slots } : {} ), ...( prompt ? { beside: finder( prompt ).tpl } : {} ) } );
	}
	return out;
}
