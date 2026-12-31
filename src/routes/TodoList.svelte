<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { keepFocus } from '#lib/keep-focus.ts';
	import RequestId from '#lib/RequestId.svelte';
	import CheckRow from '#lib/CheckRow.svelte';
	import { formatDaysLeft } from '#lib/format.ts';
	import { dueText, isLate, type StepTodo, type Todo } from '#lib/todo.ts';

	/** What there is to do today. On an earlier day, only what was finished then. The next step of a goal is a to-do as well. */
	interface Props {
		todos: (Todo | StepTodo)[];
		day: string;
		isToday: boolean;
		keepDay: string;
	}
	let { todos, day, isToday, keepDay }: Props = $props();

	function detail(todo: Todo | StepTodo): string {
		if (todo.finishedDay) return 'goal' in todo ? `For ${todo.goal.name}` : '';
		const due = todo.dueDay && dueText(todo.dueDay, day);
		if (!('goal' in todo)) {
			return [due, todo.minutes && `${todo.minutes} min`].filter(Boolean).join(', ');
		}
		const { name, daysLeft } = todo.goal;
		if (due && isLate(todo, day)) return `${due} for ${name}`;
		return `Next step for ${name}${daysLeft === null ? '' : `, ${formatDaysLeft(daysLeft)}`}`;
	}
</script>

<section aria-labelledby="todos">
	<h2 id="todos" tabindex="-1">To do</h2>
	{#each todos as todo ('goal' in todo ? `step ${todo.id}` : todo.id)}
		{const isStep = $derived('goal' in todo)}
		{const finished = $derived(todo.finishedDay !== null)}
		<CheckRow
			name={todo.name}
			{finished}
			action="?/{finished ? 'reopen' : 'finish'}{isStep ? 'Step' : 'Todo'}{keepDay}"
			detail={detail(todo)}
			late={isLate(todo, day)}
			href={'goal' in todo
				? `${resolve('/goals')}#goal-${todo.goal.id}`
				: resolve('/todos/[id]', { id: `${todo.id}` })}
		>
			{#snippet fields()}
				<input type="hidden" name="day" value={day} />
				<input type="hidden" name={isStep ? 'step' : 'todo'} value={todo.id} />
			{/snippet}
			{#if !finished}
				<form
					method="POST"
					action="?/{isStep ? 'postponeStep' : 'moveTodo'}"
					{@attach enhance(keepFocus())}
				>
					<input type="hidden" name={isStep ? 'step' : 'todo'} value={todo.id} />
					<button
						class="move"
						name="to"
						value="backlog"
						aria-label={isStep
							? `Hide ${todo.name} until tomorrow`
							: `Move ${todo.name} to the backlog`}
					>
						Later
					</button>
				</form>
			{/if}
		</CheckRow>
	{/each}
	{#if isToday}
		<form method="POST" action="?/addTodo" class="add" {@attach enhance(keepFocus())}>
			<RequestId />
			<input
				name="name"
				maxlength="100"
				aria-label="New to-do"
				placeholder="Add a to-do"
				autocomplete="off"
				required
			/>
			<button class="pill">Add</button>
		</form>
	{/if}
</section>

<style>
	h2 {
		margin-bottom: 8px;
	}

	.add {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 84px;
		gap: 8px;
		padding-top: 16px;
	}
</style>
