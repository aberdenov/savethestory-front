<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { circleMarker, map as createMap, tileLayer } from 'leaflet';
import 'leaflet/dist/leaflet.css';

const props = defineProps({ latitude: [Number, String], longitude: [Number, String], editable: Boolean });
const emit = defineEmits(['pick']);
const element = ref(null);
let map;
let marker;

const point = computed(() => {
    if (props.latitude == null || props.longitude == null || props.latitude === '' || props.longitude === '') return null;
    const lat = Number(props.latitude);
    const lon = Number(props.longitude);
    return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
});

function draw() {
    if (!map) return;
    const next = point.value;
    if (!next) {
        marker?.remove();
        marker = null;
        return;
    }
    if (marker) marker.setLatLng(next);
    else marker = circleMarker(next, {
        radius: 8, color: '#fff', weight: 2, fillColor: '#be123c', fillOpacity: 1,
    }).addTo(map);
    if (!map.getBounds().contains(next)) map.panTo(next);
}

watch(point, draw);
onMounted(() => {
    map = createMap(element.value, { scrollWheelZoom: false }).setView(point.value || [48.02, 67.78], point.value ? 17 : 5);
    tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    if (props.editable) {
        map.on('click', ({ latlng }) => {
            const wrapped = latlng.wrap();
            emit('pick', { latitude: +wrapped.lat.toFixed(6), longitude: +wrapped.lng.toFixed(6) });
        });
    }
    draw();
});
onBeforeUnmount(() => map?.remove());
</script>

<template>
    <div ref="element" class="relative z-0 h-72 overflow-hidden rounded-xl border bg-slate-200"
        role="region" :aria-label="editable ? 'Выбор точки на карте' : 'Карта места захоронения'" />
</template>
