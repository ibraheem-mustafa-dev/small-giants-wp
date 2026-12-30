// The regression guard (R-47-9): when a round makes rows worse, find the write that did it and revert only that.
// Detection is lib/solve-rows.mjs::regressedRows (a row newly open, or further from the draft than before the writes).
// Pinning, per regressed row, top-down:
//   1. A setting written on the row's own node whose calibration explains the row (it wrote that property, its
//      calibrated side effects name that element and property, or its discovered layout effects do) is the culprit:
//      reverted and blocked at once.
//   2. Otherwise one suspect is tried at a time, layout-mode settings first, then settings writing a layout
//      property, then the latest: it is undone and the next walk decides. Regression gone: the culprit, kept
//      reverted and blocked. Regression still there: innocent, restored, and the next suspect is tried.
// Suspects are whole settings (every write to one attribute on one node), because writes to one attribute chain:
// each write's `before` is the previous write's `after`. With no write on the row's own node the suspects are, tier by
// tier: writes inside the node or inside the pair a distance row is measured from, then writes on each ancestor,
// nearest first.
// A node's own height or width row sums everything inside it, so it judges no single write: a setting on or inside that
// node whose own rows closed (its property now reads the draft's) is not a suspect for it (`ownSizeRow`, `landed`).
// A box is tried only after the parts inside it that got worse in their own right have no write left to try (`holdsOne`): a picture
// opened past its size pushes its box taller, and the box's own write is then innocent.
import { refAncestors, nodeByRef } from 'file:///A:/sgs-tmp/wt-push-1219/scripts/computed-route/lib/tree.mjs';
import { regressedRows, openRows } from 'file:///A:/sgs-tmp/wt-push-1219/scripts/computed-route/lib/solve-rows.mjs';

const LAYOUT_PROP = /^(display|flex|justify|align|place|grid|gap|row-gap|column-gap|order|width|max-width|min-width|height|min-height|margin|padding|w|h)\b/;

// True when calibration ties write w to regressed row r.
export function explains( w, r, cal ) {
	if ( w.prop === r.key ) {
		return true;
	}
	if ( ( cal?.settings?.[ w.attr ]?.effects || [] ).includes( `${ r.path }|${ r.key }` ) ) {
		return true;
	}
	return !! cal?.discovered?.[ w.attr ]?.[ r.key ]?.slots?.includes( r.path );
}

// Groups a node's writes into settings: [{ ref, attr, writes }], in write order.
export function settingsOf( writes ) {
	const map = new Map();
	for ( const w of writes ) {
		const k = `${ w.ref }|${ w.attr }`;
		map.has( k ) || map.set( k, { ref: w.ref, block: w.block, attr: w.attr, writes: [] } );
		map.get( k ).writes.push( w );
	}
	return [ ...map.values() ];
}

// Suspect order when nothing explains the row: layout-mode settings calibration discovered, then settings writing a
// layout property, then the most recent.
export function suspectOrder( settings, calFor ) {
	const score = ( s ) => ( calFor( s.block )?.discovered?.[ s.attr ] ? 0 : ( s.writes.some( ( w ) => LAYOUT_PROP.test( w.prop ) ) ? 1 : 2 ) );
	return [ ...settings ].map( ( s, i ) => ( { s, i } ) ).sort( ( a, b ) => score( a.s ) - score( b.s ) || b.i - a.i ).map( ( x ) => x.s );
}

// The ref of the pair a distance row is measured from (`y-from-<pair>`, `x-from-<pair>`, `right-from-<pair>`), read
// from the walk's live trace of that pair, or null.
export function anchorRef( report, r ) {
	const m = /^(?:y|x|right)-from-(.+)$/.exec( r.key || '' );
	if ( ! m ) {
		return null;
	}
	for ( const run of report.runs || [] ) {
		const ref = run.pairs?.[ m[ 1 ] ]?.live?.trace?.ref;
		if ( ref ) {
			return ref;
		}
	}
	return null;
}

// A node's own size row: its box height or width, which sums everything inside it, so it cannot judge one write.
export const ownSizeRow = ( r ) => 'box' === r.kind && /^(h|w|width|height)$/.test( r.key || '' ) && ! r.path;

