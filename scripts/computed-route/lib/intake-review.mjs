// The intake review (Spec 48 FR-48-17, Appendix C "Intake record" `review` and "Review marks"), optional for Bean.
// review.md is generated from intake.json; Bean ticks a section's "Accept all" box and writes a mark only in the Mark
// cell of a row he wants changed. A row's own mark beats Accept all; a flag row left blank is `accept-flagged` and a
// not-a-defect row left blank is `not-a-defect` (Appendix C calls each "the default"); every other row needs Accept all
// or its own mark, notices included (Appendix C gives notices the one value `noted`), unless the apply runs with
// `--go-through`.
//
// `--go-through` (applyReview `goThrough`, Bean 2026-11-18: "a clone goes through by default"): a row with no mark of
// its own and no Accept all takes its proposal as its mark, the value its section's Accept all would give it, recorded
// as `by: 'go-through'` so a report lists the defaults apart from Bean's marks. A row with nothing to take (`open`) is
// not marked and does not block: it is listed with what the route does with it downstream.
//
// Content hash: SHA-256 of a canonical (sorted-key) JSON of HASH_FIELDS[rowType] plus `draftId`, so a mark carries
// across an identical re-export and is dropped when what the row shows changes. Proposal noise (confidence, scores,
// "why" text, source locations, screenshots) is never hashed. Defect and missing-feature rows hash every field except
// VOLATILE ones.
//
// Row IDs: `|`, a backtick, CR and LF would break the review table, so each is written as %7C, %60, %0D or %0A, and
// a row ID that is still not unique gains `#<n>`; review.md and intake.review both hold the written form.
//
// Notices come from `intake.notices` ({ prose: commandLikeLines rows, blockedHosts: sandbox blocked rows }).
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { isUnwiredEntry } from './intake-defects-static.mjs';
import { effectRows } from './motion-behaviours.mjs';
import { templateOf, EFFECT_TEMPLATE } from './motion-behaviour-settings.mjs';
import { skeletonMissing } from './intake-missing.mjs';

export const ROW_TYPES = [ 'page-map', 'catalogue', 'palette-role', 'site-info', 'flag', 'draft-defect', 'not-a-defect', 'missing-feature', 'effect', 'skeleton-block', 'inventory-diff', 'notice' ];
export const SECTION_TITLES = {
	'page-map': 'Page map', catalogue: 'Draft catalogue', 'palette-role': 'Palette roles', 'site-info': 'Site Info', flag: 'Flags', 'draft-defect': 'Draft defects', 'not-a-defect': 'Not defects: unwired code',
	'missing-feature': 'Missing features', effect: 'Script effects', 'skeleton-block': 'Skeleton block choices', 'inventory-diff': 'Inventory diffs', notice: 'Notices',
};

const SLUG = /^[a-z0-9-]+$/;
const BLOCK = /^[a-z0-9-]+\/[a-z0-9-]+$/;
// postType and collection take exactly the values data/page-map.schema.json's enums allow (read once), so a mark can
// never set a value the page map itself refuses, nor refuse one it allows.
const PAGE_ROW = JSON.parse( fs.readFileSync( path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'data', 'page-map.schema.json' ), 'utf8' ) ).items.properties;
const oneOf = ( values ) => ( { test: ( v ) => values.includes( v ) } );
const PAGE_FIELDS = { route: null, slug: SLUG, title: null, parent: null, template: null, postType: oneOf( PAGE_ROW.postType.enum ), collection: oneOf( PAGE_ROW.collection.enum ) };

// The mark vocabulary per row type, in Appendix C order; the first entry is what "Accept all" sets. A pattern entry's
// `check` returns null for a sound mark or the reason it is refused.
export const MARKS = {
	'page-map': [ { value: 'accept' }, { shape: 'edit:<field>=<value>', re: /^edit:([A-Za-z]+)=(.*)$/, check: ( m ) => {
		if ( ! ( m[ 1 ] in PAGE_FIELDS ) ) {
			return `"${ m[ 1 ] }" is not an editable page-map field (${ Object.keys( PAGE_FIELDS ).join( ', ' ) })`;
		}
		const re = PAGE_FIELDS[ m[ 1 ] ];
		return re && ! re.test( m[ 2 ] ) ? `"${ m[ 2 ] }" is not a valid ${ m[ 1 ] }` : null;
	} }, { value: 'drop' } ],
	'palette-role': [ { value: 'accept' }, { shape: 'role:<slug>[,<slug>...]', re: /^role:(.+)$/, check: ( m ) => {
		// One draft colour can fill several slugs (Spec 48 FR-33-2: role:heading,accent-text,section-text); every part is a slug.
		const parts = m[ 1 ].split( ',' ).map( ( s ) => s.trim() );
		const bad = parts.find( ( s ) => ! SLUG.test( s ) );
		if ( undefined !== bad ) {
			return `"${ bad }" is not a slug`;
		}
		const twice = parts.find( ( s, i ) => parts.indexOf( s ) !== i );
		return undefined === twice ? null : `"${ twice }" is named twice`;
	} }, { value: 'one-off' } ],
	// A draft catalogue row (FR-48-92): a product the site build makes (`drop` keeps it off the site) or a gap row, read and accepted.
	catalogue: [ { value: 'accept' }, { value: 'drop' } ],
	'site-info': [ { value: 'accept' }, { shape: 'edit:<value>', re: /^edit:(.*)$/, check: ( m ) => ( m[ 1 ].trim() ? null : 'the edited value is empty' ) }, { value: 'drop' } ],
	flag: [ { value: 'accept-flagged' }, { value: 'not-flagged' } ],
	'draft-defect': [ { value: 'accept' }, { value: 'render-wins' } ],
	'not-a-defect': [ { value: 'not-a-defect' }, { value: 'defect' } ],
	'missing-feature': [ { shape: 'map:<block>', re: /^map:(.+)$/, check: ( m ) => ( BLOCK.test( m[ 1 ] ) ? null : `"${ m[ 1 ] }" is not a block name` ) }, { value: 'difference' }, { value: 'build' },
		{ shape: 'gap:<wave>', re: /^gap:(.*)$/, check: ( m ) => ( m[ 1 ].trim() ? null : 'the wave is empty' ) } ],
	// A script-driven effect the recogniser (lib/motion-behaviours.mjs, FR-48-77) maps to an SGS effect: `accept` writes it where the skeleton put the element, `block:<slug>` writes it on that block instead, `custom-css` writes the effect's CSS equivalent into the Custom CSS of the block that draws the element (Bean 2026-11-01, lib/effect-css-equivalent.mjs; proposed for an effect no SGS effect expresses when a CSS equivalent exists), `difference` records the effect as a deliberate difference and writes nothing.
	effect: [ { value: 'accept' }, { shape: 'block:<slug>', re: /^block:(.+)$/, check: ( m ) => ( BLOCK.test( m[ 1 ] ) ? null : `"${ m[ 1 ] }" is not a block name` ) }, { value: 'custom-css' }, { value: 'difference' } ],
	'skeleton-block': [ { value: 'accept' }, { shape: 'block:<slug>', re: /^block:(.+)$/, check: ( m ) => ( BLOCK.test( m[ 1 ] ) ? null : `"${ m[ 1 ] }" is not a block name` ) }, { value: 'remove' } ],
	'inventory-diff': [ { value: 'ours' }, { value: 'theirs' } ],
	notice: [ { value: 'noted' } ],
};

