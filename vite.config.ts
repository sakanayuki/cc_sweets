import { defineConfig } from 'vite';

// 相対パスにしておくと、GitHub Pagesの /リポジトリ名/ の下でもそのまま動く
export default defineConfig({
  base: './',
  build: { target: 'es2022' },
});