// True when every row a setting was written from is closed in the report: its own property, measured on both sides,
// now reads the draft's value, which is the direct verdict on that setting. Rows are matched by the write's group
// (solve-rows.mjs::groupKey: ref|path|key|state), so a write placed on an owner node for a child's row is judged on the
// child's row.
export function landed( s, report ) {
	return ! openRows( report ).some( ( r ) => s.writes.some( ( w ) => String( w.group || '' ).startsWith( `${ r.ref }|${ r.path || '' }|${ r.key }|` ) ) );
}

const undo = ( tree, s ) => {
	const node = nodeByRef( tree, s.ref );
	const before = s.writes[ 0 ].before;
	if ( null === before || undefined === before ) {
		delete node.attributes[ s.attr ];
	} else {
		node.attributes[ s.attr ] = before;
	}
};
const redo = ( tree, s ) => {
	nodeByRef( tree, s.ref ).attributes[ s.attr ] = s.writes.at( -1 ).after;
};

const reason = ( rows ) => `${ rows.length } rows on its node regressed, e.g. ${ rows.slice( 0, 3 ).map( ( r ) => `${ r.key }@${ r.width } ${ r.draft }→${ r.live }` ).join( '; ' ) }`;

function confirm( s, rows, blocked, how ) {
	for ( const w of s.writes ) {
		w.reverted = true;
		w.trial = false;
		w.revertReason = `${ reason( rows ) } (${ how })`;
		blocked.set( w.group, { gap: 'breaks-layout', detail: `${ w.block } ${ w.attr } holds the draft value but writing it breaks the layout: ${ w.revertReason }` } );
	}
}

