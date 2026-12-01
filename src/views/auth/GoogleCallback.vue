<script setup>
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api } from '../../api/client';
import { useAuthStore } from '../../stores/auth';
import AuthLayout from '../../layouts/AuthLayout.vue';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const error = ref('');

onMounted(async () => {
    try {
        const pending = JSON.parse(sessionStorage.getItem('googleOAuth') || 'null');
        sessionStorage.removeItem('googleOAuth');
        if (!pending || pending.state !== route.query.state || typeof route.query.code !== 'string') {
            throw new Error('Вход через Google не завершён. Начните заново.');
        }
        const { data } = await api.post('/auth/google', { code: route.query.code, verifier: pending.verifier });
        auth.setSession(data);
        await router.replace(data.created ? '/dashboard/family-tree?start=1' : '/dashboard');
    } catch (e) {
        error.value = e.response?.data?.message || e.message;
        await router.replace({ path: route.path, query: {} });
    }
});
</script>

<template>
    <AuthLayout>
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-else>Вход через Google…</p>
        <router-link v-if="error" :to="auth.isAuth ? '/dashboard' : '/login'">Вернуться</router-link>
    </AuthLayout>
</template>