// Row types whose blank Mark cell takes the first value (Appendix C calls it "the default" for both).
export const DEFAULTED = [ 'flag', 'not-a-defect' ];

// Rows with no proposal to take, by cause: why nothing could be taken and what each later stage does with the row
// (the downstream text is read from those stages' code: lib/skeleton-propose.mjs, lib/intake-missing.mjs,
// theme-extractor/confirmed_palette.py, plugins/sgs-blocks/scripts/site_info_intake.py).
export const OPEN_CAUSES = {
	'skeleton-unresolved': {
		why: 'no block fits this element and no finaliser pick answered it',
		downstream: 'the skeleton writer builds nothing for this element or anything inside it (lib/skeleton-propose.mjs::proposeSkeleton returns no node and records the row as unresolved), so the built page lacks it; the same element is a missing-feature row (lib/intake-missing.mjs), which is only a record; no later stage refuses a run for it, and a finaliser pick or a block:<slug> mark in a later apply builds it',
	},
	'site-info-empty': {
		why: 'the draft gave this Site Info key no value',
		downstream: 'site_info_intake.py::read_intake refuses a row that is unmarked or holds no text (reasons "not marked in review", "row holds no text value") and provision-site-info-from-draft.py prints it as not applied, so nothing is written for this key and it keeps the value the site already holds',
	},
	'site-info-refused': {
		why: 'intake refused the proposed Site Info value (it failed its shape check)',
		downstream: 'site_info_intake.py::_value_for refuses a row with `valid: false` even when it is marked accept (reason "intake refused it"), so the value is never written and provision-site-info-from-draft.py prints the row as not applied; the key keeps the value the site already holds',
	},
	'missing-no-block': {
		why: 'no SGS block or tracked gap is proposed for this missing feature',
		downstream: 'no stage reads a missing-feature mark: the row stays in intake.json missingFeatures and review.md as a record and nothing is built for it (a row that came from a skeleton element is the unresolved skeleton row of that element, whose subtree the skeleton leaves out)',
	},
};

export const markShapes =( rowType ) => MARKS[ rowType ].map( ( m ) => m.value ?? m.shape );

// null when `mark` is one of the row type's values, else why it is refused.
export function markProblem( rowType, mark ) {
	for ( const m of MARKS[ rowType ] || [] ) {
		if ( m.value === mark ) {
			return null;
		}
		const hit = m.re?.exec( mark );
		if ( hit ) {
			return m.check( hit );
		}
	}
	return `not a ${ rowType } mark (${ markShapes( rowType ).join( ', ' ) })`;
}

export const HASH_FIELDS = {
	'page-map': [ 'route', 'slug', 'title', 'parent', 'template', 'postType', 'collection', 'menus', 'flags' ],
	catalogue: [ 'draftId', 'name', 'type', 'price', 'variations', 'address', 'kind', 'detail' ],
	'palette-role': [ 'token', 'hex', 'role', 'roles' ],
	'site-info': [ 'key', 'value', 'normalised' ],
	flag: [ 'kind', 'text', 'url' ],
	'not-a-defect': [ 'censusId', 'why', 'note' ],
	// What a diff row states, never its `text` or row ID (both name record IDs, which renumber across a re-export).
	'inventory-diff': [ 'draftId', 'field', 'ours', 'theirs' ],
	effect: [ 'record', 'effect', 'kind', 'unmapped' ],
	'skeleton-block': [ 'surface', 'key', 'tag', 'words', 'block', 'action' ], // action only when it removes or absorbs
	notice: [ 'kind', 'file', 'text', 'host', 'reasons' ],
};
export const VOLATILE = [ 'rowId', 'confidence', 'score', 'scores', 'why', 'reason', 'location', 'source', 'sources', 'screenshots', 'snippet', 'candidates', 'low', 'ms' ];

const canonical = ( v ) => {
	if ( Array.isArray( v ) ) {
		return `[${ v.map( canonical ).join( ',' ) }]`;
	}
	if ( v && 'object' === typeof v ) {
		return `{${ Object.keys( v ).sort().filter( ( k ) => undefined !== v[ k ] ).map( ( k ) => `${ JSON.stringify( k ) }:${ canonical( v[ k ] ) }` ).join( ',' ) }}`;
	}
	return JSON.stringify( v ?? null );
};
export const sha = ( s ) => crypto.createHash( 'sha256' ).update( s ).digest( 'hex' );

export function contentHash( rowType, row, draftId ) {
	const fields = HASH_FIELDS[ rowType ] || Object.keys( row ).filter( ( k ) => ! VOLATILE.includes( k ) );
	return sha( canonical( { draftId, ...Object.fromEntries( fields.map( ( k ) => [ k, row[ k ] ] ) ) } ) );
}

