<?php
/**
 * The frame round every SGS email on a site without WooCommerce: tables and inline styles, 600px at most.
 *
 * Included by {@see \SGS\Blocks\Mail\Sgs_Mail_Template::wrap_native()}, which sets every variable this file reads:
 * `$heading`, `$html`, `$site_name`, `$preheader`, `$contact`, `$social`, `$preview_scheme` and `$design`
 * ({@see \SGS\Blocks\Mail\Sgs_Email_Design::current()}, whose values are validated literals).
 *
 * `$html` is trusted, pre-escaped caller HTML (see that class's trust boundary note); every other variable is escaped
 * here.
 *
 * Dark mode has three kinds of email app to please. Apple Mail and Outlook for Mac, iOS and Android read
 * `prefers-color-scheme`. Outlook.com marks the page with `data-ogsc` / `data-ogsb`. Gmail and Outlook on Windows
 * recolour an email themselves and read neither, so the logo sits on a plate painted with a gradient, which they leave
 * alone, and a dark logo never lands on a dark background.
 *
 * @package SGS\Blocks\Mail
 */

defined( 'ABSPATH' ) || exit;

$sgs_dark = $design['dark'];
$sgs_has_logo = '' !== (string) ( $design['logo_url'] ?? '' );

// One list of dark rules, printed once per way of asking for them.
$sgs_dark_rules = array(
	'.sgs-e-page'        => "background-color:{$sgs_dark['page']} !important;",
	'.sgs-e-card'        => "background-color:{$sgs_dark['card']} !important;",
	'.sgs-e-text'        => "color:{$sgs_dark['text']} !important;",
	'.sgs-e-heading'     => "color:{$sgs_dark['heading']} !important;",
	'.sgs-e-muted'       => "color:{$sgs_dark['muted']} !important;",
	'.sgs-e-line'        => "border-color:{$sgs_dark['line']} !important;",
	'.sgs-e-link'        => "color:{$sgs_dark['link']} !important;",
	'.sgs-e-button'      => "background-color:{$sgs_dark['button']} !important;",
	'.sgs-e-button-link' => "color:{$sgs_dark['on_button']} !important;",
);
if ( $design['header_is_light'] ) {
	$sgs_dark_rules['.sgs-e-header'] = "background-color:{$sgs_dark['card']} !important;";
	$sgs_dark_rules['.sgs-e-name']   = "color:{$sgs_dark['heading']} !important;";
}
$sgs_print_rules = static function ( string $prefix ) use ( $sgs_dark_rules ): string {
	$css = '';
	foreach ( $sgs_dark_rules as $selector => $body ) {
		$css .= $prefix . $selector . '{' . $body . '}';
	}
	return $css;
};

$sgs_css = ':root{color-scheme:light dark;supported-color-schemes:light dark;}'
	. '@media (max-width:480px){.sgs-e-pad{padding-left:20px !important;padding-right:20px !important;}.sgs-e-outer{padding:0 !important;}.sgs-e-card{border-radius:0 !important;}}';
if ( 'dark' === $preview_scheme ) {
	$sgs_css .= $sgs_print_rules( '' );
} elseif ( 'light' !== $preview_scheme ) {
	$sgs_css .= '@media (prefers-color-scheme:dark){' . $sgs_print_rules( '' ) . '}' . $sgs_print_rules( '[data-ogsc] ' ) . $sgs_print_rules( '[data-ogsb] ' );
}

$sgs_faces = '';
foreach ( $design['faces'] as $sgs_face ) {
	$sgs_faces .= "@font-face{font-family:\"{$sgs_face['family']}\";src:url(\"{$sgs_face['src']}\") format(\"" . ( '.woff' === substr( $sgs_face['src'], -5 ) ? 'woff' : 'woff2' ) . "\");font-weight:{$sgs_face['weight']};font-style:{$sgs_face['style']};font-display:swap;}";
}

$sgs_pad   = 'padding:28px 32px;';
$sgs_plate = "display:inline-block;padding:10px 14px;border-radius:8px;background-color:{$design['header']};background-image:linear-gradient({$design['header']},{$design['header']});";
?>
<!DOCTYPE html>
<html lang="<?php echo \esc_attr( \get_bloginfo( 'language' ) ); ?>">
<head>
	<meta charset="UTF-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1.0" />
	<meta name="color-scheme" content="light dark" />
	<meta name="supported-color-schemes" content="light dark" />
	<title><?php echo \esc_html( $heading ); ?></title>
	<?php // phpcs:disable WordPress.Security.EscapeOutput.OutputNotEscaped -- CSS built above from validated literals only. ?>
	<style><?php echo $sgs_css; ?></style>
	<?php if ( '' !== $sgs_faces ) : // Its own block: Gmail drops a whole style block that holds a font. ?>
	<style><?php echo $sgs_faces; ?></style>
	<?php endif; ?>
	<?php // phpcs:enable WordPress.Security.EscapeOutput.OutputNotEscaped ?>
