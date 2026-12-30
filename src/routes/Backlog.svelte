<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import { addedText, type Todo } from '#lib/todo.ts';

	/** What can wait. On a phone it's one line that opens. */
	let { todos, today }: { todos: Todo[]; today: string } = $props();

	const detail = ({ minutes, addedDay }: Todo) =>
		[minutes && `${minutes} min`, addedText(addedDay, today)].filter(Boolean).join(', ');
</script>

<section aria-label="Backlog">
	<h3 class="heading">Backlog</h3>
	<details>
		<summary>Backlog, {todos.length} {todos.length === 1 ? 'item' : 'items'}</summary>
		{#each todos as todo (todo.id)}
			<div class="row">
				<div>
					<a href={resolve('/todos/[id]', { id: `${todo.id}` })}>{todo.name}</a>
					<small>{detail(todo)}</small>
				</div>
				<form method="POST" action="?/moveTodo" {@attach enhance()}>
					<input type="hidden" name="todo" value={todo.id} />
					<button class="move" name="to" value="today" aria-label="Do {todo.name} today">
						Do today
					</button>
				</form>
			</div>
		{:else}
			<p>Nothing here. “Later” moves a to-do to the backlog.</p>
		{/each}
	</details>
</section>

<style>
	.heading {
		display: none;
	}

	.row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		gap: 6px;
		align-items: center;
		min-height: 56px;
		padding: 4px 0;
		border-bottom: 1px solid var(--line);
		overflow-wrap: anywhere;
	}

	a {
		display: inline-block;
		padding: 4px 0;
		color: inherit;
		font-weight: 600;
		text-decoration: none;
	}

	a:hover {
		text-decoration: underline;
	}

	small {
		display: block;
	}

	p {
		margin: 0;
		color: var(--mute);
	}

	/* There's room for all of it on a wide screen. A browser that can't do this keeps the line that opens. */
	@supports selector(::details-content) {
		@media (min-width: 821px) {
			.heading {
				display: block;
			}

			summary {
				display: none;
			}

			details::details-content {
				content-visibility: visible;
				display: block;
			}
		}
	}
</style>
