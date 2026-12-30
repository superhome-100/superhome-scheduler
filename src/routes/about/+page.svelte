<script lang="ts">
	const version = __APP_VERSION__;
	const developers = [
		{ name: 'Michael Horgen', photo: '/credits/michael-horgen.webp' },
		{ name: 'Neil Molina', photo: '/credits/neil-molina.webp' },
		{ name: 'Máté Pék', photo: '/credits/mate-pek.webp' }
	];
</script>

<div class="page-heading"><h1>About</h1></div>

<section aria-label="SuperHOME Scheduler" class="about-panel">
	<header>
		<svg aria-hidden="true" viewBox="0 0 840 190" preserveAspectRatio="none">
			{#each [0, 10, 20, 30, 40, 50, 60] as offset}
				<path
					transform="translate(0 {offset})"
					d="M0 165 C160 96 252 221 447 134 S693 171 860 29"
				/>
			{/each}
		</svg>
		<img src="/android-chrome-192x192.png" alt="" width="80" height="80" />
		<div>
			<h2>SuperHOME Scheduler</h2>
			<p>Version {version}</p>
		</div>
	</header>
	<div class="credits">
		<h2>Credits</h2>
		<p>Core developers</p>
		<ul>
			{#each developers as developer (developer.name)}
				<li>
					<span class="portrait" aria-hidden="true">
						<img src={developer.photo} alt="" />
					</span>
					{developer.name}
				</li>
			{/each}
		</ul>
	</div>
</section>

<style>
	.about-panel {
		max-width: 860px;
		border: 1px solid var(--mist-line);
		border-radius: 18px;
		background: var(--mist-card);
		box-shadow: var(--mist-shadow);
		overflow: hidden;
	}
	header {
		background: linear-gradient(110deg, var(--mist-soft), var(--mist-tint));
		display: flex;
		align-items: center;
		gap: 20px;
		position: relative;
		isolation: isolate;
		padding: 44px 36px;
	}
	header svg {
		position: absolute;
		inset: 0;
		z-index: -1;
		width: 100%;
		height: 100%;
		fill: none;
		stroke: var(--mist-link);
		opacity: 0.13;
	}
	header img {
		flex-shrink: 0;
		border-radius: 50%;
		box-shadow: var(--mist-shadow);
	}
	h2 {
		font-size: 22px;
		font-weight: 680;
		line-height: 1.25;
		letter-spacing: -0.03em;
	}
	header h2 {
		font-size: clamp(19px, 3vw, 30px);
	}
	p {
		font-size: 15px;
		color: var(--mist-sub);
		margin-top: 5px;
	}
	.credits {
		padding: 30px 36px 40px;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		margin-top: 28px;
	}
	li {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
		font-weight: 600;
	}
	li + li {
		border-left: 1px solid var(--mist-line);
	}
	.portrait {
		width: 96px;
		height: 96px;
		overflow: hidden;
		border-radius: 50%;
		background: var(--mist-tint);
		box-shadow: 0 0 0 3px var(--mist-card), 0 0 0 4px var(--mist-line);
	}
	.portrait img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.portrait img[src$='michael-horgen.webp'] {
		transform: scale(1.34) translate(0, 0.6%);
	}
	.portrait img[src$='neil-molina.webp'] {
		transform: scale(1.72) translate(1%, 9%);
	}
	.portrait img[src$='mate-pek.webp'] {
		transform: scale(2.09) translate(1.5%, 15.7%);
	}
	@media (max-width: 620px) {
		header {
			gap: 12px;
			padding: 26px 16px;
		}
		header img {
			width: 54px;
			height: 54px;
		}
		.credits {
			padding: 22px 20px 8px;
		}
		.credits h2 {
			font-size: 19px;
		}
		ul {
			grid-template-columns: 1fr;
			margin-top: 6px;
		}
		li {
			flex-direction: row;
			padding: 18px 2px;
			gap: 18px;
		}
		li + li {
			border-left: 0;
			border-top: 1px solid var(--mist-line);
		}
		.portrait {
			width: 58px;
			height: 58px;
		}
	}
</style>