// base: the report the last writes were computed from; report: the latest walk; lastWrites: the last write round's
// writes; blocked: groupKey → breaks-layout gap; trials: Map ref → { setting, rows, tried: Set<'ref|attr'> } carried between
// rounds; a node's record outlives its trials (setting null), so a suspect tried once is never tried again for that node
// (Spec 48 FR-48-5). Mutates the tree. Returns every write whose state changed this round (reverted, under trial, or restored);
// an empty list means the guard is done.
export function guardRound( base, report, tree, lastWrites, blocked, calFor, trials ) {
	const anc = refAncestors( tree );
	const rank = ( r ) => ( anc.get( r.ref )?.length ?? 0 ) * 2 + ( 'box' === r.kind ? 1 : 0 );
	const bad = regressedRows( base, report ).sort( ( a, b ) => rank( a ) - rank( b ) );
	const under = ( ref, root ) => ref === root || ( anc.get( ref ) || [] ).includes( root );
	const changed = [];
	// Settle last round's trials first: the walk just taken is their verdict.
	// Two nodes' trials can hold one setting (a banner's gap, blamed for its picture and for its text). Undoing it is proven right as
	// soon as one node's regression clears, so the proven trials settle first and no other trial puts that setting back.
	const nameOf = ( s ) => `${ s.ref }|${ s.attr }`;
	const verdicts = [ ...trials ].filter( ( [ , x ] ) => x.setting ).map( ( [ ref, t ] ) => ( { t, clear: ! bad.some( ( r ) => under( r.ref, ref ) ) } ) );
	const proven = new Set( verdicts.filter( ( v ) => v.clear ).map( ( v ) => nameOf( v.t.setting ) ) );
	// A setting is proven wrong only when it was the one setting undone for that walk.
	const undone = new Set( verdicts.map( ( v ) => nameOf( v.t.setting ) ) ).size;
	for ( const { t, clear } of verdicts.sort( ( a, b ) => b.clear - a.clear ) ) {
		if ( ! clear && proven.has( nameOf( t.setting ) ) ) {
			t.tried.add( nameOf( t.setting ) );
			t.setting = null;
		} else if ( clear ) {
			confirm( t.setting, t.rows, blocked, undone > 1 ? `not proven: cleared with ${ undone - 1 } other setting(s) undone in the same walk` : 'proven: undoing it alone cleared the regression' );
			changed.push( ...t.setting.writes );
			t.tried.add( `${ t.setting.ref }|${ t.setting.attr }` );
			t.setting = null;
		} else {
			redo( tree, t.setting );
			t.setting.writes.forEach( ( w ) => ( w.trial = false, w.restored = true ) );
			changed.push( ...t.setting.writes );
			t.tried.add( `${ t.setting.ref }|${ t.setting.attr }` );
			t.setting = null;
		}
	}
	// The parts that got worse in their own right and hold a write not tried yet. A box holding one is not tried before it: what grew the
	// box is more likely that write than the box's own.
	const untried = ( ref ) => settingsOf( lastWrites.filter( ( w ) => w.ref === ref && ! w.reverted ) ).filter( ( s ) => ! trials.get( ref )?.tried.has( nameOf( s ) ) );
	const own = new Set( bad.filter( ( r ) => 'style' === r.kind && ! ownSizeRow( r ) && untried( r.ref ).length ).map( ( r ) => r.ref ) );
	const holdsOne = ( box ) => [ ...own ].some( ( ref ) => ref !== box && under( ref, box ) );
	const handled = new Set();
	for ( const r of bad ) {
		if ( ! own.has( r.ref ) && holdsOne( r.ref ) ) {
			continue;
		}
		if ( [ ...handled ].some( ( h ) => under( r.ref, h ) ) ) {
			continue;
		}
		// A node's own size row puts no landed setting on or inside that node on trial (Lenses, 2026-10-07: the page
		// container's padding landed the draft's padding and was blamed for the container's height).
		const judged = ( settings ) => ( ownSizeRow( r ) ? settings.filter( ( s ) => ! landed( s, report ) ) : settings );
		let open = judged( settingsOf( lastWrites.filter( ( w ) => w.ref === r.ref && ! w.reverted ) ) );
		// Suspects in tiers, tried tier by tier. No write on the row's own node: a node moves with writes inside it, and
		// a distance row also moves with writes inside the pair it is measured from (Contact, 2026-10-03: the subtext's
		// bottom margin pushed the name field 23px down, and the row carried the form card's ref, which held no write).
		// Then a node moves with writes on its ancestors, nearest first (About, 2026-10-04: the page container's padding
		// written as 0 widened every child, and no child held a write).
		let tiers = [ open ];
		if ( ! open.length ) {
			const from = anchorRef( report, r );
			const live = lastWrites.filter( ( w ) => ! w.reverted );
			tiers = [
				judged( settingsOf( live.filter( ( w ) => under( w.ref, r.ref ) || ( from && under( w.ref, from ) ) ) ) ),
				...[ ...( anc.get( r.ref ) || [] ) ].reverse().map( ( a ) => settingsOf( live.filter( ( w ) => w.ref === a ) ) ),
			].map( ( tier ) => tier.filter( ( s ) => ! holdsOne( s.ref ) ) ).filter( ( tier ) => tier.length );
			open = tiers.flat();
		}
		if ( ! open.length ) {
			continue;
		}
		handled.add( r.ref );
		const rows = bad.filter( ( x ) => x.ref === r.ref );
		const explained = open.filter( ( s ) => s.writes.some( ( w ) => explains( w, r, calFor( w.block ) ) ) );
		if ( explained.length ) {
			explained.forEach( ( s ) => {
				undo( tree, s );
				confirm( s, rows, blocked, 'calibration names it' );
				changed.push( ...s.writes );
			} );
			continue;
		}
		const t = trials.get( r.ref ) || { tried: new Set() };
		const tried = ( s ) => t.tried.has( `${ s.ref }|${ s.attr }` );
		const next = tiers.map( ( tier ) => suspectOrder( tier.filter( ( s ) => ! tried( s ) ), calFor )[ 0 ] ).find( Boolean );
		// Every suspect tried: the record stays, with its tried set, so no later round tries them again.
		if ( ! next ) {
			trials.set( r.ref, { ...t, setting: null } );
			continue;
		}
		undo( tree, next );
		next.writes.forEach( ( w ) => ( w.trial = true ) );
		trials.set( r.ref, { ...t, setting: next, rows } );
		changed.push( ...next.writes );
	}
	return changed;
}

// At the end of a run, any setting still under trial stays undone (the tree no longer holds it) and is reported as
// an unconfirmed revert.
export function closeTrials( trials, blocked ) {
	const out = [];
	for ( const t of trials.values() ) {
		if ( t.setting ) {
			confirm( t.setting, t.rows, blocked, 'unconfirmed: the run ended before the next walk' );
			out.push( ...t.setting.writes );
		}
	}
	trials.clear();
	return out;
}
