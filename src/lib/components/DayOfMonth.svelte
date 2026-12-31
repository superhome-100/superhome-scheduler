<script lang="ts">
	import { type DateReservationSummary, ReservationCategory } from '$types';
	import { storedCurrentDay } from '$lib/client/clock';

	import { getCategoryDatePath } from '$lib/url';
	import { storedSettings } from '$lib/client/stores';
	import { isOpenForBooking } from '$lib/utils';

	export let date: string;
	export let category: ReservationCategory;
	export let summary: DateReservationSummary;

	$: today = date === $storedCurrentDay;
	$: isOpen = isOpenForBooking($storedSettings, date, category, null);
</script>

<div class="month-day overflow-hidden h-full" class:today>
	<a
		aria-current={today ? 'date' : undefined}
		class="no-underline"
		href={getCategoryDatePath(category, date)}
	>
		<div class="h-full {isOpen ? '' : 'closed-day'}">
			<p>{Number(date.slice(-2))}</p>
			{#if summary}
				{#if category === 'openwater' && summary.openwater.AM + summary.openwater.PM > 0}
					<div class="rsv openwater session-count" class:full={summary.openwater.ow_am_full}>
						<span>AM</span><span>+{summary.openwater.AM}</span>
					</div>
					<div
						class="rsv openwater session-count afternoon"
						class:full={summary.openwater.ow_pm_full}
					>
						<span>PM</span><span>+{summary.openwater.PM}</span>
					</div>
				{/if}

				{#if category === 'pool' && summary.pool}
					<div
						class="mx-auto mt-4 flex items-center justify-center text-sm rounded-xl h-6 w-10 rsv {category}"
					>
						+{summary.pool}
					</div>
				{/if}

				{#if category === 'classroom' && summary.classroom}
					<div
						class="mx-auto mt-4 flex items-center justify-center text-sm rounded-xl h-6 w-10 rsv {category}"
					>
						+{summary.classroom}
					</div>
				{/if}
			{/if}
		</div>
	</a>
</div>

<style>
	.closed-day {
		background-image: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40'><text y='24' font-size='24'>🔒</text></svg>");
		background-repeat: no-repeat;
		background-position: center 32px;
	}
</style>
