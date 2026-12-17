import { validateConnection } from './connectionRules';
import type { Connection, ConnectionStop, Project } from './schema';

/**
 * Connection operations. Pure: they return a new project and never mutate.
 * Every result is checked with validateConnection, so an invalid connection never enters
 * the document.
 */

export class ConnectionOperationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConnectionOperationError';
  }
}

function assertValid(project: Project, connection: Connection): void {
  const problems = validateConnection(project.floors, connection);
  if (problems.length > 0) throw new ConnectionOperationError(problems.join('; '));
}

function findConnection(project: Project, connectionId: string): Connection {
  const connection = project.connections.find((c) => c.id === connectionId);
  if (!connection) throw new ConnectionOperationError(`Unknown connection "${connectionId}"`);
  return connection;
}

export function addConnection(project: Project, connection: Connection): Project {
  if (project.connections.some((c) => c.id === connection.id)) {
    throw new ConnectionOperationError(`Duplicate connection id "${connection.id}"`);
  }
  assertValid(project, connection);
  return { ...project, connections: [...project.connections, connection] };
}

/** Appends a stop (elevators). */
export function addConnectionStop(project: Project, connectionId: string, stop: ConnectionStop): Project {
  const current = findConnection(project, connectionId);
  const updated = { ...current, stops: [...current.stops, stop] };
  assertValid(project, updated);
  return { ...project, connections: project.connections.map((c) => (c.id === connectionId ? updated : c)) };
}

export function removeConnection(project: Project, connectionId: string): Project {
  findConnection(project, connectionId);
  return { ...project, connections: project.connections.filter((c) => c.id !== connectionId) };
}

/**
 * Drops every stop on a removed floor. Connections left with fewer than two stops are
 * removed, since they no longer connect anything.
 */
export function detachFloorFromConnections(connections: readonly Connection[], floorId: string): Connection[] {
  return connections.flatMap((connection) => {
    if (!connection.stops.some((s) => s.floorId === floorId)) return [connection];
    const stops = connection.stops.filter((s) => s.floorId !== floorId);
    return stops.length >= 2 ? [{ ...connection, stops }] : [];
  });
}

/** Connection stops located on a floor (a warp can have both ends on the same floor). */
export function stopsOnFloor(
  connections: readonly Connection[],
  floorId: string,
): Array<{ connection: Connection; stop: ConnectionStop; index: number }> {
  return connections.flatMap((connection) =>
    connection.stops.flatMap((stop, index) => (stop.floorId === floorId ? [{ connection, stop, index }] : [])),
  );
}
