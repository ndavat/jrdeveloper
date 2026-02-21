import simpleGit, { SimpleGit } from 'simple-git';
import { logger } from '../utils/logger';

let git: SimpleGit | null = null;

function getGit(cwd?: string): SimpleGit {
    if (!git) {
        git = simpleGit(cwd || process.cwd());
    }
    return git;
}

export function sanitizeBranchName(workItemId: number, title: string): string {
    const slug = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 50);
    return `feature/${workItemId}-${slug}`;
}

export async function createBranch(
    workItemId: number,
    title: string,
    baseBranch: string = 'main'
): Promise<string> {
    const g = getGit();
    const branchName = sanitizeBranchName(workItemId, title);

    // Fetch latest
    await g.fetch('origin', baseBranch);

    // Create and checkout new branch from base
    try {
        await g.checkoutBranch(branchName, `origin/${baseBranch}`);
        logger.success(`Created and checked out branch: ${branchName}`);
    } catch (err: any) {
        // Branch might already exist
        if (err.message?.includes('already exists')) {
            await g.checkout(branchName);
            logger.warn(`Branch ${branchName} already exists — checked out`);
        } else {
            throw err;
        }
    }

    return branchName;
}

export async function commitChanges(message: string): Promise<void> {
    const g = getGit();
    await g.add('.');
    const result = await g.commit(message);
    if (result.summary.changes > 0 || result.summary.insertions > 0 || result.summary.deletions > 0) {
        logger.success(
            `Committed: ${result.summary.changes} file(s), ` +
            `+${result.summary.insertions} -${result.summary.deletions}`
        );
    } else {
        logger.warn('No changes to commit');
    }
}

export async function pushBranch(branchName?: string): Promise<void> {
    const g = getGit();
    const branch = branchName || (await g.revparse(['--abbrev-ref', 'HEAD']));
    await g.push('origin', branch, ['--set-upstream']);
    logger.success(`Pushed branch: ${branch}`);
}

export async function getCurrentBranch(): Promise<string> {
    const g = getGit();
    return (await g.revparse(['--abbrev-ref', 'HEAD'])).trim();
}

export async function hasUncommittedChanges(): Promise<boolean> {
    const g = getGit();
    const status = await g.status();
    return !status.isClean();
}
