import { InnerBlocks } from '@wordpress/block-editor';

/**
 * SGS Cart — save function.
 *
 * The block is server-rendered by render.php, so only its inner blocks (the panel's extras area) are stored. A cart with
 * none serialises to the block comment alone.
 *
 * @return {Element} The inner blocks' content.
 */
export default function Save() {
	return <InnerBlocks.Content />;
}
