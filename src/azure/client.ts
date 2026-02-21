import * as azdev from 'azure-devops-node-api';
import { Config } from '../config';
import { logger } from '../utils/logger';

let connection: azdev.WebApi | null = null;

export function getConnection(config: Config['azureDevOps']): azdev.WebApi {
    if (!connection) {
        const authHandler = azdev.getPersonalAccessTokenHandler(config.pat);
        connection = new azdev.WebApi(config.orgUrl, authHandler);
        logger.dim(`Connected to Azure DevOps: ${config.orgUrl}`);
    }
    return connection;
}

export async function testAzureConnection(config: Config['azureDevOps']): Promise<boolean> {
    try {
        const conn = getConnection(config);
        const coreApi = await conn.getCoreApi();
        const projects = await coreApi.getProjects();
        const found = projects.some(
            (p) => p.name?.toLowerCase() === config.project.toLowerCase()
        );
        if (found) {
            logger.success(`Azure DevOps connected — project "${config.project}" found`);
        } else {
            logger.warn(
                `Connected to Azure DevOps but project "${config.project}" not found.\n` +
                `Available projects: ${projects.map((p) => p.name).join(', ')}`
            );
        }
        return found;
    } catch (err: any) {
        logger.error(`Azure DevOps connection failed: ${err.message}`);
        return false;
    }
}
