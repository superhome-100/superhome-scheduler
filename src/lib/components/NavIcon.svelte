<script lang="ts">
	export let name: string;
	const paths: Record<string, string> = {
		bookings:
			'M7 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M7 3v4m10-4v4M7 5h10M8 13l3 3 5-5',
		bills:
			'M4 21V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v16l-2-2-2 2-2-2-2 2-2-2-2 2-2-2-2 2ZM8 8h8m-8 5h5',
		calendar: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 10h18M8 3v4m8-4v4',
		openwater: 'M2 7q2.5-3 5 0t5 0 5 0 5 0M2 12q2.5-3 5 0t5 0 5 0 5 0M2 17q2.5-3 5 0t5 0 5 0 5 0',
		pool: 'M6 14V6a3 3 0 0 1 6 0M15 14V6a3 3 0 0 1 6 0M6 9h9M6 13h9M2 18q2.5-3 5 0t5 0 5 0 5 0',
		classroom: 'M3 4h18v12H3ZM12 16v2m-4 3 4-3 4 3M6 8h7',
		users: 'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20a7 6 0 0 1 14 0M17 5a4 4 0 0 1 0 7m1 3q4 1 4 5',
		list: 'M9 5H5v16h14V5h-4M9 3h6v4H9ZM9 12h6m-6 4h6',
		buoy: 'M4 19a8 7 0 0 1 16 0H4ZM12 12V3l8 3-8 2M2 21h20',
		mail: 'M3 5h18v14H3ZM3 6l9 7 9-7',
		guide: 'M12 6Q7.5 3 2 4.5v14Q7.5 17 12 20q4.5-3 10-1.5v-14Q16.5 3 12 6Zm0 0v14',
		chat: 'M22 11.5c0 4.7-4.5 8.5-10 8.5a12 12 0 0 1-4.5-.9L2 21l1.7-4.8A7.7 7.7 0 0 1 2 11.5C2 6.8 6.5 3 12 3s10 3.8 10 8.5ZM8 11.5h.1m3.9 0h.1m3.9 0h.1',
		about: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 7.5v.25M11 11h1v5h1'
	};
</script>

<svg
	aria-hidden="true"
	width="21"
	height="21"
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="1.65"
	stroke-linecap="round"
	stroke-linejoin="round"
>
	<path d={paths[name]} />
</svg>
