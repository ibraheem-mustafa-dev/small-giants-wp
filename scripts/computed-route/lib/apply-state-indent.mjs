// State motion, indent. A hover the draft gives as a start-padding change (`style-hover="padding-left:16px"`) is the motion hover
// layer's Indent: `indent` is the hover padding minus the resting padding (the channel adds it to the rest), and `restIndent` is
// the resting padding itself, which the channel then sets (Spec 38A 5.1). The resting padding is the draft's computed read at the width the part is judged at (lib/per-width.mjs::partWidth);
// the hover padding is the record's. A layer already holding both values is `equal`.
import { partWidth } from './per-width.mjs';
import { hoverLayer } from './motion-layers.mjs';
import { validateMotionWrite, verdictProblems } from './motion-validate.mjs';
import { INDENT_PROPS } from './fill-state-motion.mjs';
import { recordsFor } from './apply-records.mjs';

const px = ( v ) => ( /^-?[\d.]+px$/.test( String( v ?? '' ).trim() ) ? parseFloat( v ) : null );
const round = ( n ) => Math.round( n * 100 ) / 100;

// The start padding the block's own padding setting already paints on a part other than the root, at desktop. The motion channel
// sets the root's padding-inline-start itself (restIndent), so a band the padding setting paints (sgs/container's content band)
// adds to it and the rest must not be counted twice. The framework DB's placements say which part the setting paints; a setting
// that paints the root itself is the channel's own property, so nothing is subtracted for it.
export function paintedStartPadding( { db, block, saved } ) {
	let total = 0;
	for ( const { attr_name: setting } of db.prepare( "SELECT attr_name FROM block_attributes WHERE block_slug = ? AND css_property = 'padding' AND source IN ( 'sgs', 'sgs-ext' )" ).all( block ) ) {
		const parts = db.prepare( "SELECT DISTINCT part FROM setting_placements WHERE block_slug = ? AND setting = ? AND props LIKE '%\"padding\"%'" ).all( block, setting ).map( ( r ) => r.part );
		if ( ! parts.length || parts.includes( 'ROOT' ) ) {
			continue;
		}
		const box = saved?.[ setting ];
		total += px( ( box?.desktop ?? box )?.left ) ?? 0;
	}
	return total;
}

export function indentHover( { target, block, saved, draft, recordsIndex, tools, db } ) {
	const records = recordsFor( recordsIndex, target.tpl ).filter( ( r ) => 'hover' === r.trigger?.type );
	const rec = records.find( ( r ) => ( r.properties || [] ).some( ( p ) => INDENT_PROPS.includes( p.property ) && null !== p.to && undefined !== p.to ) );
	if ( ! rec ) {
		return [];
	}
	const look = rec.properties.find( ( p ) => INDENT_PROPS.includes( p.property ) );
	const item = ( o ) => ( { prop: 'hover indent', state: 'hover', ...o } );
	const to = px( look.to );
	const at = partWidth( draft );
	const rest = px( draft[ at ]?.styles?.[ 'padding-left' ] );
	if ( null === to || null === rest ) {
		return [ item( { status: 'no-setting', why: `${ rec.id } indents to ${ look.to } from ${ draft[ at ]?.styles?.[ 'padding-left' ] ?? 'an unread resting padding' }: the Indent fields take px lengths` } ) ];
	}
	if ( to === rest ) {
		return [];
	}
	const { mdb, schema } = tools;
	if ( ! mdb.targetsOf( block ).some( ( t ) => 'root' === t.target ) || ! mdb.field( 'hover.state', 'values.restIndent' ) ) {
		return [ item( { status: 'no-setting', why: `${ block } declares no root hover state with an Indent field` } ) ];
	}
	const layer = hoverLayer( [ { ...rec, properties: [ { ...look, from: `${ rest }px` } ] } ], mdb ).layer;
	if ( ! layer ) {
		return [ item( { status: 'no-setting', why: `${ rec.id }: the hover layer holds no indent for ${ look.to }` } ) ];
	}
	const painted = db ? paintedStartPadding( { db, block, saved } ) : 0;
	const restIndent = round( rest - painted );
	const held = saved.sgsMotion?.elements?.root?.hover?.state?.values;
	const want = { ...( held ? {} : layer.values ), indent: round( to - rest ), ...( restIndent ? { restIndent } : {} ) };
	if ( held && Object.entries( want ).every( ( [ k, v ] ) => held[ k ] === v ) ) {
		return [ item( { status: 'equal', why: `the saved hover layer already indents ${ want.indent }px from ${ rest }px` } ) ];
	}
	const doc = structuredClone( saved.sgsMotion ?? { v: 1, elements: {} } );
	doc.elements ??= {};
	doc.elements.root ??= {};
	doc.elements.root.hover = { ...( doc.elements.root.hover || {} ), state: { ...( doc.elements.root.hover?.state || {} ), values: { ...( held || {} ), ...want } } };
	const verdict = validateMotionWrite( doc, schema );
	if ( ! verdict.valid ) {
		return [ item( { status: 'no-setting', why: `sgsMotion write refused: ${ verdictProblems( verdict ).join( '; ' ).slice( 0, 300 ) }` } ) ];
	}
	return [ item( {
		status: 'op',
		why: `${ target.tpl } rests at ${ rest }px and indents to ${ to }px on hover (${ rec.id }): indent ${ want.indent }, restIndent ${ restIndent }${ painted ? ` (${ painted }px of the rest is the padding setting's own)` : '' }`,
		writes: [ { attr: 'sgsMotion', value: { v: 1, elements: { root: { hover: { state: { values: want } } } } }, merge: 'deep' } ],
		checks: [ { width: at, prop: 'padding-left', want: `${ rest }px` } ],
		record: rec.id,
	} ) ];
}
