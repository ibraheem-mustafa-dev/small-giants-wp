// What a Fill run left over (Spec 48 FR-48-122): every draft value that ended in no setting, no Custom CSS rule and no record that the
// block already paints it, every setting no read reached, and every draft state the surface names that the run did not read. Each is one
// leftover with a cause, the stage that owns it, and the settings of the block that already paint it. A leftover is open unless a rule of
// data/accepted-leftovers.json, which names a reason and the ruling behind it, accepts it. No client name is read or written here:
// the rules match on the cause, the block, the part and the property alone.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { classify, loadRules } from './fill-census.mjs';
import { COVERS } from './fill-part-look.mjs';
import { doubleLineReason, treeDoubleLines } from './line-writers.mjs';

export const ACCEPTED_FILE = path.join( path.dirname( fileURLToPath( import.meta.url ) ), '..', 'data', 'accepted-leftovers.json' );
export const LEFTOVERS_FILE = 'leftovers.json';
// The rows of it a visitor sees that no setting holds, written only where the built page was read.
export const UNHELD_FILE = 'unheld-looks.json';
// The state names of surfaces.json that are a width, not a state of the page.
const WIDTH_STATES = [ 'mobile', 'tablet', 'desktop' ];

// The stage that owns each cause, in the words of the pipeline.
export const STAGES = {
	'no-live-selector': 'Fill: part-look Custom CSS (live selector)',
	'property-not-written': 'Fill: part-look Custom CSS (property list)',
	'setting-left-empty': 'Fill: part-look pairing (the setting exists and is not filled)',
	'setting-holds-another-value': 'Fill: part-look pairing (one setting, two draft values)',
	'draft-copies-differ': 'Fill: part-look (one value for differing copies)',
	'blocks-on-surface': 'Fill: part-look Custom CSS (one block per surface)',
	'written-by-the-part-sharing-the-element': 'Fill: part-look Custom CSS (shared element)',
	'no-draft-value': 'Fill: part-look reader',
	'unsafe-css': 'Fill: part-look Custom CSS',
	'over-the-css-cap': 'Fill: page Custom CSS cap',
	'no-custom-css-setting': 'framework: block has no Custom CSS setting',
	'not-offered-to-the-css-writer': 'Fill: part-look (never offered to Custom CSS)',
	'part-not-found-in-draft': 'part locators (the locator finds nothing)',
	'no-locator': 'part locators (none written or derived)',
	'setting-element-not-read': 'Fill: draftSlots finders',
	'setting-presence-not-read': 'setting record (presence fixtures)',
	'setting-content-not-read': 'calibration (content reading)',
	'setting-structure-not-read': 'calibration (structure values)',
	'state-not-read': 'state reader',
	'block-default-state': 'block default hover or focus paint',
	'two-line-writers': 'Fill and Apply: one painted edge, one writer (lib/line-writers.mjs)',
	'resolver': 'Fill: resolver',
};

const parts = ( slot ) => ( slot ?? '' );
// The settings of a block that paint `property`: on the named part (`part`), else on another part of the block (`block`), else none.
export function existingFor( db, block, slot, property ) {
	if ( ! db || ! block || ! property || property.startsWith( '(' ) ) {
		return { level: 'none', settings: [] };
	}
	const props = COVERS[ property ] || [ property ];
	const placed = db.prepare( 'SELECT p.setting, p.part, p.props, a.css_element FROM setting_placements p LEFT JOIN block_attributes a ON a.block_slug = p.block_slug AND a.attr_name = p.setting WHERE p.block_slug = ?' ).all( block ).filter( ( r ) => JSON.parse( r.props ).some( ( p ) => props.includes( p ) ) ).map( ( r ) => ( { setting: r.setting, here: !! slot && ( r.css_element === slot || r.part === slot ) } ) );
	const attrs = db.prepare( 'SELECT attr_name, css_element, css_property FROM block_attributes WHERE block_slug = ? AND css_property IS NOT NULL' ).all( block ).filter( ( r ) => props.includes( r.css_property ) ).map( ( r ) => ( { setting: r.attr_name, here: ( r.css_element ?? '' ) === ( slot ?? '' ) } ) );
	const all = [ ...placed, ...attrs ];
	const here = [ ...new Set( all.filter( ( s ) => s.here ).map( ( s ) => s.setting ) ) ].sort();
	if ( here.length ) {
		return { level: 'part', settings: here };
	}
	const other = [ ...new Set( all.map( ( s ) => s.setting ) ) ].sort();
	return { level: other.length ? 'block' : 'none', settings: other };
}