const text = ( v ) => ( null === v || undefined === v ? '' : 'string' === typeof v ? v : canonical( v ) );
const describe = ( r ) => text( r.text ?? r.summary ?? r.line ?? r.what ?? r.title ?? r.description ?? Object.fromEntries( Object.entries( r ).filter( ( [ k ] ) => ! VOLATILE.includes( k ) && 'draftId' !== k ) ) );
const unique = ( list ) => {
	const seen = new Map();
	return list.map( ( r ) => {
		const n = ( seen.get( r.rowId ) || 0 ) + 1;
		seen.set( r.rowId, n );
		return 1 === n ? r : { ...r, rowId: `${ r.rowId }#${ n }` };
	} );
};

// Why a skeleton or missing-feature row needs Bean's judgement rather than a glance (null: a confident proposal Accept
// all covers). Skeleton: the finaliser agent picked it, no block fits, or its confidence is low. Missing feature: it is
// on the main flow, or it proposes no block (Accept all cannot mark it).
export const NEEDS_ORDER = [ 'agent-pick', 'unresolved', 'low', 'main-flow', 'no-block' ];
// The cause that settled a skeleton row, for grouping the review by cause (Spec 48 FR-48-6): the client's built post or
// the standing rule (lib/skeleton-rules.mjs), with its reason; {} for a row the scoring proposed.
const causeOf = ( r ) => {
	if ( r.builtPost ) {
		return { cause: `built post ${ r.builtPost.postType } ${ r.builtPost.postId }`, causeReason: `the client already built this surface (${ r.builtPost.title || r.builtPost.postType } on ${ r.builtPost.site })` };
	}
	return r.rule && 'agent' !== r.finalisedBy ? { cause: `rule ${ r.rule }`, causeReason: r.reason || '' } : {};
};
const skeletonNeeds = ( r ) => ( 'agent' === r.finalisedBy ? 'agent-pick' : 'unresolved' === r.action ? 'unresolved' : r.low ? 'low' : null );
const proposalText = ( r ) => ( r.block ? `block:${ r.block }` : r.action && 'unresolved' !== r.action ? r.action : 'no block' );
const skeletonNote = ( r ) => ( 'agent' === r.finalisedBy
	? `agent pick ${ r.confidence ?? '?' }: ${ r.reason ?? '' }; was ${ proposalText( r.original || {} ) } ${ r.original?.confidence ?? '' }`.trim()
	: [ r.confidence, r.reason ].filter( ( x ) => null != x && '' !== x ).join( ': ' ) );

// The not-a-defect entries (FR-48-34) listed one per review row: dead code of the unwired kind (its `deadKind`, or for
// an older record without one lib/intake-defects-static.mjs::isUnwired over its note), each with a stable
// `not-defect:<censusId>` row ID.
export const unwiredRows = ( intake ) => unique( ( intake.notDefects || [] ).filter( isUnwiredEntry )
	.map( ( r ) => ( { ...r, rowId: `not-defect:${ r.censusId ?? r.draftId }` } ) ) );

// The reason cell of every not-a-defect row: what unwired code is, for handlers, ref callbacks, timers and fields alike.
export const UNWIRED_NOTE = 'unwired: nothing live reaches it (a handler, ref callback, timer or observer under a renderVals key no template binding names, or a guard field nothing live writes); a misspelled binding or field name reads the same';

// The counted label of a dead-code kind other than unwired.
const DEAD_LABEL = { 'constant-guard': 'dead-code (constant guard)', 'data-gated': 'dead-code (data-gated)' };

// One header line counting every other not-a-defect entry per reason (constant-guard and data-gated dead code, prop
// variants, prototype-only and the rest), which review.md does not list row by row.
export function notDefectLine( intake ) {
	const counts = new Map();
	( intake.notDefects || [] ).forEach( ( r ) => {
		const key = 'dead-code' === r.why ? ( isUnwiredEntry( r ) ? null : DEAD_LABEL[ r.deadKind ] ?? DEAD_LABEL[ 'constant-guard' ] ) : r.why;
		key && counts.set( key, ( counts.get( key ) || 0 ) + 1 );
	} );
	const list = [ ...counts ].sort( ( a, b ) => ( a[ 0 ] < b[ 0 ] ? -1 : 1 ) ).map( ( [ k, n ] ) => `${ k } ${ n }` );
	return `Not defects counted, not listed: ${ list.length ? list.join( ', ' ) : 'none' }.`;
}

