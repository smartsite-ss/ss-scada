<template>
  <div class="setup-wizard">
    <h1>{{ t('system.setup.title') }}</h1>
    <p class="setup-intro">{{ t('system.setup.intro') }}</p>

    <div class="setup-steps">
      <div class="setup-step" :class="{ done: status.project }">
        <h2>1. {{ t('system.setup.stepProject') }}</h2>
        <p>{{ t('system.setup.stepProjectDesc') }}</p>
        <div class="setup-form">
          <label>
            {{ t('system.setup.projectName') }}
            <input v-model="form.projectName" type="text" :placeholder="t('system.setup.projectNamePlaceholder')">
          </label>
          <label>
            {{ t('system.setup.projectId') }}
            <input v-model="form.projectId" type="text" :placeholder="t('system.setup.projectIdPlaceholder')">
          </label>
        </div>
        <button :disabled="status.project || running === 'project' || !form.projectName.trim()" @click="runStep('project')">
          {{ status.project ? t('system.setup.done') : t('system.setup.run') }}
        </button>
      </div>

      <div class="setup-step" :class="{ done: status.storage }">
        <h2>2. {{ t('system.setup.stepStorage') }}</h2>
        <p>{{ t('system.setup.stepStorageDesc') }}</p>
        <button :disabled="status.storage || running === 'storage'" @click="runStep('storage')">
          {{ status.storage ? t('system.setup.done') : t('system.setup.run') }}
        </button>
      </div>

      <div class="setup-step" :class="{ done: status.menu }">
        <h2>3. {{ t('system.setup.stepMenu') }}</h2>
        <p>{{ t('system.setup.stepMenuDesc') }}</p>
        <button :disabled="status.menu || running === 'menu'" @click="runStep('menu')">
          {{ status.menu ? t('system.setup.done') : t('system.setup.run') }}
        </button>
      </div>
    </div>

    <div class="setup-summary">
      <span>{{ t('system.setup.summary') }}</span>
      <strong>{{ completedCount }} / 3</strong>
      <button :disabled="completedCount < 3" @click="finish">{{ t('system.setup.finish') }}</button>
    </div>
    <p v-if="error" class="setup-error">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { setupApi, type SetupStepStatus } from '../../api/modules/setup.api';
import { showSuccess, showError } from '../../utils/messageBox';

const { t } = useI18n();
const status = reactive<SetupStepStatus>({ project: false, storage: false, menu: false });
const form = reactive({ projectName: '', projectId: '' });
const running = ref<keyof SetupStepStatus | null>(null);
const error = ref('');
const completedCount = computed(() => Object.values(status).filter(Boolean).length);

const refresh = async () => {
  try {
    Object.assign(status, await setupApi.getStatus());
  } catch (e: any) {
    error.value = e?.message || String(e);
  }
};

const runStep = async (step: keyof SetupStepStatus) => {
  running.value = step;
  error.value = '';
  try {
    if (step === 'project') {
      await setupApi.createProject({
        projectName: form.projectName.trim(),
        projectId: form.projectId.trim() || undefined,
        enabled: true,
      });
    } else if (step === 'storage') {
      await setupApi.setupStorage();
    } else {
      await setupApi.setupMenu();
    }
    await refresh();
    showSuccess(t('system.setup.stepSuccess'));
  } catch (e: any) {
    error.value = e?.message || String(e);
    showError(error.value);
  } finally {
    running.value = null;
  }
};

const finish = () => {
  showSuccess(t('system.setup.completed'));
};

onMounted(refresh);
</script>

<style scoped>
.setup-wizard { max-width: 820px; margin: 0 auto; padding: 24px; }
.setup-intro { color: #666; margin-bottom: 24px; }
.setup-steps { display: grid; gap: 16px; }
.setup-step { border: 1px solid #ddd; border-radius: 6px; padding: 16px; }
.setup-step.done { border-color: #4caf50; background: #f6fff7; }
.setup-step h2 { font-size: 16px; margin: 0 0 8px; }
.setup-step p { color: #666; font-size: 13px; }
.setup-form { display: flex; gap: 12px; margin: 12px 0; }
.setup-form label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
.setup-form input { padding: 6px 8px; border: 1px solid #ccc; border-radius: 4px; }
.setup-step button, .setup-summary button { padding: 6px 14px; border: 1px solid #2196f3; background: #2196f3; color: #fff; border-radius: 4px; cursor: pointer; }
.setup-step button:disabled, .setup-summary button:disabled { opacity: .5; cursor: not-allowed; }
.setup-summary { display: flex; align-items: center; gap: 12px; margin-top: 24px; padding: 12px; background: #f5f5f5; border-radius: 6px; }
.setup-error { color: #d32f2f; font-size: 13px; }
</style>
