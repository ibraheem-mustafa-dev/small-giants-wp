// The group sweep's coverage matrix (tools/sweep-matrix.mjs, Bean's rule of 2026-12-21: at the start of a group of surfaces one sweep covers every
// visible aspect, and at its end the same sweep checks everything). Pure functions over what the existing tools wrote: the clone ledger's ledger.json
// (tools/clone-ledger.mjs, run by tools/ledger-run-all.mjs), the draft's inventory records and the route's Fill records. A cell is
//   { surface, axis, key, width?, status: 'read' | 'not-applicable' | 'missing', reason?, diffs? }
// and `missing` is the only status that fails the check: a cell that is neither read nor marked not applicable with a reason.
import { SGS_TIERS } from './sgs-breakpoints.mjs';
import { flipVerdict } from './sweep-breakpoints.mjs';
import { templateKeyOf } from './fact-key.mjs';

export const BASE_WIDTHS = [ 375, 768, 1024, 1440, 1920 ];
export const ELEMENT_MODES = [ 'hover', 'focus', 'active' ];
// Bean's state list (rest, hover, focus, active, open, scrolled, current, disabled, empty or filled) as the framework DB's `states` names them
// (`status` holds the cart's has-items and hidden-empty): `rest` is the surface read itself.
export const VOCABULARY_FAMILIES = [ 'hover', 'focus', 'active', 'open', 'scrolled', 'current', 'disabled', 'status' ];

