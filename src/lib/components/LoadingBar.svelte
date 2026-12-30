<script lang="ts">
	export let styleClass: 'pink' | 'red' = 'pink';

	$: styleClass_ = ((s) => {
		switch (s) {
			default:
			case 'pink':
				return 'bg-openwater-bg-to';
			case 'red':
				return 'bg-red-500';
		}
	})(styleClass);
</script>

<div class="w-full">
	<div class="h-1.5 w-full bg-slate-100 overflow-hidden">
		<div class="progress w-full h-full left-right {styleClass_}" />
	</div>
</div>

<style>
	.progress {
		animation: progress 1s infinite linear;
	}

	.left-right {
		transform-origin: 0% 50%;
	}
	@keyframes progress {
		0% {
			transform: translateX(0) scaleX(0);
		}
		40% {
			transform: translateX(0) scaleX(0.4);
		}
		100% {
			transform: translateX(100%) scaleX(0.5);
		}
	}
</style>
