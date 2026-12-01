<script setup>
import { ref } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../api/client';
import FormDialog from './FormDialog.vue';

const route = useRoute();
const open = ref(false);
const email = ref('');
const message = ref('');
const error = ref('');
const sent = ref(false);
const busy = ref(false);

async function send() {
    busy.value = true;
    error.value = '';
    try {
        const page = route.path.startsWith('/tree/') ? '/tree/:link' : route.path;
        await api.post('/feedback', { page, email: email.value || null, message: message.value });
        sent.value = true;
        message.value = '';
    } catch (e) {
        error.value = e.response?.status === 429 ? 'Слишком много сообщений. Попробуйте через минуту.' :
            e.response?.data?.message || 'Не удалось отправить сообщение.';
    } finally {
        busy.value = false;
    }
}
</script>

<template>
    <button type="button" class="text-sm underline underline-offset-4" @click="open = true; sent = false; error = ''">
        Обратная связь / сообщить об ошибке
    </button>
    <FormDialog v-if="open" title="Обратная связь" @close="open = false">
        <p v-if="sent" role="status">Сообщение отправлено.</p>
        <form v-else class="space-y-3" @submit.prevent="send">
            <label class="block">Сообщение<textarea v-model.trim="message" maxlength="4000" required class="input min-h-28" /></label>
            <label class="block">Email для ответа (необязательно)<input v-model.trim="email" type="email" maxlength="255" class="input" /></label>
            <p v-if="error" role="alert" class="text-red-600">{{ error }}</p>
            <button class="btn-primary" :disabled="busy">Отправить</button>
        </form>
    </FormDialog>
</template>
