import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export interface Config {
    openrouter: {
        apiKey: string;
        model: string;
        baseUrl: string;
    };
    azureDevOps: {
        orgUrl: string;
        pat: string;
        project: string;
    };
}

function requireEnv(name: string): string {
    const value = process.env[name];
    if (!value) {
        throw new Error(
            `Missing required environment variable: ${name}\n` +
            `Copy .env.example to .env and fill in your values.`
        );
    }
    return value;
}

export function loadConfig(): Config {
    return {
        openrouter: {
            apiKey: requireEnv('OPENROUTER_API_KEY'),
            model: process.env.OPENROUTER_MODEL || 'openrouter/auto',
            baseUrl: 'https://openrouter.ai/api/v1',
        },
        azureDevOps: {
            orgUrl: requireEnv('AZURE_DEVOPS_ORG'),
            pat: requireEnv('AZURE_DEVOPS_PAT'),
            project: requireEnv('AZURE_DEVOPS_PROJECT'),
        },
    };
}

export function validateConfig(): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    const requiredVars = [
        'OPENROUTER_API_KEY',
        'AZURE_DEVOPS_ORG',
        'AZURE_DEVOPS_PAT',
        'AZURE_DEVOPS_PROJECT',
    ];

    for (const varName of requiredVars) {
        if (!process.env[varName]) {
            errors.push(`❌ ${varName} is not set`);
        }
    }

    return { valid: errors.length === 0, errors };
}
