import data from "./results.json";

const results = data as { title: string; summary: string; scores: { name: string; passed: number; total: number; note: string }[]; misses: { goal: string; why: string }[] };

/** Straight from evals/results. The misses are listed too. */
export function Results() {
  if (!results.scores.length) return null;
  return <section className="results" aria-labelledby="results-title">
    <div className="words">
      <h2 id="results-title">{results.title}</h2>
      <p>{results.summary}</p>
    </div>
    <div className="scores">
      {results.scores.map(score => <div className="score" key={score.name}>
        <h3>{score.name}</h3>
        <p className="big">{score.passed}<span> of {score.total}</span></p>
        <p>{score.note}</p>
      </div>)}
    </div>
    <details><summary>What it got wrong</summary><ul>{results.misses.map(miss => <li key={miss.goal}><strong>{miss.goal}</strong><span>{miss.why}</span></li>)}</ul></details>
  </section>;
}
