<script setup>
defineProps({ person: { type: Object, required: true }, self: Boolean });
const currentYear = new Date().getFullYear();
</script>

<template>
    <div class="grid gap-3 sm:grid-cols-2">
        <label>Имя<input v-model.trim="person.first_name" class="input" maxlength="100" autocomplete="off" /></label>
        <label>Фамилия<input v-model.trim="person.last_name" class="input" maxlength="100" autocomplete="off" /></label>
        <label v-if="!self" class="sm:col-span-2">Статус
            <select v-model="person.life_status" class="input">
                <option value="">Неизвестно</option><option value="alive">Жив / жива</option><option value="deceased">Ушёл / ушла из жизни</option>
            </select>
        </label>
        <label>Год рождения<input v-model.number="person.birth_year" class="input" type="number" min="1" :max="currentYear" :disabled="!!person.birth_date" /></label>
        <label>Дата рождения<input v-model="person.birth_date" class="input" type="date" /></label>
        <template v-if="person.life_status === 'deceased'">
            <label>Год смерти<input v-model.number="person.death_year" class="input" type="number" min="1" :max="currentYear" :disabled="!!person.death_date" /></label>
            <label>Дата смерти<input v-model="person.death_date" class="input" type="date" /></label>
        </template>
        <template v-if="self">
            <label>Род<input v-model.trim="person.clan" class="input" maxlength="100" placeholder="Например, Жуз" /></label>
            <label>Подрод<input v-model.trim="person.subclan" class="input" maxlength="100" placeholder="Например, Ру или Пой" /></label>
        </template>
    </div>
</template>
