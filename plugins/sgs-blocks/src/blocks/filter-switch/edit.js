/**
 * SGS Filter Switch — editor component.
 *
 * An inspector panel for the switch's settings (on/off, what it reads, the attribute and term slugs, the words) and a
 * static preview that uses the frontend's own classes, so the switch looks in the canvas as it does on the page. The
 * switch is inactive in the editor: the filtering is frontend-only (render.php + view.js).
 *
 * @package SGS\Blocks
 */
import { __ } from '@wordpress/i18n';
import { useBlockProps, InspectorControls } from '@wordpress/block-editor';
import { SgsLengthControl } from '../../components';
import {
	PanelBody,
	SelectControl,
	TextControl,
	ToggleControl,
} from '@wordpress/components';

export default function Edit( { attributes, setAttributes } ) {
	const { enabled, source, attribute, term, label, trackWidth } = attributes;
	const isTag = 'tag' === source;
	const isReady = '' !== term && ( isTag || '' !== attribute );
	/* translators: %s: the term slug, shown until the real term name is known on the frontend. */
	const defaultLabel = ( __( '%s only', 'sgs-blocks' ) ).replace( '%s', term );
	const shownLabel = '' !== label ? label : defaultLabel;

	const blockProps = useBlockProps( {
		className: `sgs-filter-switch sgs-filter-switch--editor-preview${
			enabled ? '' : ' sgs-filter-switch--off'
		}`,
	} );

	return (
		<>
			<InspectorControls>
				<PanelBody
					initialOpen
					title={ __( 'Filter Switch Settings', 'sgs-blocks' ) }
				>
					<ToggleControl
						label={ __( 'Show the switch', 'sgs-blocks' ) }
						help={ __(
							'Off keeps the block in the filter panel but prints nothing on the page.',
							'sgs-blocks'
						) }
						checked={ enabled }
						onChange={ ( value ) =>
							setAttributes( { enabled: value } )
						}
						__nextHasNoMarginBottom
					/>
					<SelectControl
						label={ __( 'The switch reads', 'sgs-blocks' ) }
						value={ source }
						options={ [
							{
								label: __(
									'A product attribute',
									'sgs-blocks'
								),
								value: 'attribute',
							},
							{
								label: __( 'A product tag', 'sgs-blocks' ),
								value: 'tag',
							},
						] }
						onChange={ ( value ) =>
							setAttributes( { source: value } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					{ ! isTag && (
						<TextControl
							label={ __( 'Attribute slug', 'sgs-blocks' ) }
							help={ __(
								'Without the "pa_" prefix, for example "lens-type".',
								'sgs-blocks'
							) }
							value={ attribute }
							onChange={ ( value ) =>
								setAttributes( { attribute: value } )
							}
							__nextHasNoMarginBottom
							__next40pxDefaultSize
						/>
					) }
					<TextControl
						label={
							isTag
								? __( 'Tag slug', 'sgs-blocks' )
								: __( 'Term slug that means on', 'sgs-blocks' )
						}
						help={
							isTag
								? __(
										'The product tag the switch filters to, for example "polarised".',
										'sgs-blocks'
								  )
								: __(
										'For example "polarised".',
										'sgs-blocks'
								  )
						}
						value={ term }
						onChange={ ( value ) =>
							setAttributes( { term: value } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<TextControl
						label={ __( 'Switch words', 'sgs-blocks' ) }
						help={ __(
							'Leave blank to use the term name followed by "only".',
							'sgs-blocks'
						) }
						value={ label }
						onChange={ ( value ) =>
							setAttributes( { label: value } )
						}
						__nextHasNoMarginBottom
						__next40pxDefaultSize
					/>
					<SgsLengthControl
						label={ __( 'Switch width', 'sgs-blocks' ) }
						help={ __( 'How wide the on-off switch is drawn; the knob travels to its far end. Empty keeps the current 44px.', 'sgs-blocks' ) }
						value={ trackWidth || '' }
						onChange={ ( value ) =>
							setAttributes( { trackWidth: value || '' } )
						}
						presets={ false }
					/>
				</PanelBody>
			</InspectorControls>

			<div { ...blockProps }>
				{ ! enabled && (
					<p className="sgs-filter-switch__editor-hint">
						{ __(
							'Switched off: nothing prints on the page.',
							'sgs-blocks'
						) }
					</p>
				) }
				{ isReady ? (
					<div className="sgs-shop-filters__bool-filter">
						<label className="sgs-shop-filters__bool-filter-label">
							<input
								type="checkbox"
								role="switch"
								className="sgs-shop-filters__bool-filter-input"
								aria-checked="false"
								disabled
							/>
							<span
								className="sgs-shop-filters__bool-filter-switch"
								aria-hidden="true"
								style={ trackWidth ? { width: trackWidth } : undefined }
							/>
							<span className="sgs-shop-filters__bool-filter-text">
								{ shownLabel }
							</span>
						</label>
					</div>
				) : (
					<p className="sgs-filter-switch__editor-hint">
						{ __(
							'Set the term (and the attribute, for an attribute switch) in the block settings to activate this switch.',
							'sgs-blocks'
						) }
					</p>
				) }
			</div>
		</>
	);
}
