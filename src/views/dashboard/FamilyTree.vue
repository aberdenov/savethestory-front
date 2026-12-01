<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { api, uploadImage } from '../../api/client';
import DashboardLayout from '../../layouts/DashboardLayout.vue';
import FamilyTreeDiagram from '../../components/FamilyTreeDiagram.vue';
import FamilyPersonFields from '../../components/FamilyPersonFields.vue';
import FormDialog from '../../components/FormDialog.vue';
import ShareLink from '../../components/ShareLink.vue';
import FeedbackForm from '../../components/FeedbackForm.vue';

const route = useRoute();
const publicMode = Boolean(route.params.token);
const layout = publicMode ? 'main' : DashboardLayout;
const siteOrigin = import.meta.env.VITE_PUBLIC_SITE_URL || location.origin;
const starter = [
    { id: 'self', title: 'О себе', parents: ['father', 'mother'] },
    { id: 'father', title: 'Отец', parents: ['father-father', 'father-mother'] },
    { id: 'mother', title: 'Мать', parents: ['mother-father', 'mother-mother'] },
    { id: 'father-father', title: 'Дедушка по отцу' },
    { id: 'father-mother', title: 'Бабушка по отцу' },
    { id: 'mother-father', title: 'Дедушка по матери' },
    { id: 'mother-mother', title: 'Бабушка по матери' },
];
const people = ref([]);
const memorials = ref([]);
const revision = ref(0);
const step = ref(1);
const token = ref(null);
const shareLiving = ref(false);
const savedShareLiving = ref(false);
const sharing = ref(false);
const wizard = ref(false);
const person = ref(null);
const selection = ref(null);
const editing = ref(false);
const relation = ref(null);
const loading = ref(true);
const busy = ref(false);
const error = ref('');
const loadError = ref('');
const shareUrl = computed(() => token.value ? new URL('/tree/' + token.value, siteOrigin).href : '');
const currentSlot = computed(() => starter[step.value - 1]);
const memorialById = computed(() => new Map(memorials.value.map(item => [item.id, item])));

const selected = computed(() => graphPeople.value.find(item => item.id === selection.value));
const displayName = item => [item?.first_name, item?.last_name].filter(Boolean).join(' ') || item?.title || 'Имя неизвестно';
const newPerson = (id, values = {}) => ({
    id, first_name: '', last_name: '', birth_year: null, birth_date: '', death_year: null,
    death_date: '', life_status: '', parents: [], spouses: [], ...values,
});

const graphPeople = computed(() => {
    if (publicMode) return people.value;
    const entries = new Map(people.value.map(item => [item.id, item]));
    const nodes = step.value === 8
        ? [...starter.map(slot => entries.get(slot.id) || { ...slot, placeholder: true }), ...people.value.filter(item => !starter.some(slot => slot.id === item.id))]
        : people.value;
    return nodes.map(item => {
        const memorial = memorialById.value.get(item.memorial_id);
        const slot = starter.find(candidate => candidate.id === item.id);
        const placeholderParents = step.value === 8 ? (slot?.parents || []).filter(id => !entries.has(id)) : [];
        return {
            ...item,
            title: slot?.title,
            birth_year: item.birth_year || memorial?.birth_date?.slice(0, 4),
            death_year: item.death_year || memorial?.death_date?.slice(0, 4),
            parents: [...new Set([...(item.parents || []), ...placeholderParents])].slice(0, 2),
            memorial,
        };
    });
});

function prepareStep(name = '') {
    const slot = currentSlot.value;
    if (!slot) return;
    const existing = people.value.find(item => item.id === slot.id);
    const [first_name = '', ...lastNames] = name.trim().split(/\s+/);
    person.value = newPerson(slot.id, existing || (slot.id === 'self' ? {
        first_name, last_name: lastNames.join(' '), life_status: 'alive',
    } : {}));
}

async function load() {
    try {
        const { data } = await api.get(publicMode ? '/public/family-trees/' + route.params.token : '/family-tree');
        people.value = data.people;
        if (!publicMode) {
            memorials.value = data.memorials;
            step.value = data.step;
            revision.value = data.revision;
            token.value = data.share_token;
            shareLiving.value = savedShareLiving.value = data.share_living;
            if (data.step < 8 && route.query.start === '1') await startWizard();
        }
    } catch {
        loadError.value = publicMode ? 'Ссылка недоступна.' : 'Не удалось загрузить древо.';
    } finally {
        loading.value = false;
    }
}