// What in a draft's source says a state exists for a surface (the text of the components it draws).
export const STATE_EVIDENCE = {
	hover: /style-hover|:hover|onMouseEnter|onMouseOver|mouseenter/,
	focus: /style-focus|:focus|onFocus|focus-visible|onKeyDown/,
	active: /:active|style-active|onMouseDown|onPointerDown|pointerdown/,
	open: /aria-expanded|aria-haspopup|<dialog|\b\w*Open\b|\bopen\w*\(/,
	scrolled: /scrollY|pageYOffset|addEventListener\(\s*['"]scroll['"]|IntersectionObserver/,
	current: /aria-current|\bcurrent\b|isActive|aria-selected|\bcurId\b/,
	disabled: /\bdisabled\b/,
	status: /\bcount\b|\bbadge\b|\bempty\b|\.length\s*(?:>|===|==)\s*0|hasItems/,
};

// The widths of a sweep: the fixed list and one pixel either side of every flip (`flips`: sweep-breakpoints.mjs rows).
export const sweepWidths = ( flips, base = BASE_WIDTHS ) => [ ...new Set( [ ...base, ...flips.flatMap( ( f ) => f.range ?? [ f.flip - 1, f.flip ] ) ] ) ].sort( ( a, b ) => a - b );

// Vocabulary families the framework DB's states table does not name: the sweep's list and the table must agree (FP-1).
export const missingFamilies = ( vocab, families = VOCABULARY_FAMILIES ) => families.filter( ( f ) => ! ( vocab || [] ).some( ( r ) => r.state === f ) );

// A ledger row's surface state and element state: `rest hover` is not a thing (rest keeps the element state alone); `open hover` is.
export function rowStates( row, names, first ) {
	const [ a, b ] = String( row.state ?? '' ).split( ' ' );
	return names.includes( a ) ? { surfaceState: a, element: b ?? null } : { surfaceState: first, element: a || null };
}

const countRows = ( ledger, names, first, state, width, element ) => ( ledger.rows || [] ).filter( ( r ) => {
	const x = rowStates( r, names, first );
	return x.surfaceState === state && x.element === element && ( r.widths || [] ).includes( width );
} ).length;

// The state, element-state and property cells of one surface: one cell per read state and width, one per element state of each, and one
// per width at which a state is not read (not applicable with the ledger's reason, or missing).
export function stateCells( surface, ledger, widths ) {
	const cells = [];
	const reads = ledger.reads || [];
	const names = reads.map( ( r ) => r.state );
	const first = names[ 0 ];
	const o = ledger.options || {};
	for ( const rd of reads ) {
		for ( const w of widths ) {
			const key = rd.state;
			if ( rd.widths.includes( w ) ) {
				const pw = rd.perWidth[ w ];
				const miss = pw.missed?.length ? `; a click found nothing to press: ${ pw.missed.slice( 0, 3 ).join( ', ' ) }` : '';
				cells.push( { surface, axis: 'state', key, width: w, status: 'read', diffs: countRows( ledger, names, first, key, w, null ), compared: `${ pw.draftShown } of ${ pw.targets } targets drawn on the draft, ${ pw.liveShown } on the clone`, ...( miss ? { note: miss.slice( 2 ) } : {} ) } );
				if ( pw.expander && ( pw.expander.draft?.nested || pw.expander.live?.nested ) ) {
					cells.push( { surface, axis: 'state', key: `${ key } (nested levels)`, width: w, status: 'missing', reason: `opening this expander shows ${ pw.expander.draft?.nested ?? 0 } more on the draft and ${ pw.expander.live?.nested ?? 0 } on the clone; the sweep opens one level and does not read those` } );
				}
				for ( const mode of ELEMENT_MODES ) {
					const requested = 'hover' === mode ? false !== o.hover : !! o.focusActive;
					const m = pw[ mode ];
					const ek = `${ key } ${ mode }`;
					if ( ! requested ) {
						cells.push( { surface, axis: 'element-state', key: ek, width: w, status: 'missing', reason: `the run did not read ${ mode } (${ 'hover' === mode ? 'the ledger ran with --no-hover' : 'run with --focus-active' })` } );
					} else if ( m.items > 0 ) {
						cells.push( { surface, axis: 'element-state', key: ek, width: w, status: 'read', diffs: countRows( ledger, names, first, key, w, mode ), compared: `${ m.items } elements considered; a ${ mode } rule reaches ${ m.draftReached } on the draft and ${ m.liveReached } on the clone` } );
					} else {
						cells.push( { surface, axis: 'element-state', key: ek, width: w, status: 'not-applicable', reason: 'hover' === mode && w < SGS_TIERS[ 1 ] ? 'a pointer hovers from the desktop tier; below it only a hover setting paints, and no setting of this surface does' : `no element of the surface has a ${ mode } look to read at this width` } );
					}
				}
			} else {
				const closed = rd.closed.find( ( c ) => c.width === w );
				cells.push( closed ? { surface, axis: 'state', key: rd.state, width: w, status: 'not-applicable', reason: String( closed.reason ).slice( 0, 160 ) } : { surface, axis: 'state', key: rd.state, width: w, status: 'missing', reason: 'the ledger was not run at this width' } );
			}
		}
	}
	return cells;
}

// The vocabulary states that apply to a surface against those read. `text`: the draft source of the components the surface draws; `overlay`: the surface
// exists only while its opener's state holds; `readNames`: the surface states read; `cells`: stateCells' output; `declaredWords`: the words of the
// surface's walker and declared state names (surfaces.json states).
export function vocabularyRows( { surface, text, overlay, readNames, cells, vocab } ) {
	const readMode = ( m ) => cells.some( ( c ) => 'element-state' === c.axis && c.key.endsWith( ` ${ m }` ) && 'read' === c.status );
	const named = ( re ) => readNames.filter( ( n ) => re.test( n ) );
	const via = {
		hover: () => ( readMode( 'hover' ) ? 'the hover read' : null ),
		focus: () => ( readMode( 'focus' ) ? 'the focus read' : null ),
		active: () => ( readMode( 'active' ) ? 'the pressed read' : null ),
		open: () => ( overlay && readNames.includes( 'open' ) ? 'the open state' : named( /^expand-|open/ )[ 0 ] ?? null ),
		scrolled: () => named( /scroll/ )[ 0 ] ?? null,
		current: () => ( readNames.length ? 'the page read: its current item is drawn at rest' : null ),
		disabled: () => named( /disabled/ )[ 0 ] ?? null,
		status: () => named( /count|empty|filled|badge|basket|items/ )[ 0 ] ?? null,
	};
	return VOCABULARY_FAMILIES.map( ( family ) => {
		const rows = ( vocab || [] ).filter( ( r ) => r.state === family );
		const evidence = STATE_EVIDENCE[ family ].test( text || '' );
		let na = null;
		if ( ! rows.length ) {
			na = `the framework DB's states table has no \`${ family }\` state`;
		} else if ( 'scrolled' === family && overlay ) {
			na = 'an overlay is fixed to the viewport and has no scrolled state of its own';
		} else if ( ! evidence ) {
			na = `the draft source of ${ surface } holds nothing a ${ family } state reads (${ STATE_EVIDENCE[ family ] })`;
		} else if ( ELEMENT_MODES.includes( family ) && ! readMode( family ) && cells.some( ( c ) => 'element-state' === c.axis && c.key.endsWith( ` ${ family }` ) && 'not-applicable' === c.status ) ) {
			na = `the surface was read for ${ family } at every width it is drawn and no element of it has a ${ family } look (the draft source's ${ family } rules belong to other elements of the component)`;
		}
		const how = na ? null : via[ family ]();
		return { surface, axis: 'vocabulary', key: family, status: na ? 'not-applicable' : how ? 'read' : 'missing', ...( na ? { reason: na } : how ? { via: how } : { reason: `the draft has a ${ family } state and no read of this sweep reaches it` } ), tokens: rows.length };
	} );
}

// The breakpoint cells of one surface: one per flip, from the signatures read at flip - 1 and at flip (`flipLedger`: the ledger of the flip run, the
// first state): each width from the first run that holds it, so a flip beside a fixed width reads its two widths from the two runs.
export function flipCells( surface, flips, ledgers ) {
	return flips.map( ( f ) => {
		const key = `${ f.flip }px`;
		const read = ( l, w ) => {
			const rd = ( l?.reads || [] )[ 0 ];
			return rd?.widths.includes( w ) ? rd.perWidth[ w ].signature : null;
		};
		const [ lo, hi ] = f.range ?? [ f.flip - 1, f.flip ];
		// The two widths may come from two runs (a flip width the fixed widths hold, and the one beside it the flip run reads).
		const at = ( w ) => ledgers.map( ( x ) => read( x, w ) ).find( Boolean ) ?? null;
		if ( at( lo ) && at( hi ) ) {
			const v = flipVerdict( at( lo ), at( hi ) );
			return { surface, axis: 'breakpoint', key, status: 'read', verdict: v.verdict, draftChanged: v.draftChanged, liveChanged: v.liveChanged, common: v.common };
		}
		const closed = ledgers.flatMap( ( x ) => ( x?.reads || [] )[ 0 ]?.closed || [] ).filter( ( c ) => [ lo, hi ].includes( c.width ) );
		return closed.length ? { surface, axis: 'breakpoint', key, status: 'not-applicable', reason: `the surface is not read at ${ closed.map( ( c ) => c.width ).join( ' and ' ) }px: ${ String( closed[ 0 ].reason ).slice( 0, 120 ) }` } : { surface, axis: 'breakpoint', key, status: 'missing', reason: `the surface was not read at ${ lo } and ${ hi }px` };
	} );
}

// The motion rows of one surface: a row per draft motion record whose element the surface draws. `records`: the inventory's animation records;
// `drawn`: the surface's template keys; `ledger`: the surface's ledger.json (its `paired` targets, its difference rows, its `motion` read).
// A CSS transition or animation record is checked on its paired element's transition-* and animation-* rows; a script or observer record is judged by the
// entrance read (ledger.motion) at surface level, since the sampler keys blocks by their words, not by the record's element.
const DECLARED = /^(?:css-transition|css-animation|transition|keyframes)$/;
export function motionCells( surface, { records, drawn, ledger, rootComponent = null } ) {
	const own = ( records || [] ).filter( ( r ) => {
		const ids = [ r.element?.template_tpl_id ].flat().filter( ( x ) => null != x );
		return ids.some( ( id ) => drawn.has( `${ r.element.dc }/${ id }` ) );
	} );
	const pairedKeys = new Set( ( ledger.paired || [] ).map( ( p ) => templateKeyOf( p.draftKey, rootComponent ) ).filter( Boolean ) );
	const motion = ledger.motion || {};
	const motionWidths = Object.keys( motion ).map( Number );
	return own.map( ( r ) => {
		const base = { surface, axis: 'motion', key: `${ r.id } ${ r.mechanism } ${ r.trigger?.type ?? '' }`.trim(), record: r.id, mechanism: r.mechanism, trigger: r.trigger?.type ?? null, duration_ms: r.duration_ms ?? null };
		if ( 'active' !== ( r.status ?? 'active' ) ) {
			return { ...base, status: 'not-applicable', reason: `the record's status is ${ r.status }` };
		}
		if ( DECLARED.test( String( r.mechanism ) ) ) {
			const ids = [ r.element?.template_tpl_id ].flat().filter( ( x ) => null != x ).map( ( id ) => `${ r.element.dc }/${ id }` );
			const keys = ids.filter( ( k ) => pairedKeys.has( k ) );
			if ( ! keys.length ) {
				return { ...base, status: 'missing', reason: 'no ledger target pairs this record\'s element, so its timing was not compared' };
			}
			const diffs = ( ledger.rows || [] ).filter( ( x ) => /^(?:transition|animation)/.test( x.key ) && keys.includes( templateKeyOf( x.draftKey, rootComponent ) ) );
			return { ...base, status: 'read', diffs: diffs.length, how: 'the paired element\'s transition and animation rows', ...( diffs.length ? { differences: diffs.slice( 0, 4 ).map( ( x ) => `${ x.key } ${ x.draft } -> ${ JSON.stringify( x.live ) }` ) } : {} ) };
		}
		if ( ! motionWidths.length ) {
			return { ...base, status: 'missing', reason: 'a script or observer motion: the run did not sample entrances (run with --motion)' };
		}
		const usable = motionWidths.filter( ( w ) => ! motion[ w ].error && motion[ w ].draftBlocks > 0 && motion[ w ].liveBlocks > 0 );
		if ( ! usable.length ) {
			return { ...base, status: 'missing', reason: 'the entrance sampler found no block drawn on both sides at any width' };
		}
		const rows = usable.flatMap( ( w ) => motion[ w ].rows );
		return { ...base, status: 'read', diffs: rows.length, how: `entrance sampling at ${ usable.join( ', ' ) }px, surface level`, ...( rows.length ? { differences: rows.slice( 0, 4 ).map( ( x ) => `${ x.key }: ${ x.draft } vs ${ x.live }` ) } : {} ) };
	} );
}

// The property cells of one surface: each property a named draft element paints that no stage of the run ledger decided (lib/run-ledger.mjs::runCoverage)
// is read when the clone compare reads it (`ledger.propsList`, or the element's box for a width or height) and missing when the compare does not; and
// each draft element that paints something and is read by no target is missing.
export const BOX_PROPS = [ 'width', 'height' ];
export function propertyCells( surface, ledger ) {
	const cov = ledger.run?.coverage;
	const out = [];
	if ( ! ledger.run ) {
		out.push( { surface, axis: 'property', key: 'run ledger', status: 'missing', reason: 'no run ledger file for this Fill run, so the coverage check of painted properties did not run' } );
	} else if ( cov ) {
		const looked = new Set( [ ...( ledger.propsList || [] ), ...BOX_PROPS ] );
		for ( const [ property, n ] of Object.entries( cov.byProperty || {} ) ) {
			const who = `${ n } named draft element${ 1 === n ? '' : 's' } paint${ 1 === n ? 's' : '' } ${ property }`;
			out.push( looked.has( property )
				? { surface, axis: 'property', key: property, status: 'read', diffs: ( ledger.rows || [] ).filter( ( r ) => r.key === property ).length, compared: `${ who }; no stage row of the run ledger decided it, and the clone compare reads it` }
				: { surface, axis: 'property', key: property, status: 'missing', reason: `${ who }; no stage row decided it and the clone compare does not read it` } );
		}
		cov.covered > 0 && out.push( { surface, axis: 'property', key: 'decided by a stage', status: 'read', diffs: 0, compared: `${ cov.covered } of ${ cov.pairs } painted properties of ${ cov.elements } named draft elements have a stage row` } );
	}
	for ( const u of ledger.unpaired || [] ) {
		( u.paints || [] ).length && out.push( { surface, axis: 'property', key: `unpaired ${ u.draftKey }`, status: 'missing', reason: `a draft element shown at ${ u.widths.join( ', ' ) }px paints ${ u.paints.join( ', ' ) } and no target reads it (stage ${ u.stage })` } );
	}
	out.push( { surface, axis: 'property', key: 'compared properties', status: 'read', diffs: ( ledger.rows || [] ).length, compared: `${ ledger.propsRead ?? '?' } properties on each paired element, per state and width` } );
	return out;
}

export const missingCells = ( cells ) => cells.filter( ( c ) => 'missing' === c.status );

// Counts per axis: { axis: { read, 'not-applicable', missing } }.
export function axisCounts( cells ) {
	const out = {};
	for ( const c of cells ) {
		( out[ c.axis ] ||= { read: 0, 'not-applicable': 0, missing: 0 } )[ c.status ]++;
	}
	return out;
}

// The short markdown summary of a matrix: the counts, the breakpoint list with SGS alignment and handling, the motion rows, the states, and every missing cell.
export function matrixMarkdown( m ) {
	const L = [];
	L.push( `# Sweep matrix: ${ m.client } ${ m.group }`, '', `Surfaces: ${ m.surfaces.join( ', ' ) }. Widths: ${ m.widths.join( ', ' ) }. Site ${ m.site }. ${ m.generated }.`, '' );
	L.push( '## Cells', '', '| Axis | Read | Not applicable | Missing |', '|---|---|---|---|' );
	for ( const [ axis, c ] of Object.entries( axisCounts( m.cells ) ) ) {
		L.push( `| ${ axis } | ${ c.read } | ${ c[ 'not-applicable' ] } | ${ c.missing } |` );
	}
	L.push( '', '## Surfaces', '', '| Surface | Kind | Drawn from | Status |', '|---|---|---|---|' );
	m.surfaceRows.forEach( ( s ) => L.push( `| ${ s.surface } | ${ s.kind } | ${ s.from } | ${ s.status }${ s.reason ? `: ${ s.reason }` : '' } |` ) );
	L.push( '', '## Breakpoints', '', `SGS device switch points: ${ SGS_TIERS.join( ', ' ) }px (plugins/sgs-blocks/src/utils/breakpoints.js).`, '', '| Flip | Sources | On a tier | Route handled it | Clone flips with the draft (per surface) |', '|---|---|---|---|---|' );
	for ( const b of m.breakpoints ) {
		const kinds = [ ...new Set( b.sources.map( ( s ) => s.kind ) ) ].join( ', ' );
		const v = m.cells.filter( ( c ) => 'breakpoint' === c.axis && c.key === `${ b.flip }px` ).map( ( c ) => `${ c.surface } ${ c.verdict ?? c.status }` ).join( '; ' );
		L.push( `| ${ b.flip }px${ b.range[ 1 ] - b.range[ 0 ] > 1 ? ` (in ${ b.range[ 0 ] }-${ b.range[ 1 ] })` : '' } | ${ kinds } (${ b.sources.length }) | ${ b.aligned ? 'yes' : `no: ${ b.distance > 0 ? '+' : '' }${ b.distance }px from ${ b.tier }` } | ${ b.handled.how } | ${ v } |` );
	}
	L.push( '', '## States read', '', '| Surface | State | Widths read | Differences per width |', '|---|---|---|---|' );
	for ( const s of m.stateSummary ) {
		L.push( `| ${ s.surface } | ${ s.state } | ${ s.widths.join( ', ' ) || '-' } | ${ s.diffs.map( ( d ) => `${ d.width }:${ d.diffs }` ).join( ' ' ) } |` );
	}
	L.push( '', '## Vocabulary states', '', '| Surface | Applicable | Read | Not applicable |', '|---|---|---|---|' );
	for ( const [ surface, v ] of Object.entries( m.vocabulary ) ) {
		L.push( `| ${ surface } | ${ v.applicable } | ${ v.read } | ${ v.notApplicable.join( ', ' ) } |` );
	}
	L.push( '', '## Motion rows', '', '| Surface | Record | Mechanism | Trigger | Status | Differences |', '|---|---|---|---|---|---|' );
	m.cells.filter( ( c ) => 'motion' === c.axis ).forEach( ( c ) => L.push( `| ${ c.surface } | ${ c.record } | ${ c.mechanism } | ${ c.trigger ?? '' } | ${ c.status } | ${ c.diffs ?? c.reason ?? '' } |` ) );
	const miss = missingCells( m.cells );
	L.push( '', `## Missing cells (${ miss.length })`, '' );
	miss.forEach( ( c ) => L.push( `- ${ c.surface } / ${ c.axis } / ${ c.key }${ c.width ? ` @ ${ c.width }` : '' }: ${ c.reason }` ) );
	return `${ L.join( '\n' ) }\n`;
}
