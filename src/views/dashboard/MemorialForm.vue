<script setup>
import {
    computed,
    onBeforeUnmount,
    onMounted,
    reactive,
    ref,
} from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api, uploadImage } from '../../api/client';
import DashboardLayout from '../../layouts/DashboardLayout.vue';
import BurialMap from '../../components/BurialMap.vue';
import FeedbackForm from '../../components/FeedbackForm.vue';
import ShareLink from '../../components/ShareLink.vue';
import { memorialFactFields } from '../../components/memorialFacts';
import QrcodeVue from 'qrcode.vue';

const route = useRoute();
const familyPersonId = ref(null);
const router = useRouter();

const id = computed(() => route.params.id);
const error = ref('');
const uploadingMainPhoto = ref(false);
const qrBoxRef = ref(null);
const hostingExpiresAt = ref(null);
const autosaveStatus = ref('');
const autosaveTimer = ref(null);
const isAutosaving = ref(false);
const activeTab = ref('main');

const packageCode = ref('free');
const uploadingAsset = ref(false);
const assets = ref([]);

const plans = {
    free: {
        name: 'Free (социальный)',
        bioLimit: 200,
        media: false,
        guestbook: false,
    },
    memory: {
        name: 'Память (входной)',
        bioLimit: null,
        media: false,
        guestbook: false,
    },
    history: {
        name: 'История (основной)',
        bioLimit: null,
        media: true,
        guestbook: false,
    },
    legacy: {
        name: 'Наследие (премиум)',
        bioLimit: null,
        media: true,
        guestbook: true,
    },
};

const currentPlan = computed(
    () => plans[packageCode.value] || plans.free,
);

const tabs = [
    { key: 'main', label: 'Основное' },
    { key: 'facts', label: 'Факты' },
    { key: 'burial', label: 'Место захоронения' },
    { key: 'bio', label: 'Биография' },
    { key: 'timeline', label: 'Хронология' },
    { key: 'photos', label: 'Галерея' },
    { key: 'life', label: 'Этапы жизни' },
    { key: 'qualities', label: 'Качества' },
    { key: 'quotes', label: 'Воспоминания' },
];

const visibleTabs = computed(() => {
    if (packageCode.value === 'free' || packageCode.value === 'memory') {
        return tabs.filter((tab) =>
            ['main', 'bio', 'facts', 'burial'].includes(tab.key),
        );
    }

    if (packageCode.value === 'history') {
        return tabs.filter((tab) => tab.key !== 'quotes');
    }

    return tabs;
});

const form = reactive({
    full_name: '',
    slug: '',
    birth_date: '',
    death_date: '',
    main_photo: '',
    short_description: '',
    biography: '',
    closing_text: '',
    life_facts: {},
    burial_latitude: null,
    burial_longitude: null,
    burial_cemetery: '',
    burial_plot: '',
    facts: [
        {
            title: 'Человек света',
            text: 'Близкие вспоминают его как открытого и доброго человека.',
        },
    ],
    qualities: ['Доброта', 'Сила', 'Любовь к жизни'],
    photos: [],
    timelines: [],
    quotes: [],
    life_sections: [],
    assets: [],
});

const addPhoto = () => {
    form.photos.push({ image: '', caption: '' });
};

const addTimeline = () => {
    form.timelines.push({ period: '', description: '' });
};

const addQuote = () => {
    form.quotes.push({
        author_name: '',
        author_relation: '',
        text: '',
    });
};

const load = async () => {
    if (!id.value) {
        if (typeof route.query.person !== 'string') return;
        try {
            const { data } = await api.get('/family-tree');
            const person = data.people.find(item => item.id === route.query.person);
            if (!person || person.memorial_id) {
                error.value = 'Запись в древе изменилась. Откройте её снова.';
                return;
            }
            familyPersonId.value = person.id;
            form.full_name = [person.first_name, person.last_name].filter(Boolean).join(' ');
            form.birth_date = person.birth_date || '';
            form.death_date = person.death_date || '';
        } catch {
            error.value = 'Не удалось загрузить данные из древа.';
        }
        return;
    }

    const { data } = await api.get(`/memorials/${id.value}`);

    Object.assign(form, {
        ...data,
        birth_date: data.birth_date || '',
        death_date: data.death_date || '',
        facts: data.facts || [],
        life_facts: data.life_facts || {},
        qualities: data.qualities || [],
        photos: data.photos || [],
        timelines: data.timelines || [],
        quotes: data.quotes || [],
        life_sections: data.life_sections || data.lifeSections || [],
        assets: data.assets || [],
    });

    packageCode.value = data.package_code || 'free';
    hostingExpiresAt.value = data.hosting_expires_at;

    // Эти поля отправлять обратно при сохранении нельзя.
    delete form.package_code;
    delete form.package_started_at;
    delete form.hosting_expires_at;

    assets.value = data.assets || [];
};

