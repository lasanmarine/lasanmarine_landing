<?php
/**
 * The live illustrations of the Software Engineering pages. Decorative: each
 * one is hidden from screen readers, and the text beside it says the same.
 *
 * scan / viz — a hull drawn on a canvas (fe/src/behaviours/se-scan.js): a
 *              scanned point cloud resolving into fair lines, or a turning
 *              wireframe.
 * cad        — a node graph driving a hull model, with its code.
 * sim        — calculation code and the curve it produces.
 * web        — a dossier-tracking web app.
 * ai         — an agent's working trace, ending at the engineer's review.
 *
 * @var array $args kind, hero.
 * @package Starter_Flexible
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

$kind = (string) ( $args['kind'] ?? 'scan' );
$hero = ! empty( $args['hero'] );

$bar = static function ( string $title ): void {
	echo '<div class="se-win__bar"><i></i><i></i><i></i><span>' . esc_html( $title ) . '</span></div>';
};
?>
<div class="se-vis se-vis--<?php echo esc_attr( $kind ); ?><?php echo $hero ? ' se-vis--hero' : ''; ?>" aria-hidden="true">
	<?php if ( 'scan' === $kind || 'viz' === $kind ) : ?>
		<div class="se-win">
			<?php $bar( 'scan' === $kind ? 'hull_scan.e57 → hull.3dm' : 'viewer · hull.glb' ); ?>
			<div class="se-win__body se-scan">
				<canvas data-se-scan data-mode="<?php echo esc_attr( 'scan' === $kind ? 'scan' : 'wire' ); ?>"></canvas>
				<?php if ( 'scan' === $kind ) : ?>
					<ol class="se-stages">
						<li data-se-stage="0"><b>01</b> Point cloud</li>
						<li data-se-stage="1"><b>02</b> Fit surfaces</li>
						<li data-se-stage="2"><b>03</b> CAD model</li>
					</ol>
				<?php else : ?>
					<div class="se-scan__hud"><span>orbit</span><span>section</span><span>measure</span></div>
				<?php endif; ?>
			</div>
		</div>

	<?php elseif ( 'cad' === $kind ) : ?>
		<div class="se-win">
			<?php $bar( 'Grasshopper · structure.gh' ); ?>
			<div class="se-win__body se-graph">
				<svg viewBox="0 0 520 250" class="se-graph__svg">
					<g class="se-graph__wires">
						<path d="M128 52 C170 52 170 112 212 112" />
						<path d="M128 172 C170 172 170 128 212 128" />
						<path d="M330 112 C360 112 360 62 392 62" />
						<path d="M330 128 C360 128 360 182 392 182" />
					</g>
					<g class="se-graph__pulses">
						<path d="M128 52 C170 52 170 112 212 112" />
						<path d="M128 172 C170 172 170 128 212 128" />
						<path d="M330 112 C360 112 360 62 392 62" />
						<path d="M330 128 C360 128 360 182 392 182" />
					</g>
					<g class="se-graph__nodes">
						<g transform="translate(16 28)"><rect width="112" height="48" rx="8" /><text x="12" y="21">Hull surface</text><text x="12" y="37" class="sub">brep · 1</text></g>
						<g transform="translate(16 148)"><rect width="112" height="48" rx="8" /><text x="12" y="21">Frame spacing</text><text x="12" y="37" class="sub">0.50 m</text></g>
						<g transform="translate(212 92)" class="is-core"><rect width="118" height="56" rx="8" /><text x="12" y="23">Frames &amp; longs</text><text x="12" y="41" class="sub">your design rules</text></g>
						<g transform="translate(392 38)"><rect width="112" height="48" rx="8" /><text x="12" y="21">Plate expansion</text><text x="12" y="37" class="sub">DXF · nesting</text></g>
						<g transform="translate(392 158)"><rect width="112" height="48" rx="8" /><text x="12" y="21">Bake to Rhino</text><text x="12" y="37" class="sub">layers · names</text></g>
					</g>
				</svg>
				<pre class="se-code"><code><span class="k">var</span> frames = hull.<span class="f">Frames</span>(spacing);
<span class="k">foreach</span> (<span class="k">var</span> f <span class="k">in</span> frames)
    doc.<span class="f">Bake</span>(f.<span class="f">Trim</span>(deck), layer: <span class="s">"STR-FR"</span>);</code></pre>
			</div>
		</div>

	<?php elseif ( 'sim' === $kind ) : ?>
		<div class="se-win">
			<?php $bar( 'stability.py · run' ); ?>
			<div class="se-win__body se-sim">
				<pre class="se-code"><code><span class="k">def</span> <span class="f">gz_curve</span>(hull, case):
    <span class="k">for</span> heel <span class="k">in</span> <span class="f">range</span>(<span class="n">0</span>, <span class="n">61</span>, <span class="n">5</span>):
        wl = <span class="f">equilibrium</span>(hull, case, heel)
        <span class="k">yield</span> heel, <span class="f">righting_arm</span>(wl)

<span class="c"># checked against the approved booklet</span>
<span class="f">assert_close</span>(<span class="f">gz_curve</span>(hull, LC3), reference)</code></pre>
				<figure class="se-chart">
					<svg viewBox="0 0 300 170">
						<g class="se-chart__grid"><path d="M30 140 H290 M30 100 H290 M30 60 H290 M30 20 H290" /></g>
						<path class="se-chart__axis" d="M30 10 V140 H290" />
						<path class="se-chart__limit" d="M30 116 H290" />
						<path class="se-chart__area" d="M30 140 C70 120 100 70 140 46 C175 26 200 30 225 58 C250 88 270 120 290 140 Z" />
						<path class="se-chart__curve" d="M30 140 C70 120 100 70 140 46 C175 26 200 30 225 58 C250 88 270 120 290 140" />
						<circle class="se-chart__dot" cx="180" cy="33" r="4" />
						<text x="34" y="20">GZ</text><text x="262" y="158">heel°</text>
					</svg>
					<figcaption><span class="ok">●</span> criteria pass · LC3</figcaption>
				</figure>
			</div>
		</div>

	<?php elseif ( 'web' === $kind ) : ?>
		<div class="se-win">
			<?php $bar( 'app.yourcompany.com/dossiers' ); ?>
			<div class="se-win__body se-app">
				<aside class="se-app__side">
					<span class="is-on">Dossiers</span><span>Vessels</span><span>Customers</span><span>Payments</span><span>Reports</span>
				</aside>
				<div class="se-app__main">
					<div class="se-app__kpis">
						<div><b>24</b><span>open dossiers</span></div>
						<div><b>7</b><span>awaiting approval</span></div>
						<div><b>3</b><span>due this week</span></div>
					</div>
					<div class="se-app__table">
						<div class="row"><span>24 m steel trawler</span><em class="st st--draft">Drafting</em><i style="--w:62%"></i></div>
						<div class="row"><span>Fishery support vessel</span><em class="st st--sent">Submitted</em><i style="--w:84%"></i></div>
						<div class="row"><span>9.5 m passenger boat</span><em class="st st--ok">Approved</em><i style="--w:100%"></i></div>
						<div class="row"><span>Composite trawler refit</span><em class="st st--draft">Drafting</em><i style="--w:38%"></i></div>
					</div>
					<div class="se-app__bars"><i style="--h:40%"></i><i style="--h:65%"></i><i style="--h:52%"></i><i style="--h:80%"></i><i style="--h:70%"></i><i style="--h:92%"></i><i style="--h:76%"></i></div>
				</div>
			</div>
		</div>

	<?php elseif ( 'ai' === $kind ) : ?>
		<div class="se-win">
			<?php $bar( 'agent · technical documents' ); ?>
			<div class="se-win__body se-agent">
				<p class="se-agent__ask">Draft the stability section for the 24 m trawler and cite the rule clauses you used.</p>
				<ol class="se-agent__trace">
					<li><b>read</b> 3 project files · lines, lightship, tanks</li>
					<li><b>search</b> your rule library · 12 clauses matched</li>
					<li><b>draft</b> §4 Stability · loading conditions, criteria table</li>
					<li><b>check</b> 1 value differs from the booklet → flagged</li>
					<li class="is-wait"><b>review</b> waiting for engineer sign-off<span class="se-caret"></span></li>
				</ol>
			</div>
		</div>
	<?php endif; ?>
</div>