// The flat review rows of an intake record, section by section: { rowId, rowType, draftId, contentHash, shows,
// proposed, note, acceptAll, needs } where `acceptAll` is the mark the section's Accept all gives the row (null when
// the first value needs a block the row does not propose) and `needs` is skeletonNeeds' or the missing-feature reason
// (undefined for the other row types, whose every row is read).
const ID_ESCAPES = { '|': '%7C', '`': '%60', '\r': '%0D', '\n': '%0A' };
export const safeRowId = ( id ) => String( id ).replace( /[|`\r\n]/g, ( c ) => ID_ESCAPES[ c ] );

// The fact record's template (lib/motion-behaviour-settings.mjs::templateOf) from a facts.json path; when that file is absent
// (it is gitignored: CI and a fresh clone have none), the committed cut beside it, build/intake/effect-template.json
// (lib/motion-behaviour-settings.mjs::effectTemplateOf, written with facts.json), so the review is a function of committed
// files; null when neither exists. The effect rows read it: a behaviour recognised from the element it targets (the
// open-status dot pulse, the pinned timeline, a pin's progress bar) cannot be found without it.
export function factTemplate( file ) {
	if ( ! file ) {
		return null;
	}
	if ( fs.existsSync( file ) ) {
		return templateOf( JSON.parse( fs.readFileSync( file, 'utf8' ) ) );
	}
	const cut = path.join( path.dirname( file ), EFFECT_TEMPLATE );
	return fs.existsSync( cut ) ? JSON.parse( fs.readFileSync( cut, 'utf8' ) ) : null;
}

// The warning a review read without the fact record's template carries (renderReview prints it under the title, the intake
// run logs it), so the missing effect rows are never silent. It is not a row: facts.json is gitignored, so a review rendered
// on a checkout without it must still apply.
export const NO_FACTS_NOTICE = `Warning: the fact record (build/intake/facts.json) was not read, so the script effects recognised from the draft's template (the open-status dot pulse, the pinned timeline, a pin's progress bar) are missing from Script effects: run intake --facts, then render the review again`;

// Whether an intake's script effects were read without the fact record's template (NO_FACTS_NOTICE applies).
export const missingFacts = ( intake, template ) => ( intake?.inventory?.animations?.records || [] ).length > 0 && ! template?.elements;

// A catalogue gap's row ID names the gap by what it states, never by its place in the gap list: its product, its kind and
// the first 8 hex digits of the SHA-256 of its detail (`catalogue-gap:<draftId>:<kind>:<hash>`). A gap added, removed or
// reordered by a re-run leaves every other gap's ID, and so its mark, where it was; a gap whose detail changes is a new
// row (its content hash, which holds the detail, changes too), and the old row's mark is listed as not carried.
export const gapRowId = ( g ) => `catalogue-gap:${ g.draftId }:${ g.kind }:${ sha( String( g.detail ?? '' ) ).slice( 0, 8 ) }`;

// `template`: the fact record's template (factTemplate); the effect rows are read with it.
export function reviewRows( intake, { template = null } = {} ) {
	const out = [];
	const taken = new Set();
	const rowIdOf = ( id ) => {
		const base = safeRowId( id );
		let n = 1;
		let next = base;
		while ( taken.has( next ) ) {
			n++;
			next = `${ base }#${ n }`;
		}
		taken.add( next );
		return next;
	};
	const add = ( rowType, row, draftId, shows, proposed = '', note = '', acceptAll = MARKS[ rowType ][ 0 ].value, needs = undefined, extra = {} ) => out.push( {
		rowId: rowIdOf( row.rowId ), rowType, draftId: String( draftId ?? '' ), contentHash: contentHash( rowType, row, draftId ), shows, proposed, note, acceptAll, ...( undefined === needs ? {} : { needs } ), ...extra,
	} );
	unique( ( intake.pageMap || [] ).map( ( r ) => ( { ...r, rowId: `page:${ r.postType }:${ r.slug }` } ) ) ).forEach( ( r ) => add( 'page-map', r, r.route ?? r.slug,
		`${ r.route ?? '(no route)' } → ${ r.title } (${ r.postType }, ${ r.collection }${ r.template ? `, ${ r.template }` : '' })`,
		`${ r.parent ? `${ r.parent }/` : '' }${ r.slug }`,
		[ ...( r.menus || [] ).map( ( m ) => `${ m.menu } #${ m.position }` ), ...( r.flags || [] ) ].join( ', ' ) ) );
	// FR-48-92: one row per draft catalogue product and one per catalogue gap.
	( intake.catalogue?.products || [] ).forEach( ( r ) => add( 'catalogue', { ...r, rowId: `catalogue:${ r.draftId }` }, r.draftId, `${ r.name } (${ r.type }, from £${ r.price }${ r.variations ? `, ${ r.variations } variations` : '' }${ r.image ? '' : ', no image' })`, r.address ) );
	( intake.catalogue?.gaps || [] ).forEach( ( g ) => add( 'catalogue', { ...g, rowId: gapRowId( g ) }, g.draftId, `gap (${ g.kind }) ${ g.draftId }`, 'recorded, not built', g.detail ) );
	( intake.palette?.rows || [] ).forEach( ( r ) => add( 'palette-role', r, r.token, `${ r.token } ${ r.hex }`, r.roles?.length > 1 ? `role:${ r.roles.join( ',' ) }` : r.role ? `role:${ r.role }` : 'no slug (one-off)', [ r.confidence, r.why ].filter( Boolean ).join( ': ' ) ) );
	( intake.siteInfo?.rows || [] ).forEach( ( r ) => add( 'site-info', r, r.key, `${ r.key }: ${ text( r.value ) }`, text( r.normalised ), ( r.sources || [] ).map( ( s ) => s.draftId || s.location ).filter( Boolean ).join( ', ' ), undefined, undefined,
		! text( r.value ).trim() ? { open: OPEN_CAUSES[ 'site-info-empty' ] } : false === r.valid ? { open: { ...OPEN_CAUSES[ 'site-info-refused' ], why: `${ OPEN_CAUSES[ 'site-info-refused' ].why }: ${ r.reason || 'failed shape validation' }` } } : {} ) );
	( intake.flags || [] ).forEach( ( r ) => add( 'flag', r, r.draftId, `${ r.kind }: ${ r.text ?? r.url ?? '' }`, 'accept-flagged', r.why || '' ) );
	( intake.draftDefects || [] ).forEach( ( r ) => add( 'draft-defect', r, r.draftId, describe( r ), text( r.proposed ?? r.intent ?? 'build the code\'s intent' ), text( r.why ?? r.reason ) ) );
	unwiredRows( intake ).forEach( ( r ) => add( 'not-a-defect', r, r.draftId, `${ r.censusId ?? r.draftId } ${ text( r.note ) }`, 'not-a-defect', UNWIRED_NOTE ) );
	// A missing feature the skeleton raised is listed while the record's own skeleton still leaves its element without a
	// block (lib/intake-missing.mjs::skeletonMissing over that element's rows): a later skeleton re-run that settles the
	// element (a block, absorbed or removed) leaves the earlier row behind in missingFeatures.
	const skRows = Object.values( intake.skeletons || {} ).flatMap( ( s ) => s.rows || [] );
	const settled = ( m ) => {
		const own = 'skeleton' === m.from && m.key ? skRows.filter( ( r ) => r.key === m.key ) : [];
		return own.length > 0 && ! skeletonMissing( own ).length;
	};
	( intake.missingFeatures || [] ).filter( ( r ) => ! settled( r ) ).forEach( ( r ) => {
		const block = r.block ?? r.proposedBlock ?? null;
		// A seen-but-unsupported row (clone coverage, or a head item lib/intake-head.mjs does not clone) is a tracked gap:
		// Accept all marks it with its Phase 4 wave, or `difference` when Bean excluded the capability (Bean, 2026-10-18);
		// one the map does not hold is read.
		const tracked = [ 'coverage', 'head' ].includes( r.from ) ? ( r.wave ? `gap:${ r.wave }` : r.excluded ? 'difference' : null ) : null;
		const acceptAll = tracked ?? ( block && BLOCK.test( block ) ? `map:${ block }` : null );
		add( 'missing-feature', r, r.draftId, describe( r ), tracked ?? ( block ? `map:${ block }` : 'no block proposed' ), text( r.why ?? r.reason ), acceptAll, r.mainFlow ? 'main-flow' : acceptAll ? null : 'no-block', acceptAll ? {} : { open: OPEN_CAUSES[ 'missing-no-block' ] } );
	} );
	// FR-48-77: one row per script-driven effect the recogniser maps to an SGS effect, and one per script effect no SGS effect expresses.
	effectRows( intake.inventory?.animations?.records, { template } ).forEach( ( r ) => add( 'effect', r, r.draftId, r.text, r.unmapped ? ( r.cssEquivalent ? 'custom-css' : 'difference' ) : 'accept', r.unmapped ? 'a Spec 38 gap: ' + r.unmapped + ( r.cssEquivalent ? '; its CSS equivalent is written to the Custom CSS of the block that draws it' : '' ) : '', r.unmapped ? ( r.cssEquivalent ? 'custom-css' : 'difference' ) : 'accept' ) );
	const sk = intake.skeletons || {};
	( Array.isArray( sk ) ? sk : Object.entries( sk ).map( ( [ surface, s ] ) => ( { surface, ...s } ) ) ).forEach( ( s ) => ( s.rows || [] ).forEach( ( r ) => add( 'skeleton-block',
		{ surface: s.surface, ...r, action: r.action && 'unresolved' !== r.action ? r.action : undefined, rowId: r.rowId || `skeleton:${ s.surface }:${ r.key }` }, r.key,
		`${ s.surface } ${ r.key } <${ r.tag ?? '?' }>${ r.words ? ` "${ text( r.words ) }"` : '' }`, proposalText( r ), skeletonNote( r ), MARKS[ 'skeleton-block' ][ 0 ].value, skeletonNeeds( r ), { ...causeOf( r ), ...( ! r.block && ( ! r.action || 'unresolved' === r.action ) ? { open: OPEN_CAUSES[ 'skeleton-unresolved' ] } : {} ) } ) ) );
	( intake.inventory?.diff || [] ).forEach( ( r ) => add( 'inventory-diff', { ...r, rowId: r.rowId || `inventory:${ r.draftId }` }, r.draftId, describe( r ), 'ours', text( r.why ?? r.reason ) ) );
	( intake.notices?.prose || [] ).forEach( ( r ) => add( 'notice', { kind: 'prose', file: r.file, text: r.text, rowId: `notice:${ r.rowId }` }, `${ r.file }:${ r.line }`, `${ r.file }:${ r.line } ${ r.text }`, 'noted', r.why || '' ) );
	const hosts = new Map();
	( intake.notices?.blockedHosts || [] ).forEach( ( b ) => {
		const h = b.host || b.url;
		hosts.set( h, [ ...( hosts.get( h ) || [] ), b ] );
	} );
	[ ...hosts ].forEach( ( [ host, list ] ) => {
		const reasons = [ ...new Set( list.map( ( b ) => b.reason ) ) ].sort();
		const urls = [ ...new Set( list.map( ( b ) => b.url ) ) ].sort();
		add( 'notice', { kind: 'host', host, reasons, rowId: `notice:host:${ host }` }, host, `request to ${ host } blocked (${ urls.length } URL${ 1 === urls.length ? '' : 's' }, first ${ urls[ 0 ] })`, 'noted', reasons.join( ', ' ) );
	} );
	return out;
}

