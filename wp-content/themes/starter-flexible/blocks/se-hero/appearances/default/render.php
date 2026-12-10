<?php
/**
 * SE Hero — default appearance.
 *
 * @var object $data
 * @var bool   $is_preview
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

if ( empty( $data->should_render ) ) {
	if ( $is_preview ) {
		printf( '<div class="module-placeholder">%s</div>', esc_html__( 'Fill in the block in the sidebar.', 'starter-flexible' ) );
	}
	return;
}
?><section class="<?php echo esc_attr( $data->module_class ); ?>"<?php if ( $data->anchor ) : ?> id="<?php echo esc_attr( $data->anchor ); ?>"<?php endif; ?>>
	<div class="se-hero__bg" aria-hidden="true"></div>
	<div class="se-wrap se-hero__grid">
		<div class="se-hero__copy" data-reveal>
			<?php if ( '' !== trim( (string) $data->eyebrow ) ) : ?>
				<p class="se-kicker"><span class="se-kicker__dot"></span><?php echo esc_html( $data->eyebrow ); ?></p>
			<?php endif; ?>
			<h1 class="se-hero__title">
				<?php echo esc_html( $data->headline ); ?>
				<?php if ( '' !== trim( (string) $data->headline_accent ) ) : ?>
					<span class="se-grad"><?php echo esc_html( $data->headline_accent ); ?></span>
				<?php endif; ?>
			</h1>
			<?php if ( '' !== trim( (string) $data->lead ) ) : ?>
				<p class="se-hero__lead"><?php echo esc_html( $data->lead ); ?></p>
			<?php endif; ?>
			<?php if ( $data->primary_html || $data->secondary_html ) : ?>
				<div class="se-actions">
					<?php echo $data->primary_html . $data->secondary_html; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- built escaped. ?>
				</div>
			<?php endif; ?>
		</div>
		<?php if ( 'scan' === $data->visual ) : ?>
			<div class="se-hero__visual" data-reveal>
				<?php get_template_part( 'template-parts/se/visual', null, array( 'kind' => 'scan', 'hero' => true ) ); ?>
			</div>
		<?php endif; ?>
	</div>
	<?php if ( $data->ticker ) : ?>
		<div class="se-ticker" aria-label="What we build">
			<?php /* Two copies run end to end; the second is hidden from readers. */ ?>
			<div class="se-ticker__track">
				<?php for ( $copy = 0; $copy < 2; $copy++ ) : ?>
					<ul class="se-ticker__list"<?php echo $copy ? ' aria-hidden="true"' : ''; ?>>
						<?php foreach ( $data->ticker as $item ) : ?>
							<li><?php echo esc_html( $item ); ?></li>
						<?php endforeach; ?>
					</ul>
				<?php endfor; ?>
			</div>
		</div>
	<?php endif; ?>
</section>
