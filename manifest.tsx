import { define, defineDeps, dep, npm, tool } from "tspack/manifest";

const deps = defineDeps({
  typescript: tool(npm("typescript", "7.0.2")),
  machinalayout: dep(npm("machinalayout", "0.7.0")),
});

export default define(
  <Workspace name="typescript-bench" runtime="nodejs">
    <Package name="typescript-bench" version="0.1.0" kind="app" dependencies={{ values: [deps.typescript, deps.machinalayout] }}>
      <Tools values={[deps.typescript]} />
      <RunTargets rows={[
        { name: "benchmark", runtime: "node", cwd: "package", command: ["node", "harness/run.mjs"] },
        { name: "dashboard", runtime: "node", cwd: "package", command: ["node", "site/build.mjs"] },
      ]} />
    </Package>
  </Workspace>,
);
