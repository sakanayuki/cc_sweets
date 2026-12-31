# パフェをつくろう!

パフェの容器に具材を詰めて積み上げる、小さな子ども(3歳くらい)向けのブラウザゲームです。スマホの縦向きに合わせています。

公開先: https://sakanayuki.github.io/cc_sweets/

## 遊び方

1. 食材をタップすると、容器の中に同じ厚みの層ができます(5層まで)。
2. 容器がいっぱいになったら、食材がそのまま上に落ちて積み上がります。
3. 1個でも容器の外に落ちると「ざんねん…」。「ようきに もどる」で空の容器に戻ります。
4. 上に1個以上積んで「かんせい!」を押すと、日付入りの写真を保存できます。

## 開発

```sh
npm install
npm run dev     # 開発サーバー
npm test        # 物理演算と難易度のテスト
npm run build   # 型チェックと本番ビルド
```

## 公開(GitHub Pages)

`main` に入ると、GitHub Actions(`.github/workflows/ci.yml`)がテスト、ビルド、公開を行います。
最初に一度だけ、リポジトリの **Settings > Pages > Source** を **GitHub Actions** にしてください。

## 構成

| ファイル | 役割 |
|---|---|
| `src/foods.ts` | 食材の絵(SVG)、当たり判定、層の見た目。難易度は `TOPPING_SIZE` で調整 |
| `src/glass.ts` | 容器の形、層の数と厚み |
| `src/parfait.ts` | 層と積み上げの状態、物理演算(Matter.js)、ひとつもどす |
| `src/renderer.ts` | Canvasへの描画 |
| `src/photo.ts` | 記念写真の作成、共有、保存 |
| `src/audio.ts` | 効果音の合成 |
| `src/shapes.ts` / `src/style.css` | Material 3 Expressive の図形、配色、動き |

フォントは M PLUS Rounded 1c(SIL Open Font License 1.1)から、必要な文字だけを抜き出しています。
