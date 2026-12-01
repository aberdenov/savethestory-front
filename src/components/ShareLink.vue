<script setup>
import { ref } from 'vue';

const props = defineProps({ url: { type: String, required: true }, label: { type: String, default: 'Поделиться' } });
const shown = ref(false);
const copied = ref(false);

async function copy() {
    shown.value = true;
    try {
        await navigator.clipboard.writeText(props.url);
        copied.value = true;
    } catch {
        copied.value = false;
    }
}
</script>

<template>
    <div class="space-y-2">
        <button type="button" class="btn-secondary" @click="copy">{{ label }}</button>
        <label v-if="shown" class="block text-sm">
            {{ copied ? 'Ссылка скопирована' : 'Ссылка для просмотра' }}
            <input class="input block max-w-lg text-slate-900" :value="url" readonly @focus="$event.target.select()" />
        </label>
    </div>
</template>