</head>
<body class="sgs-e-page" style="<?php echo \esc_attr( "margin:0;padding:0;background-color:{$design['page']};" ); ?>">
	<?php if ( '' !== $preheader ) : ?>
	<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;"><?php echo \esc_html( $preheader ); ?></div>
	<?php endif; ?>
	<table role="presentation" class="sgs-e-page" width="100%" cellpadding="0" cellspacing="0" border="0" style="<?php echo \esc_attr( "width:100%;background-color:{$design['page']};" ); ?>">
		<tr>
			<td class="sgs-e-outer" align="center" style="padding:32px 16px;">
				<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
				<table role="presentation" class="sgs-e-card" width="100%" cellpadding="0" cellspacing="0" border="0" style="<?php echo \esc_attr( "max-width:600px;width:100%;margin:0 auto;background-color:{$design['card']};border-radius:{$design['radius']};border-collapse:separate;overflow:hidden;" ); ?>">
					<tr>
						<td style="<?php echo \esc_attr( "height:5px;line-height:5px;font-size:5px;background-color:{$design['accent']};" ); ?>">&nbsp;</td>
					</tr>
					<tr>
						<td class="sgs-e-header sgs-e-line sgs-e-pad" style="<?php echo \esc_attr( "padding:20px 32px;text-align:{$design['align']};background-color:{$design['header']};border-bottom:1px solid {$design['line']};" ); ?>">
							<?php if ( $sgs_has_logo ) : ?>
								<span style="<?php echo \esc_attr( $sgs_plate . ( 'left' === $design['align'] ? 'margin-left:-14px;' : '' ) ); ?>"><img src="<?php echo \esc_url( $design['logo_url'] ); ?>" alt="<?php echo \esc_attr( $site_name ); ?>" width="<?php echo \esc_attr( (string) $design['logo_width'] ); ?>" style="<?php echo \esc_attr( "display:block;width:{$design['logo_width']}px;max-width:100%;height:auto;border:0;font-family:{$design['heading_font']};font-size:20px;font-weight:bold;color:{$design['on_header']};" ); ?>" /></span>
							<?php else : ?>
								<span class="sgs-e-name" style="<?php echo \esc_attr( "font-family:{$design['heading_font']};font-size:22px;line-height:1.3;font-weight:{$design['heading_weight']};color:{$design['on_header']};" ); ?>"><?php echo \esc_html( $site_name ); ?></span>
							<?php endif; ?>
						</td>
					</tr>
					<tr>
						<td class="sgs-e-pad" style="<?php echo \esc_attr( $sgs_pad ); ?>">
							<h1 class="sgs-e-heading" style="<?php echo \esc_attr( "margin:0 0 16px;font-family:{$design['heading_font']};font-size:24px;line-height:1.3;font-weight:{$design['heading_weight']};text-align:{$design['align']};color:{$design['heading']};" ); ?>"><?php echo \esc_html( $heading ); ?></h1>
							<div class="sgs-e-text" style="<?php echo \esc_attr( "font-family:{$design['body_font']};font-size:16px;line-height:1.6;color:{$design['text']};" ); ?>">
								<?php
								// phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- trusted, caller-escaped HTML; see the file docblock.
								echo $html;
								?>
							</div>
						</td>
					</tr>
					<tr>
						<td class="sgs-e-line sgs-e-muted sgs-e-pad" style="<?php echo \esc_attr( "padding:20px 32px 26px;border-top:1px solid {$design['line']};text-align:{$design['align']};font-family:{$design['body_font']};font-size:13px;line-height:1.6;color:{$design['muted']};" ); ?>">
							<?php $sgs_link_style = "color:{$design['link']};text-decoration:underline;"; ?>
							<strong class="sgs-e-text" style="<?php echo \esc_attr( "color:{$design['text']};" ); ?>"><?php echo \esc_html( $site_name ); ?></strong>
							<?php foreach ( $contact as $sgs_line ) : ?>
								<br /><?php if ( '' !== $sgs_line['url'] ) : ?><a class="sgs-e-link" href="<?php echo \esc_url( $sgs_line['url'] ); ?>" style="<?php echo \esc_attr( $sgs_link_style ); ?>"><?php echo \esc_html( $sgs_line['text'] ); ?></a><?php else : ?><?php echo \esc_html( $sgs_line['text'] ); ?><?php endif; ?>
							<?php endforeach; ?>
							<?php if ( $social ) : ?>
								<br />
								<?php foreach ( $social as $sgs_index => $sgs_line ) : ?>
									<?php echo $sgs_index ? ' &middot; ' : ''; ?><a class="sgs-e-link" href="<?php echo \esc_url( $sgs_line['url'] ); ?>" style="<?php echo \esc_attr( $sgs_link_style ); ?>"><?php echo \esc_html( $sgs_line['text'] ); ?></a>
								<?php endforeach; ?>
							<?php endif; ?>
							<?php if ( '' !== $design['footer_text'] ) : ?>
								<br /><br /><?php echo \nl2br( \esc_html( $design['footer_text'] ), false ); ?>
							<?php endif; ?>
						</td>
					</tr>
				</table>
				<!--[if mso]></td></tr></table><![endif]-->
			</td>
		</tr>
	</table>
</body>
</html>
