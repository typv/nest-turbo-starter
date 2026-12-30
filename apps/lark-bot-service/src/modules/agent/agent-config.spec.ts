import {
  accessChoices,
  chosenAccess,
  DEFAULT_AGENT_CONFIG,
  deniedLabels,
  followUpsOf,
  LarkAgentConfig,
  missingFields,
  REQUIRABLE_FIELDS,
  restrictAccess,
} from '@app/common/lark-agent/agent-config';
import { TOOL_LISTINGS } from '@app/common/lark-agent/agent-tool-catalog';

const config = (overrides: Partial<LarkAgentConfig>): LarkAgentConfig => ({
  ...DEFAULT_AGENT_CONFIG,
  ...overrides,
});

describe('restrictAccess', () => {
  it('never loosens what the code decides', () => {
    expect(restrictAccess('confirm', 'allow')).toBe('confirm');
    expect(restrictAccess('confirm', undefined)).toBe('confirm');
    expect(accessChoices('confirm')).not.toContain('allow');
  });

  it('adds a confirmation or turns a call off', () => {
    expect(restrictAccess('write', 'confirm')).toBe('confirm');
    expect(restrictAccess('write', 'allow')).toBe('write');
    expect(restrictAccess('read', 'confirm')).toBe('read');
    for (const access of ['read', 'write', 'confirm'] as const) {
      expect(restrictAccess(access, 'deny')).toBe('deny');
    }
  });
});

describe('chosenAccess', () => {
  it('separates the actions of one tool', () => {
    const settings = config({ toolAccess: { 'team_manage_member:add': 'deny' } });
    expect(chosenAccess(settings, 'team_manage_member', 'add')).toBe('deny');
    expect(chosenAccess(settings, 'team_manage_member', 'remove')).toBeUndefined();
    expect(chosenAccess(settings, 'constructor')).toBeUndefined();
  });
});

describe('missingFields', () => {
  const settings = config({
    requiredFields: {
      issue_create: ['dueDate', 'priorityId', 'labelIds', 'estimate', 'description'],
    },
  });

  it('counts every kind of empty value as missing', () => {
    expect(
      missingFields(settings, 'issue_create', {
        dueDate: null,
        priorityId: 'no-priority',
        labelIds: [],
        description: '  ',
      }),
    ).toEqual(['dueDate', 'priorityId', 'labelIds', 'estimate', 'description']);
  });

  it('accepts real values, zero included, and leaves other tools alone', () => {
    expect(
      missingFields(settings, 'issue_create', {
        dueDate: '2026-12-31',
        priorityId: 'low',
        labelIds: ['l1'],
        estimate: 0,
        description: 'x',
      }),
    ).toEqual([]);
    expect(missingFields(settings, 'issue_update', {})).toEqual([]);
    expect(missingFields(settings, 'toString', {})).toEqual([]);
  });
});

describe('followUpsOf', () => {
  it('gives the entries of that call that are on', () => {
    const entry = { id: '1', tool: 'issue_create', instruction: 'x', enabled: true };
    const followUps = [entry, { ...entry, id: '2', enabled: false }];
    expect(followUpsOf(config({ followUps }), 'issue_create')).toEqual([entry]);
    expect(followUpsOf(config({ followUps }), 'issue_update')).toEqual([]);
  });
});

describe('the catalog', () => {
  it('knows every tool that can require fields or be turned off', () => {
    const keys = TOOL_LISTINGS.map(({ key }) => key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toEqual(expect.arrayContaining(Object.keys(REQUIRABLE_FIELDS)));
    expect(deniedLabels(config({ toolAccess: { issue_delete: 'deny' } }))).toEqual([
      'Xoá issue',
    ]);
  });
});
