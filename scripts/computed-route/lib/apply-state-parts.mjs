// A state look the block's root has no setting for, held by a setting of a part inside it. The applier reads a state on the live
// block's root element, but a block can style a state on a part: an icon list's text and icons, an icon's circle. The draft
// element then stands for that part (a list's pair is its first item row; an icon's pair is the circle drawn around its glyph),
// and the resolver reports "no <prop> setting on <block> paints ''" while the DB lists settings that paint the property in this
// state. This looks those settings up by the slot calibration tied each one to and resolves the value there.
import { candidates } from './db.mjs';
import { stateItem } from './apply-state-resolve.mjs';

// The gap a shared target's look leaves when no part setting of the block takes it.
const sharedGap = ( { ctx, prop, state, value, label, record } ) => ( { prop: label ?? prop, state: state ?? undefined, ...( record ? { record } : {} ), status: 'no-setting', why: `no-setting: ${ ctx.target.tpl } is a part of ${ ctx.block }, not its root, and no setting of a part of ${ ctx.block } paints ${ prop } ${ state ?? 'rest' } ${ value }` } );

// The resolver's own gap for a block whose settings for the property all paint another element than the one asked about.
export const ROOT_UNPAINTED = /^no-setting: no .+ setting on .+ paints "/;

const filled = ( v ) => undefined !== v && null !== v && '' !== v && 'none' !== v;

// The calibrated slots, other than the root, of the block's settings that paint `prop` in `state`: { slot: [ attr ] }.
export function partSlots( { db, calFor, block }, prop, state ) {
	const out = {};
	for ( const row of candidates( db, block, prop, state ) ) {
		const slot = calFor( block )?.settings?.[ row.attr_name ]?.slot;
		if ( 'string' === typeof slot && '' !== slot ) {
			( out[ slot ] ??= [] ).push( row.attr_name );
		}
	}
	return out;
}

// stateItem on the root; when no setting paints the root, the value resolved on each part a setting paints. A part whose setting
// already holds a different value is left alone (the draft gave that part a look of its own). Each write carries a check on the
// part its setting was calibrated on (`part: <slot>`, lib/apply-part-hover.mjs): the re-read puts a pointer on that part and reads
// its computed style, so the write is kept only where the part shows the draft's value; a part the page did not show (a drawer that
// is not open) reads nothing, so its write is not kept (apply.mjs::judge).
// A shared target (`ctx.target.shared`: a draft element measured against a live block whose root another pair, or no pair, stands
// for; lib/apply-skeleton.mjs::skeletonTargets, lib/apply-position.mjs) is a part of that block, never the block: its look goes
// only to the settings of the block's parts, and with none it is a named gap. Its root look would paint the whole block (a "?"
// button's white hover text on every word of the step it sits in).
export function stateItemOrParts( args ) {
	const partOnly = true === args.ctx.target?.shared && '' === args.slot;
	const root = partOnly ? sharedGap( args ) : stateItem( args );
	if ( '' !== args.slot || 'no-setting' !== root.status || ( ! partOnly && ! ROOT_UNPAINTED.test( root.why ) ) ) {
		return root;
	}
	const { ctx, prop, state } = args;
	const writes = [];
	const checks = [];
	const held = [];
	const own = [];
	const slots = partSlots( ctx, prop, state );
	for ( const [ slot, attrs ] of Object.entries( slots ) ) {
		const part = stateItem( { ...args, slot } );
		if ( 'op' === part.status ) {
			const clash = part.writes.filter( ( w ) => filled( ctx.saved[ w.attr ] ) && JSON.stringify( ctx.saved[ w.attr ] ) !== JSON.stringify( w.value ) );
			if ( clash.length ) {
				own.push( ...clash.map( ( w ) => w.attr ) );
			} else {
				writes.push( ...part.writes );
				// `attrs`: the settings this part's write holds, so a check that reads nothing refuses these and no other write of the op.
				checks.push( ...part.checks.map( ( c ) => ( { ...c, part: slot, attrs: part.writes.map( ( w ) => w.attr ) } ) ) );
			}
		} else if ( 'equal' === part.status ) {
			held.push( ...attrs );
		}
	}
	const base = { prop: args.label ?? prop, state: state ?? undefined, ...( args.record ? { record: args.record } : {} ) };
	if ( writes.length ) {
		return { ...base, status: 'op', why: `${ prop } ${ state ?? 'rest' } ${ args.value } on the parts of ${ ctx.block } the draft element stands for: ${ writes.map( ( w ) => w.attr ).join( ', ' ) }`, writes, checks };
	}
	if ( held.length || own.length ) {
		return { ...base, status: 'equal', why: `${ [ ...held, ...own ].join( ', ' ) } already ${ held.length ? `paint ${ args.value }` : 'hold a value of their own' } for the ${ prop } ${ state ?? 'rest' } look of the parts the draft element stands for` };
	}
	return root;
}
