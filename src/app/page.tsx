import { DrawingUploader } from '@/components/drawing/drawing-uploader';
import { ProviderNotice } from '@/components/provider/provider-status';

const steps = [
  { label: '01 / 読み込む', text: 'サンプルで試す、または自分の図面を選択' },
  { label: '02 / 解析', text: '「解析開始」で図面上に抽出候補を表示' },
  { label: '03 / 確認・修正', text: '枠か一覧をクリックして項目を修正' },
  { label: '04 / JSON出力', text: '修正済みの結果をダウンロード' },
];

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
        壁記号・寸法・部屋名・材料などの抽出候補を、図面上の位置を見ながら確認・修正し、
        <br />
        JSON として取り出せます。
      </p>
      <ProviderNotice />
      <DrawingUploader />
      <ol className="steps">
        {steps.map((step) => (
          <li key={step.label}>
            <b>{step.label}</b>
            <p>{step.text}</p>
          </li>
        ))}
      </ol>
    </main>
  );
}
