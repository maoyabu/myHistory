// Starts GitHub Actions workflows (workflow_dispatch) from the admin UI.

export function canDispatch(): boolean {
  return !!process.env.GITHUB_DISPATCH_TOKEN;
}

export async function dispatchWorkflow(workflowFile: string, inputs: Record<string, string>): Promise<void> {
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) throw new Error("GITHUB_DISPATCH_TOKEN が設定されていません。");
  const repo = process.env.GITHUB_REPOSITORY ?? "maoyabu/myhistory";
  const ref = process.env.GITHUB_REF_NAME ?? process.env.GITHUB_REF ?? "main";
  const response = await fetch(
    `https://api.github.com/repos/${repo}/actions/workflows/${workflowFile}/dispatches`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      body: JSON.stringify({ ref, inputs }),
    },
  );
  if (!response.ok) {
    throw new Error(`GitHub Actions の起動に失敗しました (${response.status}): ${await response.text()}`);
  }
}

export function actionsUrl(): string {
  const repo = process.env.GITHUB_REPOSITORY ?? "maoyabu/myhistory";
  return `https://github.com/${repo}/actions`;
}
