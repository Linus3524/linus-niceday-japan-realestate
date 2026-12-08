import type { BankPlan } from "../../data/buyHouseData";

/** 「實務上」條目若是「標籤：內容」就把標籤加粗，方便掃讀 */
function PracticeItem({ text }: { text: string }) {
  const m = text.match(/^([^：。，]{1,10})：(.+)$/u);
  return <li>{m ? <><strong>{m[1]}：</strong>{m[2]}</> : text}</li>;
}

/** 銀行條件分兩層：① 銀行公開條件（附來源與查核日） ② 實務上（房仲與客戶經驗，銀行沒有公開） */
export function BankLayers({ bank }: { bank: BankPlan }) {
  return (
    <div className="bank-layers">
      <section className="bank-official" aria-label="銀行公開條件">
        <h5>銀行公開條件<small>查核 {bank.verifiedAt.replace(/-/g, "/")}</small></h5>
        <dl>
          {bank.official.map((f) => (
            <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>
          ))}
        </dl>
      </section>
      <section className="bank-practice" aria-label="實務上">
        <h5>實務上<small>房仲與客戶經驗，銀行沒有公開</small></h5>
        {bank.practiceNote && <p className="bank-practice-note">{bank.practiceNote}，有標年份的是之後查到的案例。</p>}
        <ul>
          {bank.practice.map((t, i) => <PracticeItem key={i} text={t} />)}
        </ul>
      </section>
      {bank.sources.length > 0 && (
        <p className="bank-sources">
          資料來源：{bank.sources.map((s, i) => (
            <span key={s.label}>{i > 0 && "・"}{s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a> : s.label}</span>
          ))}
        </p>
      )}
    </div>
  );
}
