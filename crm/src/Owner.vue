<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ControlProps, ControlEmits } from '@lh199.123/vue-schema-admin/pages'
import { teams } from './host'
const props = defineProps<ControlProps>()
const emit = defineEmits<ControlEmits>()
const group = ref(
  Math.max(
    0,
    teams.findIndex((t) => t.people.some((p) => p.id === props.value)),
  ),
)
const people = computed(() => teams[group.value]?.people ?? [])
</script>
<template>
  <select
    class="vsa-input"
    aria-label="组织"
    v-model="group"
    :disabled="disabled || readonly"
    @change="emit('update:value', '')"
  >
    <option v-for="(team, i) in teams" :key="team.name" :value="i">{{ team.name }}</option>
  </select>
  <select
    class="vsa-input"
    :id="id"
    aria-label="负责人"
    :value="value"
    :disabled="disabled || readonly"
    :aria-required="required || undefined"
    :aria-invalid="invalid || undefined"
    :aria-describedby="describedby"
    @blur="emit('blur')"
    @change="emit('update:value', ($event.target as HTMLSelectElement).value)"
  >
    <option value="">选择成员</option>
    <option v-for="p in people" :key="p.id" :value="p.id">{{ p.name }}</option>
  </select>
</template>
