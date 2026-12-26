/**
 * Editor-canvas preview for sgs/accordion's own wrapper, mirroring what
 * render.php paints at the previewed device tier: the SGS_Container_Wrapper
 * layer (layout, gap, grid rows, max width, content band, border and corner
 * radius, through the shared containerWrapperPreview()), the base spacing, and
 * the root typography sgs_typography_css_rule() emits with its text-indent
 * sibling rule, and the items' category line (categoryEyebrow) and heading
 * text (itemTitle) rules.
 *
 * @package SGS\Blocks
 */

import {
	containerWrapperPreview,
	spacingPreview,
	typographyPreviewStyle,
	textIndentPreviewCss,
	typographyPreviewCss,
} from '../../utils';
import { resolveColourToken } from '../../components/DesignTokenPicker';
import { motionEasingCss } from '../../components/motion/EasingAtom';

/**
 * @param {Object} attributes Block attributes.
 * @param {string} tier       'desktop' | 'tablet' | 'mobile' (usePreviewTier()).
 * @param {Array}  palette    Theme colour palette.
 * @param {string} scope      Selector of this instance's root in the canvas.
 * @return {{ style: Object, className: string, bandStyle: Object, hasBandProps: boolean, css: string }}
 *   `style` for the root, `bandStyle` for the `.sgs-container__inner` band
 *   (rendered only when `hasBandProps`), `css` for an editor <style>.
 */
export function accordionWrapperPreview( attributes, tier, palette, scope ) {
	const wrapper = containerWrapperPreview( attributes, tier, palette );
	Object.assign(
		wrapper.style,
		spacingPreview( { margin: attributes.margin }, tier ),
		typographyPreviewStyle( attributes, '', tier )
	);
	// The items' category line and heading text, as render.php paints them from the accordion's own settings.
	const eyebrowColour = attributes.categoryEyebrowColour
		? resolveColourToken( attributes.categoryEyebrowColour, palette )
		: '';
	const eyebrowColourCss =
		scope && eyebrowColour && ! /[{};<>]/.test( eyebrowColour )
			? `${ scope } .sgs-accordion-item__eyebrow{color:${ eyebrowColour }}`
			: '';
	// The items' fade on opening and closing, as render.php times it.
	const fadeMs = Number( attributes.itemTransitionDuration ) || 0;
	const fadeTime =
		scope && fadeMs > 0
			? `${ fadeMs }ms ${
					motionEasingCss(
						attributes.itemTransitionEasing ?? '',
						attributes.itemTransitionEasingCustom ?? '',
						''
					) ||
					'var(--wp--custom--easing--default, cubic-bezier(0.4, 0, 0.2, 1))'
			  }`
			: '';
	const fadeCss = fadeTime
		? `${ scope } .sgs-accordion-item{transition:background-color ${ fadeTime },box-shadow ${ fadeTime },border-color ${ fadeTime }}`
		: '';
	return {
		...wrapper,
		css: [
			textIndentPreviewCss( attributes, '', scope, tier ),
			typographyPreviewCss(
				attributes,
				'categoryEyebrow',
				scope ? `${ scope } .sgs-accordion-item__eyebrow` : '',
				tier
			),
			typographyPreviewCss(
				attributes,
				'itemTitle',
				scope ? `${ scope } .sgs-accordion-item__title` : '',
				tier
			),
			eyebrowColourCss,
			fadeCss,
		]
			.filter( Boolean )
			.join( '' ),
	};
}