async function startWizard() {
    let name = '';
    if (step.value === 1 && !people.value.length) {
        try {
            const { data } = await api.get('/me');
            name = data.user.name;
        } catch {
            // The user can still enter a name manually.
        }
    }
    prepareStep(name);
    wizard.value = true;
}

function normalize(item) {
    return {
        ...item,
        birth_year: item.birth_date ? Number(item.birth_date.slice(0, 4)) : item.birth_year || null,
        death_year: item.life_status === 'deceased'
            ? (item.death_date ? Number(item.death_date.slice(0, 4)) : item.death_year || null) : null,
        death_date: item.life_status === 'deceased' ? item.death_date : null,
    };
}

function linkStarter(entries) {
    const ids = new Set(entries.map(item => item.id));
    return entries.map(item => {
        const slot = starter.find(candidate => candidate.id === item.id);
        const parents = [...new Set([...(item.parents || []), ...(slot?.parents || []).filter(id => ids.has(id))])];
        return { ...item, parents: parents.slice(0, 2) };
    });
}

async function save(entries, nextStep = step.value) {
    busy.value = true;
    error.value = '';
    try {
        const { data } = await api.put('/family-tree', {
            people: entries, step: nextStep, revision: revision.value,
        });
        people.value = data.people;
        step.value = data.step;
        revision.value = data.revision;
        return true;
    } catch (e) {
        error.value = Object.values(e.response?.data?.errors || {})[0]?.[0] ||
            e.response?.data?.message || 'Не удалось сохранить древо.';
        return false;
    } finally {
        busy.value = false;
    }
}

async function advance(skip = false) {
    const item = normalize(person.value);
    const hasInfo = [item.first_name, item.last_name, item.birth_year, item.death_year, item.clan, item.subclan,
        item.id !== 'self' && item.life_status].some(Boolean);
    const entries = skip || !hasInfo ? people.value : [...people.value.filter(current => current.id !== item.id), item];
    if (await save(linkStarter(entries), step.value + 1)) {
        if (step.value === 8) wizard.value = false;
        else prepareStep();
    }
}

function select(item) {
    error.value = '';
    selection.value = item.id;
    relation.value = null;
    editing.value = !!item.placeholder;
    const entry = people.value.find(entry => entry.id === item.id);
    person.value = newPerson(item.id, entry || (item.id === 'self' ? { life_status: 'alive' } : {}));
}

function addRelative(type) {
    relation.value = type;
    const id = 'person-' + Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16)).join('-');
    person.value = newPerson(id, type === 'child' ? { parents: [selection.value] } :
        type === 'spouse' ? { spouses: [selection.value] } : {});
    editing.value = true;
}

async function savePerson() {
    const item = normalize(person.value);
    let entries = people.value.some(entry => entry.id === item.id)
        ? people.value.map(entry => entry.id === item.id ? item : entry)
        : [...people.value, item];
    if (relation.value === 'parent') {
        entries = entries.map(entry => entry.id === selection.value ? { ...entry, parents: [...entry.parents, item.id] } : entry);
    }
    if (await save(selected.value?.placeholder ? linkStarter(entries) : entries)) {
        selection.value = item.id;
        editing.value = false;
        relation.value = null;
    }
}

async function upload(event) {
    const file = event.target.files[0];
    if (!file) return;
    const id = selection.value;
    busy.value = true;
    error.value = '';
    try {
        const avatar = await uploadImage(file);
        await save(people.value.map(item => item.id === id ? { ...item, avatar } : item));
    } catch (e) {
        error.value = e.response?.data?.message || 'Не удалось загрузить фото.';
    } finally {
        busy.value = false;
        event.target.value = '';
    }
}

async function updateShare(enabled) {
    busy.value = true;
    error.value = '';
    try {
        const { data } = await api.put('/family-tree/share', { enabled, share_living: shareLiving.value });
        token.value = data.share_token;
        shareLiving.value = savedShareLiving.value = data.share_living;
    } catch {
        error.value = 'Не удалось изменить доступ.';
    } finally {
        busy.value = false;
    }
}

