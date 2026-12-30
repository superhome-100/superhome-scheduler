<script lang="ts">
	import Chevron from './Chevron.svelte';

	const contacts = [
		{ name: 'WhatsApp', icon: 'whatsapp', href: 'https://wa.me/639763854480' },
		{ name: 'Instagram', icon: 'instagram', href: 'https://www.instagram.com/freedive_superhome/' },
		{ name: 'FB Messenger', icon: 'messenger', href: 'https://m.me/264870916703532' }
	];
</script>

<section aria-labelledby="activation-title">
	<div class="lock" aria-hidden="true">
		<svg viewBox="0 0 24 24">
			<rect x="4" y="10" width="16" height="12" rx="3" />
			<path d="M7 10V7a5 5 0 0 1 10 0v3m-5 6v2" />
			<circle cx="12" cy="15" r="1" fill="currentColor" />
		</svg>
	</div>
	<h1 id="activation-title">Account not activated</h1>
	<p>Please contact SuperHOME to activate your account.<br />Choose one of the options below.</p>

	<nav aria-label="Contact SuperHOME">
		{#each contacts as contact}
			<a class={contact.icon} href={contact.href} target="_blank" rel="noopener noreferrer">
				<svg aria-hidden="true" viewBox="0 0 24 24">
					{#if contact.icon === 'instagram'}
						<rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
						<circle cx="12" cy="12" r="4.5" />
						<circle cx="17.6" cy="6.5" r="1.2" stroke="none" fill="currentColor" />
					{:else}
						<path d="M3.6 17.4A10 10 0 1 1 7 20.7L2 22z" />
						{#if contact.icon === 'whatsapp'}
							<path
								fill="currentColor"
								stroke="none"
								d="M8.8 6.8c.5 0 .7.2.9.7l1 2.3c.2.5-.3 1-1 1.7a8 8 0 0 0 3.8 3.3l1.2-1.4c.2-.3.5-.3.9-.1l2.3 1.1c.4.2.4.5.3 1-.3 1.8-2.2 2.7-4.2 2-3.5-1.1-7.2-4.8-7.2-8 0-1.2.9-2.6 2-2.6Z"
							/>
						{:else}
							<path
								fill="currentColor"
								stroke="none"
								d="m5.4 15.3 5.4-6 3.1 2.4 4.8-3-5.4 6.1-3.1-2.4z"
							/>
						{/if}
					{/if}
				</svg>
				{contact.name}
				<span aria-hidden="true"><Chevron direction="right" /></span>
			</a>
		{/each}
	</nav>
</section>

<style>
	section {
		max-width: 940px;
		min-height: calc(100svh - 168px);
		margin-inline: auto;
		display: flex;
		flex-direction: column;
		justify-content: center;
		text-align: center;
		color: #14243a;
	}
	svg {
		width: clamp(34px, 10vw, 44px);
		flex: none;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.65;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.lock {
		display: grid;
		place-items: center;
		width: clamp(76px, 13svh, 132px);
		aspect-ratio: 1;
		border-radius: 50%;
		background: #ffeed5;
		margin: 0 auto clamp(14px, 2.5svh, 24px);
	}
	.lock svg {
		width: 56%;
	}
	h1 {
		font-size: clamp(1.5rem, 7vw, 2.5rem);
		font-weight: 720;
		line-height: 1.2;
		letter-spacing: -0.04em;
	}
	p {
		font-size: clamp(1rem, 1.6vw, 1.25rem);
		color: var(--mist-sub);
		line-height: 1.5;
		text-wrap: balance;
		margin: 14px 0 clamp(24px, 5svh, 48px);
	}
	nav {
		display: grid;
		gap: clamp(10px, 1.5svh, 16px);
	}
	a {
		display: flex;
		align-items: center;
		gap: clamp(12px, 4vw, 22px);
		padding: 12px clamp(14px, 4vw, 24px);
		min-height: clamp(64px, 10svh, 96px);
		border-radius: 16px;
		font-size: clamp(1rem, 4.7vw, 1.2rem);
		font-weight: 650;
		letter-spacing: -0.025em;
		line-height: 1.25;
		color: inherit;
		text-decoration: none;
	}
	a span {
		margin-left: auto;
	}
	.whatsapp {
		background: #e3f6e8;
	}
	.instagram {
		background: #fae6ed;
	}
	.messenger {
		background: #e0edfc;
	}
	@media (hover: hover) {
		a:hover {
			box-shadow: inset 0 0 0 2px currentColor;
		}
	}
	a:active {
		filter: brightness(0.95);
	}
	@media (min-width: 720px) {
		nav {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: clamp(14px, 1.5vw, 22px);
		}
		a {
			flex-direction: column;
			justify-content: center;
			min-height: clamp(160px, 26svh, 248px);
			padding: 20px 10px;
			font-size: clamp(1.2rem, 1.8vw, 1.55rem);
			border-radius: 20px;
		}
		a svg {
			width: clamp(58px, 6vw, 82px);
		}
		a span {
			display: none;
		}
	}
	@media (prefers-color-scheme: dark) {
		section {
			color: var(--mist-ink);
		}
		.lock {
			background: #49382a;
		}
		.whatsapp {
			background: #203e35;
		}
		.instagram {
			background: #472f40;
		}
		.messenger {
			background: #203956;
		}
	}
</style>