function pickBurial({ latitude, longitude }) {
    form.burial_latitude = latitude;
    form.burial_longitude = longitude;
}

const savePayload = () => {
    const { slug, ...payload } = form;
    return payload;
};

const save = async () => {
    try {
        error.value = '';

        if (id.value) {
            await api.put(`/memorials/${id.value}`, savePayload());
        } else {
            await api.post('/memorials', { ...savePayload(), family_person_id: familyPersonId.value });
        }

        router.push(familyPersonId.value ? '/dashboard/family-tree' : '/dashboard');
    } catch (e) {
        error.value = e.response?.data?.message || 'Ошибка сохранения';
    }
};

const autosave = async () => {
    if (!id.value || isAutosaving.value) return;

    try {
        isAutosaving.value = true;
        error.value = '';

        await api.put(`/memorials/${id.value}`, savePayload());

        const now = new Date().toLocaleTimeString('ru-RU', {
            hour: '2-digit',
            minute: '2-digit',
        });

        autosaveStatus.value = `Автосохранено в ${now}`;
    } catch (e) {
        autosaveStatus.value = 'Ошибка автосохранения';
        error.value =
            e.response?.data?.message || 'Ошибка автосохранения';
    } finally {
        isAutosaving.value = false;
    }
};

const handleMainPhotoUpload = async (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    try {
        uploadingMainPhoto.value = true;
        form.main_photo = await uploadImage(file);
    } catch (e) {
        console.log(e);
        error.value =
            e.response?.data?.message || 'Не удалось загрузить фото';
        alert(error.value);
    } finally {
        uploadingMainPhoto.value = false;
    }
};

const handleGalleryMediaUpload = async (event, item) => {
    const file = event.target.files?.[0];

    if (!file) return;

    if (!id.value) {
        error.value =
            'Сначала сохраните анкету, затем загрузите файл в галерею.';
        return;
    }

    try {
        uploadingAsset.value = true;
        error.value = '';
        const body = new FormData();
        body.append('file', file);

        if (item.caption) {
            body.append('caption', item.caption);
        }

        const { data } = await api.post(
            `/memorials/${id.value}/media`,
            body,
            {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            },
        );

        assets.value.push(data.asset);

        const index = form.photos.indexOf(item);
        if (index !== -1) {
            form.photos.splice(index, 1);
        }
    } catch (e) {
        console.log(e);
        error.value = e.response?.data?.message || 'Не удалось загрузить файл';
        alert(error.value);
    } finally {
        uploadingAsset.value = false;
        event.target.value = '';
    }
};

const handleAssetUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';

    if (!file) return;

    if (!id.value) {
        error.value =
            'Сначала сохраните анкету, затем загрузите медиафайл.';
        return;
    }

    try {
        uploadingAsset.value = true;

        const body = new FormData();
        body.append('file', file);

        const { data } = await api.post(
            `/memorials/${id.value}/media`,
            body,
            {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            },
        );

        assets.value.push(data.asset);
    } catch (e) {
        error.value =
            e.response?.data?.message || 'Не удалось загрузить файл';
    } finally {
        uploadingAsset.value = false;
    }
};

const deleteAsset = async (asset, index) => {
    if (!confirm('Удалить файл?')) return;

    await api.delete(
        `/memorials/${id.value}/media/${asset.id}`,
    );

    assets.value.splice(index, 1);
};

const addFact = () => {
    if (!Array.isArray(form.facts)) {
        form.facts = [];
    }

    form.facts.push({
        title: '',
        text: '',
    });
};

const removeFact = (index) => {
    form.facts.splice(index, 1);
};

const publicUrl = computed(() => {
    if (!form.slug) return '';

    const siteOrigin =
        import.meta.env.VITE_PUBLIC_SITE_URL || window.location.origin;

    return `${siteOrigin}/m/${form.slug}`;
});

