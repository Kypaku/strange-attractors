import { createApp } from 'vue';
import { watchEffect } from 'vue';
import App from './App.vue';
import { locale, t } from './i18n';
import './style.css';
import './palettes/editor.css';
import './equation/equation.css';

watchEffect(() => {
    document.documentElement.lang = locale.value;
    document.title = t('Strange Attractors');
});

createApp(App).mount('#app');
