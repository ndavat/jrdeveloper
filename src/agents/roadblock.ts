import { OpenRouterClient } from '../llm/openrouter';
import { ExecutionResult } from './executor';
import { Plan } from './planner';
import { PROMPTS, fillPrompt } from '../utils/prompts';
import { logger } from '../utils/logger';
import inquirer from 'inquirer';
import fs from 'fs';
import path from 'path';
import ora from 'ora';

export interface RoadblockResolution {
    stepNumber: number;
    error: string;
    diagnosis: string;
    fixDescription: string;
    fixApplied: boolean;
}

export async function handleRoadblocks(
    llm: OpenRouterClient,
    results: ExecutionResult[],
    plan: Plan,
    projectRoot: string
): Promise<RoadblockResolution[]> {
    const failures = results.filter((r) => !r.success);

    if (failures.length === 0) {
        logger.success('No roadblocks detected — all steps succeeded!');
        return [];
    }

    logger.header(`Roadblock Handler — ${failures.length} issue(s) found`);

    const resolutions: RoadblockResolution[] = [];

    for (const failure of failures) {
        logger.error(`\nStep ${failure.step.number}: ${failure.step.description}`);
        logger.error(`Error: ${failure.error}`);

        const spinner = ora('Analyzing roadblock with AI...').start();

        try {
            let fileContent = '';
            if (failure.step.filePath) {
                const fullPath = path.resolve(projectRoot, failure.step.filePath);
                if (fs.existsSync(fullPath)) {
                    fileContent = fs.readFileSync(fullPath, 'utf-8');
                }
            }

            const prompt = fillPrompt(PROMPTS.DEBUG_ERROR, {
                error: failure.error || 'Unknown error',
                step: failure.step.description,
                fileContent,
                context: `Work Item: ${plan.summary}`,
            });

            const diagnosis = await llm.debug(prompt);
            spinner.succeed('Roadblock analyzed');

            logger.plan(diagnosis);

            // Ask user what to do
            const { action } = await inquirer.prompt([
                {
                    type: 'list',
                    name: 'action',
                    message: `How would you like to handle this roadblock?`,
                    choices: [
                        { name: '🔧 Apply the suggested fix', value: 'apply' },
                        { name: '⏭️  Skip this step', value: 'skip' },
                        { name: '🛑 Stop execution', value: 'stop' },
                    ],
                },
            ]);

            if (action === 'stop') {
                logger.warn('Execution stopped by user');
                resolutions.push({
                    stepNumber: failure.step.number,
                    error: failure.error || '',
                    diagnosis,
                    fixDescription: 'User chose to stop',
                    fixApplied: false,
                });
                break;
            }

            if (action === 'apply') {
                // Re-execute the step with the fix context
                const fixSpinner = ora('Applying fix...').start();
                try {
                    const fixPrompt = `${failure.step.description}\n\nPrevious attempt failed with: ${failure.error}\n\nDiagnosis and fix:\n${diagnosis}\n\nPlease provide the corrected code.`;
                    const fixedCode = await llm.execute(fixPrompt);
                    const code = extractCode(fixedCode);

                    if (failure.step.filePath && code) {
                        const fullPath = path.resolve(projectRoot, failure.step.filePath);
                        const dir = path.dirname(fullPath);
                        if (!fs.existsSync(dir)) {
                            fs.mkdirSync(dir, { recursive: true });
                        }
                        fs.writeFileSync(fullPath, code, 'utf-8');
                        fixSpinner.succeed('Fix applied');
                    } else {
                        fixSpinner.succeed('Fix generated (no file to write)');
                        logger.plan(code || fixedCode);
                    }

                    resolutions.push({
                        stepNumber: failure.step.number,
                        error: failure.error || '',
                        diagnosis,
                        fixDescription: 'Fix applied',
                        fixApplied: true,
                    });
                } catch (fixErr: any) {
                    fixSpinner.fail('Fix failed');
                    resolutions.push({
                        stepNumber: failure.step.number,
                        error: failure.error || '',
                        diagnosis,
                        fixDescription: `Fix failed: ${fixErr.message}`,
                        fixApplied: false,
                    });
                }
            } else {
                resolutions.push({
                    stepNumber: failure.step.number,
                    error: failure.error || '',
                    diagnosis,
                    fixDescription: 'Skipped by user',
                    fixApplied: false,
                });
            }
        } catch (err: any) {
            spinner.fail('Roadblock analysis failed');
            resolutions.push({
                stepNumber: failure.step.number,
                error: failure.error || '',
                diagnosis: `Analysis failed: ${err.message}`,
                fixDescription: '',
                fixApplied: false,
            });
        }
    }

    return resolutions;
}

function extractCode(response: string): string {
    const match = response.match(/```[\w]*\n([\s\S]*?)```/);
    return match ? match[1].trim() : response.trim();
}