const downloadQr = async () => {
    const canvas = qrBoxRef.value?.querySelector('canvas');

    if (!canvas) {
        alert('QR-код еще не готов');
        return;
    }

    const bigCanvas = document.createElement('canvas');
    const size = 2000;

    bigCanvas.width = size;
    bigCanvas.height = size;

    const ctx = bigCanvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);

    const img = new Image();
    img.src = canvas.toDataURL('image/png');

    img.onload = () => {
        ctx.drawImage(img, 0, 0, size, size);

        const link = document.createElement('a');
        link.download = `memorial-${form.slug || 'qr'}-qr.png`;
        link.href = bigCanvas.toDataURL('image/png');

        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };
};

const addQuality = () => {
    if (!Array.isArray(form.qualities)) {
        form.qualities = [];
    }

    form.qualities.push('');
};

const removeQuality = (index) => {
    form.qualities.splice(index, 1);
};

const addLifeSection = () => {
    if (!Array.isArray(form.life_sections)) {
        form.life_sections = [];
    }

    form.life_sections.push({
        title: '',
        text: '',
        sort_order: form.life_sections.length,
    });
};

const removeLifeSection = (index) => {
    form.life_sections.splice(index, 1);
};

const approveQuote = async (quote) => {
    if (!quote.id) return;

    await api.post(`/memorial-quotes/${quote.id}/approve`);
    quote.status = 'approved';
};

const rejectQuote = async (quote) => {
    if (!quote.id) return;

    await api.post(`/memorial-quotes/${quote.id}/reject`);
    quote.status = 'rejected';
};

const deleteQuote = async (quote, index) => {
    if (!confirm('Удалить воспоминание?')) return;

    if (quote.id) {
        await api.delete(`/memorial-quotes/${quote.id}`);
    }

    form.quotes.splice(index, 1);
};

onMounted(async () => {
    await load();

    if (id.value) {
        autosaveTimer.value = setInterval(autosave, 15 * 60 * 1000);
    }
});

onBeforeUnmount(() => {
    if (autosaveTimer.value) {
        clearInterval(autosaveTimer.value);
    }
});
</script>

