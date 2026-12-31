<script lang="ts">
	import type { PageData } from './$types';

	/** How often each feeling was chosen, and what those days had. */
	let { data }: { data: PageData } = $props();

	const percent = (share: number) => `${Math.round(share * 100)}%`;
	const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;
	const [now, before] = $derived(data.daysWithMood);
	const canCompare = $derived(data.feelings.some(({ mood }) => mood));
</script>

<section>
	<div class="head">
		<h2>Feelings</h2>
		<small>What happened on the same days. It doesn’t show a cause.</small>
	</div>
	{#if !canCompare}
		<p>
			Not enough yet to compare days. It takes {data.neededDays} days with a feeling and {data.neededDays}
			without.
		</p>
	{/if}
	<ul>
		{#each data.feelings as { name, days: count, daysBefore, mood, habits } (name)}
			<li>
				<h3>{name}</h3>
				<p>
					<strong>{count} of {days(now)}</strong>
					{#if daysBefore !== null}
						<small>{daysBefore} of {before} the {data.view} before</small>
					{/if}
				</p>
				{#if mood}
					<table>
						<thead>
							<tr><td></td><th scope="col">With it</th><th scope="col">Without</th></tr>
						</thead>
						<tbody>
							<tr>
								<th scope="row">Average mood</th>
								<td>{mood.with.toFixed(1)}</td>
								<td>{mood.without.toFixed(1)}</td>
							</tr>
							{#each habits as habit, i (i)}
								<tr>
									<th scope="row">{habit.name} done</th>
									<td>{percent(habit.with)}</td>
									<td>{percent(habit.without)}</td>
								</tr>
							{/each}
						</tbody>
					</table>
				{/if}
			</li>
		{/each}
	</ul>
</section>

<style>
	p {
		margin: 0;
	}

	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
		gap: 24px 48px;
		margin: 16px 0 0;
		padding: 0;
		list-style: none;
	}

	li {
		padding-top: 14px;
		border-top: 1px solid var(--line);
		overflow-wrap: anywhere;
	}

	h3 {
		margin: 0 0 4px;
		font: 600 17px var(--body);
	}

	li p {
		display: flex;
		flex-wrap: wrap;
		gap: 0 12px;
		align-items: baseline;
	}

	table {
		width: 100%;
		margin-top: 8px;
		border-collapse: collapse;
		font-size: 15px;
	}

	:is(th, td) {
		padding: 4px 0;
		font-weight: 400;
		text-align: right;
	}

	thead th {
		width: 74px;
		color: var(--mute);
		font-size: 14px;
	}

	th[scope='row'] {
		text-align: left;
	}

	td {
		font-weight: 600;
	}
</style>
