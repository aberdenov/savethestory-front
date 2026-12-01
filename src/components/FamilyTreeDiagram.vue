<script setup>
import { computed } from 'vue';

const props = defineProps({ people: { type: Array, required: true } });
defineEmits(['select']);

const graph = computed(() => {
    const people = new Map(props.people.map(person => [person.id, person]));
    const neighbors = new Map(props.people.map(person => [person.id, []]));
    const connections = [];
    const couples = new Set();
    const connect = (from, to, spouse) => {
        if (!people.has(to)) return;
        if (spouse) {
            const key = [from, to].sort().join(':');
            if (couples.has(key)) return;
            couples.add(key);
        }
        const offset = spouse ? 0 : 1;
        neighbors.get(from).push([to, offset]);
        neighbors.get(to).push([from, -offset]);
        connections.push({ from, to, spouse });
    };

    for (const person of props.people) {
        for (const parent of person.parents || []) connect(parent, person.id, false);
        for (const spouse of person.spouses || []) connect(person.id, spouse, true);
    }

    const generations = new Map();
    for (const root of people.keys()) {
        if (generations.has(root)) continue;
        generations.set(root, 0);
        const queue = [root];
        for (const id of queue) {
            for (const [neighbor, offset] of neighbors.get(id)) {
                if (generations.has(neighbor)) continue;
                generations.set(neighbor, generations.get(id) + offset);
                queue.push(neighbor);
            }
        }
    }

    // Honor parent direction even when branches meet across generations.
    const positioned = new Set();
    function position(id) {
        if (positioned.has(id)) return;
        positioned.add(id);
        for (const parent of people.get(id).parents || []) {
            if (!people.has(parent)) continue;
            position(parent);
            generations.set(id, Math.max(generations.get(id), generations.get(parent) + 1));
        }
    }
    for (const id of people.keys()) position(id);

    const min = Math.min(0, ...generations.values());
    const rows = new Map();
    const nodes = new Map();
    for (const [id, generation] of generations) {
        const row = rows.get(generation) || 0;
        rows.set(generation, row + 1);
        nodes.set(id, { person: people.get(id), x: (generation - min) * 228 + 16, y: row * 104 + 16 });
    }

    return {
        nodes: [...nodes.values()],
        width: Math.max(1, ...[...nodes.values()].map(node => node.x + 200)),
        height: Math.max(1, ...[...nodes.values()].map(node => node.y + 88)),
        lines: connections.map(({ from, to, spouse }) => {
            const a = nodes.get(from);
            const b = nodes.get(to);
            const right = a.x < b.x;
            const sameColumn = a.x === b.x;
            const x1 = a.x + (right ? 184 : 0);
            const x2 = b.x + (!sameColumn && !right ? 184 : 0);
            const y1 = a.y + 36;
            const y2 = b.y + 36;
            const middle = a.x === b.x ? a.x - 9 : (x1 + x2) / 2;
            return { key: from + ':' + to + ':' + spouse, spouse, path: `M ${x1} ${y1} H ${middle} V ${y2} H ${x2}` };
        }),
    };
});
</script>

<template>
    <div class="overflow-auto rounded-2xl border bg-slate-50" tabindex="0" aria-label="Схема семейного древа">
        <div class="relative" :style="{ width: graph.width + 'px', height: graph.height + 'px' }">
            <svg aria-hidden="true" class="pointer-events-none absolute inset-0" :width="graph.width" :height="graph.height">
                <path v-for="line in graph.lines" :key="line.key" :d="line.path" fill="none"
                    stroke="#64748b" stroke-width="2" :stroke-dasharray="line.spouse ? '4 4' : undefined" />
            </svg>
            <button v-for="{ person, x, y } in graph.nodes" :key="person.id" type="button"
                class="absolute flex h-[72px] w-[184px] items-center gap-2 rounded-xl border bg-white px-3 text-left shadow-sm hover:border-slate-500"
                :style="{ left: x + 'px', top: y + 'px' }" @click="$emit('select', person)">
                <img v-if="person.avatar || person.memorial?.main_photo" :src="person.avatar || person.memorial.main_photo"
                    class="h-10 w-10 shrink-0 rounded-full object-cover" alt="" referrerpolicy="no-referrer" />
                <span v-else class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100" aria-hidden="true">
                    {{ person.first_name?.[0] || '?' }}
                </span>
                <span class="min-w-0">
                    <span class="block truncate font-semibold">{{ [person.first_name, person.last_name].filter(Boolean).join(' ') || person.title || 'Имя неизвестно' }}</span>
                    <span class="block text-sm text-slate-500">{{ [person.birth_year, person.death_year].filter(Boolean).join(' — ') }}</span>
                </span>
            </button>
        </div>
    </div>
</template>
