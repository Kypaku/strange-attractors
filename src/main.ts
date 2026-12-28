import { createApp } from 'vue';
import { watchEffect } from 'vue';
import App from './App.vue';
import { locale, t } from './i18n/index';
import './styles/base.css';
import './styles/controls.css';
import './styles/settings.css';
import './styles/equation-preview.css';
import './styles/overlay.css';
import './styles/palette-editor.css';
import './styles/equation-dialog.css';
import './styles/render-dialog.css';
import './styles/animation-dialog.css';

watchEffect(() => {
    document.documentElement.lang = locale.value;
    document.title = t(
        'Strange Attractors – 3D Chaos Simulator in the Browser',
    );
});

createApp(App).mount('#app');
