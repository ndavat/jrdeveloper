import chalk from 'chalk';

const PREFIX = chalk.bold.magenta('[JR]');

export const logger = {
    info: (msg: string) => console.log(`${PREFIX} ${chalk.blue('ℹ')} ${msg}`),
    success: (msg: string) => console.log(`${PREFIX} ${chalk.green('✔')} ${msg}`),
    warn: (msg: string) => console.log(`${PREFIX} ${chalk.yellow('⚠')} ${msg}`),
    error: (msg: string) => console.log(`${PREFIX} ${chalk.red('✖')} ${msg}`),
    step: (num: number, total: number, msg: string) =>
        console.log(`${PREFIX} ${chalk.cyan(`[${num}/${total}]`)} ${msg}`),
    header: (msg: string) =>
        console.log(`\n${chalk.bold.white('━'.repeat(60))}\n${chalk.bold.white(msg)}\n${chalk.bold.white('━'.repeat(60))}`),
    dim: (msg: string) => console.log(`${PREFIX} ${chalk.dim(msg)}`),
    plan: (content: string) => {
        console.log(chalk.dim('─'.repeat(60)));
        console.log(content);
        console.log(chalk.dim('─'.repeat(60)));
    },
};
