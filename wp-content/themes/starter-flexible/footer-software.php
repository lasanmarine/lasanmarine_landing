<?php
/**
 * Footer of the Software Engineering section: what we build in one line, the
 * section's pages, how to reach us, and the way back to the ship-design site.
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
?>
	</main>

	<footer class="se-ftr">
		<div class="se-wrap">
			<div class="se-ftr__top">
				<div class="se-ftr__brand">
					<a href="<?php echo esc_url( '' !== $se_home ? $se_home : home_url( '/' ) ); ?>" class="se-brand">
						<img src="<?php echo esc_url( $theme_uri . '/assets/images/logo-lasan-light.svg' ); ?>" alt="Lasan Marine" width="132" height="19" loading="lazy" />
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
				<a href="#top" class="se-ftr__top-link">Back to top ↑</a>
			</div>
		</div>
	</footer>

	<?php wp_footer(); ?>
</body>

</html>
