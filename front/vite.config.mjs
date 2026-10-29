import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import { cancelProxyOnDisconnect } from './scripts/proxy-cancellation.mjs'

export default defineConfig({
    base: '/',
    define: { 'process.env.BASE_URL': JSON.stringify('/') },
    plugins: [vue(), vuetify({ autoImport: true })],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
        host: '127.0.0.1',
        port: 8080,
        proxy: { '/api': {
            target: 'http://127.0.0.1:3000', changeOrigin: true,
            configure(proxy) { proxy.on('proxyReq', cancelProxyOnDisconnect) }
        } }
    },
    build: { outDir: 'dist', target: 'es2020' }
})
