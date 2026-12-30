<script lang="ts">
	import { storedUser as user } from '$lib/client/stores';
	import ReservationsPage from '$lib/components/ReservationsPage.svelte';
	import NavIcon from '$lib/components/NavIcon.svelte';
	import Chevron from '$lib/components/Chevron.svelte';

	const links = [
		{ icon: 'pool', label: 'Pool', href: '/multi-day/pool', calendar: true },
		{ icon: 'openwater', label: 'Open Water', href: '/multi-day/openwater', calendar: true },
		{ icon: 'classroom', label: 'Classroom', href: '/multi-day/classroom', calendar: true },
		{ icon: 'bookings', label: 'My Bookings', href: '/my-reservations' },
		{ icon: 'bills', label: 'My Bills', href: '/my-reservations?tab=completed' }
	];

	$: nickname = $user?.nickname?.trim() || $user?.name?.trim();
</script>

{#if $user && $user.status !== 'disabled'}
	<section class="welcome">
		<h1>
			Welcome{#if nickname}, <bdi>{nickname}</bdi>{/if}
		</h1>
		<nav aria-label="Quick links">
			{#each links as link}
				<a href={link.href} class={link.icon}>
					<NavIcon name={link.icon} />
					<span
						>{link.label}{#if link.calendar}{' '}<span class="calendar-label">Calendar</span
							>{/if}</span
					>
					<span class="arrow" aria-hidden="true"><Chevron direction="right" /></span>
				</a>
			{/each}
		</nav>
	</section>
{:else}
	<!-- Preserve the existing sign-in loader and account activation instructions. -->
	<ReservationsPage />
{/if}

<style>
	.welcome {
		max-width: 1080px;
		margin-inline: auto;
	}
	h1 {
		font-size: clamp(1.7rem, 3.2vw, 2.5rem);
		font-weight: 720;
		letter-spacing: -0.04em;
		line-height: 1.2;
		overflow-wrap: anywhere;
		margin: 0 0 clamp(20px, 4svh, 44px);
	}
	nav {
		display: grid;
		gap: clamp(10px, 1.6svh, 16px);
	}
	.pool {
		background: #e0f5f5;
	}
	.openwater {
		background: #e0edfc;
	}
	.classroom {
		background: #efeafb;
	}
	.bookings {
		background: #eaf3e5;
	}
	.bills {
		background: #fcf0df;
	}
	a {
		display: flex;
		align-items: center;
		gap: clamp(12px, 4vw, 22px);
		min-height: clamp(72px, 11.5svh, 104px);
		padding: 12px clamp(14px, 4vw, 24px);
		border-radius: 16px;
		color: #14243a;
		text-decoration: none;
		font-size: clamp(1rem, 4.7vw, 1.2rem);
		font-weight: 650;
		letter-spacing: -0.025em;
		line-height: 1.25;
	}
	a > :global(svg) {
		width: clamp(32px, 10vw, 44px);
		height: auto;
		flex: none;
		stroke-width: 1.5;
	}
	.arrow {
		margin-left: auto;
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
			grid-template-columns: repeat(6, minmax(0, 1fr));
			gap: clamp(14px, 1.6vw, 24px);
		}
		a {
			grid-column: span 2;
			flex-direction: column;
			justify-content: center;
			min-height: clamp(172px, 29svh, 304px);
			gap: clamp(16px, 3svh, 32px);
			text-align: center;
			font-size: clamp(1.25rem, 2vw, 1.75rem);
			padding: 20px 12px;
			border-radius: 20px;
		}
		.calendar-label {
			display: block;
		}
		a.bookings,
		a.bills {
			grid-column: span 3;
		}
		a > :global(svg) {
			width: clamp(56px, 6.5vw, 92px);
		}
		.arrow {
			display: none;
		}
	}
	@media (prefers-color-scheme: dark) {
		a {
			color: var(--mist-ink);
		}
		.pool {
			background: #183c42;
		}
		.openwater {
			background: #203956;
		}
		.classroom {
			background: #383151;
		}
		.bookings {
			background: #283e33;
		}
		.bills {
			background: #49382a;
		}
	}
</style>
