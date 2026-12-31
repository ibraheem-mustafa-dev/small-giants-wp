// Apply's state family verifies and never writes a state look: Fill writes every one (lib/fill-state.mjs::fillStates, the hover
// cover of lib/fill-hover-cover.mjs, lib/fill-timing.mjs), through the one resolver, at each part the draft draws. The applier reads
// the live page with a real pointer at 1440 and reports a look that still differs from the draft as a `differs` row naming the
// settings that hold it, so a miss of Fill shows in the run and a second writer never overwrites what Fill saved.
// One write stays Apply's, because Fill does not make it: the gradient ground a hover keeps (lib/apply-family-state.mjs). A hover
// setting the draft lacks is reported, never removed (lib/apply-stray.mjs::strayHovers).
import { stateItem } from './apply-state-resolve.mjs';
import { paintingSlots } from './fill-state-parts.mjs';

// The resolver's own gap for a block whose settings for the property all paint another element than the one asked about.
const ROOT_UNPAINTED = /^no-setting: no .+ setting on .+ paints "/;

const same = ( a, b ) => JSON.stringify( a ) === JSON.stringify( b );

// An op the state family planned, as the verify row it is: nothing to write, the settings Fill writes named. An op whose every write
// the saved block already holds changes nothing, so it is `equal` (a read that cannot see a saved value proposes what is saved).
export function verifyItem( item, saved = {} ) {
	if ( 'op' !== item.status ) {
		return item;
	}
	const { writes = [], checks, ...row } = item;
	if ( writes.length && writes.every( ( w ) => ! w.unset && same( saved[ w.attr ], w.value ) ) ) {
		return { ...row, status: 'equal', why: `${ writes.map( ( w ) => w.attr ).join( ', ' ) } already saved: ${ item.why }` };
	}
	return { ...row, status: 'differs', why: `verify only, Fill writes state looks: the live page does not show ${ item.why } (${ writes.map( ( w ) => w.attr ).join( ', ' ) })` };
}

// The gap a shared target's look leaves when no part setting of the block takes it.
const sharedGap = ( { ctx, prop, state, value, label, record } ) => ( { prop: label ?? prop, state: state ?? undefined, ...( record ? { record } : {} ), status: 'no-setting', why: `no-setting: ${ ctx.target.tpl } is a part of ${ ctx.block }, not its root, and no setting of a part of ${ ctx.block } paints ${ prop } ${ state ?? 'rest' } ${ value }` } );

// One state look of a target as a verify row. The root's setting is asked first; when no setting paints the root, the settings of the
// block's parts are (an icon list's text and icons: the draft element stands for the part). A shared target (`ctx.target.shared`: a
// draft element measured against a live block whose root another pair, or no pair, stands for; lib/apply-skeleton.mjs::skeletonTargets,
// lib/apply-position.mjs) is a part of that block, never the block, so only the settings of its parts count, and with none it is a named gap.
export function stateRow( args ) {
	const { ctx, prop, state } = args;
	const partOnly = true === ctx.target?.shared && '' === args.slot;
	const root = partOnly ? sharedGap( args ) : stateItem( args );
	if ( '' !== args.slot || 'no-setting' !== root.status || ( ! partOnly && ! ROOT_UNPAINTED.test( root.why ) ) ) {
		return verifyItem( root, ctx.saved );
	}
	const slots = Object.keys( paintingSlots( { db: ctx.db, cal: ctx.calFor( ctx.block ), block: ctx.block, prop, state } ) );
	const parts = slots.map( ( slot ) => stateItem( { ...args, slot } ) );
	const open = parts.filter( ( p ) => 'op' === p.status );
	const base = { prop: args.label ?? prop, state: state ?? undefined, ...( args.record ? { record: args.record } : {} ) };
	if ( open.length ) {
		const writes = open.flatMap( ( p ) => p.writes );
		return verifyItem( { ...base, status: 'op', why: `${ prop } ${ state ?? 'rest' } ${ args.value } on the parts of ${ ctx.block } the draft element stands for`, writes }, ctx.saved );
	}
	if ( parts.some( ( p ) => 'equal' === p.status ) ) {
		return { ...base, status: 'equal', why: `the settings of the parts of ${ ctx.block } already paint ${ args.value } for the ${ prop } ${ state ?? 'rest' } look of the parts the draft element stands for` };
	}
	return root;
}