const cell = ( v ) => String( v ?? '' ).replace( /\r?\n/g, ' ' ).replace( /\|/g, '\\|' ).trim();
const byId = ( a, b ) => ( a.rowId < b.rowId ? -1 : a.rowId > b.rowId ? 1 : 0 );
const ordered = ( rows, changed ) => [ ...rows.filter( ( r ) => changed.has( r.rowId ) ).sort( byId ), ...rows.filter( ( r ) => ! changed.has( r.rowId ) ).sort( byId ) ];
const rank = ( r, changed ) => ( changed.has( r.rowId ) ? -1 : NEEDS_ORDER.indexOf( r.needs ) );
// Rows needing judgement (changed first, then NEEDS_ORDER, each by row ID) and the confident rest (by row ID).
const splitByNeed = ( rows, changed ) => [
	rows.filter( ( r ) => changed.has( r.rowId ) || r.needs ).sort( ( a, b ) => rank( a, changed ) - rank( b, changed ) || byId( a, b ) ),
	rows.filter( ( r ) => ! changed.has( r.rowId ) && ! r.needs ).sort( byId ),
];
const SPLIT = new Set( [ 'skeleton-block', 'missing-feature' ] );

// The skeleton rows grouped by cause, never by page: [ [ heading, rows ] ]. First the rows changed since the last export
// (`changed`, a Set of row IDs: they lost their mark), then the rows still needing Bean's judgement, by what they need (NEEDS_ORDER) and the block proposed; then each standing rule and built post with its
// reason, so one rule's rows are approved together; then the confident scored proposals.
export function byCause( rows, changed = new Set() ) {
	const groups = new Map();
	const put = ( key, order, heading, r ) => {
		const g = groups.get( key ) || groups.set( key, { order, heading, list: [] } ).get( key );
		g.list.push( r );
		// The heading takes the rule's own reason: the first row stating it, not a row absorbed into another or one
		// whose reason the cross-surface collapse prefixed.
		heading && ( ! g.heading || g.heading.endsWith( ': ' ) ) && ( g.heading = heading );
	};
	for ( const r of rows ) {
		if ( changed.has( r.rowId ) ) {
			put( '-', '-', 'Changed since the last export', r );
		} else if ( r.needs ) {
			put( `0 ${ NEEDS_ORDER.indexOf( r.needs ) } ${ r.proposed }`, `0 ${ NEEDS_ORDER.indexOf( r.needs ) } ${ r.proposed }`, `Needs a decision (${ r.needs }): ${ r.proposed }`, r );
		} else if ( r.cause ) {
			const reason = String( r.causeReason ?? '' ).replace( /^\d+ copies of one template element(?: on \d+ surfaces)?; /, '' );
			put( `1 ${ r.cause }`, `1 ${ r.cause }`, /^drawn by /.test( reason ) ? `Settled by ${ r.cause }: ` : `Settled by ${ r.cause }: ${ cell( reason.replace( /\|/g, '/' ) ) }`, r );
		} else {
			put( '2', '2', CONFIDENT_HEADING, r );
		}
	}
	const sorted = [ ...groups.values() ].sort( ( a, b ) => ( a.order < b.order ? -1 : a.order > b.order ? 1 : 0 ) );
	// A group whose every row is absorbed into another block states what absorbed means.
	return sorted.map( ( g ) => [ `${ g.heading.replace( /: $/, ': the block each sits in draws it (each row\'s reason names that block)' ) } (${ g.list.length })`, g.list ] );
}
export const CONFIDENT_HEADING = 'Confident proposals (Accept all covers these)';

