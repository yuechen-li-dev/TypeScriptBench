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

export function SuiteCard(href: string, suite: string, title: string, description: string, count: string): string {
    return `<li>
<a class="suite-card" href="${href}">
<span class="suite-id">${suite}</span>
<h2>${title}</h2>
<p>${description}</p>
<span class="suite-count">${count}</span>
</a>
</li>`;
}

export function SuiteIndex(cards: string): string {
    return `<ul class="suite-index" aria-label="Benchmark suites" role="list">${cards}</ul>`;
}

export function SuiteRow(href: string, title: string, implementation: string, cells: string): string {
    let note: string = "";
    if (implementation.length > 0) {
        note = `<small class="implementation">${implementation}</small>`;
    }
    return `<tr><th scope="row"><a href="${href}">${title}</a>${note}</th>${cells}</tr>`;
}

export function SuiteTable(columns: string, rows: string): string {
    return `<div class="table-scroll" tabindex="0" role="region" aria-label="Workload comparison">
<table class="suite-table">
<caption>Late batches relative to Node on the same VM. Higher is faster.</caption>
<thead><tr><th scope="col">Workload</th>${columns}</tr></thead>
<tbody>${rows}</tbody>
</table>
</div>`;
}

export function Panel(title: string, intro: string, body: string): string {
    return `<section class="panel" aria-label="${title}">
<h2>${title}</h2>
${intro}
${body}
</section>`;
}

export function DataTable(label: string, caption: string, head: string, rows: string): string {
    return `<div class="table-scroll" tabindex="0" role="region" aria-label="${label}">
<table class="suite-table">
<caption>${caption}</caption>
<thead><tr>${head}</tr></thead>
<tbody>${rows}</tbody>
</table>
</div>`;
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
