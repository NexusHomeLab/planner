<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { keepFocus } from '#lib/keep-focus.ts';
	import CheckRow from '#lib/CheckRow.svelte';
	import { dueText, isLate, type Todo } from '#lib/todo.ts';

	/** What there is to do today. On an earlier day, only what was finished then. */
	interface Props {
		todos: Todo[];
		day: string;
		isToday: boolean;
		keepDay: string;
	}
	let { todos, day, isToday, keepDay }: Props = $props();

	const detail = ({ dueDay, minutes, finishedDay }: Todo) =>
		finishedDay
			? ''
			: [dueDay && dueText(dueDay, day), minutes && `${minutes} min`].filter(Boolean).join(', ');
</script>

<section aria-labelledby="todos">
	<h2 id="todos">To do</h2>
	{#each todos as todo (todo.id)}
		<CheckRow
			name={todo.name}
			finished={todo.finishedDay !== null}
			action="?/{todo.finishedDay ? 'reopenTodo' : 'finishTodo'}{keepDay}"
			detail={detail(todo)}
			late={isLate(todo, day)}
			href={resolve('/todos/[id]', { id: `${todo.id}` })}
		>
			{#snippet fields()}
				<input type="hidden" name="day" value={day} />
				<input type="hidden" name="todo" value={todo.id} />
			{/snippet}
			{#if !todo.finishedDay}
				<form method="POST" action="?/moveTodo" {@attach enhance(keepFocus())}>
					<input type="hidden" name="todo" value={todo.id} />
					<button
						class="move"
						name="to"
						value="backlog"
						aria-label="Move {todo.name} to the backlog"
					>
						Later
					</button>
				</form>
			{/if}
		</CheckRow>
	{/each}
	{#if isToday}
		<form method="POST" action="?/addTodo" class="add" {@attach enhance(keepFocus())}>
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
