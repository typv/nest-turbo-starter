import { EntityManager, LockMode } from '@mikro-orm/core';
import { Injectable, Logger } from '@nestjs/common';
import { publishServerEvent } from './monitor-events';
import { isOnline, type ProbeFailure, probeUrl } from './monitor-probe';
import { nextMonitorState } from './monitor-state';
import { HOUR_MS, startOfHour } from './uptime';
import {
  Project,
  ProjectMonitor,
  ProjectMonitorFailure,
  ProjectMonitorHour,
  ProjectMonitorIncident,
} from '../../data-access';

const MAX_PARALLEL_CHECKS = 50;
/** Rounds are a minute apart; closer ones come from two instances during a deploy. */
const MIN_ROUND_GAP_MS = 30_000;
const RETENTION_MS = 90 * 24 * HOUR_MS;

export interface MonitorNetwork {
  /** Null when the server is up, otherwise why it is not. */
  probe: (url: string) => Promise<ProbeFailure | null>;
  isOnline: () => Promise<boolean>;
}

/** Calls every monitored server once per round and records what it finds. */
@Injectable()
export class MonitorChecksService {
  private readonly logger = new Logger(MonitorChecksService.name);
  private lastPurgeAt = 0;

  constructor(private readonly em: EntityManager) {}

  async run(
    startedAt: Date,
    network: MonitorNetwork = { probe: probeUrl, isOnline },
  ): Promise<void> {
    const monitors = await this.findDue();
    let online: Promise<boolean> | undefined;
    await forEachParallel(monitors, MAX_PARALLEL_CHECKS, async (monitor) => {
      try {
        const failure = await network.probe(monitor.url);
        if (failure) {
          // While this server is offline every check fails, which says nothing.
          online ??= network.isOnline();
          if (!(await online)) return;
        }
        await this.record(monitor, startedAt, failure);
      } catch (error) {
        const detail = error instanceof Error ? error.stack : String(error);
        this.logger.error(`Could not check monitor ${monitor.id}`, detail);
      }
    });
    await this.purgeIfDue(startedAt);
  }

  private async findDue(): Promise<{ id: string; url: string }[]> {
    const monitors = await this.em.find(
      ProjectMonitor,
      { enabled: true },
      { disableIdentityMap: true },
    );
    // Deleted projects are left out by the entity's default filter.
    const projects = await this.em.find(
      Project,
      { id: { $in: [...new Set(monitors.map((monitor) => monitor.projectId))] } },
      { fields: ['id'], disableIdentityMap: true },
    );
    const projectIds = new Set(projects.map((project) => project.id));
    return monitors.filter((monitor) => projectIds.has(monitor.projectId));
  }

  private record(
    { id, url }: { id: string; url: string },
    startedAt: Date,
    failure: ProbeFailure | null,
  ): Promise<void> {
    return this.em.fork().transactional(async (tx) => {
      // It may have been changed, paused or deleted while its server was called.
      const monitor = await tx.findOne(
        ProjectMonitor,
        { id, url, enabled: true },
        { lockMode: LockMode.PESSIMISTIC_WRITE },
      );
      if (!monitor || isRepeatedRound(monitor.lastCheckedAt, startedAt)) return;

      await this.count(tx, id, startedAt, failure !== null);
      if (failure) {
        tx.persist(
          new ProjectMonitorFailure({
            monitorId: id,
            checkedAt: startedAt,
            ...failure,
          }),
        );
      }
      const { state, transition } = nextMonitorState(
        {
          status: monitor.status,
          failureStreak: monitor.failureStreak,
          failingSince: monitor.failingSince ?? null,
          lastCheckedAt: monitor.lastCheckedAt ?? null,
        },
        { at: startedAt, failed: failure !== null },
      );
      tx.assign(monitor, {
        ...state,
        lastCheckedAt: startedAt,
        lastErrorCode: failure?.errorCode ?? null,
      });
      if (transition === 'down') {
        const incident = new ProjectMonitorIncident({
          monitorId: id,
          startedAt: state.failingSince!,
          errorCode: failure!.errorCode,
        });
        tx.persist(incident);
        await publishServerEvent(tx, 'project.server_down', monitor, incident);
      } else if (transition === 'recovered') {
        const incident = await closeIncident(tx, id, startedAt);
        if (incident) {
          await publishServerEvent(tx, 'project.server_recovered', monitor, incident);
        }
      }
    });
  }

  /** The caller holds the monitor's lock, so the row has one writer at a time. */
  private async count(tx: EntityManager, monitorId: string, at: Date, failed: boolean) {
    const hour = startOfHour(at);
    let counts = await tx.findOne(ProjectMonitorHour, { monitorId, hour });
    if (!counts) {
      counts = new ProjectMonitorHour({ monitorId, hour });
      tx.persist(counts);
    }
    counts.checks += 1;
    if (failed) counts.failures += 1;
  }

  private async purgeIfDue(now: Date) {
    if (now.getTime() - this.lastPurgeAt < HOUR_MS) return;
    this.lastPurgeAt = now.getTime();
    const cutoff = new Date(now.getTime() - RETENTION_MS);
    const em = this.em.fork();
    await em.nativeDelete(ProjectMonitorHour, { hour: { $lt: cutoff } });
    await em.nativeDelete(ProjectMonitorFailure, { checkedAt: { $lt: cutoff } });
    await em.nativeDelete(ProjectMonitorIncident, { endedAt: { $lt: cutoff } });
  }
}

/** Ends the open outage of a monitor, if there is one. */
export async function closeIncident(
  tx: EntityManager,
  monitorId: string,
  endedAt: Date,
): Promise<ProjectMonitorIncident | null> {
  const incident = await tx.findOne(ProjectMonitorIncident, { monitorId, endedAt: null });
  if (incident) incident.endedAt = endedAt;
  return incident;
}

function isRepeatedRound(lastCheckedAt: Date | null | undefined, startedAt: Date) {
  return (
    lastCheckedAt != null &&
    startedAt.getTime() - lastCheckedAt.getTime() < MIN_ROUND_GAP_MS
  );
}

async function forEachParallel<T>(
  items: readonly T[],
  limit: number,
  run: (item: T) => Promise<void>,
): Promise<void> {
  const queue = items.values();
  const worker = async () => {
    // oxlint-disable-next-line no-await-in-loop -- each worker takes one item at a time
    for (const item of queue) await run(item);
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}
