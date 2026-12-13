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

// What the block built at a pinned track reads beyond its own element: { slots, notes, attributes, widthAlternatives }.
// panel: panelRowFor's answer for the row absorbed into it (null when none was); strips: the touch strips' inventory elements.
// own: the slots the block already reads at the pinned form's elements ({ path: finder }); partsOf( strip ): the slots the same
// rules read at that strip's own elements ({ path: finder }, lib/skeleton-item-field-slots.mjs at the strip's loop).
// Each piece is read at the calibrated slot of every resting setting the framework DB places on its part (`rules.pinnedPanelRow.parts`);
// the hint's words are the block's hint setting. A touch strip drawn only where the track is not is a width alternative, and each part
// the pinned form reads at one of its elements (the year, the title, the card, the photo's frame, the row of cards) is read at the
// strip's own element for that part where the strip is drawn: the alternative's `slots` ({ path: the strip element's key }).
export function trackReads( { rule, db, block, e, panel = null, strips = [], m, finder, calibrated = {}, own: pinned = {}, partsOf = () => ( {} ) } ) {
	const out = { slots: {}, notes: [], attributes: {}, widthAlternatives: [] };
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
		const words = panel.pieces.hint ? m.words( panel.pieces.hint ) : '';
		words && rule.hint && ( out.attributes[ rule.hint ] = words );
	}
	const own = new Set( m.shownAt( e ) );
	for ( const s of strips ) {
		const shown = m.shownAt( s );
		if ( ! ( shown.length && shown.every( ( w ) => ! own.has( w ) ) && finder( s )?.tpl ) ) {
			continue;
		}
		const parts = partsOf( s );
		const slots = Object.fromEntries( Object.entries( parts ).filter( ( [ path, f ] ) => pinned[ path ] && f?.tpl ).map( ( [ path, f ] ) => [ path, f.tpl ] ) );
		out.widthAlternatives.push( { key: finder( s ).tpl, shown, ...( Object.keys( slots ).length ? { slots } : {} ) } );
	}
	return out;
}
