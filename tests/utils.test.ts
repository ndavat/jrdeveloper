import { fillPrompt } from '../src/utils/prompts';

describe('fillPrompt', () => {
    it('should replace templates with variables', () => {
        const template = 'Hello {{name}}, you have {{count}} messages.';
        const vars = { name: 'Alice', count: '5' };
        const result = fillPrompt(template, vars);
        expect(result).toBe('Hello Alice, you have 5 messages.');
    });

    it('should handle missing variables by replacing with N/A', () => {
        const template = 'Hello {{name}}, your job is {{job}}.';
        const vars = { name: 'Bob' };
        const result = fillPrompt(template, vars);
        expect(result).toBe('Hello Bob, your job is N/A.');
    });

    it('should handle multiple occurrences of the same variable', () => {
        const template = '{{name}} is here. Welcome, {{name}}!';
        const vars = { name: 'Charlie' };
        const result = fillPrompt(template, vars);
        expect(result).toBe('Charlie is here. Welcome, Charlie!');
    });
});
