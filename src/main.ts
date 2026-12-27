import { createApp } from 'vue';
import App from './App.vue';
import { locale, t } from './i18n';
import './style.css';

document.documentElement.lang = locale;
document.title = t('Strange Attractors');

createApp(App).mount('#app');
