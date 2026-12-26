import { __ } from '@wordpress/i18n';
import { useBlockProps, useInnerBlocksProps } from '@wordpress/block-editor';

export default function Edit() {
	const blockProps = useBlockProps( { className: 'sgs-form__sent-blocks' } );
	const innerBlocksProps = useInnerBlocksProps( {} );
	return (
		<div { ...blockProps }>
			<p className="sgs-form__sent-blocks-label">
				{ __( 'Shown once the form is sent', 'sgs-blocks' ) }
			</p>
			<div { ...innerBlocksProps } />
		</div>
	);
}
