// The media a block's one media setting stands for, when the block draws that media in a part of its own (a flow's header logo)
// and the node reads that part. A node's own element holds every picture inside it (a header logo, a help note's icon), so the
// writer would see two and refuse; the part the media element's own settings are calibrated at (a setting named with the media
// element's prefix: headerLogoHeight for headerLogoSource, block.json supports.sgs.mediaElements[].prefix) is the one element the
// setting draws, so only what that part's read shows is its media. Spec 49 section 11, lib/media/write.mjs.

/**
 * @param {Object} o
 * @param {Object[]} o.slots The block's media slots (lib/media/slots.mjs::blockMediaSlots).
 * @param {Object} o.settings The calibration's settings ({ name: { slot } }).
 * @param {Object[]} o.targets The node's targets ({ id, slot }).
 * @param {Function} o.readAt ( target, width ) => the target's read at that width, or undefined.
 * @param {number[]} o.widths The read widths.
 * @return {{ part: string, reads: Object }|null} The part and { width: [media] } read there; null when the block has not exactly one
 *     content media slot, its prefix's settings name no single part, or the node reads no such part.
 */
export function ownPartMedia( { slots = [], settings = {}, targets = [], readAt, widths } ) {
	const content = slots.filter( ( s ) => 'content' === s.context && s.prefix );
	if ( 1 !== content.length ) {
		return null;
	}
	const { prefix, source } = content[ 0 ];
	const parts = new Set( Object.entries( settings ).filter( ( [ name, s ] ) => name.startsWith( prefix ) && name !== source && 'string' === typeof s?.slot && '' !== s.slot ).map( ( [ , s ] ) => s.slot ) );
	if ( 1 !== parts.size ) {
		return null;
	}
	const [ part ] = parts;
	const target = targets.find( ( t ) => t.slot === part );
	if ( ! target ) {
		return null;
	}
	return {
		part,
		reads: Object.fromEntries( widths.map( ( w ) => {
			const s = readAt( target, w );
			return [ w, s && ! s.missing ? s.media || [] : [] ];
		} ) ),
	};
}
