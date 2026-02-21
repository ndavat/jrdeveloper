import inquirer from 'inquirer';
import { Plan } from '../agents/planner';
import { logger } from '../utils/logger';
import chalk from 'chalk';

export type ApprovalResult = 'approved' | 'rejected' | 'edit';

export interface ApprovalResponse {
    result: ApprovalResult;
    feedback?: string;
}

export async function requestApproval(plan: Plan): Promise<ApprovalResponse> {
    // Display the plan beautifully
    logger.header(`📋 Implementation Plan — Work Item #${plan.workItemId}`);

    console.log(chalk.bold('\n📝 Summary:'));
    console.log(`   ${plan.summary}\n`);

    console.log(chalk.bold('🔍 Analysis:'));
    logger.plan(plan.analysis);

    console.log(chalk.bold(`\n📐 Plan (${plan.steps.length} steps, Complexity: ${plan.complexity}):`));
    for (const step of plan.steps) {
        const actionIcon = getActionIcon(step.action);
        const fileInfo = step.filePath ? chalk.dim(` → ${step.filePath}`) : '';
        console.log(`   ${chalk.cyan(`${step.number}.`)} ${actionIcon} ${step.description}${fileInfo}`);
    }

    console.log(chalk.dim('\n─'.repeat(60)));
    console.log(chalk.bold('\n🔎 Full Plan Details:'));
    logger.plan(plan.rawPlan);

    // Ask for approval
    const { decision } = await inquirer.prompt([
        {
            type: 'list',
            name: 'decision',
            message: 'What would you like to do with this plan?',
            choices: [
                { name: chalk.green('✅ Approve — Start execution'), value: 'approved' },
                { name: chalk.yellow('✏️  Edit — Provide feedback to refine'), value: 'edit' },
                { name: chalk.red('❌ Reject — Cancel this plan'), value: 'rejected' },
            ],
        },
    ]);

    if (decision === 'edit') {
        const { feedback } = await inquirer.prompt([
            {
                type: 'editor',
                name: 'feedback',
                message: 'Provide your feedback to refine the plan:',
                default: '# Edit the plan below\n\n- What changes do you want?\n- ',
            },
        ]);
        return { result: 'edit', feedback };
    }

    return { result: decision };
}

function getActionIcon(action: string): string {
    switch (action) {
        case 'create': return '🆕';
        case 'modify': return '✏️';
        case 'delete': return '🗑️';
        case 'test': return '🧪';
        default: return '📌';
    }
}
