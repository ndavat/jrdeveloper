export const PROMPTS = {
    ANALYZE_WORK_ITEM: `You are an expert software developer assistant. Analyze the following Azure DevOps work item and provide a clear summary.

Work Item Details:
- ID: {{id}}
- Type: {{type}}
- Title: {{title}}
- State: {{state}}
- Description: {{description}}
- Repro Steps: {{reproSteps}}
- Acceptance Criteria: {{acceptanceCriteria}}

Provide:
1. A concise summary of what this work item is about
2. The key requirements or steps to reproduce (for bugs)
3. Any technical considerations you can identify
4. Questions that should be clarified before starting work

Format your response as structured markdown.`,

    GENERATE_PLAN: `You are an expert software developer. Based on the following work item analysis, generate a detailed implementation plan.

Work Item Summary:
{{analysis}}

Project Context:
{{context}}

Generate a step-by-step implementation plan with:
1. Files to create or modify (with full paths relative to project root)
2. Detailed description of changes for each file
3. Code approach and patterns to use
4. Test strategy
5. Estimated complexity (Low/Medium/High)
6. Potential risks or blockers

Format as a numbered plan in markdown. Each step should be actionable and specific.
Be practical and concise — this plan will be reviewed by a human developer.`,

    EXECUTE_STEP: `You are an expert software developer. Execute the following step from an approved implementation plan.

Step: {{step}}

Current file content (if modifying existing file):
\`\`\`
{{currentContent}}
\`\`\`

Project context:
{{context}}

Generate the complete file content that implements this step. 
Return ONLY the code, no explanations. Wrap the code in a code block with the appropriate language tag.
If creating a new file, provide the full file content.
If modifying an existing file, provide the complete updated file content.`,

    DEBUG_ERROR: `You are an expert software developer helping debug an issue.

Error encountered:
\`\`\`
{{error}}
\`\`\`

Current step being executed:
{{step}}

Relevant file content:
\`\`\`
{{fileContent}}
\`\`\`

Project context:
{{context}}

Analyze the error and provide:
1. Root cause analysis
2. Recommended fix (with code)
3. Any preventive measures

Be concise and actionable.`,
};

export function fillPrompt(template: string, vars: Record<string, string>): string {
    let result = template;
    for (const [key, value] of Object.entries(vars)) {
        result = result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), value || 'N/A');
    }
    // Replace any remaining {{...}} tags with N/A
    result = result.replace(/\{\{.*?\}\}/g, 'N/A');
    return result;
}
