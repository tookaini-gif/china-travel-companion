import { createApp } from 'vue'
import './style.css'
import './travel-ui.css'
import './clean-ui.css'
import './warm-ui.css'
import App from './App.vue'
import PreviewHost from './PreviewHost.vue'

const embedded=new URLSearchParams(window.location.search).has('embedded')
createApp(embedded?App:PreviewHost).mount('#app')
