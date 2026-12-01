<script setup>
import { ref } from 'vue';

defineProps({ label: { type: String, default: 'Продолжить с Google' } });

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const redirect = import.meta.env.VITE_GOOGLE_REDIRECT_URI || new URL('/auth/google/callback', location.origin).href;
const error = ref('');

async function start() {
    try {
        const random = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, '0')).join('');
        const state = random();
        const verifier = random();
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
        const challenge = btoa(String.fromCharCode(...digest)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        sessionStorage.setItem('googleOAuth', JSON.stringify({ state, verifier }));
        const params = new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirect,
            response_type: 'code',
            scope: 'openid email profile',
            state,
            code_challenge: challenge,
            code_challenge_method: 'S256',
            prompt: 'select_account',
        });
        location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + params);
    } catch {
        error.value = 'Не удалось открыть вход через Google.';
    }
}
</script>

<template>
    <div v-if="clientId" class="mt-4">
        <button type="button" class="btn-secondary w-full" @click="start">{{ label }}</button>
        <p v-if="error" role="alert" class="text-red-600">{{ error }}</p>
    </div>
</template>
