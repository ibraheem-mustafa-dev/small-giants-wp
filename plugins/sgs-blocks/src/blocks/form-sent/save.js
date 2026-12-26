import { InnerBlocks } from '@wordpress/block-editor';

/**
 * Dynamic block: render.php wraps the children; save keeps only them.
 *
 * @return {JSX.Element} The InnerBlocks content marker.
 */
export default function Save() {
	return <InnerBlocks.Content />;
}