const PART_LOOK = /^part-look ([\w-]+): (.*)$/;
const DEFAULT_STATE = /^default-state: /;

// The cause of one unmapped row.
export function causeOfRow( row, rules ) {
	const reason = String( row.reason ?? '' );
	const look = PART_LOOK.exec( reason );
	if ( look && look[ 2 ].startsWith( 'a look ' ) ) {
		return row.code ? String( row.code ).split( ':' )[ 0 ] : 'not-offered-to-the-css-writer';
	}
	if ( look && look[ 2 ].startsWith( 'a locator, no draft element' ) ) {
		return 'part-not-found-in-draft';
	}
	if ( look && look[ 2 ].startsWith( 'no locator' ) ) {
		return 'no-locator';
	}
	if ( DEFAULT_STATE.test( reason ) ) {
		return 'block-default-state';
	}
	const rule = classify( reason, rules.unmapped );
	return `resolver: ${ rule ? rule.class : 'unclassified' }`;
}

const UNREAD_CAUSE = { element: 'setting-element-not-read', presence: 'setting-presence-not-read', text: 'setting-content-not-read', link: 'setting-content-not-read', structure: 'setting-structure-not-read' };

// The leftovers of one Fill run: { report: fill-report.json, states: the surfaces.json entry's `states`, db, tree: the filled tree }.
export function leftoversOf( { report, states = null, db = null, rules = loadRules(), tree = null } ) {
	const out = [];
	const push = ( l ) => out.push( { ...l, stage: STAGES[ l.cause.split( ':' )[ 0 ] ] ?? STAGES.resolver } );
	// An edge two settings paint is left over like a value no setting took: the clone shows the draft's one line as two.
	for ( const d of db && tree ? treeDoubleLines( { db, tree } ) : [] ) {
		push( { cause: 'two-line-writers', block: d.block, part: '', property: `border-${ d.sides.join( '/' ) }`, value: null, node: d.node, existing: 'part', settings: [ d.separators, d.border ], detail: doubleLineReason( d ) } );
	}
	for ( const row of report.unmapped || [] ) {
		const cause = causeOfRow( row, rules );
		const part = parts( row.slot );
		const exists = row.property?.startsWith( '(' ) ? { level: 'part', settings: [] } : existingFor( db, row.block, part, row.property );
		// A row the writer declined for a setting names it.
		const named = /^setting-[\w-]+: (.+)$/.exec( row.code ?? '' )?.[ 1 ];
		push( { cause, block: row.block, part, property: row.property, value: row.value, node: row.node, existing: named ? 'part' : exists.level, settings: named ? named.split( ', ' ) : exists.settings, detail: row.reason } );
	}
	for ( const u of report.unread || [] ) {
		push( { cause: UNREAD_CAUSE[ u.kind ] ?? 'setting-element-not-read', block: u.block, part: parts( u.slot ), property: `(${ u.kind })`, value: null, node: u.node, existing: 'part', settings: u.settings || [], detail: u.reason } );
	}
	// The draft states the surface names beyond its widths: Fill reads the rest look, and a state only where the surface opens one.
	for ( const state of Object.keys( states || {} ).filter( ( s ) => ! WIDTH_STATES.includes( s ) ) ) {
		push( { cause: 'state-not-read', block: '', part: '', property: '(state)', value: state, node: '', existing: 'none', settings: [], detail: `the surface names the state "${ state }" and the run records no read of it` } );
	}
	return out;
}

export function loadAccepted( file = ACCEPTED_FILE ) {
	const rules = JSON.parse( fs.readFileSync( file, 'utf8' ) ).accepted;
	for ( const [ i, r ] of rules.entries() ) {
		if ( ! r.match?.cause || ! String( r.reason ?? '' ).trim() || ! String( r.ruling ?? '' ).trim() ) {
			throw new Error( `accepted-leftovers.json rule ${ i }: a rule names match.cause, a reason and a ruling` );
		}
	}
	return rules;
}

// Whether a rule accepts a leftover: every key of its `match` equals the leftover's, a `*` at the end of a text matching any ending.
export const accepts = ( rule, l ) => Object.entries( rule.match ).every( ( [ k, want ] ) => {
	const have = String( 'setting' === k ? ( l.settings || [] ).join( ' ' ) : l[ k ] ?? '' );
	return String( want ).endsWith( '*' ) ? have.startsWith( String( want ).slice( 0, -1 ) ) : have === String( want );
} );

