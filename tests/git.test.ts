import { sanitizeBranchName } from '../src/git/operations';

describe('sanitizeBranchName', () => {
    it('should sanitize titles into valid branch names', () => {
        const title = 'Fix login bug in production!';
        const id = 12345;
        const result = sanitizeBranchName(id, title);
        expect(result).toBe('feature/12345-fix-login-bug-in-production');
    });

    it('should handle special characters and spaces', () => {
        const title = 'Update @scoped/package-name & deps';
        const id = 999;
        const result = sanitizeBranchName(id, title);
        expect(result).toBe('feature/999-update-scoped-package-name-deps');
    });

    it('should trim long titles', () => {
        const title = 'This is a very very very very very long title that should be shortened somehow to avoid issues';
        const id = 111;
        const result = sanitizeBranchName(id, title);
        expect(result.length).toBeLessThanOrEqual(65);
        expect(result).toMatch(/^feature\/111-/);
    });
});
