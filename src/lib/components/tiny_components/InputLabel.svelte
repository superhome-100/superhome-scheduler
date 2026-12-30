<script lang="ts">
	export let label = '';
	export let forInput = '';
</script>

<li class="booking-field" data-field={forInput}>
	<div class="field-label"><label for={forInput}>{label}</label></div>
	<div class="field-value">
		<slot />
	</div>
</li>
