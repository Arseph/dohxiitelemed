<script setup lang="ts">
import WhatsNewDialog from '@/components/WhatsNewDialog.vue'
import { releasedVersion } from '@/changelog'

// The newest released changelog version, not package.json: work done ahead stays
// hidden until its release date (see changelog.ts)
const version = releasedVersion()

// The "What's new" dialog; it also opens itself once after each sign-in
const whatsNew = ref<InstanceType<typeof WhatsNewDialog> | null>(null)
</script>

<template>
  <div class="h-100 d-flex align-center justify-md-space-between justify-center">
    <!-- 👉 Footer: left content -->
    <span class="d-flex align-center text-medium-emphasis">
      Developed
      By <a
        href="https://dohsox.com"
        target="_blank"
        rel="noopener noreferrer"
        class="text-primary ms-1"
      >ICT Unit | Department of Health CHD XII</a>
    </span>
    <span class="d-md-flex gap-x-4 text-primary">
      <a
        href="#"
        class="text-primary font-weight-bold"
        title="What's new"
        @click.prevent="whatsNew?.open()"
      >Version {{ version }}</a>
    </span>
  </div>

  <WhatsNewDialog ref="whatsNew" />
</template>
