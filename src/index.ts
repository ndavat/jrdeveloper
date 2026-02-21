#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import inquirer from 'inquirer';
import { loadConfig, validateConfig } from './config';
import { OpenRouterClient } from './llm/openrouter';
import { listWorkItems, getWorkItem, updateWorkItemState } from './azure/workitems';
import { testAzureConnection } from './azure/client';
import { createPullRequest, listRepositories } from './azure/pr';
import { createBranch, commitChanges, pushBranch } from './git/operations';
import { analyzeWorkItem, generatePlan } from './agents/planner';
import { executePlan } from './agents/executor';
import { handleRoadblocks } from './agents/roadblock';
import { requestApproval } from './workflow/approval';
import { logger } from './utils/logger';

const program = new Command();

program
    .name('jr')
    .description(
        chalk.magenta.bold('JR Developer') +
        chalk.dim(' — AI Junior Developer Assistant')
    )
    .version('1.0.0');

// ─────────────────────────────────────────────
//  jr config — Validate configuration
// ─────────────────────────────────────────────
program
    .command('config')
    .description('Validate configuration and test API connections')
    .action(async () => {
        logger.header('Configuration Check');

        const { valid, errors } = validateConfig();
        if (!valid) {
            errors.forEach((e) => logger.error(e));
            logger.warn('Copy .env.example to .env and fill in your values.');
            process.exit(1);
        }
        logger.success('All environment variables are set');

        const config = loadConfig();

        // Test OpenRouter
        const llm = new OpenRouterClient(config.openrouter);
        await llm.testConnection();

        // Test Azure DevOps
        await testAzureConnection(config.azureDevOps);

        logger.success('\nConfiguration is valid! ✨');
    });

// ─────────────────────────────────────────────
//  jr list — List work items
// ─────────────────────────────────────────────
program
    .command('list')
    .description('List open work items from Azure DevOps')
    .option('-t, --type <type>', 'Filter by type (Bug, "User Story", Task)')
    .option('-s, --state <state>', 'Filter by state (New, Active, etc.)')
    .action(async (options) => {
        try {
            const config = loadConfig();
            const spinner = ora('Fetching work items...').start();
            const items = await listWorkItems(config.azureDevOps, options.type, options.state);
            spinner.stop();

            if (items.length === 0) {
                logger.warn('No work items found matching your criteria.');
                return;
            }

            logger.header(`Work Items (${items.length})`);

            // Simple table output
            console.log(
                chalk.dim('  ID      Type            State       Title')
            );
            console.log(chalk.dim('  ' + '─'.repeat(70)));

            for (const item of items) {
                const typeColor = item.type === 'Bug' ? chalk.red : chalk.green;
                console.log(
                    `  ${chalk.bold(String(item.id).padEnd(8))}` +
                    `${typeColor(item.type.padEnd(16))}` +
                    `${chalk.yellow(item.state.padEnd(12))}` +
                    `${item.title.slice(0, 40)}`
                );
            }
        } catch (err: any) {
            logger.error(err.message);
            process.exit(1);
        }
    });

// ─────────────────────────────────────────────
//  jr repos — List repositories
// ─────────────────────────────────────────────
program
    .command('repos')
    .description('List repositories in the current Azure DevOps project')
    .action(async () => {
        try {
            const config = loadConfig();
            const spinner = ora('Fetching repositories...').start();
            const repos = await listRepositories(config.azureDevOps);
            spinner.stop();

            logger.header(`Repositories (${repos.length})`);
            repos.forEach((repo) => console.log(`  - ${repo}`));
        } catch (err: any) {
            logger.error(err.message);
            process.exit(1);
        }
    });

// ─────────────────────────────────────────────
//  jr plan <id> — Generate plan only
// ─────────────────────────────────────────────
program
    .command('plan <id>')
    .description('Analyze a work item and generate an implementation plan')
    .action(async (id: string) => {
        try {
            const config = loadConfig();
            const llm = new OpenRouterClient(config.openrouter);

            // Fetch work item
            const workItem = await getWorkItem(config.azureDevOps, parseInt(id, 10));
            logger.success(`Fetched: [${workItem.type}] #${workItem.id} — ${workItem.title}`);

            // Analyze
            const analysis = await analyzeWorkItem(llm, workItem);

            // Generate plan
            const plan = await generatePlan(llm, workItem, analysis);

            // Display
            await requestApproval(plan);
        } catch (err: any) {
            logger.error(err.message);
            process.exit(1);
        }
    });