// { total, read, confident, skeleton, missing }: rows Bean reads one by one versus the confident skeleton and
// missing-feature proposals that the section's Accept all covers without reading (a changed row is always read).
export function readingCounts( intake, changed = ( intake.review || [] ).filter( ( r ) => r.changed ).map( ( r ) => r.rowId ), { template = null } = {} ) {
	const ch = new Set( changed );
	const rows = reviewRows( intake, { template } );
	const confident = rows.filter( ( r ) => SPLIT.has( r.rowType ) && ! r.needs && ! ch.has( r.rowId ) );
	const by = ( t ) => confident.filter( ( r ) => r.rowType === t ).length;
	return { total: rows.length, read: rows.length - confident.length, confident: confident.length, skeleton: by( 'skeleton-block' ), missing: by( 'missing-feature' ) };
}
const TABLE_HEAD = [ '| Row | Shows | Proposed | Confidence or reason | Mark |', '|---|---|---|---|---|' ];
const readingLine = ( c ) => `Rows: ${ c.total }; ${ c.read } need reading, ${ c.confident } are confident proposals that Accept all covers (skeleton block choices ${ c.skeleton }, missing features ${ c.missing }).`;
const manifestHash = ( m ) => sha( canonical( m?.files || {} ) ).slice( 0, 16 );

// The marks written as go-through defaults (`by: 'go-through'`) that still belong to a row of the record.
export const GO_THROUGH = 'go-through';
const defaultedCount = ( intake, rows ) => {
	const live = new Set( rows.map( ( r ) => r.rowId ) );
	return ( intake.review || [] ).filter( ( e ) => GO_THROUGH === e.by && null !== e.mark && live.has( e.rowId ) ).length;
};
export const defaultsLine = ( n ) => `Taken by default: ${ n } row${ 1 === n ? '' : 's' } had no mark from Bean and took ${ 1 === n ? 'its' : 'their' } proposal (intake.mjs --apply-review --go-through; the Mark cell of such a row stays blank, and a mark Bean writes there overrides the default); rows with no proposal to take are listed in go-through-open.json.`;

// review.md's text with its one "Taken by default" line set to the record's count (removed when the count is 0), put
// after the title as renderReview puts it; nothing else in the file changes, so Bean's ticks and marks stay.
export function withDefaultsLine( markdown, intake, { template = null } = {} ) {
	const eol = markdown.includes( '\r\n' ) ? '\r\n' : '\n';
	const lines = markdown.split( /\r?\n/ );
	const at = lines.findIndex( ( l ) => l.startsWith( 'Taken by default:' ) );
	at >= 0 && lines.splice( at, '' === lines[ at + 1 ] ? 2 : 1 );
	const n = defaultedCount( intake, reviewRows( intake, { template } ) );
	if ( n ) {
		const top = lines[ 0 ]?.startsWith( '# ' ) ? ( '' === lines[ 1 ] ? 2 : 1 ) : 0;
		lines.splice( top, 0, defaultsLine( n ), '' );
	}
	return lines.join( eol );
}

