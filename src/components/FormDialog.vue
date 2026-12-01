<script setup>
import { onMounted, ref, useId } from 'vue';

defineProps({ title: { type: String, required: true } });
const emit = defineEmits(['close']);
const dialog = ref(null);
const headingId = useId();
onMounted(() => dialog.value.showModal());
</script>

<template>
    <dialog ref="dialog" :aria-labelledby="headingId" class="m-auto max-h-[90vh] w-[min(92vw,36rem)] rounded-2xl
        bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-950/50" @cancel.prevent="emit('close')">
        <div class="mb-4 flex items-start justify-between gap-4">
            <h2 :id="headingId" class="text-xl font-bold">{{ title }}</h2>
            <button type="button" class="text-sm underline" @click="emit('close')">Закрыть</button>
        </div>
        <slot />
    </dialog>
</template>