async function removePerson() {
    if (!confirm('Удалить человека из древа?')) return;
    const id = selection.value;
    const entries = people.value.filter(item => item.id !== id).map(item => ({
        ...item,
        parents: (item.parents || []).filter(parent => parent !== id),
        spouses: (item.spouses || []).filter(spouse => spouse !== id),
    }));
    if (await save(entries)) selection.value = null;
}

function openEdit() {
    person.value = newPerson(selection.value, people.value.find(item => item.id === selection.value));
    editing.value = true;
}

function publicMemorial(item) {
    const memorial = item?.memorial;
    return memorial?.slug && (publicMode || (memorial.status === 'published' &&
        (!memorial.hosting_expires_at || new Date(memorial.hosting_expires_at) > new Date())));
}

const usedMemorials = computed(() => new Set(people.value.filter(item => item.id !== person.value?.id).map(item => item.memorial_id)));
onMounted(load);
</script>

<template>
    <component :is="layout" :class="publicMode ? 'mx-auto max-w-7xl space-y-5 p-5 py-10' : ''">
        <div class="mb-5 flex flex-wrap items-center justify-between gap-4">
            <div>
                <h1 class="text-3xl font-bold">Семейное древо</h1>
                <p v-if="!loading && !loadError" class="text-slate-600">Людей в древе: {{ people.length }}</p>
            </div>
            <button v-if="!publicMode && !loading && !loadError && people.length" class="btn-secondary"
                type="button" @click="sharing = true; error = ''">Поделиться древом</button>
        </div>

        <p v-if="loading" role="status">Загрузка…</p>
        <p v-else-if="loadError" role="alert">{{ loadError }}</p>
        <form v-else-if="wizard && currentSlot" class="card max-w-xl space-y-4" @submit.prevent="advance()">
            <div>
                <p class="text-sm font-semibold text-slate-600">Шаг {{ step }}/7</p>
                <progress class="w-full" :value="step" max="7" aria-label="Прогресс заполнения"></progress>
                <h2 class="text-xl font-bold">{{ currentSlot.title }}</h2>
            </div>
            <FamilyPersonFields :person="person" :self="step === 1" />
            <p v-if="error" role="alert" class="text-red-600">{{ error }}</p>
            <div class="flex flex-wrap gap-3">
                <button class="btn-primary" :disabled="busy">{{ step === 7 ? 'Сохранить и открыть древо' : 'Сохранить и продолжить' }}</button>
                <button type="button" class="btn-secondary" :disabled="busy" @click="advance(true)">Пропустить</button>
                <button type="button" :disabled="busy" class="text-sm underline" @click="wizard = false">Продолжить позже</button>
            </div>
        </form>
        <template v-else>
            <div v-if="!publicMode && step < 8" class="card mb-5 max-w-xl space-y-3">
                <h2 class="text-xl font-bold">Магическая семёрка</h2>
                <p>Добавьте себя, родителей и четырёх бабушек и дедушек. Неизвестные данные можно пропустить.</p>
                <button type="button" class="btn-primary" @click="startWizard">{{ step === 1 ? 'Начать' : 'Продолжить заполнение' }}</button>
            </div>
            <FamilyTreeDiagram v-if="graphPeople.length" :people="graphPeople" @select="select" />
            <p v-else-if="publicMode">В этом древе пока нет доступных для просмотра записей.</p>
        </template>

        <div v-if="!loading" class="mt-7"><FeedbackForm /></div>

        <FormDialog v-if="sharing" title="Ссылка на просмотр" @close="sharing = false">
            <div class="space-y-4">
                <label class="flex items-start gap-2">
                    <input v-model="shareLiving" type="checkbox" class="mt-1" />
                    Показывать живых родственников и людей с неизвестным статусом по ссылке и в блоке родственников на страницах памяти.
                </label>
                <p v-if="error" role="alert" class="text-red-600">{{ error }}</p>
                <div class="flex flex-wrap gap-2">
                    <button class="btn-primary" type="button" :disabled="busy || (!!token && shareLiving === savedShareLiving)"
                        @click="updateShare(true)">{{ token ? 'Сохранить настройки' : 'Включить доступ по ссылке' }}</button>
                    <button v-if="token" class="btn-secondary" :disabled="busy" type="button" @click="updateShare(false)">Отключить ссылку</button>
                </div>
                <ShareLink v-if="token" :key="token" :url="shareUrl" label="Скопировать ссылку" />
            </div>
        </FormDialog>

        <FormDialog v-if="selected" :title="editing && relation ? ({ parent: 'Добавить родителя', child: 'Добавить ребёнка', spouse: 'Добавить супруга(-у)' })[relation] : displayName(selected)"
            @close="selection = null; error = ''">
            <form v-if="editing" class="space-y-4" @submit.prevent="savePerson">
                <FamilyPersonFields :person="person" :self="person.id === 'self'" />
                <label class="block">Страница памяти
                    <select v-model="person.memorial_id" class="input">
                        <option :value="null">Без страницы памяти</option>
                        <option v-for="item in memorials.filter(item => !usedMemorials.has(item.id))" :key="item.id" :value="item.id">
                            {{ item.full_name }}
                        </option>
                    </select>
                </label>
                <label v-if="!selected.placeholder" class="block">Родители
                    <select v-model="person.parents" class="input" multiple size="4" aria-describedby="family-parents-help">
                        <option v-for="item in people.filter(item => item.id !== person.id)" :key="item.id" :value="item.id">{{ displayName(item) }}</option>
                    </select>
                </label>
                <p v-if="!selected.placeholder" id="family-parents-help" class="text-sm text-slate-600">Можно выбрать до двух родителей.</p>
                <p v-if="error" role="alert" class="text-red-600">{{ error }}</p>
                <button class="btn-primary" :disabled="busy">Сохранить</button>
            </form>
            <div v-else class="space-y-4">
                <div v-if="selected.memorial" class="space-y-1">
                    <p v-if="selected.memorial.life_facts?.birthplace">Место рождения: {{ selected.memorial.life_facts.birthplace }}</p>
                    <p v-if="selected.memorial.life_facts?.occupation">Род деятельности: {{ selected.memorial.life_facts.occupation }}</p>
                    <p class="text-sm text-slate-600">Фото: {{ (selected.memorial.photos_count || 0) + (selected.memorial.image_assets_count || 0) }} · Воспоминаний: {{ selected.memorial.quotes_count || 0 }}</p>
                </div>
                <p v-if="error" role="alert" class="text-red-600">{{ error }}</p>
                <div class="flex flex-wrap gap-2">
                    <router-link v-if="publicMemorial(selected)" class="btn-primary" :to="'/m/' + selected.memorial.slug + '?view=1'">Открыть</router-link>
                    <router-link v-else-if="!publicMode && selected.memorial" class="btn-primary" :to="'/dashboard/memorials/' + selected.memorial.id + '/edit'">Открыть</router-link>
                    <template v-if="!publicMode">
                        <router-link v-if="!selected.memorial && selected.life_status === 'deceased'" class="btn-primary"
                            :to="{ path: '/dashboard/memorials/new', query: { person: selected.id } }">Создать страницу памяти</router-link>
                        <button type="button" class="btn-secondary" :disabled="busy" @click="openEdit">Редактировать</button>
                        <button type="button" class="btn-secondary" :disabled="busy" @click="addRelative('child')">+ Ребёнок</button>
                        <button type="button" class="btn-secondary" :disabled="busy" @click="addRelative('spouse')">+ Супруг(-а)</button>
                        <button v-if="(people.find(item => item.id === selected.id)?.parents?.length || 0) < 2" type="button" class="btn-secondary" :disabled="busy" @click="addRelative('parent')">+ Родитель</button>
                    </template>
                </div>
                <template v-if="!publicMode">
                    <label class="block">Загрузить фото<input type="file" accept="image/*" class="block max-w-full text-sm" :disabled="busy" @change="upload" /></label>
                    <button v-if="selected.id !== 'self'" type="button" class="text-sm text-red-700 underline" :disabled="busy" @click="removePerson">Удалить из древа</button>
                </template>
            </div>
        </FormDialog>
    </component>
</template>