// The Markdown of review.md. `changed` is the rowIds changed since the previous export (by default the review rows
// carryOver set `changed: true` on); they are listed first in their section (and surface) with a **changed** marker.
// The skeleton section is grouped by cause (byCause: the rows needing judgement by need and proposed block, then each
// standing rule or built post with its reason, then the confident proposals); in the missing-feature section the rows
// needing judgement come next (NEEDS_ORDER), then the confident rows under a `### Confident proposals (Accept all
// covers these)` sub-heading; the header states how
// many rows need reading. Marks already in intake.review (carried or applied before) show in the Mark cell.
// Byte-identical for identical input.
export function renderReview( intake, { changed = ( intake.review || [] ).filter( ( r ) => r.changed ).map( ( r ) => r.rowId ), template = null } = {} ) {
	const ch = new Set( changed );
	const marks = new Map( ( intake.review || [] ).map( ( r ) => [ r.rowId, r ] ) );
	const rows = reviewRows( intake, { template } );
	const taken = defaultedCount( intake, rows );
	const out = [ `# Intake review: ${ intake.client }`, '', ...( taken ? [ defaultsLine( taken ), '' ] : [] ), `Taken on ${ intake.takenOn }; manifest ${ intake.manifest?.schema_version ?? '?' }, files hash ${ manifestHash( intake.manifest ) }.`, '', ...( missingFacts( intake, template ) ? [ NO_FACTS_NOTICE, '' ] : [] ),
		'How to mark: put x in a section\'s `Accept all: [ ]` box to give every row the section\'s first mark; to mark one row differently, write its mark in that row\'s Mark cell (a row\'s own mark always beats Accept all). Flag rows left blank are accepted as flagged and not-a-defect rows left blank stay not defects; every other row needs Accept all or its own mark. Rows marked **changed** differ from the last export, lost their old mark and come first. Then run `node scripts/computed-route/intake.mjs --apply-review ' + intake.client + '`.', '',
		readingLine( readingCounts( intake, changed, { template } ) ), '',
		notDefectLine( intake ), '',
		'Marks per section (first value = Accept all):' ];
	ROW_TYPES.forEach( ( t ) => out.push( `- ${ SECTION_TITLES[ t ] }: ${ markShapes( t ).map( ( s ) => `\`${ s }\`` ).join( ', ' ) }` ) );
	const line = ( r ) => {
		const prior = marks.get( r.rowId );
		// A default mark (`by`) is not shown: the Mark cell holds only marks Bean wrote, so one he writes there always wins.
		const mark = prior && prior.contentHash === r.contentHash && ! ch.has( r.rowId ) && ! prior.by ? prior.mark : null;
		return `| \`${ r.rowId }\` | ${ ch.has( r.rowId ) ? '**changed** ' : '' }${ cell( r.shows ) } | ${ cell( r.proposed ) } | ${ cell( r.note ) } | ${ cell( mark ) } |`;
	};
	for ( const t of ROW_TYPES ) {
		const of = rows.filter( ( r ) => r.rowType === t );
		if ( ! of.length ) {
			continue;
		}
		out.push( '', `## ${ SECTION_TITLES[ t ] } (${ t })`, '', 'Accept all: [ ]' );
		if ( 'skeleton-block' === t ) {
			byCause( of, ch ).forEach( ( [ heading, list ] ) => out.push( '', `### ${ heading }`, '', ...TABLE_HEAD, ...ordered( list, ch ).map( line ) ) );
			continue;
		}
		for ( const [ name, list ] of [ [ null, of ] ] ) {
			if ( ! SPLIT.has( t ) ) {
				out.push( '', ...( name ? [ `### ${ name }`, '' ] : [] ), ...TABLE_HEAD, ...ordered( list, ch ).map( line ) );
				continue;
			}
			const [ judge, sure ] = splitByNeed( list, ch );
			judge.length && out.push( '', ...( name ? [ `### ${ name }`, '' ] : [] ), ...TABLE_HEAD, ...judge.map( line ) );
			sure.length && out.push( '', `### ${ name ? `${ name }: ` : '' }${ CONFIDENT_HEADING }`, '', ...TABLE_HEAD, ...sure.map( line ) );
		}
	}
	return `${ out.join( '\n' ) }\n`;
}

const splitRow = ( l ) => {
	const body = l.replace( /^\|/, '' ).replace( /(?<!\\)\|\s*$/, '' );
	return body.split( /(?<!\\)\|/ ).map( ( c ) => c.trim() );
};
const unquote = ( s ) => s.replace( /\\\|/g, '|' ).replace( /^`(.*)`$/, '$1' ).trim();

// Reads review.md back: { sections: { rowType: { acceptAll, exceptions: { rowId: mark } } }, rowMarks, rowSection
// (every rowId listed, with its section's type), problems }. Free text is allowed only before the first section;
// inside sections every line must be a heading, the Accept all line, a table line or blank.
export function parseReview( markdown ) {
	const sections = {};
	const rowMarks = {};
	const rowSection = {};
	const problems = [];
	let cur = null;
	markdown.split( /\r?\n/ ).forEach( ( raw, i ) => {
		const n = i + 1;
		const l = raw.trim();
		const h = /^##\s+(.*?)\s*$/.exec( l );
		if ( h && ! l.startsWith( '###' ) ) {
			const t = /\(([a-z-]+)\)$/.exec( h[ 1 ] )?.[ 1 ];
			if ( ! ROW_TYPES.includes( t ) ) {
				problems.push( `line ${ n }: section heading "${ l }" names no row type (${ ROW_TYPES.join( ', ' ) })` );
				cur = null;
				return;
			}
			if ( sections[ t ] ) {
				problems.push( `line ${ n }: the ${ t } section appears twice` );
			}
			cur = t;
			sections[ t ] = { acceptAll: null, exceptions: {}, line: n };
			return;
		}
		if ( ! cur || ! l || l.startsWith( '### ' ) ) {
			return;
		}
		if ( /^accept all\s*:/i.test( l ) ) {
			const m = /^accept all\s*:\s*\[\s*([xX]?)\s*\]$/i.exec( l );
			if ( ! m ) {
				problems.push( `line ${ n }: "${ l }" is not "Accept all: [ ]" or "Accept all: [x]"` );
			} else if ( null !== sections[ cur ].acceptAll ) {
				problems.push( `line ${ n }: a second Accept all line in the ${ cur } section` );
			} else {
				sections[ cur ].acceptAll = !! m[ 1 ];
			}
			return;
		}
		if ( ! l.startsWith( '|' ) ) {
			problems.push( `line ${ n }: unrecognised line in the ${ cur } section: "${ l }"` );
			return;
		}
		if ( /^\|[\s|:-]+$/.test( l ) ) {
			return;
		}
		const cells = splitRow( l );
		if ( 5 !== cells.length ) {
			problems.push( `line ${ n }: a table row needs 5 cells (Row, Shows, Proposed, Confidence or reason, Mark), found ${ cells.length }` );
			return;
		}
		if ( 'Row' === cells[ 0 ] ) {
			return;
		}
		const id = unquote( cells[ 0 ] );
		if ( ! id ) {
			problems.push( `line ${ n }: a table row has no row ID` );
			return;
		}
		if ( id in rowSection ) {
			problems.push( `line ${ n }: row ${ id } is listed twice` );
			return;
		}
		rowSection[ id ] = cur;
		const mark = unquote( cells[ 4 ] );
		if ( mark ) {
			rowMarks[ id ] = mark;
			sections[ cur ].exceptions[ id ] = mark;
		}
	} );
	for ( const [ t, s ] of Object.entries( sections ) ) {
		if ( null === s.acceptAll ) {
			problems.push( `line ${ s.line }: the ${ t } section has no "Accept all: [ ]" line` );
			s.acceptAll = false;
		}
		delete s.line;
	}
	return { sections, rowMarks, rowSection, problems };
}

