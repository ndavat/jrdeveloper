import { OpenRouterClient } from '../llm/openrouter';
import { WorkItemDetail } from '../azure/workitems';
import { PROMPTS, fillPrompt } from '../utils/prompts';
import { logger } from '../utils/logger';
import ora from 'ora';

export interface PlanStep {
    number: number;
    description: string;
    filePath?: string;
    action: 'create' | 'modify' | 'delete' | 'test' | 'other';
}

export interface Plan {
    workItemId: number;
    summary: string;
    analysis: string;
    steps: PlanStep[];
    rawPlan: string;
    complexity: string;
}

export async function analyzeWorkItem(
    llm: OpenRouterClient,
    workItem: WorkItemDetail
): Promise<string> {
    const spinner = ora('Analyzing work item with AI...').start();

    try {
        const prompt = fillPrompt(PROMPTS.ANALYZE_WORK_ITEM, {
            id: String(workItem.id),
            type: workItem.type,
            title: workItem.title,
            state: workItem.state,
            description: workItem.description,
            reproSteps: workItem.reproSteps,
            acceptanceCriteria: workItem.acceptanceCriteria,
        });

        const analysis = await llm.analyze(prompt);
        spinner.succeed('Work item analyzed');
        return analysis;
    } catch (err: any) {
        spinner.fail('Analysis failed');
        throw err;
    }
}

export async function generatePlan(
    llm: OpenRouterClient,
    workItem: WorkItemDetail,
    analysis: string,
    projectContext?: string
): Promise<Plan> {
    const spinner = ora('Generating implementation plan...').start();

    try {
        const prompt = fillPrompt(PROMPTS.GENERATE_PLAN, {
            analysis,
            context: projectContext || 'No additional project context provided.',
        });

        const rawPlan = await llm.plan(prompt);
        spinner.succeed('Plan generated');

        // Parse steps from the plan
        const steps = parsePlanSteps(rawPlan);
        const complexity = extractComplexity(rawPlan);

        return {
            workItemId: workItem.id,
            summary: workItem.title,
            analysis,
            steps,
            rawPlan,
            complexity,
        };
    } catch (err: any) {
        spinner.fail('Plan generation failed');
        throw err;
    }
}

function parsePlanSteps(rawPlan: string): PlanStep[] {
    const steps: PlanStep[] = [];
    const lines = rawPlan.split('\n');

    let stepNum = 0;
    for (const line of lines) {
        // Match numbered lines like "1. ", "2) ", "Step 1:", etc.
        const match = line.match(/^(?:\s*(?:Step\s+)?(\d+)[.):\s])\s*(.*)/i);
        if (match) {
            stepNum++;
            const description = match[2].trim();
            const filePath = extractFilePath(description);
            const action = inferAction(description);

            steps.push({
                number: stepNum,
                description,
                filePath: filePath || undefined,
                action,
            });
        }
    }

    // If no numbered steps found, treat each paragraph as a step
    if (steps.length === 0) {
        const paragraphs = rawPlan.split(/\n\n+/).filter((p) => p.trim());
        paragraphs.forEach((p, i) => {
            steps.push({
                number: i + 1,
                description: p.trim(),
                action: 'other',
            });
        });
    }

    return steps;
}

function extractFilePath(text: string): string | null {
    // Match common file path patterns
    const match = text.match(/[`"]?([\w./\\-]+\.\w{1,10})[`"]?/);
    return match ? match[1] : null;
}

function inferAction(text: string): PlanStep['action'] {
    const lower = text.toLowerCase();
    if (lower.includes('create') || lower.includes('new file') || lower.includes('add file')) return 'create';
    if (lower.includes('modify') || lower.includes('update') || lower.includes('change') || lower.includes('edit')) return 'modify';
    if (lower.includes('delete') || lower.includes('remove')) return 'delete';
    if (lower.includes('test') || lower.includes('verify') || lower.includes('validate')) return 'test';
    return 'other';
}

function extractComplexity(rawPlan: string): string {
    const match = rawPlan.match(/complexity[:\s]*(low|medium|high)/i);
    return match ? match[1] : 'Medium';
}
