// A growing item that pushes the next one to the foot of its card (Spec 48 FR-48-7): the block does that with a switch of its
// own (data/part-look-switches.json `foot`: the block, its setting and value, the link it places and the boxes that grow above
// it), so the draft's growth is read as the switch and the growth rows of those boxes are answered by it. The first box in
// `above` is the one that has to grow; a tier where the draft stops growing it takes `off`.
import fs from 'node:fs';
import { WIDTHS, TIER_OF, commit, answer } from './fill-regap.mjs';

const FILE = new URL( '../data/part-look-switches.json', import.meta.url );
const GROWTH = new Set( [ 'flex-grow', 'flex-basis' ] );
const plain = ( slot ) => String( slot ?? '' ).replace( /:nth-of-type\(\d+\)/g, '' ).split( ' > ' ).at( -1 );

export function footPins( { nodes, flat, refOf, reads, out, table = JSON.parse( fs.readFileSync( FILE, 'utf8' ) ).foot } ) {
	for ( const rec of nodes ) {
		const pin = table.find( ( p ) => p.block === rec.name );
		const node = flat[ rec.index ];
		if ( ! pin || Object.keys( node.attributes?.[ pin.setting ] ?? {} ).length || 'list' === node.attributes?.layout ) {
			continue;
		}
		const drawn = ( selector, w ) => rec.targets.filter( ( t ) => plain( t.slot ) === selector ).map( ( t ) => reads.widths?.[ w ]?.[ t.id ] ).filter( ( s ) => s && ! s.missing && s.styles );
		// Per width, widest first: whether the draft's link stands at the foot; a width that draws no link says nothing.
		const at = [ ...WIDTHS ].sort( ( a, b ) => b - a ).filter( ( w ) => drawn( pin.link, w ).length ).map( ( w ) => [ w, drawn( pin.above[ 0 ], w ).some( ( s ) => parseFloat( s.styles[ 'flex-grow' ] ) > 0 ) ] );
		if ( ! at.some( ( [ , grows ] ) => grows ) ) {
			continue;
		}
		const value = {};
		let held = null;
		for ( const [ w, grows ] of at ) {
			const next = grows ? pin.value : pin.off;
			if ( next !== held && ( grows || null !== held || 1440 === w ) ) {
				value[ TIER_OF[ w ] ] = next;
			}
			held = next;
		}
		const widths = at.filter( ( [ , grows ] ) => grows ).map( ( [ w ] ) => w );
		const row = { node: refOf( node ), slot: pin.link, property: 'align-self' };
		commit( out, { rec, node, row, prop: 'align-self', res: { writes: [ { attr: pin.setting, value } ], included: Object.fromEntries( widths.map( ( w ) => [ w, true ] ) ) }, how: 'dimension', note: `the draft's ${ pin.above[ 0 ] } grows and pushes ${ pin.link } to the foot of its card at ${ widths.join( ', ' ) }` } );
		out.unmapped = out.unmapped.filter( ( r ) => {
			const mine = r.node === row.node && ! r.state && GROWTH.has( r.property ) && pin.above.includes( plain( r.slot ) );
			if ( mine ) {
				out.answered.push( answer( r, widths ) );
			}
			return ! mine;
		} );
	}
}
