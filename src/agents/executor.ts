import fs from 'fs';
import path from 'path';
import { OpenRouterClient } from '../llm/openrouter';
import { Plan, PlanStep } from './planner';
import { PROMPTS, fillPrompt } from '../utils/prompts';
import { logger } from '../utils/logger';
import ora from 'ora';

export interface ExecutionResult {
    step: PlanStep;
    success: boolean;
    output: string;
    error?: string;
}

export async function executePlan(
    llm: OpenRouterClient,
    plan: Plan,
    projectRoot: string
): Promise<ExecutionResult[]> {
    const results: ExecutionResult[] = [];

    logger.header(`Executing Plan — ${plan.steps.length} step(s)`);

    for (const step of plan.steps) {
        logger.step(step.number, plan.steps.length, step.description);

        const result = await executeStep(llm, step, plan, projectRoot);
        results.push(result);

        if (result.success) {
            logger.success(`Step ${step.number} completed`);
        } else {
            logger.error(`Step ${step.number} failed: ${result.error}`);
            // Don't stop — roadblock handler will pick this up
        }
    }

    const succeeded = results.filter((r) => r.success).length;
    const failed = results.filter((r) => !r.success).length;

    logger.header(`Execution Complete: ${succeeded} succeeded, ${failed} failed`);

    return results;
}

async function executeStep(
    llm: OpenRouterClient,
    step: PlanStep,
    plan: Plan,
    projectRoot: string
): Promise<ExecutionResult> {
    const spinner = ora(`Generating code for step ${step.number}...`).start();

    try {
        let currentContent = '';

        // If modifying an existing file, read its current content
        if (step.filePath && step.action === 'modify') {
            const fullPath = path.resolve(projectRoot, step.filePath);
            if (fs.existsSync(fullPath)) {
                currentContent = fs.readFileSync(fullPath, 'utf-8');
            }
        }

        const prompt = fillPrompt(PROMPTS.EXECUTE_STEP, {
            step: step.description,
            currentContent,
            context: `Work Item: ${plan.summary}\nPlan Overview: ${plan.rawPlan.slice(0, 500)}`,
        });

        const response = await llm.execute(prompt);
        spinner.succeed(`Code generated for step ${step.number}`);

        // Extract code from response
        const code = extractCodeFromResponse(response);

        // Write the file if we have a path
        if (step.filePath && code) {
            const fullPath = path.resolve(projectRoot, step.filePath);
            const dir = path.dirname(fullPath);

            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }

            if (step.action === 'delete') {
                if (fs.existsSync(fullPath)) {
                    fs.unlinkSync(fullPath);
                }
                return { step, success: true, output: `Deleted: ${step.filePath}` };
            }

            fs.writeFileSync(fullPath, code, 'utf-8');
            return {
                step,
                success: true,
                output: `Written: ${step.filePath} (${code.length} bytes)`,
            };
        }

        return {
            step,
            success: true,
            output: code || response,
        };
    } catch (err: any) {
        spinner.fail(`Step ${step.number} failed`);
        return {
            step,
            success: false,
            output: '',
            error: err.message,
        };
    }
}

function extractCodeFromResponse(response: string): string {
    // Try to extract code from fenced code blocks
    const codeBlockMatch = response.match(/```[\w]*\n([\s\S]*?)```/);
    if (codeBlockMatch) {
        return codeBlockMatch[1].trim();
    }

    // If no code block, return the full response (might be raw code)
    return response.trim();
}
