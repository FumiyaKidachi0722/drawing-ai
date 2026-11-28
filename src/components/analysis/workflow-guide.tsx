const steps = [
  { title: '解析する', text: '「解析開始」を押します' },
  { title: '候補を確認', text: '図面上の枠か、右の一覧をクリックします' },
  { title: '項目を修正', text: '「抽出内容を修正」で直し、「変更を保存」を押します' },
  { title: 'JSONを出力', text: '右上の「JSON Export」で修正済みの結果を保存します' },
] as const;

function nextAction(step: number, busy: boolean) {
  if (step === 1) {
    return busy
      ? '解析中です。完了するまでお待ちください。'
      : '「解析開始」を押すと、図面上に抽出候補が表示されます。';
  }
  if (step === 2) {
    return '図面上の枠、または右の一覧の項目をクリックして内容を確認します。修正が不要なら、右上の「JSON Export」へ進めます。';
  }
  if (step === 3) {
    return '右の「抽出内容を修正」で値を直し、「変更を保存」を押してください。';
  }
  return '修正を保存しました。右上の「JSON Export」で、修正済みの結果をJSONファイルとして保存できます。';
}

/** Short, always-visible procedure. `step` is the step the user should do next (1-4). */
export function WorkflowGuide({ step, busy = false }: { step: 1 | 2 | 3 | 4; busy?: boolean }) {
  return (
    <section className="workflow" aria-label="操作の手順">
      <ol>
        {steps.map((item, index) => {
          const number = index + 1;
          const state = number < step ? 'done' : number === step ? 'current' : 'todo';
          return (
            <li
              key={item.title}
              data-state={state}
              aria-current={state === 'current' ? 'step' : undefined}
            >
              <span className="workflow-number" aria-hidden="true">
                {state === 'done' ? '✓' : number}
              </span>
              <div>
                <strong>{item.title}</strong>
                <p>{item.text}</p>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="workflow-next" aria-live="polite">
        <b>次の操作</b>
        {nextAction(step, busy)}
      </p>
    </section>
  );
}
