/**
 * The block-declared toggle rows of the Hover panel (`supports.sgs.motion.hoverToggle`, one toggle or a list): boolean
 * attributes of the block itself that govern a pointer movement the block's own look paints, shown on the root target only.
 * `sgs/button` uses them for "Button style's built-in lift" (`builtInHoverLift`) and "Button style's built-in press"
 * (`builtInPress`); a block that does not declare one shows nothing.
 *
 * @package
 */

import { useSelect, useDispatch } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { getBlockType } from '@wordpress/blocks';
import BooleanAtom from '../../../../components/motion/BooleanAtom';

/**
 * @param {Object} props
 * @param {string} props.blockName The block's name.
 * @param {string} props.clientId  The block's client id.
 * @return {Element[]|null} One row per declared toggle, or null when the block declares none.
 */
export default function HoverToggleRow( { blockName, clientId } ) {
	const declared =
		getBlockType( blockName )?.supports?.sgs?.motion?.hoverToggle;
	const toggles = [ declared ?? [] ]
		.flat()
		.filter( ( toggle ) => toggle?.attribute );
	const attributes = useSelect(
		( select ) =>
			toggles.length
				? select( blockEditorStore ).getBlockAttributes( clientId )
				: undefined,
		[ clientId, toggles.length ]
	);
	const { updateBlockAttributes } = useDispatch( blockEditorStore );
	if ( ! toggles.length ) {
		return null;
	}
	return toggles.map( ( { attribute, label, help } ) => (
		<BooleanAtom
			key={ attribute }
			label={ label }
			help={ help }
			value={ attributes?.[ attribute ] !== false }
			presetValue={ true }
			onChange={ ( next ) =>
				updateBlockAttributes( clientId, {
					[ attribute ]: next !== false,
				} )
			}
		/>
	) );
}