export const isoDay = () => new Date().toISOString().slice( 0, 10 );

// Applies Bean's marks to the intake record. Per row: its own Mark cell, else the section's Accept all (the first
// value), else the first value for a DEFAULTED row type (flag, not-a-defect), else no mark. A mark kept unchanged on a row with an unchanged hash
// keeps its markedOn and carriedFrom; any other new mark is dated `today`. Returns { intake (review rebuilt from the
// record's rows), problems, missing: [{ rowId, rowType, why }], open, taken }; non-empty problems or missing means the review fails.
// `sections` (row types) limits the check and the marks to those sections: every other row keeps its intake.json
// review entry as it was, and review.md's other sections are not read for marks.
// A default saved by an earlier go-through apply (`by`) stays the row's mark on any later apply, flag or not, while its
// content hash holds. `goThrough`: a row left with no mark takes, in this order, its earlier mark in intake.json (same
// content hash), else its section's Accept all value recorded as `by: 'go-through'`; a row with no proposal to take (`open`)
// stays unmarked and is returned in `open` ({ rowId, rowType, why, downstream }) instead of `missing`. `taken` lists the
// row IDs that took a default. A mark Bean wrote, a refused mark and a ticked Accept all are never replaced by a default.
export function applyReview( intake, markdown, { today = isoDay(), sections = null, goThrough = false, template = null } = {} ) {
	const inScope = ( t ) => ! sections || sections.includes( t );
	const all = reviewRows( intake, { template } );
	const rows = all.filter( ( r ) => inScope( r.rowType ) );
	const known = new Map( all.map( ( r ) => [ r.rowId, r ] ) );
	const prior = new Map( ( intake.review || [] ).map( ( r ) => [ r.rowId, r ] ) );
	const parsed = parseReview( markdown );
	const problems = [ ...parsed.problems ];
	for ( const [ id, t ] of Object.entries( parsed.rowSection ).filter( ( [ , s ] ) => inScope( s ) ) ) {
		if ( ! known.has( id ) ) {
			problems.push( `row ${ id } (${ t } section) is not a row of this intake` );
		} else if ( known.get( id ).rowType !== t ) {
			problems.push( `row ${ id } sits in the ${ t } section but is a ${ known.get( id ).rowType } row` );
		}
	}
	const review = ( intake.review || [] ).filter( ( r ) => ! inScope( r.rowType ) );
	const missing = [];
	const open = [];
	const taken = [];
	for ( const r of rows ) {
		if ( ! ( r.rowId in parsed.rowSection ) ) {
			problems.push( `row ${ r.rowId } is not in review.md; regenerate it from intake.json` );
		}
		const old = prior.get( r.rowId );
		let mark = parsed.rowMarks[ r.rowId ] ?? null;
		let why = 'no mark of its own and its section is not accepted';
		let by = null;
		let refused = false;
		if ( null !== mark ) {
			const bad = markProblem( r.rowType, mark );
			if ( bad ) {
				problems.push( `row ${ r.rowId }: mark "${ mark }" refused: ${ bad }` );
				mark = null;
				refused = true;
				why = 'its mark was refused';
			}
		} else if ( parsed.sections[ r.rowType ]?.acceptAll ) {
			mark = r.acceptAll;
			why = 'Accept all cannot mark it: it proposes no block and no tracked gap; mark map:<block>, difference, build or gap:<wave>';
		} else if ( DEFAULTED.includes( r.rowType ) ) {
			mark = MARKS[ r.rowType ][ 0 ].value;
		} else if ( old && old.contentHash === r.contentHash && null !== old.mark && ( old.by || goThrough ) ) {
			// A default saved by an earlier go-through apply stays the row's mark on any later apply while its hash holds
			// (its Mark cell is blank, so the cell cannot carry it); Bean's own earlier mark in intake.json counts the
			// same way under --go-through.
			mark = old.mark;
			by = old.by ?? null;
		} else if ( goThrough && ! r.open && null !== r.acceptAll ) {
			mark = r.acceptAll;
			by = GO_THROUGH;
		}
		const keep = old && old.contentHash === r.contentHash && null !== mark && old.mark === mark;
		review.push( { rowId: r.rowId, rowType: r.rowType, contentHash: r.contentHash, mark, markedOn: null === mark ? null : keep ? old.markedOn : today, carriedFrom: keep ? old.carriedFrom ?? null : null,
			...( by ? { by } : {} ),
			...( old?.changed && old.contentHash === r.contentHash ? { changed: true } : {} ),
			// The row ID the element had before a re-export moved it (lib/intake-review-carry.mjs::carryOver) stays while the row holds.
			...( old?.realignedFrom && old.contentHash === r.contentHash ? { realignedFrom: old.realignedFrom } : {} ) } );
		by && taken.push( r.rowId );
		if ( null === mark ) {
			if ( goThrough && ! refused && r.open ) {
				open.push( { rowId: r.rowId, rowType: r.rowType, why: r.open.why, downstream: r.open.downstream } );
			} else {
				missing.push( { rowId: r.rowId, rowType: r.rowType, why } );
			}
		}
	}
	const order = new Map( all.map( ( r, i ) => [ r.rowId, i ] ) );
	// An entry with no row of its own (a copy the review collapsed into another row) keeps its place: it sorts just after
	// the entry it followed before.
	let last = -1;
	( intake.review || [] ).forEach( ( r, i ) => {
		if ( order.has( r.rowId ) ) {
			last = order.get( r.rowId );
		} else {
			order.set( r.rowId, last + ( i + 1 ) / ( ( intake.review || [] ).length + 1 ) );
		}
	} );
	const at = ( r ) => order.get( r.rowId ) ?? all.length;
	return { intake: { ...intake, review: sections ? review.sort( ( a, b ) => at( a ) - at( b ) ) : review }, problems, missing, open, taken };
}

// Carrying marks across a re-run lives in lib/intake-review-carry.mjs (by row ID and content, then by the element's content).
export { carryOver, carrySection } from './intake-review-carry.mjs';
