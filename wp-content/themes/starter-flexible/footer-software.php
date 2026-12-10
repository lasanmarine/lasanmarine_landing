<?php
/**
 * Footer of the Software Engineering section, on deep navy: the address to
 * write to, large; what we build in one line, the section's pages, how to
 * reach us, the way back to the ship-design site; and the name, very large,
 * rising from the bottom edge.
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$theme_uri = defined( 'STARTER_FLEXIBLE_THEME_URI' ) ? STARTER_FLEXIBLE_THEME_URI : get_template_directory_uri();
$se_home   = starter_flexible_content_page_url( 'se_home' );
$email     = (string) starter_flexible_setting( 'email', '' );
$phone     = (string) starter_flexible_setting( 'phone', '' );
$main_site = starter_flexible_content_page_url( 'home_en' );
$main_site = '' !== $main_site ? $main_site : home_url( '/' );
// The company line (Settings → Wordmark, the same as the main footer's),
// laid out as two lines: the first word, then the rest with the last word lit.
$slogan    = array_values( array_filter( array_map( 'trim', explode( '|', (string) starter_flexible_setting( 'wordmark', 'Engineering|Tomorrow’s|Oceans' ) ) ) ) );
$slogan    = array_map( static fn( $w ) => mb_strtolower( $w ), $slogan );
?>
	</main>

	<footer class="se-ftr">
		<div class="se-ftr__glow" aria-hidden="true"></div>
		<div class="se-wrap">
			<?php if ( '' !== $email ) : ?>
				<div class="se-ftr__lead">
					<p class="se-ftr__kicker">Talk to an engineer</p>
					<a class="se-ftr__mail" href="mailto:<?php echo esc_attr( $email ); ?>"><?php echo esc_html( $email ); ?><?php echo starter_flexible_icon( 'arrowUpRight', 40 ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped ?></a>
				</div>
			<?php endif; ?>
			<div class="se-ftr__top">
				<div class="se-ftr__brand">
					<a href="<?php echo esc_url( '' !== $se_home ? $se_home : home_url( '/' ) ); ?>" class="se-brand">
						<img src="<?php echo esc_url( $theme_uri . '/assets/images/logo-lasan-light.svg' ); ?>" alt="Lasan Marine" width="226" height="32" />
						<span class="se-brand__for">for Software Engineering</span>
					</a>
					<p>Engineering software for problems off-the-shelf tools do not solve: scan to CAD, CAD automation, simulation, technical web platforms and AI agents.</p>
				</div>

				<nav class="se-ftr__col" aria-label="Software Engineering pages">
					<p class="se-ftr__title">Explore</p>
					<?php foreach ( starter_flexible_se_nav() as $item ) : ?>
						<a href="<?php echo esc_url( $item['url'] ); ?>"><?php echo esc_html( $item['label'] ); ?></a>
					<?php endforeach; ?>
					<a href="<?php echo esc_url( $main_site ); ?>">Lasan Marine ship design <?php echo starter_flexible_icon( 'arrowUpRight', 14 ); // phpcs:ignore ?></a>
				</nav>

				<div class="se-ftr__col">
					<p class="se-ftr__title">Talk to an engineer</p>
					<?php if ( '' !== $email ) : ?>
						<a href="mailto:<?php echo esc_attr( $email ); ?>"><?php echo esc_html( $email ); ?></a>
					<?php endif; ?>
					<?php if ( '' !== $phone ) : ?>
						<a href="tel:<?php echo esc_attr( '+84' . ltrim( preg_replace( '/\D+/', '', $phone ), '0' ) ); ?>">+84 <?php echo esc_html( ltrim( $phone, '0' ) ); ?> <span class="se-ftr__note">(WhatsApp, Zalo)</span></a>
					<?php endif; ?>
					<span class="se-ftr__note">Nha Trang, Vietnam · GMT+7</span>
				</div>
			</div>

			<div class="se-ftr__base">
				<span>&copy; <?php echo esc_html( gmdate( 'Y' ) ); ?> Lasan Marine Co., Ltd.</span>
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
		<?php if ( count( $slogan ) > 1 ) : ?>
			<?php /* The company line, very large, on the content column; rises as the page ends. */ ?>
			<div class="se-wrap">
			<p class="se-ftr__word" lang="en">
				<span><?php echo esc_html( ucfirst( $slogan[0] ) ); ?></span>
				<span><?php echo esc_html( implode( ' ', array_slice( $slogan, 1, -1 ) ) ); ?> <em><?php echo esc_html( end( $slogan ) ); ?></em></span>
			</p>
			</div>
		<?php endif; ?>
	</footer>

	<?php wp_footer(); ?>
</body>

</html>
