import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
import ElementPlus from 'unplugin-element-plus/vite'
import path from 'node:path'

function resolveElementPlusChunk(id: string) {
  const marker = 'node_modules/element-plus/es/components/'
  const startIndex = id.indexOf(marker)
  if (startIndex === -1) return 'element-plus'

  const componentPath = id.slice(startIndex + marker.length)
  const componentName = componentPath.split('/')[0]
  return componentName ? `el-${componentName}` : 'element-plus'
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    Components({
      resolvers: [ElementPlusResolver()],
    }),
    ElementPlus({}),
  ],
  // 监听 0.0.0.0，同一局域网内其它设备才能用 http://本机IP:5173 访问
  server: {
    host: true,
    port: 5173,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/xlsx')) {
            return 'xlsx'
          }

          if (id.includes('node_modules/element-plus') || id.includes('node_modules/@element-plus')) {
            return resolveElementPlusChunk(id)
          }

          if (
            id.includes('node_modules/vue') ||
            id.includes('node_modules/vue-router') ||
            id.includes('node_modules/pinia') ||
            id.includes('node_modules/vue-i18n')
          ) {
            return 'framework'
          }
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
})
