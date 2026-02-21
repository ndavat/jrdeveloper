import * as azdev from 'azure-devops-node-api';
import * as witApi from 'azure-devops-node-api/interfaces/WorkItemTrackingInterfaces';
import { Config } from '../config';
import { getConnection } from './client';
import { logger } from '../utils/logger';

export interface WorkItemSummary {
    id: number;
    type: string;
    title: string;
    state: string;
    assignedTo: string;
}

export interface WorkItemDetail {
    id: number;
    type: string;
    title: string;
    state: string;
    assignedTo: string;
    description: string;
    reproSteps: string;
    acceptanceCriteria: string;
    areaPath: string;
    iterationPath: string;
    tags: string;
    createdDate: string;
    changedDate: string;
}

export async function listWorkItems(
    config: Config['azureDevOps'],
    type?: 'Bug' | 'User Story' | 'Task',
    state?: string
): Promise<WorkItemSummary[]> {
    const conn = getConnection(config);
    const witClient = await conn.getWorkItemTrackingApi();

    let whereClause = `[System.TeamProject] = '${config.project}'`;
    if (type) {
        whereClause += ` AND [System.WorkItemType] = '${type}'`;
    }
    if (state) {
        whereClause += ` AND [System.State] = '${state}'`;
    } else {
        whereClause += ` AND [System.State] <> 'Closed' AND [System.State] <> 'Removed'`;
    }

    const query: witApi.Wiql = {
        query: `SELECT [System.Id], [System.WorkItemType], [System.Title], [System.State], [System.AssignedTo]
            FROM workitems
            WHERE ${whereClause}
            ORDER BY [System.ChangedDate] DESC`,
    };

    const result = await witClient.queryByWiql(query, { project: config.project });

    if (!result.workItems || result.workItems.length === 0) {
        return [];
    }

    const ids = result.workItems
        .map((wi) => wi.id)
        .filter((id): id is number => id !== undefined)
        .slice(0, 50); // Limit to 50

    if (ids.length === 0) return [];

    const items = await witClient.getWorkItems(ids, [
        'System.Id',
        'System.WorkItemType',
        'System.Title',
        'System.State',
        'System.AssignedTo',
    ]);

    return items.map((item) => ({
        id: item.id || 0,
        type: item.fields?.['System.WorkItemType'] || 'Unknown',
        title: item.fields?.['System.Title'] || 'Untitled',
        state: item.fields?.['System.State'] || 'Unknown',
        assignedTo: item.fields?.['System.AssignedTo']?.displayName || 'Unassigned',
    }));
}

export async function getWorkItem(
    config: Config['azureDevOps'],
    id: number
): Promise<WorkItemDetail> {
    const conn = getConnection(config);
    const witClient = await conn.getWorkItemTrackingApi();

    const item = await witClient.getWorkItem(id, undefined, undefined, witApi.WorkItemExpand.All);

    if (!item || !item.fields) {
        throw new Error(`Work item #${id} not found`);
    }

    const fields = item.fields;

    return {
        id: item.id || id,
        type: fields['System.WorkItemType'] || 'Unknown',
        title: fields['System.Title'] || 'Untitled',
        state: fields['System.State'] || 'Unknown',
        assignedTo: fields['System.AssignedTo']?.displayName || 'Unassigned',
        description: stripHtml(fields['System.Description'] || ''),
        reproSteps: stripHtml(fields['Microsoft.VSTS.TCM.ReproSteps'] || ''),
        acceptanceCriteria: stripHtml(fields['Microsoft.VSTS.Common.AcceptanceCriteria'] || ''),
        areaPath: fields['System.AreaPath'] || '',
        iterationPath: fields['System.IterationPath'] || '',
        tags: fields['System.Tags'] || '',
        createdDate: fields['System.CreatedDate'] || '',
        changedDate: fields['System.ChangedDate'] || '',
    };
}

export async function updateWorkItemState(
    config: Config['azureDevOps'],
    id: number,
    state: string
): Promise<void> {
    const conn = getConnection(config);
    const witClient = await conn.getWorkItemTrackingApi();

    const patchDocument = [
        {
            op: 'replace',
            path: '/fields/System.State',
            value: state,
        },
    ];

    await witClient.updateWorkItem(null as any, patchDocument as any, id);
    logger.success(`Work item #${id} state updated to "${state}"`);
}

function stripHtml(html: string): string {
    return html
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/p>/gi, '\n')
        .replace(/<\/li>/gi, '\n')
        .replace(/<li>/gi, '- ')
        .replace(/<[^>]*>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}