<template>
    <DashboardLayout>
        <div
            v-if="id"
            class="mb-6 rounded-2xl border border-blue-100 bg-blue-50 px-5 py-4 text-sm text-blue-700"
        >
            Автосохранение включено: изменения сохраняются каждые 15 минут.
            <span v-if="isAutosaving" class="font-semibold">
                Идет сохранение...
            </span>
            <span v-else-if="autosaveStatus" class="font-semibold">
                {{ autosaveStatus }}
            </span>
        </div>

        <div class="mb-6">
            <router-link
                to="/dashboard"
                class="text-sm font-semibold text-slate-500"
            >
                ← Назад
            </router-link>

            <h1 class="mt-2 text-3xl font-bold">
                {{ id ? 'Редактировать анкету' : 'Новая анкета' }}
            </h1>
        </div>

        <div class="mb-6 rounded-2xl bg-white p-2 shadow-sm">
            <div class="flex flex-wrap gap-2 overflow-x-auto">
                <button
                    v-for="tab in visibleTabs"
                    :key="tab.key"
                    type="button"
                    class="whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition"
                    :class="
                        activeTab === tab.key
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    "
                    @click="activeTab = tab.key"
                >
                    {{ tab.label }}
                </button>
            </div>
        </div>

        <form
            class="grid gap-6 lg:grid-cols-[1fr_360px]"
            @submit.prevent="save"
        >
            <div class="space-y-6">
                <section
                    v-if="activeTab === 'main'"
                    class="card space-y-4"
                >
                    <h2 class="text-xl font-bold">
                        Основная информация
                    </h2>

                    <label class="block">
                        <span class="label">ФИО</span>
                        <input
                            class="input mt-1"
                            v-model="form.full_name"
                        />
                    </label>

                    <div class="grid gap-4 md:grid-cols-2">
                        <label>
                            <span class="label">Дата рождения</span>
                            <input
                                class="input mt-1"
                                type="date"
                                v-model="form.birth_date"
                            />
                        </label>

                        <label>
                            <span class="label">Дата смерти</span>
                            <input
                                class="input mt-1"
                                type="date"
                                v-model="form.death_date"
                            />
                        </label>
                    </div>

                    <label
                        v-if="packageCode !== 'free'"
                        class="block"
                    >
                        <span class="label">Главное фото</span>
                        <input
                            type="file"
                            accept="image/*"
                            class="input mt-1"
                            @change="handleMainPhotoUpload"
                        />
                        <p
                            v-if="uploadingMainPhoto"
                            class="mt-2 text-sm text-slate-500"
                        >
                            Загрузка...
                        </p>
                        <img
                            v-if="form.main_photo"
                            :src="form.main_photo"
                            class="mt-4 h-56 w-full rounded-2xl object-cover"
                        />
                    </label>

                    <label class="block">
                        <span class="label">Короткое описание</span>
                        <textarea
                            class="input mt-1 min-h-24"
                            v-model="form.short_description"
                            :maxlength="
                                currentPlan.bioLimit
                                    ? currentPlan.bioLimit
                                        - form.biography.length
                                        + form.short_description.length
                                    : undefined
                            "
                        ></textarea>
                        <span
                            v-if="currentPlan.bioLimit"
                            class="mt-1 block text-right text-xs text-slate-400"
                        >
                            {{ form.short_description.length + form.biography.length }}/{{ currentPlan.bioLimit }}
                        </span>
                    </label>
                </section>

                <section v-if="activeTab === 'burial'" class="card space-y-4">
                    <h2 class="text-xl font-bold">Место захоронения</h2>
                    <p class="text-sm text-slate-600">Нажмите на место на карте или введите координаты вручную. Точка будет видна на опубликованной странице.</p>
                    <BurialMap :latitude="form.burial_latitude" :longitude="form.burial_longitude" editable @pick="pickBurial" />
                    <div class="grid gap-3 sm:grid-cols-2">
                        <label>Широта<input v-model.number="form.burial_latitude" type="number" min="-90" max="90" step="any" class="input" /></label>
                        <label>Долгота<input v-model.number="form.burial_longitude" type="number" min="-180" max="180" step="any" class="input" /></label>
                        <label>Кладбище<input v-model.trim="form.burial_cemetery" maxlength="255" class="input" /></label>
                        <label>Участок или ряд<input v-model.trim="form.burial_plot" maxlength="255" class="input" /></label>
                    </div>
                    <button type="button" class="btn-secondary" @click="pickBurial({ latitude: null, longitude: null })">Убрать точку</button>
                </section>

                <section
                    v-if="activeTab === 'facts'"
                    class="card space-y-4"
                >
                    <div class="grid gap-3 md:grid-cols-2">
                        <label v-for="(label, key) in memorialFactFields" :key="key" class="block">
                            <span class="label">{{ label }}</span>
                            <textarea v-model="form.life_facts[key]" class="input mt-1" maxlength="2000" rows="2" />
                        </label>
                    </div>
                    <div v-if="currentPlan.media" class="space-y-3">
                        <div class="flex items-center justify-between">
                            <span class="label">Факты</span>
                            <button
                                type="button"
                                class="btn-secondary !py-2"
                                @click="addFact"
                            >
                                Добавить факт
                            </button>
                        </div>

                        <div
                            v-for="(fact, index) in form.facts"
                            :key="index"
                            class="grid gap-3 rounded-2xl border border-gray-200 p-4 md:grid-cols-2"
                        >
                            <label class="block">
                                <span class="label">Заголовок</span>
                                <input
                                    class="input mt-1"
                                    v-model="fact.title"
                                    placeholder="Например: Любимый город"
                                />
                            </label>

                            <label class="block">
                                <span class="label">Текст</span>
                                <textarea
                                    class="input mt-1 min-h-24"
                                    v-model="fact.text"
                                    placeholder="Например: Алматы"
                                ></textarea>
                            </label>

                            <div class="md:col-span-2">
                                <button
                                    type="button"
                                    class="text-sm text-red-500"
                                    @click="removeFact(index)"
                                >
                                    Удалить
                                </button>
                            </div>
                        </div>
                    </div>
                </section>

                <section
                    v-if="activeTab === 'bio'"
                    class="card space-y-4"
                >
                    <h2 class="text-xl font-bold">Биография</h2>

                    <textarea
                        class="input min-h-48"
                        v-model="form.biography"
                        :maxlength="
                            currentPlan.bioLimit
                                ? currentPlan.bioLimit
                                    - form.short_description.length
                                    + form.biography.length
                                : undefined
                        "
                    ></textarea>

                    <span
                        v-if="currentPlan.bioLimit"
                        class="block text-right text-xs text-slate-400"
                    >
                        {{ form.short_description.length + form.biography.length }}/{{ currentPlan.bioLimit }}
                    </span>
                </section>

                <section
                    v-if="activeTab === 'timeline'"
                    class="card space-y-4"
                >
                    <div class="flex justify-between">
                        <h2 class="text-xl font-bold">Хронология</h2>
                        <button
                            type="button"
                            class="btn-secondary !py-2"
                            @click="addTimeline"
                        >
                            Добавить
                        </button>
                    </div>

                    <div
                        v-for="(item, index) in form.timelines"
                        :key="index"
                        class="grid gap-3 rounded-2xl bg-slate-50 p-4"
                    >
                        <input
                            class="input"
                            v-model="item.period"
                            placeholder="Период"
                        />
                        <textarea
                            class="input"
                            v-model="item.description"
                            placeholder="Описание"
                        ></textarea>
                    </div>
                </section>

                <section
                    v-if="activeTab === 'photos'"
                    class="card space-y-4"
                >
                    <div class="flex justify-between">
                        <h2 class="text-xl font-bold">Галерея</h2>
                        <button
                            type="button"
                            class="btn-secondary !py-2"
                            @click="addPhoto"
                        >
                            Добавить с подписью
                        </button>
                    </div>

                    <div
                        v-for="(item, index) in form.photos"
                        :key="index"
                        class="grid gap-3 rounded-2xl bg-slate-50 p-4"
                    >
                        <input
                            class="input"
                            v-model="item.caption"
                            placeholder="Подпись"
                        />
                        <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,audio/mpeg,audio/mp4,audio/wav,audio/ogg"
                            :disabled="uploadingAsset"
                            class="input"
                            @change="(event) => handleGalleryMediaUpload(event, item)"
                        />
                        <img
                            v-if="item.image"
                            :src="item.image"
                            class="h-48 w-full rounded-2xl object-cover"
                        />
                    </div>

                    <div class="border-t border-slate-100 pt-5">
                        <div class="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h3 class="font-bold">Фото, видео и аудио</h3>
                                <p class="text-sm text-slate-500">
                                    Галерея — до 100 МБ на тарифах «История» и «Наследие».
                                    На «Наследии» для воспоминаний выделено ещё 100 МБ отдельно.
                                </p>
                            </div>

                            <label class="btn-secondary cursor-pointer !py-2">
                                {{ uploadingAsset ? 'Загрузка…' : 'Загрузить в галерею' }}
                                <input
                                    class="hidden"
                                    type="file"
                                    accept="image/*,video/mp4,video/quicktime,audio/mpeg,audio/mp4,audio/wav,audio/ogg"
                                    :disabled="uploadingAsset || !id"
                                    @change="handleAssetUpload"
                                />
                            </label>
                        </div>

                        <p
                            v-if="!id"
                            class="mt-3 text-xs text-amber-700"
                        >
                            Сначала сохраните анкету, чтобы загружать файлы.
                        </p>

                        <div
                            v-if="assets.length"
                            class="mt-4 space-y-3"
                        >
                            <div
                                v-for="(asset, index) in assets"
                                :key="asset.id"
                                class="space-y-3 rounded-xl bg-slate-50 p-3 text-sm"
                            >
                                <img v-if="asset.type === 'image'" :src="asset.url" :alt="asset.caption || 'Фото из галереи'" class="max-h-64 w-full rounded-xl object-contain" />
                                <video v-else-if="asset.type === 'video'" :src="asset.url" controls playsinline preload="metadata" class="max-h-64 w-full rounded-xl" />
                                <audio v-else-if="asset.type === 'audio'" :src="asset.url" controls preload="metadata" class="w-full" />
                                <a
                                    class="truncate font-medium text-blue-700"
                                    :href="asset.url"
                                    target="_blank"
                                >
                                    {{ asset.caption || asset.url.split('/').pop() }}
                                    · {{ asset.type }}
                                </a>

                                <button
                                    type="button"
                                    class="shrink-0 text-red-600"
                                    @click="deleteAsset(asset, index)"
                                >
                                    Удалить
                                </button>
                            </div>
                        </div>
                    </div>
                </section>

                <section
                    v-if="activeTab === 'life'"
                    class="card space-y-4"
                >
                    <div class="flex items-center justify-between">
                        <div>
                            <h2 class="text-xl font-bold">Этапы жизни</h2>
                        </div>

                        <button
                            type="button"
                            class="btn-secondary !py-2"
                            @click="addLifeSection"
                        >
                            Добавить
                        </button>
                    </div>

                    <div
                        v-for="(item, index) in form.life_sections"
                        :key="index"
                        class="grid gap-3 rounded-2xl border border-gray-200 bg-slate-50 p-4"
                    >
                        <div class="grid gap-3 md:grid-cols-[180px_1fr]">
                            <label class="block">
                                <span class="label">Заголовок</span>
                                <input
                                    class="input mt-1 uppercase"
                                    v-model="item.title"
                                    placeholder="АЛМАТЫ"
                                />
                            </label>

                            <label class="block">
                                <span class="label">Описание</span>
                                <textarea
                                    class="input mt-1 min-h-24"
                                    v-model="item.text"
                                    placeholder="Описание этапа жизни..."
                                ></textarea>
                            </label>
                        </div>

                        <div class="flex justify-end">
                            <button
                                type="button"
                                class="text-sm text-red-500"
                                @click="removeLifeSection(index)"
                            >
                                Удалить
                            </button>
                        </div>
                    </div>
                </section>

                <section
                    v-if="activeTab === 'qualities'"
                    class="card space-y-4"
                >
                    <div class="flex items-center justify-between">
                        <h2 class="text-xl font-bold">Качества</h2>

                        <button
                            type="button"
                            class="btn-secondary !py-2"
                            @click="addQuality"
                        >
                            Добавить качество
                        </button>
                    </div>

                    <div
                        v-for="(quality, index) in form.qualities"
                        :key="index"
                        class="flex gap-3 rounded-2xl border border-gray-200 p-4"
                    >
                        <input
                            class="input"
                            v-model="form.qualities[index]"
                            placeholder="Например: Доброта"
                        />

                        <button
                            type="button"
                            class="text-sm text-red-500"
                            @click="removeQuality(index)"
                        >
                            Удалить
                        </button>
                    </div>
                </section>

                <section
                    v-if="activeTab === 'quotes'"
                    class="card space-y-4"
                >
                    <div class="flex justify-between">
                        <h2 class="text-xl font-bold">Воспоминания</h2>
                        <button
                            type="button"
                            class="btn-secondary !py-2"
                            @click="addQuote"
                        >
                            Добавить
                        </button>
                    </div>

                    <div
                        v-for="(item, index) in form.quotes"
                        :key="item.id || index"
                        class="grid gap-3 rounded-2xl bg-slate-50 p-4"
                        :class="{
                            'border border-yellow-300 bg-yellow-50': item.status === 'pending',
                            'border border-green-200 bg-green-50': item.status === 'approved',
                            'border border-red-200 bg-red-50': item.status === 'rejected',
                        }"
                    >
                        <div class="flex items-center justify-between gap-3">
                            <span
                                class="rounded-full px-3 py-1 text-xs font-semibold"
                                :class="{
                                    'bg-yellow-100 text-yellow-700': item.status === 'pending',
                                    'bg-green-100 text-green-700': item.status === 'approved' || !item.status,
                                    'bg-red-100 text-red-700': item.status === 'rejected',
                                }"
                            >
                                {{
                                    item.status === 'pending'
                                        ? 'На модерации'
                                        : item.status === 'rejected'
                                            ? 'Отклонено'
                                            : 'Одобрено'
                                }}
                            </span>

                            <button
                                type="button"
                                class="text-sm text-red-500"
                                @click="deleteQuote(item, index)"
                            >
                                Удалить
                            </button>
                        </div>

                        <input
                            class="input"
                            v-model="item.author_name"
                            placeholder="Автор"
                        />
                        <input
                            class="input"
                            v-model="item.author_relation"
                            placeholder="Кем приходится"
                        />
                        <textarea
                            class="input"
                            v-model="item.text"
                            placeholder="Текст"
                        ></textarea>

                        <img
                            v-if="item.media_url && item.media_url.match(/\.(jpg|jpeg|png|webp)(\?|$)/i)"
                            :src="item.media_url"
                            class="mt-4 max-h-80 rounded-2xl object-cover"
                        />

                        <video
                            v-else-if="item.media_url && item.media_url.match(/\.(mp4|mov)(\?|$)/i)"
                            :src="item.media_url"
                            controls
                            class="mt-4 w-full rounded-2xl"
                        />

                        <audio
                            v-else-if="item.media_url"
                            :src="item.media_url"
                            controls
                            class="mt-4 w-full"
                        />

                        <div
                            v-if="item.id"
                            class="flex flex-wrap gap-3"
                        >
                            <button
                                v-if="item.status !== 'approved'"
                                type="button"
                                class="rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white"
                                @click="approveQuote(item)"
                            >
                                Одобрить
                            </button>

                            <button
                                v-if="item.status !== 'rejected'"
                                type="button"
                                class="rounded-xl bg-red-100 px-4 py-2 text-sm font-semibold text-red-600"
                                @click="rejectQuote(item)"
                            >
                                Отклонить
                            </button>
                        </div>
                    </div>
                </section>
            </div>

            <aside class="space-y-4">
                <div class="card sticky top-6">
                    <h2 class="text-xl font-bold">Сохранение</h2>

                    <div class="mt-3 rounded-2xl bg-slate-50 p-4">
                        <p class="text-xs font-bold uppercase tracking-wide text-slate-400">
                            Текущий тариф
                        </p>

                        <p class="mt-1 font-bold">
                            {{ currentPlan.name }}
                        </p>

                        <p class="mt-1 text-sm text-slate-500">
                            {{
                                currentPlan.bioLimit
                                    ? `Биография до ${currentPlan.bioLimit} символов`
                                    : currentPlan.media
                                        ? 'Фото, видео и аудио'
                                        : 'Фото-аватар и полная биография'
                            }}
                        </p>

                        <router-link
                            v-if="id"
                            class="mt-3 inline-flex text-sm font-semibold text-blue-700"
                            :to="`/dashboard/plans?memorialId=${id}`"
                        >
                            Сменить тариф или продлить →
                        </router-link>

                        <router-link
                            v-else
                            class="mt-3 inline-flex text-sm font-semibold text-blue-700"
                            to="/dashboard/plans"
                        >
                            Посмотреть все тарифы →
                        </router-link>
                    </div>

                    <p class="mt-2 text-sm text-slate-500">
                        После сохранения можно публиковать страницу по ссылке.
                    </p>

                    <p
                        v-if="error"
                        class="mt-3 text-sm text-red-600"
                    >
                        {{ error }}
                    </p>

                    <button class="btn-primary mt-5 w-full">
                        Сохранить
                    </button>
                </div>

                <div class="card">
                    <h3 class="font-bold">Предпросмотр</h3>

                    <div class="mt-4 overflow-hidden rounded-2xl bg-[#0f1115] text-white">
                        <img
                            v-if="form.main_photo"
                            :src="form.main_photo"
                            class="h-48 w-full object-cover"
                        />

                        <div class="p-4">
                            <p class="font-serif text-2xl">
                                {{ form.full_name || 'ФИО' }}
                            </p>
                            <p class="text-sm text-white/60">
                                {{ form.birth_date }} — {{ form.death_date }}
                            </p>
                        </div>
                    </div>
                </div>

                <div v-if="form.slug" class="card space-y-3">
                    <ShareLink v-if="form.status === 'published' && (!hostingExpiresAt || new Date(hostingExpiresAt) > new Date())"
                        :url="publicUrl + '?view=1'" label="Поделиться страницей памяти" />
                    <h3 class="font-bold">QR-код страницы</h3>

                    <p class="mt-2 text-sm text-slate-500">
                        QR-код ведет на публичную страницу мемориала.
                    </p>

                    <div class="mt-4 flex justify-center">
                        <div
                            ref="qrBoxRef"
                            class="rounded-2xl bg-white p-3 shadow"
                        >
                            <QrcodeVue
                                :value="publicUrl"
                                :size="220"
                                level="H"
                            />
                        </div>
                    </div>

                    <p class="mt-4 break-all text-center text-sm text-slate-500">
                        {{ publicUrl }}
                    </p>

                    <button
                        type="button"
                        class="btn-secondary mt-4 w-full"
                        @click="downloadQr"
                    >
                        Скачать QR
                    </button>
                </div>
            </aside>
        </form>
        <div class="mt-6"><FeedbackForm /></div>
    </DashboardLayout>
</template>