export const openLeftovers = ( leftovers, accepted ) => leftovers.filter( ( l ) => ! accepted.some( ( r ) => accepts( r, l ) ) );

// The line a failing run prints for one leftover.
export const leftoverLine = ( l ) => `${ l.cause }: ${ [ l.block, l.part, l.property ].filter( Boolean ).join( ' ' ) }${ null === l.value || undefined === l.value ? '' : ` = ${ String( l.value ).slice( 0, 60 ) }` }${ l.settings.length ? ` [settings: ${ l.settings.slice( 0, 4 ).join( ', ' ) }${ l.settings.length > 4 ? `, +${ l.settings.length - 4 }` : '' }]` : '' } (${ l.stage })`;

// The completeness check of one Fill run folder: writes its open leftovers beside its report (LEFTOVERS_FILE) and returns them, or null
// where the folder holds no report. states: the surfaces.json entry's `states`.
export function checkRun( dir, { states = null, db = null, accepted = loadAccepted() } = {} ) {
	const file = path.join( dir, 'fill-report.json' );
	if ( ! fs.existsSync( file ) ) {
		return null;
	}
	const built = path.join( dir, 'filled.tree.json' );
	const tree = fs.existsSync( built ) ? [ JSON.parse( fs.readFileSync( built, 'utf8' ) ) ].flat() : null;
	const open = openLeftovers( leftoversOf( { report: JSON.parse( fs.readFileSync( file, 'utf8' ) ), states, db, tree } ), accepted );
	fs.writeFileSync( path.join( dir, LEFTOVERS_FILE ), JSON.stringify( open, null, 1 ) );
	return open;
}

// The looks a visitor sees on the built page that no setting of their part holds (`seen`, lib/leftovers-paint.mjs::unpainted).
export const unheldLooks = ( open ) => open.filter( ( l ) => l.seen && 'part' !== l.existing );

// The status detail of a checked run: how many leftovers are open, by cause, the first of them, and apart from them the looks a visitor
// sees that nothing holds.
export function leftoverDetail( open ) {
	const by = {};
	open.forEach( ( l ) => ( by[ l.cause ] = ( by[ l.cause ] || 0 ) + 1 ) );
	const apart = open.filter( ( l ) => l.notComparable );
	const refused = apart.length ? `${ apart.length } not comparable: page built from another structure (${ apart[ 0 ].notComparable }); ` : '';
	const unheld = unheldLooks( open );
	const names = [ ...new Set( unheld.map( ( l ) => [ l.block, l.part, l.property ].filter( Boolean ).join( ' ' ) ) ) ];
	const listed = unheld.length ? `; ${ unheld.length } a visitor sees and nothing holds (${ UNHELD_FILE }): ${ names.slice( 0, 8 ).join( ', ' ) }${ names.length > 8 ? `, +${ names.length - 8 }` : '' }` : '';
	return `${ refused }${ open.length } leftover(s) (${ Object.entries( by ).sort( ( a, b ) => b[ 1 ] - a[ 1 ] ).map( ( [ c, n ] ) => `${ c } ${ n }` ).join( ', ' ) }); first: ${ leftoverLine( open[ 0 ] ) }${ listed }`;
}

// One cause table row per cause and existing level: { cause, stage, existing, count, surfaces: { name: n }, examples }.
export function causeTable( runs ) {
	const by = new Map();
	for ( const { name, leftovers } of runs ) {
		for ( const l of leftovers ) {
			const k = `${ l.cause }|${ l.existing }`;
			const e = by.get( k ) ?? { cause: l.cause, stage: l.stage, existing: l.existing, count: 0, surfaces: {}, examples: new Set() };
			e.count++;
			e.surfaces[ name ] = ( e.surfaces[ name ] || 0 ) + 1;
			e.examples.size < 3 && l.block && e.examples.add( `${ l.block.replace( /^(sgs|woocommerce)\//, '' ) } ${ l.part } ${ l.property }`.trim() );
			by.set( k, e );
		}
	}
	return [ ...by.values() ].map( ( e ) => ( { ...e, examples: [ ...e.examples ] } ) ).sort( ( a, b ) => b.count - a.count );
}
