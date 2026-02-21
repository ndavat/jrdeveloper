import * as gitApi from 'azure-devops-node-api/interfaces/GitInterfaces';
import { Config } from '../config';
import { getConnection } from './client';
import { logger } from '../utils/logger';

export async function createPullRequest(
    config: Config['azureDevOps'],
    repoName: string,
    sourceBranch: string,
    targetBranch: string,
    title: string,
    description: string,
    workItemId?: number
): Promise<{ id: number; url: string }> {
    const conn = getConnection(config);
    const gitClient = await conn.getGitApi();

    const repos = await gitClient.getRepositories(config.project);
    const repo = repos.find(
        (r) => r.name?.toLowerCase() === repoName.toLowerCase()
    );

    if (!repo || !repo.id) {
        throw new Error(`Repository "${repoName}" not found in project "${config.project}"`);
    }

    const prRequest: gitApi.GitPullRequest = {
        sourceRefName: `refs/heads/${sourceBranch}`,
        targetRefName: `refs/heads/${targetBranch}`,
        title,
        description,
    };

    // Link work item if provided
    if (workItemId) {
        prRequest.workItemRefs = [
            { id: String(workItemId), url: '' },
        ] as any;
    }

    const pr = await gitClient.createPullRequest(prRequest, repo.id, config.project);

    const prId = pr.pullRequestId || 0;
    const prUrl = `${config.orgUrl}/${config.project}/_git/${repoName}/pullrequest/${prId}`;

    logger.success(`Pull request #${prId} created: ${prUrl}`);

    return { id: prId, url: prUrl };
}

export async function listRepositories(
    config: Config['azureDevOps']
): Promise<string[]> {
    const conn = getConnection(config);
    const gitClient = await conn.getGitApi();
    const repos = await gitClient.getRepositories(config.project);
    return repos.map((r) => r.name || 'unnamed').filter(Boolean);
}
