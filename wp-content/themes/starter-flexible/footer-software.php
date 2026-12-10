<?php
/**
 * Footer of the Software Engineering section, in the main footer's shape on
 * a bright ground: a wave signature in the Lasan gradient, the company line
 * very large (its last word in the gradient) with "Start a project" beside
 * it, one row of links, and a base row (logo, socials, back to top). The
 * company details and map of the main footer are left out.
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$theme_uri = defined( 'STARTER_FLEXIBLE_THEME_URI' ) ? STARTER_FLEXIBLE_THEME_URI : get_template_directory_uri();
$se_home   = starter_flexible_content_page_url( 'se_home' );
$email     = (string) starter_flexible_setting( 'email', '' );
$main_site = starter_flexible_content_page_url( 'home_en' );
$main_site = '' !== $main_site ? $main_site : home_url( '/' );
// "Start a project" goes where the header's does.
$se_cta    = starter_flexible_content_page_url( 'contact_en' );
$se_cta    = '' !== $se_cta ? $se_cta : 'mailto:' . ( '' !== $email ? $email : 'hello@lasanmarine.com' );
// The company line (Settings → Wordmark, the same as the main footer's).
$slogan    = array_values( array_filter( array_map( 'trim', explode( '|', (string) starter_flexible_setting( 'wordmark', 'Engineering|Tomorrow’s|Oceans' ) ) ) ) );

// The wave signature, generated like the main footer's: one number for the density.
$waves = array();
for ( $i = 0; $i < 8; $i++ ) {
	$y       = 40 + $i * 40;
	$waves[] = array(
		'd'       => sprintf( 'M-80 %1$d C300 %2$d 520 %3$d 830 %4$d C1090 %5$d 1280 %6$d 1520 %7$d', $y - 4, $y + 26, $y - 17, $y + 4, $y + 21, $y + 29, $y + 22 ),
		'width'   => number_format( max( 1.6 - $i * 0.1, 0.7 ), 2, '.', '' ),
		'opacity' => number_format( max( 0.75 - $i * 0.085, 0.1 ), 3, '.', '' ),
	);
}
?>
	</main>

	<footer class="se-ftr">
		<svg viewBox="0 0 1440 400" preserveAspectRatio="none" class="se-ftr__wave" data-wave="1.2" aria-hidden="true">
			<defs>
				<linearGradient id="se-ftr-wave" x1="0" y1="0" x2="1" y2="0">
					<stop offset="0" stop-color="#123a86" />
					<stop offset="0.45" stop-color="#0a72c8" />
					<stop offset="0.75" stop-color="#4da3e8" />
					<stop offset="1" stop-color="#14c8c8" />
				</linearGradient>
			</defs>
			<?php foreach ( $waves as $wave ) : ?>
				<path d="<?php echo esc_attr( $wave['d'] ); ?>" fill="none" stroke="url(#se-ftr-wave)" stroke-width="<?php echo esc_attr( $wave['width'] ); ?>" stroke-opacity="<?php echo esc_attr( $wave['opacity'] ); ?>" />
			<?php endforeach; ?>
		</svg>

		<div class="se-wrap se-ftr__inner">
			<div class="se-ftr__statement">
				<?php if ( $slogan ) : ?>
					<p class="se-ftr__word" lang="en">
						<?php foreach ( $slogan as $i => $line ) : ?>
							<span<?php echo count( $slogan ) - 1 === $i && $i > 0 ? ' class="is-lit"' : ''; ?>><?php echo esc_html( $line ); ?></span>
						<?php endforeach; ?>
					</p>
				<?php endif; ?>
				<div class="se-ftr__act">
					<a href="<?php echo esc_url( $se_cta ); ?>" class="se-ftr__cta">
						<span>Start a project</span>
						<i aria-hidden="true"><?php echo starter_flexible_icon( 'arrowUpRight', 22 ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></i>
					</a>
					<?php if ( '' !== $email ) : ?>
						<a class="se-ftr__mail" href="mailto:<?php echo esc_attr( $email ); ?>"><?php echo esc_html( $email ); ?></a>
					<?php endif; ?>
				</div>
			</div>

			<nav class="se-ftr__links" aria-label="Software Engineering pages">
				<?php foreach ( starter_flexible_se_nav() as $item ) : ?>
					<a href="<?php echo esc_url( $item['url'] ); ?>"><?php echo esc_html( $item['label'] ); ?></a>
				<?php endforeach; ?>
				<a href="<?php echo esc_url( $main_site ); ?>">Lasan Marine ship design <?php echo starter_flexible_icon( 'arrowUpRight', 14 ); // phpcs:ignore ?></a>
			</nav>

			<div class="se-ftr__base">
				<a href="<?php echo esc_url( '' !== $se_home ? $se_home : home_url( '/' ) ); ?>" class="se-brand se-ftr__brand">
					<img src="<?php echo esc_url( $theme_uri . '/assets/images/logo-lasan.svg' ); ?>" alt="Lasan Marine" width="226" height="32" loading="lazy" />
					<span class="se-brand__for">for Software Engineering</span>
				</a>
				<span class="se-ftr__copy">&copy; <?php echo esc_html( gmdate( 'Y' ) ); ?> Lasan Marine Co., Ltd.</span>
				<?php $profiles = starter_flexible_social_profiles(); ?>
				<?php if ( $profiles ) : ?>
					<ul class="se-ftr__social" aria-label="Social media">
						<?php foreach ( $profiles as $profile ) : ?>
							<li><a href="<?php echo esc_url( $profile['url'] ); ?>" target="_blank" rel="noopener me" aria-label="Lasan Marine on <?php echo esc_attr( $profile['label'] ); ?>"><?php echo '' !== $profile['brand'] ? starter_flexible_brand_icon( $profile['brand'], 18, true ) : esc_html( $profile['label'] ); // phpcs:ignore ?></a></li>
						<?php endforeach; ?>
					</ul>
				<?php endif; ?>
				<a href="#top" class="se-ftr__top-link" data-se-progress>
					<span>Back to top</span>
					<span class="se-totop" aria-hidden="true">
						<svg viewBox="0 0 48 48"><circle class="se-totop__track" cx="24" cy="24" r="22" pathLength="100" /><circle class="se-totop__fill" cx="24" cy="24" r="22" pathLength="100" /></svg>
						<?php echo starter_flexible_icon( 'arrowUp', 18 ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?>
					</span>
				</a>
			</div>
		</div>
	</footer>

	<?php wp_footer(); ?>
</body>

</html>
