import { DrawingUploader } from '@/components/drawing/drawing-uploader';

export default function Home() {
  return (
    <main className="upload-page">
      <p className="eyebrow">DRAWING INTELLIGENCE / 01</p>
      <h1>
        図面の情報を、
        <br />
        <span>確認できるデータへ。</span>
      </h1>
      <p className="intro">
        壁記号、寸法、部屋名、材料を図面から抽出。
        <br />
        位置を見ながら確認・修正し、JSON として取り出せます。
      </p>
      <DrawingUploader />
      <div className="steps">
        <div>
          <b>01 / UPLOAD</b>
          <p>図面を選択</p>
        </div>
        <div>
          <b>02 / ANALYZE</b>
          <p>ページごとに解析</p>
        </div>
        <div>
          <b>03 / REVIEW</b>
          <p>確認してエクスポート</p>
        </div>
      </div>
    </main>
  );
}
