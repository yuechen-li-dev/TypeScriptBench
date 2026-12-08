export type CopelandProfile = "JavaScript";

export function Metric(label: string, value: string, width: string): string {
    return `<div class="metric"><span>${label}</span><meter min="0" max="100" value="${width}" aria-hidden="true"></meter><b>${value} ms</b></div>`;
}

export function Runner(title: string, outcome: string, summary: string, details: string): string {
    return `<article class="runner"><div class="runner-title"><h3>${title}</h3><span class="outcome">${outcome}</span></div><p>${summary}</p>${details}</article>`;
}

export function Section(title: string, provenance: string, cards: string): string {
    return `<section aria-label="${title}">
<div class="section-heading"><h2>${title}</h2><p>${provenance}</p></div>
<div class="runners">${cards}</div>
</section>`;
}

export function SuiteRow(href: string, title: string, implementation: string, cells: string): string {
    let note: string = "";
    if (implementation.length > 0) {
        note = `<small class="implementation">${implementation}</small>`;
    }
    return `<tr><th scope="row"><a href="${href}">${title}</a>${note}</th>${cells}</tr>`;
}

export function SuiteTable(columns: string, rows: string): string {
    return `<section aria-labelledby="suite-heading">
<div class="section-heading"><h2 id="suite-heading">Suite 01 · Classic microbenchmarks</h2></div>
<div class="table-scroll" tabindex="0" role="region" aria-label="Workload comparison">
<table class="suite-table">
<caption>Late batches relative to Node on the same VM. Higher is faster.</caption>
<thead><tr><th scope="col">Workload</th>${columns}</tr></thead>
<tbody>${rows}</tbody>
</table>
</div>
</section>`;
}

export function Page(title: string, description: string, links: string, contents: string): string {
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
<nav aria-label="Benchmark navigation">${links}</nav>
</header>
${contents}
</main></body>
</html>`;
}
