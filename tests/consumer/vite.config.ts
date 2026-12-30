import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'vue', test: /[\\/]node_modules[\\/](@vue|vue|vue-router|pinia|vue-demi)[\\/]/, priority: 30 },
            { name: 'vuetify', test: /[\\/]node_modules[\\/]vuetify[\\/]/, priority: 20 }
          ]
        }
      },
      onwarn(warning, warn) {
        if (warning.code === 'EVAL') throw new Error(warning.message);
        warn(warning);
      }
    }
  }
});
