<template>
  <router-view />
</template>

<script setup lang="ts">
import { onMounted } from 'vue'
import { useUserStore, applyTheme } from '@/stores/user'

const store = useUserStore()
onMounted(() => applyTheme(store))
</script>
