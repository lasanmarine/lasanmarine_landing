<?php
/**
 * SE Reel — the show piece: a wide dark panel where a scanned hull's point
 * cloud glows, settles and resolves into its lines (se-scan.js, mode reel).
 *
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

final class Starter_Flexible_Block_Se_Reel extends Starter_Flexible_Abstract_Block {
	protected function defaults(): array {
		return array( 'caption' => '', 'custom_class' => '' );
	}

	protected function base_class(): string {
		return 'se-reel';
	}

	protected function prepare( array $data ): array {
		$data['caption'] = trim( (string) $data['caption'] );
		return $data;
	}
}

function starter_flexible_block_data_se_reel( array $block ) {
	return ( new Starter_Flexible_Block_Se_Reel( $block ) )->data();
}
