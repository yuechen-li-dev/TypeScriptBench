export type CopelandProfile = "JavaScript";

export function Metric(label: string, value: string, width: string): string {
    return `<div class="metric"><span>${label}</span><meter min="0" max="100" value="${width}" aria-hidden="true"></meter><b>${value} ms</b></div>`;
}

export function Runner(title: string, outcome: string, summary: string, details: string): string {
    return `<article class="runner"><div class="runner-title"><h3>${title}</h3><span class="outcome">${outcome}</span></div><p>${summary}</p>${details}</article>`;
}

export function Page(title: string, description: string, provenance: string, cards: string): string {
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · TypeScriptBench</title>
<link rel="stylesheet" href="dashboard.css">
</head>
<body><main>
<header>
<p class="brand">TypeScriptBench</p>
<h1>${title}</h1>
<p class="description">${description}</p>
<nav aria-label="Run data"><a href="results.json">Raw results</a><a href="https://github.com/yuechen-li-dev/TypeScriptBench#measurement">Methodology</a></nav>
</header>
<section aria-labelledby="results-heading">
<div class="section-heading"><h2 id="results-heading">Compiler results</h2><p>${provenance}</p></div>
<div class="runners">${cards}</div>
</section>
</main></body>
</html>`;
}