// ─────────────────────────────────────────────
//  jr work <id> — Full workflow
// ─────────────────────────────────────────────
program
    .command('work <id>')
    .description('Full workflow: fetch → analyze → plan → approve → execute → PR')
    .option('-b, --base-branch <branch>', 'Base branch to create feature branch from', 'main')
    .option('-r, --repo <repo>', 'Repository name for PR creation')
    .action(async (id: string, options) => {
        try {
            const config = loadConfig();
            const llm = new OpenRouterClient(config.openrouter);
            const projectRoot = process.cwd();

            // ── Step 1: Fetch work item ──
            logger.header('Step 1: Fetching Work Item');
            const workItem = await getWorkItem(config.azureDevOps, parseInt(id, 10));
            logger.success(`[${workItem.type}] #${workItem.id} — ${workItem.title}`);
            logger.dim(`State: ${workItem.state} | Assigned to: ${workItem.assignedTo}`);

            // ── Step 2: Analyze ──
            logger.header('Step 2: Analyzing Work Item');
            const analysis = await analyzeWorkItem(llm, workItem);

            // ── Step 3: Generate plan ──
            logger.header('Step 3: Generating Plan');
            let plan = await generatePlan(llm, workItem, analysis);

            // ── Step 4: Approval loop ──
            let approved = false;
            while (!approved) {
                const response = await requestApproval(plan);

                if (response.result === 'approved') {
                    approved = true;
                } else if (response.result === 'edit') {
                    logger.info('Regenerating plan with your feedback...');
                    const refinedAnalysis = analysis + '\n\nUser Feedback:\n' + (response.feedback || '');
                    plan = await generatePlan(llm, workItem, refinedAnalysis);
                } else {
                    logger.warn('Plan rejected. Exiting.');
                    process.exit(0);
                }
            }

            // ── Step 5: Create branch ──
            logger.header('Step 4: Creating Branch');
            const branchName = await createBranch(
                workItem.id,
                workItem.title,
                options.baseBranch
            );

            // Update work item to In Progress
            try {
                await updateWorkItemState(config.azureDevOps, workItem.id, 'Active');
            } catch {
                logger.dim('Could not update work item state (may already be Active)');
            }

            // ── Step 6: Execute ──
            logger.header('Step 5: Executing Plan');
            const results = await executePlan(llm, plan, projectRoot);

            // ── Step 7: Handle roadblocks ──
            const failures = results.filter((r) => !r.success);
            if (failures.length > 0) {
                logger.header('Step 6: Handling Roadblocks');
                await handleRoadblocks(llm, results, plan, projectRoot);
            }

            // ── Step 8: Commit & Push ──
            logger.header('Step 7: Committing Changes');
            await commitChanges(`feat(#${workItem.id}): ${workItem.title}`);
            await pushBranch(branchName);

            // ── Step 9: Create PR ──
            if (options.repo) {
                logger.header('Step 8: Creating Pull Request');
                const pr = await createPullRequest(
                    config.azureDevOps,
                    options.repo,
                    branchName,
                    options.baseBranch,
                    `[#${workItem.id}] ${workItem.title}`,
                    `## Work Item\n#${workItem.id} — ${workItem.title}\n\n## Plan\n${plan.rawPlan}`,
                    workItem.id
                );
                logger.success(`PR created: ${pr.url}`);
            } else {
                logger.info('No --repo specified, skipping PR creation.');
                logger.info(`To create a PR later: jr pr ${workItem.id} --repo <name>`);
            }

            // ── Done ──
            logger.header('🎉 Done!');
            logger.success(`Work item #${workItem.id} is complete.`);
            logger.info(`Branch: ${branchName}`);
        } catch (err: any) {
            logger.error(err.message);
            process.exit(1);
        }
    });

// ─────────────────────────────────────────────
//  jr pr <id> — Create Pull Request manually
// ─────────────────────────────────────────────
program
    .command('pr <id>')
    .description('Create a Pull Request for a work item')
    .requiredOption('-r, --repo <repo>', 'Repository name')
    .option('-b, --base-branch <branch>', 'Base branch', 'main')
    .action(async (id, options) => {
        try {
            const config = loadConfig();
            const workItemId = parseInt(id, 10);
            const workItem = await getWorkItem(config.azureDevOps, workItemId);

            const g = require('simple-git')();
            const currentBranch = (await g.revparse(['--abbrev-ref', 'HEAD'])).trim();

            const pr = await createPullRequest(
                config.azureDevOps,
                options.repo,
                currentBranch,
                options.baseBranch,
                `[#${workItem.id}] ${workItem.title}`,
                `## Work Item\n#${workItem.id} — ${workItem.title}`,
                workItemId
            );
            logger.success(`PR created: ${pr.url}`);
        } catch (err: any) {
            logger.error(err.message);
            process.exit(1);
        }
    });

// ─────────────────────────────────────────────
//  jr state <id> <state> — Update work item state
// ─────────────────────────────────────────────
program
    .command('state <id> <state>')
    .description('Update the state of a work item (e.g., Active, Resolved, Closed)')
    .action(async (id, state) => {
        try {
            const config = loadConfig();
            await updateWorkItemState(config.azureDevOps, parseInt(id, 10), state);
        } catch (err: any) {
            logger.error(err.message);
            process.exit(1);
        }
    });

// ─────────────────────────────────────────────
//  jr repro <id> — Generate reproduction script
// ─────────────────────────────────────────────
program
    .command('repro <id>')
    .description('Generate a reproduction script for a bug')
    .action(async (id) => {
        try {
            const config = loadConfig();
            const llm = new OpenRouterClient(config.openrouter);
            const workItem = await getWorkItem(config.azureDevOps, parseInt(id, 10));

            if (workItem.type !== 'Bug') {
                logger.warn(`Work item #${id} is a ${workItem.type}, not a Bug. Repro steps might be missing.`);
            }

            const spinner = ora('Generating reproduction script...').start();
            const prompt = `Generate a minimal reproduction script (e.g., Node.js, Shell, or Python) based on these repro steps:
            
            Bug Title: ${workItem.title}
            Repro Steps: ${workItem.reproSteps}
            Description: ${workItem.description}
            
            Return ONLY the script in a fenced code block.`;

            const response = await llm.execute(prompt);
            spinner.succeed('Reproduction script generated');

            logger.plan(response);
            logger.info('You can save this to a file (e.g., repro.js) to verify the bug.');
        } catch (err: any) {
            logger.error(err.message);
            process.exit(1);
        }
    });

// Parse and run
program.parse(process.argv);

// Show help if no command
if (!process.argv.slice(2).length) {
    program.outputHelp();
}
