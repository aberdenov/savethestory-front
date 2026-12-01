import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '../stores/auth';

import Login from '../views/auth/Login.vue';
import Register from '../views/auth/Register.vue';
import ForgotPassword from '../views/auth/ForgotPassword.vue';

import Dashboard from '../views/dashboard/Dashboard.vue';
import Plans from '../views/dashboard/Plans.vue';
import MemorialForm from '../views/dashboard/MemorialForm.vue';

import FamilyTree from '../views/dashboard/FamilyTree.vue';
import GoogleCallback from '../views/auth/GoogleCallback.vue';
import MemorialPublic from '../views/public/MemorialPublic.vue';

const routes = [
    { path: '/', redirect: '/dashboard' },
    { path: '/login', component: Login },
    { path: '/register', component: Register },
    { path: '/forgot-password', component: ForgotPassword },

    {
        path: '/dashboard',
        component: Dashboard,
        meta: { auth: true },
    },
    {
        path: '/dashboard/plans',
        component: Plans,
        meta: { auth: true },
    },
    {
        path: '/dashboard/memorials/new',
        component: MemorialForm,
        meta: { auth: true },
    },
    {
        path: '/dashboard/memorials/:id/edit',
        component: MemorialForm,
        meta: { auth: true },
    },

    { path: '/auth/google/callback', component: GoogleCallback },
    { path: '/dashboard/family-tree', component: FamilyTree, meta: { auth: true } },
    { path: '/tree/:token', component: FamilyTree },
    { path: '/m/:slug', component: MemorialPublic },
];

const router = createRouter({
    history: createWebHistory(),
    routes,
});

router.beforeEach((to) => {
    const auth = useAuthStore();

    if (to.meta.auth && !auth.isAuth) {
        return '/login';
    }
});

export default router;